-- Craft: convert 3 stored units of one animal product into coins over
-- time, worth more than selling them instantly via collect_animal. One
-- slot per animal type - reuses that animal's own cooldown_seconds as the
-- craft duration and product_sell_coins for payout scaling, so no new
-- catalog table or balance numbers to maintain separately.

create table public.farm_product_crafts (
  user_id        uuid not null references public.users(id) on delete cascade,
  animal_type_id text not null references public.animal_types(id),
  started_at     timestamptz not null,
  ready_at       timestamptz not null,
  primary key (user_id, animal_type_id)
);
alter table public.farm_product_crafts enable row level security;

create or replace function public.start_product_craft(p_user_id uuid, p_animal_type_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal_type public.animal_types;
  v_existing public.farm_product_crafts;
  v_stock integer;
  v_needed constant integer := 3;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;
  if v_animal_type.id is null then
    return query select false, 'unknown_animal_type'; return;
  end if;

  select * into v_existing from public.farm_product_crafts
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if v_existing.user_id is not null then
    if v_existing.ready_at <= now() then
      return query select false, 'ready_to_collect'; return;
    end if;
    return query select false, 'already_crafting'; return;
  end if;

  select quantity into v_stock from public.farm_animal_products
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if coalesce(v_stock, 0) < v_needed then
    return query select false, 'insufficient_product'; return;
  end if;

  update public.farm_animal_products set quantity = quantity - v_needed
  where user_id = p_user_id and animal_type_id = p_animal_type_id;

  insert into public.farm_product_crafts (user_id, animal_type_id, started_at, ready_at)
  values (p_user_id, p_animal_type_id, now(), now() + (v_animal_type.cooldown_seconds || ' seconds')::interval);

  return query select true, 'ok';
end;
$$;
revoke all on function public.start_product_craft(uuid, text) from public, anon, authenticated;

create or replace function public.collect_product_craft(p_user_id uuid, p_animal_type_id text)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_craft public.farm_product_crafts;
  v_animal_type public.animal_types;
  v_reward bigint;
  v_needed constant integer := 3;
begin
  select * into v_craft from public.farm_product_crafts
  where user_id = p_user_id and animal_type_id = p_animal_type_id for update;
  if v_craft.user_id is null then
    return query select false, 'no_craft_in_progress', null::bigint; return;
  end if;
  if v_craft.ready_at > now() then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = p_animal_type_id;
  v_reward := v_animal_type.product_sell_coins * v_needed * 2;

  delete from public.farm_product_crafts where user_id = p_user_id and animal_type_id = p_animal_type_id;

  -- `coins` alone would be ambiguous here (this function's own `coins`
  -- output column vs. farm_states.coins) - qualify the table side.
  update public.farm_states set coins = public.farm_states.coins + v_reward, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_reward;
end;
$$;
revoke all on function public.collect_product_craft(uuid, text) from public, anon, authenticated;
