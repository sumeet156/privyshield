from fastapi import APIRouter, File, UploadFile, HTTPException, status

from app.schemas.pdf import PDFInspectResponse
from app.services.pdf_service import MAX_PDF_BYTES, PDFValidationError, inspect_pdf

router = APIRouter(prefix="/api/v1/pdf", tags=["PDF"])


@router.post("/inspect", response_model=PDFInspectResponse)
async def inspect_pdf_upload(file: UploadFile = File(...)) -> PDFInspectResponse:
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
        result = inspect_pdf(payload)
    except PDFValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return PDFInspectResponse.model_validate(result)
