-- Bug: open_next_export_order() picked a crop uniformly from ALL of
-- crop_types, including gamble crops (ghost_pepper, inferno_melon).
-- Gamble crops never enter the Silo (harvest_tile credits coins/xp
-- directly and skips the Silo insert entirely - see
-- 20261120130000_gamble_crops.sql), so a contract asking for them could
-- never be contributed to by anyone until it expired on its own 2h timer.
-- Fix: exclude is_gamble crops from the random pool.

create or replace function public.open_next_export_order()
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_crop_id text;
  v_target integer;
  v_countries constant text[] := array[
    'Japan', 'Germany', 'Canada', 'Brazil', 'Egypt', 'Norway', 'Australia', 'Mexico', 'South Korea', 'Italy'
  ];
begin
  select id into v_crop_id from public.crop_types where not is_gamble order by random() limit 1;
  v_target := 300 + floor(random() * 1201)::integer;

  insert into public.export_orders (country_name, crop_id, target_quantity, closes_at)
  values (v_countries[floor(random() * array_length(v_countries, 1))::integer + 1], v_crop_id, v_target, now() + interval '2 hours');
end;
$$;
revoke all on function public.open_next_export_order() from public, anon, authenticated;

-- Force-close any order stuck right now on a gamble crop from before this
-- fix, so the next read rolls over into a fulfillable one immediately
-- instead of waiting out its remaining closes_at.
update public.export_orders
set status = 'closed'
where status = 'open'
  and crop_id in (select id from public.crop_types where is_gamble);
