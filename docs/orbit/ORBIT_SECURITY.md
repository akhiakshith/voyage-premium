# ORBIT security

Findings from inspecting the existing backend, and what ORBIT does about each. "Tested" means an automated test exists and was run.

| Concern | State |
|---|---|
| **Rate limiting.** The existing limiter only covered `/api/v1/*`; new `/api/orbit/*` routes would have had none. | Found during this work and fixed: the limiter now covers `/api/orbit/`. Tested. |
| **Authentication.** `/status` can trigger outbound provider calls (`deep=true`). | Requires a valid Supabase user token; `401` otherwise. Tested. `/health` is public but makes no outbound calls and exposes no keys or usage. Tested. |
| **Secrets.** | Provider keys are read from server environment only. They are not in `NEXT_PUBLIC_*`, not logged, and not in error messages (tested). The service-role key is never sent to the browser. |
| **RLS.** | Anonymous and signed-in users can only read published ORBIT rows; no one but the service role can write; jobs table is unreadable. 27 PGlite checks pass, including attempted writes by users. **Not run on the real Supabase.** |
| **SSRF (validation half).** `validate_public_url` allows only http/https on ports 80/443, rejects credentials, `localhost`/`.local`/`.internal`, loopback/private/link-local/reserved/IPv4-mapped-IPv6 addresses, numeric host tricks (`2130706433`, `0x7f.0.0.1`, octal), and any host that resolves to *any* non-public address. Tested with 25 hostile URLs. A test run **caught a real hole** (hex-encoded loopback passed) and it is fixed. |
| **SSRF (connection half).** DNS rebinding and redirects are only defeated if the fetcher connects to the validated address or re-validates every redirect hop. | **Requirement for the future fetcher, not shipped code.** |
| **Prompt injection.** Scraped text is wrapped in `<untrusted_source>` tags with control characters stripped, length-capped, and any attempt to close or forge the tag neutralised (tested). The system preamble declares such text to be data; the model has no tools; output is parsed as a JSON object only. `scan_for_injection` flags suspicious phrases for logging. | Containment is tested at the string level. **Whether a given model obeys the preamble has not been tested**, so a clean scan or a wrapped document is never treated as proof of safety. Extracted values must still be schema-validated and evidence-checked before storage. |
| **Provider failure isolation.** | Timeouts, bounded retries with backoff, circuit breakers, bounded concurrency. Tested. |
| **Dependencies.** | No new Python dependencies were added (httpx and FastAPI were already present). |
| **Logging.** | Provider failures are logged with provider name, error kind and HTTP status only. |

**Known gaps.** No authentication or quota on a future `POST /research` yet (it does not exist); usage counters reset on restart, so
quota awareness is per-instance; no robots.txt or terms-of-use checker exists (`orbit_sources.robots_ok` is the place to record it).
