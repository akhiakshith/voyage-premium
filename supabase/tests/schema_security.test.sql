begin;
select plan(12);

select has_table('public', 'trips', 'trips table exists');
select has_table('public', 'profiles', 'profiles table exists');
select has_table('public', 'saved_items', 'saved items table exists');
select has_table('public', 'travel_documents', 'travel documents table exists');
select has_table('public', 'notifications', 'notifications table exists');
select has_table('public', 'trip_members', 'trip members table exists');
select has_table('public', 'trip_invitations', 'trip invitations table exists');
select has_table('public', 'support_requests', 'support requests table exists');

select ok((select relrowsecurity from pg_class where oid = 'public.trips'::regclass), 'RLS enabled on trips');
select ok((select relrowsecurity from pg_class where oid = 'public.saved_items'::regclass), 'RLS enabled on saved items');
select ok((select relrowsecurity from pg_class where oid = 'public.trip_members'::regclass), 'RLS enabled on trip members');
select has_function('public', 'accept_trip_invitation', array['text'], 'invitation acceptance RPC exists');

select * from finish();
rollback;
