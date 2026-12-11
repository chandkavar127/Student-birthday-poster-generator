# Student Birthday Poster Generator

A React/Vite + TypeScript dashboard and FastAPI service for importing students and embedded photos from DOCX tables, managing background templates, generating individual birthday posters, and exporting an A4 PDF with four posters per page.

- **Live Deployment**: https://bdaygen.vercel.app/
- **No external database required**: Uses local SQLite (`backend/data/students.db` locally, or `/tmp/birthday-data/students.db` on Vercel).

---

## 1. Prerequisites (Fresh PC)

Install the following before starting:

- **Git**
- **Python 3.10+** (tested on Python 3.13)
- **Node.js 18+** and **npm** (tested on Node.js 22)

Verify installations in a terminal:

```powershell
git --version
python --version
node --version
npm --version
```

> On Windows, if `python` is not found, try `py --version`.

---

## 2. Clone the Repository

```powershell
git clone https://github.com/chandkavar127/Student-birthday-poster-generator.git
cd Student-birthday-poster-generator
```

---

## 3. Backend Setup & Run (Terminal 1)

Open a terminal in the project root (`Student-birthday-poster-generator`).

### Windows (PowerShell)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

> If PowerShell blocks `Activate.ps1` with an execution policy error, run:
> `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`
> or run commands directly without activating: `.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload`

### macOS / Linux (Bash/Zsh)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify the backend is running:
- Health check: `http://127.0.0.1:8000/api/health` (returns `{"status":"ok"}`)
- Interactive API docs: `http://127.0.0.1:8000/docs`

On first launch, the backend automatically creates `backend/data/` (`students.db`, `uploads/`, `photos/`, `templates/`, `posters/`, `pdfs/`).

---

## 4. Frontend Setup & Run (Terminal 2)

Open a **second** terminal in the project root (`Student-birthday-poster-generator`):

```powershell
cd frontend
npm ci
npm run dev
```

> If `npm ci` fails due to lockfile permissions, use `npm install`.

Open the URL printed by Vite (default: `http://localhost:5173`). Vite automatically proxies all `/api` requests to `http://127.0.0.1:8000`.

---

## 5. Environment Variables (Optional for Local Dev)

Local development works out of the box with **no `.env` files needed**.

If you deploy frontend and backend on separate origins or customize ports, copy the backend example file or create `.env` files as needed:

```powershell
# Backend (optional)
copy backend\.env.example backend\.env
```

- **Backend (`backend/.env`)**:
  - `FRONTEND_URL`: Allowed frontend origin (e.g. `https://bdaygen.vercel.app`)
  - `CORS_ORIGINS`: Optional comma-separated list of additional allowed origins
  - `CORS_ORIGIN_REGEX`: Optional regex for preview origins
  - `BIRTHDAY_DATA_DIR`: Optional custom directory for SQLite and generated files
- **Frontend (`frontend/.env`)**:
  - `VITE_API_BASE_URL`: Backend base URL when not using the Vite dev proxy or same-origin routing

---

## 6. Run Tests & Production Build Checks

### Backend Tests

From `backend/` with the virtual environment active:

```powershell
pip install pytest httpx
python -m pytest -v
```

The workflow tests create a DOCX fixture with embedded photos and verify table ordering, cell-to-photo extraction, valid PDF output, and exact pagination for 4, 10, 33, 50, and 100 posters.

### Frontend TypeScript & Production Build Check

From `frontend/`:

```powershell
npx tsc --noEmit
npm run build
```

Production output is generated in `frontend/dist/`.

---

## 7. Application Workflow

1. Upload a `.docx` containing a table with department, student name, and photo columns.
2. Review extracted records and replace photos or edit names/departments as needed.
3. Choose a built-in pastel style or upload/select a custom PNG/JPG/JPEG background.
4. Generate the posters, inspect the A4 preview, and download the complete PDF or individual PNGs.

DOCX records are processed in table and row order. Embedded images are resolved from each cell's DrawingML relationship rather than assigned by position elsewhere in the document. For simple department-heading rows, the department carries forward to subsequent student rows. Image-less students remain visible and are marked in the UI and poster; they are never silently removed.

Uploads are limited to 50 MB per DOCX, 15 MB per replacement photo, and 20 MB per template locally.

---

## 8. Vercel Deployment

This repository is configured as a single Vercel project using **Vercel Services** ([vercel.json](vercel.json)):

- **`frontend`** (`frontend/`, Vite): serves the React + TypeScript SPA on `/(.*)`.
- **`backend`** (`backend/`, FastAPI, entrypoint `app/main.py`): serves all `/api/(.*)` routes on the same domain.
- **No external database**: on Vercel (`VERCEL=1`), `DATA_DIR` defaults to `/tmp/birthday-data` because the bundle filesystem is read-only (`/tmp` is ephemeral per serverless instance, and Vercel request/response payloads are limited to 4.5 MB).
- **Local Vercel simulation**: run `vercel dev` from the repository root.

Push to `main` on GitHub to trigger automatic Vercel deployments once linked.

---

## 9. Troubleshooting

- **PowerShell `Activate.ps1` cannot be loaded**: Run `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned` once, or invoke `.\.venv\Scripts\python.exe` directly.
- **`Port 8000` or `5173` already in use**: Stop the existing process or pass `--port 8001` to `uvicorn` (and update `frontend/vite.config.ts` proxy if needed).
- **`No module named pytest` or `httpx`**: Run `pip install pytest httpx` inside `backend/.venv`.
- **Frontend shows network errors locally**: Make sure Terminal 1 (`uvicorn app.main:app --reload`) is running on `http://127.0.0.1:8000`.
