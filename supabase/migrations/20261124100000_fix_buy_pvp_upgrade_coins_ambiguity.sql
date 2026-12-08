-- Bug: buy_pvp_upgrade() returns table(ok, reason, coins) - plpgsql
-- auto-declares those as OUT parameters, so the bare `coins` on the RHS of
-- `set coins = coins - v_upgrade.cost_coins` was ambiguous between the
-- OUT parameter and farm_states.coins, erroring "column reference 'coins'
-- is ambiguous" on every real purchase attempt. Same collision class the
-- existing collect_animal() already avoids by qualifying the RHS as
-- public.farm_states.coins - applying that same fix here.
--
-- Checked every other new PVP function for the same pattern: none of
-- their OUT parameter names (coins_looted, xp_gained, new_level, etc. on
-- attack_pvp_target) exactly match a bare column reference anywhere else
-- in this migration, so this is the only one affected.

create or replace function public.buy_pvp_upgrade(p_user_id uuid, p_upgrade_id text)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_upgrade public.pvp_upgrades;
  v_already public.farm_pvp_upgrades_owned;
  v_prereq_owned public.farm_pvp_upgrades_owned;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_upgrade from public.pvp_upgrades where id = p_upgrade_id;
  if v_upgrade.id is null then
    return query select false, 'unknown_upgrade', null::bigint; return;
  end if;

  select * into v_already from public.farm_pvp_upgrades_owned
  where user_id = p_user_id and upgrade_id = p_upgrade_id for update;
  if v_already.user_id is not null then
    return query select false, 'already_owned', null::bigint; return;
  end if;

  if v_upgrade.prerequisite_upgrade_id is not null then
    select * into v_prereq_owned from public.farm_pvp_upgrades_owned
    where user_id = p_user_id and upgrade_id = v_upgrade.prerequisite_upgrade_id;
    if v_prereq_owned.user_id is null then
      return query select false, 'prerequisite_not_owned', null::bigint; return;
    end if;
  end if;

  if v_farm.coins < v_upgrade.cost_coins then
    return query select false, 'insufficient_coins', null::bigint; return;
  end if;

  insert into public.farm_pvp_upgrades_owned (user_id, upgrade_id) values (p_user_id, p_upgrade_id);
  update public.farm_states set coins = public.farm_states.coins - v_upgrade.cost_coins, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins - v_upgrade.cost_coins;
end;
$$;
revoke all on function public.buy_pvp_upgrade(uuid, text) from public, anon, authenticated;
