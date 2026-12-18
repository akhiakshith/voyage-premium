# ORBIT API reference

Only what exists. The rest of the brief's proposed contract is listed at the bottom as not built.
Both endpoints are under the global per-client rate limiter (`RATE_LIMIT_PER_MINUTE`).

## `GET /api/orbit/health` (public)
Is each provider configured, and is its circuit breaker open? No outbound calls, no keys, no usage numbers.

```json
{ "status": "ok | degraded | unavailable",
  "providers": { "groq": {"configured": true, "circuit": "closed"}, "zai": {"configured": false, "circuit": "closed"} } }
```
`ok` = every provider usable, `degraded` = at least one usable, `unavailable` = none.

## `GET /api/orbit/status?deep=false` (signed-in users; `Authorization: Bearer <Supabase token>`)
Today's usage per provider (requests, ok, failed, tokens, cache hits, error kinds), the model each provider is set to, and the
routing table. With `deep=true`, also calls each configured provider's `GET /models` once and reports whether the configured
model is in its list. Counters are in memory and reset when the service restarts. `401` without a valid token.

## Not built (do not call; they do not exist)
`/destinations`, `/destinations/{id}`, `/discover`, `/search`, `/stays`, `/activities`, `/restaurants`, `/experiences`,
`/routes`, `/recommendations`, `/trends`, `/sources`, `POST /research`, `POST /refresh`.
They are held back on purpose: with no stored, verified data behind them they could only return invented content.
The planned shape for `POST /research` and `/refresh` is a job (idempotency key → job id → status), as in `orbit_research_jobs`.
