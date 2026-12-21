import json
from io import BytesIO

import pymupdf
from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)


def make_pdf(rotation: int = 0) -> bytes:
    document = pymupdf.open()
    page = document.new_page(width=612, height=792)
    page.insert_text(
        (72, 72),
        "Contact rahul@example.com. Call 98765 43210. Keep this sentence.",
        fontsize=11,
    )
    page.set_rotation(rotation)
    output = BytesIO()
    document.save(output)
    document.close()
    return output.getvalue()


def extracted_text(pdf_bytes: bytes) -> str:
    document = pymupdf.open(stream=BytesIO(pdf_bytes), filetype="pdf")
    try:
        return "\n".join(page.get_text("text") for page in document)
    finally:
        document.close()


def test_registered_routes_and_detection_to_selected_redaction_workflow() -> None:
    expected_routes = {
        "/api/v1/health",
        "/api/v1/pdf/inspect",
        "/api/v1/pdf/detect",
        "/api/v1/pdf/redact",
    }
    assert expected_routes.issubset(client.get("/openapi.json").json()["paths"])

    original_pdf = make_pdf()
    detected = client.post(
        "/api/v1/pdf/detect",
        files={"file": ("sample.pdf", original_pdf, "application/pdf")},
        data={"enable_nlp": "false"},
    )

    assert detected.status_code == 200
    result = detected.json()
    assert result["processing_status"] == "success"
    assert result["page_count"] == 1
    assert result["category_counts"]["EMAIL"] == 1
    email = next(item for item in result["detections"] if item["type"] == "EMAIL")
    assert email["value"] == "rahul@example.com"
    assert email["page_number"] == 1
    assert email["source"] == "REGEX"
    assert email["bboxes"]
    assert all(
        bbox["x1"] > bbox["x0"] and bbox["y1"] > bbox["y0"]
        for bbox in email["bboxes"]
    )
    assert email["page_width"] > 0
    assert email["page_height"] > 0

    redacted = client.post(
        "/api/v1/pdf/redact",
        files={"file": ("sample.pdf", original_pdf, "application/pdf")},
        data={
            "selected_detections": json.dumps(
                [
                    {
                        "id": email["id"],
                        "type": email["type"],
                        "value": email["value"],
                        "page_number": email["page_number"],
                        "bboxes": email["bboxes"],
                    }
                ]
            )
        },
        headers={"Origin": "http://127.0.0.1:5173"},
    )

    assert redacted.status_code == 200
    assert redacted.headers["content-type"] == "application/pdf"
    assert redacted.headers["x-redacted-detection-count"] == "1"
    assert redacted.headers["access-control-expose-headers"] == (
        "X-Redacted-Detection-Count"
    )
    assert redacted.headers["content-disposition"].endswith(
        'filename="sample_redacted.pdf"; filename*=UTF-8\'\'sample_redacted.pdf'
    )
    assert redacted.content.startswith(b"%PDF")
    assert "rahul@example.com" not in extracted_text(redacted.content)
    assert "98765 43210" in extracted_text(redacted.content)
    assert "Keep this sentence." in extracted_text(redacted.content)
    assert "rahul@example.com" in extracted_text(original_pdf)


def test_rotated_detection_boxes_remain_compatible_with_redaction() -> None:
    original_pdf = make_pdf(rotation=90)
    detected = client.post(
        "/api/v1/pdf/detect",
        files={"file": ("rotated.pdf", original_pdf, "application/pdf")},
        data={"enable_nlp": "false"},
    )

    assert detected.status_code == 200
    email = next(
        item for item in detected.json()["detections"] if item["type"] == "EMAIL"
    )
    assert email["page_rotation"] == 90
    assert email["page_width"] == 612
    assert email["page_height"] == 792

    redacted = client.post(
        "/api/v1/pdf/redact",
        files={"file": ("rotated.pdf", original_pdf, "application/pdf")},
        data={
            "selected_detections": json.dumps(
                [
                    {
                        "id": email["id"],
                        "type": email["type"],
                        "value": email["value"],
                        "page_number": email["page_number"],
                        "bboxes": email["bboxes"],
                    }
                ]
            )
        },
    )

    assert redacted.status_code == 200
    assert "rahul@example.com" not in extracted_text(redacted.content)
    assert "98765 43210" in extracted_text(redacted.content)
