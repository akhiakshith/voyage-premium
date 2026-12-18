# VOYAGE ORBIT

ORBIT is the travel-intelligence layer behind VOYAGE: it is meant to discover, research, verify and structure travel
information, and hand it to the planner, Explore, Stays and Maps through explicit APIs.

**Honest status (branch `feature/voyage-orbit-v2`): the foundation is built; the intelligence pipeline is not.**
Nothing in ORBIT today discovers or researches anything on the internet, stores any travel data, or changes what
VOYAGE shows users. What exists is the part everything else stands on, tested without any live service.

| Area | Status |
|---|---|
| AI provider layer: Groq / Z.AI adapter, geography routing, fallback, circuit breaker, usage, cache, bounded concurrency | Implemented, unit-tested against a mock HTTP transport. **Never run against live Groq or Z.AI.** |
| Verification (per-field status from evidence) and quality scores | Implemented, tested with synthetic data |
| Duplicate detection, feature engineering, explainable ranking | Implemented, tested with synthetic data |
| URL (SSRF) validation, prompt-injection containment | Implemented, tested. The fetcher that must use them does not exist yet |
| Database schema, RLS, rollback | Written, tested on PGlite (in-process Postgres). **Not applied to your Supabase.** |
| `GET /api/orbit/health`, `GET /api/orbit/status` | Implemented, tested |
| Discovery, research and job runner, persistence code, destination/search/recommendation APIs | **Not built** |
| VOYAGE integration (planner, Explore, Stays, Maps) | **Not built**; the planner is untouched |

Documents: [Architecture](ORBIT_ARCHITECTURE.md) · [Data model](ORBIT_DATA_MODEL.md) · [API](ORBIT_API_REFERENCE.md) ·
[Feature engineering](ORBIT_FEATURE_ENGINEERING.md) · [AI providers](ORBIT_AI_PROVIDERS.md) · [Security](ORBIT_SECURITY.md) ·
[Testing](ORBIT_TESTING.md) · [Deployment](ORBIT_DEPLOYMENT.md) · [Roadmap](ORBIT_ROADMAP.md)

Code: `backend/app/orbit/` · tests: `backend/tests/test_orbit_*.py` · schema: `supabase/migrations/202612180001_orbit_foundation.sql`
