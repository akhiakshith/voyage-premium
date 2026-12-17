# VOYAGE Python API

FastAPI is the target application backend. The existing Next.js frontend remains in place while its data access is moved from direct Supabase browser calls to this API.

## Local development

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements-dev.txt
.venv/bin/uvicorn app.main:app --app-dir backend --env-file .env --reload --port 8000
```

Keep local credentials in the repository-root `.env` file. `.env.example` documents the required variable names and must not contain real secrets.

## Database and migrations

Supabase Postgres remains the database. The canonical schema history is the ordered SQL migration set in `../supabase/migrations/`; it is deliberately not duplicated as Alembic migrations because the project still uses Supabase Auth, Storage, Postgres functions and RLS. Apply migrations with the Supabase CLI or SQL editor, in filename order, to a local/staging project first.

The migration set currently defines trips, profiles, saved items, wallet document metadata and private Storage bucket, notifications, trip dates, trip collaboration/invitations, support requests, the corrected invitation-acceptance digest function, the editor-update fix, and read-only trip share links (`202612170001`). Keep migrations forward-only after they have been applied. Add a new numbered SQL migration for every later schema/policy change; never edit an already-applied migration to repair production.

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
- `POST /api/v1/plan` — itinerary and destination discovery via OpenRouter chat completions
- `POST /api/v1/plan/stream` — itinerary generated one day at a time, streamed as NDJSON (`progress`, `overview`, `day`, `complete`, `error` events)

Planner rules: concrete travel dates decide the number of days (inclusive); otherwise an explicit duration in the prompt ("4-day", "2 weeks") wins over the selector. Trips are limited to 1–21 days. Model output is normalised before it reaches the browser (activity periods, list fields, coordinates). Planner routes have their own per-visitor hourly limit (`PLANNER_RATE_LIMIT_PER_HOUR`).
- `GET/POST /api/v1/support-requests`
- `GET/PATCH /api/v1/notifications`
- `GET /api/v1/wallet/documents`, upload URL, completion, download URL and delete
- Trip member and invitation endpoints under `/api/v1/trips/{trip_id}/...`

All user-data routes require a Supabase bearer token. Database requests use the signed-in user's token and rely on the existing RLS policies. Never configure a service-role key in this service.

## Code layout (read before editing)

Live request handling is in `app/main.py` (profile, saved items, trips, planner) and `app/extended.py` (support, notifications, wallet, collaboration). Shared planner logic is in `app/services/planner.py`, rate limiting in `app/core/ratelimit.py`, the TTL cache in `app/core/cache.py`.

`app/api/v1/*.py`, `app/core/security.py`, `app/core/dependencies.py` and `app/integrations/supabase.py` are an unfinished modular refactor and are **not mounted** by `app.main`. Editing them has no effect. Either finish the migration (include those routers and delete the duplicate handlers in `main.py`/`extended.py`) or delete them.

## AI provider

OpenRouter is the only AI provider used by the planner. Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` privately in the hosting provider. The free-model router can be rate-limited or temporarily unavailable; in those cases the API reports the OpenRouter error and does not switch providers. Keep provider keys server-side only.

## Deployment and cutover

Deploy this folder as a Docker web service. Configure `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `FRONTEND_URL` and `VOYAGE_PROXY_SECRET`. (`REDIS_URL` is not read by the code yet; rate limits and the cache are per instance.)

The Next.js planner proxy uses `VOYAGE_API_URL`. Do not configure that variable in production until the Python service has been deployed and verified.

The legacy Express backend has been removed. Supabase remains responsible for browser authentication and session management; user-data operations should go through FastAPI using the signed-in user's bearer token. Do not route production traffic to this service until planner, profile, saved items, trips, collaboration, support, wallet, notifications, Storage and RLS behaviour have passed authenticated staging tests.
