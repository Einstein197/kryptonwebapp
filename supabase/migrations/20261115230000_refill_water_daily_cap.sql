-- refill_water was the only AdsGram reward type with no daily cap at all
-- (every other type is either explicitly capped like earn_coins, or
-- naturally self-limited by requiring real game state - a dead tile, an
-- animal/craft mid-cooldown, an unclaimed challenge). Caps it the same
-- way earn_coins already is.

create or replace function public.grant_farm_ad_reward(p_telegram_id bigint, p_reward_type text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_pending public.pending_ad_rewards;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_animal public.farm_animals;
  v_craft public.farm_product_crafts;
  v_target text;
  v_kind text;
  v_claim_ok boolean;
  v_claim_reason text;
  v_today_count integer;
  v_earn_amount constant bigint := 20;
  v_earn_daily_limit constant integer := 3;
  v_refill_daily_limit constant integer := 5;
begin
  select * into v_pending
  from public.pending_ad_rewards
  where telegram_id = p_telegram_id
    and reward_type = p_reward_type
    and status = 'pending'
    and expires_at > now()
  order by created_at desc
  limit 1
  for update;

  if v_pending.id is null then
    return query select false, 'no_pending_reward'; return;
  end if;

  update public.pending_ad_rewards set status = 'consumed', consumed_at = now() where id = v_pending.id;

  if p_reward_type = 'earn_coins' then
    select count(*) into v_today_count
    from public.pending_ad_rewards
    where telegram_id = p_telegram_id
      and reward_type = 'earn_coins'
      and status = 'consumed'
      and consumed_at >= date_trunc('day', now())
      and consumed_at < date_trunc('day', now()) + interval '1 day';

    if v_today_count > v_earn_daily_limit then
      return query select false, 'daily_limit_reached'; return;
    end if;

    update public.farm_states set coins = coins + v_earn_amount, updated_at = now() where user_id = v_pending.user_id;
    perform public.bump_daily_challenge_progress(v_pending.user_id, 'earn_ad');
    return query select true, 'ok'; return;
  end if;

  if p_reward_type = 'refill_water' then
    select count(*) into v_today_count
    from public.pending_ad_rewards
    where telegram_id = p_telegram_id
      and reward_type = 'refill_water'
      and status = 'consumed'
      and consumed_at >= date_trunc('day', now())
      and consumed_at < date_trunc('day', now()) + interval '1 day';

    if v_today_count > v_refill_daily_limit then
      return query select false, 'daily_limit_reached'; return;
    end if;

    update public.farm_states set water_amount = water_capacity, updated_at = now() where user_id = v_pending.user_id;
    return query select true, 'ok'; return;
  end if;

  if p_reward_type = 'revive_tile' then
    select * into v_tile from public.farm_tiles
    where user_id = v_pending.user_id and tile_index = (v_pending.payload->>'tileIndex')::smallint
    for update;
    if v_tile.id is null or v_tile.crop_id is null then
      return query select false, 'tile_not_found'; return;
    end if;
    update public.farm_tiles set planted_at = now(), watered_at = now() where id = v_tile.id;
    return query select true, 'ok'; return;
  end if;

  if p_reward_type = 'instant_finish' then
    v_target := coalesce(v_pending.payload->>'target', 'tile');

    if v_target = 'tile' then
      select * into v_tile from public.farm_tiles
      where user_id = v_pending.user_id and tile_index = (v_pending.payload->>'tileIndex')::smallint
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
      where id = (v_pending.payload->>'animalId')::bigint and user_id = v_pending.user_id
      for update;
      if v_animal.id is null then
        return query select false, 'animal_not_found'; return;
      end if;
      if v_animal.fed_at is null or v_animal.ready_at is null or v_animal.ready_at <= now() then
        return query select false, 'animal_not_eligible'; return;
      end if;
      update public.farm_animals set ready_at = now() where id = v_animal.id;
      return query select true, 'ok'; return;
    end if;

    if v_target = 'craft' then
      select * into v_craft from public.farm_product_crafts
      where user_id = v_pending.user_id and animal_type_id = (v_pending.payload->>'animalTypeId')
      for update;
      if v_craft.user_id is null then
        return query select false, 'craft_not_found'; return;
      end if;
      if v_craft.ready_at <= now() then
        return query select false, 'craft_not_eligible'; return;
      end if;
      update public.farm_product_crafts set ready_at = now()
      where user_id = v_craft.user_id and animal_type_id = v_craft.animal_type_id;
      return query select true, 'ok'; return;
    end if;

    return query select false, 'unknown_target'; return;
  end if;

  if p_reward_type = 'double_claim_reward' then
    v_kind := v_pending.payload->>'kind';

    if v_kind = 'daily_challenge' then
      select c.ok, c.reason into v_claim_ok, v_claim_reason
      from public.claim_daily_challenge(v_pending.user_id, v_pending.payload->>'challengeId', 2) c;
      return query select v_claim_ok, v_claim_reason; return;
    end if;

    if v_kind = 'milestone' then
      select c.ok, c.reason into v_claim_ok, v_claim_reason
      from public.claim_milestone(v_pending.user_id, v_pending.payload->>'milestoneId', 2) c;
      return query select v_claim_ok, v_claim_reason; return;
    end if;

    return query select false, 'unknown_kind'; return;
  end if;

  return query select false, 'unknown_reward_type';
end;
$$;
revoke all on function public.grant_farm_ad_reward(bigint, text) from public, anon, authenticated;
