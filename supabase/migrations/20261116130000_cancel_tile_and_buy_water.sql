-- Two small QoL requests from the group chat:
--
-- 1. No way to back out of a *growing* (not yet dead) tile if you
--    mis-planted or realize you won't have water in time - only a dead
--    tile can be cleared (free, no refund). Refunds half the crop's
--    coin cost (rounded down), same spirit as clear_tile but for an
--    earlier, voluntary exit instead of a forced one.
-- 2. No way to buy water directly with coins as an alternative to the
--    well's level cap - priced per unit, and you're never charged for
--    water that would've overflowed past capacity.

create or replace function public.cancel_tile(p_user_id uuid, p_tile_index smallint)
returns table (ok boolean, reason text, refund_coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
  v_refund bigint;
begin
  select * into v_tile from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_tile.id is null or v_tile.crop_id is null then
    return query select false, 'tile_empty', null::bigint; return;
  end if;

  select * into v_crop from public.crop_types where id = v_tile.crop_id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

  -- Only while still growing - once it's dead or ready, clear_tile/harvest
  -- are the right path instead.
  if v_elapsed >= v_crop.grow_seconds then
    return query select false, 'tile_not_growing', null::bigint; return;
  end if;

  v_refund := v_crop.base_cost_coins / 2;

  delete from public.farm_tiles where id = v_tile.id;
  update public.farm_states set coins = coins + v_refund, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_refund;
end;
$$;
revoke all on function public.cancel_tile(uuid, smallint) from public, anon, authenticated;

create or replace function public.buy_water(p_user_id uuid, p_quantity integer)
returns table (ok boolean, reason text, water_amount integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_price_per_unit constant bigint := 8;
  v_deliverable integer;
  v_cost bigint;
  v_new_amount integer;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity', null::integer; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::integer; return;
  end if;

  v_deliverable := least(p_quantity, v_farm.water_capacity - v_farm.water_amount);
  if v_deliverable <= 0 then
    return query select false, 'tank_full', null::integer; return;
  end if;

  v_cost := v_price_per_unit * v_deliverable;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins', null::integer; return;
  end if;

  v_new_amount := v_farm.water_amount + v_deliverable;

  update public.farm_states set coins = coins - v_cost, water_amount = v_new_amount, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_new_amount;
end;
$$;
revoke all on function public.buy_water(uuid, integer) from public, anon, authenticated;
