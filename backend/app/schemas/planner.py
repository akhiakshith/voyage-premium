from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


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


MAX_DOC_IMAGES = 3
MAX_DOC_PDFS = 2
MAX_DOC_TEXT = 30000
MAX_IMAGE_DATA_CHARS = 1_300_000   # about 950 KB of image once decoded
MAX_PDF_DATA_CHARS = 3_000_000     # about 2.2 MB of PDF once decoded
MAX_DOC_TOTAL_CHARS = 4_600_000    # stays under the host's request body limit


class PdfFile(BaseModel):
    model_config = ConfigDict(extra="ignore")
    filename: str = Field(default="document.pdf", max_length=120)
    data: str = Field(max_length=MAX_PDF_DATA_CHARS)

    @field_validator("data")
    @classmethod
    def must_be_pdf(cls, value: str) -> str:
        if not value.startswith("data:application/pdf;base64,"):
            raise ValueError("That file is not a PDF.")
        return value


class DocumentsRequest(BaseModel):
    """Things a traveller wants VOYAGE to read: tickets, bookings, notes or screenshots.
    Everything is size-limited because it is passed to the AI provider."""

    model_config = ConfigDict(extra="ignore")
    text: str = Field(default="", max_length=MAX_DOC_TEXT)
    images: list[str] = Field(default_factory=list, max_length=MAX_DOC_IMAGES)
    pdfs: list[PdfFile] = Field(default_factory=list, max_length=MAX_DOC_PDFS)

    @field_validator("images")
    @classmethod
    def images_are_images(cls, value: list[str]) -> list[str]:
        for item in value:
            if len(item) > MAX_IMAGE_DATA_CHARS:
                raise ValueError("One of the images is too large.")
            if not item.startswith(("data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64,")):
                raise ValueError("Images must be JPEG, PNG or WebP.")
        return value

    @model_validator(mode="after")
    def something_to_read(self) -> "DocumentsRequest":
        if not (self.text.strip() or self.images or self.pdfs):
            raise ValueError("Add a file or some text to read.")
        total = len(self.text) + sum(len(i) for i in self.images) + sum(len(p.data) for p in self.pdfs)
        if total > MAX_DOC_TOTAL_CHARS:
            raise ValueError("These files are too large together. Try fewer or smaller files.")
        return self
