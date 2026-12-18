# ORBIT data model

Migration: `supabase/migrations/202612180001_orbit_foundation.sql` · Rollback: `supabase/rollbacks/202612180001_orbit_foundation.down.sql`
Status: written and tested on PGlite (27 checks, `supabase/tests/orbit_rls.check.mjs`). **Not applied to a real Supabase project.**

| Table | Purpose |
|---|---|
| `orbit_sources` | Registry of source domains. `authority` (official / reference / commercial / community / unknown) is set by a person. |
| `orbit_entities` | One table for destinations, places, accommodation, activities, restaurants, experiences, events, routes (`type`). Coordinates, quality columns, `status` (draft / published / retired), `version`, `dedupe_key`, free-form `attributes` (jsonb, object only). |
| `orbit_evidence` | Per-field claims: `field`, `value`, `source_url`, `authority` (adds `ai`), `retrieved_at`, short `snippet`. Non-AI evidence must have a URL. |
| `orbit_entity_relationships` | near / part_of / connects_to / similar_to, with optional distance. |
| `orbit_features` | Engineered features with `origin` ∈ sourced / computed / inferred and the inputs used. |
| `orbit_research_jobs` | Job tracking with a unique `idempotency_key`, attempts, status. Service role only. |

**Proposed in the brief but deliberately omitted:** separate `orbit_destinations/places/accommodations/activities/experiences/routes`
tables (one typed table avoids duplicated columns and joins until a type needs its own shape); `orbit_recommendations`
(computed on request, not stored); `orbit_provider_health` (in-memory counters for now, see AI providers).

**Access.** RLS on every table. Anonymous and signed-in users can `select` *published* entities and the evidence/features/
relationships of published entities. Nobody but the service role can insert, update or delete (no such policy exists).
`orbit_research_jobs` has no grant and no policy. The service-role key stays on the backend; it is never sent to the browser.

**Integrity.** Coordinates come as a pair and are range-checked; type/status/origin/authority are constrained; relationships
cannot be self-references; `dedupe_key` is unique; updates bump `version` and `updated_at`; deleting an entity cascades to its
evidence and features. **Geographic queries** use a (lat, lon) index and bounding boxes; PostGIS can be added later without
changing these columns. **Isolation:** a test asserts no foreign key points at `trips`, `profiles` or `saved_items`.
