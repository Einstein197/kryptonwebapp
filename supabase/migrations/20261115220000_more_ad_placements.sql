-- Two more AdsGram placements reusing patterns we already shipped:
--
-- 1. "instant_finish" now also covers an animal's feeding cooldown and a
--    craft in progress, not just a growing tile - same "finish now with an
--    ad" mechanic, extended to the Barn/Craft screens that grew the most
--    recently. No new AdsGram block needed, just a `target` field in the
--    payload (defaults to "tile" for backward compatibility).
--
-- 2. "double_claim_reward" - a Booster on the Daily Challenge/Milestone
--    claim screen: watch an ad to claim with a 2x payout instead of 1x.
--    Reuses claim_daily_challenge/claim_milestone themselves (given a new
--    p_multiplier param) rather than duplicating their reward math.

alter table public.pending_ad_rewards drop constraint pending_ad_rewards_reward_type_check;
alter table public.pending_ad_rewards add constraint pending_ad_rewards_reward_type_check
  check (reward_type in ('revive_tile', 'refill_water', 'instant_finish', 'earn_coins', 'double_claim_reward'));

drop function if exists public.claim_daily_challenge(uuid, text);

create or replace function public.claim_daily_challenge(p_user_id uuid, p_challenge_id text, p_multiplier integer default 1)
returns table (ok boolean, reason text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_challenge public.daily_challenge_types;
  v_row public.farm_daily_challenge_progress;
  v_reward_coins bigint;
  v_reward_xp bigint;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_challenge from public.daily_challenge_types where id = p_challenge_id;
  if v_challenge.id is null then
    return query select false, 'unknown_challenge', null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_row from public.farm_daily_challenge_progress
  where user_id = p_user_id and challenge_id = p_challenge_id and challenge_day = current_date
  for update;
  if v_row.user_id is null or v_row.progress < v_challenge.target_value then
    return query select false, 'not_ready', null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_row.claimed then
    return query select false, 'already_claimed', null::bigint, null::bigint, null::smallint; return;
  end if;

  update public.farm_daily_challenge_progress set claimed = true
  where user_id = p_user_id and challenge_id = p_challenge_id and challenge_day = current_date;

  v_reward_coins := v_challenge.reward_coins * p_multiplier;
  v_reward_xp := v_challenge.reward_xp * p_multiplier;

  v_new_xp := v_farm.xp + v_reward_xp;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set coins = public.farm_states.coins + v_reward_coins, xp = v_new_xp, level = v_new_level, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_reward_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.claim_daily_challenge(uuid, text, integer) from public, anon, authenticated;

drop function if exists public.claim_milestone(uuid, text);

create or replace function public.claim_milestone(p_user_id uuid, p_milestone_id text, p_multiplier integer default 1)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_milestone public.milestones;
  v_already public.farm_milestones_claimed;
  v_current_value numeric;
  v_owned_types integer;
  v_total_types integer;
  v_reward_coins bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_milestone from public.milestones where id = p_milestone_id;
  if v_milestone.id is null then
    return query select false, 'unknown_milestone', null::bigint; return;
  end if;

  select * into v_already from public.farm_milestones_claimed
  where user_id = p_user_id and milestone_id = p_milestone_id for update;
  if v_already.user_id is not null then
    return query select false, 'already_claimed', null::bigint; return;
  end if;

  if v_milestone.target_type = 'lifetime_harvests' then
    v_current_value := v_farm.lifetime_harvests;
  elsif v_milestone.target_type = 'lifetime_animal_collects' then
    v_current_value := v_farm.lifetime_animal_collects;
  elsif v_milestone.target_type = 'lifetime_crafts_collected' then
    v_current_value := v_farm.lifetime_crafts_collected;
  elsif v_milestone.target_type = 'level' then
    v_current_value := v_farm.level;
  elsif v_milestone.target_type = 'grid_size' then
    v_current_value := v_farm.grid_size;
  elsif v_milestone.target_type = 'well_level' then
    v_current_value := v_farm.well_level;
  elsif v_milestone.target_type = 'golden_harvest' then
    v_current_value := case when v_farm.has_golden_harvest then 1 else 0 end;
  elsif v_milestone.target_type = 'own_all_animals' then
    select count(distinct animal_type_id) into v_owned_types from public.farm_animals where user_id = p_user_id;
    select count(*) into v_total_types from public.animal_types;
    v_current_value := case when v_owned_types >= v_total_types then 1 else 0 end;
  else
    return query select false, 'unknown_target_type', null::bigint; return;
  end if;

  if v_current_value < v_milestone.target_value then
    return query select false, 'not_ready', null::bigint; return;
  end if;

  insert into public.farm_milestones_claimed (user_id, milestone_id) values (p_user_id, p_milestone_id);

  v_reward_coins := v_milestone.reward_coins * p_multiplier;

  update public.farm_states set coins = public.farm_states.coins + v_reward_coins, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_reward_coins;
end;
$$;
revoke all on function public.claim_milestone(uuid, text, integer) from public, anon, authenticated;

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
