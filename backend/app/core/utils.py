from uuid import UUID

from fastapi import HTTPException


def valid_uuid(value: str) -> str:
    try:
        return str(UUID(value))
    except ValueError:
        raise HTTPException(400, "The id must be a valid UUID.")
