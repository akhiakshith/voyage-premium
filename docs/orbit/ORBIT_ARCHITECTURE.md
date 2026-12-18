# ORBIT architecture

## Phase 1: what existed before ORBIT (inspected on `dev` at a25e7fe)

| Layer | Finding |
|---|---|
| Frontend | Next.js 16 / React 19 / Tailwind v4 in `frontend/`, deployed on Vercel. Pages: Home, Explore, Stays, Plan, Trips, Maps, Saved, Wallet, etc. |
| Backend | FastAPI in `backend/` (Render, Docker). ~3,800 lines: `main.py` (planner stream/refine, trips, sharing), `extended.py`, `services/planner.py`, `integrations/openrouter.py`. |
| AI today | **OpenRouter only** (`OPENROUTER_API_KEY`, one model). There is **no Groq or Z.AI code** in the repository, so the India→Groq / world→Z.AI routing in the brief was a decision, not existing behaviour. |
| Data | Supabase tables: `trips`, `trip_members`, `trip_invitations`, `profiles`, `saved_items`, `travel_documents`, `notifications`, `support_requests`. RLS on all. |
| Explore / Stays / Home | Hand-picked sample content hard-coded in the frontend. This is the gap ORBIT is meant to fill. |
| Reusable | Rate limiter (`core/ratelimit.py`), auth dependency (`core/dependencies.py`), PGlite RLS test harness, CI workflow, eval harness pattern. |
| Not reusable as-is | `integrations/openrouter.py` raises `HTTPException` (couples it to FastAPI) and is single-provider, so ORBIT has its own provider layer. |
| Not verified | Whether the Supabase project has PostGIS or pgvector enabled. The schema therefore uses plain latitude/longitude and does not need either. |

## Phase 2: design

```
                      ┌──────────────── VOYAGE (unchanged) ────────────────┐
                      │ planner · Explore · Stays · Maps · Trips           │
                      └───────────────▲────────────────────────────────────┘
                                      │ explicit HTTP interface (future)
  ┌───────────────────────────────────┴──────────── ORBIT  backend/app/orbit/ ────────────────────────────┐
  │ api.py        /api/orbit/health, /status                                                   [built]     │
  │ router.py     geography routing → provider order, fallback, breaker, cache, concurrency    [built]     │
  │ providers/    OpenAI-compatible adapter (Groq, Z.AI), errors, usage, JSON parsing          [built]     │
  │ geo.py        destination → region IN | ROW                                                [built]     │
  │ quality.py    Evidence → per-field verification, completeness/freshness/credibility        [built]     │
  │ dedupe.py     name + distance duplicate probability                                        [built]     │
  │ features.py   sourced/computed features, season, bands, nearest, clusters                  [built]     │
  │ ranking.py    hard constraints + weighted, explained ranking                               [built]     │
  │ security.py   public-URL validation, untrusted-content wrapping                            [built]     │
  │ discovery / research / pipeline / repository (Supabase writes) / job runner                [NOT built] │
  └───────────────────────────────────────┬───────────────────────────────────────────────────────────────┘
                                          │ service role (server only)
                          Supabase: orbit_* tables, RLS public-read of published rows                [schema built]
```

**Boundaries.** `app/orbit` imports nothing from `app.main` or `app.services.planner`. The only change to existing code is
mounting the router and extending the rate limiter to `/api/orbit/` in `main.py`. ORBIT tables have no foreign keys to
`trips`, `profiles` or `saved_items`.

**Planned data flow** (steps 1–15 of the brief): request → resolve region → pick provider → fetch permitted sources
(validated URLs, wrapped as untrusted) → extract with the model → normalise → duplicate check → verify fields from
evidence → engineer features → score quality → store → serve. Today steps 3 and 6–12 exist as tested functions; 4–5, 13–15 do not.

**Decisions worth challenging**
- *One adapter, two vendors.* Both speak the OpenAI chat-completions format; per-vendor config is smaller and safer than two clients.
- *Sequential fallback, never parallel.* Avoids spending free-tier quota twice.
- *Verification is rules over evidence.* A model never supplies a confidence number that is treated as truth.
- *Popularity is not a ranking input.* Fit, evidence quality and freshness are.
- *No vector database.* Semantic search is deferred until there is data and an evaluation to justify it.
