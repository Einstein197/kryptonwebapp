-- upgrade_well's flat 500-coins-per-level cost (reaching 5000 at level 10)
-- was too steep for a fresh farm. Switch to a 5-level ladder starting at
-- 100 coins, and add a matching storage-capacity upgrade on the same well.

create or replace function public.upgrade_well(p_user_id uuid)
returns table (ok boolean, reason text, well_level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
  v_max_level constant smallint := 5;
  v_cost_per_level constant bigint := 100;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::smallint; return;
  end if;
  if v_farm.well_level >= v_max_level then
    return query select false, 'max_level_reached', v_farm.well_level; return;
  end if;

  v_cost := v_farm.well_level * v_cost_per_level;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins', v_farm.well_level; return;
  end if;

  update public.farm_states
  set coins = coins - v_cost, well_level = public.farm_states.well_level + 1, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.well_level + 1;
end;
$$;

alter table public.farm_states add column if not exists well_storage_level smallint not null default 1;

create or replace function public.upgrade_well_storage(p_user_id uuid)
returns table (ok boolean, reason text, well_storage_level smallint, water_capacity integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
  v_max_level constant smallint := 5;
  v_cost_per_level constant bigint := 100;
  v_base_capacity constant integer := 20;
  v_capacity_per_level constant integer := 20;
  v_new_level smallint;
  v_new_capacity integer;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::smallint, null::integer; return;
  end if;
  if v_farm.well_storage_level >= v_max_level then
    return query select false, 'max_level_reached', v_farm.well_storage_level, v_farm.water_capacity; return;
  end if;

  v_cost := v_farm.well_storage_level * v_cost_per_level;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins', v_farm.well_storage_level, v_farm.water_capacity; return;
  end if;

  v_new_level := v_farm.well_storage_level + 1;
  v_new_capacity := v_base_capacity + (v_new_level - 1) * v_capacity_per_level;

  update public.farm_states
  set coins = coins - v_cost,
      well_storage_level = v_new_level,
      water_capacity = v_new_capacity,
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_level, v_new_capacity;
end;
$$;
revoke all on function public.upgrade_well_storage(uuid) from public, anon, authenticated;
