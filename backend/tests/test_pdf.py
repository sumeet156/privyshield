from io import BytesIO

import pymupdf
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def make_pdf(page_count: int = 1, text: str = 'Sample document') -> bytes:
    document = pymupdf.open()
    for page_number in range(page_count):
        page = document.new_page(width=612, height=792)
        page.insert_text((72, 72), f'{text} page {page_number + 1}')
    output = BytesIO()
    document.save(output)
    document.close()
    return output.getvalue()


def test_pdf_inspect_accepts_valid_multipage_pdf() -> None:
    response = client.post(
        '/api/v1/pdf/inspect',
        files={'file': ('sample.pdf', make_pdf(2), 'application/pdf')},
    )

    assert response.status_code == 200
    body = response.json()
    assert body['processing_status'] == 'success'
    assert body['page_count'] == 2
    assert len(body['pages']) == 2
    assert body['pages'][0]['page_number'] == 1
    assert body['pages'][0]['extracted_character_count'] > 0


def test_pdf_inspect_rejects_invalid_mime_type() -> None:
    response = client.post(
        '/api/v1/pdf/inspect',
        files={'file': ('notes.txt', b'not a pdf', 'text/plain')},
    )

    assert response.status_code == 415


def test_pdf_inspect_rejects_corrupted_pdf() -> None:
    response = client.post(
        '/api/v1/pdf/inspect',
        files={'file': ('broken.pdf', b'not pdf content', 'application/pdf')},
    )

    assert response.status_code == 422


def test_pdf_inspect_rejects_empty_pdf() -> None:
    response = client.post(
        '/api/v1/pdf/inspect',
        files={'file': ('empty.pdf', b'', 'application/pdf')},
    )

    assert response.status_code == 422


def test_pdf_inspect_rejects_oversized_upload_before_full_read() -> None:
    response = client.post(
        "/api/v1/pdf/inspect",
        files={
            "file": (
                "oversized.pdf",
                b"x" * (10 * 1024 * 1024 + 1),
                "application/pdf",
            )
        },
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "The PDF exceeds the 10 MB size limit."
