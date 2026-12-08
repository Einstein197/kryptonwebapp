-- upgrade_well and expand_grid both did `return query select ..., <smallint
-- column> + 1` directly - Postgres promotes smallint + integer-literal to
-- integer, which doesn't match the declared smallint output column
-- (42804: "structure of query does not match function result type"). Only
-- surfaced once a real user actually clicked either button. Fix by
-- assigning to a smallint-typed local first, which PL/pgSQL casts on
-- assignment (same safe pattern harvest_tile's level-up loop already uses).

create or replace function public.upgrade_well(p_user_id uuid)
returns table (ok boolean, reason text, well_level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
  v_max_level constant smallint := 5;
  v_cost_per_level constant bigint := 100;
  v_new_level smallint;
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

  v_new_level := v_farm.well_level + 1;

  update public.farm_states
  set coins = coins - v_cost, well_level = v_new_level, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_level;
end;
$$;

create or replace function public.expand_grid(p_user_id uuid)
returns table (ok boolean, reason text, grid_size smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
  v_new_size smallint;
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

  v_new_size := v_farm.grid_size + 1;

  update public.farm_states
  set coins = coins - v_cost, grid_size = v_new_size, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_size;
end;
$$;

-- Avatar choice shown roaming the farm grid. Not economy-sensitive, so no
-- RPC function needed - validated against a fixed list app-side, same
-- convention as has_seen_tutorial's plain update.
alter table public.farm_states add column if not exists avatar_emoji text not null default '🧑‍🌾';
