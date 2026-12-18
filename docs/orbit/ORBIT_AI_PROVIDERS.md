# ORBIT AI providers

**Routing** (`router.py`, `geo.py`): destination in India → Groq first, Z.AI as fallback; anywhere else → Z.AI first, Groq as fallback.
An explicit `country` always beats guessing from the destination text. `geo.py` is a deterministic gazetteer of Indian states,
union territories (42 names) and 102 well-known Indian destinations; an Indian place it does not know routes to the rest-of-world
order unless the caller passes `country`. Research requests should therefore always carry the country when known.

**Both vendors, one adapter.** Both expose an OpenAI-compatible `POST {base}/chat/completions` (Groq: `https://api.groq.com/openai/v1`,
Z.AI: `https://api.z.ai/api/paas/v4`, per their public docs). Configuration, not code, differs:

| Variable | Default | Note |
|---|---|---|
| `GROQ_API_KEY`, `ZAI_API_KEY` | unset | A provider without a key is skipped without any request. |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | **Default not verified live.** Free-tier model lineups and limits change; check with `/api/orbit/status?deep=true`. |
| `ZAI_MODEL` | `glm-4.7-flash` | Listed in Z.AI's docs as a free model; **not verified live.** |
| `GROQ_BASE_URL`, `ZAI_BASE_URL` | as above | Overridable. |
| `ORBIT_LLM_TIMEOUT_S` | 45 | Per attempt. |

**Behaviour** (all covered by tests with a mock HTTP transport):
- Errors are normalised to: `not_configured, auth, rate_limit, quota, timeout, unavailable, bad_request, invalid_json`.
- Retries: `rate_limit`, `timeout`, `unavailable`, `invalid_json` (default 2 attempts, exponential backoff, `Retry-After` honoured but capped at 8 s). `quota` and `auth` are not retried.
- Fallback is sequential, one call per provider per request. Success on the primary never touches the second provider.
- Circuit breaker per provider: opens after 3 consecutive failures of kinds that indicate provider trouble (not `bad_request` or `invalid_json`), skips the provider for 60 s, then allows one trial call.
- If every provider fails, `AllProvidersFailed` is raised with each error. ORBIT never fabricates an answer; callers fall back to cached or deterministic data.
- Results are cached (6 h TTL, 500 entries, in memory) keyed by prompt and region, so repeated research does not re-spend quota.
- `complete_many` runs independent tasks concurrently with a bound (default 3); one failure does not cancel the others.
- Usage per provider per UTC day is tracked in memory. It resets on restart; durable usage history is on the roadmap.
- Error messages never contain the API key (tested).

**Unknowns, stated plainly.** JSON mode (`response_format: json_object`) is sent to both providers; whether each model honours it was
not verified live, so invalid JSON is handled as a retryable error. Z.AI GLM models may "think" before answering; a
`thinking` option is not sent because it was not verified. The `ProviderConfig.extra_payload` hook exists for it once confirmed.
Free-tier request limits are not hard-coded anywhere.
