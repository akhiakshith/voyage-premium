from fastapi import APIRouter, Depends, HTTPException

from app.core.cache import cache_set, cached, invalidate
from app.core.dependencies import current_user
from app.schemas.profile import ProfilePatch


router = APIRouter(prefix="/api/v1")
PROFILE_SELECT = "id,full_name,home_city,preferred_language,travel_preferences,created_at,updated_at"


@router.get("/profile")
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


@router.patch("/profile")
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
