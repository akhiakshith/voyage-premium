import secrets

from fastapi import APIRouter, Depends, HTTPException, Response

from app.core.dependencies import current_user
from app.core.utils import valid_uuid
from app.schemas.wallet import DocumentCreate, DocumentRegister


router = APIRouter(prefix="/api/v1")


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
        if not row.data:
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
        if not row.data:
            raise HTTPException(404, "Document not found.")
        db.storage.from_("travel-documents").remove([row.data["object_path"]])
        db.table("travel_documents").delete().eq("id", document_id).execute()
        return Response(status_code=204)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(500, "The document could not be deleted.")
