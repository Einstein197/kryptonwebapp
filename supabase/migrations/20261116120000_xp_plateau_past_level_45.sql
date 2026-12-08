-- The geometric curve (1.2x per level) makes level 100 alone cost ~17.25
-- billion xp - mathematically unreachable, not just "hard". Levels 1-44
-- keep the exact existing formula (no change to anyone's current pacing).
-- From level 45 onward, every level costs a flat 750,000 xp forever -
-- chosen to continue smoothly from the curve's own trend right there
-- (cost(44) ~635k, cost(45) would've been ~762k under the old formula),
-- so dedicated players always have a next level instead of asymptotically
-- locking out.

create or replace function public.farm_xp_level_threshold(p_level integer)
returns bigint
language plpgsql immutable security invoker set search_path = '' as $$
declare
  v_base constant numeric := 250;
  v_ratio constant numeric := 1.2;
  v_plateau_start constant integer := 45;
  v_plateau_cost constant bigint := 750000;
  v_total bigint := 0;
  v_i integer;
begin
  if p_level <= 0 then
    return 0;
  end if;
  for v_i in 1..p_level loop
    if v_i < v_plateau_start then
      v_total := v_total + round(v_base * power(v_ratio, v_i - 1));
    else
      v_total := v_total + v_plateau_cost;
    end if;
  end loop;
  return v_total;
end;
$$;
revoke all on function public.farm_xp_level_threshold(integer) from public, anon, authenticated;
