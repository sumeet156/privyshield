from pydantic import BaseModel, Field


class RedactionBBox(BaseModel):
    x0: float = Field(allow_inf_nan=False)
    y0: float = Field(allow_inf_nan=False)
    x1: float = Field(allow_inf_nan=False)
    y1: float = Field(allow_inf_nan=False)


class SelectedDetection(BaseModel):
    id: str = Field(min_length=1)
    type: str = Field(min_length=1)
    value: str = Field(min_length=1)
    page_number: int = Field(gt=0)
    bboxes: list[RedactionBBox] = Field(min_length=1)
