from fastapi import Header
from supabase import Client

from app.core.security import authenticated_context


def current_user(
    authorization: str | None = Header(default=None),
) -> tuple[dict, Client]:
    return authenticated_context(authorization)
