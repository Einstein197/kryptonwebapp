-- Fix "column reference ... is ambiguous" errors (Postgres code 42702) in
-- four farm_schema functions.
--
-- Root cause: a plpgsql function declared with `returns table (col1, ...)`
-- implicitly declares a variable per output column, scoped to the whole
-- function body. harvest_tile/sell_crops/expand_grid/collect_animal each
-- have an output column (quality/coins/grid_size) that collides with a
-- same-named table column referenced unqualified inside the body, so the
-- parser can't tell whether the bare identifier means the output variable
-- or the table column - and refuses to guess.
--
-- Fix: qualify every such reference with its table name, or (for
-- harvest_tile's ON CONFLICT target list, where qualification isn't valid
-- syntax) target the unique constraint by name instead of by column list.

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

  -- "on conflict (user_id, crop_id, quality)" previously raised an
  -- ambiguous-column error because `quality` collides with this
  -- function's own `quality` output column. Targeting the primary key
  -- constraint by name instead sidesteps the column-list parsing path
  -- that triggers it entirely.
  insert into public.farm_silo (user_id, crop_id, quality, quantity)
  values (p_user_id, v_crop.id, v_quality, 1)
  on conflict on constraint farm_silo_pkey do update set quantity = public.farm_silo.quantity + 1;

  v_new_xp := v_farm.xp + v_xp_gain;
  -- XP curve: level N needs level*10000 xp to reach N+1 (matches the
  -- prototype's balance reference).
  v_new_level := v_farm.level;
  while v_new_xp >= (v_new_level * 10000) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states set xp = v_new_xp, level = v_new_level, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_quality, v_farm.coins, v_new_xp, v_new_level;
end;
$$;
revoke all on function public.harvest_tile(uuid, smallint) from public, anon, authenticated;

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

  return query select true, 'ok', v_farm.coins + v_total;
end;
$$;
revoke all on function public.sell_crops(uuid, text, text, integer) from public, anon, authenticated;

create or replace function public.expand_grid(p_user_id uuid)
returns table (ok boolean, reason text, grid_size smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_cost bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::smallint; return;
  end if;
  if v_farm.grid_size >= 12 then
    return query select false, 'max_size_reached', v_farm.grid_size; return;
  end if;

  v_cost := v_farm.grid_size * 1000;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins', v_farm.grid_size; return;
  end if;

  -- `grid_size` alone is ambiguous here (this function's own `grid_size`
  -- output column vs. farm_states.grid_size) - qualify the table side.
  update public.farm_states
  set coins = coins - v_cost, grid_size = public.farm_states.grid_size + 1, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.grid_size + 1;
end;
$$;
revoke all on function public.expand_grid(uuid) from public, anon, authenticated;

create or replace function public.collect_animal(p_user_id uuid, p_animal_id bigint)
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
  -- `coins` alone is ambiguous here (this function's own `coins` output
  -- column vs. farm_states.coins) - qualify the table side explicitly.
  update public.farm_states set coins = public.farm_states.coins + v_animal_type.product_sell_coins, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_animal_type.product_sell_coins;
end;
$$;
revoke all on function public.collect_animal(uuid, bigint) from public, anon, authenticated;
