-- Krypton Mini App: pivot from ad-faucet to farming game.
--
-- Why: AdsGram declined the previous "watch ad, get 1 sat" app under
-- moderation clause 11 ("no functionality beyond displaying ads"). This
-- migration adds a server-authoritative farming game (grid planting,
-- a well, a barn, a feed mill) that the app's existing AdsGram
-- integration now hooks into at specific in-game moments instead of
-- being the entire app. See the "Krypton: pivot from ad-faucet to
-- farming game" plan for the full design.
--
-- Everything from the previous migration (users, ad_views,
-- grant_ad_reward) is left untouched: ad_views/grant_ad_reward keep the
-- real history of the 166 migrated users, and users.balance_sats keeps
-- displaying as a frozen legacy balance - nothing here writes to it.
-- Access model is unchanged too: RLS enabled, no anon/authenticated
-- policies, service_role only via the Next.js server.

-- ============================================================
-- Catalogs (seed data, first-draft balance - tunable, not final)
-- ============================================================

create table public.feed_types (
  id            text primary key,
  name          text not null,
  craft_cost_coins bigint not null,
  craft_seconds smallint not null,
  output_amount smallint not null
);
alter table public.feed_types enable row level security;

insert into public.feed_types (id, name, craft_cost_coins, craft_seconds, output_amount) values
  ('grain',   'Grain',   10, 60,  5),
  ('hay',     'Hay',     15, 90,  5),
  ('mixed',   'Mixed Feed', 25, 150, 5),
  ('pellets', 'Pellets', 40, 240, 5);

create table public.crop_types (
  id               text primary key,
  name             text not null,
  emoji            text not null,
  base_cost_coins  bigint not null,
  base_sell_coins  bigint not null,
  grow_seconds     integer not null,
  xp_reward        integer not null,
  level_required   smallint not null
);
alter table public.crop_types enable row level security;

insert into public.crop_types (id, name, emoji, base_cost_coins, base_sell_coins, grow_seconds, xp_reward, level_required) values
  ('wheat',      'Wheat',      '🌾', 5,   8,   30,   5,   1),
  ('carrot',     'Carrot',     '🥕', 8,   13,  60,   8,   1),
  ('potato',     'Potato',     '🥔', 12,  20,  90,   12,  2),
  ('corn',       'Corn',       '🌽', 18,  30,  120,  16,  3),
  ('tomato',     'Tomato',     '🍅', 25,  42,  180,  22,  4),
  ('onion',      'Onion',      '🧅', 35,  58,  240,  28,  5),
  ('lettuce',    'Lettuce',    '🥬', 45,  75,  300,  35,  6),
  ('cabbage',    'Cabbage',    '🥦', 60,  100, 360,  42,  8),
  ('pumpkin',    'Pumpkin',    '🎃', 80,  135, 420,  50,  10),
  ('strawberry', 'Strawberry', '🍓', 100, 170, 480,  58,  12),
  ('watermelon', 'Watermelon', '🍉', 130, 220, 540,  68,  14),
  ('grape',      'Grape',      '🍇', 165, 280, 600,  78,  17),
  ('sunflower',  'Sunflower',  '🌻', 200, 340, 720,  90,  20),
  ('blueberry',  'Blueberry',  '🫐', 250, 425, 840,  105, 23),
  ('coffee',     'Coffee',     '☕', 310, 530, 960,  120, 27),
  ('pepper',     'Pepper',     '🌶️', 380, 650, 1050, 140, 31);

create table public.animal_types (
  id                   text primary key,
  name                 text not null,
  emoji                text not null,
  base_cost_coins      bigint not null,
  feed_type_id         text not null references public.feed_types (id),
  feed_amount_per_cycle smallint not null,
  cooldown_seconds     integer not null,
  product_name         text not null,
  product_sell_coins   bigint not null,
  level_required       smallint not null
);
alter table public.animal_types enable row level security;

insert into public.animal_types (id, name, emoji, base_cost_coins, feed_type_id, feed_amount_per_cycle, cooldown_seconds, product_name, product_sell_coins, level_required) values
  ('chicken', 'Chicken', '🐔', 50,  'grain',   2, 300,  'Egg',      5,   1),
  ('sheep',   'Sheep',   '🐑', 120, 'hay',     3, 900,  'Wool',     18,  3),
  ('pig',     'Pig',     '🐖', 200, 'mixed',   4, 1800, 'Truffle',  40,  6),
  ('cow',     'Cow',     '🐄', 350, 'hay',     5, 3600, 'Milk',     75,  10),
  ('horse',   'Horse',   '🐴', 600, 'pellets', 6, 7200, 'Horseshoe', 150, 15);

-- ============================================================
-- Per-user farm state
-- ============================================================

create table public.farm_states (
  user_id               uuid primary key references public.users (id) on delete cascade,
  coins                 bigint not null default 150,
  xp                    bigint not null default 0,
  level                 smallint not null default 1,
  grid_size             smallint not null default 3,
  water_amount          integer not null default 20,
  water_capacity        integer not null default 20,
  well_level            smallint not null default 1,
  well_last_collected_at timestamptz not null default now(),
  silo_capacity         integer not null default 100,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.farm_states is 'One row per player. coins is the active currency; users.balance_sats is a separate, frozen legacy balance from the old ad-faucet.';
alter table public.farm_states enable row level security;

create table public.farm_tiles (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.users (id) on delete cascade,
  tile_index  smallint not null,
  crop_id     text references public.crop_types (id),
  planted_at  timestamptz,
  watered_at  timestamptz,
  unique (user_id, tile_index)
);
comment on table public.farm_tiles is 'No stored status column on purpose: empty/growing/ready/dead is always derived from crop_id/planted_at/watered_at (see lib/farm/tile-status.ts), so stored state can never drift from the truth.';
alter table public.farm_tiles enable row level security;
create index farm_tiles_user_id_idx on public.farm_tiles (user_id);

create table public.farm_silo (
  user_id   uuid not null references public.users (id) on delete cascade,
  crop_id   text not null references public.crop_types (id),
  quality   text not null check (quality in ('normal', 'good', 'excellent', 'golden')),
  quantity  integer not null default 0,
  primary key (user_id, crop_id, quality)
);
alter table public.farm_silo enable row level security;

create table public.farm_animals (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.users (id) on delete cascade,
  slot_index     smallint not null,
  animal_type_id text not null references public.animal_types (id),
  fed_at         timestamptz,
  ready_at       timestamptz,
  acquired_at    timestamptz not null default now(),
  unique (user_id, slot_index)
);
alter table public.farm_animals enable row level security;
create index farm_animals_user_id_idx on public.farm_animals (user_id);

create table public.farm_feed_stock (
  user_id      uuid not null references public.users (id) on delete cascade,
  feed_type_id text not null references public.feed_types (id),
  quantity     integer not null default 0,
  primary key (user_id, feed_type_id)
);
alter table public.farm_feed_stock enable row level security;

-- ============================================================
-- Ad-reward correlation
--
-- AdsGram's reward callback (app/api/adsgram/reward/route.ts) only ever
-- carries the Telegram id + a fixed `type` string chosen per dashboard
-- block - never a dynamic payload like "which tile". The client creates
-- a short-lived pending row right before triggering the ad; the callback
-- resolves and consumes it.
-- ============================================================

create table public.pending_ad_rewards (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.users (id) on delete cascade,
  telegram_id bigint not null,
  reward_type text not null check (reward_type in ('revive_tile', 'refill_water', 'instant_finish', 'earn_coins')),
  payload     jsonb not null default '{}'::jsonb,
  status      text not null default 'pending' check (status in ('pending', 'consumed')),
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '10 minutes',
  consumed_at timestamptz
);
alter table public.pending_ad_rewards enable row level security;

-- At most one *pending* request per (user, type) - makes the callback's
-- lookup unambiguous without a correlation id AdsGram can't carry. A
-- second request of the same type before the first is consumed simply
-- replaces it (the stale one quietly loses its slot).
create unique index pending_ad_rewards_one_pending_per_type
  on public.pending_ad_rewards (user_id, reward_type)
  where status = 'pending';

create index pending_ad_rewards_telegram_lookup_idx
  on public.pending_ad_rewards (telegram_id, reward_type, status);

-- ============================================================
-- Game-action functions
--
-- Same convention as grant_ad_reward() in the previous migration: each
-- coin/resource-moving action is a single row-locked (FOR UPDATE)
-- function, security invoker, empty search_path, revoked from
-- public/anon/authenticated so only the service_role (the Next.js
-- server) can call it.
-- ============================================================

create or replace function public.plant_tile(p_user_id uuid, p_tile_index smallint, p_crop_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_crop public.crop_types;
  v_existing public.farm_tiles;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  if p_tile_index < 0 or p_tile_index >= (v_farm.grid_size * v_farm.grid_size) then
    return query select false, 'tile_out_of_bounds'; return;
  end if;

  select * into v_crop from public.crop_types where id = p_crop_id;
  if v_crop.id is null then
    return query select false, 'unknown_crop'; return;
  end if;
  if v_farm.level < v_crop.level_required then
    return query select false, 'level_too_low'; return;
  end if;
  if v_farm.coins < v_crop.base_cost_coins then
    return query select false, 'insufficient_coins'; return;
  end if;

  select * into v_existing from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_existing.id is not null and v_existing.crop_id is not null then
    return query select false, 'tile_not_empty'; return;
  end if;

  update public.farm_states set coins = coins - v_crop.base_cost_coins, updated_at = now() where user_id = p_user_id;

  insert into public.farm_tiles (user_id, tile_index, crop_id, planted_at, watered_at)
  values (p_user_id, p_tile_index, p_crop_id, now(), null)
  on conflict (user_id, tile_index)
  do update set crop_id = excluded.crop_id, planted_at = excluded.planted_at, watered_at = excluded.watered_at;

  return query select true, 'ok';
end;
$$;
revoke all on function public.plant_tile(uuid, smallint, text) from public, anon, authenticated;

-- Free, instant, no ad required: lets a player abandon a dead tile and
-- replant it without ever watching an ad - required for "core
-- functionality works without ads" (AdsGram moderation). The crop itself
-- is lost (no coin refund); watching a revive_tile ad is the alternative
-- that avoids losing it.
create or replace function public.clear_tile(p_user_id uuid, p_tile_index smallint)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
begin
  select * into v_tile from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_tile.id is null or v_tile.crop_id is null then
    return query select false, 'tile_empty'; return;
  end if;

  select * into v_crop from public.crop_types where id = v_tile.crop_id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

  -- Only a genuinely dead tile (grow time elapsed, never watered) can be
  -- cleared this way - guards against a buggy client accidentally
  -- discarding a still-growing or ready-to-harvest crop.
  if v_elapsed < v_crop.grow_seconds or v_tile.watered_at is not null then
    return query select false, 'tile_not_dead'; return;
  end if;

  delete from public.farm_tiles where id = v_tile.id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.clear_tile(uuid, smallint) from public, anon, authenticated;

create or replace function public.water_tile(p_user_id uuid, p_tile_index smallint)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tile public.farm_tiles;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_tile from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_tile.id is null or v_tile.crop_id is null then
    return query select false, 'tile_empty'; return;
  end if;
  if v_tile.watered_at is not null then
    return query select false, 'already_watered'; return;
  end if;
  if v_farm.water_amount < 1 then
    return query select false, 'out_of_water'; return;
  end if;

  update public.farm_states set water_amount = water_amount - 1, updated_at = now() where user_id = p_user_id;
  update public.farm_tiles set watered_at = now() where id = v_tile.id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.water_tile(uuid, smallint) from public, anon, authenticated;

create or replace function public.harvest_tile(p_user_id uuid, p_tile_index smallint)
returns table (ok boolean, reason text, quality text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
  v_quality text;
  v_roll double precision;
  v_xp_gain bigint;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_tile from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_tile.id is null or v_tile.crop_id is null then
    return query select false, 'tile_empty', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_crop from public.crop_types where id = v_tile.crop_id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

  if v_elapsed < v_crop.grow_seconds then
    return query select false, 'not_ready', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_tile.watered_at is null then
    return query select false, 'tile_dead', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  -- Quality roll: normal 60% / good 25% / excellent 12% / golden 3%.
  -- Mirrors lib/farm/quality-roll.ts's weights (kept in sync manually -
  -- that module exists to unit-test the *shape* of this roll with an
  -- injectable RNG; this is the actual server-authoritative roll).
  v_roll := random();
  if v_roll < 0.60 then
    v_quality := 'normal'; v_xp_gain := v_crop.xp_reward;
  elsif v_roll < 0.85 then
    v_quality := 'good'; v_xp_gain := round(v_crop.xp_reward * 1.2);
  elsif v_roll < 0.97 then
    v_quality := 'excellent'; v_xp_gain := round(v_crop.xp_reward * 1.5);
  else
    v_quality := 'golden'; v_xp_gain := round(v_crop.xp_reward * 2.5);
  end if;

  delete from public.farm_tiles where id = v_tile.id;

  insert into public.farm_silo (user_id, crop_id, quality, quantity)
  values (p_user_id, v_crop.id, v_quality, 1)
  on conflict (user_id, crop_id, quality) do update set quantity = public.farm_silo.quantity + 1;

  v_new_xp := v_farm.xp + v_xp_gain;
  -- XP curve: level N needs level*10000 xp to reach N+1 (matches the
  -- prototype's balance reference).
  v_new_level := v_farm.level;
  while v_new_xp >= (v_new_level * 10000) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states set xp = v_new_xp, level = v_new_level, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_quality, v_farm.coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;

create or replace function public.sell_crops(p_user_id uuid, p_crop_id text, p_quality text, p_quantity integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_stock public.farm_silo;
  v_crop public.crop_types;
  v_multiplier numeric;
  v_total bigint;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity', null::bigint; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_stock from public.farm_silo where user_id = p_user_id and crop_id = p_crop_id and quality = p_quality for update;
  if v_stock.user_id is null or v_stock.quantity < p_quantity then
    return query select false, 'insufficient_stock', null::bigint; return;
  end if;

  select * into v_crop from public.crop_types where id = p_crop_id;

  v_multiplier := case p_quality
    when 'normal' then 1
    when 'good' then 1.1
    when 'excellent' then 1.25
    when 'golden' then 1.5
    else 1
  end;
  v_total := round(v_crop.base_sell_coins * v_multiplier * p_quantity);

  update public.farm_silo set quantity = quantity - p_quantity where user_id = p_user_id and crop_id = p_crop_id and quality = p_quality;
  update public.farm_states set coins = coins + v_total, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_total;
end;
$$;
revoke all on function public.sell_crops(uuid, text, text, integer) from public, anon, authenticated;

create or replace function public.expand_grid(p_user_id uuid)
returns table (ok boolean, reason text, grid_size smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::smallint; return;
  end if;
  if v_farm.grid_size >= 12 then
    return query select false, 'max_size_reached', v_farm.grid_size; return;
  end if;

  v_cost := v_farm.grid_size * 1000;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins', v_farm.grid_size; return;
  end if;

  update public.farm_states
  set coins = coins - v_cost, grid_size = grid_size + 1, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.grid_size + 1;
end;
$$;
revoke all on function public.expand_grid(uuid) from public, anon, authenticated;

create or replace function public.collect_well_water(p_user_id uuid)
returns table (ok boolean, reason text, water_amount integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_hours double precision;
  v_produced integer;
  v_new_amount integer;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::integer; return;
  end if;

  v_hours := greatest(0, extract(epoch from (now() - v_farm.well_last_collected_at)) / 3600.0);
  -- Mirrors lib/farm/well.ts's wellProductionPerHour(level) = round(3 * 1.6^(level-1)).
  v_produced := floor(v_hours * round(3 * power(1.6, v_farm.well_level - 1)));
  v_new_amount := least(v_farm.water_capacity, v_farm.water_amount + v_produced);

  update public.farm_states
  set water_amount = v_new_amount, well_last_collected_at = now(), updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_amount;
end;
$$;
revoke all on function public.collect_well_water(uuid) from public, anon, authenticated;

create or replace function public.buy_animal(p_user_id uuid, p_slot_index smallint, p_animal_type_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal_type public.animal_types;
  v_existing public.farm_animals;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;
  if v_animal_type.id is null then
    return query select false, 'unknown_animal'; return;
  end if;
  if v_farm.level < v_animal_type.level_required then
    return query select false, 'level_too_low'; return;
  end if;
  if v_farm.coins < v_animal_type.base_cost_coins then
    return query select false, 'insufficient_coins'; return;
  end if;

  select * into v_existing from public.farm_animals where user_id = p_user_id and slot_index = p_slot_index for update;
  if v_existing.id is not null then
    return query select false, 'slot_occupied'; return;
  end if;

  update public.farm_states set coins = coins - v_animal_type.base_cost_coins, updated_at = now() where user_id = p_user_id;

  insert into public.farm_animals (user_id, slot_index, animal_type_id, fed_at, ready_at)
  values (p_user_id, p_slot_index, p_animal_type_id, null, null);

  return query select true, 'ok';
end;
$$;
revoke all on function public.buy_animal(uuid, smallint, text) from public, anon, authenticated;

create or replace function public.feed_animal(p_user_id uuid, p_animal_id bigint)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
  v_stock public.farm_feed_stock;
begin
  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found'; return;
  end if;
  if v_animal.fed_at is not null then
    return query select false, 'already_fed'; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  select * into v_stock from public.farm_feed_stock where user_id = p_user_id and feed_type_id = v_animal_type.feed_type_id for update;
  if v_stock.user_id is null or v_stock.quantity < v_animal_type.feed_amount_per_cycle then
    return query select false, 'insufficient_feed'; return;
  end if;

  update public.farm_feed_stock
  set quantity = quantity - v_animal_type.feed_amount_per_cycle
  where user_id = p_user_id and feed_type_id = v_animal_type.feed_type_id;

  update public.farm_animals
  set fed_at = now(), ready_at = now() + (v_animal_type.cooldown_seconds * interval '1 second')
  where id = p_animal_id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.feed_animal(uuid, bigint) from public, anon, authenticated;

create or replace function public.collect_animal(p_user_id uuid, p_animal_id bigint)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found', null::bigint; return;
  end if;
  if v_animal.ready_at is null or v_animal.ready_at > now() then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  update public.farm_animals set fed_at = null, ready_at = null where id = p_animal_id;
  update public.farm_states set coins = coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint) from public, anon, authenticated;

create or replace function public.craft_feed(p_user_id uuid, p_feed_type_id text, p_quantity integer)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_feed_type public.feed_types;
  v_cost bigint;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity'; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_feed_type from public.feed_types where id = p_feed_type_id;
  if v_feed_type.id is null then
    return query select false, 'unknown_feed_type'; return;
  end if;

  v_cost := v_feed_type.craft_cost_coins * p_quantity;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins'; return;
  end if;

  update public.farm_states set coins = coins - v_cost, updated_at = now() where user_id = p_user_id;

  insert into public.farm_feed_stock (user_id, feed_type_id, quantity)
  values (p_user_id, p_feed_type_id, v_feed_type.output_amount * p_quantity)
  on conflict (user_id, feed_type_id) do update set quantity = public.farm_feed_stock.quantity + excluded.quantity;

  return query select true, 'ok';
end;
$$;
revoke all on function public.craft_feed(uuid, text, integer) from public, anon, authenticated;

-- ============================================================
-- Ad-reward grant (replaces the old faucet's grant_ad_reward for farm
-- placements - that function and users.balance_sats are left as-is for
-- the legacy/historical balance)
-- ============================================================

create or replace function public.grant_farm_ad_reward(p_telegram_id bigint, p_reward_type text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_pending public.pending_ad_rewards;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_today_count integer;
  v_earn_amount constant bigint := 20;
  v_earn_daily_limit constant integer := 10;
begin
  select * into v_pending
  from public.pending_ad_rewards
  where telegram_id = p_telegram_id
    and reward_type = p_reward_type
    and status = 'pending'
    and expires_at > now()
  order by created_at desc
  limit 1
  for update;

  if v_pending.id is null then
    return query select false, 'no_pending_reward'; return;
  end if;

  -- Flip to consumed BEFORE applying the effect: a duplicate/retried
  -- callback delivery for the same reward sees status <> 'pending' and
  -- no-ops above on its next lookup, mirroring grant_ad_reward()'s
  -- row-lock idempotency guard.
  update public.pending_ad_rewards set status = 'consumed', consumed_at = now() where id = v_pending.id;

  if p_reward_type = 'earn_coins' then
    select count(*) into v_today_count
    from public.pending_ad_rewards
    where telegram_id = p_telegram_id
      and reward_type = 'earn_coins'
      and status = 'consumed'
      and consumed_at >= date_trunc('day', now())
      and consumed_at < date_trunc('day', now()) + interval '1 day';

    if v_today_count > v_earn_daily_limit then
      return query select false, 'daily_limit_reached'; return;
    end if;

    update public.farm_states set coins = coins + v_earn_amount, updated_at = now() where user_id = v_pending.user_id;
    return query select true, 'ok'; return;
  end if;

  if p_reward_type = 'refill_water' then
    update public.farm_states set water_amount = water_capacity, updated_at = now() where user_id = v_pending.user_id;
    return query select true, 'ok'; return;
  end if;

  if p_reward_type = 'revive_tile' then
    select * into v_tile from public.farm_tiles
    where user_id = v_pending.user_id and tile_index = (v_pending.payload->>'tileIndex')::smallint
    for update;
    if v_tile.id is null or v_tile.crop_id is null then
      return query select false, 'tile_not_found'; return;
    end if;
    update public.farm_tiles set planted_at = now(), watered_at = now() where id = v_tile.id;
    return query select true, 'ok'; return;
  end if;

  if p_reward_type = 'instant_finish' then
    select * into v_tile from public.farm_tiles
    where user_id = v_pending.user_id and tile_index = (v_pending.payload->>'tileIndex')::smallint
    for update;
    if v_tile.id is null or v_tile.crop_id is null then
      return query select false, 'tile_not_found'; return;
    end if;
    select * into v_crop from public.crop_types where id = v_tile.crop_id;
    update public.farm_tiles
    set planted_at = now() - ((v_crop.grow_seconds + 1) * interval '1 second'),
        watered_at = coalesce(watered_at, now())
    where id = v_tile.id;
    return query select true, 'ok'; return;
  end if;

  return query select false, 'unknown_reward_type';
end;
$$;
revoke all on function public.grant_farm_ad_reward(bigint, text) from public, anon, authenticated;
