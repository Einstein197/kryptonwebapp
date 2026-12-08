-- Water All: fills in the gap left by Plant All when there wasn't
-- enough water to water everything it planted - instead of having to
-- tap each still-dry growing tile by hand once more water is bought,
-- one button waters every eligible tile up to however much water is
-- on hand.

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

  return query select true, 'ok', v_watered;
end;
$$;
revoke all on function public.water_all_tiles(uuid) from public, anon, authenticated;
