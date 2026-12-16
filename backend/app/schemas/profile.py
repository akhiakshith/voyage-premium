from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class ProfilePatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str | None = Field(default=None, max_length=120)
    home_city: str | None = Field(default=None, max_length=120)
    preferred_language: str | None = Field(default=None, max_length=40)
    travel_preferences: dict[str, Any] | None = None
