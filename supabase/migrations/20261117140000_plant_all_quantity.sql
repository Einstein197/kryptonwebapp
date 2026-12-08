-- Plant All always planted on every empty tile - no way to plant just
-- the handful you actually need (e.g. 40 more for an export order)
-- without it grabbing all 144 empty slots. Adds an optional cap on how
-- many tiles to plant; omitted/null keeps the old "plant every empty
-- tile" behavior.

drop function if exists public.plant_all_tiles(uuid, text);

create or replace function public.plant_all_tiles(p_user_id uuid, p_crop_id text, p_max_quantity integer default null)
returns table (ok boolean, reason text, planted_count integer, watered_count integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_crop public.crop_types;
  v_idx integer;
  v_empty_count integer;
  v_limit integer;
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

  if p_max_quantity is not null and p_max_quantity < 1 then
    return query select false, 'invalid_quantity', null::integer, null::integer; return;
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

  v_limit := least(v_empty_count, coalesce(p_max_quantity, v_empty_count));

  for v_idx in
    select gs.idx
    from generate_series(0, (v_farm.grid_size * v_farm.grid_size) - 1) as gs(idx)
    left join public.farm_tiles ft on ft.user_id = p_user_id and ft.tile_index = gs.idx and ft.crop_id is not null
    where ft.id is null
    order by gs.idx
  loop
    exit when v_planted >= v_limit;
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
revoke all on function public.plant_all_tiles(uuid, text, integer) from public, anon, authenticated;
