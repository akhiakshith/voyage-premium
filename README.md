# VOYAGE

VOYAGE is a premium travel-planning application built with Next.js 16, React 19, TypeScript, FastAPI and Supabase.

- **Next.js** (`frontend/`) is the web application.
- **FastAPI** (`backend/`) is the application API and AI planner service.
- **Supabase** remains the platform for Auth, PostgreSQL, Storage and Row Level Security. Keep the SQL migration history in `supabase/migrations/` as the canonical database schema history.
- The legacy Express service has been removed. Do not reintroduce it.

## Local development

1. Copy `.env.example` to `.env` if you do not already have a local `.env`.
2. Add your Supabase project URL and publishable key. Set `OPENROUTER_API_KEY` (and optionally `OPENROUTER_MODEL`) in `.env`. Never commit the key.
3. Start the Python API in a separate terminal:

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/uvicorn app.main:app --app-dir backend --env-file .env --reload --port 8000
```

4. In another terminal, install and start the Next.js application:

```bash
cd frontend
npm ci
npm run dev
```

The website runs at http://localhost:3000 and the API health endpoint at http://localhost:8000/health.

## Supabase database

Apply every SQL migration in `supabase/migrations/` in filename order (or use the Supabase CLI) to a local/staging Supabase project first. The migrations create trips, profiles, saved items, travel-wallet document metadata and its private Storage bucket, notifications, trip collaboration/invitations, support requests and the invitation acceptance function.

The migration set is cumulative. Do not skip migrations or duplicate this schema with Alembic. Keep migrations forward-only after application. Run database checks from the repository root:

```bash
supabase start
supabase db reset
supabase test db
```

The collaboration RLS behaviour (owner/editor/viewer/stranger) is also checked in CI with an in-process Postgres; see `supabase/tests/rls_collaboration.check.mjs`.

User-scoped database requests must use the signed-in user's Supabase token and rely on RLS. Never configure a service-role key in the FastAPI service or expose one to the browser.

## Application checks

```bash
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

Python checks:

```bash
cd backend
python -m compileall -q app
PYTHONPATH=. pytest -q
```

## Deployment

Deploy the Next.js application on Vercel with the project **Root Directory set to `frontend`**. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_VOYAGE_API_URL`, `VOYAGE_API_URL` and `VOYAGE_PROXY_SECRET` (server-only, same value as on Render) for the relevant Vercel environments. The streaming planner route declares `maxDuration = 300`, which requires Fluid compute (the default for new Vercel projects). The API URL variables should point to the verified Render service.

Deploy the FastAPI service using the Docker blueprint in `backend/render.yaml`. If you create the Render service by hand instead of from the blueprint, set **Root Directory** to `backend`; with a native Python service use Build Command `pip install -r requirements.txt` and Start Command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Render's free tier sleeps after about 15 minutes idle, so the first planner request after a quiet spell can take up to a minute (the Plan page explains this while it waits). Set `VOYAGE_PROXY_SECRET` to the same value on Render and Vercel, or the per-visitor planner limit becomes one limit shared by everyone. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `FRONTEND_URL` and `VOYAGE_PROXY_SECRET` privately in Render. Planner abuse controls: `PLANNER_RATE_LIMIT_PER_HOUR` (default 30 per visitor), `PLANNER_DAILY_LIMIT_PER_USER` (default 40 a day per signed-in user, 0 turns it off), `PLANNER_REQUIRE_AUTH` (set `true` to limit AI planning to signed-in users). Set the Vercel API URLs only after the backend health check and authenticated API tests pass. Never commit API keys.

**Cutover gate:** do not route production traffic to FastAPI until frontend data access, auth/session behaviour, collaboration, support, wallet uploads/downloads, notifications, RLS and OpenRouter planning have passed authenticated staging tests. See `backend/README.md` for API details.

## Current external integrations

Live flight inventory, hotel availability, booking, payment processing, live weather and production navigation require their own provider integrations. VOYAGE must label estimates and sample/demo content clearly and must not imply a booking or live availability has been confirmed when it has not.
