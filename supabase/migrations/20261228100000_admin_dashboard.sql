-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Block 1: Read-only business dashboard RPC for the UZTA Admin Control Center.
--
-- Reuses existing uzta_private.commission_admins and uzta_private.commission_is_admin().
-- Strictly read-only: performs NO inserts, updates, deletes, or changes to existing tables,
-- orders, stock, products, producers, flags, commissions, markets, or legal approvals.
--
-- Supports non-destructive exclusion of known example product/producer IDs supplied by
-- config/uzta-cloud.public.json so commercial metrics reflect real activity by default.

create function uzta_private.admin_dashboard(
  p_days integer default 30,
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
  v_today date := (v_now at time zone 'UTC')::date;
  v_start_day date;
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_next_7_end timestamptz;

  v_ex_producers uuid[];
  v_ex_products uuid[];
  v_raw_ex_producers uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_products uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);

  v_has_producers boolean := pg_catalog.to_regclass('public.uzta_producers') is not null;
  v_has_products boolean := pg_catalog.to_regclass('public.uzta_products') is not null;
  v_has_orders boolean := pg_catalog.to_regclass('public.uzta_orders') is not null;
  v_has_order_items boolean := pg_catalog.to_regclass('public.uzta_order_items') is not null;
  v_has_applications boolean := pg_catalog.to_regclass('public.uzta_producer_applications') is not null;
  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_comm_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
  v_has_comm_config boolean := pg_catalog.to_regclass('uzta_private.commission_config') is not null;
  v_has_reviews boolean := pg_catalog.to_regclass('public.uzta_reviews') is not null;
  v_has_overflow boolean := pg_catalog.to_regclass('uzta_private.stock_restoration_overflow') is not null;
  v_has_availability boolean := false;
  v_has_v2_mode boolean := false;

  v_detected_ex_producers bigint := 0;
  v_detected_ex_products bigint := 0;
  v_detected_ex_orders bigint := 0;

  v_producers jsonb;
  v_applications jsonb;
  v_products jsonb;
  v_orders jsonb;
  v_revenue jsonb;
  v_reviews jsonb;
  v_stock_overflow jsonb;
  v_attention jsonb;
  v_series jsonb := '[]'::jsonb;
  v_status_distribution jsonb;
  v_recent_activity jsonb := '[]'::jsonb;

  -- Scalars for KPIs & attention queue
  v_prod_active bigint := 0;
  v_prod_inactive bigint := 0;
  v_pending_apps bigint := 0;
  v_needs_info_apps bigint := 0;
  v_oldest_app_at timestamptz;
  v_item_active bigint := 0;
  v_item_inactive bigint := 0;
  v_item_available bigint := 0;
  v_item_upcoming bigint := 0;
  v_item_sold_out bigint := 0;
  v_item_sold_out_active bigint := 0;

  v_ord_pending_all bigint := 0;
  v_ord_completed_all bigint := 0;
  v_ord_cancelled_all bigint := 0;
  v_ord_pending_period bigint := 0;
  v_ord_completed_period bigint := 0;
  v_ord_cancelled_period bigint := 0;
  v_pickups_today bigint := 0;
  v_pickups_next_7d bigint := 0;
  v_overdue_count bigint := 0;
  v_overdue_items jsonb := '[]'::jsonb;

  v_rev_gross_period bigint := 0;
  v_rev_gross_all bigint := 0;
  v_rev_comm_period bigint := 0;
  v_rev_comm_all bigint := 0;
  v_rev_sales_period bigint := 0;
  v_rev_sales_all bigint := 0;
  v_rev_voided_period bigint := 0;
  v_rate_bps integer := null;
  v_comm_reviewed boolean := false;

  v_low_rev_count bigint := 0;
  v_low_rev_items jsonb := '[]'::jsonb;
  v_rev_avg_period numeric := null;
  v_rev_total_all bigint := 0;

  v_ov_unresolved bigint := 0;
  v_ov_total bigint := 0;
  v_ov_units bigint := 0;
  v_ov_items jsonb := '[]'::jsonb;

  v_paused_with_pending bigint := 0;
  v_paused_pending_items jsonb := '[]'::jsonb;
  v_active_without_products bigint := 0;
  v_empty_producer_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;

  if p_days is null or p_days not in (7, 30, 90) then
    raise exception 'Period must be 7, 30, or 90 days' using errcode = '22023';
  end if;

  if pg_catalog.cardinality(v_raw_ex_producers) > 100
     or pg_catalog.cardinality(v_raw_ex_products) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_start_day := v_today - (p_days - 1);
  v_start_ts := (v_start_day::timestamp at time zone 'UTC');
  v_end_ts := ((v_today + 1)::timestamp at time zone 'UTC');
  v_next_7_end := ((v_today + 8)::timestamp at time zone 'UTC');

  if p_include_examples then
    v_ex_producers := '{}'::uuid[];
    v_ex_products := '{}'::uuid[];
  else
    v_ex_producers := v_raw_ex_producers;
    v_ex_products := v_raw_ex_products;
  end if;

  -- Detect how many known example records exist in this database (always measured against raw list).
  if v_has_producers and pg_catalog.cardinality(v_raw_ex_producers) > 0 then
    select count(*) into v_detected_ex_producers
    from public.uzta_producers p
    where p.id = any(v_raw_ex_producers);
  end if;

  if v_has_products and (pg_catalog.cardinality(v_raw_ex_products) > 0 or pg_catalog.cardinality(v_raw_ex_producers) > 0) then
    select count(*) into v_detected_ex_products
    from public.uzta_products pr
    where pr.id = any(v_raw_ex_products)
       or pr.producer_id = any(v_raw_ex_producers);
  end if;

  if v_has_orders and (pg_catalog.cardinality(v_raw_ex_products) > 0 or pg_catalog.cardinality(v_raw_ex_producers) > 0) then
    if v_has_order_items then
      select count(*) into v_detected_ex_orders
      from public.uzta_orders o
      where o.producer_id = any(v_raw_ex_producers)
         or (
           exists (select 1 from public.uzta_order_items oi where oi.order_id = o.id)
           and not exists (
             select 1
             from public.uzta_order_items oi
             where oi.order_id = o.id
               and not (oi.product_id = any(v_raw_ex_products))
           )
         );
    else
      select count(*) into v_detected_ex_orders
      from public.uzta_orders o
      where o.producer_id = any(v_raw_ex_producers);
    end if;
  end if;

  -- 1. Producers (point-in-time)
  if v_has_producers then
    select
      count(*) filter (where p.active is true),
      count(*) filter (where p.active is not true)
    into v_prod_active, v_prod_inactive
    from public.uzta_producers p
    where not (p.id = any(v_ex_producers));

    v_producers := pg_catalog.jsonb_build_object(
      'available', true,
      'active', v_prod_active,
      'inactive', v_prod_inactive,
      'total', v_prod_active + v_prod_inactive
    );
  else
    v_producers := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- 2. Producer applications (point-in-time, read-only)
  if v_has_applications then
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'uzta_producer_applications'
        and column_name = 'seller_mode'
    ) into v_has_v2_mode;

    select
      count(*) filter (where a.status = 'pending'),
      count(*) filter (where a.status = 'needs_info'),
      min(a.created_at) filter (where a.status = 'pending')
    into v_pending_apps, v_needs_info_apps, v_oldest_app_at
    from public.uzta_producer_applications a;

    v_applications := pg_catalog.jsonb_build_object(
      'available', true,
      'pending', v_pending_apps,
      'needs_info', v_needs_info_apps,
      'oldest_pending_at', v_oldest_app_at,
      'schema_v2_present', v_has_v2_mode
    );
  else
    v_applications := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- 3. Products (point-in-time)
  if v_has_products then
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'uzta_products'
        and column_name = 'availability'
    ) into v_has_availability;

    if v_has_availability then
      select
        count(*) filter (where pr.active is true),
        count(*) filter (where pr.active is not true),
        count(*) filter (where pr.active is true and pr.availability = 'available' and pr.stock_units > 0),
        count(*) filter (where pr.active is true and pr.availability = 'upcoming'),
        count(*) filter (where pr.stock_units = 0 and pr.availability <> 'upcoming'),
        count(*) filter (where pr.active is true and pr.stock_units = 0 and pr.availability <> 'upcoming')
      into
        v_item_active,
        v_item_inactive,
        v_item_available,
        v_item_upcoming,
        v_item_sold_out,
        v_item_sold_out_active
      from public.uzta_products pr
      where not (pr.id = any(v_ex_products))
        and not (pr.producer_id = any(v_ex_producers));
    else
      select
        count(*) filter (where pr.active is true),
        count(*) filter (where pr.active is not true),
        count(*) filter (where pr.active is true and pr.stock_units > 0),
        0::bigint,
        count(*) filter (where pr.stock_units = 0),
        count(*) filter (where pr.active is true and pr.stock_units = 0)
      into
        v_item_active,
        v_item_inactive,
        v_item_available,
        v_item_upcoming,
        v_item_sold_out,
        v_item_sold_out_active
      from public.uzta_products pr
      where not (pr.id = any(v_ex_products))
        and not (pr.producer_id = any(v_ex_producers));
    end if;

    v_products := pg_catalog.jsonb_build_object(
      'available', true,
      'active', v_item_active,
      'inactive', v_item_inactive,
      'available_in_stock', v_item_available,
      'upcoming', v_item_upcoming,
      'sold_out', v_item_sold_out,
      'sold_out_active', v_item_sold_out_active,
      'total', v_item_active + v_item_inactive
    );
  else
    v_products := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- 4. Orders & pickups (with real DB statuses only: Pendiente, Completado, Cancelado)
  if v_has_orders then
    with filtered_orders as (
      select o.*
      from public.uzta_orders o
      where not (o.producer_id = any(v_ex_producers))
        and not (
          v_has_order_items
          and pg_catalog.cardinality(v_ex_products) > 0
          and exists (select 1 from public.uzta_order_items oi where oi.order_id = o.id)
          and not exists (
            select 1
            from public.uzta_order_items oi
            where oi.order_id = o.id
              and not (oi.product_id = any(v_ex_products))
          )
        )
    )
    select
      count(*) filter (where status = 'Pendiente'),
      count(*) filter (where status = 'Completado'),
      count(*) filter (where status = 'Cancelado'),
      count(*) filter (where status = 'Pendiente' and created_at >= v_start_ts and created_at < v_end_ts),
      count(*) filter (where status = 'Completado' and created_at >= v_start_ts and created_at < v_end_ts),
      count(*) filter (where status = 'Cancelado' and created_at >= v_start_ts and created_at < v_end_ts),
      count(*) filter (
        where status = 'Pendiente'
          and pickup_ends_at >= v_now
          and pickup_starts_at < v_end_ts
      ),
      count(*) filter (
        where status = 'Pendiente'
          and pickup_ends_at >= v_now
          and pickup_starts_at < v_next_7_end
      ),
      count(*) filter (
        where status = 'Pendiente'
          and pickup_ends_at < v_now
      )
    into
      v_ord_pending_all,
      v_ord_completed_all,
      v_ord_cancelled_all,
      v_ord_pending_period,
      v_ord_completed_period,
      v_ord_cancelled_period,
      v_pickups_today,
      v_pickups_next_7d,
      v_overdue_count
    from filtered_orders;

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'producer_id', x.producer_id,
          'producer_name', x.producer_name,
          'pickup_ends_at', x.pickup_ends_at,
          'total_cents', x.total_cents
        )
        order by x.pickup_ends_at asc
      ),
      '[]'::jsonb
    ) into v_overdue_items
    from (
      select o.id, o.producer_id, o.producer_name, o.pickup_ends_at, o.total_cents
      from public.uzta_orders o
      where o.status = 'Pendiente'
        and o.pickup_ends_at < v_now
        and not (o.producer_id = any(v_ex_producers))
        and not (
          v_has_order_items
          and pg_catalog.cardinality(v_ex_products) > 0
          and exists (select 1 from public.uzta_order_items oi where oi.order_id = o.id)
          and not exists (
            select 1
            from public.uzta_order_items oi
            where oi.order_id = o.id
              and not (oi.product_id = any(v_ex_products))
          )
        )
      order by o.pickup_ends_at asc
      limit 4
    ) x;

    v_orders := pg_catalog.jsonb_build_object(
      'available', true,
      'pending_all', v_ord_pending_all,
      'completed_all', v_ord_completed_all,
      'cancelled_all', v_ord_cancelled_all,
      'total_all', v_ord_pending_all + v_ord_completed_all + v_ord_cancelled_all,
      'pending_period', v_ord_pending_period,
      'completed_period', v_ord_completed_period,
      'cancelled_period', v_ord_cancelled_period,
      'total_period', v_ord_pending_period + v_ord_completed_period + v_ord_cancelled_period,
      'pickups_today', v_pickups_today,
      'pickups_next_7d', v_pickups_next_7d,
      'overdue_pending', v_overdue_count
    );

    v_status_distribution := pg_catalog.jsonb_build_object(
      'pending', v_ord_pending_period,
      'completed', v_ord_completed_period,
      'cancelled', v_ord_cancelled_period,
      'total', v_ord_pending_period + v_ord_completed_period + v_ord_cancelled_period
    );
  else
    v_orders := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
    v_status_distribution := pg_catalog.jsonb_build_object(
      'pending', 0,
      'completed', 0,
      'cancelled', 0,
      'total', 0
    );
  end if;

  -- 5. Revenue (uzta_sales; excludes voided sales if commission events exist)
  if v_has_sales then
    if v_has_comm_config then
      select c.rate_bps, c.commercial_reviewed
      into v_rate_bps, v_comm_reviewed
      from uzta_private.commission_config c
      where c.singleton;
    end if;

    with sales_base as (
      select
        s.id,
        s.order_id,
        s.producer_id,
        s.completed_at,
        s.gross_cents,
        s.commission_cents,
        case
          when v_has_comm_events then exists (
            select 1
            from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'void'
          )
          else false
        end as is_voided
      from public.uzta_sales s
      where not (s.producer_id = any(v_ex_producers))
        and not (
          v_has_order_items
          and pg_catalog.cardinality(v_ex_products) > 0
          and exists (select 1 from public.uzta_order_items oi where oi.order_id = s.order_id)
          and not exists (
            select 1
            from public.uzta_order_items oi
            where oi.order_id = s.order_id
              and not (oi.product_id = any(v_ex_products))
          )
        )
    )
    select
      coalesce(sum(gross_cents) filter (where not is_voided and completed_at >= v_start_ts and completed_at < v_end_ts), 0),
      coalesce(sum(gross_cents) filter (where not is_voided), 0),
      coalesce(sum(commission_cents) filter (where not is_voided and completed_at >= v_start_ts and completed_at < v_end_ts), 0),
      coalesce(sum(commission_cents) filter (where not is_voided), 0),
      count(*) filter (where not is_voided and completed_at >= v_start_ts and completed_at < v_end_ts),
      count(*) filter (where not is_voided),
      count(*) filter (where is_voided and completed_at >= v_start_ts and completed_at < v_end_ts)
    into
      v_rev_gross_period,
      v_rev_gross_all,
      v_rev_comm_period,
      v_rev_comm_all,
      v_rev_sales_period,
      v_rev_sales_all,
      v_rev_voided_period
    from sales_base;

    v_revenue := pg_catalog.jsonb_build_object(
      'available', true,
      'source', 'uzta_sales',
      'gross_cents_period', v_rev_gross_period,
      'gross_cents_all', v_rev_gross_all,
      'commission_cents_period', v_rev_comm_period,
      'commission_cents_all', v_rev_comm_all,
      'sales_count_period', v_rev_sales_period,
      'sales_count_all', v_rev_sales_all,
      'voided_count_period', v_rev_voided_period,
      'rate_bps', v_rate_bps,
      'commercial_reviewed', coalesce(v_comm_reviewed, false)
    );
  else
    v_revenue := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- 6. Reviews (no buyer email/PII; linked to producer/order)
  if v_has_reviews then
    select
      count(*) filter (where r.rating <= 2 and r.created_at >= v_start_ts and r.created_at < v_end_ts),
      round(avg(r.rating) filter (where r.created_at >= v_start_ts and r.created_at < v_end_ts), 2),
      count(*)
    into v_low_rev_count, v_rev_avg_period, v_rev_total_all
    from public.uzta_reviews r
    where not (r.producer_id = any(v_ex_producers))
      and not (
        v_has_order_items
        and pg_catalog.cardinality(v_ex_products) > 0
        and exists (select 1 from public.uzta_order_items oi where oi.order_id = r.order_id)
        and not exists (
          select 1
          from public.uzta_order_items oi
          where oi.order_id = r.order_id
            and not (oi.product_id = any(v_ex_products))
        )
      );

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'order_id', x.order_id,
          'producer_id', x.producer_id,
          'producer_name', x.producer_name,
          'rating', x.rating,
          'comment_excerpt', x.comment_excerpt,
          'comment_hidden', x.comment_hidden,
          'created_at', x.created_at
        )
        order by x.created_at desc
      ),
      '[]'::jsonb
    ) into v_low_rev_items
    from (
      select
        r.id,
        r.order_id,
        r.producer_id,
        coalesce(p.name, '') as producer_name,
        r.rating,
        left(r.comment, 120) as comment_excerpt,
        r.comment_hidden,
        r.created_at
      from public.uzta_reviews r
      left join public.uzta_producers p on p.id = r.producer_id
      where r.rating <= 2
        and r.created_at >= v_start_ts
        and r.created_at < v_end_ts
        and not (r.producer_id = any(v_ex_producers))
        and not (
          v_has_order_items
          and pg_catalog.cardinality(v_ex_products) > 0
          and exists (select 1 from public.uzta_order_items oi where oi.order_id = r.order_id)
          and not exists (
            select 1
            from public.uzta_order_items oi
            where oi.order_id = r.order_id
              and not (oi.product_id = any(v_ex_products))
          )
        )
      order by r.created_at desc
      limit 4
    ) x;

    v_reviews := pg_catalog.jsonb_build_object(
      'available', true,
      'low_recent_count', v_low_rev_count,
      'avg_rating_period', v_rev_avg_period,
      'total_all', v_rev_total_all
    );
  else
    v_reviews := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- 7. Stock restoration overflow incidents
  if v_has_overflow then
    select
      count(*) filter (where ov.resolved_at is null),
      count(*),
      coalesce(sum(ov.overflow_units) filter (where ov.resolved_at is null), 0)
    into v_ov_unresolved, v_ov_total, v_ov_units
    from uzta_private.stock_restoration_overflow ov
    left join public.uzta_products pr on pr.id = ov.product_id
    where not (ov.product_id = any(v_ex_products))
      and not (coalesce(pr.producer_id, '00000000-0000-0000-0000-000000000000'::uuid) = any(v_ex_producers));

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'order_id', x.order_id,
          'product_id', x.product_id,
          'product_name', x.product_name,
          'overflow_units', x.overflow_units,
          'created_at', x.created_at
        )
        order by x.created_at desc
      ),
      '[]'::jsonb
    ) into v_ov_items
    from (
      select
        ov.id,
        ov.order_id,
        ov.product_id,
        coalesce(pr.name, '') as product_name,
        ov.overflow_units,
        ov.created_at
      from uzta_private.stock_restoration_overflow ov
      left join public.uzta_products pr on pr.id = ov.product_id
      where ov.resolved_at is null
        and not (ov.product_id = any(v_ex_products))
        and not (coalesce(pr.producer_id, '00000000-0000-0000-0000-000000000000'::uuid) = any(v_ex_producers))
      order by ov.created_at desc
      limit 4
    ) x;

    v_stock_overflow := pg_catalog.jsonb_build_object(
      'available', true,
      'unresolved', v_ov_unresolved,
      'unresolved_units', v_ov_units,
      'total', v_ov_total
    );
  else
    v_stock_overflow := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- 8. Additional real operational signals for "Necesita atención"
  if v_has_producers and v_has_orders then
    select count(*) into v_paused_with_pending
    from public.uzta_producers p
    where p.active is not true
      and not (p.id = any(v_ex_producers))
      and exists (
        select 1
        from public.uzta_orders o
        where o.producer_id = p.id
          and o.status = 'Pendiente'
      );

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'name', x.name,
          'pending_orders', x.pending_orders
        )
        order by x.pending_orders desc, x.name asc
      ),
      '[]'::jsonb
    ) into v_paused_pending_items
    from (
      select
        p.id,
        p.name,
        count(o.id)::bigint as pending_orders
      from public.uzta_producers p
      join public.uzta_orders o
        on o.producer_id = p.id
       and o.status = 'Pendiente'
      where p.active is not true
        and not (p.id = any(v_ex_producers))
      group by p.id, p.name
      order by pending_orders desc, p.name asc
      limit 4
    ) x;
  end if;

  if v_has_producers and v_has_products then
    select count(*) into v_active_without_products
    from public.uzta_producers p
    where p.active is true
      and not (p.id = any(v_ex_producers))
      and not exists (
        select 1
        from public.uzta_products pr
        where pr.producer_id = p.id
          and pr.active is true
          and not (pr.id = any(v_ex_products))
      );

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'name', x.name,
          'location', x.location
        )
        order by x.name asc
      ),
      '[]'::jsonb
    ) into v_empty_producer_items
    from (
      select p.id, p.name, p.location
      from public.uzta_producers p
      where p.active is true
        and not (p.id = any(v_ex_producers))
        and not exists (
          select 1
          from public.uzta_products pr
          where pr.producer_id = p.id
            and pr.active is true
            and not (pr.id = any(v_ex_products))
        )
      order by p.name asc
      limit 4
    ) x;
  end if;

  v_attention := pg_catalog.jsonb_build_object(
    'pending_applications', pg_catalog.jsonb_build_object(
      'count', v_pending_apps,
      'oldest_at', v_oldest_app_at
    ),
    'overdue_pickups', pg_catalog.jsonb_build_object(
      'count', v_overdue_count,
      'items', v_overdue_items
    ),
    'stock_overflow', pg_catalog.jsonb_build_object(
      'count', v_ov_unresolved,
      'units', v_ov_units,
      'items', v_ov_items
    ),
    'low_reviews', pg_catalog.jsonb_build_object(
      'count', v_low_rev_count,
      'items', v_low_rev_items
    ),
    'paused_producers_with_pending', pg_catalog.jsonb_build_object(
      'count', v_paused_with_pending,
      'items', v_paused_pending_items
    ),
    'active_producers_without_products', pg_catalog.jsonb_build_object(
      'count', v_active_without_products,
      'items', v_empty_producer_items
    ),
    'sold_out_active_products', pg_catalog.jsonb_build_object(
      'count', v_item_sold_out_active
    )
  );

  -- 9. Daily evolution series (complete UTC day buckets for 7, 30, or 90 days)
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'orders_pending', 0,
        'orders_completed', 0,
        'orders_cancelled', 0,
        'orders_total', 0,
        'gross_cents', 0
      )
      order by d.day asc
    ),
    '[]'::jsonb
  ) into v_series
  from pg_catalog.generate_series(v_start_day, v_today, interval '1 day') as d(day);

  if v_has_orders then
    if v_has_order_items then
      with order_days as (
        select
          to_char((o.created_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day_key,
          count(*) filter (where o.status = 'Pendiente')::bigint as pending,
          count(*) filter (where o.status = 'Completado')::bigint as completed,
          count(*) filter (where o.status = 'Cancelado')::bigint as cancelled,
          count(*)::bigint as total
        from public.uzta_orders o
        where o.created_at >= v_start_ts
          and o.created_at < v_end_ts
          and not (o.producer_id = any(v_ex_producers))
          and not (
            pg_catalog.cardinality(v_ex_products) > 0
            and exists (select 1 from public.uzta_order_items oi where oi.order_id = o.id)
            and not exists (
              select 1
              from public.uzta_order_items oi
              where oi.order_id = o.id
                and not (oi.product_id = any(v_ex_products))
            )
          )
        group by 1
      )
      select coalesce(
        pg_catalog.jsonb_agg(
          (elem.val || pg_catalog.jsonb_build_object(
            'orders_pending', coalesce(od.pending, 0),
            'orders_completed', coalesce(od.completed, 0),
            'orders_cancelled', coalesce(od.cancelled, 0),
            'orders_total', coalesce(od.total, 0)
          ))
          order by elem.ord
        ),
        '[]'::jsonb
      ) into v_series
      from pg_catalog.jsonb_array_elements(v_series) with ordinality as elem(val, ord)
      left join order_days od on od.day_key = elem.val ->> 'day';
    else
      with order_days as (
        select
          to_char((o.created_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day_key,
          count(*) filter (where o.status = 'Pendiente')::bigint as pending,
          count(*) filter (where o.status = 'Completado')::bigint as completed,
          count(*) filter (where o.status = 'Cancelado')::bigint as cancelled,
          count(*)::bigint as total
        from public.uzta_orders o
        where o.created_at >= v_start_ts
          and o.created_at < v_end_ts
          and not (o.producer_id = any(v_ex_producers))
        group by 1
      )
      select coalesce(
        pg_catalog.jsonb_agg(
          (elem.val || pg_catalog.jsonb_build_object(
            'orders_pending', coalesce(od.pending, 0),
            'orders_completed', coalesce(od.completed, 0),
            'orders_cancelled', coalesce(od.cancelled, 0),
            'orders_total', coalesce(od.total, 0)
          ))
          order by elem.ord
        ),
        '[]'::jsonb
      ) into v_series
      from pg_catalog.jsonb_array_elements(v_series) with ordinality as elem(val, ord)
      left join order_days od on od.day_key = elem.val ->> 'day';
    end if;
  end if;

  if v_has_sales then
    with sales_days as (
      select
        to_char((s.completed_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day_key,
        coalesce(sum(s.gross_cents), 0)::bigint as gross_cents
      from public.uzta_sales s
      where s.completed_at >= v_start_ts
        and s.completed_at < v_end_ts
        and not (s.producer_id = any(v_ex_producers))
        and not (
          v_has_comm_events and exists (
            select 1
            from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'void'
          )
        )
        and not (
          v_has_order_items
          and pg_catalog.cardinality(v_ex_products) > 0
          and exists (select 1 from public.uzta_order_items oi where oi.order_id = s.order_id)
          and not exists (
            select 1
            from public.uzta_order_items oi
            where oi.order_id = s.order_id
              and not (oi.product_id = any(v_ex_products))
          )
        )
      group by 1
    )
    select coalesce(
      pg_catalog.jsonb_agg(
        (elem.val || pg_catalog.jsonb_build_object(
          'gross_cents', coalesce(sd.gross_cents, 0)
        ))
        order by elem.ord
      ),
      '[]'::jsonb
    ) into v_series
    from pg_catalog.jsonb_array_elements(v_series) with ordinality as elem(val, ord)
    left join sales_days sd on sd.day_key = elem.val ->> 'day';
  end if;

  -- 10. Recent BUSINESS activity (strictly excludes uzta_private.admin_audit_log)
  v_recent_activity := '[]'::jsonb;

  if v_has_orders then
    if v_has_sales then
      select v_recent_activity || coalesce(
        pg_catalog.jsonb_agg(ev_json order by ev_at desc, ev_id desc),
        '[]'::jsonb
      ) into v_recent_activity
      from (
        select
          coalesce(
            case
              when o.status = 'Completado' then coalesce(s.completed_at, o.created_at)
              when o.status = 'Cancelado' then coalesce(o.cancelled_at, o.created_at)
              else o.created_at
            end,
            o.created_at
          ) as ev_at,
          o.id::text as ev_id,
          pg_catalog.jsonb_build_object(
            'kind', case
              when o.status = 'Completado' then 'order_completed'
              when o.status = 'Cancelado' then 'order_cancelled'
              else 'order_created'
            end,
            'entity_id', o.id::text,
            'title', o.producer_name,
            'subtitle', '',
            'amount_cents', case
              when o.status = 'Completado' then coalesce(s.gross_cents, o.total_cents)::bigint
              else o.total_cents::bigint
            end,
            'rating', null,
            'status', o.status,
            'occurred_at', case
              when o.status = 'Completado' then coalesce(s.completed_at, o.created_at)
              when o.status = 'Cancelado' then coalesce(o.cancelled_at, o.created_at)
              else o.created_at
            end
          ) as ev_json
        from public.uzta_orders o
        left join public.uzta_sales s on s.order_id = o.id
        where not (o.producer_id = any(v_ex_producers))
          and not (
            v_has_order_items
            and pg_catalog.cardinality(v_ex_products) > 0
            and exists (select 1 from public.uzta_order_items oi where oi.order_id = o.id)
            and not exists (
              select 1
              from public.uzta_order_items oi
              where oi.order_id = o.id
                and not (oi.product_id = any(v_ex_products))
            )
          )
        order by ev_at desc, o.id desc
        limit 14
      ) sub_orders;
    else
      select v_recent_activity || coalesce(
        pg_catalog.jsonb_agg(ev_json order by ev_at desc, ev_id desc),
        '[]'::jsonb
      ) into v_recent_activity
      from (
        select
          case
            when o.status = 'Cancelado' then coalesce(o.cancelled_at, o.created_at)
            else o.created_at
          end as ev_at,
          o.id::text as ev_id,
          pg_catalog.jsonb_build_object(
            'kind', case
              when o.status = 'Completado' then 'order_completed'
              when o.status = 'Cancelado' then 'order_cancelled'
              else 'order_created'
            end,
            'entity_id', o.id::text,
            'title', o.producer_name,
            'subtitle', '',
            'amount_cents', o.total_cents::bigint,
            'rating', null,
            'status', o.status,
            'occurred_at', case
              when o.status = 'Cancelado' then coalesce(o.cancelled_at, o.created_at)
              else o.created_at
            end
          ) as ev_json
        from public.uzta_orders o
        where not (o.producer_id = any(v_ex_producers))
        order by ev_at desc, o.id desc
        limit 14
      ) sub_orders;
    end if;
  end if;

  if v_has_producers then
    select v_recent_activity || coalesce(
      pg_catalog.jsonb_agg(ev_json order by ev_at desc, ev_id desc),
      '[]'::jsonb
    ) into v_recent_activity
    from (
      select
        p.created_at as ev_at,
        p.id::text as ev_id,
        pg_catalog.jsonb_build_object(
          'kind', 'producer_joined',
          'entity_id', p.id::text,
          'title', p.name,
          'subtitle', p.location,
          'amount_cents', null,
          'rating', null,
          'status', case when p.active then 'Activo' else 'Pausado' end,
          'occurred_at', p.created_at
        ) as ev_json
      from public.uzta_producers p
      where not (p.id = any(v_ex_producers))
      order by p.created_at desc, p.id desc
      limit 14
    ) sub_producers;
  end if;

  if v_has_products then
    select v_recent_activity || coalesce(
      pg_catalog.jsonb_agg(ev_json order by ev_at desc, ev_id desc),
      '[]'::jsonb
    ) into v_recent_activity
    from (
      select
        pr.created_at as ev_at,
        pr.id::text as ev_id,
        pg_catalog.jsonb_build_object(
          'kind', 'product_added',
          'entity_id', pr.id::text,
          'title', pr.name,
          'subtitle', coalesce(p.name, ''),
          'amount_cents', pr.price_cents::bigint,
          'rating', null,
          'status', case when pr.active then 'Publicado' else 'Oculto' end,
          'occurred_at', pr.created_at
        ) as ev_json
      from public.uzta_products pr
      left join public.uzta_producers p on p.id = pr.producer_id
      where not (pr.id = any(v_ex_products))
        and not (pr.producer_id = any(v_ex_producers))
      order by pr.created_at desc, pr.id desc
      limit 14
    ) sub_products;
  end if;

  if v_has_reviews then
    select v_recent_activity || coalesce(
      pg_catalog.jsonb_agg(ev_json order by ev_at desc, ev_id desc),
      '[]'::jsonb
    ) into v_recent_activity
    from (
      select
        r.created_at as ev_at,
        r.id::text as ev_id,
        pg_catalog.jsonb_build_object(
          'kind', 'review_posted',
          'entity_id', r.id::text,
          'title', coalesce(p.name, ''),
          'subtitle', left(r.comment, 90),
          'amount_cents', null,
          'rating', r.rating,
          'status', case when r.comment_hidden then 'Oculta' else 'Visible' end,
          'occurred_at', r.created_at
        ) as ev_json
      from public.uzta_reviews r
      left join public.uzta_producers p on p.id = r.producer_id
      where not (r.producer_id = any(v_ex_producers))
        and not (
          v_has_order_items
          and pg_catalog.cardinality(v_ex_products) > 0
          and exists (select 1 from public.uzta_order_items oi where oi.order_id = r.order_id)
          and not exists (
            select 1
            from public.uzta_order_items oi
            where oi.order_id = r.order_id
              and not (oi.product_id = any(v_ex_products))
          )
        )
      order by r.created_at desc, r.id desc
      limit 14
    ) sub_reviews;
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(item.val order by item.occurred_at desc, item.entity_id desc),
    '[]'::jsonb
  ) into v_recent_activity
  from (
    select
      elem as val,
      (elem ->> 'occurred_at')::timestamptz as occurred_at,
      coalesce(elem ->> 'entity_id', '') as entity_id
    from pg_catalog.jsonb_array_elements(v_recent_activity) as elem
    order by occurred_at desc, entity_id desc
    limit 14
  ) item;

  return pg_catalog.jsonb_build_object(
    'generated_at', v_now,
    'period_days', p_days,
    'period_start', to_char(v_start_day, 'YYYY-MM-DD'),
    'period_end', to_char(v_today, 'YYYY-MM-DD'),
    'examples', pg_catalog.jsonb_build_object(
      'included', p_include_examples,
      'detected_producers', v_detected_ex_producers,
      'detected_products', v_detected_ex_products,
      'detected_orders', v_detected_ex_orders
    ),
    'producers', v_producers,
    'applications', v_applications,
    'products', v_products,
    'orders', v_orders,
    'revenue', v_revenue,
    'reviews', v_reviews,
    'stock_overflow', v_stock_overflow,
    'attention', v_attention,
    'series', v_series,
    'status_distribution', v_status_distribution,
    'recent_activity', v_recent_activity
  );
end;
$$;
revoke all on function uzta_private.admin_dashboard(integer, boolean, uuid[], uuid[])
  from public, anon;
grant execute on function uzta_private.admin_dashboard(integer, boolean, uuid[], uuid[])
  to authenticated;

create function public.uzta_admin_dashboard(
  p_days integer default 30,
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
  select uzta_private.admin_dashboard(
    p_days,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids
  );
$$;
revoke all on function public.uzta_admin_dashboard(integer, boolean, uuid[], uuid[])
  from public, anon;
grant execute on function public.uzta_admin_dashboard(integer, boolean, uuid[], uuid[])
  to authenticated;

notify pgrst, 'reload schema';
