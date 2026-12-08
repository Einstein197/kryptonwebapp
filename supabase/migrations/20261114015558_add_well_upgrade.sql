-- well_level existed on farm_states and fed wellProductionPerHour(), but
-- nothing ever let a player raise it - it was permanently stuck at 1.
-- Mirrors expand_grid()'s shape and cost-scaling convention.
create or replace function public.upgrade_well(p_user_id uuid)
returns table (ok boolean, reason text, well_level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
  v_max_level constant smallint := 10;
  v_cost_per_level constant bigint := 500;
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

  -- `well_level` alone would be ambiguous here (this function's own
  -- `well_level` output column vs. farm_states.well_level) - qualify
  -- the table side explicitly.
  update public.farm_states
  set coins = coins - v_cost, well_level = public.farm_states.well_level + 1, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.well_level + 1;
end;
$$;
revoke all on function public.upgrade_well(uuid) from public, anon, authenticated;
