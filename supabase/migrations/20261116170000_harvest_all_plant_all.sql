-- Bulk tile actions requested after the grid grew past 3x3: tapping
-- every tile one by one to harvest or replant became tedious. Both
-- functions reuse the exact per-tile logic from harvest_tile/plant_tile
-- (quality roll, xp/level, battle pass xp, challenge bumps, coin/water
-- deduction), just looped across every eligible tile in one transaction.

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

  return query select true, 'ok', v_planted, v_watered;
end;
$$;
revoke all on function public.plant_all_tiles(uuid, text) from public, anon, authenticated;
