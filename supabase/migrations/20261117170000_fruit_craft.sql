-- Fruit Craft: same idea as the animal-product craft (farm_product_crafts/
-- start_product_craft/collect_product_craft/sell_crafted_product) but for
-- Orchard fruit instead of animal products. Reuses the exact same input
-- quantity (3) and payout multiplier (2x) so there's one craft economy
-- in the game, not two slightly different ones.

alter table public.tree_types add column crafted_product_name text;
alter table public.tree_types add column crafted_product_emoji text;

update public.tree_types set crafted_product_name = 'Apple Pie',          crafted_product_emoji = '🥧' where id = 'apple';
update public.tree_types set crafted_product_name = 'Orange Marmalade',   crafted_product_emoji = '🍯' where id = 'orange';
update public.tree_types set crafted_product_name = 'Coconut Milk',       crafted_product_emoji = '🥛' where id = 'coconut';

alter table public.tree_types alter column crafted_product_name set not null;
alter table public.tree_types alter column crafted_product_emoji set not null;

create table public.farm_fruit_crafts (
  user_id       uuid not null references public.users (id) on delete cascade,
  tree_type_id  text not null references public.tree_types (id),
  started_at    timestamptz not null,
  ready_at      timestamptz not null,
  primary key (user_id, tree_type_id)
);
alter table public.farm_fruit_crafts enable row level security;

create table public.farm_crafted_fruit_products (
  user_id       uuid not null references public.users (id) on delete cascade,
  tree_type_id  text not null references public.tree_types (id),
  quantity      integer not null default 0,
  primary key (user_id, tree_type_id)
);
alter table public.farm_crafted_fruit_products enable row level security;

create or replace function public.start_fruit_craft(p_user_id uuid, p_tree_type_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tree_type public.tree_types;
  v_existing public.farm_fruit_crafts;
  v_stock integer;
  v_needed constant integer := 3;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_tree_type from public.tree_types where id = p_tree_type_id;
  if v_tree_type.id is null then
    return query select false, 'unknown_tree'; return;
  end if;

  select * into v_existing from public.farm_fruit_crafts
  where user_id = p_user_id and tree_type_id = p_tree_type_id for update;
  if v_existing.user_id is not null then
    if v_existing.ready_at <= now() then
      return query select false, 'ready_to_collect'; return;
    end if;
    return query select false, 'already_crafting'; return;
  end if;

  select quantity into v_stock from public.farm_fruit_stock
  where user_id = p_user_id and tree_type_id = p_tree_type_id for update;
  if coalesce(v_stock, 0) < v_needed then
    return query select false, 'insufficient_fruit'; return;
  end if;

  update public.farm_fruit_stock set quantity = quantity - v_needed
  where user_id = p_user_id and tree_type_id = p_tree_type_id;

  insert into public.farm_fruit_crafts (user_id, tree_type_id, started_at, ready_at)
  values (p_user_id, p_tree_type_id, now(), now() + (v_tree_type.regrow_seconds || ' seconds')::interval);

  return query select true, 'ok';
end;
$$;
revoke all on function public.start_fruit_craft(uuid, text) from public, anon, authenticated;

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
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'craft_collect');

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_fruit_craft(uuid, text) from public, anon, authenticated;

create or replace function public.sell_crafted_fruit_product(p_user_id uuid, p_tree_type_id text, p_quantity integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tree_type public.tree_types;
  v_stock public.farm_crafted_fruit_products;
  v_reward bigint;
  v_input_quantity constant integer := 3;
  v_payout_multiplier constant integer := 2;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity', null::bigint; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_tree_type from public.tree_types where id = p_tree_type_id;
  if v_tree_type.id is null then
    return query select false, 'unknown_tree', null::bigint; return;
  end if;

  select * into v_stock from public.farm_crafted_fruit_products
  where user_id = p_user_id and tree_type_id = p_tree_type_id for update;
  if coalesce(v_stock.quantity, 0) < p_quantity then
    return query select false, 'insufficient_crafted_product', null::bigint; return;
  end if;

  v_reward := v_tree_type.fruit_sell_coins * v_input_quantity * v_payout_multiplier * p_quantity;

  update public.farm_crafted_fruit_products set quantity = quantity - p_quantity
  where user_id = p_user_id and tree_type_id = p_tree_type_id;

  update public.farm_states set coins = public.farm_states.coins + v_reward, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_reward;
end;
$$;
revoke all on function public.sell_crafted_fruit_product(uuid, text, integer) from public, anon, authenticated;
