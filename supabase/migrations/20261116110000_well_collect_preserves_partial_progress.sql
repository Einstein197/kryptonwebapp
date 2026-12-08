-- Bug (reported by a player): collecting well water always reset
-- well_last_collected_at to now(), discarding whatever fractional
-- progress had accrued toward the *next* whole unit - so collecting
-- early/often was strictly worse than waiting, and the on-screen
-- countdown would restart from scratch every time you collected.
-- Fix: only advance the timestamp by the amount of time the whole
-- units actually produced "used up" - any leftover fractional time
-- carries over untouched, so total water earned only depends on real
-- elapsed time, never on how often you happen to collect.

create or replace function public.collect_well_water(p_user_id uuid)
returns table (ok boolean, reason text, water_amount integer)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_hours double precision;
  v_rate integer;
  v_produced integer;
  v_new_amount integer;
  v_new_last_collected_at timestamptz;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::integer; return;
  end if;

  -- Mirrors lib/farm/well.ts's wellProductionPerHour(level) = round(3 * 1.6^(level-1)).
  v_rate := round(3 * power(1.6, v_farm.well_level - 1));
  v_hours := greatest(0, extract(epoch from (now() - v_farm.well_last_collected_at)) / 3600.0);
  v_produced := floor(v_hours * v_rate);
  v_new_amount := least(v_farm.water_capacity, v_farm.water_amount + v_produced);
  v_new_last_collected_at := v_farm.well_last_collected_at + ((v_produced::double precision / v_rate) * interval '1 hour');

  update public.farm_states
  set water_amount = v_new_amount, well_last_collected_at = v_new_last_collected_at, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_amount;
end;
$$;
revoke all on function public.collect_well_water(uuid) from public, anon, authenticated;
