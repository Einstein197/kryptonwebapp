-- The @adsgramsupport reviewer account was already created before the
-- demo-seed logic shipped, so the "seed on first-ever farm creation"
-- hook in findOrCreateFarmState() never got a chance to run for it. This
-- flag lets the app re-check (and seed if still applicable) on that
-- account's *next* login instead, then never check again for anyone -
-- the username lookup it gates is otherwise a needless extra query on
-- every single farm-state fetch, for every player, forever.
alter table public.farm_states add column adsgram_demo_checked boolean not null default false;
