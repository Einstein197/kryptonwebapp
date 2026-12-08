-- get_current_export_order's RETURNS TABLE output columns (id, status,
-- ...) are named identically to export_orders' own columns. Postgres
-- turns each output column into an implicit plpgsql variable, so every
-- bare "status"/"id" reference inside the function body (in a WHERE or
-- ORDER BY clause, not a column-list/SET-target position) became
-- ambiguous: "column reference \"status\" is ambiguous". Fix: alias the
-- table and qualify every such reference. No change to the function's
-- signature or output shape.

create or replace function public.get_current_export_order()
returns table (
  id bigint, country_name text, crop_id text, target_quantity integer,
  total_contributed integer, status text, opened_at timestamptz, closes_at timestamptz
)
language plpgsql security invoker set search_path = '' as $$
declare
  v_order public.export_orders;
begin
  select eo.* into v_order from public.export_orders eo where eo.status = 'open' order by eo.id desc limit 1 for update;

  if v_order.id is null or v_order.closes_at <= now() then
    if v_order.id is not null then
      update public.export_orders eo set status = 'closed' where eo.id = v_order.id;
    end if;
    perform public.open_next_export_order();
    select eo.* into v_order from public.export_orders eo where eo.status = 'open' order by eo.id desc limit 1;
  end if;

  return query select v_order.id, v_order.country_name, v_order.crop_id, v_order.target_quantity,
    v_order.total_contributed, v_order.status, v_order.opened_at, v_order.closes_at;
end;
$$;
revoke all on function public.get_current_export_order() from public, anon, authenticated;
