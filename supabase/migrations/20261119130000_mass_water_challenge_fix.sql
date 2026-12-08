-- Bug: water_all_tiles and plant_all_tiles's auto-water both water tiles
-- without bumping the 'water' daily challenge, unlike the single water_tile
-- call. A player using the bulk buttons could water dozens of tiles and
-- still see "Water 5 tiles" stuck at 0/5. Both functions are copied forward
-- unchanged except for the added bump call.

create or replace function public.water_all_tiles(p_user_id uuid)
returns table (ok boolean, reason text, watered_count integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
  v_watered integer := 0;
  v_needs_water_count integer;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::integer; return;
  end if;

  select count(*) into v_needs_water_count
  from public.farm_tiles ft
  join public.crop_types ct on ct.id = ft.crop_id
  where ft.user_id = p_user_id
    and ft.watered_at is null
    and extract(epoch from (now() - ft.planted_at)) < ct.grow_seconds;

  if v_needs_water_count = 0 then
    return query select false, 'no_tiles_to_water', 0; return;
  end if;
  if v_farm.water_amount <= 0 then
    return query select false, 'out_of_water', 0; return;
  end if;

  for v_tile in
    select * from public.farm_tiles
    where user_id = p_user_id and crop_id is not null and watered_at is null
    order by tile_index
    for update
  loop
    if v_farm.water_amount <= 0 then
      exit;
    end if;

    select * into v_crop from public.crop_types where id = v_tile.crop_id;
    v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

    -- A tile whose grow time already elapsed without water is dead,
    -- not waterable - same rule as a single water_tile call.
    if v_elapsed >= v_crop.grow_seconds then
      continue;
    end if;

    update public.farm_tiles set watered_at = now() where id = v_tile.id;
    v_farm.water_amount := v_farm.water_amount - 1;
    v_watered := v_watered + 1;
  end loop;

  update public.farm_states set water_amount = v_farm.water_amount, updated_at = now() where user_id = p_user_id;

  if v_watered > 0 then
    perform public.bump_daily_challenge_progress(p_user_id, 'water', v_watered);
  end if;

  return query select true, 'ok', v_watered;
end;
$$;
revoke all on function public.water_all_tiles(uuid) from public, anon, authenticated;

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

  if v_watered > 0 then
    perform public.bump_daily_challenge_progress(p_user_id, 'water', v_watered);
  end if;

  return query select true, 'ok', v_planted, v_watered;
end;
$$;
revoke all on function public.plant_all_tiles(uuid, text) from public, anon, authenticated;
