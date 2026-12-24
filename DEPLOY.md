# Deploying Dr.Screenplay Live

## 1. Backend API → Render (Docker)
1. Push your repo to GitHub (`1KGR/SCREEN`).
2. On [render.com](https://render.com), click **New → Blueprint** and select this repository.
3. Render reads [`render.yaml`](./render.yaml) and builds [`backend/Dockerfile`](./backend/Dockerfile) automatically.
4. Set environment variable `ALLOWED_ORIGINS` to your Vercel URL (e.g. `https://your-app.vercel.app,http://localhost:5174`).
5. Copy the live backend URL (e.g. `https://dr-screenplay-api.onrender.com`).

## 2. Frontend PWA → Vercel
1. On [vercel.com](https://vercel.com), click **Add New → Project** and import `1KGR/SCREEN`.
2. Set **Root Directory** to `frontend`.
3. Add Environment Variables:
   - `VITE_API_BASE_URL` = your Render backend URL (if overriding local proxy)
   - `VITE_SUPABASE_URL` = your Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = your Supabase Publishable / Anon Key
4. Deploy — [`frontend/vercel.json`](./frontend/vercel.json) handles SPA routing and keeps `sw.js` fresh.

## 3. Enable Google Sign-In in Supabase
1. Open your **`dr-screenplay`** project in Supabase Dashboard → **Authentication → Providers → Google**.
2. Toggle **Enabled** and paste your Google Cloud OAuth Client ID & Secret.
3. Under **Authentication → URL Configuration**, add:
   - Site URL: `https://your-vercel-domain.vercel.app`
   - Redirect URLs: `http://localhost:5174`, `https://your-vercel-domain.vercel.app`
4. Restart the app — the **`Continue with Google`** button in **Writer Profile** activates automatically!
