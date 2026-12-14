-- Store support requests in the signed-in user's account.
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null check (char_length(email) between 3 and 254),
  message text not null check (char_length(message) between 10 and 5000),
  status text not null default 'open' check (status in ('open','in_progress','resolved','closed')),
  created_at timestamptz not null default now()
);
create index if not exists support_requests_user_created_idx
  on public.support_requests (user_id, created_at desc);
alter table public.support_requests enable row level security;
drop policy if exists "Users can create their own support requests" on public.support_requests;
create policy "Users can create their own support requests" on public.support_requests
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can view their own support requests" on public.support_requests;
create policy "Users can view their own support requests" on public.support_requests
  for select to authenticated using ((select auth.uid()) = user_id);
grant select, insert on public.support_requests to authenticated;
