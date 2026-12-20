from __future__ import annotations

import json
import logging
import os
import re
import secrets
import time
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

import httpx  # noqa: F401  (tests patch app.main.httpx.AsyncClient)
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from supabase import Client, create_client

from app.core.cache import cache_set, cached, invalidate
from app.core.ratelimit import SlidingWindowLimiter, client_key
from app.integrations.openrouter import generate_json
from app.schemas.planner import DocumentsRequest, PlannerRequest, RefineRequest
from app.services.documents import read_documents
from app.services.planner import (
    MAX_TRIP_DAYS,
    create_plan,
    dates_label,
    days_from_text,
    duration_label,
    history_text,
    planner_prompt,  # noqa: F401  (re-exported for tests and callers)
    resolve_duration,  # noqa: F401
    resolve_trip_days,
    sanitise_cities,
    sanitise_day,
    timing_rules,
)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("voyage.api")

APP_NAME = "voyage-api"
SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_ANON_KEY") or os.getenv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
FRONTEND_URLS = [v.strip() for v in os.getenv("FRONTEND_URL", "http://localhost:3000").split(",") if v.strip()]
RATE_LIMIT = int(os.getenv("RATE_LIMIT_PER_MINUTE", "100"))
PLANNER_RATE_LIMIT = int(os.getenv("PLANNER_RATE_LIMIT_PER_HOUR", "30"))
# Second safety net on the AI key: trips and edits per signed-in user per day (0 turns it off).
PLANNER_DAILY_LIMIT_PER_USER = int(os.getenv("PLANNER_DAILY_LIMIT_PER_USER", "40"))
PLANNER_STREAM_BUDGET_SECONDS = float(os.getenv("PLANNER_STREAM_BUDGET_SECONDS", "280"))
EXPOSE_DOCS = os.getenv("EXPOSE_API_DOCS", "false").lower() in {"1", "true", "yes"}

app = FastAPI(
    title="VOYAGE API",
    version="1.0.0",
    docs_url="/docs" if EXPOSE_DOCS else None,
    redoc_url=None,
    openapi_url="/openapi.json" if EXPOSE_DOCS else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_URLS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Per-instance limiters. Use Redis-backed buckets if the service is scaled out.
api_limiter = SlidingWindowLimiter(RATE_LIMIT, 60)
planner_limiter = SlidingWindowLimiter(PLANNER_RATE_LIMIT, 3600)
planner_user_limiter = SlidingWindowLimiter(max(PLANNER_DAILY_LIMIT_PER_USER, 1), 86400)
PLANNER_PATHS = {"/api/v1/plan", "/api/v1/plan/stream", "/api/v1/plan/refine", "/api/v1/plan/read-documents"}

def db_for_token(token: str) -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(503, "The database service is not configured.")
    return create_client(SUPABASE_URL, SUPABASE_KEY).postgrest.auth(token)

def current_user(authorization: str | None = Header(default=None)) -> tuple[dict, Client]:
    match = re.match(r"^Bearer\s+(.+)$", authorization or "", re.I)
    if not match:
        raise HTTPException(401, "A valid bearer token is required.")
    db = db_for_token(match.group(1))
    try:
        user_response = create_client(SUPABASE_URL, SUPABASE_KEY).auth.get_user(match.group(1))
        user = user_response.user
    except Exception:
        raise HTTPException(401, "Your session is invalid or has expired. Please sign in again.")
    if not user:
        raise HTTPException(401, "Your session is invalid or has expired. Please sign in again.")
    return {"id": user.id, "email": user.email}, db

@app.middleware("http")
async def security_and_rate_limit(request: Request, call_next):
    request_id = request.headers.get("x-request-id", "")
    if request.url.path.startswith("/api/v1/") and request.method != "OPTIONS":
        key = client_key(request)
        allowed, retry_after = api_limiter.hit(key)
        if allowed and request.url.path in PLANNER_PATHS:
            allowed, retry_after = planner_limiter.hit(key)
        if not allowed:
            return Response(
                content=json.dumps({"detail": "Too many requests. Please try again later."}),
                status_code=429, media_type="application/json",
                headers={"Retry-After": str(retry_after or 60)},
            )
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request_id:
        response.headers["X-Request-ID"] = request_id[:128]
    return response

@app.get("/health")
@app.get("/api/v1/health")
def health():
    return {"status": "healthy", "service": APP_NAME, "timestamp": datetime.now(timezone.utc).isoformat()}

class ProfilePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str | None = Field(default=None, max_length=120)
    home_city: str | None = Field(default=None, max_length=120)
    preferred_language: str | None = Field(default=None, max_length=40)
    travel_preferences: dict[str, Any] | None = None

class TripCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=160)
    destination: str = Field(min_length=1, max_length=160)
    duration: str | None = Field(default=None, max_length=80)
    budget: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=8)
    travellers: int | None = Field(default=None, ge=1, le=50)
    status: str = "draft"
    start_date: str | None = None
    end_date: str | None = None
    itinerary: dict[str, Any] | list[Any] | None = None

class TripPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str | None = Field(default=None, max_length=160)
    destination: str | None = Field(default=None, max_length=160)
    duration: str | None = Field(default=None, max_length=80)
    budget: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=8)
    travellers: int | None = Field(default=None, ge=1, le=50)
    status: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    itinerary: dict[str, Any] | list[Any] | None = None

class SavedItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item_type: str
    item_key: str = Field(min_length=1, max_length=180)
    title: str = Field(min_length=1, max_length=160)
    subtitle: str | None = Field(default=None, max_length=240)
    metadata: dict[str, Any] = Field(default_factory=dict)

TRIP_SELECT = "id,user_id,title,destination,duration,travellers,budget,currency,status,start_date,end_date,itinerary,created_at,updated_at"
PROFILE_SELECT = "id,full_name,home_city,preferred_language,travel_preferences,created_at,updated_at"
SAVED_SELECT = "id,item_type,item_key,title,subtitle,metadata,created_at"
VALID_STATUSES = {"draft", "planned", "upcoming", "completed", "archived"}

def valid_uuid(value: str) -> str:
    try:
        return str(UUID(value))
    except ValueError:
        raise HTTPException(400, "The id must be a valid UUID.")

@app.get("/api/v1/profile")
def get_profile(auth=Depends(current_user)):
    user, db = auth
    key = f"user:{user['id']}:profile"
    hit = cached(key)
    if hit is not None:
        return hit
    try:
        result = db.table("profiles").select(PROFILE_SELECT).eq("id", user["id"]).maybe_single().execute()
        payload = {"profile": result.data if result else None}
        cache_set(key, payload)
        return payload
    except Exception:
        raise HTTPException(500, "Your profile could not be loaded.")

@app.patch("/api/v1/profile")
def update_profile(payload: ProfilePatch, auth=Depends(current_user)):
    user, db = auth
    values = payload.model_dump(exclude_unset=True)
    if not values:
        raise HTTPException(400, "Provide at least one profile field to update.")
    if "travel_preferences" in values and values["travel_preferences"] is None:
        raise HTTPException(400, "travel_preferences must be a JSON object.")
    try:
        result = db.table("profiles").update(values).eq("id", user["id"]).select(PROFILE_SELECT).single().execute()
        invalidate(f"user:{user['id']}:profile")
        return {"profile": result.data}
    except Exception:
        raise HTTPException(500, "Your profile could not be saved.")

@app.get("/api/v1/saved-items")
def list_saved_items(auth=Depends(current_user)):
    user, db = auth
    key = f"user:{user['id']}:saved-items"
    hit = cached(key)
    if hit is not None:
        return hit
    try:
        result = db.table("saved_items").select(SAVED_SELECT).order("created_at", desc=True).execute()
        payload = {"items": result.data or []}
        cache_set(key, payload)
        return payload
    except Exception:
        raise HTTPException(500, "Your saved items could not be loaded.")

@app.post("/api/v1/saved-items", status_code=201)
def save_item(payload: SavedItem, auth=Depends(current_user)):
    user, db = auth
    if payload.item_type not in {"destination", "stay", "plan"}:
        raise HTTPException(400, "item_type must be destination, stay, or plan.")
    if len(json.dumps(payload.metadata)) > 20_000:
        raise HTTPException(400, "metadata must be a JSON object under 20 KB.")
    try:
        result = db.table("saved_items").upsert(
            {**payload.model_dump(), "user_id": user["id"]},
            on_conflict="user_id,item_type,item_key",
        ).select(SAVED_SELECT).single().execute()
        invalidate(f"user:{user['id']}:saved-items")
        return {"item": result.data}
    except Exception:
        raise HTTPException(500, "This item could not be saved.")

@app.delete("/api/v1/saved-items/{item_id}", status_code=204)
def delete_saved_item(item_id: str, auth=Depends(current_user)):
    user, db = auth
    item_id = valid_uuid(item_id)
    try:
        result = db.table("saved_items").delete().eq("id", item_id).select("id").maybe_single().execute()
        if not result or not result.data:
            raise HTTPException(404, "Saved item not found.")
        invalidate(f"user:{user['id']}:saved-items")
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "This saved item could not be removed.")

@app.get("/api/v1/trips")
def list_trips(auth=Depends(current_user)):
    user, db = auth
    key = f"user:{user['id']}:trips:list"
    hit = cached(key)
    if hit is not None:
        return hit
    try:
        result = db.table("trips").select(TRIP_SELECT).order("updated_at", desc=True).execute()
        trips = result.data or []
        shared_ids = [trip["id"] for trip in trips if trip["user_id"] != user["id"]]
        roles: dict[str, str] = {}
        if shared_ids:
            memberships = db.table("trip_members").select("trip_id,role").eq(
                "user_id", user["id"]
            ).in_("trip_id", shared_ids).execute()
            roles = {row["trip_id"]: row["role"] for row in (memberships.data or [])}
        payload = {"trips": [
            {**trip, "access_role": "owner" if trip["user_id"] == user["id"] else roles.get(trip["id"], "viewer")}
            for trip in trips
        ]}
        cache_set(key, payload)
        return payload
    except Exception:
        raise HTTPException(500, "Your trips could not be loaded.")

@app.post("/api/v1/trips", status_code=201)
def create_trip(payload: TripCreate, auth=Depends(current_user)):
    user, db = auth
    values = payload.model_dump(exclude_none=True)
    if values["status"] not in VALID_STATUSES:
        raise HTTPException(400, "Invalid trip status.")
    if values.get("start_date") and values.get("end_date") and values["end_date"] < values["start_date"]:
        raise HTTPException(400, "Trip end date must be on or after its start date.")
    if values.get("itinerary") is not None and len(json.dumps(values["itinerary"])) > 500_000:
        raise HTTPException(400, "The itinerary is too large to save.")
    try:
        result = db.table("trips").insert({**values, "user_id": user["id"]}).select(TRIP_SELECT).single().execute()
        invalidate(f"user:{user['id']}:trips:list")
        return {"trip": result.data}
    except Exception:
        raise HTTPException(500, "Your trip could not be saved.")

@app.get("/api/v1/trips/{trip_id}")
def get_trip(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    key = f"user:{user['id']}:trips:{trip_id}"
    hit = cached(key)
    if hit is not None:
        return hit
    try:
        result = db.table("trips").select(TRIP_SELECT).eq("id", trip_id).maybe_single().execute()
        if not result or not result.data:
            raise HTTPException(404, "Trip not found.")
        trip = result.data
        role = "owner"
        if trip.get("user_id") != user["id"]:
            membership = db.table("trip_members").select("role").eq("trip_id", trip_id).eq(
                "user_id", user["id"]
            ).maybe_single().execute()
            role = (membership.data or {}).get("role", "viewer") if membership else "viewer"
        payload = {"trip": {**trip, "access_role": role}}
        cache_set(key, payload)
        return payload
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "Your trip could not be loaded.")

@app.patch("/api/v1/trips/{trip_id}")
def update_trip(trip_id: str, payload: TripPatch, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    values = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not values:
        raise HTTPException(400, "Provide at least one supported field to update.")
    if "status" in values and values["status"] not in VALID_STATUSES:
        raise HTTPException(400, "Invalid trip status.")
    if values.get("start_date") and values.get("end_date") and values["end_date"] < values["start_date"]:
        raise HTTPException(400, "Trip end date must be on or after its start date.")
    if "itinerary" in values and len(json.dumps(values["itinerary"])) > 500_000:
        raise HTTPException(400, "The itinerary is too large to save.")
    try:
        result = db.table("trips").update(values).eq("id", trip_id).select(TRIP_SELECT).maybe_single().execute()
        if not result or not result.data:
            raise HTTPException(404, "Trip not found.")
        invalidate(f"user:{user['id']}:trips:list", f"user:{user['id']}:trips:{trip_id}")
        return {"trip": result.data}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "Your trip could not be updated.")

@app.delete("/api/v1/trips/{trip_id}", status_code=204)
def delete_trip(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    try:
        result = db.table("trips").delete().eq("id", trip_id).select("id").maybe_single().execute()
        if not result or not result.data:
            raise HTTPException(404, "Trip not found.")
        invalidate(f"user:{user['id']}:trips:list", f"user:{user['id']}:trips:{trip_id}")
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "Your trip could not be deleted.")


# ---------------------------------------------------------------- share links

SHARE_TOKEN_RE = re.compile(r"^[A-Za-z0-9_-]{22,64}$")
SHARED_ITINERARY_KEYS = ("overview", "cities", "dailyItinerary", "practicalNotes")


def sharing_error(exc: Exception, action: str) -> HTTPException:
    text = str(exc)
    if "share_token" in text or "get_shared_trip" in text or "PGRST202" in text:
        return HTTPException(503, "Sharing is not set up on this server yet: apply the 202612170001 database migration.")
    return HTTPException(500, f"The share link could not be {action}.")


def owned_trip_share(db: Client, trip_id: str, user_id: str) -> dict:
    result = db.table("trips").select("id,user_id,share_token,shared_at").eq("id", trip_id).maybe_single().execute()
    row = result.data if result else None
    if not row:
        raise HTTPException(404, "Trip not found.")
    if row["user_id"] != user_id:
        raise HTTPException(403, "Only the owner of a trip can share it.")
    return row


def share_payload(row: dict) -> dict:
    return {"shareToken": row.get("share_token"), "sharedAt": row.get("shared_at")}


@app.get("/api/v1/trips/{trip_id}/share")
def get_trip_share(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    try:
        return share_payload(owned_trip_share(db, trip_id, user["id"]))
    except HTTPException:
        raise
    except Exception as exc:
        raise sharing_error(exc, "loaded")


@app.post("/api/v1/trips/{trip_id}/share")
def create_trip_share(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    try:
        row = owned_trip_share(db, trip_id, user["id"])
        if row.get("share_token"):
            return share_payload(row)
        values = {"share_token": secrets.token_urlsafe(16), "shared_at": datetime.now(timezone.utc).isoformat()}
        result = db.table("trips").update(values).eq("id", trip_id).select("share_token,shared_at").maybe_single().execute()
        if not result or not result.data:
            raise HTTPException(404, "Trip not found.")
        return share_payload(result.data)
    except HTTPException:
        raise
    except Exception as exc:
        raise sharing_error(exc, "created")


@app.delete("/api/v1/trips/{trip_id}/share", status_code=204)
def delete_trip_share(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    try:
        row = owned_trip_share(db, trip_id, user["id"])
        if row.get("share_token"):
            db.table("trips").update({"share_token": None, "shared_at": None}).eq("id", trip_id).execute()
            invalidate(f"shared:{row['share_token']}")
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception as exc:
        raise sharing_error(exc, "removed")


@app.get("/api/v1/shared/{token}")
def get_shared_trip(token: str):
    """Public, read-only view of one shared trip. No account details, no prompt."""
    if not SHARE_TOKEN_RE.match(token):
        raise HTTPException(404, "This share link is not valid.")
    key = f"shared:{token}"
    hit = cached(key)
    if hit is not None:
        return hit
    try:
        result = create_client(SUPABASE_URL, SUPABASE_KEY).rpc("get_shared_trip", {"p_token": token}).execute()
    except Exception as exc:
        raise sharing_error(exc, "loaded")
    rows = result.data or []
    if not rows:
        raise HTTPException(404, "This trip is no longer shared, or the link is wrong.")
    row = rows[0]
    itinerary = row.get("itinerary") or {}
    payload = {"trip": {
        "title": row.get("title"),
        "destination": row.get("destination"),
        "duration": row.get("duration"),
        "travellers": row.get("travellers"),
        "budget": row.get("budget"),
        "currency": row.get("currency"),
        "start_date": row.get("start_date"),
        "end_date": row.get("end_date"),
        "shared_at": row.get("shared_at"),
        "itinerary": {k: itinerary.get(k) for k in SHARED_ITINERARY_KEYS if k in itinerary},
    }}
    cache_set(key, payload)
    return payload

def optional_planner_auth(authorization: str | None) -> None:
    """Sign-in rules and the per-user daily allowance for AI planning.

    - PLANNER_REQUIRE_AUTH=true: only signed-in users may spend AI quota.
    - Otherwise a valid token is optional; an invalid one is treated as anonymous.
    - A signed-in user is capped at PLANNER_DAILY_LIMIT_PER_USER requests a day, so one
      account cannot drain the AI key from many addresses.
    """
    required = os.getenv("PLANNER_REQUIRE_AUTH", "").lower() in {"1", "true", "yes"}
    if not required and not (authorization or "").strip():
        return
    try:
        user, _ = current_user(authorization)
    except HTTPException:
        if required:
            raise
        return
    if PLANNER_DAILY_LIMIT_PER_USER > 0:
        allowed, retry_after = planner_user_limiter.hit(str(user["id"]))
        if not allowed:
            raise HTTPException(
                429,
                "You have reached today's planning limit. Please try again tomorrow.",
                headers={"Retry-After": str(retry_after or 3600)},
            )


@app.post("/api/v1/plan/read-documents")
async def plan_read_documents(data: DocumentsRequest, authorization: str | None = Header(default=None)):
    """Reads tickets, bookings or plans and returns facts for the traveller to confirm. Nothing is stored."""
    if not os.getenv("OPENROUTER_API_KEY"):
        raise HTTPException(503, "OPENROUTER_API_KEY is not configured for the FastAPI service.")
    optional_planner_auth(authorization)
    return await read_documents(data)


@app.post("/api/v1/plan")
async def plan(data: PlannerRequest, authorization: str | None = Header(default=None)):
    if not os.getenv("OPENROUTER_API_KEY"):
        raise HTTPException(503, "OPENROUTER_API_KEY is not configured for the FastAPI service.")
    optional_planner_auth(authorization)
    return await create_plan(data)


def overview_prompt(data: PlannerRequest, duration: str) -> str:
    return f"""Return only a valid JSON object with this structure:
{{
"title":"string",
"destination":"string",
"overview":"string",
"duration":"{duration}",
"estimatedBudget":"string",
"currency":"{data.currency}",
"cities":[{{"name":"string","days":"string","description":"string","highlights":["string"]}}],
"practicalNotes":["string"]
}}
You are VOYAGE, a careful travel planner. Create the trip overview for exactly {duration}.
Respect the traveller's destination, budget, dates, party size and age group.
Allocate the {duration} across cities realistically (the city "days" values must add up to the trip length)
and account for arrival and departure travel time. estimatedBudget is the total for the whole party in {data.currency}.
estimatedBudget must be digits only: the expected total for the whole party.
All costs are estimates. Never claim live availability, confirmed bookings or exact schedules.
{timing_rules(data)}
TRIP REQUEST: {data.prompt}
TRAVELLERS: {data.travellers}
TOTAL BUDGET: {data.budget} {data.currency}
DATES: {dates_label(data)}
AGE GROUPS: {data.ageGroups or data.ageGroup}
CONVERSATION:
{history_text(data, limit=8, max_chars=2000)}"""


def day_prompt(
    data: PlannerRequest, trip: dict, day_number: int, total_days: int, previous_days: list,
    instruction: str = "", current_day: dict | None = None,
) -> str:
    position = "first (arrival) day" if day_number == 1 else "final (departure) day" if day_number == total_days else "a full day"
    change = ""
    if instruction:
        change = (
            f"\nTHE TRAVELLER ASKED FOR THIS CHANGE: {instruction[:1000]}\n"
            f"CURRENT VERSION OF THIS DAY (rewrite it to satisfy the change; keep what still fits):\n"
            f"{json.dumps(current_day or {}, ensure_ascii=False)[:6000]}\n"
        )
    return f"""Return only valid JSON in this structure:
{{"dailyItinerary":[{{"day":"Day {day_number}","location":"string","title":"string",
"activities":[{{"period":"morning|afternoon|evening|flexible","time":"string",
"title":"string","description":"string","duration":"string",
"estimatedCost":"string","localTip":"string","why":"one short sentence on why this suits the traveller","lat":0.0,"lng":0.0}}],
"transport":"string","stay":"string","stayCost":"string","transportCost":"string"}}]}}
Create exactly ONE detailed itinerary day: Day {day_number} of {total_days}. This is the {position}; plan its pace accordingly.{change}
DESTINATION: {trip['destination']}
TRIP OVERVIEW: {trip['overview']}
CITY ALLOCATION: {json.dumps(trip['cities'], ensure_ascii=False)}
TRAVELLERS: {data.travellers}
TOTAL BUDGET: {data.budget} {data.currency}
DATES: {dates_label(data)}
AGE GROUPS: {data.ageGroups or data.ageGroup}
ORIGINAL REQUEST: {data.prompt}
PREVIOUS DAYS (stay consistent with these locations and avoid repeating activities):
{json.dumps(previous_days, ensure_ascii=False)}
lat and lng are the approximate decimal coordinates of the activity's place (null if it has no fixed place).
stayCost is the accommodation cost for the whole party for this night (digits only; 0 on the departure day).
transportCost is local transport for the whole party for this day (digits only).
Include 3 or 4 useful activities, realistic travel distances, meal breaks,
rest, transport and accommodation guidance. Group nearby attractions.
Only move between cities when the city allocation says so, and include the transfer time.
Use sensible time windows, not fabricated confirmed schedules.
{timing_rules(data) if day_number in (1, total_days) else "estimatedCost must be digits only, the total for the whole party in the stated currency; use 0 for free."}
Costs are estimates for the stated party size in {data.currency}. Do not claim bookings or availability."""


@app.post("/api/v1/plan/stream")
async def plan_stream(data: PlannerRequest, request: Request, authorization: str | None = Header(default=None)):
    if data.mode == "discover":
        raise HTTPException(400, "Use the standard planner endpoint for destination discovery.")
    if not os.getenv("OPENROUTER_API_KEY"):
        raise HTTPException(503, "The AI planning service is not configured.")
    optional_planner_auth(authorization)

    total_days = resolve_trip_days(data)  # validates the date pair
    if total_days is None:
        raise HTTPException(400, "Please select a trip duration in days.")
    if not 1 <= total_days <= MAX_TRIP_DAYS:
        raise HTTPException(400, f"For reliable planning, choose between 1 and {MAX_TRIP_DAYS} days.")
    duration = duration_label(total_days, data.duration)
    deadline = time.monotonic() + PLANNER_STREAM_BUDGET_SECONDS

    async def events():
        def emit(event, **payload):
            return json.dumps({"event": event, **payload}, ensure_ascii=False) + "\n"

        try:
            yield emit("progress", message="Preparing your trip overview…", completed=0, total=total_days)

            overview, model = await generate_json(
                overview_prompt(data, duration), "itinerary", max_tokens=2500, timeout_seconds=40
            )
            required = ("title", "destination", "overview")
            if any(not isinstance(overview.get(k), str) or not overview[k].strip() for k in required):
                raise ValueError("The AI returned an incomplete trip overview.")

            notes = overview.get("practicalNotes")
            trip = {
                "title": overview["title"].strip()[:200],
                "destination": overview["destination"].strip()[:160],
                "overview": overview["overview"].strip()[:3000],
                "duration": duration,
                "estimatedBudget": str(overview.get("estimatedBudget") or data.budget)[:120],
                "currency": str(overview.get("currency") or data.currency)[:8],
                "cities": sanitise_cities(overview.get("cities")),
                "dailyItinerary": [],
                "practicalNotes": [str(n).strip()[:600] for n in notes if str(n).strip()][:20]
                if isinstance(notes, list) else [],
            }
            yield emit("overview", trip=trip, model=model)
            previous_days: list[dict] = []

            for day_number in range(1, total_days + 1):
                if await request.is_disconnected():
                    return
                remaining = deadline - time.monotonic()
                if remaining < 10:
                    yield emit(
                        "error",
                        message=f"Planning ran out of time after Day {day_number - 1}. "
                        "The completed days are shown; please retry for the rest.",
                    )
                    return
                yield emit(
                    "progress",
                    message=f"Creating Day {day_number} of {total_days}…",
                    completed=day_number - 1,
                    total=total_days,
                )
                result, _ = await generate_json(
                    day_prompt(data, trip, day_number, total_days, previous_days),
                    "itinerary", max_tokens=2500, timeout_seconds=min(40, remaining - 5),
                )
                days = result.get("dailyItinerary")
                if isinstance(days, dict):
                    days = [days]
                if not isinstance(days, list) or len(days) != 1:
                    raise ValueError(f"The AI did not return a valid Day {day_number}.")
                day = sanitise_day(days[0], day_number, trip["destination"])
                trip["dailyItinerary"].append(day)
                previous_days.append({
                    "day": day["day"],
                    "location": day["location"],
                    "activities": [a["title"] for a in day["activities"]],
                })
                yield emit("day", day=day, completed=day_number, total=total_days,
                           message=f"Day {day_number} is ready.")

            yield emit("complete", trip=trip, model=model, provider="openrouter")

        except HTTPException as exc:
            logger.warning("Staged itinerary generation stopped: %s", exc.detail)
            yield emit("error", message=str(exc.detail))
        except Exception:
            logger.exception("Staged itinerary generation failed")
            yield emit(
                "error",
                message="We couldn't complete this itinerary. Please retry; your destination selection and trip details are still available.",
            )

    return StreamingResponse(
        events(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )

@app.post("/api/v1/plan/refine")
async def plan_refine(data: RefineRequest, authorization: str | None = Header(default=None)):
    """Apply a change to an existing plan by regenerating only the days it affects."""
    if not os.getenv("OPENROUTER_API_KEY"):
        raise HTTPException(503, "The AI planning service is not configured.")
    optional_planner_auth(authorization)
    trip = data.trip
    days = trip.get("dailyItinerary")
    if not isinstance(days, list) or not 1 <= len(days) <= MAX_TRIP_DAYS:
        raise HTTPException(400, "This plan has no valid days to change.")
    if len(json.dumps(trip, ensure_ascii=False)) > 300_000:
        raise HTTPException(400, "This plan is too large to edit.")
    for key in ("destination", "overview"):
        if not isinstance(trip.get(key), str):
            raise HTTPException(400, "This plan is missing its destination or overview.")
    trip.setdefault("cities", [])
    total = len(days)

    targets = sorted({n for n in data.dayNumbers if 1 <= n <= total}) or days_from_text(data.instruction, total)
    summary = ""
    if not targets:
        outline = "\n".join(
            f"Day {i + 1}: {d.get('title', '')} ({d.get('location', '')})" for i, d in enumerate(days) if isinstance(d, dict)
        )
        routed, _ = await generate_json(
            f"""Return only JSON: {{"days":[numbers],"summary":"string"}}.
A traveller wants to change their {total}-day plan for {trip['destination']}.
PLAN:
{outline}
CHANGE REQUEST: {data.instruction}
List the day numbers that must change to satisfy the request (all of them if it affects the whole trip,
for example a lower budget or a slower pace). summary is one short sentence describing the change.""",
            "itinerary", max_tokens=300, timeout_seconds=25,
        )
        raw = routed.get("days")
        targets = sorted({int(n) for n in raw if isinstance(n, (int, float)) and 1 <= int(n) <= total}) if isinstance(raw, list) else []
        summary = str(routed.get("summary") or "")[:300]
    if not targets:
        raise HTTPException(422, "Tell VOYAGE which day to change, for example \"make Day 2 slower\".")

    deadline = time.monotonic() + 110
    new_days = list(days)
    for n in targets:
        if deadline - time.monotonic() < 12:
            raise HTTPException(503, "Updating the plan took too long. Try changing fewer days at once.")
        others = [
            {"day": f"Day {i + 1}", "location": d.get("location", ""), "activities": [a.get("title", "") for a in d.get("activities", []) if isinstance(a, dict)]}
            for i, d in enumerate(new_days) if i != n - 1 and isinstance(d, dict)
        ]
        result, _ = await generate_json(
            day_prompt(data, trip, n, total, others, instruction=data.instruction, current_day=new_days[n - 1]),
            "itinerary", max_tokens=2500, timeout_seconds=min(40, deadline - time.monotonic() - 5),
        )
        returned = result.get("dailyItinerary")
        if isinstance(returned, dict):
            returned = [returned]
        if not isinstance(returned, list) or len(returned) != 1:
            raise HTTPException(502, f"The AI did not return a valid Day {n}.")
        try:
            new_days[n - 1] = sanitise_day(returned[0], n, trip["destination"])
        except ValueError as exc:
            raise HTTPException(502, str(exc)) from None

    updated = {**trip, "dailyItinerary": new_days}
    return {
        "trip": updated,
        "changedDays": targets,
        "summary": summary or f"Updated {'Day ' + str(targets[0]) if len(targets) == 1 else str(len(targets)) + ' days'} as you asked.",
    }


@app.get("/")
def root():
    return {"service": APP_NAME, "health": "/health"}


# Imported last: app.extended imports current_user/valid_uuid from this module.
from app.extended import router as extended_router  # noqa: E402

app.include_router(extended_router)
