from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class MappedWord:
    text: str
    start: int
    end: int
    bbox: tuple[float, float, float, float]
    page_number: int
    block_number: int
    line_number: int
    word_number: int


@dataclass(frozen=True)
class PageText:
    text: str
    words: tuple[MappedWord, ...]
    page_number: int
    page_width: float
    page_height: float
    page_rotation: int


def build_page_text(page: Any, page_number: int) -> PageText:
    """Create stable text offsets from PyMuPDF words and preserve their positions."""
    extracted_words = page.get_text("words", sort=True)
    ordered_words = sorted(
        extracted_words,
        key=lambda word: (int(word[5]), int(word[6]), int(word[7]), word[1], word[0]),
    )

    text_parts: list[str] = []
    mapped_words: list[MappedWord] = []
    previous_line: tuple[int, int] | None = None
    offset = 0

    for word in ordered_words:
        word_text = str(word[4])
        if not word_text:
            continue

        line = (int(word[5]), int(word[6]))
        if text_parts:
            separator = " " if line == previous_line else "\n"
            text_parts.append(separator)
            offset += len(separator)

        start = offset
        text_parts.append(word_text)
        offset += len(word_text)
        mapped_words.append(
            MappedWord(
                text=word_text,
                start=start,
                end=offset,
                bbox=tuple(float(value) for value in word[:4]),
                page_number=page_number,
                block_number=int(word[5]),
                line_number=int(word[6]),
                word_number=int(word[7]),
            )
        )
        previous_line = line

    unrotated_rect = page.rect * page.derotation_matrix
    return PageText(
        text="".join(text_parts),
        words=tuple(mapped_words),
        page_number=page_number,
        page_width=float(unrotated_rect.width),
        page_height=float(unrotated_rect.height),
        page_rotation=int(page.rotation),
    )


def bboxes_for_span(
    page_text: PageText, start: int, end: int
) -> list[dict[str, float]]:
    if start < 0 or end <= start or end > len(page_text.text):
        return []

    return [
        {
            "x0": word.bbox[0],
            "y0": word.bbox[1],
            "x1": word.bbox[2],
            "y1": word.bbox[3],
        }
        for word in page_text.words
        if word.end > start and word.start < end
    ]
