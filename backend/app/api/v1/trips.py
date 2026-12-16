import json

from fastapi import APIRouter, Depends, HTTPException, Response

from app.core.cache import cache_set, cached, invalidate
from app.core.dependencies import current_user
from app.core.utils import valid_uuid
from app.schemas.trips import TripCreate, TripPatch


router = APIRouter(prefix="/api/v1")
TRIP_SELECT = "id,user_id,title,destination,duration,travellers,budget,currency,status,start_date,end_date,itinerary,created_at,updated_at"
VALID_STATUSES = {"draft", "planned", "upcoming", "completed", "archived"}


@router.get("/trips")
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


@router.post("/trips", status_code=201)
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


@router.get("/trips/{trip_id}")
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


@router.patch("/trips/{trip_id}")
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


@router.delete("/trips/{trip_id}", status_code=204)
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
