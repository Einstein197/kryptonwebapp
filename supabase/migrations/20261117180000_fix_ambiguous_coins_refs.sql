-- Both sell_fruit and claim_battle_pass_tier declare a `coins` column in
-- their own `returns table (...)`, which makes a bare `coins` reference
-- inside their body's `update public.farm_states set coins = coins + ...`
-- ambiguous (this exact bug class was already found and fixed in
-- sell_crops/sell_crafted_product/collect_product_craft/collect_animal -
-- see their migrations - but these two slipped through). Every real
-- call to either function (past the early farm_not_found/no-op guards)
-- has been failing with a 42702 "column reference is ambiguous" error -
-- Fruit Stock's "Sell all" and claiming a Battle Pass tier reward were
-- both completely broken in production.

create or replace function public.sell_fruit(p_user_id uuid, p_tree_type_id text, p_quantity integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_stock public.farm_fruit_stock;
  v_tree_type public.tree_types;
  v_total bigint;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity', null::bigint; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_stock from public.farm_fruit_stock where user_id = p_user_id and tree_type_id = p_tree_type_id for update;
  if v_stock.user_id is null or v_stock.quantity < p_quantity then
    return query select false, 'insufficient_stock', null::bigint; return;
  end if;

  select * into v_tree_type from public.tree_types where id = p_tree_type_id;
  v_total := v_tree_type.fruit_sell_coins * p_quantity;

  update public.farm_fruit_stock set quantity = quantity - p_quantity where user_id = p_user_id and tree_type_id = p_tree_type_id;
  update public.farm_states set coins = public.farm_states.coins + v_total, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_total;
end;
$$;
revoke all on function public.sell_fruit(uuid, text, integer) from public, anon, authenticated;

create or replace function public.claim_battle_pass_tier(p_user_id uuid, p_tier integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tier public.battle_pass_tiers;
  v_claim public.farm_battle_pass_claims;
  v_is_subscribed boolean;
  v_reward bigint := 0;
  v_claimed_something boolean := false;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_tier from public.battle_pass_tiers where tier = p_tier;
  if v_tier.tier is null then
    return query select false, 'unknown_tier', null::bigint; return;
  end if;

  if v_farm.battle_pass_xp < v_tier.xp_required then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  v_is_subscribed := public.is_battle_pass_active(p_user_id);

  select * into v_claim from public.farm_battle_pass_claims where user_id = p_user_id and tier = p_tier for update;
  if v_claim.user_id is null then
    insert into public.farm_battle_pass_claims (user_id, tier) values (p_user_id, p_tier);
    v_claim.claimed_free := false;
    v_claim.claimed_premium := false;
  end if;

  if not v_claim.claimed_free then
    v_reward := v_reward + v_tier.free_reward_coins;
    v_claimed_something := true;
    update public.farm_battle_pass_claims set claimed_free = true where user_id = p_user_id and tier = p_tier;
  end if;

  if v_is_subscribed and not v_claim.claimed_premium then
    v_reward := v_reward + v_tier.premium_reward_coins;
    v_claimed_something := true;
    update public.farm_battle_pass_claims set claimed_premium = true where user_id = p_user_id and tier = p_tier;
  end if;

  if not v_claimed_something then
    return query select false, 'already_claimed', null::bigint; return;
  end if;

  update public.farm_states set coins = public.farm_states.coins + v_reward, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_reward;
end;
$$;
revoke all on function public.claim_battle_pass_tier(uuid, integer) from public, anon, authenticated;
