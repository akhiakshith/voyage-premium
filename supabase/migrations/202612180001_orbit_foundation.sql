-- ORBIT foundation: public travel intelligence, kept apart from user-private trip data.
-- No foreign keys point at public.trips / profiles / saved_items, and nothing here reads them.
-- Reads: published rows are public (anon + authenticated). Writes: service role only
-- (the service role bypasses RLS; no insert/update/delete policy exists for anyone else).
-- Rollback: supabase/rollbacks/202612180001_orbit_foundation.down.sql

create table public.orbit_sources (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique check (domain = lower(domain) and domain !~ '[/\s]'),
  name text not null,
  -- Authority is assigned by a person when registering a source; a model never sets it.
  authority text not null default 'unknown'
    check (authority in ('official','reference','commercial','community','unknown')),
  robots_ok boolean,            -- null = not checked yet
  terms_note text,
  created_at timestamptz not null default now()
);

create table public.orbit_entities (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in
    ('destination','place','accommodation','activity','restaurant','experience','event','route')),
  name text not null check (length(btrim(name)) > 0),
  normalized_name text not null,
  country text,
  region text,
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  check ((lat is null) = (lon is null)),
  parent_id uuid references public.orbit_entities(id) on delete set null,
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  status text not null default 'draft' check (status in ('draft','published','retired')),
  -- Application-computed from type|normalized_name|country|coarse geo cell. Same name 10+ km apart is a different place.
  dedupe_key text not null unique,
  -- Quality indicators derived from evidence (see ORBIT_FEATURE_ENGINEERING.md); never a model's confidence.
  completeness numeric(5,4) check (completeness between 0 and 1),
  freshness numeric(5,4) check (freshness between 0 and 1),
  source_credibility numeric(5,4) check (source_credibility between 0 and 1),
  quality numeric(5,4) check (quality between 0 and 1),
  missing_count int check (missing_count >= 0),
  has_conflict boolean not null default false,
  evidence_count int not null default 0 check (evidence_count >= 0),
  last_verified_at timestamptz,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orbit_entities_type_status_idx on public.orbit_entities (type, status);
create index orbit_entities_country_idx on public.orbit_entities (country) where status = 'published';
create index orbit_entities_geo_idx on public.orbit_entities (lat, lon) where lat is not null;
create index orbit_entities_name_idx on public.orbit_entities (normalized_name);
create index orbit_entities_parent_idx on public.orbit_entities (parent_id) where parent_id is not null;

create table public.orbit_evidence (
  id uuid primary key default gen_random_uuid(),
  entity_id uuid not null references public.orbit_entities(id) on delete cascade,
  field text not null,
  value jsonb,
  source_id uuid references public.orbit_sources(id) on delete set null,
  source_url text,
  authority text not null check (authority in ('official','reference','commercial','community','unknown','ai')),
  retrieved_at timestamptz,
  snippet text check (snippet is null or length(snippet) <= 500),
  created_at timestamptz not null default now(),
  -- Anything that is not AI-generated must say where it came from.
  check (authority = 'ai' or source_url is not null)
);
create index orbit_evidence_entity_field_idx on public.orbit_evidence (entity_id, field);

create table public.orbit_entity_relationships (
  from_id uuid not null references public.orbit_entities(id) on delete cascade,
  to_id uuid not null references public.orbit_entities(id) on delete cascade,
  relation text not null check (relation in ('near','part_of','connects_to','similar_to')),
  distance_km numeric(8,2) check (distance_km >= 0),
  attributes jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (from_id, to_id, relation),
  check (from_id <> to_id)
);
create index orbit_relationships_to_idx on public.orbit_entity_relationships (to_id);

create table public.orbit_features (
  entity_id uuid not null references public.orbit_entities(id) on delete cascade,
  name text not null,
  value jsonb,
  origin text not null check (origin in ('sourced','computed','inferred')),
  inputs text[] not null default '{}',
  note text,
  computed_at timestamptz not null default now(),
  primary key (entity_id, name)
);

create table public.orbit_research_jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('discover','research','refresh')),
  destination text not null check (length(btrim(destination)) > 0),
  country text,
  status text not null default 'queued' check (status in ('queued','running','succeeded','failed','cancelled')),
  -- The same request made twice maps to one job, so retries and double-clicks cannot double-spend quota.
  idempotency_key text not null unique,
  attempts int not null default 0 check (attempts >= 0),
  max_attempts int not null default 3 check (max_attempts between 1 and 10),
  provider text,
  error text,
  requested_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz
);
create index orbit_research_jobs_status_idx on public.orbit_research_jobs (status, created_at);

create or replace function public.orbit_touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  new.version = old.version + 1;
  return new;
end $$;
create trigger orbit_entities_touch before update on public.orbit_entities
  for each row execute function public.orbit_touch_updated_at();

-- Row Level Security -----------------------------------------------------------
alter table public.orbit_sources enable row level security;
alter table public.orbit_entities enable row level security;
alter table public.orbit_evidence enable row level security;
alter table public.orbit_entity_relationships enable row level security;
alter table public.orbit_features enable row level security;
alter table public.orbit_research_jobs enable row level security;

revoke all on public.orbit_sources, public.orbit_entities, public.orbit_evidence,
  public.orbit_entity_relationships, public.orbit_features, public.orbit_research_jobs
  from anon, authenticated;
grant select on public.orbit_sources, public.orbit_entities, public.orbit_evidence,
  public.orbit_entity_relationships, public.orbit_features to anon, authenticated;
-- orbit_research_jobs: no grant and no policy. Only the service role (backend) touches it.

create policy orbit_sources_read on public.orbit_sources for select to anon, authenticated using (true);
create policy orbit_entities_read on public.orbit_entities for select to anon, authenticated
  using (status = 'published');
create policy orbit_evidence_read on public.orbit_evidence for select to anon, authenticated
  using (exists (select 1 from public.orbit_entities e where e.id = entity_id and e.status = 'published'));
create policy orbit_features_read on public.orbit_features for select to anon, authenticated
  using (exists (select 1 from public.orbit_entities e where e.id = entity_id and e.status = 'published'));
create policy orbit_relationships_read on public.orbit_entity_relationships for select to anon, authenticated
  using (exists (select 1 from public.orbit_entities e where e.id = from_id and e.status = 'published')
     and exists (select 1 from public.orbit_entities e where e.id = to_id and e.status = 'published'));
