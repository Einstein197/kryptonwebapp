-- Challenges: daily tasks (reset every UTC day) and permanent milestone
-- ladders (lifetime counters). Both reward coins/xp on manual claim -
-- same pattern as collecting a ready animal/crop: progress accrues
-- automatically, but the player always sees and acts on the reward
-- rather than having it silently granted.

alter table public.farm_states add column lifetime_harvests bigint not null default 0;
alter table public.farm_states add column lifetime_animal_collects bigint not null default 0;
alter table public.farm_states add column lifetime_crafts_collected bigint not null default 0;
alter table public.farm_states add column has_golden_harvest boolean not null default false;

create table public.daily_challenge_types (
  id text primary key,
  name text not null,
  emoji text not null,
  target_type text not null,
  target_value integer not null,
  reward_coins bigint not null,
  reward_xp bigint not null default 0,
  sort_order smallint not null
);
alter table public.daily_challenge_types enable row level security;

insert into public.daily_challenge_types (id, name, emoji, target_type, target_value, reward_coins, reward_xp, sort_order) values
  ('harvest_10', 'Harvest 10 crops', '🌾', 'harvest', 10, 40, 20, 1),
  ('collect_3_animals', 'Collect from 3 animals', '🐔', 'animal_collect', 3, 50, 25, 2),
  ('water_5', 'Water 5 tiles', '💧', 'water', 5, 20, 10, 3),
  ('craft_collect_1', 'Collect 1 crafted good', '🍳', 'craft_collect', 1, 60, 30, 4),
  ('watch_3_ads', 'Watch 3 Earn ads', '📺', 'earn_ad', 3, 30, 0, 5);

create table public.farm_daily_challenge_progress (
  user_id uuid not null references public.users (id) on delete cascade,
  challenge_id text not null references public.daily_challenge_types (id),
  challenge_day date not null,
  progress integer not null default 0,
  claimed boolean not null default false,
  primary key (user_id, challenge_id, challenge_day)
);
alter table public.farm_daily_challenge_progress enable row level security;

create table public.milestones (
  id text primary key,
  track text not null,
  tier smallint not null,
  name text not null,
  emoji text not null,
  target_type text not null,
  target_value integer not null,
  reward_coins bigint not null,
  unique (track, tier)
);
alter table public.milestones enable row level security;

insert into public.milestones (id, track, tier, name, emoji, target_type, target_value, reward_coins) values
  ('harvester_1', 'harvester', 1, 'Harvester I', '🌾', 'lifetime_harvests', 10, 50),
  ('harvester_2', 'harvester', 2, 'Harvester II', '🌾', 'lifetime_harvests', 50, 150),
  ('harvester_3', 'harvester', 3, 'Harvester III', '🌾', 'lifetime_harvests', 200, 500),
  ('harvester_4', 'harvester', 4, 'Harvester IV', '🌾', 'lifetime_harvests', 1000, 2000),

  ('rancher_1', 'rancher', 1, 'Rancher I', '🐄', 'lifetime_animal_collects', 10, 75),
  ('rancher_2', 'rancher', 2, 'Rancher II', '🐄', 'lifetime_animal_collects', 50, 250),
  ('rancher_3', 'rancher', 3, 'Rancher III', '🐄', 'lifetime_animal_collects', 200, 900),

  ('artisan_1', 'artisan', 1, 'Artisan I', '🍳', 'lifetime_crafts_collected', 5, 100),
  ('artisan_2', 'artisan', 2, 'Artisan II', '🍳', 'lifetime_crafts_collected', 25, 500),
  ('artisan_3', 'artisan', 3, 'Artisan III', '🍳', 'lifetime_crafts_collected', 100, 2000),

  ('rising_star_1', 'rising_star', 1, 'Rising Star I', '⭐', 'level', 5, 100),
  ('rising_star_2', 'rising_star', 2, 'Rising Star II', '⭐', 'level', 10, 400),
  ('rising_star_3', 'rising_star', 3, 'Rising Star III', '⭐', 'level', 20, 1500),
  ('rising_star_4', 'rising_star', 4, 'Rising Star IV', '⭐', 'level', 31, 6000),

  ('land_baron_1', 'land_baron', 1, 'Land Baron I', '🧑‍🌾', 'grid_size', 4, 100),
  ('land_baron_2', 'land_baron', 2, 'Land Baron II', '🧑‍🌾', 'grid_size', 8, 800),
  ('land_baron_3', 'land_baron', 3, 'Land Baron III', '🧑‍🌾', 'grid_size', 12, 3000),

  ('well_master_1', 'well_master', 1, 'Well Master I', '⛲', 'well_level', 3, 200),
  ('well_master_2', 'well_master', 2, 'Well Master II', '⛲', 'well_level', 5, 800),

  ('menagerie_1', 'menagerie', 1, 'Menagerie', '🐾', 'own_all_animals', 1, 300),

  ('lucky_golden_1', 'lucky_golden', 1, 'Lucky Golden', '✨', 'golden_harvest', 1, 150);

create table public.farm_milestones_claimed (
  user_id uuid not null references public.users (id) on delete cascade,
  milestone_id text not null references public.milestones (id),
  claimed_at timestamptz not null default now(),
  primary key (user_id, milestone_id)
);
alter table public.farm_milestones_claimed enable row level security;

-- Bumps today's progress for every daily challenge of a given target_type
-- (there's one of each today, but this scales to more without touching
-- the calling functions below).
create or replace function public.bump_daily_challenge_progress(p_user_id uuid, p_target_type text, p_amount integer default 1)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.farm_daily_challenge_progress (user_id, challenge_id, challenge_day, progress)
  select p_user_id, dct.id, current_date, p_amount
  from public.daily_challenge_types dct
  where dct.target_type = p_target_type
  on conflict (user_id, challenge_id, challenge_day)
  do update set progress = public.farm_daily_challenge_progress.progress + p_amount;
end;
$$;
revoke all on function public.bump_daily_challenge_progress(uuid, text, integer) from public, anon, authenticated;

create or replace function public.claim_daily_challenge(p_user_id uuid, p_challenge_id text)
returns table (ok boolean, reason text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_challenge public.daily_challenge_types;
  v_row public.farm_daily_challenge_progress;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_challenge from public.daily_challenge_types where id = p_challenge_id;
  if v_challenge.id is null then
    return query select false, 'unknown_challenge', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_row from public.farm_daily_challenge_progress
  where user_id = p_user_id and challenge_id = p_challenge_id and challenge_day = current_date
  for update;
  if v_row.user_id is null or v_row.progress < v_challenge.target_value then
    return query select false, 'not_ready', null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_row.claimed then
    return query select false, 'already_claimed', null::bigint, null::bigint, null::smallint; return;
  end if;

  update public.farm_daily_challenge_progress set claimed = true
  where user_id = p_user_id and challenge_id = p_challenge_id and challenge_day = current_date;

  v_new_xp := v_farm.xp + v_challenge.reward_xp;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set coins = public.farm_states.coins + v_challenge.reward_coins, xp = v_new_xp, level = v_new_level, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_challenge.reward_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.claim_daily_challenge(uuid, text) from public, anon, authenticated;

create or replace function public.claim_milestone(p_user_id uuid, p_milestone_id text)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_milestone public.milestones;
  v_already public.farm_milestones_claimed;
  v_current_value numeric;
  v_owned_types integer;
  v_total_types integer;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_milestone from public.milestones where id = p_milestone_id;
  if v_milestone.id is null then
    return query select false, 'unknown_milestone', null::bigint; return;
  end if;

  select * into v_already from public.farm_milestones_claimed
  where user_id = p_user_id and milestone_id = p_milestone_id for update;
  if v_already.user_id is not null then
    return query select false, 'already_claimed', null::bigint; return;
  end if;

  if v_milestone.target_type = 'lifetime_harvests' then
    v_current_value := v_farm.lifetime_harvests;
  elsif v_milestone.target_type = 'lifetime_animal_collects' then
    v_current_value := v_farm.lifetime_animal_collects;
  elsif v_milestone.target_type = 'lifetime_crafts_collected' then
    v_current_value := v_farm.lifetime_crafts_collected;
  elsif v_milestone.target_type = 'level' then
    v_current_value := v_farm.level;
  elsif v_milestone.target_type = 'grid_size' then
    v_current_value := v_farm.grid_size;
  elsif v_milestone.target_type = 'well_level' then
    v_current_value := v_farm.well_level;
  elsif v_milestone.target_type = 'golden_harvest' then
    v_current_value := case when v_farm.has_golden_harvest then 1 else 0 end;
  elsif v_milestone.target_type = 'own_all_animals' then
    select count(distinct animal_type_id) into v_owned_types from public.farm_animals where user_id = p_user_id;
    select count(*) into v_total_types from public.animal_types;
    v_current_value := case when v_owned_types >= v_total_types then 1 else 0 end;
  else
    return query select false, 'unknown_target_type', null::bigint; return;
  end if;

  if v_current_value < v_milestone.target_value then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  insert into public.farm_milestones_claimed (user_id, milestone_id) values (p_user_id, p_milestone_id);

  update public.farm_states set coins = public.farm_states.coins + v_milestone.reward_coins, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_milestone.reward_coins;
end;
$$;
revoke all on function public.claim_milestone(uuid, text) from public, anon, authenticated;

-- Wire progress tracking into the existing action functions.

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
  on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;

  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      lifetime_harvests = lifetime_harvests + 1,
      has_golden_harvest = has_golden_harvest or (v_quality = 'golden'),
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'harvest');

  return query select true, 'ok', v_quality, v_farm.coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;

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

  perform public.bump_daily_challenge_progress(p_user_id, 'water');

  return query select true, 'ok';
end;
$$;
revoke all on function public.water_tile(uuid, smallint) from public, anon, authenticated;

create or replace function public.collect_animal(p_user_id uuid, p_animal_id bigint, p_keep boolean default false)
returns table (ok boolean, reason text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_animal.ready_at is null or v_animal.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  update public.farm_animals set fed_at = null, ready_at = null where id = p_animal_id;

  v_new_xp := v_farm.xp + v_animal_type.xp_reward;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states
  set xp = v_new_xp, level = v_new_level, lifetime_animal_collects = lifetime_animal_collects + 1, updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'animal_collect');

  if p_keep then
    insert into public.farm_animal_products (user_id, animal_type_id, quantity)
    values (p_user_id, v_animal.animal_type_id, 1)
    on conflict on constraint farm_animal_products_pkey
    do update set quantity = public.farm_animal_products.quantity + 1;
    return query select true, 'kept', v_farm.coins, v_new_xp, v_new_level; return;
  end if;

  update public.farm_states set coins = public.farm_states.coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;
  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint, boolean) from public, anon, authenticated;

create or replace function public.collect_product_craft(p_user_id uuid, p_animal_type_id text)
returns table (ok boolean, reason text, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_craft public.farm_product_crafts;
  v_animal_type public.animal_types;
  v_new_xp bigint;
  v_new_level smallint;
  v_input_quantity constant integer := 3;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::smallint; return;
  end if;

  select * into v_craft from public.farm_product_crafts
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if v_craft.user_id is null then
    return query select false, 'no_craft_in_progress', null::bigint, null::smallint; return;
  end if;
  if v_craft.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::smallint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;

  delete from public.farm_product_crafts where user_id = p_user_id and animal_type_id = p_animal_type_id;

  insert into public.farm_crafted_products (user_id, animal_type_id, quantity)
  values (p_user_id, p_animal_type_id, 1)
  on conflict on constraint farm_crafted_products_pkey
  do update set quantity = public.farm_crafted_products.quantity + 1;

  v_new_xp := v_farm.xp + (v_animal_type.xp_reward * v_input_quantity);
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states
  set xp = v_new_xp, level = v_new_level, lifetime_crafts_collected = lifetime_crafts_collected + 1, updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'craft_collect');

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_product_craft(uuid, text) from public, anon, authenticated;

create or replace function public.grant_farm_ad_reward(p_telegram_id bigint, p_reward_type text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_pending public.pending_ad_rewards;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_today_count integer;
  v_earn_amount constant bigint := 20;
  v_earn_daily_limit constant integer := 3;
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
    perform public.bump_daily_challenge_progress(v_pending.user_id, 'earn_ad');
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
