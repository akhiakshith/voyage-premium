from __future__ import annotations

import asyncio
import json
import os
import re
import time
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from supabase import Client, create_client
from app.integrations.openrouter import generate_json

APP_NAME = "voyage-api"
SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_ANON_KEY") or os.getenv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
FRONTEND_URLS = [v.strip() for v in os.getenv("FRONTEND_URL", "http://localhost:3000").split(",") if v.strip()]
RATE_LIMIT = int(os.getenv("RATE_LIMIT_PER_MINUTE", "100"))

app = FastAPI(title="VOYAGE API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_URLS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# Instance-local fallback limiter. Use Redis in multi-instance production.
_rate_buckets: dict[str, list[float]] = {}
_cache: dict[str, tuple[float, Any]] = {}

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
    client = request.client.host if request.client else "unknown"
    now = time.time()
    bucket = [stamp for stamp in _rate_buckets.get(client, []) if now - stamp < 60]
    if request.url.path.startswith("/api/v1/"):
        if len(bucket) >= RATE_LIMIT:
            return Response(
                content=json.dumps({"error": "Too many requests. Please try again later."}),
                status_code=429, media_type="application/json",
                headers={"Retry-After": "60"},
            )
        bucket.append(now)
        _rate_buckets[client] = bucket
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    if request_id:
        response.headers["X-Request-ID"] = request_id
    return response

@app.get("/health")
@app.get("/api/v1/health")
def health():
    return {"status": "healthy", "service": APP_NAME, "timestamp": datetime.now(timezone.utc).isoformat()}

def cached(key: str):
    value = _cache.get(key)
    if value and value[0] > time.time():
        return value[1]
    _cache.pop(key, None)
    return None

def cache_set(key: str, value: Any):
    _cache[key] = (time.time() + 30, value)

def invalidate(*keys: str):
    for key in keys:
        _cache.pop(key, None)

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

class PlannerRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    prompt: str = Field(min_length=1, max_length=4000)
    mode: str = "itinerary"
    duration: str = "To confirm"
    travellers: str = "To confirm"
    budget: str = "To confirm"
    currency: str = "INR"
    startDate: str = ""
    endDate: str = ""
    ageGroup: str = "To confirm"
    ageGroups: str = "To confirm"
    messages: list[dict[str, str]] = Field(default_factory=list)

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
        payload = {"profile": result.data}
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
        if not result.data:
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
        if not result.data:
            raise HTTPException(404, "Trip not found.")
        payload = {"trip": result.data}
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
        if not result.data:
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
        if not result.data:
            raise HTTPException(404, "Trip not found.")
        invalidate(f"user:{user['id']}:trips:list", f"user:{user['id']}:trips:{trip_id}")
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "Your trip could not be deleted.")

def resolve_duration(prompt: str, selected: str) -> str:
    days = re.search(r"\b(\d{1,2})\s*[- ]?days?\b", prompt, re.I)
    if days:
        return f"{int(days.group(1))} days"
    weeks = re.search(r"\b(\d{1,2})\s*[- ]?weeks?\b", prompt, re.I)
    if weeks:
        return f"{int(weeks.group(1)) * 7} days"
    return selected

def planner_prompt(data: PlannerRequest) -> str:
    history = "\n".join(
        f"{m.get('role','user').upper()}: {m.get('content','')[:4000]}"
        for m in data.messages[-12:] if m.get("role") in {"user", "assistant"}
    )
    duration = resolve_duration(data.prompt, data.duration)
    if data.mode == "discover":
        return f"""You are VOYAGE, an expert travel discovery planner. Recommend 3 to 5 distinct, practical destinations. Respect duration, travellers, total budget, currency, dates and age group. Explain specifically why each fits. Give realistic approximate total trip budgets, not live quotes. Never invent bookings, live availability, schedules or prices. Return only JSON object with key destinations, an array of objects containing name,country,tagline,description,whyItFits,estimatedBudget,currency,bestFor,highlights,latitude,longitude.
REQUEST: {data.prompt}
DURATION: {duration}; TRAVELLERS: {data.travellers}; TOTAL BUDGET: {data.budget} {data.currency}; DATES: {data.startDate or 'To confirm'} to {data.endDate or 'To confirm'}; AGE GROUP: {data.ageGroups or data.ageGroup}
HISTORY: {history}"""
    return f"""You are VOYAGE, an expert travel designer. Produce a detailed, realistic itinerary. Follow the latest request and history; respect budget, traveller count and exact duration; create exactly the requested number of days; group nearby attractions; include realistic travel times, meal breaks, rest, local experiences, transport, stay neighbourhoods and practical notes. All costs are estimates, never claim bookings or live availability. Avoid vague activities and fabricated schedules. Return only JSON matching this shape:
{{"title":"string","destination":"string","overview":"string","duration":"string","estimatedBudget":"string","currency":"string","cities":[{{"name":"string","days":"string","description":"string","highlights":["string"]}}],"dailyItinerary":[{{"day":"Day 1","location":"string","title":"string","activities":[{{"period":"morning|afternoon|evening|flexible","time":"string","title":"string","description":"string","duration":"string","estimatedCost":"string","localTip":"string"}}],"transport":"string","stay":"string"}}],"practicalNotes":["string"]}}
TRIP DETAILS: {duration}; travellers={data.travellers}; budget={data.budget} {data.currency}; dates={data.startDate or 'To confirm'} to {data.endDate or 'To confirm'}; age={data.ageGroup}
HISTORY: {history}
LATEST REQUEST: {data.prompt}"""

@app.post("/api/v1/plan")
async def plan(data: PlannerRequest, request: Request):
    provider = "openrouter"
    openrouter_key = os.getenv("OPENROUTER_API_KEY")
    if not openrouter_key:
        raise HTTPException(503, "OPENROUTER_API_KEY is not configured for the FastAPI service.")
    if bool(data.startDate) != bool(data.endDate):
        raise HTTPException(400, "Please provide both a start date and an end date, or leave both blank.")
    if data.startDate and data.endDate and data.endDate < data.startDate:
        raise HTTPException(400, "Your return date must be on or after your departure date.")
    prompt = planner_prompt(data)
    parsed, model = await generate_json(prompt, data.mode)

    if data.mode == "discover":
        destinations = parsed.get("destinations")
        if not isinstance(destinations, list) or not 3 <= len(destinations) <= 5:
            raise HTTPException(502, "OpenRouter returned an invalid destination response.")
        return {"destinations": destinations, "model": model, "provider": "openrouter"}

    days = parsed.get("dailyItinerary")
    requested_days = re.search(r"\d+", resolve_duration(data.prompt, data.duration))
    if not isinstance(days, list) or not days:
        raise HTTPException(502, "OpenRouter returned an itinerary without any days.")
    if requested_days and len(days) != int(requested_days.group()):
        raise HTTPException(502, "OpenRouter returned the wrong number of itinerary days.")
    return {"trip": parsed, "model": model, "provider": "openrouter"}


@app.post("/api/v1/plan/stream")
async def plan_stream(data: PlannerRequest, request: Request):
    if data.mode == "discover":
        raise HTTPException(400, "Use the standard planner endpoint for destination discovery.")

    if not os.getenv("OPENROUTER_API_KEY"):
        raise HTTPException(503, "The AI planning service is not configured.")

    if bool(data.startDate) != bool(data.endDate):
        raise HTTPException(400, "Please provide both travel dates or leave both blank.")
    if data.startDate and data.endDate and data.endDate < data.startDate:
        raise HTTPException(400, "Your return date must be on or after departure.")

    duration = resolve_duration(data.prompt, data.duration)
    match = re.search(r"\d+", duration)
    if not match:
        raise HTTPException(400, "Please select a trip duration in days.")
    total_days = int(match.group())
    if not 1 <= total_days <= 21:
        raise HTTPException(400, "For reliable planning, choose between 1 and 21 days.")

    async def events():
        def emit(event, **payload):
            return json.dumps({"event": event, **payload}, ensure_ascii=False) + "\n"

        try:
            yield emit("progress", message="Preparing your trip overview…", completed=0, total=total_days)

            history = "\n".join(
                f"{m.get('role', 'user').upper()}: {m.get('content', '')[:2000]}"
                for m in data.messages[-8:]
                if m.get("role") in {"user", "assistant"}
            )

            overview_prompt = f"""Return only a valid JSON object with this structure:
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
Include realistic city allocation and useful practical notes. All costs are estimates.
Never claim live availability, confirmed bookings or exact schedules.
TRIP REQUEST: {data.prompt}
TRAVELLERS: {data.travellers}
TOTAL BUDGET: {data.budget} {data.currency}
DATES: {data.startDate or 'Flexible'} to {data.endDate or 'Flexible'}
AGE GROUPS: {data.ageGroups or data.ageGroup}
CONVERSATION:
{history}"""

            overview, model = await generate_json(
                overview_prompt, "itinerary", max_tokens=2500, timeout_seconds=40
            )

            required = ("title", "destination", "overview")
            if any(not isinstance(overview.get(k), str) or not overview[k].strip() for k in required):
                raise ValueError("The AI returned an incomplete trip overview.")

            cities = overview.get("cities")
            notes = overview.get("practicalNotes")
            if not isinstance(cities, list):
                cities = []
            if not isinstance(notes, list):
                notes = []

            trip = {
                "title": overview["title"],
                "destination": overview["destination"],
                "overview": overview["overview"],
                "duration": duration,
                "estimatedBudget": str(overview.get("estimatedBudget") or data.budget),
                "currency": str(overview.get("currency") or data.currency),
                "cities": cities,
                "dailyItinerary": [],
                "practicalNotes": notes,
            }

            yield emit("overview", trip=trip, model=model)
            previous_days = []

            for day_number in range(1, total_days + 1):
                if await request.is_disconnected():
                    return

                yield emit(
                    "progress",
                    message=f"Creating Day {day_number} of {total_days}…",
                    completed=day_number - 1,
                    total=total_days,
                )

                day_prompt = f"""Return only valid JSON in this structure:
{{"dailyItinerary":[{{"day":"Day {day_number}","location":"string","title":"string",
"activities":[{{"period":"morning|afternoon|evening|flexible","time":"string",
"title":"string","description":"string","duration":"string",
"estimatedCost":"string","localTip":"string"}}],
"transport":"string","stay":"string"}}]}}
Create exactly ONE detailed itinerary day: Day {day_number} of {total_days}.
DESTINATION: {trip['destination']}
TRIP OVERVIEW: {trip['overview']}
CITY ALLOCATION: {json.dumps(cities, ensure_ascii=False)}
TRAVELLERS: {data.travellers}
TOTAL BUDGET: {data.budget} {data.currency}
DATES: {data.startDate or 'Flexible'} to {data.endDate or 'Flexible'}
AGE GROUPS: {data.ageGroups or data.ageGroup}
ORIGINAL REQUEST: {data.prompt}
PREVIOUS DAYS (avoid repeating activities):
{json.dumps(previous_days, ensure_ascii=False)}
Include 3 or 4 useful activities, realistic travel distances, meal breaks,
rest, transport and accommodation guidance. Group nearby attractions.
Use sensible time windows, not fabricated confirmed schedules.
Costs are estimates for the stated party size. Do not claim bookings or availability."""

                result, day_model = await generate_json(
                    day_prompt, "itinerary", max_tokens=2500, timeout_seconds=40
                )
                days = result.get("dailyItinerary")
                if not isinstance(days, list) or len(days) != 1:
                    raise ValueError(f"The AI did not return a valid Day {day_number}.")

                day = days[0]
                activities = day.get("activities")
                if not isinstance(activities, list) or not activities:
                    raise ValueError(f"Day {day_number} has no valid activities.")

                day["day"] = f"Day {day_number}"
                trip["dailyItinerary"].append(day)
                previous_days.append({
                    "day": day["day"],
                    "location": day.get("location", ""),
                    "activities": [
                        a.get("title", "") for a in activities if isinstance(a, dict)
                    ],
                })

                yield emit(
                    "day",
                    day=day,
                    completed=day_number,
                    total=total_days,
                    message=f"Day {day_number} is ready.",
                )

            yield emit("complete", trip=trip, model=model, provider="openrouter")

        except HTTPException as exc:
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
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )

@app.get("/")
def root():
    return {"service": APP_NAME, "docs": "/docs", "health": "/health"}


from app.extended import router as extended_router
app.include_router(extended_router)
