from pydantic import BaseModel, ConfigDict, Field


class DocumentCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    file_name: str = Field(min_length=1, max_length=255)
    mime_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=0, le=15 * 1024 * 1024)


class DocumentRegister(BaseModel):
    model_config = ConfigDict(extra="forbid")
    file_name: str = Field(min_length=1, max_length=255)
    object_path: str = Field(min_length=1, max_length=512)
    mime_type: str = Field(min_length=1, max_length=120)
    size_bytes: int = Field(ge=0, le=15 * 1024 * 1024)
