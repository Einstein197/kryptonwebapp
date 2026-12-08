-- Feed Mill crafting now also consumes crops from the Silo, not just coins -
-- gives growing crops a direct purpose beyond selling (Shadow: "that way we
-- have a real use case for the farm"). Premium Feed is unaffected (still
-- animal-products-only, no crop requirement).

alter table public.feed_types
  add column recipe_crop_id text references public.crop_types (id),
  add column recipe_crop_quantity smallint not null default 0;

update public.feed_types set recipe_crop_id = 'wheat', recipe_crop_quantity = 2 where id = 'grain';
update public.feed_types set recipe_crop_id = 'wheat', recipe_crop_quantity = 3 where id = 'hay';
update public.feed_types set recipe_crop_id = 'corn',  recipe_crop_quantity = 2 where id = 'mixed';
update public.feed_types set recipe_crop_id = 'corn',  recipe_crop_quantity = 3 where id = 'pellets';

create or replace function public.craft_feed(p_user_id uuid, p_feed_type_id text, p_quantity integer)
returns table (ok boolean, reason text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_farm public.farm_states;
  v_feed_type public.feed_types;
  v_cost bigint;
  v_products_needed integer;
  v_product_row public.farm_animal_products;
  v_take integer;
  v_crops_needed integer;
  v_silo_row public.farm_silo;
begin
  if p_quantity < 1 then
    return query select false, 'invalid_quantity'; return;
  end if;

  select * into v_farm from public.farm_states where user_id = p_user_id for update;
  if v_farm.user_id is null then
    return query select false, 'farm_not_found'; return;
  end if;

  select * into v_feed_type from public.feed_types where id = p_feed_type_id;
  if v_feed_type.id is null then
    return query select false, 'unknown_feed_type'; return;
  end if;

  v_cost := v_feed_type.craft_cost_coins * p_quantity;
  if v_farm.coins < v_cost then
    return query select false, 'insufficient_coins'; return;
  end if;

  v_products_needed := v_feed_type.animal_products_required * p_quantity;
  if v_products_needed > 0 then
    if (select coalesce(sum(quantity), 0) from public.farm_animal_products where user_id = p_user_id) < v_products_needed then
      return query select false, 'insufficient_animal_products'; return;
    end if;
  end if;

  v_crops_needed := v_feed_type.recipe_crop_quantity * p_quantity;
  if v_crops_needed > 0 then
    if (select coalesce(sum(quantity), 0) from public.farm_silo where user_id = p_user_id and crop_id = v_feed_type.recipe_crop_id) < v_crops_needed then
      return query select false, 'insufficient_crops'; return;
    end if;
  end if;

  -- All eligibility checks passed above - now actually spend everything.

  if v_products_needed > 0 then
    for v_product_row in
      select * from public.farm_animal_products
      where user_id = p_user_id and quantity > 0
      order by quantity desc
      for update
    loop
      exit when v_products_needed <= 0;
      v_take := least(v_product_row.quantity, v_products_needed);
      update public.farm_animal_products set quantity = quantity - v_take
      where user_id = p_user_id and animal_type_id = v_product_row.animal_type_id;
      v_products_needed := v_products_needed - v_take;
    end loop;
  end if;

  if v_crops_needed > 0 then
    -- Consume lowest quality first, so the player's good/excellent/golden
    -- stock (worth more coins sold) is preserved for selling.
    for v_silo_row in
      select * from public.farm_silo
      where user_id = p_user_id and crop_id = v_feed_type.recipe_crop_id and quantity > 0
      order by case quality when 'normal' then 1 when 'good' then 2 when 'excellent' then 3 when 'golden' then 4 end
      for update
    loop
      exit when v_crops_needed <= 0;
      v_take := least(v_silo_row.quantity, v_crops_needed);
      update public.farm_silo set quantity = quantity - v_take
      where user_id = p_user_id and crop_id = v_silo_row.crop_id and quality = v_silo_row.quality;
      v_crops_needed := v_crops_needed - v_take;
    end loop;
  end if;

  update public.farm_states set coins = coins - v_cost, updated_at = now() where user_id = p_user_id;

  insert into public.farm_feed_stock (user_id, feed_type_id, quantity)
  values (p_user_id, p_feed_type_id, v_feed_type.output_amount * p_quantity)
  on conflict (user_id, feed_type_id) do update set quantity = public.farm_feed_stock.quantity + excluded.quantity;

  return query select true, 'ok';
end;
$$;
revoke all on function public.craft_feed(uuid, text, integer) from public, anon, authenticated;
