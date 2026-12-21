from collections import Counter
from io import BytesIO
import re
from typing import Any

import pymupdf

from app.services import nlp_service
from app.services.pdf_service import PDFValidationError, inspect_pdf
from app.services.pdf_text_mapping import PageText, bboxes_for_span, build_page_text


_REGEX_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    (
        "EMAIL",
        re.compile(
            r"(?<![\w.+-])[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@"
            r"[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?"
            r"(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+"
            r"(?![\w-])",
            re.IGNORECASE,
        ),
    ),
    ("PAN", re.compile(r"(?<![A-Z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Z0-9])", re.I)),
    (
        "AADHAAR",
        re.compile(r"(?<!\d)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?!\d)"),
    ),
    ("IFSC", re.compile(r"(?<![A-Z0-9])[A-Z]{4}0[A-Z0-9]{6}(?![A-Z0-9])", re.I)),
    (
        "PHONE",
        re.compile(
            r"(?<!\d)(?:(?:\+?91|0091)[ -]?)?(?:0[ -]?)?"
            r"(?:\([6-9]\d{2}\)|[6-9]\d{2})(?:[ -]?\d){7}(?!\d)"
        ),
    ),
)
_ACCOUNT_LINE_PATTERN = re.compile(
    r"\b(?:bank(?:\s+account)?|account|acct|a\s*/\s*c)\b.{0,40}?"
    r"(?P<number>(?<!\d)(?:\d[ -]?){8,17}\d(?!\d))",
    re.IGNORECASE,
)


def _line_ranges(page_text: PageText) -> list[tuple[int, int]]:
    ranges: list[tuple[int, int]] = []
    current: tuple[int, int] | None = None
    start: int | None = None
    end = 0
    for word in page_text.words:
        line = (word.block_number, word.line_number)
        if current is not None and line != current:
            if start is not None:
                ranges.append((start, end))
            start = None
        if start is None:
            start = word.start
        end = word.end
        current = line
    if start is not None:
        ranges.append((start, end))
    return ranges


def _regex_spans(page_text: PageText) -> list[dict[str, Any]]:
    candidates: list[dict[str, Any]] = []
    for entity_type, pattern in _REGEX_PATTERNS:
        for match in pattern.finditer(page_text.text):
            candidates.append(
                {
                    "start": match.start(),
                    "end": match.end(),
                    "type": entity_type,
                    "confidence": 1.0,
                    "source": "REGEX",
                }
            )

    for line_start, line_end in _line_ranges(page_text):
        line_text = page_text.text[line_start:line_end]
        for match in _ACCOUNT_LINE_PATTERN.finditer(line_text):
            start = line_start + match.start("number")
            end = line_start + match.end("number")
            if any(
                candidate["type"] == "AADHAAR"
                and candidate["start"] < end
                and candidate["end"] > start
                for candidate in candidates
            ):
                continue
            candidates.append(
                {
                    "start": start,
                    "end": end,
                    "type": "BANK_ACCOUNT",
                    "confidence": 0.95,
                    "source": "REGEX",
                }
            )

    account_spans = [
        candidate
        for candidate in candidates
        if candidate["type"] == "BANK_ACCOUNT"
    ]
    candidates = [
        candidate
        for candidate in candidates
        if not (
            candidate["type"] == "PHONE"
            and any(
                account["start"] == candidate["start"]
                and account["end"] == candidate["end"]
                for account in account_spans
            )
        )
    ]
    return candidates


def _candidate_to_detection(
    page_text: PageText, candidate: dict[str, Any], detection_id: str
) -> dict[str, Any] | None:
    start, end = int(candidate["start"]), int(candidate["end"])
    bboxes = bboxes_for_span(page_text, start, end)
    value = page_text.text[start:end]
    if not value or not bboxes:
        return None

    return {
        "id": detection_id,
        "type": candidate["type"],
        "value": value,
        "page_number": page_text.page_number,
        "bboxes": bboxes,
        "page_width": page_text.page_width,
        "page_height": page_text.page_height,
        "page_rotation": page_text.page_rotation,
        "source": candidate["source"],
        "confidence": candidate["confidence"],
        "_start": start,
        "_end": end,
    }


def detect_pii(payload: bytes, enable_nlp: bool | None = None) -> dict[str, Any]:
    try:
        inspected = inspect_pdf(payload)
    except PDFValidationError:
        raise

    warnings: list[str] = []
    page_texts: list[PageText] = []
    unscanned_page_numbers: list[int] = []
    document = pymupdf.open(stream=BytesIO(payload), filetype="pdf")
    try:
        for page_index in range(document.page_count):
            page_number = page_index + 1
            try:
                page_text = build_page_text(
                    document.load_page(page_index), page_number
                )
            except Exception:
                unscanned_page_numbers.append(page_number)
                continue
            if not page_text.text.strip():
                unscanned_page_numbers.append(page_number)
                continue
            page_texts.append(page_text)
    finally:
        document.close()

    if unscanned_page_numbers:
        page_list = ", ".join(str(number) for number in unscanned_page_numbers)
        warnings.append(
            f"Pages {page_list} could not be text-scanned because they contain "
            "no extractable text or text extraction failed. OCR is not available; "
            "image-only content on these pages was not scanned."
        )

    if not page_texts:
        warnings.append("No extractable text was found in the PDF.")
        return {
            "processing_status": "no_text",
            "page_count": inspected["page_count"],
            "detections": [],
            "category_counts": {},
            "warnings": warnings,
        }

    detections: list[dict[str, Any]] = []
    for page_text in page_texts:
        candidates = _regex_spans(page_text)
        if nlp_service.nlp_enabled() and enable_nlp is not False:
            nlp_candidates, warning = nlp_service.analyze_text(page_text.text)
            if warning and warning not in warnings:
                warnings.append(warning)
            candidates.extend(
                {
                    **candidate,
                    "source": "NLP",
                }
                for candidate in nlp_candidates
            )

        unique_candidates: dict[tuple[int, int, str], dict[str, Any]] = {}
        for candidate in candidates:
            key = (
                int(candidate["start"]),
                int(candidate["end"]),
                str(candidate["type"]),
            )
            existing = unique_candidates.get(key)
            if existing is None or (
                existing["source"] == "NLP" and candidate["source"] == "REGEX"
            ):
                unique_candidates[key] = candidate

        for candidate in sorted(
            unique_candidates.values(),
            key=lambda item: (
                int(item["start"]),
                int(item["end"]),
                str(item["type"]),
                str(item["source"]),
            ),
        ):
            result = _candidate_to_detection(
                page_text, candidate, f"detection-{len(detections) + 1:06d}"
            )
            if result is not None:
                detections.append(result)

    counts = Counter(detection["type"] for detection in detections)
    for detection in detections:
        detection.pop("_start", None)
        detection.pop("_end", None)

    return {
        "processing_status": "partial" if warnings else "success",
        "page_count": inspected["page_count"],
        "detections": detections,
        "category_counts": dict(sorted(counts.items())),
        "warnings": warnings,
    }
