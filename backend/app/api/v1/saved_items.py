import json

from fastapi import APIRouter, Depends, HTTPException, Response

from app.core.cache import cache_set, cached, invalidate
from app.core.dependencies import current_user
from app.core.utils import valid_uuid
from app.schemas.saved_items import SavedItem


router = APIRouter(prefix="/api/v1")
SAVED_SELECT = "id,item_type,item_key,title,subtitle,metadata,created_at"


@router.get("/saved-items")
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


@router.post("/saved-items", status_code=201)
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


@router.delete("/saved-items/{item_id}", status_code=204)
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
