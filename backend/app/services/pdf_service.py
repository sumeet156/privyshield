from io import BytesIO

import pymupdf


MAX_PDF_BYTES = 10 * 1024 * 1024
MAX_PDF_PAGES = 50


class PDFValidationError(ValueError):
    pass


def inspect_pdf(payload: bytes) -> dict:
    if not payload:
        raise PDFValidationError("The PDF file is empty.")
    if len(payload) > MAX_PDF_BYTES:
        raise PDFValidationError("The PDF exceeds the 10 MB size limit.")

    try:
        document = pymupdf.open(stream=BytesIO(payload), filetype="pdf")
    except Exception as exc:
        raise PDFValidationError("The PDF is corrupted or not a supported PDF.") from exc

    try:
        if document.needs_pass:
            raise PDFValidationError(
                "This PDF is password-protected. Entering passwords is not supported."
            )
        if document.page_count == 0:
            raise PDFValidationError("The PDF contains no pages.")
        if document.page_count > MAX_PDF_PAGES:
            raise PDFValidationError(
                f"The PDF exceeds the {MAX_PDF_PAGES}-page limit."
            )

        metadata = document.metadata or {}
        pages = []
        for index in range(document.page_count):
            page = document.load_page(index)
            rect = page.rect
            text = page.get_text("text")
            pages.append(
                {
                    "page_number": index + 1,
                    "width": float(rect.width),
                    "height": float(rect.height),
                    "rotation": int(page.rotation),
                    "text": text,
                    "extracted_character_count": len(text),
                }
            )

        return {
            "processing_status": "success",
            "metadata": {
                "title": metadata.get("title") or None,
                "author": metadata.get("author") or None,
                "subject": metadata.get("subject") or None,
                "creator": metadata.get("creator") or None,
                "encrypted": bool(document.is_encrypted),
            },
            "page_count": document.page_count,
            "pages": pages,
        }
    finally:
        document.close()
