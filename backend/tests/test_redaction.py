import json
from io import BytesIO

import pymupdf
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.routes.redaction import router
from app.schemas.redaction import SelectedDetection
from app.services.pii_detection_service import detect_pii
from app.services.redaction_service import (
    _normalized_text,
    _text_matches_at_location,
    redact_pdf,
)


app = FastAPI()
app.include_router(router)
client = TestClient(app)


def make_pdf(pages: list[str], rotations: list[int] | None = None) -> bytes:
    document = pymupdf.open()
    for index, text in enumerate(pages):
        page = document.new_page(width=612, height=792)
        page.insert_text((72, 72), text, fontsize=11)
        if rotations:
            page.set_rotation(rotations[index])
    output = BytesIO()
    document.save(output)
    document.close()
    return output.getvalue()


def detection_for(
    pdf_bytes: bytes, page_number: int, value: str, detection_id: str
) -> dict:
    document = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    try:
        page = document.load_page(page_number - 1)
        rects = page.search_for(value)
        assert rects
        return {
            "id": detection_id,
            "type": "TEST",
            "value": value,
            "page_number": page_number,
            "bboxes": [
                {"x0": rect.x0, "y0": rect.y0, "x1": rect.x1, "y1": rect.y1}
                for rect in rects
            ],
        }
    finally:
        document.close()


def redact(pdf_bytes: bytes, detections: list[dict], filename: str = "sample.pdf"):
    return client.post(
        "/api/v1/pdf/redact",
        files={"file": (filename, pdf_bytes, "application/pdf")},
        data={"selected_detections": json.dumps(detections)},
    )


def extract_text(pdf_bytes: bytes, page_number: int = 1) -> str:
    document = pymupdf.open(stream=BytesIO(pdf_bytes), filetype="pdf")
    try:
        return document.load_page(page_number - 1).get_text()
    finally:
        document.close()


def test_redacts_email_and_returns_verified_download() -> None:
    source = make_pdf(["Contact rahul@example.com for help."])
    detection = detection_for(source, 1, "rahul@example.com", "det-email")

    response = redact(source, [detection])

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["content-disposition"].endswith(
        'filename="sample_redacted.pdf"; filename*=UTF-8\'\'sample_redacted.pdf'
    )
    assert response.headers["x-redacted-detection-count"] == "1"
    assert "rahul@example.com" not in extract_text(response.content)
    assert "Contact" in extract_text(response.content)
    assert "for help." in extract_text(response.content)


@pytest.mark.parametrize("formatting", ["\u200b", "\ufeff", "\u2060", "\u00ad"])
def test_comparison_normalization_ignores_approved_invisible_formatting(
    formatting: str,
) -> None:
    email = "aarav.mehta@example.com"
    extracted = {
        "\u200b": email + "\u200b",
        "\ufeff": "aarav.mehta@\ufeffexample.com",
        "\u2060": "aarav.mehta\u2060@example.com",
        "\u00ad": "aarav.mehta@exa\u00admple.com",
    }[formatting]

    assert _normalized_text(extracted) == email
    assert _text_matches_at_location(extracted, email)


def test_comparison_normalization_preserves_joiners_and_visible_punctuation() -> None:
    email = "aarav.mehta@example.com"

    assert _normalized_text(email + "\u200c") != email
    assert _normalized_text(email + "\u200d") != email
    assert not _text_matches_at_location(email + "\u200c", email)
    assert _text_matches_at_location(f"«{email}»", email)
    assert _text_matches_at_location(f"{email}.", email)
    assert _normalized_text("Cafe\u0301\tuser@example.com") == (
        "Café user@example.com"
    )


@pytest.mark.parametrize("formatting", ["\u200b", "\ufeff", "\u2060"])
def test_redacts_email_when_bbox_extraction_contains_approved_formatting(
    monkeypatch, formatting: str
) -> None:
    email = "aarav.mehta@example.com"
    source = make_pdf([f"Email: {email}"])
    detection = detection_for(source, 1, email, "det-email")
    original_get_textbox = pymupdf.Page.get_textbox

    def get_textbox_with_formatting(page, rect, *args, **kwargs):
        extracted = original_get_textbox(page, rect, *args, **kwargs)
        if email in extracted:
            return extracted + formatting
        return extracted

    monkeypatch.setattr(pymupdf.Page, "get_textbox", get_textbox_with_formatting)
    response = redact(source, [detection])

    assert response.status_code == 200
    assert email not in extract_text(response.content)
    assert email in extract_text(source)


def test_redacts_phone_and_multiple_detections_on_one_page() -> None:
    source = make_pdf(["Call 555-123-4567 or email rahul@example.com."])
    detections = [
        detection_for(source, 1, "555-123-4567", "det-phone"),
        detection_for(source, 1, "rahul@example.com", "det-email"),
    ]

    response = redact(source, detections)

    assert response.status_code == 200
    assert response.headers["x-redacted-detection-count"] == "2"
    output = extract_text(response.content)
    assert "555-123-4567" not in output
    assert "rahul@example.com" not in output
    assert "Call" in output and "or email" in output


def test_redacts_value_spanning_multiple_bounding_boxes() -> None:
    source = make_pdf(["John Smith"])
    document = pymupdf.open(stream=BytesIO(source), filetype="pdf")
    try:
        page = document[0]
        rects = page.search_for("John") + page.search_for("Smith")
        detection = {
            "id": "det-name",
            "type": "PERSON",
            "value": "John Smith",
            "page_number": 1,
            "bboxes": [
                {"x0": rect.x0, "y0": rect.y0, "x1": rect.x1, "y1": rect.y1}
                for rect in rects
            ],
        }
    finally:
        document.close()

    response = redact(source, [detection])

    assert response.status_code == 200
    assert "John" not in extract_text(response.content)
    assert "Smith" not in extract_text(response.content)


def test_redacts_selected_detections_across_multiple_pages() -> None:
    source = make_pdf(["Email a@example.com", "Phone 555-555-1212"])
    detections = [
        detection_for(source, 1, "a@example.com", "det-first-page"),
        detection_for(source, 2, "555-555-1212", "det-second-page"),
    ]

    response = redact(source, detections)

    assert response.status_code == 200
    assert "a@example.com" not in extract_text(response.content, 1)
    assert "555-555-1212" not in extract_text(response.content, 2)


def test_only_selected_repeated_value_is_redacted() -> None:
    source = make_pdf(["a@example.com and a@example.com"])
    document = pymupdf.open(stream=BytesIO(source), filetype="pdf")
    try:
        rect = document[0].search_for("a@example.com")[0]
        selected = {
            "id": "det-first",
            "type": "EMAIL",
            "value": "a@example.com",
            "page_number": 1,
            "bboxes": [
                {"x0": rect.x0, "y0": rect.y0, "x1": rect.x1, "y1": rect.y1}
            ],
        }
    finally:
        document.close()

    response = redact(source, [selected])

    assert response.status_code == 200
    assert extract_text(response.content).count("a@example.com") == 1


def two_page_unicode_email_pdf() -> bytes:
    return make_pdf(
        [
            "Email: aarav.mehta@example.com. Keep this note.",
            "Email: aarav.mehta@example.com. Keep this note.",
        ]
    )


def inject_second_page_zero_width_space(monkeypatch) -> None:
    email = "aarav.mehta@example.com"
    original_get_textbox = pymupdf.Page.get_textbox

    def get_textbox_with_zero_width_space(page, rect, *args, **kwargs):
        extracted = original_get_textbox(page, rect, *args, **kwargs)
        if page.number == 1 and email in extracted:
            return extracted + "\u200b"
        return extracted

    monkeypatch.setattr(pymupdf.Page, "get_textbox", get_textbox_with_zero_width_space)


def test_detects_and_redacts_same_email_with_zero_width_space_on_second_page(
    monkeypatch,
) -> None:
    email = "aarav.mehta@example.com"
    source = two_page_unicode_email_pdf()
    original_source = bytes(source)
    inject_second_page_zero_width_space(monkeypatch)

    detection_result = detect_pii(source, enable_nlp=False)
    detections = [
        detection
        for detection in detection_result["detections"]
        if detection["type"] == "EMAIL" and detection["value"] == email
    ]

    assert [item["page_number"] for item in detections] == [1, 2]
    assert len({item["id"] for item in detections}) == 2
    selected = [SelectedDetection.model_validate(item) for item in detections]
    redacted_pdf, count = redact_pdf(source, selected)

    assert count == 2
    assert email not in extract_text(redacted_pdf, 1)
    assert email not in extract_text(redacted_pdf, 2)
    assert "Keep this note." in extract_text(redacted_pdf, 1)
    assert "Keep this note." in extract_text(redacted_pdf, 2)
    assert source == original_source
    assert email in extract_text(source, 1)
    assert email in extract_text(source, 2)


def test_redacting_one_page_email_leaves_second_occurrence_unchanged(
    monkeypatch,
) -> None:
    email = "aarav.mehta@example.com"
    source = two_page_unicode_email_pdf()
    inject_second_page_zero_width_space(monkeypatch)
    detection_result = detect_pii(source, enable_nlp=False)
    detections = [
        detection
        for detection in detection_result["detections"]
        if detection["type"] == "EMAIL" and detection["value"] == email
    ]

    redacted_pdf, count = redact_pdf(
        source, [SelectedDetection.model_validate(detections[0])]
    )

    assert count == 1
    assert email not in extract_text(redacted_pdf, 1)
    assert email in extract_text(redacted_pdf, 2)
    assert "Keep this note." in extract_text(redacted_pdf, 2)
    assert email in extract_text(source, 1)
    assert email in extract_text(source, 2)


@pytest.mark.parametrize(
    ("detection_update", "expected_detail"),
    [
        ({"page_number": 2}, "outside the PDF"),
        (
            {"bboxes": [{"x0": 1, "y0": 1, "x1": 0, "y1": 2}]},
            "positive width and height",
        ),
        (
            {"bboxes": [{"x0": -1, "y0": 1, "x1": 20, "y1": 20}]},
            "outside page",
        ),
        ({"value": "someone-else@example.com"}, "does not match"),
    ],
)
def test_rejects_invalid_page_or_bbox(
    detection_update: dict, expected_detail: str
) -> None:
    source = make_pdf(["Contact rahul@example.com"])
    detection = detection_for(source, 1, "rahul@example.com", "det-email")
    detection.update(detection_update)

    response = redact(source, [detection])

    assert response.status_code == 422
    assert expected_detail in response.json()["detail"]
    assert "rahul@example.com" not in response.json()["detail"]


@pytest.mark.parametrize(
    "selection",
    ["not-json", "{}", "[]", '[{"id":""}]', '[{"bboxes":[{"x0":"bad"}]}]'],
)
def test_rejects_invalid_or_empty_selection(selection: str) -> None:
    response = client.post(
        "/api/v1/pdf/redact",
        files={"file": ("sample.pdf", make_pdf(["A document"]), "application/pdf")},
        data={"selected_detections": selection},
    )

    assert response.status_code == 422


def test_preserves_original_and_output_page_dimensions() -> None:
    source = make_pdf(["Name rahul@example.com", "Second page"], [90, 0])
    original_document = pymupdf.open(stream=BytesIO(source), filetype="pdf")
    original_page_sizes = [page.rect for page in original_document]
    original_document.close()
    detection = detection_for(source, 1, "rahul@example.com", "det-email")

    response = redact(source, [detection])

    assert response.status_code == 200
    assert "rahul@example.com" in extract_text(source)
    redacted_document = pymupdf.open(
        stream=BytesIO(response.content), filetype="pdf"
    )
    try:
        assert redacted_document.page_count == 2
        for index, original_rect in enumerate(original_page_sizes):
            output_rect = redacted_document[index].rect
            assert output_rect.width == pytest.approx(original_rect.width)
            assert output_rect.height == pytest.approx(original_rect.height)
    finally:
        redacted_document.close()


def test_sanitizes_export_filename() -> None:
    source = make_pdf(["Contact rahul@example.com"])
    detection = detection_for(source, 1, "rahul@example.com", "det-email")

    response = redact(source, [detection], r"..\secret name.pdf")

    assert response.status_code == 200
    assert 'filename="secret_name_redacted.pdf"' in response.headers[
        "content-disposition"
    ]


def test_redaction_rejects_oversized_upload_before_full_read() -> None:
    response = client.post(
        "/api/v1/pdf/redact",
        files={
            "file": (
                "oversized.pdf",
                b"x" * (10 * 1024 * 1024 + 1),
                "application/pdf",
            )
        },
        data={
            "selected_detections": json.dumps(
                [
                    {
                        "id": "test-id",
                        "type": "TEST",
                        "value": "Synthetic",
                        "page_number": 1,
                        "bboxes": [{"x0": 1, "y0": 1, "x1": 10, "y1": 10}],
                    }
                ]
            )
        },
    )

    assert response.status_code == 413
    assert response.json()["detail"] == "The PDF exceeds the 10 MB size limit."
