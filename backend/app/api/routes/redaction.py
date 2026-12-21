import json
import re
from urllib.parse import quote

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status
from pydantic import TypeAdapter, ValidationError
from starlette.responses import Response

from app.schemas.redaction import SelectedDetection
from app.services.pdf_service import MAX_PDF_BYTES
from app.services.redaction_service import PDFRedactionError, redact_pdf


router = APIRouter(prefix="/api/v1/pdf", tags=["PDF"])
_selected_detections_adapter = TypeAdapter(list[SelectedDetection])


def _redacted_filename(filename: str | None) -> str:
    source_name = (filename or "document.pdf").replace("\\", "/").rsplit("/", 1)[-1]
    stem = re.sub(r"\.pdf$", "", source_name, flags=re.IGNORECASE)
    safe_stem = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._-")
    return f"{safe_stem or 'document'}_redacted.pdf"


@router.post("/redact")
async def redact_pdf_upload(
    file: UploadFile = File(...),
    selected_detections: str = Form(...),
) -> Response:
    if file.content_type not in {"application/pdf", "application/x-pdf"}:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF files are supported.",
        )

    try:
        raw_detections = json.loads(selected_detections)
        detections = _selected_detections_adapter.validate_python(raw_detections)
    except (json.JSONDecodeError, ValidationError, TypeError) as exc:
        raise HTTPException(
            status_code=422,
            detail="selected_detections must be a non-empty JSON array of valid detections.",
        ) from exc

    if not detections:
        raise HTTPException(
            status_code=422,
            detail="Select at least one detection to redact.",
        )

    payload = await file.read(MAX_PDF_BYTES + 1)
    if len(payload) > MAX_PDF_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="The PDF exceeds the 10 MB size limit.",
        )
    try:
        redacted_pdf, redacted_count = redact_pdf(payload, detections)
    except PDFRedactionError as exc:
        raise HTTPException(
            status_code=422,
            detail=str(exc),
        ) from exc

    filename = _redacted_filename(file.filename)
    return Response(
        content=redacted_pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"; '
            f"filename*=UTF-8''{quote(filename)}",
            "X-Redacted-Detection-Count": str(redacted_count),
        },
    )
