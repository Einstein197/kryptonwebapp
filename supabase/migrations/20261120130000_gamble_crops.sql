-- Gamble crops: a high-risk/high-reward harvest variant. On harvest they
-- skip the normal quality ladder and the Silo entirely, resolving
-- straight to coins+xp credited to the farm (jackpot) or nothing at all
-- (withered) - a one-shot bet, not an inventory item. EV is deliberately
-- at/slightly below a normal crop scaled to the same cost: the premium
-- buys variance, not free value.
--   Ghost Pepper:   EV net = 0.60*1400 - 500  = 340
--   Inferno Melon:  EV net = 0.55*7700 - 2500 = 1735

alter table public.crop_types add column is_gamble boolean not null default false;
alter table public.crop_types add column wither_chance numeric not null default 0
  check (wither_chance >= 0 and wither_chance <= 1);

insert into public.crop_types (id, name, emoji, base_cost_coins, base_sell_coins, grow_seconds, xp_reward, level_required, is_gamble, wither_chance) values
  ('ghost_pepper',   'Ghost Pepper',   '👻', 500,  1400, 480, 180, 15, true, 0.40),
  ('inferno_melon',  'Inferno Melon',  '🔥', 2500, 7700, 900, 320, 28, true, 0.45);

-- harvest_tile: unchanged for every non-gamble crop (v_coins_gain stays 0),
-- but a gamble crop replaces the normal quality roll with a wither/jackpot
-- roll, skips the Silo insert entirely, and credits coins directly.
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
  v_coins_gain bigint := 0;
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

  if v_crop.is_gamble then
    -- Wither-or-jackpot roll (mirrors lib/farm/quality-roll.ts's
    -- rollGambleOutcome, kept in sync manually, same convention as the
    -- normal quality roll below).
    v_roll := random();
    if v_roll < v_crop.wither_chance then
      v_quality := 'withered'; v_xp_gain := 0; v_coins_gain := 0;
    else
      v_quality := 'jackpot'; v_xp_gain := v_crop.xp_reward; v_coins_gain := v_crop.base_sell_coins;
    end if;
  else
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
  end if;

  delete from public.farm_tiles where id = v_tile.id;

  if not v_crop.is_gamble then
    insert into public.farm_silo (user_id, crop_id, quality, quantity)
    values (p_user_id, v_crop.id, v_quality, 1)
    on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;
  end if;

  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      coins = coins + v_coins_gain,
      battle_pass_xp = battle_pass_xp + v_xp_gain,
      lifetime_harvests = lifetime_harvests + (case when v_crop.is_gamble and v_quality = 'withered' then 0 else 1 end),
      has_golden_harvest = has_golden_harvest or (v_quality = 'golden'),
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'harvest');

  return query select true, 'ok', v_quality, v_farm.coins + v_coins_gain, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;

-- harvest_all_tiles: unchanged except for skipping gamble tiles entirely -
-- a ready gamble tile stays in the grid for a deliberate, individual
-- harvest tap instead of silently resolving inside a bulk action.
create or replace function public.harvest_all_tiles(p_user_id uuid)
returns table (ok boolean, reason text, harvested_count integer, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
  v_quality text;
  v_roll double precision;
  v_xp_gain bigint;
  v_total_xp_gain bigint := 0;
  v_harvested integer := 0;
  v_golden boolean := false;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::integer, null::bigint, null::smallint; return;
  end if;

  for v_tile in
    select * from public.farm_tiles
    where user_id = p_user_id and crop_id is not null
    order by tile_index
    for update
  loop
    select * into v_crop from public.crop_types where id = v_tile.crop_id;

    if v_crop.is_gamble then
      continue;
    end if;

    v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

    -- Not ready yet, or ready-but-dead (never watered) - harvest_all only
    -- touches tiles that are actually ready, same as a single harvest.
    if v_elapsed < v_crop.grow_seconds or v_tile.watered_at is null then
      continue;
    end if;

    -- Same quality-roll weights as harvest_tile (kept in sync manually).
    v_roll := random();
    if v_roll < 0.60 then
      v_quality := 'normal'; v_xp_gain := v_crop.xp_reward;
    elsif v_roll < 0.85 then
      v_quality := 'good'; v_xp_gain := round(v_crop.xp_reward * 1.2);
    elsif v_roll < 0.97 then
      v_quality := 'excellent'; v_xp_gain := round(v_crop.xp_reward * 1.5);
    else
      v_quality := 'golden'; v_xp_gain := round(v_crop.xp_reward * 2.5);
      v_golden := true;
    end if;

    delete from public.farm_tiles where id = v_tile.id;

    insert into public.farm_silo (user_id, crop_id, quality, quantity)
    values (p_user_id, v_crop.id, v_quality, 1)
    on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;

    v_total_xp_gain := v_total_xp_gain + v_xp_gain;
    v_harvested := v_harvested + 1;

    perform public.bump_daily_challenge_progress(p_user_id, 'harvest');
  end loop;

  if v_harvested = 0 then
    return query select false, 'no_ready_tiles', 0, null::bigint, null::smallint; return;
  end if;

  v_new_xp := v_farm.xp + v_total_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_total_xp_gain,
      lifetime_harvests = lifetime_harvests + v_harvested,
      has_golden_harvest = has_golden_harvest or v_golden,
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_harvested, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_all_tiles(uuid) from public, anon, authenticated;

-- plant_all_tiles: unchanged except for rejecting gamble crops outright -
-- defense-in-depth, the primary UX guard removes gamble crops from the
-- Plant-All picker client-side.
create or replace function public.plant_all_tiles(p_user_id uuid, p_crop_id text)
returns table (ok boolean, reason text, planted_count integer, watered_count integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_crop public.crop_types;
  v_idx integer;
  v_empty_count integer;
  v_planted integer := 0;
  v_watered integer := 0;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::integer, null::integer; return;
  end if;

  select * into v_crop from public.crop_types where id = p_crop_id;
  if v_crop.id is null then
    return query select false, 'unknown_crop', null::integer, null::integer; return;
  end if;
  if v_crop.is_gamble then
    return query select false, 'gamble_crop_not_allowed', null::integer, null::integer; return;
  end if;
  if v_farm.level < v_crop.level_required then
    return query select false, 'level_too_low', null::integer, null::integer; return;
  end if;

  select count(*) into v_empty_count
  from generate_series(0, (v_farm.grid_size * v_farm.grid_size) - 1) as gs(idx)
  left join public.farm_tiles ft on ft.user_id = p_user_id and ft.tile_index = gs.idx and ft.crop_id is not null
  where ft.id is null;

  if v_empty_count = 0 then
    return query select false, 'no_empty_tiles', 0, 0; return;
  end if;
  if v_farm.coins < v_crop.base_cost_coins then
    return query select false, 'insufficient_coins', 0, 0; return;
  end if;

  for v_idx in
    select gs.idx
    from generate_series(0, (v_farm.grid_size * v_farm.grid_size) - 1) as gs(idx)
    left join public.farm_tiles ft on ft.user_id = p_user_id and ft.tile_index = gs.idx and ft.crop_id is not null
    where ft.id is null
    order by gs.idx
  loop
    if v_farm.coins < v_crop.base_cost_coins then
      exit;
    end if;

    v_farm.coins := v_farm.coins - v_crop.base_cost_coins;
    v_planted := v_planted + 1;

    insert into public.farm_tiles (user_id, tile_index, crop_id, planted_at, watered_at)
    values (p_user_id, v_idx, p_crop_id, now(), null)
    on conflict (user_id, tile_index)
    do update set crop_id = excluded.crop_id, planted_at = excluded.planted_at, watered_at = excluded.watered_at;

    if v_farm.water_amount >= 1 then
      v_farm.water_amount := v_farm.water_amount - 1;
      v_watered := v_watered + 1;
      update public.farm_tiles set watered_at = now() where user_id = p_user_id and tile_index = v_idx;
    end if;
  end loop;

  update public.farm_states
  set coins = v_farm.coins, water_amount = v_farm.water_amount, updated_at = now()
  where user_id = p_user_id;

  if v_watered > 0 then
    perform public.bump_daily_challenge_progress(p_user_id, 'water', v_watered);
  end if;

  return query select true, 'ok', v_planted, v_watered;
end;
$$;
revoke all on function public.plant_all_tiles(uuid, text) from public, anon, authenticated;
