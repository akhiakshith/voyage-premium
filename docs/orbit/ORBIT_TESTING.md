# ORBIT testing

Every number here comes from a run in this session. Nothing was run against live Groq, live Z.AI, or a real Supabase project.

| Suite | Result |
|---|---|
| Backend `pytest` (whole backend) | **207 passed** (72 existing + 135 ORBIT) |
| ORBIT provider layer (`test_orbit_providers.py`) | 52 tests |
| ORBIT engines (`test_orbit_engines.py`) | 41 tests |
| ORBIT security (`test_orbit_security.py`) | 35 tests |
| ORBIT API (`test_orbit_api.py`) | 7 tests |
| ORBIT schema, RLS, rollback on PGlite (`supabase/tests/orbit_rls.check.mjs`) | **27 checks passed** |
| Existing collaboration RLS checks with the ORBIT migration applied | 16 passed (no regression) |
| `ruff check --select F,E9` | clean |

**Covered:** provider routing by geography, fallback, no duplicate calls, unconfigured providers skipped without being counted as failures,
rate-limit vs quota vs auth vs timeout vs 5xx vs invalid-JSON handling, `Retry-After` capped, circuit breaker open / skip / half-open recovery,
usage counting, cache hit and expiry, bounded concurrency with failure isolation, key never in errors, health and deep model check,
JSON extraction (accepts fences and prose, rejects truncated or non-object), duplicate detection (including false-positive and
different-country cases), verification statuses, freshness and quality formulas, features (season, year-wrap, bands, clusters, invalid
coordinates), ranking (hard filters, unknown data never helps, ties, weights, explanations), SSRF and prompt-injection containment,
auth on `/status`, and the global rate limiter on ORBIT routes.

**Checked that the tests can fail.** Eight deliberate bugs were injected one at a time (wrong routing, no breaker skip, no budget filter,
official source ignored, AI counted as evidence, link-local allowed, quota not detected, unconfigured provider not skipped). Six were
caught immediately; the unconfigured-provider mutation exposed a missing assertion (added, now caught); the link-local one is an
equivalent mutant because Python already classes that range as private.

**Bugs the tests found in ORBIT's own code:** hex-encoded loopback bypassed the SSRF guard; a proximity bonus made "Sunrise Hotel" and
"Moonrise Hotel" look like duplicates; two migration checks passed vacuously until made non-vacuous. All fixed. Separately,
the missing rate-limit coverage for the new routes was found by reading `main.py`.

**Not tested (do not assume these work):** live Groq or Z.AI calls and the default model names; JSON-mode behaviour of either vendor;
the migration on a real Supabase; any discovery/research pipeline, persistence, or VOYAGE integration (none exists); performance and
load beyond the concurrency-bound unit test; real-world quality of verification, dedupe thresholds, ranking weights (all untuned).
