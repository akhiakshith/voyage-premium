import hashlib
import secrets

from fastapi import APIRouter, Depends, HTTPException, Response

from app.core.dependencies import current_user
from app.core.utils import valid_uuid
from app.schemas.collaboration import InvitationAccept, InvitationCreate


router = APIRouter(prefix="/api/v1")


@router.get("/trips/{trip_id}/members")
def list_trip_members(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    try:
        result = db.table("trip_members").select(
            "id,trip_id,user_id,email,role,created_at"
        ).eq("trip_id", trip_id).order("created_at").execute()
        return {"members": result.data or []}
    except Exception:
        raise HTTPException(500, "Trip members could not be loaded.")


@router.get("/trips/{trip_id}/invitations")
def list_trip_invitations(trip_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    try:
        result = db.table("trip_invitations").select(
            "id,trip_id,invited_email,role,expires_at,accepted_at,created_at"
        ).eq("trip_id", trip_id).order("created_at", desc=True).execute()
        return {"invitations": result.data or []}
    except Exception:
        raise HTTPException(500, "Trip invitations could not be loaded.")


@router.post("/trips/{trip_id}/invitations", status_code=201)
def create_trip_invitation(trip_id: str, payload: InvitationCreate, auth=Depends(current_user)):
    user, db = auth
    trip_id = valid_uuid(trip_id)
    token = secrets.token_urlsafe(36)
    token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    email = payload.email.strip().lower()
    try:
        result = db.table("trip_invitations").insert({
            "trip_id": trip_id, "invited_email": email, "role": payload.role,
            "token_hash": token_hash, "invited_by": user["id"]
        }).select("id,trip_id,invited_email,role,expires_at,created_at").single().execute()
        return {"invitation": result.data, "token": token}
    except Exception:
        raise HTTPException(500, "The trip invitation could not be created.")


@router.delete("/trips/{trip_id}/invitations/{invitation_id}", status_code=204)
def revoke_trip_invitation(trip_id: str, invitation_id: str, auth=Depends(current_user)):
    user, db = auth
    trip_id, invitation_id = valid_uuid(trip_id), valid_uuid(invitation_id)
    try:
        result = db.table("trip_invitations").delete().eq(
            "id", invitation_id
        ).eq("trip_id", trip_id).select("id").maybe_single().execute()
        if not result.data:
            raise HTTPException(404, "Invitation not found.")
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "The invitation could not be revoked.")


@router.post("/trips/invitations/accept")
def accept_trip_invitation(payload: InvitationAccept, auth=Depends(current_user)):
    user, db = auth
    try:
        result = db.rpc("accept_trip_invitation", {"p_token": payload.token}).execute()
        return {"trip_id": result.data}
    except Exception:
        raise HTTPException(400, "This invitation is invalid, expired, already used, or belongs to another email address.")
