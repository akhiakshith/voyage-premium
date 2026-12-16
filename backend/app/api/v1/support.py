from fastapi import APIRouter, Depends, HTTPException

from app.core.dependencies import current_user
from app.schemas.support import SupportRequest


router = APIRouter(prefix="/api/v1")


@router.post("/support-requests", status_code=201)
def create_support_request(payload: SupportRequest, auth=Depends(current_user)):
    user, db = auth
    try:
        result = db.table("support_requests").insert({
            "user_id": user["id"], "email": user.get("email") or "", "message": payload.message
        }).select("id,email,message,status,created_at").single().execute()
        return {"request": result.data}
    except Exception:
        raise HTTPException(500, "Your support request could not be submitted.")


@router.get("/support-requests")
def list_support_requests(auth=Depends(current_user)):
    user, db = auth
    try:
        result = db.table("support_requests").select(
            "id,email,message,status,created_at"
        ).eq("user_id", user["id"]).order("created_at", desc=True).execute()
        return {"requests": result.data or []}
    except Exception:
        raise HTTPException(500, "Your support requests could not be loaded.")
