-- Export Contracts follow-up: three new Milestone tracks tied to vehicles/
-- exporting, plus a daily "Top Suppliers" leaderboard that pays out the
-- top 5 contributors of each UTC day. No background worker exists in this
-- project, so the payout is lazily resolved the same way export orders
-- already roll over - the first read after the day boundary passes does it.

alter table public.farm_states add column lifetime_export_deliveries bigint not null default 0;
alter table public.farm_states add column lifetime_export_quantity bigint not null default 0;

insert into public.milestones (id, track, tier, name, emoji, target_type, target_value, reward_coins) values
  ('exporter_1', 'exporter', 1, 'Exporter I', '🛻', 'vehicle_tier', 1, 300),
  ('exporter_2', 'exporter', 2, 'Exporter II', '🚐', 'vehicle_tier', 2, 1200),
  ('exporter_3', 'exporter', 3, 'Exporter III', '🚛', 'vehicle_tier', 3, 4000),

  ('logistics_1', 'logistics', 1, 'Logistics I', '📦', 'lifetime_export_deliveries', 10, 150),
  ('logistics_2', 'logistics', 2, 'Logistics II', '📦', 'lifetime_export_deliveries', 50, 600),
  ('logistics_3', 'logistics', 3, 'Logistics III', '📦', 'lifetime_export_deliveries', 200, 2500),

  ('trader_1', 'trader', 1, 'Trader I', '🌍', 'lifetime_export_quantity', 1000, 400),
  ('trader_2', 'trader', 2, 'Trader II', '🌍', 'lifetime_export_quantity', 5000, 1800),
  ('trader_3', 'trader', 3, 'Trader III', '🌍', 'lifetime_export_quantity', 20000, 7000);

-- contribute_to_export_order: unchanged except for the two new lifetime
-- counters and the new append-only log insert (used by the daily
-- leaderboard below - export_contributions itself doesn't bump
-- contributed_at on repeat trips to the same order, so it can't be
-- trusted for "how much did this user contribute today").
create or replace function public.contribute_to_export_order(p_user_id uuid, p_quality text, p_quantity integer)
returns table (ok boolean, reason text, rewarded_coins bigint, rewarded_xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_owned public.farm_owned_vehicles;
  v_vehicle public.farm_vehicles;
  v_order public.export_orders;
  v_crop public.crop_types;
  v_stock integer;
  v_max_quantity integer;
  v_coins bigint;
  v_xp bigint;
  v_new_xp bigint;
  v_new_level smallint;
  v_will_fill boolean;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_owned from public.farm_owned_vehicles where user_id = p_user_id for update;
  if v_owned.user_id is null then
    return query select false, 'no_vehicle', null::bigint, null::bigint, null::smallint; return;
  end if;
  select * into v_vehicle from public.farm_vehicles where id = v_owned.vehicle_id;

  if v_owned.last_contributed_at is not null
     and v_owned.last_contributed_at + (v_vehicle.cooldown_seconds * interval '1 second') > now() then
    return query select false, 'vehicle_on_cooldown', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_order from public.export_orders where status = 'open' order by id desc limit 1 for update;
  if v_order.id is null or v_order.closes_at <= now() then
    return query select false, 'no_active_order', null::bigint, null::bigint, null::smallint; return;
  end if;

  select quantity into v_stock from public.farm_silo
  where user_id = p_user_id and crop_id = v_order.crop_id and quality = p_quality for update;

  v_max_quantity := least(v_vehicle.cargo_capacity, v_order.target_quantity - v_order.total_contributed, coalesce(v_stock, 0));
  if p_quantity > v_max_quantity then
    return query select false, 'quantity_too_high', null::bigint, null::bigint, null::smallint; return;
  end if;

  update public.farm_silo set quantity = quantity - p_quantity
  where user_id = p_user_id and crop_id = v_order.crop_id and quality = p_quality;

  select * into v_crop from public.crop_types where id = v_order.crop_id;

  v_coins := round(p_quantity * v_crop.base_sell_coins * 1.5);
  v_xp := round(p_quantity * v_crop.xp_reward * 0.5);
  if public.is_battle_pass_active(p_user_id) then
    v_coins := v_coins * 2;
    v_xp := v_xp * 2;
  end if;

  insert into public.export_contributions (order_id, user_id, quantity, rewarded_coins, rewarded_xp)
  values (v_order.id, p_user_id, p_quantity, v_coins, v_xp)
  on conflict (order_id, user_id) do update
  set quantity = public.export_contributions.quantity + excluded.quantity,
      rewarded_coins = public.export_contributions.rewarded_coins + excluded.rewarded_coins,
      rewarded_xp = public.export_contributions.rewarded_xp + excluded.rewarded_xp;

  insert into public.export_contribution_log (user_id, quantity) values (p_user_id, p_quantity);

  update public.farm_owned_vehicles set last_contributed_at = now() where user_id = p_user_id;

  v_will_fill := (v_order.total_contributed + p_quantity) >= v_order.target_quantity;
  update public.export_orders
  set total_contributed = total_contributed + p_quantity,
      status = case when v_will_fill then 'closed' else status end
  where id = v_order.id;
  if v_will_fill then
    perform public.open_next_export_order();
  end if;

  v_new_xp := v_farm.xp + v_xp;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set coins = coins + v_coins,
      xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_xp,
      lifetime_export_deliveries = lifetime_export_deliveries + 1,
      lifetime_export_quantity = lifetime_export_quantity + p_quantity,
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_coins, v_xp, v_new_level;
end;
$$;
revoke all on function public.contribute_to_export_order(uuid, text, integer) from public, anon, authenticated;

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

-- Daily "Top Suppliers" leaderboard: an append-only log (so repeat trips
-- to the same order within a day are never lost to export_contributions'
-- upsert, see comment above) plus a lazy once-per-day payout to the top 5
-- contributors, resolved on the first /api/farm/state read after the UTC
-- day rolls over.

create table public.export_contribution_log (
  id             bigint generated always as identity primary key,
  user_id        uuid not null references public.users (id) on delete cascade,
  quantity       integer not null,
  contributed_at timestamptz not null default now()
);
alter table public.export_contribution_log enable row level security;
create index export_contribution_log_contributed_at_idx on public.export_contribution_log (contributed_at);

create table public.export_daily_leaderboard_processed (
  reward_day date primary key
);
alter table public.export_daily_leaderboard_processed enable row level security;

create table public.export_daily_leaderboard_payouts (
  reward_day date not null,
  rank       smallint not null,
  user_id    uuid not null references public.users (id) on delete cascade,
  quantity   integer not null,
  coins      bigint not null,
  xp         bigint not null,
  primary key (reward_day, rank)
);
alter table public.export_daily_leaderboard_payouts enable row level security;

create or replace function public.get_top_suppliers_today()
returns table (user_id uuid, quantity bigint)
language sql stable security invoker set search_path = '' as $$
  select l.user_id, sum(l.quantity) as quantity
  from public.export_contribution_log l
  where l.contributed_at >= date_trunc('day', now())
  group by l.user_id
  order by quantity desc
  limit 5;
$$;
revoke all on function public.get_top_suppliers_today() from public, anon, authenticated;

create or replace function public.close_export_daily_leaderboard_if_due()
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_reward_day date := current_date - 1;
  v_claimed_rows integer;
  v_winner record;
  v_rank smallint := 0;
  v_coins bigint;
  v_xp bigint;
  v_new_xp bigint;
  v_new_level smallint;
begin
  -- Claims the day via the unique constraint, same idempotency idea as
  -- pending_ad_rewards - only the caller whose insert actually lands
  -- (row_count = 1) goes on to compute and pay out winners.
  insert into public.export_daily_leaderboard_processed (reward_day) values (v_reward_day) on conflict (reward_day) do nothing;
  get diagnostics v_claimed_rows = row_count;
  if v_claimed_rows = 0 then
    return;
  end if;

  for v_winner in
    select l.user_id, sum(l.quantity) as total_quantity
    from public.export_contribution_log l
    where l.contributed_at >= v_reward_day and l.contributed_at < v_reward_day + 1
    group by l.user_id
    order by sum(l.quantity) desc
    limit 5
  loop
    v_rank := v_rank + 1;
    v_coins := case v_rank when 1 then 2000 when 2 then 1000 when 3 then 500 when 4 then 200 else 100 end;
    v_xp := case v_rank when 1 then 1000 when 2 then 500 when 3 then 250 when 4 then 100 else 50 end;
    if public.is_battle_pass_active(v_winner.user_id) then
      v_coins := v_coins * 2;
      v_xp := v_xp * 2;
    end if;

    insert into public.export_daily_leaderboard_payouts (reward_day, rank, user_id, quantity, coins, xp)
    values (v_reward_day, v_rank, v_winner.user_id, v_winner.total_quantity, v_coins, v_xp);

    select xp, level into v_new_xp, v_new_level from public.farm_states where user_id = v_winner.user_id;
    v_new_xp := v_new_xp + v_xp;
    while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
      v_new_level := v_new_level + 1;
    end loop;

    update public.farm_states
    set coins = coins + v_coins, xp = v_new_xp, level = v_new_level, battle_pass_xp = battle_pass_xp + v_xp, updated_at = now()
    where user_id = v_winner.user_id;
  end loop;
end;
$$;
revoke all on function public.close_export_daily_leaderboard_if_due() from public, anon, authenticated;
