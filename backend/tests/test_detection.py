import asyncio
from io import BytesIO
from importlib.machinery import ModuleSpec
import sys
from types import ModuleType, SimpleNamespace

import pymupdf
import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from starlette.datastructures import Headers
from starlette.datastructures import UploadFile

from app.api.routes.detection import detect_pii_upload, router
from app.services import nlp_service
from app.services import pii_detection_service
from app.services.pdf_text_mapping import bboxes_for_span, build_page_text
from app.services.pii_detection_service import detect_pii
from app.services.pdf_service import MAX_PDF_BYTES


app = FastAPI()
app.include_router(router)
client = TestClient(app)


def make_pdf(pages: list[str], rotations: list[int] | None = None) -> bytes:
    document = pymupdf.open()
    for index, text in enumerate(pages):
        page = document.new_page(width=612, height=792)
        if text:
            page.insert_text((72, 72), text, fontsize=11)
        if rotations:
            page.set_rotation(rotations[index])
    output = BytesIO()
    document.save(output)
    document.close()
    return output.getvalue()


def make_pdf_with_scanned_pages(pages: list[str | None]) -> bytes:
    document = pymupdf.open()
    for text in pages:
        page = document.new_page(width=612, height=792)
        if text is not None:
            page.insert_text((72, 72), text, fontsize=11)
        else:
            pixmap = pymupdf.Pixmap(
                pymupdf.csRGB,
                pymupdf.IRect(0, 0, 10, 10),
                0,
            )
            pixmap.clear_with(255)
            page.insert_image(page.rect, stream=pixmap.tobytes("png"))
    output = BytesIO()
    document.save(output)
    document.close()
    return output.getvalue()


def test_regex_detection_maps_to_word_bboxes_and_counts_occurrences() -> None:
    source = make_pdf(
        [
            "Email first@example.com then first@example.com. "
            "Call +91 9876543210 PAN ABCDE1234F."
        ]
    )

    result = detect_pii(source, enable_nlp=False)

    assert result["processing_status"] == "success"
    assert result["category_counts"] == {"EMAIL": 2, "PAN": 1, "PHONE": 1}
    emails = [item for item in result["detections"] if item["type"] == "EMAIL"]
    assert [item["value"] for item in emails] == [
        "first@example.com",
        "first@example.com",
    ]
    assert emails[0]["id"] != emails[1]["id"]
    assert emails[0]["bboxes"] != emails[1]["bboxes"]
    assert all(item["source"] == "REGEX" for item in result["detections"])


@pytest.mark.parametrize(
    "phone",
    [
        "+91 9876543210",
        "91 98765-43210",
        "+91 (987) 654-3210",
        "987-654-3210",
    ],
)
def test_indian_phone_number_formats(phone: str) -> None:
    result = detect_pii(make_pdf([f"Call {phone} today"]), enable_nlp=False)

    phones = [item for item in result["detections"] if item["type"] == "PHONE"]
    assert len(phones) == 1
    assert phones[0]["value"] == phone
    assert phones[0]["source"] == "REGEX"


def test_indian_identifier_patterns_and_contextual_account() -> None:
    source = make_pdf(
        [
            "Aadhaar 2345 6789 0123 IFSC HDFC0123456 "
            "Bank account: 1234567890123456 unrelated 1234567890123"
        ]
    )

    result = detect_pii(source, enable_nlp=False)

    assert result["category_counts"] == {
        "AADHAAR": 1,
        "BANK_ACCOUNT": 1,
        "IFSC": 1,
    }
    assert {item["value"] for item in result["detections"]} == {
        "2345 6789 0123",
        "HDFC0123456",
        "1234567890123456",
    }


def test_uncontextualized_numbers_are_not_account_detections() -> None:
    result = detect_pii(make_pdf(["Invoice 1234567890123456 reference 1234567890123"]))

    assert result["detections"] == []


def test_text_mapping_preserves_unicode_offsets_and_page_provenance() -> None:
    document = pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), "Café user@example.com", fontsize=11)
    page_text = build_page_text(page, 4)
    document.close()

    span = page_text.text.index("user@example.com")
    boxes = bboxes_for_span(page_text, span, span + len("user@example.com"))

    assert page_text.page_number == 4
    assert page_text.text == "Café user@example.com"
    assert len(boxes) == 1
    assert page_text.words[0].start == 0
    assert page_text.words[0].end == len("Café")
    assert page_text.words[0].block_number == 0
    assert page_text.words[0].line_number == 0


def test_duplicate_values_on_separate_pages_have_unique_ids() -> None:
    result = detect_pii(make_pdf(["same@example.com", "same@example.com"]))

    assert [item["page_number"] for item in result["detections"]] == [1, 2]
    assert result["detections"][0]["id"] != result["detections"][1]["id"]


def test_all_text_pages_are_scanned_without_partial_warning() -> None:
    result = detect_pii(
        make_pdf_with_scanned_pages(
            ["first@example.com", "second@example.com"]
        ),
        enable_nlp=False,
    )

    assert result["processing_status"] == "success"
    assert result["category_counts"] == {"EMAIL": 2}
    assert [item["page_number"] for item in result["detections"]] == [1, 2]
    assert result["warnings"] == []


def test_no_text_pdf_returns_no_text_status() -> None:
    result = detect_pii(make_pdf(["", "   "]))

    assert result["processing_status"] == "no_text"
    assert result["page_count"] == 2
    assert result["detections"] == []
    assert result["warnings"]


def test_all_image_only_pages_return_no_text_and_name_unscanned_pages() -> None:
    source = make_pdf_with_scanned_pages([None, None])
    document = pymupdf.open(stream=BytesIO(source), filetype="pdf")
    try:
        assert all(not page.get_text("text").strip() for page in document)
    finally:
        document.close()

    result = detect_pii(source, enable_nlp=False)

    assert result["processing_status"] == "no_text"
    assert result["page_count"] == 2
    assert result["detections"] == []
    assert result["category_counts"] == {}
    assert any("Pages 1, 2 could not be text-scanned" in w for w in result["warnings"])
    assert any("image-only content on these pages was not scanned" in w for w in result["warnings"])


def test_mixed_text_and_image_only_pages_keep_text_findings_and_warn() -> None:
    result = detect_pii(
        make_pdf_with_scanned_pages(
            ["first@example.com", None, "second@example.com"]
        ),
        enable_nlp=False,
    )

    assert result["processing_status"] == "partial"
    assert result["category_counts"] == {"EMAIL": 2}
    assert [item["page_number"] for item in result["detections"]] == [1, 3]
    assert any("Pages 2 could not be text-scanned" in w for w in result["warnings"])
    assert any("image-only content on these pages was not scanned" in w for w in result["warnings"])


def test_text_extraction_failure_skips_only_that_page(monkeypatch) -> None:
    source = make_pdf(
        [
            "first@example.com",
            "unscanned@example.com",
            "third@example.com",
        ]
    )
    build_page_text_original = pii_detection_service.build_page_text

    def fail_second_page(page, page_number: int):
        if page_number == 2:
            raise RuntimeError("simulated extraction failure")
        return build_page_text_original(page, page_number)

    monkeypatch.setattr(pii_detection_service, "build_page_text", fail_second_page)
    result = detect_pii(source, enable_nlp=False)

    assert result["processing_status"] == "partial"
    assert result["category_counts"] == {"EMAIL": 2}
    assert [item["value"] for item in result["detections"]] == [
        "first@example.com",
        "third@example.com",
    ]
    assert [item["page_number"] for item in result["detections"]] == [1, 3]
    assert any("Pages 2 could not be text-scanned" in w for w in result["warnings"])


def test_nlp_fallback_is_partial_and_exposes_safe_warning(monkeypatch) -> None:
    monkeypatch.setattr(
        nlp_service,
        "analyze_text",
        lambda text: ([], "Optional NLP model is unavailable; using regex detection only."),
    )

    monkeypatch.setattr(nlp_service, "_NLP_ENABLED", True)
    result = detect_pii(make_pdf(["name@example.com"]), enable_nlp=True)

    assert result["processing_status"] == "partial"
    assert result["category_counts"] == {"EMAIL": 1}
    assert "Optional NLP model" in result["warnings"][0]


def test_nlp_detections_include_person_location_and_organization(monkeypatch) -> None:
    document = pymupdf.open()
    page = document.new_page()
    page.insert_text((72, 72), "Jordan", fontsize=11)
    page.insert_text((72, 90), "Rivera works at Northstar in Toronto", fontsize=11)
    page_text = build_page_text(page, 1).text
    output = BytesIO()
    document.save(output)
    source = output.getvalue()
    document.close()
    assert page_text == "Jordan\nRivera works at Northstar in Toronto"

    def fake_analyze_text(text: str):
        assert text == page_text
        person_start = text.index("Jordan")
        organization_start = text.index("Northstar")
        location_start = text.index("Toronto")
        return (
            [
                {
                    "start": person_start,
                    "end": text.index(" works"),
                    "type": "PERSON",
                    "confidence": 0.91,
                },
                {
                    "start": organization_start,
                    "end": organization_start + len("Northstar"),
                    "type": "ORGANIZATION",
                    "confidence": 0.86,
                },
                {
                    "start": location_start,
                    "end": location_start + len("Toronto"),
                    "type": "LOCATION",
                    "confidence": 0.88,
                },
            ],
            None,
        )

    monkeypatch.setattr(nlp_service, "nlp_enabled", lambda: True)
    monkeypatch.setattr(nlp_service, "analyze_text", fake_analyze_text)
    result = detect_pii(source, enable_nlp=True)

    assert result["category_counts"] == {
        "LOCATION": 1,
        "ORGANIZATION": 1,
        "PERSON": 1,
    }
    person = next(item for item in result["detections"] if item["type"] == "PERSON")
    assert person["value"] == "Jordan\nRivera"
    assert len(person["bboxes"]) == 2
    assert person["source"] == "NLP"
    assert person["confidence"] == pytest.approx(0.91)


def test_rotated_page_boxes_use_redaction_coordinate_convention() -> None:
    source = make_pdf(["Contact rotated@example.com"], rotations=[90])
    result = detect_pii(source)
    detection = result["detections"][0]
    bbox = detection["bboxes"][0]

    assert detection["page_rotation"] == 90
    assert detection["page_width"] == pytest.approx(612)
    assert detection["page_height"] == pytest.approx(792)
    assert bbox["x1"] <= detection["page_width"]
    assert bbox["y1"] <= detection["page_height"]

    from app.services.redaction_service import redact_pdf
    from app.schemas.redaction import SelectedDetection

    selected = SelectedDetection.model_validate(detection)
    redacted, count = redact_pdf(source, [selected])
    assert count == 1
    document = pymupdf.open(stream=BytesIO(redacted), filetype="pdf")
    try:
        assert "rotated@example.com" not in document[0].get_text()
        assert document[0].rotation == 90
    finally:
        document.close()


def test_detection_route_accepts_file_and_optional_nlp_flag() -> None:
    response = client.post(
        "/api/v1/pdf/detect",
        files={"file": ("sample.pdf", make_pdf(["test@example.com"]), "application/pdf")},
        data={"enable_nlp": "false"},
    )

    assert response.status_code == 200
    assert response.json()["processing_status"] == "success"
    assert response.json()["detections"][0]["type"] == "EMAIL"


def test_detection_route_bounds_upload_read_and_returns_413(monkeypatch) -> None:
    file = UploadFile(
        filename="oversized.pdf",
        file=BytesIO(),
        headers=Headers({"content-type": "application/pdf"}),
    )
    read_sizes = []
    oversized_payload = b"x" * (MAX_PDF_BYTES + 1)

    async def bounded_read(size: int = -1) -> bytes:
        read_sizes.append(size)
        return oversized_payload[:size]

    monkeypatch.setattr(file, "read", bounded_read)

    with pytest.raises(HTTPException) as error:
        asyncio.run(detect_pii_upload(file, enable_nlp=False))

    assert error.value.status_code == 413
    assert error.value.detail == "The PDF exceeds the 10 MB size limit."
    assert read_sizes == [MAX_PDF_BYTES + 1]


def test_nlp_initialization_failure_is_cached_and_reported(monkeypatch) -> None:
    calls = []
    nlp_service._load_analyzer.cache_clear()
    monkeypatch.setattr(nlp_service, "_NLP_ENABLED", True)
    monkeypatch.setattr(nlp_service, "find_spec", lambda name: ModuleSpec(name, loader=None))
    monkeypatch.setattr(nlp_service, "_MODEL_NAME", "test_model")
    fake_spacy = ModuleType("spacy")
    fake_spacy.util = SimpleNamespace(is_package=lambda model: True)
    monkeypatch.setitem(sys.modules, "spacy", fake_spacy)

    class FailingProvider:
        def __init__(self, **kwargs):
            pass

        def create_engine(self):
            calls.append("initialize")
            raise RuntimeError("model initialization failed")

    fake_analyzer = ModuleType("presidio_analyzer")
    fake_analyzer.AnalyzerEngine = object
    fake_nlp_engine = ModuleType("presidio_analyzer.nlp_engine")
    fake_nlp_engine.NlpEngineProvider = FailingProvider
    monkeypatch.setitem(sys.modules, "presidio_analyzer", fake_analyzer)
    monkeypatch.setitem(sys.modules, "presidio_analyzer.nlp_engine", fake_nlp_engine)

    try:
        expected = {
            "available": False,
            "warning": "Optional NLP initialization failed; using regex detection only.",
        }
        assert nlp_service.nlp_readiness() == expected
        assert nlp_service.nlp_readiness() == expected
        assert calls == ["initialize"]
    finally:
        nlp_service._load_analyzer.cache_clear()


def test_environment_can_force_regex_only_even_if_route_requests_nlp(monkeypatch) -> None:
    monkeypatch.setattr(nlp_service, "_NLP_ENABLED", False)
    nlp_service._load_analyzer.cache_clear()
    try:
        assert nlp_service.nlp_readiness() == {
            "available": False,
            "warning": (
                "Optional NLP is disabled by PRIVYSHIELD_NLP_ENABLED; "
                "using regex detection only."
            ),
        }
        result = detect_pii(
            make_pdf(["Person name@example.com"]),
            enable_nlp=True,
        )
    finally:
        nlp_service._load_analyzer.cache_clear()

    assert result["processing_status"] == "success"
    assert result["category_counts"] == {"EMAIL": 1}
    assert result["warnings"] == []
