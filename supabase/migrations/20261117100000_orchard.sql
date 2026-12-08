-- Orchard: a new, higher-level content layer that's deliberately
-- different from the crop-tile loop. A tree is bought once and keeps
-- producing fruit forever on a timer - no water, no re-planting, no
-- risk of it dying - giving high-level players a passive "investment"
-- instead of another active plant/water/harvest loop to repeat.

create table public.tree_types (
  id                text primary key,
  name              text not null,
  emoji             text not null,
  base_cost_coins   bigint not null,
  level_required    smallint not null,
  regrow_seconds    integer not null,
  fruit_sell_coins  bigint not null,
  xp_reward         bigint not null
);
alter table public.tree_types enable row level security;

-- First-draft numbers (tunable later, like every other catalog table
-- here): level requirements sit above the crop/animal content ceiling,
-- so the Orchard is something to work toward, not an early-game option.
insert into public.tree_types (id, name, emoji, base_cost_coins, level_required, regrow_seconds, fruit_sell_coins, xp_reward) values
  ('apple',   'Apple Tree',   '🍎', 3000,  10, 1800, 15, 8),
  ('orange',  'Orange Tree',  '🍊', 8000,  18, 2700, 25, 14),
  ('coconut', 'Coconut Tree', '🥥', 20000, 26, 3600, 45, 24);

create table public.farm_orchard_trees (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.users (id) on delete cascade,
  slot_index    smallint not null,
  tree_type_id  text not null references public.tree_types (id),
  planted_at    timestamptz not null default now(),
  ready_at      timestamptz not null,
  unique (user_id, slot_index)
);
alter table public.farm_orchard_trees enable row level security;

create table public.farm_fruit_stock (
  user_id       uuid not null references public.users (id) on delete cascade,
  tree_type_id  text not null references public.tree_types (id),
  quantity      integer not null default 0,
  primary key (user_id, tree_type_id)
);
alter table public.farm_fruit_stock enable row level security;

create or replace function public.buy_tree(p_user_id uuid, p_slot_index smallint, p_tree_type_id text)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tree_type public.tree_types;
  v_existing public.farm_orchard_trees;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_tree_type from public.tree_types where id = p_tree_type_id;
  if v_tree_type.id is null then
    return query select false, 'unknown_tree'; return;
  end if;
  if v_farm.level < v_tree_type.level_required then
    return query select false, 'level_too_low'; return;
  end if;
  if v_farm.coins < v_tree_type.base_cost_coins then
    return query select false, 'insufficient_coins'; return;
  end if;

  select * into v_existing from public.farm_orchard_trees where user_id = p_user_id and slot_index = p_slot_index for update;
  if v_existing.id is not null then
    return query select false, 'slot_occupied'; return;
  end if;

  update public.farm_states set coins = coins - v_tree_type.base_cost_coins, updated_at = now() where user_id = p_user_id;

  insert into public.farm_orchard_trees (user_id, slot_index, tree_type_id, planted_at, ready_at)
  values (p_user_id, p_slot_index, p_tree_type_id, now(), now() + (v_tree_type.regrow_seconds * interval '1 second'));

  return query select true, 'ok';
end;
$$;
revoke all on function public.buy_tree(uuid, smallint, text) from public, anon, authenticated;

create or replace function public.collect_tree(p_user_id uuid, p_tree_id bigint)
returns table (ok boolean, reason text, xp bigint, level smallint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_tree public.farm_orchard_trees;
  v_tree_type public.tree_types;
  v_new_xp bigint;
  v_new_level smallint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint, null::smallint; return;
  end if;

  select * into v_tree from public.farm_orchard_trees where id = p_tree_id and user_id = p_user_id for update;
  if v_tree.id is null then
    return query select false, 'tree_not_found', null::bigint, null::smallint; return;
  end if;
  if v_tree.ready_at > now() then
    return query select false, 'not_ready', null::bigint, null::smallint; return;
  end if;

  select * into v_tree_type from public.tree_types where id = v_tree.tree_type_id;

  -- No re-feeding or re-planting needed - the tree just starts its next
  -- cycle immediately, forever.
  update public.farm_orchard_trees
  set ready_at = now() + (v_tree_type.regrow_seconds * interval '1 second')
  where id = p_tree_id;

  insert into public.farm_fruit_stock (user_id, tree_type_id, quantity)
  values (p_user_id, v_tree_type.id, 1)
  on conflict (user_id, tree_type_id) do update set quantity = public.farm_fruit_stock.quantity + 1;

  v_new_xp := v_farm.xp + v_tree_type.xp_reward;
  v_new_level := v_farm.level;
  while v_new_xp >= public.farm_xp_level_threshold(v_new_level) loop
    v_new_level := v_new_level + 1;
  end loop;

  update public.farm_states
  set xp = v_new_xp,
      level = v_new_level,
      battle_pass_xp = battle_pass_xp + v_tree_type.xp_reward,
      updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_new_xp, v_new_level;
end;
$$;
revoke all on function public.collect_tree(uuid, bigint) from public, anon, authenticated;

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
  update public.farm_states set coins = coins + v_total, updated_at = now() where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_total;
end;
$$;
revoke all on function public.sell_fruit(uuid, text, integer) from public, anon, authenticated;
