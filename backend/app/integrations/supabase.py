from supabase import Client, create_client

from app.core.config import SUPABASE_KEY, SUPABASE_URL


def create_auth_client() -> Client:
    if not SUPABASE_URL or not SUPABASE_KEY:
        from fastapi import HTTPException

        raise HTTPException(503, "The database service is not configured.")
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def create_user_database(token: str) -> Client:
    return create_auth_client().postgrest.auth(token)
