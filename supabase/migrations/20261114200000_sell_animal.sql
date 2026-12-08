-- Buying an animal previously had no way back - once a slot was filled
-- it was stuck that way forever. Add a sell path: frees the slot and
-- refunds half of what the animal originally cost. Blocked while a
-- finished product is waiting uncollected, so a sell never silently
-- discards product the player already earned.

create or replace function public.sell_animal(p_user_id uuid, p_animal_id bigint)
returns table (ok boolean, reason text, coins bigint)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_animal public.farm_animals;
  v_animal_type public.animal_types;
  v_refund bigint;
begin
  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found', null::bigint; return;
  end if;

  select * into v_animal from public.farm_animals where id = p_animal_id and user_id = p_user_id for update;
  if v_animal.id is null then
    return query select false, 'animal_not_found', null::bigint; return;
  end if;
  if v_animal.ready_at is not null and v_animal.ready_at <= now() then
    return query select false, 'collect_product_first', null::bigint; return;
  end if;

  select * into v_animal_type from public.animal_types where id = v_animal.animal_type_id;
  v_refund := v_animal_type.base_cost_coins / 2;

  delete from public.farm_animals where id = p_animal_id;

  update public.farm_states set coins = public.farm_states.coins + v_refund, updated_at = now()
  where user_id = p_user_id;

  return query select true, 'ok', v_farm.coins + v_refund;
end;
$$;
revoke all on function public.sell_animal(uuid, bigint) from public, anon, authenticated;
