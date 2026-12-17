from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from app.main import current_user, valid_uuid

router = APIRouter(prefix="/api/v1")


class SupportRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=10, max_length=5000)


class InvitationCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=3, max_length=254)
    role: str = Field(pattern="^(editor|viewer)$")


class InvitationAccept(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=20, max_length=256)


class NotificationRead(BaseModel):
    model_config = ConfigDict(extra="forbid")
    read: bool = True


class DocumentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    file_name: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=0, le=15 * 1024 * 1024)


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
        if not result or not result.data:
            raise HTTPException(404, "Notification not found.")
        return {"notification": result.data}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "The notification could not be updated.")


@router.get("/wallet/documents")
def list_documents(auth=Depends(current_user)):
    user, db = auth
    try:
        result = db.table("travel_documents").select(
            "id,file_name,object_path,mime_type,size_bytes,created_at"
        ).order("created_at", desc=True).execute()
        return {"documents": result.data or []}
    except Exception:
        raise HTTPException(500, "Your travel documents could not be loaded.")


@router.post("/wallet/documents/upload-url", status_code=201)
def create_document_upload(payload: DocumentCreate, auth=Depends(current_user)):
    user, db = auth
    allowed = {"application/pdf", "image/jpeg", "image/png", "image/webp", "text/plain"}
    if payload.mime_type not in allowed:
        raise HTTPException(400, "This document file type is not supported.")
    suffix = payload.file_name.rsplit(".", 1)[-1].lower() if "." in payload.file_name else "bin"
    object_path = f'{user["id"]}/{secrets.token_hex(16)}.{suffix}'
    try:
        signed = db.storage.from_("travel-documents").create_signed_upload_url(object_path)
        return {"path": object_path, "upload": signed}
    except Exception:
        raise HTTPException(503, "A secure upload link could not be created.")


@router.post("/wallet/documents", status_code=201)
def register_document(payload: DocumentCreate, auth=Depends(current_user)):
    user, db = auth
    raise HTTPException(400, "Use the upload completion endpoint with the storage path returned by upload-url.")


class DocumentRegister(BaseModel):
    model_config = ConfigDict(extra="forbid")
    file_name: str = Field(min_length=1, max_length=255)
    object_path: str = Field(min_length=1, max_length=512)
    mime_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=0, le=15 * 1024 * 1024)


@router.post("/wallet/documents/complete", status_code=201)
def complete_document_upload(payload: DocumentRegister, auth=Depends(current_user)):
    user, db = auth
    if not payload.object_path.startswith(f'{user["id"]}/') or ".." in payload.object_path:
        raise HTTPException(403, "The document path is not owned by this account.")
    try:
        result = db.table("travel_documents").insert({
            **payload.model_dump(), "user_id": user["id"]
        }).select("id,file_name,object_path,mime_type,size_bytes,created_at").single().execute()
        return {"document": result.data}
    except Exception:
        raise HTTPException(500, "The uploaded document could not be registered.")


@router.get("/wallet/documents/{document_id}/download-url")
def document_download_url(document_id: str, auth=Depends(current_user)):
    user, db = auth
    document_id = valid_uuid(document_id)
    try:
        row = db.table("travel_documents").select("object_path").eq(
            "id", document_id
        ).maybe_single().execute()
        if not row or not row.data:
            raise HTTPException(404, "Document not found.")
        signed = db.storage.from_("travel-documents").create_signed_url(row.data["object_path"], 300)
        return {"download": signed}
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(503, "A secure download link could not be created.")


@router.delete("/wallet/documents/{document_id}", status_code=204)
def delete_document(document_id: str, auth=Depends(current_user)):
    user, db = auth
    document_id = valid_uuid(document_id)
    try:
        row = db.table("travel_documents").select("object_path").eq(
            "id", document_id
        ).maybe_single().execute()
        if not row or not row.data:
            raise HTTPException(404, "Document not found.")
        db.storage.from_("travel-documents").remove([row.data["object_path"]])
        db.table("travel_documents").delete().eq("id", document_id).execute()
        from fastapi import Response
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "The document could not be deleted.")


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
        if not result or not result.data:
            raise HTTPException(404, "Invitation not found.")
        from fastapi import Response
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
