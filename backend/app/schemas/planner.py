from pydantic import BaseModel, ConfigDict, Field


class PlannerRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")
    prompt: str = Field(min_length=1, max_length=4000)
    mode: str = "itinerary"
    duration: str = "To confirm"
    travellers: str = "To confirm"
    budget: str = "To confirm"
    currency: str = "INR"
    startDate: str = ""
    endDate: str = ""
    ageGroup: str = "To confirm"
    ageGroups: str = "To confirm"
    messages: list[dict[str, str]] = Field(default_factory=list)
