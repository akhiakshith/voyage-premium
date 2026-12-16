from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class SavedItem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    item_type: str
    item_key: str = Field(min_length=1, max_length=180)
    title: str = Field(min_length=1, max_length=160)
    subtitle: str | None = Field(default=None, max_length=240)
    metadata: dict[str, Any] = Field(default_factory=dict)
