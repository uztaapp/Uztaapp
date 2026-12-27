-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Phase B: Administrative producer listing, detail view, and audited visibility toggle.
--
-- Depends on Phase A (20261227150000_admin_panel_core.sql) for uzta_private.write_admin_audit().
-- Reuses existing uzta_private.commission_admins and uzta_private.commission_is_admin().
--
-- Scope of active flag toggle:
--   Changing public.uzta_producers.active controls storefront visibility and new bookings only.
--   - Does NOT cancel or modify existing orders, pending reservations, sales, or stock.
--   - Does NOT suspend/revoke uzta_producer_applications or block auth.users.
--   - Fires existing trigger uzta_opening_pickups_update (pauses/regenerates opening_hours_generated
--     pickup slots; manual slots remain untouched).
--   - NOTE: Because uzta_producers_update RLS lets an owner edit their own row, active=false is
--     NOT an irrevocable ban (that requires revoking/suspending approval).

-- ---------------------------------------------------------------------------
-- 1. Paginated producers list (search by name, filter by active, max 100 rows)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_producers(
  p_query text default null,
  p_active boolean default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_pattern text;
  v_total bigint;
  v_items jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Limit must be between 1 and 100' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'Invalid offset' using errcode = '22023';
  end if;
  if v_query is not null and char_length(v_query) > 100 then
    raise exception 'Search query too long' using errcode = '22023';
  end if;

  if v_query is not null then
    v_pattern := '%' ||
      pg_catalog.replace(
        pg_catalog.replace(
          pg_catalog.replace(v_query, '\', '\\'),
          '%', '\%'
        ),
        '_', '\_'
      ) || '%';
  end if;

  select count(*) into v_total
  from public.uzta_producers p
  where (v_pattern is null or p.name ilike v_pattern escape '\')
    and (p_active is null or p.active is not distinct from p_active);

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', row_data.id,
        'owner_id', row_data.owner_id,
        'name', row_data.name,
        'location', row_data.location,
        'ecological', row_data.ecological,
        'active', row_data.active,
        'seller_type', row_data.seller_type,
        'created_at', row_data.created_at,
        'has_application', row_data.has_application,
        'application_status', row_data.application_status,
        'is_legacy', row_data.is_legacy,
        'products_active', row_data.products_active,
        'products_total', row_data.products_total,
        'orders_pending', row_data.orders_pending,
        'orders_total', row_data.orders_total
      )
      order by row_data.created_at desc, row_data.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from (
    select
      p.id,
      p.owner_id,
      p.name,
      p.location,
      p.ecological,
      p.active,
      p.seller_type,
      p.created_at,
      (app.id is not null) as has_application,
      app.status as application_status,
      coalesce(app.legacy, false) as is_legacy,
      coalesce(prod.active_count, 0) as products_active,
      coalesce(prod.total_count, 0) as products_total,
      coalesce(ord.pending_count, 0) as orders_pending,
      coalesce(ord.total_count, 0) as orders_total
    from public.uzta_producers p
    left join lateral (
      select a.id, a.status, a.legacy
      from public.uzta_producer_applications a
      where a.user_id = p.owner_id
      order by a.created_at desc, a.id desc
      limit 1
    ) app on true
    left join lateral (
      select
        count(*) filter (where pr.active is true)::bigint as active_count,
        count(*)::bigint as total_count
      from public.uzta_products pr
      where pr.producer_id = p.id
    ) prod on true
    left join lateral (
      select
        count(*) filter (where o.status = 'Pendiente')::bigint as pending_count,
        count(*)::bigint as total_count
      from public.uzta_orders o
      where o.producer_id = p.id
    ) ord on true
    where (v_pattern is null or p.name ilike v_pattern escape '\')
      and (p_active is null or p.active is not distinct from p_active)
    order by p.created_at desc, p.id desc
    limit p_limit
    offset p_offset
  ) row_data;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total
  );
end;
$$;
revoke all on function uzta_private.admin_list_producers(text, boolean, integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_producers(text, boolean, integer, integer)
  to authenticated;

create function public.uzta_admin_list_producers(
  p_query text default null,
  p_active boolean default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_producers(p_query, p_active, p_limit, p_offset);
$$;
revoke all on function public.uzta_admin_list_producers(text, boolean, integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_producers(text, boolean, integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Producer detail reader (non-PII business summary + real counts)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_get_producer(p_producer_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_farm public.uzta_producers%rowtype;
  v_app jsonb;
  v_prod_active bigint := 0;
  v_prod_inactive bigint := 0;
  v_ord_pending bigint := 0;
  v_ord_completed bigint := 0;
  v_ord_cancelled bigint := 0;
  v_slots_active_manual bigint := 0;
  v_slots_active_generated bigint := 0;
  v_has_generated_col boolean := false;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_producer_id is null then
    raise exception 'Producer identifier required' using errcode = '22023';
  end if;

  select * into v_farm from public.uzta_producers where id = p_producer_id;
  if not found then
    raise exception 'Producer not found' using errcode = 'P0002';
  end if;

  select
    case
      when a.id is null then null
      else pg_catalog.jsonb_build_object(
        'id', a.id,
        'status', a.status,
        'legacy', a.legacy,
        'decided_at', a.decided_at,
        'reason', a.reason
      )
    end into v_app
  from (select 1) s
  left join lateral (
    select id, status, legacy, decided_at, reason
    from public.uzta_producer_applications
    where user_id = v_farm.owner_id
    order by created_at desc, id desc
    limit 1
  ) a on true;

  select
    count(*) filter (where active is true),
    count(*) filter (where active is not true)
  into v_prod_active, v_prod_inactive
  from public.uzta_products
  where producer_id = v_farm.id;

  select
    count(*) filter (where status = 'Pendiente'),
    count(*) filter (where status = 'Completado'),
    count(*) filter (where status = 'Cancelado')
  into v_ord_pending, v_ord_completed, v_ord_cancelled
  from public.uzta_orders
  where producer_id = v_farm.id;

  select exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'uzta_pickup_slots'
      and column_name = 'opening_hours_generated'
  ) into v_has_generated_col;

  if v_has_generated_col then
    select
      count(*) filter (where active is true and opening_hours_generated is not true),
      count(*) filter (where active is true and opening_hours_generated is true)
    into v_slots_active_manual, v_slots_active_generated
    from public.uzta_pickup_slots
    where producer_id = v_farm.id and starts_at > pg_catalog.now();
  else
    select count(*)
    into v_slots_active_manual
    from public.uzta_pickup_slots
    where producer_id = v_farm.id and active is true and starts_at > pg_catalog.now();
  end if;

  return pg_catalog.jsonb_build_object(
    'id', v_farm.id,
    'owner_id', v_farm.owner_id,
    'name', v_farm.name,
    'location', v_farm.location,
    'description', v_farm.description,
    'ecological', v_farm.ecological,
    'active', v_farm.active,
    'seller_type', v_farm.seller_type,
    'eusko_notes', v_farm.eusko_notes,
    'eusko_digital', v_farm.eusko_digital,
    'created_at', v_farm.created_at,
    'application', v_app,
    'products', pg_catalog.jsonb_build_object(
      'active', v_prod_active,
      'inactive', v_prod_inactive,
      'total', v_prod_active + v_prod_inactive
    ),
    'orders', pg_catalog.jsonb_build_object(
      'pending', v_ord_pending,
      'completed', v_ord_completed,
      'cancelled', v_ord_cancelled,
      'total', v_ord_pending + v_ord_completed + v_ord_cancelled
    ),
    'slots', pg_catalog.jsonb_build_object(
      'active_manual_upcoming', v_slots_active_manual,
      'active_generated_upcoming', v_slots_active_generated,
      'generated_slots_supported', v_has_generated_col
    )
  );
end;
$$;
revoke all on function uzta_private.admin_get_producer(uuid)
  from public, anon;
grant execute on function uzta_private.admin_get_producer(uuid)
  to authenticated;

create function public.uzta_admin_get_producer(p_producer_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_get_producer(p_producer_id);
$$;
revoke all on function public.uzta_admin_get_producer(uuid)
  from public, anon;
grant execute on function public.uzta_admin_get_producer(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Audited producer storefront visibility toggle (active true <-> false)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_set_producer_active(
  p_producer_id uuid,
  p_active boolean,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_farm public.uzta_producers%rowtype;
  v_pending_orders bigint := 0;
  v_audit_id uuid;
  v_action text;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_producer_id is null or p_active is null then
    raise exception 'Producer identifier and target state required' using errcode = '22023';
  end if;
  if char_length(v_reason) < 1 or char_length(v_reason) > 500 then
    raise exception 'Reason must be between 1 and 500 characters' using errcode = '22023';
  end if;

  select * into v_farm
  from public.uzta_producers
  where id = p_producer_id
  for update;

  if not found then
    raise exception 'Producer not found' using errcode = 'P0002';
  end if;
  if v_farm.active is not distinct from p_active then
    raise exception 'Producer is already in requested state' using errcode = '22023';
  end if;

  select count(*) into v_pending_orders
  from public.uzta_orders
  where producer_id = v_farm.id and status = 'Pendiente';

  update public.uzta_producers
  set active = p_active
  where id = v_farm.id;

  v_action := case
    when p_active then 'producer.activate'
    else 'producer.deactivate'
  end;

  -- Must succeed atomically in the same transaction or the entire update rolls back.
  v_audit_id := uzta_private.write_admin_audit(
    v_action,
    'public.uzta_producers',
    v_farm.id::text,
    pg_catalog.jsonb_build_object('active', v_farm.active),
    pg_catalog.jsonb_build_object('active', p_active),
    v_reason
  );

  return pg_catalog.jsonb_build_object(
    'id', v_farm.id,
    'previous_active', v_farm.active,
    'active', p_active,
    'audit_id', v_audit_id,
    'pending_orders_untouched', v_pending_orders
  );
end;
$$;
revoke all on function uzta_private.admin_set_producer_active(uuid, boolean, text)
  from public, anon;
grant execute on function uzta_private.admin_set_producer_active(uuid, boolean, text)
  to authenticated;

create function public.uzta_admin_set_producer_active(
  p_producer_id uuid,
  p_active boolean,
  p_reason text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.admin_set_producer_active(p_producer_id, p_active, p_reason);
$$;
revoke all on function public.uzta_admin_set_producer_active(uuid, boolean, text)
  from public, anon;
grant execute on function public.uzta_admin_set_producer_active(uuid, boolean, text)
  to authenticated;

notify pgrst, 'reload schema';
