-- Persistent user-owned travel documents and notifications.
create table if not exists public.travel_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  object_path text not null unique,
  mime_type text,
  size_bytes bigint not null check (size_bytes between 0 and 15728640),
  created_at timestamptz not null default now()
);

create index if not exists travel_documents_user_created_idx
  on public.travel_documents (user_id, created_at desc);
alter table public.travel_documents enable row level security;
drop policy if exists "Users can view their own travel documents" on public.travel_documents;
create policy "Users can view their own travel documents" on public.travel_documents
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can add their own travel documents" on public.travel_documents;
create policy "Users can add their own travel documents" on public.travel_documents
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Users can delete their own travel documents" on public.travel_documents;
create policy "Users can delete their own travel documents" on public.travel_documents
  for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, delete on public.travel_documents to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('travel-documents', 'travel-documents', false, 15728640,
  array['application/pdf','image/jpeg','image/png','image/webp','text/plain'])
on conflict (id) do update set public = false, file_size_limit = 15728640,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Users can upload their own travel documents" on storage.objects;
create policy "Users can upload their own travel documents" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'travel-documents' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists "Users can read their own travel documents" on storage.objects;
create policy "Users can read their own travel documents" on storage.objects
  for select to authenticated using (
    bucket_id = 'travel-documents' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
drop policy if exists "Users can delete their own travel documents" on storage.objects;
create policy "Users can delete their own travel documents" on storage.objects
  for delete to authenticated using (
    bucket_id = 'travel-documents' and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('Trip','Planning','Product')),
  title text not null check (char_length(title) between 1 and 180),
  detail text not null check (char_length(detail) between 1 and 1000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists "Users can read their own notifications" on public.notifications;
create policy "Users can read their own notifications" on public.notifications
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Users can update their own notifications" on public.notifications;
create policy "Users can update their own notifications" on public.notifications
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
grant select on public.notifications to authenticated;
revoke update on public.notifications from authenticated;
grant update (read_at) on public.notifications to authenticated;

create or replace function public.notify_trip_created()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, category, title, detail)
  values (new.user_id, 'Trip', 'Your trip has been saved',
    '“' || new.title || '” is now available in your Trips collection.');
  return new;
end;
$$;
drop trigger if exists on_trip_created_notification on public.trips;
create trigger on_trip_created_notification after insert on public.trips
  for each row execute function public.notify_trip_created();
