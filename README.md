# PrivyShield

PrivyShield is a text-based PDF review and redaction workspace. The React
frontend renders the original PDF, requests PII detections from the FastAPI
backend, lets users select findings, previews proposed redactions, and
downloads a backend-generated PDF after redaction succeeds.

## Project layout

- `frontend/` — React, TypeScript, Vite, PDF.js UI and tests.
- `backend/` — FastAPI endpoints, PyMuPDF processing and tests.
- `docs/` — architecture and development notes.
- `sample-data/` — non-sensitive demo input.

## Requirements

- Node.js 20.19+ or 22.12+
- Python 3.11+

## Run locally (PowerShell)

Create and install the backend environment:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

Optional NLP uses Presidio and the locally installed spaCy English model. The
backend does not download a model automatically. To enable name, location, and
organization detection, install the model once:

```powershell
python -m spacy download en_core_web_sm
```

To run regex detection only, disable NLP before starting the API:

```powershell
$env:PRIVYSHIELD_NLP_ENABLED = "false"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Otherwise start the backend with:

```powershell
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

In another terminal:

```powershell
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`. The frontend's API default is
`http://127.0.0.1:8000`; override it by setting `VITE_API_BASE_URL` before
starting Vite. CORS allows the default Vite origins
`http://localhost:5173` and `http://127.0.0.1:5173`.

Check backend readiness at `http://127.0.0.1:8000/api/v1/health`. It reports
regex readiness, whether optional NLP initialized successfully, available
features, and any NLP warning.

## API

All PDF endpoints accept multipart uploads in the `file` field. PDFs are
limited to 10 MB and 50 pages. Unsupported, encrypted, empty, or invalid PDFs
are rejected.

### `POST /api/v1/pdf/inspect`

Validates the PDF and returns page count, metadata, rotation, dimensions, and
extractable text.

### `POST /api/v1/pdf/detect`

Returns actual findings from the uploaded PDF. The optional multipart field
`enable_nlp` defaults to enabled; `false` skips NLP for that request. The
`PRIVYSHIELD_NLP_ENABLED=false` environment setting disables it globally.

The JSON response contains `processing_status` (`success`, `partial`, or
`no_text`), `page_count`, `detections`, `category_counts`, and `warnings`.
Each finding includes a stable scan-local ID, category `type`, detected
`value`, one-based `page_number`, one or more PyMuPDF-coordinate `bboxes`,
unrotated `page_width` and `page_height`, `page_rotation`, `source`
(`REGEX` or `NLP`), and a confidence score. Regex categories include email,
Indian PAN, Aadhaar-like numbers, IFSC, Indian phone numbers, and bank account
numbers only when account-related context is present. NLP can identify
`PERSON`, `LOCATION`, and `ORGANIZATION`. When optional NLP is unavailable,
regex findings are still returned with a partial status and a warning.

Coordinates refer to the unrotated PyMuPDF page coordinate space, matching
the redaction endpoint. The frontend converts them to visible PDF.js viewport
coordinates for highlighting.

### `POST /api/v1/pdf/redact`

Send the original PDF in `file` and a JSON array in multipart field
`selected_detections`. Each selected object contains `id`, `type`, `value`,
`page_number`, and `bboxes`. The backend validates that the supplied text is at
the specified location, applies permanent text redactions, verifies the
result, and returns an `application/pdf` attachment named
`<original>_redacted.pdf`. `X-Redacted-Detection-Count` reports the number of
redacted detections. The frontend only enables the successful-result state
after validating the returned PDF and count.

## Privacy and limitations

The frontend retains the original PDF in memory while it is open and sends it
to the configured API for inspection, detection, or redaction. The default is
a local API; if `VITE_API_BASE_URL` points elsewhere, the document is sent to
that configured service. This application does not persist uploaded PDFs,
detection results, or redacted files to a database or browser storage.

Detection and redaction operate on extractable PDF text, not OCR. Image-only
or scanned pages are not text-scanned: if all pages lack extractable text the
scan returns `no_text`, and if only some pages lack text it returns `partial`
with the page numbers that were not scanned. OCR, image redaction, and
metadata, attachment, or other non-text sanitization are not provided. A
successful text redaction is not a guarantee that every sensitive item in a
PDF has been removed. Review the output and use appropriate independent
sanitization for documents requiring broader removal.

## Tests and build

```powershell
# Frontend
cd frontend
npm test
npm run build

# Backend (from repository root)
cd ..\backend
.\.venv\Scripts\Activate.ps1
python -m pytest
```
