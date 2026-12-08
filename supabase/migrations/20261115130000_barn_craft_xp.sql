-- Barn and Craft gave zero xp, so a player who never farms crops could
-- never level up to unlock better animals. Both now grant xp on
-- collection, same as harvest_tile - the moment the product/item leaves
-- the production slot, regardless of what the player does with it after
-- (sell, keep, or craft further).

alter table public.animal_types add column xp_reward integer not null default 0;

-- Scaled on the same curve as crop_types.xp_reward at a matching
-- level_required bracket (see the crop_types seed in
-- 20261113192637_farm_schema.sql), so leveling from animals feels the
-- same pace as leveling from crops.
update public.animal_types set xp_reward = 6  where id = 'chicken'; -- level 1,  like wheat/carrot
update public.animal_types set xp_reward = 16 where id = 'sheep';   -- level 3,  like corn
update public.animal_types set xp_reward = 35 where id = 'pig';     -- level 6,  like lettuce
update public.animal_types set xp_reward = 50 where id = 'cow';     -- level 10, like pumpkin
update public.animal_types set xp_reward = 70 where id = 'horse';   -- level 15, like grape

alter table public.animal_types alter column xp_reward drop default;

drop function if exists public.collect_animal(uuid, bigint, boolean);

create or replace function public.collect_animal(p_user_id uuid, p_animal_id bigint, p_keep boolean default false)
returns table (ok boolean, reason text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_animal.ready_at is null or v_animal.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  update public.farm_animals set fed_at = null, ready_at = null where id = p_animal_id;

  -- Same xp curve as harvest_tile: level N needs level*10000 xp to reach N+1.
  v_new_xp := v_farm.xp + v_animal_type.xp_reward;
  v_new_level := v_farm.level;
  while v_new_xp >= (v_new_level * 10000) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states set xp = v_new_xp, level = v_new_level, updated_at = now() where user_id = p_user_id;

  if p_keep then
    insert into public.farm_animal_products (user_id, animal_type_id, quantity)
    values (p_user_id, v_animal.animal_type_id, 1)
    on conflict on constraint farm_animal_products_pkey
    do update set quantity = public.farm_animal_products.quantity + 1;
    return query select true, 'kept', v_farm.coins, v_new_xp, v_new_level; return;
  end if;

  -- `coins` alone is ambiguous here (this function's own `coins` output
  -- column vs. farm_states.coins) - qualify the table side explicitly.
  update public.farm_states set coins = public.farm_states.coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;
  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint, boolean) from public, anon, authenticated;

drop function if exists public.collect_product_craft(uuid, text);

create or replace function public.collect_product_craft(p_user_id uuid, p_animal_type_id text)
returns table (ok boolean, reason text, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_craft public.farm_product_crafts;
  v_animal_type public.animal_types;
  v_new_xp bigint;
  v_new_level smallint;
  v_input_quantity constant integer := 3;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::smallint; return;
  end if;

  select * into v_craft from public.farm_product_crafts
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if v_craft.user_id is null then
    return query select false, 'no_craft_in_progress', null::bigint, null::smallint; return;
  end if;
  if v_craft.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::smallint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;

  delete from public.farm_product_crafts where user_id = p_user_id and animal_type_id = p_animal_type_id;

  insert into public.farm_crafted_products (user_id, animal_type_id, quantity)
  values (p_user_id, p_animal_type_id, 1)
  on conflict on constraint farm_crafted_products_pkey
  do update set quantity = public.farm_crafted_products.quantity + 1;

  -- Craft consumes v_input_quantity units of product at once, so it's
  -- worth that many collections' worth of xp (mirrors sell_crafted_product's
  -- own use of the same input-quantity multiplier for coins).
  v_new_xp := v_farm.xp + (v_animal_type.xp_reward * v_input_quantity);
  v_new_level := v_farm.level;
  while v_new_xp >= (v_new_level * 10000) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states set xp = v_new_xp, level = v_new_level, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_product_craft(uuid, text) from public, anon, authenticated;
