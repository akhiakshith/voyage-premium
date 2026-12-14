-- Correct the invitation token hash lookup for Supabase's standard pgcrypto schema.
-- This is a forward-only migration: do not edit an already-applied migration to repair a live database.
create extension if not exists pgcrypto with schema extensions;

create or replace function public.accept_trip_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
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
  limit 1
  for update;

  if not found then
    raise exception 'This invitation is invalid, expired, already used, or belongs to another email address.';
  end if;

  insert into public.trip_members (trip_id, user_id, email, role, added_by)
  values (v_invitation.trip_id, v_user_id, v_email, v_invitation.role, v_invitation.invited_by)
  on conflict (trip_id, user_id) do nothing;

  update public.trip_invitations
  set accepted_at = now()
  where id = v_invitation.id;

  return v_invitation.trip_id;
end;
$$;

revoke all on function public.accept_trip_invitation(text) from public;
grant execute on function public.accept_trip_invitation(text) to authenticated;
