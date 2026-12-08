-- Lets a player keep an animal's product (egg, wool, ...) instead of
-- always auto-selling it, and spend stored products + coins on a
-- universal "Premium Feed" that halves an animal's next wait instead of
-- just restarting the normal cycle.

create table public.farm_animal_products (
  user_id        uuid not null references public.users (id) on delete cascade,
  animal_type_id text not null references public.animal_types (id),
  quantity       integer not null default 0,
  primary key (user_id, animal_type_id)
);
alter table public.farm_animal_products enable row level security;

alter table public.feed_types add column animal_products_required smallint not null default 0;

insert into public.feed_types (id, name, craft_cost_coins, craft_seconds, output_amount, animal_products_required) values
  ('premium', 'Premium Feed', 150, 0, 1, 3);

-- collect_animal gains p_keep: sell (default, unchanged behavior) or
-- store the product instead of crediting coins.
drop function if exists public.collect_animal(uuid, bigint);

create or replace function public.collect_animal(p_user_id uuid, p_animal_id bigint, p_keep boolean default false)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found', null::bigint; return;
  end if;
  if v_animal.ready_at is null or v_animal.ready_at > now() then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  update public.farm_animals set fed_at = null, ready_at = null where id = p_animal_id;

  if p_keep then
    insert into public.farm_animal_products (user_id, animal_type_id, quantity)
    values (p_user_id, v_animal.animal_type_id, 1)
    on conflict on constraint farm_animal_products_pkey
    do update set quantity = public.farm_animal_products.quantity + 1;
    return query select true, 'kept', v_farm.coins; return;
  end if;

  -- `coins` alone is ambiguous here (this function's own `coins` output
  -- column vs. farm_states.coins) - qualify the table side explicitly.
  update public.farm_states set coins = public.farm_states.coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;
  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint, boolean) from public, anon, authenticated;

-- craft_feed: if the recipe needs animal products (only "premium" does,
-- for now), spend them from whichever stored product types the player
-- has, highest quantity first - the recipe doesn't care which animal
-- they came from.
create or replace function public.craft_feed(p_user_id uuid, p_feed_type_id text, p_quantity integer)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_feed_type public.feed_types;
  v_cost bigint;
  v_products_needed integer;
  v_product_row public.farm_animal_products;
  v_take integer;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity'; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_feed_type from public.feed_types where id = p_feed_type_id;
  if v_feed_type.id is null then
    return query select false, 'unknown_feed_type'; return;
  end if;

  v_cost := v_feed_type.craft_cost_coins * p_quantity;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins'; return;
  end if;

  v_products_needed := v_feed_type.animal_products_required * p_quantity;
  if v_products_needed > 0 then
    if (select coalesce(sum(quantity), 0) from public.farm_animal_products where user_id = p_user_id) < v_products_needed then
      return query select false, 'insufficient_animal_products'; return;
    end if;

    for v_product_row in
      select * from public.farm_animal_products
      where user_id = p_user_id and quantity > 0
      order by quantity desc
      for update
    loop
      exit when v_products_needed <= 0;
      v_take := least(v_product_row.quantity, v_products_needed);
      update public.farm_animal_products set quantity = quantity - v_take
      where user_id = p_user_id and animal_type_id = v_product_row.animal_type_id;
      v_products_needed := v_products_needed - v_take;
    end loop;
  end if;

  update public.farm_states set coins = coins - v_cost, updated_at = now() where user_id = p_user_id;

  insert into public.farm_feed_stock (user_id, feed_type_id, quantity)
  values (p_user_id, p_feed_type_id, v_feed_type.output_amount * p_quantity)
  on conflict (user_id, feed_type_id) do update set quantity = public.farm_feed_stock.quantity + excluded.quantity;

  return query select true, 'ok';
end;
$$;
revoke all on function public.craft_feed(uuid, text, integer) from public, anon, authenticated;

-- feed_animal gains p_use_premium: spends 1 Premium Feed instead of the
-- animal's normal feed, halving the wait instead of just restarting it.
drop function if exists public.feed_animal(uuid, bigint);

create or replace function public.feed_animal(p_user_id uuid, p_animal_id bigint, p_use_premium boolean default false)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
  v_stock public.farm_feed_stock;
  v_cooldown_seconds integer;
begin
  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found'; return;
  end if;
  if v_animal.fed_at is not null then
    return query select false, 'already_fed'; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;

  if p_use_premium then
    select * into v_stock from public.farm_feed_stock where user_id = p_user_id and feed_type_id = 'premium' for update;
    if v_stock.user_id is null or v_stock.quantity < 1 then
      return query select false, 'insufficient_feed'; return;
    end if;
    update public.farm_feed_stock set quantity = quantity - 1 where user_id = p_user_id and feed_type_id = 'premium';
    v_cooldown_seconds := greatest(1, v_animal_type.cooldown_seconds / 2);
  else
    select * into v_stock from public.farm_feed_stock where user_id = p_user_id and feed_type_id = v_animal_type.feed_type_id for update;
    if v_stock.user_id is null or v_stock.quantity < v_animal_type.feed_amount_per_cycle then
      return query select false, 'insufficient_feed'; return;
    end if;
    update public.farm_feed_stock
    set quantity = quantity - v_animal_type.feed_amount_per_cycle
    where user_id = p_user_id and feed_type_id = v_animal_type.feed_type_id;
    v_cooldown_seconds := v_animal_type.cooldown_seconds;
  end if;

  update public.farm_animals
  set fed_at = now(), ready_at = now() + (v_cooldown_seconds * interval '1 second')
  where id = p_animal_id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.feed_animal(uuid, bigint, boolean) from public, anon, authenticated;
