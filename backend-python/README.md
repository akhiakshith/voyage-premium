# VOYAGE Python API

FastAPI service replacing the legacy Express API and Next.js planner route. The existing frontend remains Next.js/TypeScript.

## Run locally

```bash
cd backend-python
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export SUPABASE_URL=...
export SUPABASE_ANON_KEY=...
export GEMINI_API_KEY=...
export FRONTEND_URL=http://localhost:3000
uvicorn app.main:app --reload --port 8000
```

Interactive API docs: http://localhost:8000/docs

## Deploy

Create a Render Docker web service using `backend-python/Dockerfile` (or the included render.yaml). Configure the Supabase URL and publishable/anon key, the existing server-side Gemini key, and comma-separated frontend origins. Never use a Supabase service-role key.

## Routes

- `GET /health`
- `GET/PATCH /api/v1/profile`
- `GET/POST/DELETE /api/v1/saved-items`
- `GET/POST/GET by id/PATCH/DELETE /api/v1/trips`
- `POST /api/v1/plan` (itinerary or destination discovery)

All user-data routes require a Supabase bearer token. Supabase RLS remains enabled; requests use the signed-in user's token.

## Migration status

This is the first Python migration slice. Do not remove the legacy Express service or switch the production frontend until collaboration, support requests, travel documents, notifications, auth callback flows, and all browser-side Supabase data access have been ported and verified. The production app is intentionally not switched by this commit.
