from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status

from app.schemas.detection import PIIDetectionResponse
from app.services.pdf_service import MAX_PDF_BYTES, PDFValidationError
from app.services.pii_detection_service import detect_pii


router = APIRouter(prefix="/api/v1/pdf", tags=["PDF"])


@router.post("/detect", response_model=PIIDetectionResponse)
async def detect_pii_upload(
    file: UploadFile = File(...),
    enable_nlp: bool | None = Form(None),
) -> PIIDetectionResponse:
    if file.content_type not in {"application/pdf", "application/x-pdf"}:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF files are supported.",
        )

    payload = await file.read(MAX_PDF_BYTES + 1)
    if len(payload) > MAX_PDF_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="The PDF exceeds the 10 MB size limit.",
        )

    try:
        result = detect_pii(payload, enable_nlp=enable_nlp)
    except PDFValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return PIIDetectionResponse.model_validate(result)
