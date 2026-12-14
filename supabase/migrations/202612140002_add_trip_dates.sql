-- Dates are stored as ISO dates so the Trips screen can display and sort real travel dates.
alter table public.trips
  add column if not exists start_date date,
  add column if not exists end_date date;

alter table public.trips
  drop constraint if exists trips_date_range_check;
alter table public.trips
  add constraint trips_date_range_check
  check (start_date is null or end_date is null or end_date >= start_date);
