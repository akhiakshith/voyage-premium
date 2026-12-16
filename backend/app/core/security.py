import re

from fastapi import HTTPException
from supabase import Client

from app.core.config import SUPABASE_KEY, SUPABASE_URL
from app.integrations.supabase import create_auth_client, create_user_database


def authenticated_context(authorization: str | None) -> tuple[dict, Client]:
    match = re.match(r"^Bearer\s+(.+)$", authorization or "", re.I)
    if not match:
        raise HTTPException(401, "A valid bearer token is required.")

    token = match.group(1)
    if not SUPABASE_URL or not SUPABASE_KEY:
        raise HTTPException(503, "The database service is not configured.")

    db = create_user_database(token)
    try:
        user = create_auth_client().auth.get_user(token).user
    except Exception:
        raise HTTPException(401, "Your session is invalid or has expired. Please sign in again.")
    if not user:
        raise HTTPException(401, "Your session is invalid or has expired. Please sign in again.")
    return {"id": user.id, "email": user.email}, db
