-- Undo 202612180001_orbit_foundation.sql. Drops ORBIT data only; VOYAGE tables are untouched.
-- Run manually (it is deliberately not in supabase/migrations/ so it never auto-applies).
drop table if exists public.orbit_research_jobs;
drop table if exists public.orbit_features;
drop table if exists public.orbit_entity_relationships;
drop table if exists public.orbit_evidence;
drop table if exists public.orbit_entities;
drop table if exists public.orbit_sources;
drop function if exists public.orbit_touch_updated_at();
