from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.detection import router as detection_router
from app.api.routes.pdf import router as pdf_router
from app.api.routes.redaction import router as redaction_router
from app.services.nlp_service import nlp_readiness

app = FastAPI(title="PrivyShield API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["X-Redacted-Detection-Count"],
)

app.include_router(pdf_router)
app.include_router(detection_router)
app.include_router(redaction_router)


@app.get("/api/v1/health")
def get_health() -> dict[str, str | bool | list[str]]:
    nlp_status = nlp_readiness()
    nlp_ready = bool(nlp_status["available"])
    warnings = [str(nlp_status["warning"])] if nlp_status["warning"] else []
    available_features = [
        "pdf_inspection",
        "regex_detection",
        "pdf_redaction",
    ]
    if nlp_ready:
        available_features.append("nlp_detection")

    return {
        "status": "ok",
        "service": "PrivyShield API",
        "regex_ready": True,
        "nlp_ready": nlp_ready,
        "model_ready": nlp_ready,
        "available_features": available_features,
        "warnings": warnings,
    }
