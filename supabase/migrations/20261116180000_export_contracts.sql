-- Export Contracts: a new endgame mechanic from the approved plan
-- (giggly-kindling-blanket.md, Part C). Buy a vehicle, then contribute
-- crops from your Silo to a single, global, timed cargo order - coins
-- + xp paid immediately, proportional to what you supplied, doubled
-- with an active Battle Pass. No background worker exists in this
-- project, so an expired order is lazily closed/reopened the same way
-- well water already lazily accrues: the first read of the current
-- order after closes_at has passed does the roll-over.

create table public.farm_vehicles (
  id              text primary key,
  name            text not null,
  emoji           text not null,
  cost_coins      bigint not null,
  cargo_capacity  integer not null,
  level_required  smallint not null
);
alter table public.farm_vehicles enable row level security;

-- First-draft numbers (tunable later): each tier's level requirement
-- sits a little past the existing content ceiling, so owning one is
-- itself a new goal, not just a coin sink.
insert into public.farm_vehicles (id, name, emoji, cost_coins, cargo_capacity, level_required) values
  ('saveiro',    'Saveiro',       '🛻', 5000,   50,  20),
  ('mini_truck', 'Mini-caminhão', '🚐', 25000,  200, 28),
  ('truck',      'Caminhão',      '🚛', 100000, 600, 35);

create table public.farm_owned_vehicles (
  user_id     uuid primary key references public.users (id) on delete cascade,
  vehicle_id  text not null references public.farm_vehicles (id),
  bought_at   timestamptz not null default now()
);
alter table public.farm_owned_vehicles enable row level security;

create table public.export_orders (
  id                 bigint generated always as identity primary key,
  country_name       text not null,
  crop_id            text not null references public.crop_types (id),
  target_quantity    integer not null check (target_quantity > 0),
  total_contributed  integer not null default 0,
  status             text not null default 'open' check (status in ('open', 'closed')),
  opened_at          timestamptz not null default now(),
  closes_at          timestamptz not null
);
alter table public.export_orders enable row level security;
create index export_orders_open_idx on public.export_orders (id desc) where status = 'open';

create table public.export_contributions (
  order_id        bigint not null references public.export_orders (id) on delete cascade,
  user_id         uuid not null references public.users (id) on delete cascade,
  quantity        integer not null check (quantity > 0),
  rewarded_coins  bigint not null,
  rewarded_xp     bigint not null,
  contributed_at  timestamptz not null default now(),
  primary key (order_id, user_id)
);
alter table public.export_contributions enable row level security;

create or replace function public.open_next_export_order()
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_crop_id text;
  v_target integer;
  v_countries constant text[] := array[
    'Japan', 'Germany', 'Canada', 'Brazil', 'Egypt', 'Norway', 'Australia', 'Mexico', 'South Korea', 'Italy'
  ];
begin
  select id into v_crop_id from public.crop_types order by random() limit 1;
  v_target := 300 + floor(random() * 1201)::integer;

  insert into public.export_orders (country_name, crop_id, target_quantity, closes_at)
  values (v_countries[floor(random() * array_length(v_countries, 1))::integer + 1], v_crop_id, v_target, now() + interval '2 hours');
end;
$$;
revoke all on function public.open_next_export_order() from public, anon, authenticated;

-- First order for a fresh database - every later rollover goes through
-- open_next_export_order() instead (called from
-- get_current_export_order and from contribute_to_export_order when an
-- order fills up early).
select public.open_next_export_order();

create or replace function public.get_current_export_order()
returns table (
  id bigint, country_name text, crop_id text, target_quantity integer,
  total_contributed integer, status text, opened_at timestamptz, closes_at timestamptz
)
language plpgsql security invoker set search_path = '' as $$
declare
  v_order public.export_orders;
begin
  select * into v_order from public.export_orders where status = 'open' order by id desc limit 1 for update;

  if v_order.id is null or v_order.closes_at <= now() then
    if v_order.id is not null then
      update public.export_orders set status = 'closed' where id = v_order.id;
    end if;
    perform public.open_next_export_order();
    select * into v_order from public.export_orders where status = 'open' order by id desc limit 1;
  end if;

  return query select v_order.id, v_order.country_name, v_order.crop_id, v_order.target_quantity,
    v_order.total_contributed, v_order.status, v_order.opened_at, v_order.closes_at;
end;
$$;
revoke all on function public.get_current_export_order() from public, anon, authenticated;

create or replace function public.buy_vehicle(p_user_id uuid, p_vehicle_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_vehicle public.farm_vehicles;
  v_owned public.farm_owned_vehicles;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_vehicle from public.farm_vehicles where id = p_vehicle_id;
  if v_vehicle.id is null then
    return query select false, 'unknown_vehicle'; return;
  end if;
  if v_farm.level < v_vehicle.level_required then
    return query select false, 'level_too_low'; return;
  end if;

  select * into v_owned from public.farm_owned_vehicles where user_id = p_user_id for update;
  if v_owned.user_id is not null and v_owned.vehicle_id = p_vehicle_id then
    return query select false, 'already_owned'; return;
  end if;
  if v_farm.coins < v_vehicle.cost_coins then
    return query select false, 'insufficient_coins'; return;
  end if;

  update public.farm_states set coins = coins - v_vehicle.cost_coins, updated_at = now() where user_id = p_user_id;

  -- Buying a higher tier replaces the lower one - no reason to own more
  -- than one vehicle at a time.
  insert into public.farm_owned_vehicles (user_id, vehicle_id)
  values (p_user_id, p_vehicle_id)
  on conflict (user_id) do update set vehicle_id = excluded.vehicle_id, bought_at = now();

  return query select true, 'ok';
end;
$$;
revoke all on function public.buy_vehicle(uuid, text) from public, anon, authenticated;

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

  select * into v_owned from public.farm_owned_vehicles where user_id = p_user_id;
  if v_owned.user_id is null then
    return query select false, 'no_vehicle', null::bigint, null::bigint, null::smallint; return;
  end if;
  select * into v_vehicle from public.farm_vehicles where id = v_owned.vehicle_id;

  select * into v_order from public.export_orders where status = 'open' order by id desc limit 1 for update;
  if v_order.id is null or v_order.closes_at <= now() then
    return query select false, 'no_active_order', null::bigint, null::bigint, null::smallint; return;
  end if;

  if exists (select 1 from public.export_contributions where order_id = v_order.id and user_id = p_user_id) then
    return query select false, 'already_contributed', null::bigint, null::bigint, null::smallint; return;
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
  values (v_order.id, p_user_id, p_quantity, v_coins, v_xp);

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
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_coins, v_xp, v_new_level;
end;
$$;
revoke all on function public.contribute_to_export_order(uuid, text, integer) from public, anon, authenticated;
