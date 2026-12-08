-- Without a cooldown, a player could just spam the cheapest vehicle in
-- small deliveries as fast as a bigger one - there was no reason to
-- ever buy a pricier truck. Each delivery now puts that player's
-- vehicle on a cooldown scaled to its tier, so a bigger vehicle's
-- larger cargo per trip actually translates into better throughput.

alter table public.farm_vehicles add column cooldown_seconds integer not null default 0;
update public.farm_vehicles set cooldown_seconds = 300 where id = 'saveiro';
update public.farm_vehicles set cooldown_seconds = 450 where id = 'mini_truck';
update public.farm_vehicles set cooldown_seconds = 600 where id = 'truck';

alter table public.farm_owned_vehicles add column last_contributed_at timestamptz;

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
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_coins, v_xp, v_new_level;
end;
$$;
revoke all on function public.contribute_to_export_order(uuid, text, integer) from public, anon, authenticated;
