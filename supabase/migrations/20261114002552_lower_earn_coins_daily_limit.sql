-- Lower the earn_coins (watch-ad-for-coins) daily cap from 10 to 3.
-- Mirrors lib/farm/constants.ts's FARM_EARN_COINS_DAILY_LIMIT (display
-- only - this function is the actual authority).
create or replace function public.grant_farm_ad_reward(p_telegram_id bigint, p_reward_type text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_pending public.pending_ad_rewards;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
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

  -- Flip to consumed BEFORE applying the effect: a duplicate/retried
  -- callback delivery for the same reward sees status <> 'pending' and
  -- no-ops above on its next lookup, mirroring grant_ad_reward()'s
  -- row-lock idempotency guard.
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

  return query select false, 'unknown_reward_type';
end;
$$;
revoke all on function public.grant_farm_ad_reward(bigint, text) from public, anon, authenticated;
