# ORBIT deployment

State: **nothing is deployed.** The code is on branch `feature/voyage-orbit-v2`, not merged to `dev` or `main`.
Cost: ₹0. No new service, no new dependency, no paid API. Groq and Z.AI are used within their free tiers, and ORBIT caches results.

## To try it locally
1. `git fetch origin && git checkout feature/voyage-orbit-v2`
2. In your private `.env` (never commit it) add `GROQ_API_KEY=` and/or `ZAI_API_KEY=`. Optionally `GROQ_MODEL`, `ZAI_MODEL`.
3. `cd backend && uvicorn app.main:app --port 8000`
4. `curl localhost:8000/api/orbit/health` → shows which providers are configured.
5. Sign in, then `GET /api/orbit/status?deep=true` with your token to confirm each configured model exists on the provider.
   **This is the first real test of the provider layer;** please send me the output (no keys).

## Database (optional today; nothing reads it yet)
Apply `supabase/migrations/202612180001_orbit_foundation.sql` in the Supabase SQL editor or via `supabase db push`.
Undo with `supabase/rollbacks/202612180001_orbit_foundation.down.sql`. It only touches `orbit_*` tables.

## Render / Vercel
Render: add the two keys as environment variables on the existing service; no `render.yaml` change. Vercel: nothing to change.
Free-tier note: Render's free instance sleeps and restarts, which resets the in-memory usage counters, breaker state and cache.
Scheduled discovery will need a trigger that works on a free tier (for example a GitHub Actions cron calling a protected endpoint);
that design is on the roadmap and nothing is built.
