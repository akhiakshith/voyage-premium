# VOYAGE Python API

FastAPI is the target application backend. The existing Next.js frontend remains in place while its data access is moved from direct Supabase browser calls to this API.

## Local development

```bash
cd backend-python
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export SUPABASE_URL=https://YOUR_PROJECT.supabase.co
export SUPABASE_ANON_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
export AI_PROVIDER=openrouter
export OPENROUTER_API_KEY=YOUR_SERVER_SIDE_OPENROUTER_KEY
export OPENROUTER_MODEL=openrouter/free
# Optional alternative: AI_PROVIDER=gemini plus GEMINI_API_KEY and GEMINI_MODELS
export FRONTEND_URL=http://localhost:3000
uvicorn app.main:app --reload --port 8000
```

## Database and migrations

Supabase Postgres remains the database. The canonical schema history is the ordered SQL migration set in `../supabase/migrations/`; it is deliberately not duplicated as Alembic migrations because the project still uses Supabase Auth, Storage, Postgres functions and RLS. Apply migrations with the Supabase CLI or SQL editor, in filename order, to a local/staging project first.

The migration set currently defines trips, profiles, saved items, wallet document metadata and private Storage bucket, notifications, trip dates, trip collaboration/invitations, support requests, and the corrected invitation-acceptance digest function. Keep migrations forward-only after they have been applied. Add a new numbered SQL migration for every later schema/policy change; never edit an already-applied migration to repair production.

Run database security assertions against a local Supabase stack:

```bash
supabase start
supabase db reset
supabase test db
```

The test suite in `../supabase/tests/` checks required tables, RLS and the invitation RPC. Add behavioural multi-user tests before production cutover.

## API

- `GET /health`
- `GET/PATCH /api/v1/profile`
- `GET/POST/DELETE /api/v1/saved-items`
- `GET/POST/GET by id/PATCH/DELETE /api/v1/trips`
- `POST /api/v1/plan` — itinerary and destination discovery via Gemini `generateContent`
- `GET/POST /api/v1/support-requests`
- `GET/PATCH /api/v1/notifications`
- `GET /api/v1/wallet/documents`, upload URL, completion, download URL and delete
- Trip member and invitation endpoints under `/api/v1/trips/{trip_id}/...`

All user-data routes require a Supabase bearer token. Database requests use the signed-in user's token and rely on the existing RLS policies. Never configure a service-role key in this service.

## AI provider

The planner defaults to OpenRouter when `OPENROUTER_API_KEY` is present, otherwise it uses Gemini only when `AI_PROVIDER=gemini` is explicitly selected (or no OpenRouter key is configured). For the zero-budget demo configuration, set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and `OPENROUTER_MODEL=openrouter/free` privately in the hosting provider. This pins requests to OpenRouter's free-model router; do not configure paid fallback models. OpenRouter free models have availability and rate limits, so the planner returns a clear retry message when quota is exhausted. The API key is server-side only. Gemini remains an optional alternative and is not required for OpenRouter mode.

## Deployment and cutover

Deploy this folder as a Docker web service. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `AI_PROVIDER`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `FRONTEND_URL`, and optionally `REDIS_URL`. For Gemini mode only, configure `GEMINI_API_KEY` and `GEMINI_MODELS`.

The Next.js planner proxy uses `VOYAGE_API_URL`. Do not configure that variable in production until the Python service has been deployed and verified.

This remains a staged migration. The browser-side Supabase data client and auth/session flows still need to be routed through FastAPI. Do not delete the Express service or cut production over until frontend data access, collaboration, support, wallet, notifications, auth, storage and RLS behaviour have passed authenticated staging tests.
