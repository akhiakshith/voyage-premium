# ORBIT roadmap

Ordered by what unlocks the next thing. Each step is only "done" with tests and a real run.

1. **Prove the provider layer live** (needs your keys): `/api/orbit/status?deep=true`, then one real research call per provider; confirm model names, JSON mode, and whether Z.AI needs a `thinking` setting. Fix defaults from what actually happens.
2. **Apply the migration** to Supabase and add the repository layer (service-role writes: upsert entity by `dedupe_key`, append evidence, write features/quality).
3. **Source registry and a safe fetcher**: `orbit_sources` populated by hand (official tourism boards first), robots.txt and terms check, connect to the validated IP, re-validate redirects, size and time limits.
4. **Research pipeline for one destination type** (destinations): extract with the model from wrapped sources → schema validation → dedupe → verify → features → quality → store as `draft`; a person reviews before `published`.
5. **Job runner**: `POST /api/orbit/research` and `/refresh` as idempotent jobs, retries with backoff, run from a free scheduler, quota-aware.
6. **Read APIs**: destinations, search (keyword first), recommendations using the existing ranking.
7. **Integrate with VOYAGE, one surface at a time**: replace Explore's hard-coded destinations first, behind a fallback to the current content; then Stays, Maps; planner context last, through an explicit interface, without rewriting the planner or PlanStudio.
8. **Then, only with data to justify them**: accommodation, activities, routes, events; embeddings and hybrid search (using existing Supabase capabilities); tuning of weights and thresholds against an evaluation set; durable usage history.
