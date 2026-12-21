from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.pdf import router as pdf_router

app = FastAPI(title="PrivyShield API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

app.include_router(pdf_router)


@app.get("/api/v1/health")
def get_health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "service": "PrivyShield API",
        "model_ready": False,
    }
