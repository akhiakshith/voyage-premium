-- Secure, email-bound trip collaboration with copyable invitation links.
-- Supabase installs pgcrypto in the extensions schema by default.
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  role text not null check (role in ('editor','viewer')),
  added_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (trip_id, user_id)
);

create table if not exists public.trip_invitations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips(id) on delete cascade,
  invited_email text not null,
  role text not null check (role in ('editor','viewer')),
  token_hash text not null unique,
  invited_by uuid not null references auth.users(id),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check (char_length(invited_email) between 3 and 254)
);

create index if not exists trip_members_user_idx on public.trip_members (user_id, trip_id);
create index if not exists trip_invitations_trip_idx on public.trip_invitations (trip_id, created_at desc);

alter table public.trip_members enable row level security;
alter table public.trip_invitations enable row level security;

create or replace function public.trip_owner_id(p_trip_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select t.user_id from public.trips as t where t.id = p_trip_id
$$;

create or replace function public.is_trip_owner(p_trip_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.trip_owner_id(p_trip_id) = (select auth.uid())
$$;

create or replace function public.is_trip_member(p_trip_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members as m
    where m.trip_id = p_trip_id and m.user_id = (select auth.uid())
  )
$$;

revoke all on function public.trip_owner_id(uuid) from public;
revoke all on function public.is_trip_owner(uuid) from public;
revoke all on function public.is_trip_member(uuid) from public;
grant execute on function public.trip_owner_id(uuid) to authenticated;
grant execute on function public.is_trip_owner(uuid) to authenticated;
grant execute on function public.is_trip_member(uuid) to authenticated;

drop policy if exists "Trip owners and members can view shared trips" on public.trips;
create policy "Trip owners and members can view shared trips" on public.trips
  for select to authenticated using (
    user_id = (select auth.uid()) or public.is_trip_member(id)
  );

drop policy if exists "Editors can update shared trips" on public.trips;
create policy "Editors can update shared trips" on public.trips
  for update to authenticated
  using (
    exists (select 1 from public.trip_members m
      where m.trip_id = id and m.user_id = (select auth.uid()) and m.role = 'editor')
  )
  with check (user_id = public.trip_owner_id(id));

drop policy if exists "Users can view their own memberships" on public.trip_members;
create policy "Users can view their own memberships" on public.trip_members
  for select to authenticated using (
    user_id = (select auth.uid()) or public.is_trip_owner(trip_id)
  );

drop policy if exists "Trip owners can view invitations" on public.trip_invitations;
create policy "Trip owners can view invitations" on public.trip_invitations
  for select to authenticated using (public.is_trip_owner(trip_id));
drop policy if exists "Trip owners can create invitations" on public.trip_invitations;
create policy "Trip owners can create invitations" on public.trip_invitations
  for insert to authenticated with check (
    public.is_trip_owner(trip_id) and invited_by = (select auth.uid())
  );
drop policy if exists "Trip owners can revoke invitations" on public.trip_invitations;
create policy "Trip owners can revoke invitations" on public.trip_invitations
  for delete to authenticated using (public.is_trip_owner(trip_id));

grant select on public.trip_members to authenticated;
grant select, insert, delete on public.trip_invitations to authenticated;

create or replace function public.accept_trip_invitation(p_token text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invitation public.trip_invitations%rowtype;
begin
  if v_user_id is null or v_email = '' or p_token is null or char_length(p_token) < 20 then
    raise exception 'Sign in with the invited email address to accept this invitation.';
  end if;

  select * into v_invitation
  from public.trip_invitations
  where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and lower(invited_email) = v_email
    and accepted_at is null
    and expires_at > now()
  limit 1;

  if not found then
    raise exception 'This invitation is invalid, expired, already used, or belongs to another email address.';
  end if;

  insert into public.trip_members (trip_id, user_id, email, role, added_by)
  values (v_invitation.trip_id, v_user_id, v_email, v_invitation.role, v_invitation.invited_by)
  on conflict (trip_id, user_id) do nothing;

  update public.trip_invitations set accepted_at = now()
  where id = v_invitation.id;

  return v_invitation.trip_id;
end;
$$;

revoke all on function public.accept_trip_invitation(text) from public;
grant execute on function public.accept_trip_invitation(text) to authenticated;
