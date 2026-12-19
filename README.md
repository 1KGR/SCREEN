# Dr.Screenplay — Cinema Writing & Pre-Production Studio

An OLED-dark, offline-first screenwriting and directing workspace built for both first-time storytellers and working directors — supporting English, Tamil, and Tanglish workflows.

### Core Modules
- **DraftRoom & StoryCanvas:** Guided screenplay editor with Undo/Redo, unfilmable-action detection, visual beat corkboard, and 24 FPS SMPTE timecode HUD.
- **StructureLab & StoryPulse:** Live Linear vs. Non-Linear narrative simulator, PulseArc tension curve, and multi-voice browser Table-Read.
- **SlateMarks & WorldBook:** On-set crew color tagging, facing-page sketches, zero-leak Character Bible, and Script Supervisor Continuity Matrix.
- **OpticStage 3D & MarkStage:** Top-down floorplan with 180°/30° continuity rules, real-time DoF/Bokeh viewfinder, and 3D camera blocking.
- **VaultBind & DraftLedger:** 6-Part Bound Script PDF compiler (including Nolan Red anti-leak stock), `.fountain`/`.fdx` codecs, and SHA-256 Authorship Seals.

## Stack
- **Backend:** FastAPI + SQLite (`backend/`)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + React Three Fiber + i18next (`frontend/`)
- **Bilingual:** Full English (`en.json`) & Tamil (`ta.json`) parity across UI & `aria-label`s

## Running Locally

### 1. Backend API (`:8000`)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (`:5174`)
```powershell
cd frontend
npm.cmd run dev
```

## Verification Commands
```powershell
# Backend tests
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend i18n parity, unit tests, and production build
cd frontend
npm.cmd run check:i18n
npm.cmd test
npm.cmd run build
```
