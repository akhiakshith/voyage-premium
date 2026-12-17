-- Read-only share links for trips.
--
-- A trip owner can create a random share token. Anyone holding the link can
-- read that one trip through get_shared_trip(); nobody can list shared trips,
-- and the trips table itself stays private (RLS unchanged).

alter table public.trips
  add column if not exists share_token text,
  add column if not exists shared_at timestamptz;

alter table public.trips drop constraint if exists trips_share_token_format;
alter table public.trips
  add constraint trips_share_token_format
  check (share_token is null or share_token ~ '^[A-Za-z0-9_-]{22,64}$');

create unique index if not exists trips_share_token_key
  on public.trips (share_token) where share_token is not null;

-- Only the owner may turn sharing on or off. Editors can update a trip, so this
-- has to be enforced at the row level, like ownership.
create or replace function public.prevent_trip_share_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.share_token is distinct from old.share_token
      or new.shared_at is distinct from old.shared_at)
     and (select auth.uid()) is distinct from old.user_id then
    raise exception 'Only the owner can share this trip.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_trip_share_change on public.trips;
create trigger prevent_trip_share_change
  before update of share_token, shared_at on public.trips
  for each row execute function public.prevent_trip_share_change();

-- Returns one shared trip for a valid token, or nothing.
create or replace function public.get_shared_trip(p_token text)
returns table (
  title text,
  destination text,
  duration text,
  travellers integer,
  budget text,
  currency text,
  start_date date,
  end_date date,
  itinerary jsonb,
  shared_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.title, t.destination, t.duration, t.travellers, t.budget, t.currency,
         t.start_date, t.end_date, t.itinerary, t.shared_at
  from public.trips as t
  where p_token ~ '^[A-Za-z0-9_-]{22,64}$'
    and t.share_token = p_token
  limit 1
$$;

revoke all on function public.get_shared_trip(text) from public;
grant execute on function public.get_shared_trip(text) to anon, authenticated;
