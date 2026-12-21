from functools import lru_cache
from importlib.util import find_spec
import os
from typing import Any


def _environment_flag(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None:
        return default
    return value.strip().casefold() in {"1", "true", "yes", "on"}


_NLP_ENABLED = _environment_flag("PRIVYSHIELD_NLP_ENABLED", True)
_MODEL_NAME = os.getenv("PRIVYSHIELD_SPACY_MODEL", "en_core_web_sm").strip()
if not _MODEL_NAME:
    _MODEL_NAME = "en_core_web_sm"
_SUPPORTED_ENTITIES = ("PERSON", "LOCATION", "ORGANIZATION")


@lru_cache(maxsize=1)
def _load_analyzer() -> tuple[Any | None, str | None]:
    if not _NLP_ENABLED:
        return (
            None,
            "Optional NLP is disabled by PRIVYSHIELD_NLP_ENABLED; using regex detection only.",
        )

    try:
        if find_spec("presidio_analyzer") is None:
            return None, "Optional NLP dependencies are unavailable; using regex detection only."

        import spacy

        if not spacy.util.is_package(_MODEL_NAME):
            return (
                None,
                f"Optional NLP model {_MODEL_NAME} is unavailable; using regex detection only.",
            )
    except Exception:
        return None, "Optional NLP dependencies are unavailable; using regex detection only."

    try:
        from presidio_analyzer import AnalyzerEngine
        from presidio_analyzer.nlp_engine import NlpEngineProvider

        provider = NlpEngineProvider(
            nlp_configuration={
                "nlp_engine_name": "spacy",
                "models": [{"lang_code": "en", "model_name": _MODEL_NAME}],
            }
        )
        nlp_engine = provider.create_engine()
        analyzer = AnalyzerEngine(
            nlp_engine=nlp_engine,
            supported_languages=["en"],
        )
    except Exception:
        return None, "Optional NLP initialization failed; using regex detection only."
    return analyzer, None


def nlp_enabled() -> bool:
    return _NLP_ENABLED


def nlp_readiness() -> dict[str, bool | str | None]:
    """Report readiness after one cached, local-only analyzer initialization attempt."""
    analyzer, warning = _load_analyzer()
    return {"available": analyzer is not None, "warning": warning}


def analyze_text(text: str) -> tuple[list[dict[str, Any]], str | None]:
    analyzer, warning = _load_analyzer()
    if analyzer is None:
        return [], str(warning)

    try:
        results = analyzer.analyze(
            text=text,
            language="en",
            entities=list(_SUPPORTED_ENTITIES),
        )
    except Exception:
        return [], "Optional NLP analysis failed; using regex detection only."

    return (
        [
            {
                "start": int(result.start),
                "end": int(result.end),
                "type": str(result.entity_type),
                "confidence": float(result.score),
            }
            for result in results
            if result.entity_type in _SUPPORTED_ENTITIES
            and 0 <= result.start < result.end <= len(text)
        ],
        None,
    )
