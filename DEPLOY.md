# Deploying Dr.Screenplay Live

**Live Vercel Frontend:** `https://dr-screenplay.vercel.app`

## 1. Backend API → Render (Docker)
1. Push your repo to GitHub (`1KGR/SCREEN`).
2. On [render.com](https://render.com), click **New → Blueprint** and select `1KGR/SCREEN`.
3. Render reads [`render.yaml`](./render.yaml) and builds [`backend/Dockerfile`](./backend/Dockerfile) automatically.
4. Set environment variable `ALLOWED_ORIGINS` to:
   `https://dr-screenplay.vercel.app,http://localhost:5174`
5. Copy the live backend URL (e.g. `https://dr-screenplay-api.onrender.com`) and set `VITE_API_BASE_URL` on Vercel (`dr-screenplay`), then redeploy.

## 2. Frontend PWA → Vercel (Connected)
1. Linked to `1KGR/SCREEN` with **Root Directory** = `frontend` ([`frontend/vercel.json`](./frontend/vercel.json) handles SPA routing and keeps `sw.js` fresh).
2. Environment Variables on Vercel:
   - `VITE_SUPABASE_URL` = `https://pbtwoqjrwiajrjzjohhw.supabase.co` (set)
   - `VITE_SUPABASE_ANON_KEY` = Supabase Anon Key (set)
   - `VITE_API_BASE_URL` = your Render backend URL (set after Step 1)

## 3. Enable Google Sign-In in Supabase (`pbtwoqjrwiajrjzjohhw`)
1. Open **`dr-screenplay`** in Supabase Dashboard → **Authentication → Providers → Google** (Enabled).
2. Under **Authentication → URL Configuration**, set:
   - **Site URL:** `https://dr-screenplay.vercel.app`
   - **Redirect URLs:** `https://dr-screenplay.vercel.app` and `http://localhost:5174`
