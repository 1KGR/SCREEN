# PaperCraft v2 — Cinema Production & Optical Studio

An upgraded, clean-architecture cinema pre-production studio combining **PaperCAM** workflows, **Scriptation**-grade screenplay revision & note transfer, and an interactive **Optical Depth-of-Field Simulator & 3D Camera/Lighting Lab**.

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
