from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator


class ChatTurn(BaseModel):
    model_config = ConfigDict(extra="ignore")
    role: str = Field(default="user", max_length=20)
    content: str = Field(default="", max_length=8000)


class PlannerRequest(BaseModel):
    """Planner input. Every free-text field is length-limited because all of it is
    interpolated into the LLM prompt (cost and prompt-injection surface)."""

    model_config = ConfigDict(extra="ignore")
    prompt: str = Field(min_length=1, max_length=4000)
    mode: str = Field(default="itinerary", pattern="^(itinerary|discover)$")
    duration: str = Field(default="To confirm", max_length=40)
    travellers: str = Field(default="To confirm", max_length=40)
    budget: str = Field(default="To confirm", max_length=60)
    currency: str = Field(default="INR", max_length=8)
    startDate: str = Field(default="", max_length=10)
    endDate: str = Field(default="", max_length=10)
    ageGroup: str = Field(default="To confirm", max_length=80)
    ageGroups: str = Field(default="To confirm", max_length=120)
    arrivalTime: str = Field(default="Not sure", max_length=40)
    departureTime: str = Field(default="Not sure", max_length=40)
    messages: list[ChatTurn] = Field(default_factory=list, max_length=40)

    @field_validator("prompt")
    @classmethod
    def prompt_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Describe the trip you want to plan.")
        return value


class RefineRequest(PlannerRequest):
    """Change an existing plan. Only the affected days are regenerated."""

    trip: dict[str, Any]
    instruction: str = Field(min_length=2, max_length=1000)
    dayNumbers: list[int] = Field(default_factory=list, max_length=21)
