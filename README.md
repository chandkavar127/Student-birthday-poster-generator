# Student Birthday Poster Generator

A local-first React/Vite dashboard and FastAPI service for importing students and embedded photos from DOCX tables, managing background templates, creating individual birthday posters, and exporting an A4 PDF with four posters per page.

## Requirements

- Python 3.10 or newer
- Node.js 18 or newer

## Run locally

Open two terminals from the project root.

### Backend

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload
```

The API is available at `http://127.0.0.1:8000` and interactive API docs at `http://127.0.0.1:8000/docs`. The backend creates its SQLite database and working folders under `backend/data/` on first launch.

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). Vite proxies `/api` requests to the local backend.

## Workflow

1. Upload a `.docx` containing a table with department, student name, and photo columns.
2. Review extracted records and replace photos or edit names/departments as needed.
3. Choose a built-in pastel style or upload/select a custom PNG/JPG/JPEG background.
4. Generate the posters, inspect the A4 preview, download the complete PDF or individual PNGs.

DOCX records are processed in table and row order. Embedded images are resolved from each cell's DrawingML relationship rather than assigned by position elsewhere in the document. For simple department-heading rows, the department carries forward to subsequent student rows. Image-less students remain visible and are marked in the UI and poster; they are never silently removed.

Uploads are limited to 50 MB per DOCX, 15 MB per replacement photo, and 20 MB per template. This application is intended for local use; put it behind suitable authentication and configure deployment security before exposing it to a network.

## Tests

From `backend/` with the dependencies installed:

```powershell
python -m pytest
```

The workflow tests create a DOCX fixture with embedded photos and verify table ordering, cell-to-photo extraction, valid PDF output, and exact pagination for 4, 10, 33, 50, and 100 posters. The named reference DOCX and images were not present in the supplied workspace, so the actual 33-record document could not be tested here.

## Vercel Deployment

Deploy this repository as two separate Vercel projects connected to the same GitHub repository (no external database required):

### 1. Backend (`backend/`)
- **Root Directory**: `backend`
- **Framework Preset**: FastAPI / Other (auto-detected from `app/main.py` and `backend/vercel.json`)
- **Environment Variables**:
  - `FRONTEND_URL`: Production URL of the deployed frontend (e.g. `https://your-frontend.vercel.app`)
  - `CORS_ORIGINS`: Optional comma-separated list of additional allowed origins
  - `CORS_ORIGIN_REGEX`: Optional regex for preview origins (e.g. `https://.*\\.vercel\\.app`)
- **Serverless Notes**:
  - On Vercel (`VERCEL=1`), `DATA_DIR` defaults to `/tmp/birthday-data` because the deployment bundle filesystem is read-only.
  - `/tmp` storage is ephemeral per serverless instance; no external database is used.
  - Vercel serverless request/response payloads are limited to 4.5 MB.

### 2. Frontend (`frontend/`)
- **Root Directory**: `frontend`
- **Framework Preset**: Vite
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_API_BASE_URL`: Production URL of the deployed backend (e.g. `https://your-backend.vercel.app`)

Push to `main` on GitHub to trigger automatic Vercel deployments once both projects are linked.
