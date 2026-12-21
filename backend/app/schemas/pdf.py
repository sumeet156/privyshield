from pydantic import BaseModel


class PDFPageInfo(BaseModel):
    page_number: int
    width: float
    height: float
    rotation: int
    text: str
    extracted_character_count: int


class PDFMetadata(BaseModel):
    title: str | None = None
    author: str | None = None
    subject: str | None = None
    creator: str | None = None
    encrypted: bool


class PDFInspectResponse(BaseModel):
    processing_status: str
    metadata: PDFMetadata
    page_count: int
    pages: list[PDFPageInfo]
