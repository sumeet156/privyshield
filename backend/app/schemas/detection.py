from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.redaction import RedactionBBox


class PIIDetection(BaseModel):
    id: str = Field(min_length=1)
    type: str = Field(min_length=1)
    value: str = Field(min_length=1)
    page_number: int = Field(gt=0)
    bboxes: list[RedactionBBox] = Field(min_length=1)
    page_width: float = Field(gt=0, allow_inf_nan=False)
    page_height: float = Field(gt=0, allow_inf_nan=False)
    page_rotation: int
    source: Literal["REGEX", "NLP"]
    confidence: float = Field(ge=0, le=1, allow_inf_nan=False)


class PIIDetectionResponse(BaseModel):
    processing_status: Literal["success", "partial", "no_text"]
    page_count: int = Field(ge=0)
    detections: list[PIIDetection]
    category_counts: dict[str, int]
    warnings: list[str]
