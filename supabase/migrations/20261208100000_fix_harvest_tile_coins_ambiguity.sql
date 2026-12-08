-- harvest_tile has been throwing "column reference \"coins\" is ambiguous"
-- (42702) on every single-tile harvest since 20261120130000_gamble_crops.sql
-- added `update public.farm_states set coins = coins + v_coins_gain ...` -
-- the function's own `returns table (..., coins bigint, ...)` output column
-- collides with the bare `coins` on the right-hand side, same bug class as
-- 20261113224503_fix_ambiguous_column_refs.sql and
-- 20261124100000_fix_buy_pvp_upgrade_coins_ambiguity.sql. "Harvest All"
-- (harvest_all_tiles) never touches coins directly, so it was unaffected -
-- only single-tile harvest (tap a tile, hit Harvest) was 100% broken.
-- Body is otherwise byte-for-byte identical to the live version.

create or replace function public.harvest_tile(p_user_id uuid, p_tile_index smallint)
returns table (ok boolean, reason text, quality text, coins bigint, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tile public.farm_tiles;
  v_crop public.crop_types;
  v_elapsed double precision;
  v_quality text;
  v_roll double precision;
  v_xp_gain bigint;
  v_coins_gain bigint := 0;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_tile from public.farm_tiles where user_id = p_user_id and tile_index = p_tile_index for update;
  if v_tile.id is null or v_tile.crop_id is null then
    return query select false, 'tile_empty', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  select * into v_crop from public.crop_types where id = v_tile.crop_id;
  v_elapsed := greatest(0, extract(epoch from (now() - v_tile.planted_at)));

  if v_elapsed < v_crop.grow_seconds then
    return query select false, 'not_ready', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;
  if v_tile.watered_at is null then
    return query select false, 'tile_dead', null::text, null::bigint, null::bigint, null::smallint; return;
  end if;

  if v_crop.is_gamble then
    v_roll := random();
    if v_roll < v_crop.wither_chance then
      v_quality := 'withered'; v_xp_gain := 0; v_coins_gain := 0;
    else
      v_quality := 'jackpot'; v_xp_gain := v_crop.xp_reward; v_coins_gain := v_crop.base_sell_coins;
    end if;
  else
    v_roll := random();
    if v_roll < 0.60 then
      v_quality := 'normal'; v_xp_gain := v_crop.xp_reward;
    elsif v_roll < 0.85 then
      v_quality := 'good'; v_xp_gain := round(v_crop.xp_reward * 1.2);
    elsif v_roll < 0.97 then
      v_quality := 'excellent'; v_xp_gain := round(v_crop.xp_reward * 1.5);
    else
      v_quality := 'golden'; v_xp_gain := round(v_crop.xp_reward * 2.5);
    end if;
  end if;

  delete from public.farm_tiles where id = v_tile.id;

  if not v_crop.is_gamble then
    insert into public.farm_silo (user_id, crop_id, quality, quantity)
    values (p_user_id, v_crop.id, v_quality, 1)
    on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;
  end if;

  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      coins = public.farm_states.coins + v_coins_gain,
      battle_pass_xp = battle_pass_xp + v_xp_gain,
      lifetime_harvests = lifetime_harvests + (case when v_crop.is_gamble and v_quality = 'withered' then 0 else 1 end),
      has_golden_harvest = has_golden_harvest or (v_quality = 'golden'),
      updated_at = now()
  where user_id = p_user_id;

  perform public.bump_daily_challenge_progress(p_user_id, 'harvest');

  return query select true, 'ok', v_quality, v_farm.coins + v_coins_gain, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;
