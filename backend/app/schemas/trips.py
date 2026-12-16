from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class TripCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=1, max_length=160)
    destination: str = Field(min_length=1, max_length=160)
    duration: str | None = Field(default=None, max_length=80)
    budget: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=8)
    travellers: int | None = Field(default=None, ge=1, le=50)
    status: str = "draft"
    start_date: str | None = None
    end_date: str | None = None
    itinerary: dict[str, Any] | list[Any] | None = None


class TripPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str | None = Field(default=None, max_length=160)
    destination: str | None = Field(default=None, max_length=160)
    duration: str | None = Field(default=None, max_length=80)
    budget: str | None = Field(default=None, max_length=80)
    currency: str | None = Field(default=None, max_length=8)
    travellers: int | None = Field(default=None, ge=1, le=50)
    status: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    itinerary: dict[str, Any] | list[Any] | None = None
