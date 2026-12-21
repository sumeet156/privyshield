from io import BytesIO
import math
import unicodedata

import pymupdf

from app.schemas.redaction import RedactionBBox, SelectedDetection
from app.services.pdf_service import PDFValidationError, inspect_pdf


_COMPARISON_IGNORABLE_FORMATTING = frozenset(
    {"\u200b", "\ufeff", "\u2060", "\u00ad"}
)


class PDFRedactionError(ValueError):
    pass


def _normalized_text(text: str) -> str:
    """NFC-normalize comparisons, ignoring ZWSP, BOM, WJ, and soft hyphen.

    ZWNJ and ZWJ are preserved because they can change orthography. This value
    is only for matching; PDF text and detection coordinates remain untouched.
    """
    normalized = unicodedata.normalize("NFC", text)
    normalized = "".join(
        character
        for character in normalized
        if character not in _COMPARISON_IGNORABLE_FORMATTING
    )
    return " ".join(unicodedata.normalize("NFC", normalized).split())


def _is_punctuation_or_space(text: str) -> bool:
    return all(
        character.isspace() or unicodedata.category(character).startswith("P")
        for character in text
    )


def _text_matches_at_location(extracted: str, value: str) -> bool:
    normalized_extracted = _normalized_text(extracted)
    normalized_value = _normalized_text(value)
    match_start = normalized_extracted.find(normalized_value)
    if match_start < 0:
        return False

    match_end = match_start + len(normalized_value)
    return _is_punctuation_or_space(
        normalized_extracted[:match_start]
    ) and _is_punctuation_or_space(normalized_extracted[match_end:])


def _word_bucket(word: tuple) -> tuple[str, int, int]:
    return word[4], math.floor(word[0]), math.floor(word[1])


def _same_word_location(first: tuple, second: tuple) -> bool:
    return all(abs(float(first[index]) - float(second[index])) <= 1.0 for index in range(4))


def _as_rect(bbox: RedactionBBox) -> pymupdf.Rect:
    coordinates = (bbox.x0, bbox.y0, bbox.x1, bbox.y1)
    if not all(math.isfinite(coordinate) for coordinate in coordinates):
        raise PDFRedactionError("A bounding box contains invalid coordinates.")
    if bbox.x1 <= bbox.x0 or bbox.y1 <= bbox.y0:
        raise PDFRedactionError("A bounding box must have positive width and height.")
    return pymupdf.Rect(*coordinates)


def redact_pdf(
    payload: bytes, selected_detections: list[SelectedDetection]
) -> tuple[bytes, int]:
    try:
        inspect_pdf(payload)
    except PDFValidationError as exc:
        raise PDFRedactionError(str(exc)) from exc

    if not selected_detections:
        raise PDFRedactionError("Select at least one detection to redact.")

    detection_ids = [detection.id for detection in selected_detections]
    if len(detection_ids) != len(set(detection_ids)):
        raise PDFRedactionError("Selected detection IDs must be unique.")

    try:
        document = pymupdf.open(stream=BytesIO(payload), filetype="pdf")
    except Exception as exc:
        raise PDFRedactionError("The PDF could not be opened for redaction.") from exc

    try:
        page_rects: dict[int, pymupdf.Rect] = {}
        redactions: dict[int, list[pymupdf.Rect]] = {}

        for detection in selected_detections:
            page_index = detection.page_number - 1
            if page_index < 0 or page_index >= document.page_count:
                raise PDFRedactionError(
                    f"Detection page number {detection.page_number} is outside the PDF."
                )

            page = document.load_page(page_index)
            page_rect = page_rects.setdefault(
                page_index, page.rect * page.derotation_matrix
            )
            detection_rects = [_as_rect(bbox) for bbox in detection.bboxes]

            for rect in detection_rects:
                if (
                    rect.is_empty
                    or rect.x0 < page_rect.x0
                    or rect.y0 < page_rect.y0
                    or rect.x1 > page_rect.x1
                    or rect.y1 > page_rect.y1
                ):
                    raise PDFRedactionError(
                        f"A bounding box is outside page {detection.page_number}."
                    )

            extracted = " ".join(
                page.get_textbox(rect).strip() for rect in detection_rects
            )
            if not _text_matches_at_location(extracted, detection.value):
                raise PDFRedactionError(
                    "The selected value does not match extractable text at the "
                    f"supplied location on page {detection.page_number}."
                )

            redactions.setdefault(page_index, []).extend(detection_rects)

        original_words = {
            page_index: page.get_text("words")
            for page_index, page in enumerate(document)
        }
        original_page_rects = {
            page_index: page.rect for page_index, page in enumerate(document)
        }
        original_rotations = {
            page_index: page.rotation for page_index, page in enumerate(document)
        }

        for page_index, rects in redactions.items():
            page = document.load_page(page_index)
            unique_rects = {
                (rect.x0, rect.y0, rect.x1, rect.y1): rect for rect in rects
            }
            for rect in unique_rects.values():
                page.add_redact_annot(
                    rect,
                    fill=(0, 0, 0),
                    cross_out=False,
                )
            page.apply_redactions()

        output = document.tobytes(garbage=4, deflate=True)
    except PDFRedactionError:
        raise
    except Exception as exc:
        raise PDFRedactionError(
            "The PDF could not be safely redacted and verified."
        ) from exc
    finally:
        document.close()

    try:
        verified_document = pymupdf.open(
            stream=BytesIO(output), filetype="pdf"
        )
    except Exception as exc:
        raise PDFRedactionError("The redacted PDF could not be reopened.") from exc

    try:
        if verified_document.page_count != len(original_page_rects):
            raise PDFRedactionError("The redacted PDF page count changed.")

        for page_index, page in enumerate(verified_document):
            original_rect = original_page_rects[page_index]
            if (
                abs(page.rect.width - original_rect.width) > 0.01
                or abs(page.rect.height - original_rect.height) > 0.01
                or page.rotation != original_rotations[page_index]
            ):
                raise PDFRedactionError("The redacted PDF page dimensions changed.")

            for rect in redactions.get(page_index, []):
                if _normalized_text(page.get_textbox(rect)):
                    raise PDFRedactionError(
                        f"Text remains at a redacted location on page {page_index + 1}."
                    )

            page_redactions = redactions.get(page_index, [])
            remaining_word_locations: dict[tuple[str, int, int], list[tuple]] = {}
            for word in page.get_text("words"):
                remaining_word_locations.setdefault(_word_bucket(word), []).append(word)
            for word in original_words[page_index]:
                word_rect = pymupdf.Rect(word[:4])
                if any(word_rect.intersects(rect) for rect in page_redactions):
                    continue
                bucket_x, bucket_y = math.floor(word[0]), math.floor(word[1])
                candidates = [
                    candidate
                    for x_offset in (-1, 0, 1)
                    for y_offset in (-1, 0, 1)
                    for candidate in remaining_word_locations.get(
                        (word[4], bucket_x + x_offset, bucket_y + y_offset), []
                    )
                ]
                match = next(
                    (
                        candidate
                        for candidate in candidates
                        if _same_word_location(word, candidate)
                    ),
                    None,
                )
                if match is None:
                    raise PDFRedactionError(
                        "Unselected text was not preserved at its original location."
                    )
                remaining_word_locations[_word_bucket(match)].remove(match)
    finally:
        verified_document.close()

    return output, len(selected_detections)
