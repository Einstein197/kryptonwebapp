-- Player-to-player market: offer an item for another item (or coins),
-- the offered side is escrowed (removed from inventory) the instant the
-- offer is created - so a player can never promise an item they've
-- already spent - and refunded in full if the offer is cancelled.
-- Accepting atomically swaps both sides.

create table public.market_offers (
  id              bigint generated always as identity primary key,
  offerer_id      uuid not null references public.users (id) on delete cascade,
  give_item_kind  text not null check (give_item_kind in ('crop', 'animal_product', 'crafted_product', 'feed', 'coins')),
  give_item_id    text,
  give_quality    text,
  give_quantity   integer not null check (give_quantity > 0),
  want_item_kind  text not null check (want_item_kind in ('crop', 'animal_product', 'crafted_product', 'feed', 'coins')),
  want_item_id    text,
  want_quality    text,
  want_quantity   integer not null check (want_quantity > 0),
  status          text not null default 'open' check (status in ('open', 'cancelled', 'fulfilled')),
  created_at      timestamptz not null default now(),
  fulfilled_by    uuid references public.users (id),
  fulfilled_at    timestamptz
);
alter table public.market_offers enable row level security;
create index market_offers_open_idx on public.market_offers (created_at desc) where status = 'open';

-- Shared add/remove helpers so create/cancel/accept don't each duplicate
-- the per-table upsert/decrement logic for all 5 item kinds.

create or replace function public.market_add_item(p_user_id uuid, p_kind text, p_item_id text, p_quality text, p_quantity integer)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_kind = 'coins' then
    update public.farm_states set coins = coins + p_quantity, updated_at = now() where user_id = p_user_id;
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
  end if;
  return false;
end;
$$;
revoke all on function public.market_try_remove_item(uuid, text, text, text, integer) from public, anon, authenticated;

create or replace function public.create_market_offer(
  p_user_id uuid,
  p_give_item_kind text, p_give_item_id text, p_give_quality text, p_give_quantity integer,
  p_want_item_kind text, p_want_item_id text, p_want_quality text, p_want_quantity integer
)
returns table (ok boolean, reason text, offer_id bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_removed boolean;
  v_new_offer_id bigint;
  v_open_count integer;
  v_max_open_offers constant integer := 5;
begin
  if p_give_quantity <= 0 or p_want_quantity <= 0 then
    return query select false, 'invalid_quantity', null::bigint; return;
  end if;
  if p_give_item_kind = p_want_item_kind
     and p_give_item_id is not distinct from p_want_item_id
     and p_give_quality is not distinct from p_want_quality then
    return query select false, 'cannot_trade_same_item', null::bigint; return;
  end if;

  select count(*) into v_open_count from public.market_offers where offerer_id = p_user_id and status = 'open';
  if v_open_count >= v_max_open_offers then
    return query select false, 'too_many_open_offers', null::bigint; return;
  end if;

  v_removed := public.market_try_remove_item(p_user_id, p_give_item_kind, p_give_item_id, p_give_quality, p_give_quantity);
  if not v_removed then
    return query select false, 'insufficient_item', null::bigint; return;
  end if;

  insert into public.market_offers
    (offerer_id, give_item_kind, give_item_id, give_quality, give_quantity, want_item_kind, want_item_id, want_quality, want_quantity)
  values
    (p_user_id, p_give_item_kind, p_give_item_id, p_give_quality, p_give_quantity, p_want_item_kind, p_want_item_id, p_want_quality, p_want_quantity)
  returning id into v_new_offer_id;

  return query select true, 'ok', v_new_offer_id;
end;
$$;
revoke all on function public.create_market_offer(uuid, text, text, text, integer, text, text, text, integer) from public, anon, authenticated;

create or replace function public.cancel_market_offer(p_user_id uuid, p_offer_id bigint)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_offer public.market_offers;
begin
  select * into v_offer from public.market_offers where id = p_offer_id for update;
  if v_offer.id is null then
    return query select false, 'offer_not_found'; return;
  end if;
  if v_offer.offerer_id <> p_user_id then
    return query select false, 'not_your_offer'; return;
  end if;
  if v_offer.status <> 'open' then
    return query select false, 'offer_not_open'; return;
  end if;

  perform public.market_add_item(p_user_id, v_offer.give_item_kind, v_offer.give_item_id, v_offer.give_quality, v_offer.give_quantity);
  update public.market_offers set status = 'cancelled' where id = p_offer_id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.cancel_market_offer(uuid, bigint) from public, anon, authenticated;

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

  update public.market_offers set status = 'fulfilled', fulfilled_by = p_user_id, fulfilled_at = now() where id = p_offer_id;

  return query select true, 'ok';
end;
$$;
revoke all on function public.accept_market_offer(uuid, bigint) from public, anon, authenticated;
