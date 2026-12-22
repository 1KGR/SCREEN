# Dr.Screenplay — Cinema Writing & Pre-Production Studio

An **A24/Apple Noir (`#0A0A0A` / `#161618` / `#F5F5F7` / `#FDB833`)**, offline-first screenwriting and directing workspace built for both first-time storytellers and working directors — supporting English, Tamil, and Tanglish workflows.

### Core Modules
- **Netflix-Style Auto-Dismiss Splash & Spotlight Tour:** Instant precision aperture logo intro dissolving straight into the Production Hub, paired with an interactive gliding Spotlight Tour across both the Hub and open Studio rail (`Back` / `Next` / `Skip`).
- **Production Hub & 3-Card Creation Dock:** Clearly surfaced **Start Fresh (Guided)**, **Upload Script / Story** (`.pdf`, `.docx`, `.fdx`, `.fountain`, `.txt`), and **AI Story Forge**, with **Grid / Slate List / Desk Folders** views, animated Cinema Gold slate progress shimmer, Apple specular rim lighting, pointer-tracking tactile cards, unified XP/Level/Streak Shield, and **Weekly Reel Sprint**.
- **Folio · Director's Archive Desk:** Stacked archival folder tabs (`Title & Credits`, `Logline & Treatment`, `Director's Desk Pinboard`) with draggable, 3D-tilting index cards and persistent `localStorage` desk layouts.
- **DraftRoom & StoryCanvas:** Guided screenplay editor with Left Scene/Cast Navigator, Beat Sheet Templates (`Three-Act`, `Save the Cat`, `Seven-Point`), 1-click Zero-to-Scene Starters, manual session stopwatch, Live Scene Rhythm Ring, progressive block windowing for 100+ page features, word-boundary crew tagging, and pinned bottom status bar.
- **StoryPulse & WorldBook:** Natural story-dependent runtime and English/Tamil/Tanglish tension curve with animated Bezier draw-in, Y-axis grid, `PEAK 72` threshold line, live crosshair beat inspector, 3-Act & Action/Dialogue bars, browser Table-Read, OCR-normalized Character Bible, and top-cast Relationship Graph.
- **OpticStage 3D · DoF, Exposure & 3-Point Lighting Studio:** Unified `CinemaOpticLightingStudio` + `Playground3D` with live lit monitor (aspect mattes, anamorphic oval bokeh, Rule of Thirds, `Rec.709` / `Log`, WB tint, Shutter/ISO/ND exposure), 5-preset **3-Point Lighting Rig** synced directly into Three.js lights, draggable Optical Bench with Airy Disk diffraction warning & hyperfocal snap, and Shot Card saving.
- **SlateMarks & VaultBind:** Active-project-synced SlateMarks markup, single-source Shoot Budget & Stripboard, `.fountain`/`.fdx` codecs, SHA-256 DraftLedger seals, and 6-Part Bound Script PDF export (including Nolan Red stock).

## Stack
- **Backend:** FastAPI + SQLite (`backend/`)
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + React Three Fiber + i18next (`frontend/`)
- **Bilingual:** Full English (`en.json`) & Tamil (`ta.json`) parity (`225` keys)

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
.\.venv\Scripts\python.exe -m pytest -q

# Frontend i18n parity, unit tests, and production build
cd frontend
npm.cmd run check:i18n
npm.cmd test
npm.cmd run build
```
