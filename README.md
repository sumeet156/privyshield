# PrivyShield

PrivyShield is a privacy-first document redaction tool. Its planned architecture
keeps document editing, review, redaction, and export in the React frontend; a
local FastAPI service will add optional Presidio and spaCy detections. The
frontend will remain usable if that service is unavailable.

The current foundation includes a Vite + React + TypeScript frontend and a
FastAPI health endpoint. It does not yet process or store document contents.

## Project layout

- `frontend/` — React application and Vite development server.
- `backend/` — FastAPI application, dependency list, and backend tests.
- `docs/` — architecture and development notes as implementation progresses.
- `sample-data/` — non-sensitive demo input as implementation progresses.

## Requirements

- Node.js 20.19+ or 22.12+
- Python 3.11+

## Run the backend (PowerShell)

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Check `http://127.0.0.1:8000/api/v1/health`. The initial health response
reports `model_ready: false` because NLP setup is planned for a later phase.

## Run the frontend (PowerShell)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` and choose **Check connection**. The browser calls
the local health endpoint and displays whether the API is reachable. The health
check sends no document data.

To point the frontend at another local API origin, set
`VITE_API_BASE_URL` before starting Vite. Its default is
`http://127.0.0.1:8000`.

## Validate

```powershell
# Frontend
cd frontend
npm run build

# Backend (from the repository root)
cd ..\backend
python -m pytest
```

## Phase A: PDF upload and viewer

The frontend now supports PDF selection and drag-and-drop, 10 MB / 50-page
validation, PDF.js rendering, page navigation, zoom controls, and local text
extraction. The FastAPI `/api/v1/pdf/inspect` endpoint validates PDF structure
and returns page metadata and extracted text using PyMuPDF.

The Phase A frontend does not detect PII or apply redactions.
The backend also includes a standalone `/api/v1/pdf/redact` router that
validates selected text locations and applies permanent PyMuPDF redactions.
It is intentionally not registered in `app.main` yet; the integration owner
must register it before the endpoint is available through the running app.
This operation verifies extracted text only and is not a guarantee of complete
PDF sanitization for images, attachments, metadata, or other non-text content.

## Frontend detection and review workspace

The frontend posts the original PDF to `POST /api/v1/pdf/detect` as multipart
field `file`. It expects a JSON response with a `detections` array and optional
`processing_status`. Each detection needs an `id`, `type`, `value`, page number
(`pageNumber` or `page_number`), source (`REGEX`, `NLP`, or `CUSTOM`), and one
or more `{x0, y0, x1, y1}` rectangles in `bbox`, `bboxes`, or
`bounding_boxes`. Optional confidence values must be between 0 and 1.

For permanent redaction, the frontend posts the original PDF as `file` and the
selected detection objects as JSON in multipart field `detections` to
`POST /api/v1/pdf/redact`. A successful response must have PDF content type.
The frontend does not substitute mock findings or report redaction success
when these endpoints are unavailable.

The current backend checkout only provides `/api/v1/pdf/inspect`; detection
and redaction controls surface an unavailable-endpoint message until those
backend routes are merged and integrated.

The API base defaults to `http://127.0.0.1:8000` and can be overridden with
`VITE_API_BASE_URL`. PDFs are sent to that configured API, so keep it pointed at
a trusted local backend for private documents. Detection results, audit entries,
and redacted output remain in memory only.

Frontend tests:

```powershell
cd frontend
npm test
npm run build
```

Backend tests:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest
```
