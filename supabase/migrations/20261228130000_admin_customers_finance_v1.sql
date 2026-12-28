-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Block 4: Read-only administrative RPCs for Customers (Clientes) and Finance (Finanzas).
--
-- Strictly additive: preserves all Phase A, Phase B, Block 1, Block 2, and Block 3 RPCs untouched.
-- Strictly read-only: performs NO inserts, updates, deletes, or schema mutations.
-- Never activates commissions, never modifies rate_bps or commercial_reviewed.
-- Never invents invoices, bank payouts, or automated payment statuses.
-- Minimizes personal data: never exposes emails, passwords, tokens, or private addresses.

-- ---------------------------------------------------------------------------
-- 1. Global paginated customers list (aggregated strictly in PostgreSQL)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_customers(
  p_query text default null,
  p_activity text default null,
  p_period_days integer default null,
  p_sort text default 'recent',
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
  v_activity text := nullif(btrim(coalesce(p_activity, '')), '');
  v_sort text := coalesce(nullif(btrim(coalesce(p_sort, '')), ''), 'recent');
  v_since timestamptz := null;
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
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
  if v_activity is not null and v_activity not in ('active', 'with_pending', 'completed', 'cancelled') then
    raise exception 'Invalid activity filter' using errcode = '22023';
  end if;
  if p_period_days is not null and p_period_days not in (7, 30, 90) then
    raise exception 'Period must be 7, 30, 90 days or null' using errcode = '22023';
  end if;
  if v_sort not in ('recent', 'orders', 'amount') then
    raise exception 'Invalid sort order' using errcode = '22023';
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

  with filtered_orders as (
    select
      o.id,
      o.customer_id,
      o.status,
      o.total_cents,
      o.created_at,
      case
        when v_has_sales and v_has_events then exists (
          select 1
          from public.uzta_sales s
          join public.uzta_commission_events e on e.sale_id = s.id and e.kind = 'void'
          where s.order_id = o.id
        )
        else false
      end as is_voided_sale
    from public.uzta_orders o
    where not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )
      and (v_since is null or o.created_at >= v_since)
  ),
  grouped_customers as (
    select
      fo.customer_id,
      nullif(btrim(coalesce(pf.display_name, '')), '') as buyer_name,
      count(*)::bigint as orders_total,
      count(*) filter (where fo.status = 'Pendiente')::bigint as orders_pending,
      count(*) filter (where fo.status = 'Completado')::bigint as orders_completed,
      count(*) filter (where fo.status = 'Cancelado')::bigint as orders_cancelled,
      coalesce(sum(fo.total_cents) filter (where fo.status = 'Completado' and not fo.is_voided_sale), 0)::bigint as completed_gross_cents,
      min(fo.created_at) as first_order_at,
      max(fo.created_at) as last_order_at
    from filtered_orders fo
    left join public.uzta_profiles pf on pf.user_id = fo.customer_id
    group by fo.customer_id, pf.display_name
  ),
  matching_customers as (
    select *
    from grouped_customers gc
    where (
      v_pattern is null
      or coalesce(gc.buyer_name, '') ilike v_pattern escape '\'
      or gc.customer_id::text ilike v_pattern escape '\'
      or (left(gc.customer_id::text, 8) || '…' || right(gc.customer_id::text, 4)) ilike v_pattern escape '\'
    )
    and (
      v_activity is null
      or v_activity = 'active'
      or (v_activity = 'with_pending' and gc.orders_pending > 0)
      or (v_activity = 'completed' and gc.orders_completed > 0)
      or (v_activity = 'cancelled' and gc.orders_cancelled > 0)
    )
  )
  select count(*) into v_total from matching_customers;

  with filtered_orders as (
    select
      o.id,
      o.customer_id,
      o.status,
      o.total_cents,
      o.created_at,
      case
        when v_has_sales and v_has_events then exists (
          select 1
          from public.uzta_sales s
          join public.uzta_commission_events e on e.sale_id = s.id and e.kind = 'void'
          where s.order_id = o.id
        )
        else false
      end as is_voided_sale
    from public.uzta_orders o
    where not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )
      and (v_since is null or o.created_at >= v_since)
  ),
  grouped_customers as (
    select
      fo.customer_id,
      nullif(btrim(coalesce(pf.display_name, '')), '') as buyer_name,
      count(*)::bigint as orders_total,
      count(*) filter (where fo.status = 'Pendiente')::bigint as orders_pending,
      count(*) filter (where fo.status = 'Completado')::bigint as orders_completed,
      count(*) filter (where fo.status = 'Cancelado')::bigint as orders_cancelled,
      coalesce(sum(fo.total_cents) filter (where fo.status = 'Completado' and not fo.is_voided_sale), 0)::bigint as completed_gross_cents,
      min(fo.created_at) as first_order_at,
      max(fo.created_at) as last_order_at
    from filtered_orders fo
    left join public.uzta_profiles pf on pf.user_id = fo.customer_id
    group by fo.customer_id, pf.display_name
  ),
  page_rows as (
    select *
    from grouped_customers gc
    where (
      v_pattern is null
      or coalesce(gc.buyer_name, '') ilike v_pattern escape '\'
      or gc.customer_id::text ilike v_pattern escape '\'
      or (left(gc.customer_id::text, 8) || '…' || right(gc.customer_id::text, 4)) ilike v_pattern escape '\'
    )
    and (
      v_activity is null
      or v_activity = 'active'
      or (v_activity = 'with_pending' and gc.orders_pending > 0)
      or (v_activity = 'completed' and gc.orders_completed > 0)
      or (v_activity = 'cancelled' and gc.orders_cancelled > 0)
    )
    order by
      case when v_sort = 'orders' then gc.orders_total end desc nulls last,
      case when v_sort = 'amount' then gc.completed_gross_cents end desc nulls last,
      gc.last_order_at desc,
      gc.customer_id asc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', r.customer_id,
        'buyer_name', r.buyer_name,
        'buyer_ref', left(r.customer_id::text, 8) || '…' || right(r.customer_id::text, 4),
        'orders_total', r.orders_total,
        'orders_pending', r.orders_pending,
        'orders_completed', r.orders_completed,
        'orders_cancelled', r.orders_cancelled,
        'completed_gross_cents', r.completed_gross_cents,
        'first_order_at', r.first_order_at,
        'last_order_at', r.last_order_at
      )
      order by
        case when v_sort = 'orders' then r.orders_total end desc nulls last,
        case when v_sort = 'amount' then r.completed_gross_cents end desc nulls last,
        r.last_order_at desc,
        r.customer_id asc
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
    'detected_example_orders', v_detected_examples
  );
end;
$$;
revoke all on function uzta_private.admin_list_customers(text, text, integer, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_customers(text, text, integer, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_customers(
  p_query text default null,
  p_activity text default null,
  p_period_days integer default null,
  p_sort text default 'recent',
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
  select uzta_private.admin_list_customers(
    p_query,
    p_activity,
    p_period_days,
    p_sort,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_customers(text, text, integer, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_customers(text, text, integer, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Customer profile detail with paginated order history (read-only)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_get_customer_detail(
  p_customer_id uuid,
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
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;

  v_buyer_name text := null;
  v_profile_created_at timestamptz := null;
  v_profile_exists boolean := false;

  v_orders_total bigint := 0;
  v_orders_pending bigint := 0;
  v_orders_completed bigint := 0;
  v_orders_cancelled bigint := 0;
  v_completed_gross_cents bigint := 0;
  v_first_order_at timestamptz := null;
  v_last_order_at timestamptz := null;
  v_pref_eur bigint := 0;
  v_pref_eusko bigint := 0;
  v_pref_none bigint := 0;
  v_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_customer_id is null then
    raise exception 'Customer identifier required' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Limit must be between 1 and 100' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'Invalid offset' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  select
    true,
    nullif(btrim(coalesce(pf.display_name, '')), ''),
    pf.created_at
  into v_profile_exists, v_buyer_name, v_profile_created_at
  from public.uzta_profiles pf
  where pf.user_id = p_customer_id;

  if not coalesce(v_profile_exists, false) then
    if not exists (select 1 from public.uzta_orders where customer_id = p_customer_id) then
      raise exception 'Customer not found' using errcode = 'P0002';
    end if;
    v_profile_exists := false;
  end if;

  with customer_orders as (
    select
      o.id,
      o.status,
      o.total_cents,
      o.created_at,
      o.payment_preference,
      case
        when v_has_sales and v_has_events then exists (
          select 1
          from public.uzta_sales s
          join public.uzta_commission_events e on e.sale_id = s.id and e.kind = 'void'
          where s.order_id = o.id
        )
        else false
      end as is_voided_sale
    from public.uzta_orders o
    where o.customer_id = p_customer_id
      and not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )
  )
  select
    count(*)::bigint,
    count(*) filter (where status = 'Pendiente')::bigint,
    count(*) filter (where status = 'Completado')::bigint,
    count(*) filter (where status = 'Cancelado')::bigint,
    coalesce(sum(total_cents) filter (where status = 'Completado' and not is_voided_sale), 0)::bigint,
    min(created_at),
    max(created_at),
    count(*) filter (where payment_preference = 'EUR')::bigint,
    count(*) filter (where payment_preference = 'EUSKO')::bigint,
    count(*) filter (where payment_preference is null)::bigint
  into
    v_orders_total,
    v_orders_pending,
    v_orders_completed,
    v_orders_cancelled,
    v_completed_gross_cents,
    v_first_order_at,
    v_last_order_at,
    v_pref_eur,
    v_pref_eusko,
    v_pref_none
  from customer_orders;

  with page_rows as (
    select
      o.id,
      o.created_at,
      o.producer_id,
      o.producer_name,
      o.total_cents,
      o.status,
      o.payment_preference,
      o.pickup_starts_at,
      o.pickup_ends_at,
      (o.status = 'Pendiente' and o.pickup_ends_at < v_now) as pickup_overdue,
      (
        o.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_raw_ex_prod)
        )
      ) as is_example
    from public.uzta_orders o
    where o.customer_id = p_customer_id
      and not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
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
        'total_cents', r.total_cents,
        'status', r.status,
        'payment_preference', r.payment_preference,
        'pickup_starts_at', r.pickup_starts_at,
        'pickup_ends_at', r.pickup_ends_at,
        'pickup_overdue', r.pickup_overdue,
        'items_count', coalesce(it.items_count, 0),
        'is_example', r.is_example
      )
      order by r.created_at desc, r.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows r
  left join lateral (
    select count(*)::bigint as items_count
    from public.uzta_order_items oi
    where oi.order_id = r.id
  ) it on true;

  return pg_catalog.jsonb_build_object(
    'id', p_customer_id,
    'buyer_name', v_buyer_name,
    'buyer_ref', left(p_customer_id::text, 8) || '…' || right(p_customer_id::text, 4),
    'profile_available', v_profile_exists,
    'profile_created_at', v_profile_created_at,
    'summary', pg_catalog.jsonb_build_object(
      'orders_total', v_orders_total,
      'orders_pending', v_orders_pending,
      'orders_completed', v_orders_completed,
      'orders_cancelled', v_orders_cancelled,
      'completed_gross_cents', v_completed_gross_cents,
      'first_order_at', v_first_order_at,
      'last_order_at', v_last_order_at,
      'preferred_eur', v_pref_eur,
      'preferred_eusko', v_pref_eusko,
      'preferred_none', v_pref_none
    ),
    'orders', v_items,
    'total', v_orders_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_orders_total,
    'examples_included', p_include_examples
  );
end;
$$;
revoke all on function uzta_private.admin_get_customer_detail(uuid, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_get_customer_detail(uuid, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_get_customer_detail(
  p_customer_id uuid,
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
  select uzta_private.admin_get_customer_detail(
    p_customer_id,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_get_customer_detail(uuid, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_get_customer_detail(uuid, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Honest financial overview (strictly separates producer sales vs UZTA commissions)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_finance_overview(
  p_months integer default 6,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[]
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_month_start date := date_trunc('month', v_now at time zone 'UTC')::date;
  v_start_month date;
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];

  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
  v_has_config boolean := pg_catalog.to_regclass('uzta_private.commission_config') is not null;
  v_has_rates boolean := pg_catalog.to_regclass('uzta_private.commission_rates') is not null;

  v_rate_bps integer := null;
  v_commercial_reviewed boolean := false;
  v_rate_bps_prof integer := null;
  v_rate_bps_priv integer := null;
  v_last_rate_change_at timestamptz := null;
  v_has_mod_cols boolean := false;

  v_detected_sales bigint := 0;
  v_completed_orders_all bigint := 0;
  v_gross_all bigint := 0;
  v_seller_net_all bigint := 0;
  v_voided_all bigint := 0;
  v_gross_period bigint := 0;
  v_sales_period bigint := 0;

  v_calc_all bigint := 0;
  v_adjusted_all bigint := 0;
  v_effective_all bigint := 0;
  v_collected_all bigint := 0;
  v_pending_all bigint := 0;
  v_collect_events_count bigint := 0;
  v_adjust_events_count bigint := 0;
  v_effective_period bigint := 0;
  v_collected_period bigint := 0;

  v_series jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_months is null or p_months not in (3, 6, 12) then
    raise exception 'Months must be 3, 6, or 12' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  v_start_month := (v_month_start - make_interval(months => p_months - 1))::date;
  v_start_ts := (v_start_month::timestamp at time zone 'UTC');
  v_end_ts := (((v_month_start + interval '1 month')::date)::timestamp at time zone 'UTC');

  -- Read-only commission configuration snapshot
  if v_has_config then
    select c.rate_bps, c.commercial_reviewed
    into v_rate_bps, v_commercial_reviewed
    from uzta_private.commission_config c
    where c.singleton is true;

    select exists (
      select 1 from information_schema.columns
      where table_schema = 'uzta_private' and table_name = 'commission_config' and column_name = 'rate_bps_professional'
    ) into v_has_mod_cols;

    if v_has_mod_cols then
      select (to_jsonb(c) ->> 'rate_bps_professional')::integer,
             (to_jsonb(c) ->> 'rate_bps_private')::integer
      into v_rate_bps_prof, v_rate_bps_priv
      from uzta_private.commission_config c
      where c.singleton is true;
    end if;
  end if;

  if v_has_rates then
    select max(r.created_at) into v_last_rate_change_at
    from uzta_private.commission_rates r;
  end if;

  -- Build zeroed UTC monthly buckets
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'month', to_char(m.month_day, 'YYYY-MM'),
        'gross_cents', 0,
        'sales_count', 0,
        'commission_effective_cents', 0,
        'commission_collected_cents', 0
      )
      order by m.month_day asc
    ),
    '[]'::jsonb
  ) into v_series
  from pg_catalog.generate_series(v_start_month, v_month_start, interval '1 month') as m(month_day);

  if v_has_sales then
    if pg_catalog.cardinality(v_raw_ex_farm) > 0 or pg_catalog.cardinality(v_raw_ex_prod) > 0 then
      select count(*) into v_detected_sales
      from public.uzta_sales s
      where s.producer_id = any(v_raw_ex_farm)
         or exists (
           select 1 from public.uzta_order_items oi
           where oi.order_id = s.order_id and oi.product_id = any(v_raw_ex_prod)
         );
    end if;

    with sale_agg as (
      select
        s.id,
        s.order_id,
        s.completed_at,
        s.gross_cents,
        s.commission_cents,
        s.seller_net_cents,
        case when v_has_events then coalesce((
          select sum(e.amount_cents)::bigint from public.uzta_commission_events e
          where e.sale_id = s.id and e.kind = 'adjust'
        ), 0) else 0::bigint end as adjusted_cents,
        case when v_has_events then coalesce((
          select sum(e.amount_cents)::bigint from public.uzta_commission_events e
          where e.sale_id = s.id and e.kind = 'collect'
        ), 0) else 0::bigint end as collected_cents,
        case when v_has_events then exists (
          select 1 from public.uzta_commission_events e
          where e.sale_id = s.id and e.kind = 'void'
        ) else false end as is_voided
      from public.uzta_sales s
      where not (s.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
        )
    )
    select
      count(*) filter (where not is_voided),
      coalesce(sum(gross_cents) filter (where not is_voided), 0),
      coalesce(sum(seller_net_cents) filter (where not is_voided), 0),
      count(*) filter (where is_voided),
      coalesce(sum(gross_cents) filter (where not is_voided and completed_at >= v_start_ts and completed_at < v_end_ts), 0),
      count(*) filter (where not is_voided and completed_at >= v_start_ts and completed_at < v_end_ts),
      coalesce(sum(commission_cents) filter (where not is_voided), 0),
      coalesce(sum(adjusted_cents) filter (where not is_voided), 0),
      coalesce(sum(commission_cents + adjusted_cents) filter (where not is_voided), 0),
      coalesce(sum(collected_cents), 0),
      coalesce(sum(greatest(0, commission_cents + adjusted_cents - collected_cents)) filter (where not is_voided), 0),
      coalesce(sum(commission_cents + adjusted_cents) filter (where not is_voided and completed_at >= v_start_ts and completed_at < v_end_ts), 0),
      coalesce(sum(collected_cents) filter (where completed_at >= v_start_ts and completed_at < v_end_ts), 0)
    into
      v_completed_orders_all,
      v_gross_all,
      v_seller_net_all,
      v_voided_all,
      v_gross_period,
      v_sales_period,
      v_calc_all,
      v_adjusted_all,
      v_effective_all,
      v_collected_all,
      v_pending_all,
      v_effective_period,
      v_collected_period
    from sale_agg;

    if v_has_events then
      select
        count(*) filter (where e.kind = 'collect'),
        count(*) filter (where e.kind = 'adjust')
      into v_collect_events_count, v_adjust_events_count
      from public.uzta_commission_events e
      join public.uzta_sales s on s.id = e.sale_id
      where not (s.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
        );
    end if;

    with sale_months as (
      select
        to_char((s.completed_at at time zone 'UTC')::date, 'YYYY-MM') as month_key,
        coalesce(sum(s.gross_cents) filter (where not is_voided), 0)::bigint as gross_cents,
        count(*) filter (where not is_voided)::bigint as sales_count,
        coalesce(sum(s.commission_cents + adjusted_cents) filter (where not is_voided), 0)::bigint as commission_effective_cents,
        coalesce(sum(collected_cents), 0)::bigint as commission_collected_cents
      from (
        select
          s.*,
          case when v_has_events then coalesce((
            select sum(e.amount_cents)::bigint from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'adjust'
          ), 0) else 0::bigint end as adjusted_cents,
          case when v_has_events then coalesce((
            select sum(e.amount_cents)::bigint from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'collect'
          ), 0) else 0::bigint end as collected_cents,
          case when v_has_events then exists (
            select 1 from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'void'
          ) else false end as is_voided
        from public.uzta_sales s
        where s.completed_at >= v_start_ts
          and s.completed_at < v_end_ts
          and not (s.producer_id = any(v_ex_farm))
          and not exists (
            select 1 from public.uzta_order_items oi
            where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
          )
      ) s
      group by 1
    )
    select coalesce(
      pg_catalog.jsonb_agg(
        (elem.val || pg_catalog.jsonb_build_object(
          'gross_cents', coalesce(sm.gross_cents, 0),
          'sales_count', coalesce(sm.sales_count, 0),
          'commission_effective_cents', coalesce(sm.commission_effective_cents, 0),
          'commission_collected_cents', coalesce(sm.commission_collected_cents, 0)
        ))
        order by elem.ord
      ),
      '[]'::jsonb
    ) into v_series
    from pg_catalog.jsonb_array_elements(v_series) with ordinality as elem(val, ord)
    left join sale_months sm on sm.month_key = elem.val ->> 'month';
  end if;

  return pg_catalog.jsonb_build_object(
    'generated_at', v_now,
    'months', p_months,
    'examples', pg_catalog.jsonb_build_object(
      'included', p_include_examples,
      'detected_sales', v_detected_sales
    ),
    'sales_available', v_has_sales,
    'events_available', v_has_events,
    'config_available', v_has_config,
    'capabilities', pg_catalog.jsonb_build_object(
      'invoices', false,
      'payouts', false,
      'payment_processor', false,
      'manual_commission_events', v_has_events
    ),
    'config', pg_catalog.jsonb_build_object(
      'rate_bps', v_rate_bps,
      'commercial_reviewed', v_commercial_reviewed,
      'rate_bps_professional', v_rate_bps_prof,
      'rate_bps_private', v_rate_bps_priv,
      'last_rate_change_at', v_last_rate_change_at
    ),
    'producer_sales', pg_catalog.jsonb_build_object(
      'completed_sales_all', v_completed_orders_all,
      'gross_cents_all', v_gross_all,
      'seller_net_cents_all', v_seller_net_all,
      'voided_sales_count', v_voided_all,
      'gross_cents_period', v_gross_period,
      'completed_sales_period', v_sales_period
    ),
    'platform_revenue', pg_catalog.jsonb_build_object(
      'base_calculated_cents_all', v_calc_all,
      'adjusted_cents_all', v_adjusted_all,
      'effective_cents_all', v_effective_all,
      'collected_events_cents_all', v_collected_all,
      'pending_cents_all', v_pending_all,
      'collect_events_count', v_collect_events_count,
      'adjust_events_count', v_adjust_events_count,
      'effective_cents_period', v_effective_period,
      'collected_events_cents_period', v_collected_period
    ),
    'monthly_series', v_series
  );
end;
$$;
revoke all on function uzta_private.admin_finance_overview(integer, boolean, uuid[], uuid[])
  from public, anon;
grant execute on function uzta_private.admin_finance_overview(integer, boolean, uuid[], uuid[])
  to authenticated;

create function public.uzta_admin_finance_overview(
  p_months integer default 6,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[]
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_finance_overview(
    p_months,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids
  );
$$;
revoke all on function public.uzta_admin_finance_overview(integer, boolean, uuid[], uuid[])
  from public, anon;
grant execute on function public.uzta_admin_finance_overview(integer, boolean, uuid[], uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Paginated financial history (strictly from uzta_sales + uzta_commission_events)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_finance_entries(
  p_query text default null,
  p_producer_id uuid default null,
  p_status text default 'all',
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
  v_status text := coalesce(nullif(btrim(coalesce(p_status, '')), ''), 'all');
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
  v_has_seller_type boolean := false;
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
  if v_status not in ('all', 'active', 'voided', 'with_commission', 'pending_collection', 'collected') then
    raise exception 'Invalid finance status filter' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  if not v_has_sales then
    return pg_catalog.jsonb_build_object(
      'sales_available', false,
      'items', '[]'::jsonb,
      'total', 0,
      'limit', p_limit,
      'offset', p_offset,
      'has_more', false
    );
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uzta_sales' and column_name = 'seller_type'
  ) into v_has_seller_type;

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

  with base as (
    select
      s.id as sale_id,
      s.order_id,
      s.completed_at,
      s.producer_id,
      coalesce(p.name, 'Productor') as producer_name,
      case when v_has_seller_type then to_jsonb(s) ->> 'seller_type' else null end as seller_type,
      s.gross_cents,
      s.rate_bps,
      s.commission_cents as base_commission_cents,
      s.seller_net_cents,
      s.declared_at,
      case when v_has_events then coalesce((
        select sum(e.amount_cents)::bigint from public.uzta_commission_events e
        where e.sale_id = s.id and e.kind = 'adjust'
      ), 0) else 0::bigint end as adjusted_cents,
      case when v_has_events then coalesce((
        select sum(e.amount_cents)::bigint from public.uzta_commission_events e
        where e.sale_id = s.id and e.kind = 'collect'
      ), 0) else 0::bigint end as collected_cents,
      case when v_has_events then exists (
        select 1 from public.uzta_commission_events e
        where e.sale_id = s.id and e.kind = 'void'
      ) else false end as is_voided,
      (
        s.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_raw_ex_prod)
        )
      ) as is_example
    from public.uzta_sales s
    left join public.uzta_producers p on p.id = s.producer_id
    where not (s.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
      )
      and (p_producer_id is null or s.producer_id = p_producer_id)
      and (
        v_pattern is null
        or s.order_id::text ilike v_pattern escape '\'
        or s.id::text ilike v_pattern escape '\'
        or coalesce(p.name, '') ilike v_pattern escape '\'
      )
  ),
  computed as (
    select
      b.*,
      (b.base_commission_cents + b.adjusted_cents) as effective_commission_cents,
      case when b.is_voided then 0::bigint else greatest(0, b.base_commission_cents + b.adjusted_cents - b.collected_cents) end as pending_cents
    from base b
  ),
  filtered as (
    select *
    from computed c
    where (
      v_status = 'all'
      or (v_status = 'active' and not c.is_voided)
      or (v_status = 'voided' and c.is_voided)
      or (v_status = 'with_commission' and not c.is_voided and c.effective_commission_cents > 0)
      or (v_status = 'pending_collection' and not c.is_voided and c.pending_cents > 0)
      or (v_status = 'collected' and not c.is_voided and c.effective_commission_cents > 0 and c.pending_cents = 0)
    )
  )
  select count(*) into v_total from filtered;

  with base as (
    select
      s.id as sale_id,
      s.order_id,
      s.completed_at,
      s.producer_id,
      coalesce(p.name, 'Productor') as producer_name,
      case when v_has_seller_type then to_jsonb(s) ->> 'seller_type' else null end as seller_type,
      s.gross_cents,
      s.rate_bps,
      s.commission_cents as base_commission_cents,
      s.seller_net_cents,
      s.declared_at,
      case when v_has_events then coalesce((
        select sum(e.amount_cents)::bigint from public.uzta_commission_events e
        where e.sale_id = s.id and e.kind = 'adjust'
      ), 0) else 0::bigint end as adjusted_cents,
      case when v_has_events then coalesce((
        select sum(e.amount_cents)::bigint from public.uzta_commission_events e
        where e.sale_id = s.id and e.kind = 'collect'
      ), 0) else 0::bigint end as collected_cents,
      case when v_has_events then exists (
        select 1 from public.uzta_commission_events e
        where e.sale_id = s.id and e.kind = 'void'
      ) else false end as is_voided,
      (
        s.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_raw_ex_prod)
        )
      ) as is_example
    from public.uzta_sales s
    left join public.uzta_producers p on p.id = s.producer_id
    where not (s.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
      )
      and (p_producer_id is null or s.producer_id = p_producer_id)
      and (
        v_pattern is null
        or s.order_id::text ilike v_pattern escape '\'
        or s.id::text ilike v_pattern escape '\'
        or coalesce(p.name, '') ilike v_pattern escape '\'
      )
  ),
  computed as (
    select
      b.*,
      (b.base_commission_cents + b.adjusted_cents) as effective_commission_cents,
      case when b.is_voided then 0::bigint else greatest(0, b.base_commission_cents + b.adjusted_cents - b.collected_cents) end as pending_cents
    from base b
  ),
  page_rows as (
    select *
    from computed c
    where (
      v_status = 'all'
      or (v_status = 'active' and not c.is_voided)
      or (v_status = 'voided' and c.is_voided)
      or (v_status = 'with_commission' and not c.is_voided and c.effective_commission_cents > 0)
      or (v_status = 'pending_collection' and not c.is_voided and c.pending_cents > 0)
      or (v_status = 'collected' and not c.is_voided and c.effective_commission_cents > 0 and c.pending_cents = 0)
    )
    order by c.completed_at desc, c.sale_id desc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'sale_id', r.sale_id,
        'order_id', r.order_id,
        'completed_at', r.completed_at,
        'producer_id', r.producer_id,
        'producer_name', r.producer_name,
        'seller_type', r.seller_type,
        'gross_cents', r.gross_cents,
        'rate_bps', r.rate_bps,
        'base_commission_cents', r.base_commission_cents,
        'adjusted_cents', r.adjusted_cents,
        'effective_commission_cents', r.effective_commission_cents,
        'collected_cents', r.collected_cents,
        'pending_cents', r.pending_cents,
        'seller_net_cents', r.seller_net_cents,
        'voided', r.is_voided,
        'declared_at', r.declared_at,
        'is_example', r.is_example,
        'record_status', case
          when r.is_voided then 'voided'
          when r.effective_commission_cents = 0 then 'zero_rate'
          when r.pending_cents = 0 then 'collected'
          when r.collected_cents > 0 then 'partial_collection'
          else 'pending_collection'
        end
      )
      order by r.completed_at desc, r.sale_id desc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows r;

  return pg_catalog.jsonb_build_object(
    'sales_available', true,
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total
  );
end;
$$;
revoke all on function uzta_private.admin_list_finance_entries(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_finance_entries(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_finance_entries(
  p_query text default null,
  p_producer_id uuid default null,
  p_status text default 'all',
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
  select uzta_private.admin_list_finance_entries(
    p_query,
    p_producer_id,
    p_status,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_finance_entries(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_finance_entries(text, uuid, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

notify pgrst, 'reload schema';
