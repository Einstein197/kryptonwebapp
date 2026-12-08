-- 3 new Milestone tracks (orchard fruit lifetime activity, fruit-craft
-- lifetime activity, completed market trades) plus one further tier on
-- rising_star (level has no cap past 44, see 20261116120000). land_baron
-- and well_master are already maxed out (grid_size 12 / well_level 5),
-- so neither gets a new tier.

alter table public.farm_states add column lifetime_fruit_collected bigint not null default 0;
alter table public.farm_states add column lifetime_fruit_crafted_collected bigint not null default 0;
alter table public.farm_states add column lifetime_market_trades_completed bigint not null default 0;

insert into public.milestones (id, track, tier, name, emoji, target_type, target_value, reward_coins) values
  ('orchardist_1', 'orchardist', 1, 'Orchardist I', '🌳', 'lifetime_fruit_collected', 25, 150),
  ('orchardist_2', 'orchardist', 2, 'Orchardist II', '🌳', 'lifetime_fruit_collected', 100, 600),
  ('orchardist_3', 'orchardist', 3, 'Orchardist III', '🌳', 'lifetime_fruit_collected', 400, 2500),

  ('preserver_1', 'preserver', 1, 'Preserver I', '🥧', 'lifetime_fruit_crafted_collected', 5, 100),
  ('preserver_2', 'preserver', 2, 'Preserver II', '🥧', 'lifetime_fruit_crafted_collected', 25, 500),
  ('preserver_3', 'preserver', 3, 'Preserver III', '🥧', 'lifetime_fruit_crafted_collected', 100, 2000),

  ('haggler_1', 'haggler', 1, 'Haggler I', '🤝', 'lifetime_market_trades_completed', 10, 150),
  ('haggler_2', 'haggler', 2, 'Haggler II', '🤝', 'lifetime_market_trades_completed', 50, 600),
  ('haggler_3', 'haggler', 3, 'Haggler III', '🤝', 'lifetime_market_trades_completed', 200, 2500),

  ('rising_star_5', 'rising_star', 5, 'Rising Star V', '⭐', 'level', 50, 15000);

-- collect_tree: unchanged except for the new lifetime_fruit_collected bump.
create or replace function public.collect_tree(p_user_id uuid, p_tree_id bigint)
returns table (ok boolean, reason text, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tree public.farm_orchard_trees;
  v_tree_type public.tree_types;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::smallint; return;
  end if;

  select * into v_tree from public.farm_orchard_trees where id = p_tree_id and user_id = p_user_id for update;
  if v_tree.id is null then
    return query select false, 'tree_not_found', null::bigint, null::smallint; return;
  end if;
  if v_tree.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::smallint; return;
  end if;

  select * into v_tree_type from public.tree_types where id = v_tree.tree_type_id;

  update public.farm_orchard_trees
  set ready_at = now() + (v_tree_type.regrow_seconds * interval '1 second')
  where id = p_tree_id;

  insert into public.farm_fruit_stock (user_id, tree_type_id, quantity)
  values (p_user_id, v_tree_type.id, 1)
  on conflict (user_id, tree_type_id) do update set quantity = public.farm_fruit_stock.quantity + 1;

  v_new_xp := v_farm.xp + v_tree_type.xp_reward;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_tree_type.xp_reward,
      lifetime_fruit_collected = lifetime_fruit_collected + 1,
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_tree(uuid, bigint) from public, anon, authenticated;

-- collect_fruit_craft: unchanged except for the new
-- lifetime_fruit_crafted_collected bump (in addition to the existing
-- shared lifetime_crafts_collected bump, since that one is shared with
-- animal-product crafts and artisan/preserver should measure separately).
create or replace function public.collect_fruit_craft(p_user_id uuid, p_tree_type_id text)
returns table (ok boolean, reason text, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_craft public.farm_fruit_crafts;
  v_tree_type public.tree_types;
  v_new_xp bigint;
  v_new_level smallint;
  v_input_quantity constant integer := 3;
  v_xp_gain bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::smallint; return;
  end if;

  select * into v_craft from public.farm_fruit_crafts
  where user_id = p_user_id and tree_type_id = p_tree_type_id for update;
  if v_craft.user_id is null then
    return query select false, 'no_craft_in_progress', null::bigint, null::smallint; return;
  end if;
  if v_craft.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::smallint; return;
  end if;

  select * into v_tree_type from public.tree_types where id = p_tree_type_id;

  delete from public.farm_fruit_crafts where user_id = p_user_id and tree_type_id = p_tree_type_id;

  insert into public.farm_crafted_fruit_products (user_id, tree_type_id, quantity)
  values (p_user_id, p_tree_type_id, 1)
  on conflict on constraint farm_crafted_fruit_products_pkey
  do update set quantity = public.farm_crafted_fruit_products.quantity + 1;

  v_xp_gain := v_tree_type.xp_reward * v_input_quantity;
  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_xp_gain,
      lifetime_crafts_collected = lifetime_crafts_collected + 1,
      lifetime_fruit_crafted_collected = lifetime_fruit_crafted_collected + 1,
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'craft_collect');

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_fruit_craft(uuid, text) from public, anon, authenticated;

-- accept_market_offer: unchanged except for bumping both parties'
-- lifetime_market_trades_completed counters.
create or replace function public.accept_market_offer(p_user_id uuid, p_offer_id bigint)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_offer public.market_offers;
  v_removed boolean;
begin
  select * into v_offer from public.market_offers where id = p_offer_id for update;
  if v_offer.id is null then
    return query select false, 'offer_not_found'; return;
  end if;
  if v_offer.status <> 'open' then
    return query select false, 'offer_not_open'; return;
  end if;
  if v_offer.offerer_id = p_user_id then
    return query select false, 'cannot_accept_own_offer'; return;
  end if;

  v_removed := public.market_try_remove_item(p_user_id, v_offer.want_item_kind, v_offer.want_item_id, v_offer.want_quality, v_offer.want_quantity);
  if not v_removed then
    return query select false, 'insufficient_item'; return;
  end if;

  perform public.market_add_item(v_offer.offerer_id, v_offer.want_item_kind, v_offer.want_item_id, v_offer.want_quality, v_offer.want_quantity);
  perform public.market_add_item(p_user_id, v_offer.give_item_kind, v_offer.give_item_id, v_offer.give_quality, v_offer.give_quantity);

  update public.farm_states set lifetime_market_trades_completed = lifetime_market_trades_completed + 1, updated_at = now() where user_id = p_user_id;
  update public.farm_states set lifetime_market_trades_completed = lifetime_market_trades_completed + 1, updated_at = now() where user_id = v_offer.offerer_id;

  update public.market_offers set status = 'fulfilled', fulfilled_by = p_user_id, fulfilled_at = now() where id = p_offer_id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.accept_market_offer(uuid, bigint) from public, anon, authenticated;

-- claim_milestone: unchanged except for the three new target_type branches.
drop function if exists public.claim_milestone(uuid, text, integer);

create or replace function public.claim_milestone(p_user_id uuid, p_milestone_id text, p_multiplier integer default 1)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_milestone public.milestones;
  v_already public.farm_milestones_claimed;
  v_current_value numeric;
  v_owned_types integer;
  v_total_types integer;
  v_reward_coins bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_milestone from public.milestones where id = p_milestone_id;
  if v_milestone.id is null then
    return query select false, 'unknown_milestone', null::bigint; return;
  end if;

  select * into v_already from public.farm_milestones_claimed
  where user_id = p_user_id and milestone_id = p_milestone_id for update;
  if v_already.user_id is not null then
    return query select false, 'already_claimed', null::bigint; return;
  end if;

  if v_milestone.target_type = 'lifetime_harvests' then
    v_current_value := v_farm.lifetime_harvests;
  elsif v_milestone.target_type = 'lifetime_animal_collects' then
    v_current_value := v_farm.lifetime_animal_collects;
  elsif v_milestone.target_type = 'lifetime_crafts_collected' then
    v_current_value := v_farm.lifetime_crafts_collected;
  elsif v_milestone.target_type = 'level' then
    v_current_value := v_farm.level;
  elsif v_milestone.target_type = 'grid_size' then
    v_current_value := v_farm.grid_size;
  elsif v_milestone.target_type = 'well_level' then
    v_current_value := v_farm.well_level;
  elsif v_milestone.target_type = 'golden_harvest' then
    v_current_value := case when v_farm.has_golden_harvest then 1 else 0 end;
  elsif v_milestone.target_type = 'own_all_animals' then
    select count(distinct animal_type_id) into v_owned_types from public.farm_animals where user_id = p_user_id;
    select count(*) into v_total_types from public.animal_types;
    v_current_value := case when v_owned_types >= v_total_types then 1 else 0 end;
  elsif v_milestone.target_type = 'vehicle_tier' then
    select case vo.vehicle_id when 'saveiro' then 1 when 'mini_truck' then 2 when 'truck' then 3 else 0 end
      into v_current_value
    from public.farm_owned_vehicles vo where vo.user_id = p_user_id;
    v_current_value := coalesce(v_current_value, 0);
  elsif v_milestone.target_type = 'lifetime_export_deliveries' then
    v_current_value := v_farm.lifetime_export_deliveries;
  elsif v_milestone.target_type = 'lifetime_export_quantity' then
    v_current_value := v_farm.lifetime_export_quantity;
  elsif v_milestone.target_type = 'lifetime_fruit_collected' then
    v_current_value := v_farm.lifetime_fruit_collected;
  elsif v_milestone.target_type = 'lifetime_fruit_crafted_collected' then
    v_current_value := v_farm.lifetime_fruit_crafted_collected;
  elsif v_milestone.target_type = 'lifetime_market_trades_completed' then
    v_current_value := v_farm.lifetime_market_trades_completed;
  else
    return query select false, 'unknown_target_type', null::bigint; return;
  end if;

  if v_current_value < v_milestone.target_value then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  insert into public.farm_milestones_claimed (user_id, milestone_id) values (p_user_id, p_milestone_id);

  v_reward_coins := v_milestone.reward_coins * p_multiplier;

  update public.farm_states set coins = public.farm_states.coins + v_reward_coins, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_reward_coins;
end;
$$;
revoke all on function public.claim_milestone(uuid, text, integer) from public, anon, authenticated;
