# VOYAGE

VOYAGE is a premium travel-planning application built with Next.js 16, React 19, TypeScript, FastAPI and Supabase.

- **FastAPI** (`backend-python/`) is the target application API and AI planner service.
- **Supabase** remains the platform for Auth, PostgreSQL, Storage and Row Level Security. Keep the SQL migration history in `supabase/migrations/` as the canonical database schema history.
- The legacy Express service has been removed. Do not reintroduce it.

## Local development

1. Copy `.env.example` to `.env.local`.
2. Add the Supabase project URL and publishable key.
3. Start the Python API in a separate terminal:

```bash
cd backend-python
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export SUPABASE_URL=https://YOUR_PROJECT.supabase.co
export SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
export GEMINI_API_KEY=YOUR_SERVER_SIDE_GEMINI_KEY
export FRONTEND_URL=http://localhost:3000
uvicorn app.main:app --reload --port 8000
```

4. In another terminal, install and start the Next.js application:

```bash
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

User-scoped database requests must use the signed-in user's Supabase token and rely on RLS. Never configure a service-role key in the FastAPI service or expose one to the browser.

## Application checks

```bash
npm run lint
npm run typecheck
npm run build
```

Python checks:

```bash
cd backend-python
python -m compileall -q app
pytest -q
```

## Deployment

Deploy the Next.js application from the repository root on Vercel. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and `NEXT_PUBLIC_VOYAGE_API_URL` for the relevant Vercel environments.

Deploy the FastAPI service using the Docker blueprint in `backend-python/render.yaml`. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `GEMINI_API_KEY`, `GEMINI_MODELS` and `FRONTEND_URL` privately in Render. Set `VOYAGE_API_URL` in Vercel to the deployed API base URL after its health check and authenticated API tests pass. Never commit API keys.

**Cutover gate:** do not route production traffic to FastAPI until frontend data access, auth/session behaviour, collaboration, support, wallet uploads/downloads, notifications, RLS and Gemini planning have passed authenticated staging tests. See `backend-python/README.md` for API details.

## Current external integrations

Live flight inventory, hotel availability, booking, payment processing, live weather and production navigation require their own provider integrations. VOYAGE must label estimates and sample/demo content clearly and must not imply a booking or live availability has been confirmed when it has not.
