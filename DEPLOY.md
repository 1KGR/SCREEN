# Deploying Dr.Screenplay Online

Dr.Screenplay ships with a multi-stage `Dockerfile` that builds the React/Vite frontend (`frontend/dist`) and serves both the SPA and FastAPI API from a single container.

## 1. Deploy on Render (1-Click Blueprint)
1. Push `https://github.com/1KGR/SCREEN` to GitHub.
2. In Render Dashboard -> **New +** -> **Blueprint**, connect `1KGR/SCREEN`.
3. Render reads `render.yaml`, builds `Dockerfile`, mounts persistent `/data` for SQLite (`PAPERCRAFT_DB_PATH=/data/papercraft.db`), and exposes your live URL.

## 2. Deploy on Railway
1. New Project -> **Deploy from GitHub repo** (`1KGR/SCREEN`).
2. Railway auto-detects `Dockerfile`.
3. Add a Volume mounted at `/data` and set `PAPERCRAFT_DB_PATH=/data/papercraft.db`.

## 3. Deploy on Google Cloud Run
```bash
gcloud run deploy dr-screenplay \
  --source . \
  --region us-east1 \
  --allow-unauthenticated
```

## Optional AI Environment Variables
- `GEMINI_API_KEY`: Enables Gemini 2.5 Flash cloud inference.
- `OLLAMA_BASE_URL` / `OLLAMA_MODEL`: Connects to a self-hosted Ollama cinema model (e.g. `qwen2.5:7b` or `dr-screenplay:latest`).
