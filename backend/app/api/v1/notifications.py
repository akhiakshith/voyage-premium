from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException

from app.core.dependencies import current_user
from app.core.utils import valid_uuid
from app.schemas.notifications import NotificationRead


router = APIRouter(prefix="/api/v1")


@router.get("/notifications")
def list_notifications(auth=Depends(current_user)):
    user, db = auth
    try:
        result = db.table("notifications").select(
            "id,category,title,detail,read_at,created_at"
        ).order("created_at", desc=True).limit(100).execute()
        return {"notifications": result.data or []}
    except Exception:
        raise HTTPException(500, "Your notifications could not be loaded.")


@router.patch("/notifications/{notification_id}")
def mark_notification(notification_id: str, payload: NotificationRead, auth=Depends(current_user)):
    user, db = auth
    notification_id = valid_uuid(notification_id)
    read_at = datetime.now(timezone.utc).isoformat() if payload.read else None
    try:
        result = db.table("notifications").update({"read_at": read_at}).eq(
            "id", notification_id
        ).select("id,read_at").maybe_single().execute()
        if not result.data:
            raise HTTPException(404, "Notification not found.")
        return {"notification": result.data}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "The notification could not be updated.")
