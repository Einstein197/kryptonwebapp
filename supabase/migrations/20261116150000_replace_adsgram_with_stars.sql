-- AdsGram rejected the app again and support is unresponsive - every
-- placement that used to require watching an ad now charges Telegram
-- Stars instead (one-time, not a subscription), through the same
-- webhook Part B's Battle Pass already uses. The Stars payment itself
-- is the proof - no more "pending row" correlation dance, no more
-- daily caps/abuse-rate-limiting (a real charge can't be farmed the way
-- a free ad-watch loop could).

create or replace function public.redeem_stars_purchase(p_user_id uuid, p_action text, p_payload jsonb)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_animal public.farm_animals;
  v_craft public.farm_product_crafts;
  v_target text;
  v_kind text;
  v_claim_ok boolean;
  v_claim_reason text;
  v_coins integer;
begin
  if p_action = 'buy_coins' then
    v_coins := (p_payload->>'coins')::integer;
    update public.farm_states set coins = coins + v_coins, updated_at = now() where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'refill_water' then
    update public.farm_states set water_amount = water_capacity, updated_at = now() where user_id = p_user_id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'revive_tile' then
    select * into v_tile from public.farm_tiles
    where user_id = p_user_id and tile_index = (p_payload->>'tileIndex')::smallint
    for update;
    if v_tile.id is null or v_tile.crop_id is null then
      return query select false, 'tile_not_found'; return;
    end if;
    update public.farm_tiles set planted_at = now(), watered_at = now() where id = v_tile.id;
    return query select true, 'ok'; return;
  end if;

  if p_action = 'instant_finish' then
    v_target := coalesce(p_payload->>'target', 'tile');

    if v_target = 'tile' then
      select * into v_tile from public.farm_tiles
      where user_id = p_user_id and tile_index = (p_payload->>'tileIndex')::smallint
      for update;
      if v_tile.id is null or v_tile.crop_id is null then
        return query select false, 'tile_not_found'; return;
      end if;
      select * into v_crop from public.crop_types where id = v_tile.crop_id;
      update public.farm_tiles
      set planted_at = now() - ((v_crop.grow_seconds + 1) * interval '1 second'),
          watered_at = coalesce(watered_at, now())
      where id = v_tile.id;
      return query select true, 'ok'; return;
    end if;

    if v_target = 'animal' then
      select * into v_animal from public.farm_animals
      where id = (p_payload->>'animalId')::bigint and user_id = p_user_id
      for update;
      if v_animal.id is null then
        return query select false, 'animal_not_found'; return;
      end if;
      if v_animal.fed_at is null or v_animal.ready_at is null then
        return query select false, 'animal_not_eligible'; return;
      end if;
      update public.farm_animals set ready_at = now() where id = v_animal.id;
      return query select true, 'ok'; return;
    end if;

    if v_target = 'craft' then
      select * into v_craft from public.farm_product_crafts
      where user_id = p_user_id and animal_type_id = (p_payload->>'animalTypeId')
      for update;
      if v_craft.user_id is null then
        return query select false, 'craft_not_found'; return;
      end if;
      update public.farm_product_crafts set ready_at = now()
      where user_id = v_craft.user_id and animal_type_id = v_craft.animal_type_id;
      return query select true, 'ok'; return;
    end if;

    return query select false, 'unknown_target'; return;
  end if;

  if p_action = 'double_claim_reward' then
    v_kind := p_payload->>'kind';

    if v_kind = 'daily_challenge' then
      select c.ok, c.reason into v_claim_ok, v_claim_reason
      from public.claim_daily_challenge(p_user_id, p_payload->>'challengeId', 2) c;
      return query select v_claim_ok, v_claim_reason; return;
    end if;

    if v_kind = 'milestone' then
      select c.ok, c.reason into v_claim_ok, v_claim_reason
      from public.claim_milestone(p_user_id, p_payload->>'milestoneId', 2) c;
      return query select v_claim_ok, v_claim_reason; return;
    end if;

    return query select false, 'unknown_kind'; return;
  end if;

  return query select false, 'unknown_action';
end;
$$;
revoke all on function public.redeem_stars_purchase(uuid, text, jsonb) from public, anon, authenticated;

drop function if exists public.grant_farm_ad_reward(bigint, text);
drop table if exists public.pending_ad_rewards;

-- The "Watch 3 Earn ads" daily challenge has no equivalent free action
-- anymore (earn_coins is now a paid buy_coins purchase, not something
-- that belongs in a free daily task) - repoints the same row at a new
-- free action instead of deleting it, so existing FK references
-- (farm_daily_challenge_progress.challenge_id) don't need migrating.
update public.daily_challenge_types
set name = 'Sell 10 items', emoji = '🧺', target_type = 'sell_crop', target_value = 10
where id = 'watch_3_ads';

create or replace function public.sell_crops(p_user_id uuid, p_crop_id text, p_quality text, p_quantity integer)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_stock public.farm_silo;
  v_crop public.crop_types;
  v_multiplier numeric;
  v_total bigint;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity', null::bigint; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_stock from public.farm_silo where user_id = p_user_id and crop_id = p_crop_id and quality = p_quality for update;
  if v_stock.user_id is null or v_stock.quantity < p_quantity then
    return query select false, 'insufficient_stock', null::bigint; return;
  end if;

  select * into v_crop from public.crop_types where id = p_crop_id;

  v_multiplier := case p_quality
    when 'normal' then 1
    when 'good' then 1.1
    when 'excellent' then 1.25
    when 'golden' then 1.5
    else 1
  end;
  v_total := round(v_crop.base_sell_coins * v_multiplier * p_quantity);

  update public.farm_silo set quantity = quantity - p_quantity where user_id = p_user_id and crop_id = p_crop_id and quality = p_quality;
  -- `coins` alone is ambiguous here (this function's own `coins` output
  -- column vs. farm_states.coins) - qualify the table side explicitly.
  update public.farm_states set coins = public.farm_states.coins + v_total, updated_at = now() where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'sell_crop', p_quantity);

  return query select true, 'ok', v_farm.coins + v_total;
end;
$$;
revoke all on function public.sell_crops(uuid, text, text, integer) from public, anon, authenticated;
