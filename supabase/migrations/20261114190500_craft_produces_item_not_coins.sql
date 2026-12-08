-- Crafting 3 animal products just paid out coins directly on collect,
-- which read as "3 eggs disappear, nothing comes back but a number" -
-- not what crafting is supposed to feel like. Collecting now yields an
-- actual processed item (Omelette, Cheese Wheel, ...) that sits in its
-- own inventory until the player explicitly sells it - same total
-- payout as before, just represented as a real item in between.

alter table public.animal_types add column crafted_product_name text;
alter table public.animal_types add column crafted_product_emoji text;

update public.animal_types set crafted_product_name = 'Omelette',        crafted_product_emoji = '🍳' where id = 'chicken';
update public.animal_types set crafted_product_name = 'Sweater',         crafted_product_emoji = '🧥' where id = 'sheep';
update public.animal_types set crafted_product_name = 'Truffle Oil',     crafted_product_emoji = '🫙' where id = 'pig';
update public.animal_types set crafted_product_name = 'Cheese Wheel',    crafted_product_emoji = '🧀' where id = 'cow';
update public.animal_types set crafted_product_name = 'Lucky Horseshoe', crafted_product_emoji = '🍀' where id = 'horse';

alter table public.animal_types alter column crafted_product_name set not null;
alter table public.animal_types alter column crafted_product_emoji set not null;

create table public.farm_crafted_products (
  user_id        uuid not null references public.users (id) on delete cascade,
  animal_type_id text not null references public.animal_types (id),
  quantity       integer not null default 0,
  primary key (user_id, animal_type_id)
);
alter table public.farm_crafted_products enable row level security;

drop function if exists public.collect_product_craft(uuid, text);

create or replace function public.collect_product_craft(p_user_id uuid, p_animal_type_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_craft public.farm_product_crafts;
begin
  select * into v_craft from public.farm_product_crafts
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if v_craft.user_id is null then
    return query select false, 'no_craft_in_progress'; return;
  end if;
  if v_craft.ready_at > now() then
    return query select false, 'not_ready'; return;
  end if;

  delete from public.farm_product_crafts where user_id = p_user_id and animal_type_id = p_animal_type_id;

  insert into public.farm_crafted_products (user_id, animal_type_id, quantity)
  values (p_user_id, p_animal_type_id, 1)
  on conflict on constraint farm_crafted_products_pkey
  do update set quantity = public.farm_crafted_products.quantity + 1;

  return query select true, 'ok';
end;
$$;
revoke all on function public.collect_product_craft(uuid, text) from public, anon, authenticated;

create or replace function public.sell_crafted_product(p_user_id uuid, p_animal_type_id text, p_quantity integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal_type public.animal_types;
  v_stock public.farm_crafted_products;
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

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;
  if v_animal_type.id is null then
    return query select false, 'unknown_animal_type', null::bigint; return;
  end if;

  select * into v_stock from public.farm_crafted_products
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if coalesce(v_stock.quantity, 0) < p_quantity then
    return query select false, 'insufficient_crafted_product', null::bigint; return;
  end if;

  v_reward := v_animal_type.product_sell_coins * v_input_quantity * v_payout_multiplier * p_quantity;

  update public.farm_crafted_products set quantity = quantity - p_quantity
  where user_id = p_user_id and animal_type_id = p_animal_type_id;

  update public.farm_states set coins = public.farm_states.coins + v_reward, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_reward;
end;
$$;
revoke all on function public.sell_crafted_product(uuid, text, integer) from public, anon, authenticated;
