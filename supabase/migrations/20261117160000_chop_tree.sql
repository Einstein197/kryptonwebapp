-- Let a player chop down an orchard tree to free its slot for a
-- different tree type. Removal takes 1 hour (so it's a real decision,
-- not a free instant swap) and the tree stops producing fruit the
-- moment removal starts, even if it was already ready to collect.

alter table public.farm_orchard_trees add column removal_started_at timestamptz;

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
  if v_tree.removal_started_at is not null then
    return query select false, 'tree_being_removed', null::bigint, null::smallint; return;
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

create or replace function public.chop_tree(p_user_id uuid, p_tree_id bigint)
returns table (ok boolean, reason text, removal_ready_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare
  v_tree public.farm_orchard_trees;
begin
  select * into v_tree from public.farm_orchard_trees where id = p_tree_id and user_id = p_user_id for update;
  if v_tree.id is null then
    return query select false, 'tree_not_found', null::timestamptz; return;
  end if;
  if v_tree.removal_started_at is not null then
    return query select false, 'already_being_removed', null::timestamptz; return;
  end if;

  update public.farm_orchard_trees set removal_started_at = now() where id = p_tree_id;

  return query select true, 'ok', now() + interval '1 hour';
end;
$$;
revoke all on function public.chop_tree(uuid, bigint) from public, anon, authenticated;

-- Lazy rollover idiom (same spirit as collect_well_water/get_current_export_order):
-- any tree whose 1h removal window has elapsed is deleted - freeing its
-- slot - the next time this user's trees are read, instead of needing a
-- background worker.
create or replace function public.get_farm_orchard_trees(p_user_id uuid)
returns table (
  id bigint,
  slot_index smallint,
  tree_type_id text,
  planted_at timestamptz,
  ready_at timestamptz,
  removal_started_at timestamptz
)
language plpgsql security invoker set search_path = '' as $$
begin
  delete from public.farm_orchard_trees t
  where t.user_id = p_user_id
    and t.removal_started_at is not null
    and t.removal_started_at + interval '1 hour' <= now();

  return query
    select t.id, t.slot_index, t.tree_type_id, t.planted_at, t.ready_at, t.removal_started_at
    from public.farm_orchard_trees t
    where t.user_id = p_user_id;
end;
$$;
revoke all on function public.get_farm_orchard_trees(uuid) from public, anon, authenticated;
