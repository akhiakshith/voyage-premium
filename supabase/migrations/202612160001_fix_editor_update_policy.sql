-- Fix: trip editors could never update a shared trip.
--
-- In the original policy the sub-query compared `m.trip_id = id`. Inside that
-- sub-query the unqualified `id` resolves to trip_members.id (the nearest scope),
-- not trips.id, so the condition was always false and every editor UPDATE
-- silently matched zero rows. Use the security-definer helper with an explicit
-- table-qualified reference instead.
--
-- Forward-only: do not edit 202612140003 on databases where it was applied.

create or replace function public.is_trip_editor(p_trip_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members as m
    where m.trip_id = p_trip_id
      and m.user_id = (select auth.uid())
      and m.role = 'editor'
  )
$$;

revoke all on function public.is_trip_editor(uuid) from public;
grant execute on function public.is_trip_editor(uuid) to authenticated;

drop policy if exists "Editors can update shared trips" on public.trips;
create policy "Editors can update shared trips" on public.trips
  for update to authenticated
  using (public.is_trip_editor(trips.id))
  with check (public.is_trip_editor(trips.id) and trips.user_id = public.trip_owner_id(trips.id));

-- Ownership is immutable. Permissive UPDATE policies are OR-ed, so an editor's
-- new row could satisfy the *owner* policy's WITH CHECK (auth.uid() = user_id)
-- by setting user_id to themselves. Block any change of owner at the row level.
create or replace function public.prevent_trip_owner_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is distinct from old.user_id then
    raise exception 'The owner of a trip cannot be changed.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_trip_owner_change on public.trips;
create trigger prevent_trip_owner_change
  before update of user_id on public.trips
  for each row execute function public.prevent_trip_owner_change();
