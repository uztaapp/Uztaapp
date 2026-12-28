-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Block 3: Read-only administrative RPCs for Products, Orders, and Pickups.
--
-- Strictly additive: preserves all Phase A, Phase B, Block 1, and Block 2 RPCs untouched.
-- Strictly read-only: performs NO inserts, updates, deletes, or schema mutations.
-- Never changes order statuses, stock, prices, or historical order lines.
-- Minimizes personal data: never exposes emails, tokens, passwords, or raw buyer UUIDs.
-- Does NOT invent a per-product ecological flag (only producer_ecological exists in DB).

-- ---------------------------------------------------------------------------
-- 1. Lightweight producer selector options for admin filters
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_producer_options(
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[]
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_raw_ex uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_ex_ids uuid[];
  v_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if pg_catalog.cardinality(v_raw_ex) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_ids := case when p_include_examples then '{}'::uuid[] else v_raw_ex end;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', sub.id,
        'name', sub.name,
        'location', sub.location,
        'active', sub.active,
        'is_example', sub.is_example
      )
      order by sub.name asc, sub.id asc
    ),
    '[]'::jsonb
  ) into v_items
  from (
    select
      p.id,
      p.name,
      p.location,
      p.active,
      (p.id = any(v_raw_ex)) as is_example
    from public.uzta_producers p
    where not (p.id = any(v_ex_ids))
    order by p.name asc, p.id asc
    limit 500
  ) sub;

  return pg_catalog.jsonb_build_object('items', v_items);
end;
$$;
revoke all on function uzta_private.admin_list_producer_options(boolean, uuid[])
  from public, anon;
grant execute on function uzta_private.admin_list_producer_options(boolean, uuid[])
  to authenticated;

create function public.uzta_admin_list_producer_options(
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[]
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_producer_options(p_include_examples, p_exclude_producer_ids);
$$;
revoke all on function public.uzta_admin_list_producer_options(boolean, uuid[])
  from public, anon;
grant execute on function public.uzta_admin_list_producer_options(boolean, uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Global paginated product catalog (read-only)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_products(
  p_query text default null,
  p_producer_id uuid default null,
  p_category text default null,
  p_availability text default null,
  p_zero_stock boolean default null,
  p_active boolean default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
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
  v_category text := nullif(btrim(coalesce(p_category, '')), '');
  v_availability text := nullif(btrim(coalesce(p_availability, '')), '');
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_ex_prod uuid[];
  v_ex_farm uuid[];
  v_detected_examples bigint := 0;
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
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
  if v_category is not null and v_category not in (
    'Verduras','Frutas','Huevos','Lácteos','Pan','Carne','Aves',
    'Miel','Aceite','Vino','Conservas','Plantas','Flores','Otros'
  ) then
    raise exception 'Invalid category filter' using errcode = '22023';
  end if;
  if v_availability is not null and v_availability not in ('available', 'upcoming', 'sold_out') then
    raise exception 'Invalid availability filter' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  if pg_catalog.cardinality(v_raw_ex_farm) > 0 or pg_catalog.cardinality(v_raw_ex_prod) > 0 then
    select count(*) into v_detected_examples
    from public.uzta_products pr
    where pr.id = any(v_raw_ex_prod)
       or pr.producer_id = any(v_raw_ex_farm);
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
  from public.uzta_products pr
  join public.uzta_producers p on p.id = pr.producer_id
  where not (pr.id = any(v_ex_prod))
    and not (pr.producer_id = any(v_ex_farm))
    and (p_producer_id is null or pr.producer_id = p_producer_id)
    and (v_category is null or pr.category = v_category)
    and (v_availability is null or pr.availability = v_availability)
    and (p_zero_stock is null or (p_zero_stock is true and pr.stock_units = 0) or (p_zero_stock is false and pr.stock_units > 0))
    and (p_active is null or pr.active is not distinct from p_active)
    and (
      v_pattern is null
      or pr.name ilike v_pattern escape '\'
      or p.name ilike v_pattern escape '\'
    );

  with page_rows as (
    select
      pr.id,
      pr.producer_id,
      p.name as producer_name,
      p.location as producer_location,
      p.active as producer_active,
      p.ecological as producer_ecological,
      pr.name,
      pr.category,
      pr.price_cents,
      pr.unit,
      pr.stock_units,
      pr.availability,
      pr.expected_available_on,
      pr.active,
      pr.photo_path,
      pr.created_at,
      (pr.id = any(v_raw_ex_prod) or pr.producer_id = any(v_raw_ex_farm)) as is_example
    from public.uzta_products pr
    join public.uzta_producers p on p.id = pr.producer_id
    where not (pr.id = any(v_ex_prod))
      and not (pr.producer_id = any(v_ex_farm))
      and (p_producer_id is null or pr.producer_id = p_producer_id)
      and (v_category is null or pr.category = v_category)
      and (v_availability is null or pr.availability = v_availability)
      and (p_zero_stock is null or (p_zero_stock is true and pr.stock_units = 0) or (p_zero_stock is false and pr.stock_units > 0))
      and (p_active is null or pr.active is not distinct from p_active)
      and (
        v_pattern is null
        or pr.name ilike v_pattern escape '\'
        or p.name ilike v_pattern escape '\'
      )
    order by pr.created_at desc, pr.id desc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', r.id,
        'producer_id', r.producer_id,
        'producer_name', r.producer_name,
        'producer_location', r.producer_location,
        'producer_active', r.producer_active,
        'producer_ecological', r.producer_ecological,
        'name', r.name,
        'category', r.category,
        'price_cents', r.price_cents,
        'unit', r.unit,
        'stock_units', r.stock_units,
        'availability', r.availability,
        'expected_available_on', r.expected_available_on,
        'active', r.active,
        'photo_path', r.photo_path,
        'created_at', r.created_at,
        'is_example', r.is_example
      )
      order by r.created_at desc, r.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows r;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total,
    'examples_included', p_include_examples,
    'detected_examples', v_detected_examples
  );
end;
$$;
revoke all on function uzta_private.admin_list_products(text, uuid, text, text, boolean, boolean, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_products(text, uuid, text, text, boolean, boolean, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_products(
  p_query text default null,
  p_producer_id uuid default null,
  p_category text default null,
  p_availability text default null,
  p_zero_stock boolean default null,
  p_active boolean default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_products(
    p_query,
    p_producer_id,
    p_category,
    p_availability,
    p_zero_stock,
    p_active,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_products(text, uuid, text, text, boolean, boolean, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_products(text, uuid, text, text, boolean, boolean, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Product detail with bounded related orders (read-only)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_get_product_detail(
  p_product_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_total_orders bigint := 0;
  v_pending_orders bigint := 0;
  v_completed_orders bigint := 0;
  v_cancelled_orders bigint := 0;
  v_units_completed bigint := 0;
  v_units_pending bigint := 0;
  v_recent_orders jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_product_id is null then
    raise exception 'Product identifier required' using errcode = '22023';
  end if;

  select
    pr.id,
    pr.producer_id,
    p.name as producer_name,
    p.location as producer_location,
    p.active as producer_active,
    p.ecological as producer_ecological,
    pr.name,
    pr.description,
    pr.category,
    pr.price_cents,
    pr.unit,
    pr.stock_units,
    pr.availability,
    pr.expected_available_on,
    pr.active,
    pr.featured,
    pr.photo_path,
    pr.created_at
  into v_row
  from public.uzta_products pr
  join public.uzta_producers p on p.id = pr.producer_id
  where pr.id = p_product_id;

  if not found then
    raise exception 'Product not found' using errcode = 'P0002';
  end if;

  select
    count(*),
    count(*) filter (where o.status = 'Pendiente'),
    count(*) filter (where o.status = 'Completado'),
    count(*) filter (where o.status = 'Cancelado'),
    coalesce(sum(oi.quantity) filter (where o.status = 'Completado'), 0),
    coalesce(sum(oi.quantity) filter (where o.status = 'Pendiente'), 0)
  into
    v_total_orders,
    v_pending_orders,
    v_completed_orders,
    v_cancelled_orders,
    v_units_completed,
    v_units_pending
  from public.uzta_order_items oi
  join public.uzta_orders o on o.id = oi.order_id
  where oi.product_id = p_product_id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'order_id', x.order_id,
        'status', x.status,
        'quantity', x.quantity,
        'unit_price_cents', x.unit_price_cents,
        'line_cents', x.line_cents,
        'created_at', x.created_at,
        'pickup_starts_at', x.pickup_starts_at,
        'pickup_ends_at', x.pickup_ends_at,
        'payment_preference', x.payment_preference
      )
      order by x.created_at desc, x.order_id desc
    ),
    '[]'::jsonb
  ) into v_recent_orders
  from (
    select
      o.id as order_id,
      o.status,
      oi.quantity,
      oi.unit_price_cents,
      oi.line_cents,
      o.created_at,
      o.pickup_starts_at,
      o.pickup_ends_at,
      o.payment_preference
    from public.uzta_order_items oi
    join public.uzta_orders o on o.id = oi.order_id
    where oi.product_id = p_product_id
    order by o.created_at desc, o.id desc
    limit 20
  ) x;

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'producer_id', v_row.producer_id,
    'producer_name', v_row.producer_name,
    'producer_location', v_row.producer_location,
    'producer_active', v_row.producer_active,
    'producer_ecological', v_row.producer_ecological,
    'name', v_row.name,
    'description', v_row.description,
    'category', v_row.category,
    'price_cents', v_row.price_cents,
    'unit', v_row.unit,
    'stock_units', v_row.stock_units,
    'availability', v_row.availability,
    'expected_available_on', v_row.expected_available_on,
    'active', v_row.active,
    'featured', v_row.featured,
    'photo_path', v_row.photo_path,
    'created_at', v_row.created_at,
    'orders_summary', pg_catalog.jsonb_build_object(
      'total_orders', v_total_orders,
      'pending_orders', v_pending_orders,
      'completed_orders', v_completed_orders,
      'cancelled_orders', v_cancelled_orders,
      'units_completed', v_units_completed,
      'units_pending', v_units_pending
    ),
    'recent_orders', v_recent_orders
  );
end;
$$;
revoke all on function uzta_private.admin_get_product_detail(uuid)
  from public, anon;
grant execute on function uzta_private.admin_get_product_detail(uuid)
  to authenticated;

create function public.uzta_admin_get_product_detail(
  p_product_id uuid
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_get_product_detail(p_product_id);
$$;
revoke all on function public.uzta_admin_get_product_detail(uuid)
  from public, anon;
grant execute on function public.uzta_admin_get_product_detail(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Global paginated orders list (read-only, privacy-minimized buyer info)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_orders(
  p_query text default null,
  p_status text default null,
  p_producer_id uuid default null,
  p_payment_preference text default null,
  p_period_days integer default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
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
  v_now timestamptz := pg_catalog.now();
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_pattern text;
  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_pref text := nullif(btrim(coalesce(p_payment_preference, '')), '');
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_since timestamptz := null;
  v_detected_examples bigint := 0;
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
  v_has_market boolean := false;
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
  if v_status is not null and v_status not in ('Pendiente', 'Completado', 'Cancelado') then
    raise exception 'Invalid order status filter' using errcode = '22023';
  end if;
  if v_pref is not null and v_pref not in ('EUR', 'EUSKO', 'NONE') then
    raise exception 'Invalid payment preference filter' using errcode = '22023';
  end if;
  if p_period_days is not null and p_period_days not in (7, 30, 90) then
    raise exception 'Period must be 7, 30, 90 days or null' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  if p_period_days is not null then
    v_since := v_now - pg_catalog.make_interval(days => p_period_days);
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  if pg_catalog.cardinality(v_raw_ex_farm) > 0 or pg_catalog.cardinality(v_raw_ex_prod) > 0 then
    select count(*) into v_detected_examples
    from public.uzta_orders o
    where o.producer_id = any(v_raw_ex_farm)
       or exists (
         select 1 from public.uzta_order_items oi
         where oi.order_id = o.id and oi.product_id = any(v_raw_ex_prod)
       );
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

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uzta_orders' and column_name = 'pickup_market'
  ) into v_has_market;

  select count(*) into v_total
  from public.uzta_orders o
  join public.uzta_producers p on p.id = o.producer_id
  where not (o.producer_id = any(v_ex_farm))
    and not exists (
      select 1 from public.uzta_order_items oi
      where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
    )
    and (v_status is null or o.status = v_status)
    and (p_producer_id is null or o.producer_id = p_producer_id)
    and (
      v_pref is null
      or (v_pref = 'NONE' and o.payment_preference is null)
      or (v_pref in ('EUR', 'EUSKO') and o.payment_preference = v_pref)
    )
    and (v_since is null or o.created_at >= v_since)
    and (
      v_pattern is null
      or o.id::text ilike v_pattern escape '\'
      or o.producer_name ilike v_pattern escape '\'
      or p.name ilike v_pattern escape '\'
    );

  with page_rows as (
    select
      o.id,
      o.created_at,
      o.producer_id,
      o.producer_name,
      p.location as producer_location,
      o.customer_id,
      o.total_cents,
      o.status,
      o.pickup_starts_at,
      o.pickup_ends_at,
      (o.status = 'Pendiente' and o.pickup_ends_at < v_now) as pickup_overdue,
      o.payment_preference,
      case
        when v_has_market then coalesce(
          nullif(btrim(to_jsonb(o) -> 'pickup_market' ->> 'label'), ''),
          nullif(btrim(to_jsonb(o) -> 'pickup_market' ->> 'name'), ''),
          p.location
        )
        else p.location
      end as pickup_place,
      (
        o.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_raw_ex_prod)
        )
      ) as is_example
    from public.uzta_orders o
    join public.uzta_producers p on p.id = o.producer_id
    where not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )
      and (v_status is null or o.status = v_status)
      and (p_producer_id is null or o.producer_id = p_producer_id)
      and (
        v_pref is null
        or (v_pref = 'NONE' and o.payment_preference is null)
        or (v_pref in ('EUR', 'EUSKO') and o.payment_preference = v_pref)
      )
      and (v_since is null or o.created_at >= v_since)
      and (
        v_pattern is null
        or o.id::text ilike v_pattern escape '\'
        or o.producer_name ilike v_pattern escape '\'
        or p.name ilike v_pattern escape '\'
      )
    order by o.created_at desc, o.id desc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', r.id,
        'created_at', r.created_at,
        'producer_id', r.producer_id,
        'producer_name', r.producer_name,
        'buyer_name', nullif(btrim(coalesce(pf.display_name, '')), ''),
        'buyer_ref', left(r.customer_id::text, 8) || '…' || right(r.customer_id::text, 4),
        'items_count', coalesce(it.items_count, 0),
        'units_count', coalesce(it.units_count, 0),
        'total_cents', r.total_cents,
        'status', r.status,
        'pickup_starts_at', r.pickup_starts_at,
        'pickup_ends_at', r.pickup_ends_at,
        'pickup_overdue', r.pickup_overdue,
        'pickup_place', r.pickup_place,
        'payment_preference', r.payment_preference,
        'is_example', r.is_example
      )
      order by r.created_at desc, r.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows r
  left join public.uzta_profiles pf on pf.user_id = r.customer_id
  left join lateral (
    select
      count(*)::bigint as items_count,
      coalesce(sum(oi.quantity), 0)::bigint as units_count
    from public.uzta_order_items oi
    where oi.order_id = r.id
  ) it on true;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total,
    'examples_included', p_include_examples,
    'detected_examples', v_detected_examples
  );
end;
$$;
revoke all on function uzta_private.admin_list_orders(text, text, uuid, text, integer, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_orders(text, text, uuid, text, integer, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_orders(
  p_query text default null,
  p_status text default null,
  p_producer_id uuid default null,
  p_payment_preference text default null,
  p_period_days integer default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_orders(
    p_query,
    p_status,
    p_producer_id,
    p_payment_preference,
    p_period_days,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_orders(text, text, uuid, text, integer, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_orders(text, text, uuid, text, integer, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Order detail with historical order lines & producer reply (read-only)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_get_order_detail(
  p_order_id uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_row record;
  v_has_replies boolean := pg_catalog.to_regclass('public.uzta_order_replies') is not null;
  v_has_market boolean := false;
  v_reply text := null;
  v_market jsonb := null;
  v_pickup_place text;
  v_items jsonb := '[]'::jsonb;
  v_cancelled_role text := null;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_order_id is null then
    raise exception 'Order identifier required' using errcode = '22023';
  end if;

  select
    o.id,
    o.status,
    o.created_at,
    o.total_cents,
    o.producer_id,
    o.producer_name,
    p.location as producer_location,
    p.active as producer_active,
    p.owner_id as producer_owner_id,
    o.customer_id,
    nullif(btrim(coalesce(pf.display_name, '')), '') as buyer_name,
    o.pickup_starts_at,
    o.pickup_ends_at,
    o.message,
    o.payment_preference,
    o.eusko_notes_accepted,
    o.eusko_digital_accepted,
    o.cancelled_at,
    o.cancelled_by,
    to_jsonb(o) as order_json
  into v_row
  from public.uzta_orders o
  join public.uzta_producers p on p.id = o.producer_id
  left join public.uzta_profiles pf on pf.user_id = o.customer_id
  where o.id = p_order_id;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uzta_orders' and column_name = 'pickup_market'
  ) into v_has_market;

  if v_has_market then
    v_market := nullif(v_row.order_json -> 'pickup_market', 'null'::jsonb);
  end if;

  v_pickup_place := coalesce(
    nullif(btrim(v_market ->> 'label'), ''),
    nullif(btrim(v_market ->> 'name'), ''),
    v_row.producer_location
  );

  if v_has_replies then
    select r.body into v_reply
    from public.uzta_order_replies r
    where r.order_id = p_order_id;
  end if;

  if v_row.status = 'Cancelado' and v_row.cancelled_by is not null then
    if v_row.cancelled_by = v_row.customer_id then
      v_cancelled_role := 'buyer';
    elsif v_row.cancelled_by = v_row.producer_owner_id then
      v_cancelled_role := 'producer';
    else
      v_cancelled_role := 'other';
    end if;
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'product_id', oi.product_id,
        'product_name', oi.product_name,
        'unit', oi.unit,
        'unit_price_cents', oi.unit_price_cents,
        'quantity', oi.quantity,
        'line_cents', oi.line_cents
      )
      order by oi.product_name asc, oi.product_id asc
    ),
    '[]'::jsonb
  ) into v_items
  from public.uzta_order_items oi
  where oi.order_id = p_order_id;

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'status', v_row.status,
    'created_at', v_row.created_at,
    'total_cents', v_row.total_cents,
    'producer_id', v_row.producer_id,
    'producer_name', v_row.producer_name,
    'producer_location', v_row.producer_location,
    'producer_active', v_row.producer_active,
    'buyer_name', v_row.buyer_name,
    'buyer_ref', left(v_row.customer_id::text, 8) || '…' || right(v_row.customer_id::text, 4),
    'pickup_starts_at', v_row.pickup_starts_at,
    'pickup_ends_at', v_row.pickup_ends_at,
    'pickup_overdue', (v_row.status = 'Pendiente' and v_row.pickup_ends_at < v_now),
    'pickup_place', v_pickup_place,
    'pickup_market', v_market,
    'message', v_row.message,
    'producer_reply', v_reply,
    'payment_preference', v_row.payment_preference,
    'eusko_notes_accepted', v_row.eusko_notes_accepted,
    'eusko_digital_accepted', v_row.eusko_digital_accepted,
    'cancelled_at', v_row.cancelled_at,
    'cancelled_by_role', v_cancelled_role,
    'items', v_items
  );
end;
$$;
revoke all on function uzta_private.admin_get_order_detail(uuid)
  from public, anon;
grant execute on function uzta_private.admin_get_order_detail(uuid)
  to authenticated;

create function public.uzta_admin_get_order_detail(
  p_order_id uuid
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_get_order_detail(p_order_id);
$$;
revoke all on function public.uzta_admin_get_order_detail(uuid)
  from public, anon;
grant execute on function public.uzta_admin_get_order_detail(uuid)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Operational pickup agenda (strictly read-only; never mutates order status)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_pickups(
  p_group text default 'today',
  p_producer_id uuid default null,
  p_query text default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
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
  v_now timestamptz := pg_catalog.now();
  v_tz text := 'Europe/Madrid';
  v_today date := (v_now at time zone v_tz)::date;
  v_group text := coalesce(nullif(btrim(coalesce(p_group, '')), ''), 'today');
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_pattern text;
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_has_market boolean := false;

  v_c_today bigint := 0;
  v_c_next7 bigint := 0;
  v_c_overdue bigint := 0;
  v_c_completed bigint := 0;
  v_c_cancelled bigint := 0;
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if v_group not in ('today', 'next_7d', 'overdue', 'completed', 'cancelled') then
    raise exception 'Invalid pickup group' using errcode = '22023';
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
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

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

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uzta_orders' and column_name = 'pickup_market'
  ) into v_has_market;

  select
    count(*) filter (
      where o.status = 'Pendiente'
        and o.pickup_ends_at >= v_now
        and (o.pickup_starts_at at time zone v_tz)::date = v_today
    ),
    count(*) filter (
      where o.status = 'Pendiente'
        and o.pickup_ends_at >= v_now
        and (o.pickup_starts_at at time zone v_tz)::date > v_today
        and (o.pickup_starts_at at time zone v_tz)::date <= v_today + 7
    ),
    count(*) filter (
      where o.status = 'Pendiente'
        and o.pickup_ends_at < v_now
    ),
    count(*) filter (where o.status = 'Completado'),
    count(*) filter (where o.status = 'Cancelado')
  into v_c_today, v_c_next7, v_c_overdue, v_c_completed, v_c_cancelled
  from public.uzta_orders o
  join public.uzta_producers p on p.id = o.producer_id
  where not (o.producer_id = any(v_ex_farm))
    and not exists (
      select 1 from public.uzta_order_items oi
      where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
    )
    and (p_producer_id is null or o.producer_id = p_producer_id)
    and (
      v_pattern is null
      or o.id::text ilike v_pattern escape '\'
      or o.producer_name ilike v_pattern escape '\'
      or p.name ilike v_pattern escape '\'
    );

  v_total := case v_group
    when 'today' then v_c_today
    when 'next_7d' then v_c_next7
    when 'overdue' then v_c_overdue
    when 'completed' then v_c_completed
    else v_c_cancelled
  end;

  with page_rows as (
    select
      o.id,
      o.status,
      o.pickup_starts_at,
      o.pickup_ends_at,
      (o.status = 'Pendiente' and o.pickup_ends_at < v_now) as pickup_overdue,
      case
        when v_has_market then coalesce(
          nullif(btrim(to_jsonb(o) -> 'pickup_market' ->> 'label'), ''),
          nullif(btrim(to_jsonb(o) -> 'pickup_market' ->> 'name'), ''),
          p.location
        )
        else p.location
      end as pickup_place,
      o.producer_id,
      o.producer_name,
      o.customer_id,
      o.total_cents,
      o.payment_preference,
      o.cancelled_at
    from public.uzta_orders o
    join public.uzta_producers p on p.id = o.producer_id
    where not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )
      and (p_producer_id is null or o.producer_id = p_producer_id)
      and (
        v_pattern is null
        or o.id::text ilike v_pattern escape '\'
        or o.producer_name ilike v_pattern escape '\'
        or p.name ilike v_pattern escape '\'
      )
      and (
        (v_group = 'today' and o.status = 'Pendiente' and o.pickup_ends_at >= v_now and (o.pickup_starts_at at time zone v_tz)::date = v_today)
        or (v_group = 'next_7d' and o.status = 'Pendiente' and o.pickup_ends_at >= v_now and (o.pickup_starts_at at time zone v_tz)::date > v_today and (o.pickup_starts_at at time zone v_tz)::date <= v_today + 7)
        or (v_group = 'overdue' and o.status = 'Pendiente' and o.pickup_ends_at < v_now)
        or (v_group = 'completed' and o.status = 'Completado')
        or (v_group = 'cancelled' and o.status = 'Cancelado')
      )
    order by
      case when v_group in ('today', 'next_7d', 'overdue') then o.pickup_starts_at end asc nulls last,
      case when v_group in ('completed', 'cancelled') then o.pickup_starts_at end desc nulls last,
      o.id asc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'order_id', r.id,
        'status', r.status,
        'pickup_starts_at', r.pickup_starts_at,
        'pickup_ends_at', r.pickup_ends_at,
        'pickup_overdue', r.pickup_overdue,
        'pickup_place', r.pickup_place,
        'producer_id', r.producer_id,
        'producer_name', r.producer_name,
        'buyer_name', nullif(btrim(coalesce(pf.display_name, '')), ''),
        'buyer_ref', left(r.customer_id::text, 8) || '…' || right(r.customer_id::text, 4),
        'total_cents', r.total_cents,
        'items_count', coalesce(it.items_count, 0),
        'payment_preference', r.payment_preference,
        'cancelled_at', r.cancelled_at
      )
      order by
        case when v_group in ('today', 'next_7d', 'overdue') then r.pickup_starts_at end asc nulls last,
        case when v_group in ('completed', 'cancelled') then r.pickup_starts_at end desc nulls last,
        r.id asc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows r
  left join public.uzta_profiles pf on pf.user_id = r.customer_id
  left join lateral (
    select count(*)::bigint as items_count
    from public.uzta_order_items oi
    where oi.order_id = r.id
  ) it on true;

  return pg_catalog.jsonb_build_object(
    'group', v_group,
    'timezone', v_tz,
    'counts', pg_catalog.jsonb_build_object(
      'today', v_c_today,
      'next_7d', v_c_next7,
      'overdue', v_c_overdue,
      'completed', v_c_completed,
      'cancelled', v_c_cancelled
    ),
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total,
    'examples_included', p_include_examples
  );
end;
$$;
revoke all on function uzta_private.admin_list_pickups(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_pickups(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_pickups(
  p_group text default 'today',
  p_producer_id uuid default null,
  p_query text default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_pickups(
    p_group,
    p_producer_id,
    p_query,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_pickups(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_pickups(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

notify pgrst, 'reload schema';
