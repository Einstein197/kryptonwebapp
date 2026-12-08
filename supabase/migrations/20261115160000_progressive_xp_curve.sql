-- The xp curve was flat: every level cost exactly 10,000 xp, regardless of
-- level. Since higher-level crops/animals pay far more xp per action (a
-- Horse collection is ~12x a Chicken's), leveling got *easier* over time
-- instead of harder, and the flat 10,000 floor made even level 1 slow.
--
-- New curve: level 1 costs 250 xp, and each level after that costs 1.2x
-- the previous level's cost (rounded), accumulated as a running total -
-- early levels are much faster, late levels get progressively harder.
-- Level 31's total lands around ~295k xp, similar to the old curve's
-- 300k, so the overall endgame pace is unchanged even though the shape
-- getting there is completely different.

create or replace function public.farm_xp_level_threshold(p_level integer)
returns bigint
language plpgsql immutable security invoker set search_path = '' as $$
declare
  v_base constant numeric := 250;
  v_ratio constant numeric := 1.2;
  v_total bigint := 0;
  v_i integer;
begin
  if p_level <= 0 then
    return 0;
  end if;
  for v_i in 1..p_level loop
    v_total := v_total + round(v_base * power(v_ratio, v_i - 1));
  end loop;
  return v_total;
end;
$$;
revoke all on function public.farm_xp_level_threshold(integer) from public, anon, authenticated;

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

  -- Quality roll: normal 60% / good 25% / excellent 12% / golden 3%.
  -- Mirrors lib/farm/quality-roll.ts's weights (kept in sync manually -
  -- that module exists to unit-test the *shape* of this roll with an
  -- injectable RNG; this is the actual server-authoritative roll).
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

  delete from public.farm_tiles where id = v_tile.id;

  insert into public.farm_silo (user_id, crop_id, quality, quantity)
  values (p_user_id, v_crop.id, v_quality, 1)
  on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;

  v_new_xp := v_farm.xp + v_xp_gain;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states set xp = v_new_xp, level = v_new_level, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_quality, v_farm.coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;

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

  v_new_xp := v_farm.xp + v_animal_type.xp_reward;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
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

  update public.farm_states set coins = public.farm_states.coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;
  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint, boolean) from public, anon, authenticated;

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

  v_new_xp := v_farm.xp + (v_animal_type.xp_reward * v_input_quantity);
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;
  update public.farm_states set xp = v_new_xp, level = v_new_level, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_product_craft(uuid, text) from public, anon, authenticated;

-- One-off backfill: recompute every existing farm's stored level from its
-- current xp under the new curve, so `level` never drifts from what
-- farm_xp_level_threshold() would derive from scratch. Under the new
-- curve, level 1->2 is only 250 xp (vs. 10,000 before), so players with
-- existing xp will jump straight to the level their total already earns.
do $$
declare
  v_row record;
  v_level smallint;
begin
  for v_row in select user_id, xp from public.farm_states loop
    v_level := 1;
    while v_row.xp >= public.farm_xp_level_threshold(v_level) loop
      v_level := v_level + 1;
    end loop;
    update public.farm_states set level = v_level where user_id = v_row.user_id and level <> v_level;
  end loop;
end;
$$;
