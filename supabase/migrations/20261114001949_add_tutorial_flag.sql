-- Tracks whether a player has dismissed the first-visit tutorial modal,
-- so it only ever shows automatically once. "View tutorial again" from
-- the Profile page re-opens the same modal client-side without touching
-- this flag.
alter table public.farm_states add column has_seen_tutorial boolean not null default false;
