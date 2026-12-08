-- Adds "fruit" (raw, farm_fruit_stock) and "crafted_fruit_product"
-- (farm_crafted_fruit_products) as 2 more tradeable Market item kinds,
-- following the exact same kind-branch pattern "water" used in
-- 20261116100000_market_water.sql. Neither has a quality dimension.

alter table public.market_offers drop constraint market_offers_give_item_kind_check;
alter table public.market_offers add constraint market_offers_give_item_kind_check
  check (give_item_kind in ('crop', 'animal_product', 'crafted_product', 'feed', 'coins', 'water', 'fruit', 'crafted_fruit_product'));

alter table public.market_offers drop constraint market_offers_want_item_kind_check;
alter table public.market_offers add constraint market_offers_want_item_kind_check
  check (want_item_kind in ('crop', 'animal_product', 'crafted_product', 'feed', 'coins', 'water', 'fruit', 'crafted_fruit_product'));

create or replace function public.market_add_item(p_user_id uuid, p_kind text, p_item_id text, p_quality text, p_quantity integer)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_kind = 'coins' then
    update public.farm_states set coins = coins + p_quantity, updated_at = now() where user_id = p_user_id;
  elsif p_kind = 'water' then
    update public.farm_states
    set water_amount = least(water_capacity, water_amount + p_quantity), updated_at = now()
    where user_id = p_user_id;
  elsif p_kind = 'crop' then
    insert into public.farm_silo (user_id, crop_id, quality, quantity)
    values (p_user_id, p_item_id, p_quality, p_quantity)
    on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + p_quantity;
  elsif p_kind = 'animal_product' then
    insert into public.farm_animal_products (user_id, animal_type_id, quantity)
    values (p_user_id, p_item_id, p_quantity)
    on conflict on constraint farm_animal_products_pkey do update set quantity = public.farm_animal_products.quantity + p_quantity;
  elsif p_kind = 'crafted_product' then
    insert into public.farm_crafted_products (user_id, animal_type_id, quantity)
    values (p_user_id, p_item_id, p_quantity)
    on conflict on constraint farm_crafted_products_pkey do update set quantity = public.farm_crafted_products.quantity + p_quantity;
  elsif p_kind = 'feed' then
    insert into public.farm_feed_stock (user_id, feed_type_id, quantity)
    values (p_user_id, p_item_id, p_quantity)
    on conflict (user_id, feed_type_id) do update set quantity = public.farm_feed_stock.quantity + p_quantity;
  elsif p_kind = 'fruit' then
    insert into public.farm_fruit_stock (user_id, tree_type_id, quantity)
    values (p_user_id, p_item_id, p_quantity)
    on conflict (user_id, tree_type_id) do update set quantity = public.farm_fruit_stock.quantity + p_quantity;
  elsif p_kind = 'crafted_fruit_product' then
    insert into public.farm_crafted_fruit_products (user_id, tree_type_id, quantity)
    values (p_user_id, p_item_id, p_quantity)
    on conflict on constraint farm_crafted_fruit_products_pkey do update set quantity = public.farm_crafted_fruit_products.quantity + p_quantity;
  end if;
end;
$$;
revoke all on function public.market_add_item(uuid, text, text, text, integer) from public, anon, authenticated;

create or replace function public.market_try_remove_item(p_user_id uuid, p_kind text, p_item_id text, p_quality text, p_quantity integer)
returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  v_current integer;
begin
  if p_kind = 'coins' then
    select coins into v_current from public.farm_states where user_id = p_user_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_states set coins = coins - p_quantity, updated_at = now() where user_id = p_user_id;
    return true;
  elsif p_kind = 'water' then
    select water_amount into v_current from public.farm_states where user_id = p_user_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_states set water_amount = water_amount - p_quantity, updated_at = now() where user_id = p_user_id;
    return true;
  elsif p_kind = 'crop' then
    select quantity into v_current from public.farm_silo
    where user_id = p_user_id and crop_id = p_item_id and quality = p_quality for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_silo set quantity = quantity - p_quantity
    where user_id = p_user_id and crop_id = p_item_id and quality = p_quality;
    return true;
  elsif p_kind = 'animal_product' then
    select quantity into v_current from public.farm_animal_products
    where user_id = p_user_id and animal_type_id = p_item_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_animal_products set quantity = quantity - p_quantity
    where user_id = p_user_id and animal_type_id = p_item_id;
    return true;
  elsif p_kind = 'crafted_product' then
    select quantity into v_current from public.farm_crafted_products
    where user_id = p_user_id and animal_type_id = p_item_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_crafted_products set quantity = quantity - p_quantity
    where user_id = p_user_id and animal_type_id = p_item_id;
    return true;
  elsif p_kind = 'feed' then
    select quantity into v_current from public.farm_feed_stock
    where user_id = p_user_id and feed_type_id = p_item_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_feed_stock set quantity = quantity - p_quantity
    where user_id = p_user_id and feed_type_id = p_item_id;
    return true;
  elsif p_kind = 'fruit' then
    select quantity into v_current from public.farm_fruit_stock
    where user_id = p_user_id and tree_type_id = p_item_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_fruit_stock set quantity = quantity - p_quantity
    where user_id = p_user_id and tree_type_id = p_item_id;
    return true;
  elsif p_kind = 'crafted_fruit_product' then
    select quantity into v_current from public.farm_crafted_fruit_products
    where user_id = p_user_id and tree_type_id = p_item_id for update;
    if coalesce(v_current, 0) < p_quantity then return false; end if;
    update public.farm_crafted_fruit_products set quantity = quantity - p_quantity
    where user_id = p_user_id and tree_type_id = p_item_id;
    return true;
  end if;
  return false;
end;
$$;
revoke all on function public.market_try_remove_item(uuid, text, text, text, integer) from public, anon, authenticated;
