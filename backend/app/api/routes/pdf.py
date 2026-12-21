from fastapi import APIRouter, File, UploadFile, HTTPException, status

from app.schemas.pdf import PDFInspectResponse
from app.services.pdf_service import PDFValidationError, inspect_pdf

router = APIRouter(prefix="/api/v1/pdf", tags=["PDF"])


@router.post("/inspect", response_model=PDFInspectResponse)
async def inspect_pdf_upload(file: UploadFile = File(...)) -> PDFInspectResponse:
    if file.content_type not in {"application/pdf", "application/x-pdf"}:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF files are supported.",
        )

    payload = await file.read()
    try:
        result = inspect_pdf(payload)
    except PDFValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return PDFInspectResponse.model_validate(result)
