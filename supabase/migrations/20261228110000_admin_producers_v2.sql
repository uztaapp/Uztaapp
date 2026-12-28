-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Block 2: Enriched administrative producer directory and full producer profile RPCs.
--
-- Additive only: preserves all Phase A & B RPCs (uzta_admin_list_producers,
-- uzta_admin_get_producer, uzta_admin_set_producer_active) untouched.
-- Strictly read-only: performs NO inserts, updates, deletes, or schema mutations.
-- Minimizes personal data: never exposes emails, passwords, tokens, or buyer PII.

-- ---------------------------------------------------------------------------
-- 1. Enriched paginated producer directory (max 100 rows, per-page aggregates)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_producers_v2(
  p_query text default null,
  p_active boolean default null,
  p_seller_type text default null,
  p_ecological boolean default null,
  p_has_products boolean default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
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
  v_raw_ex uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_ex_ids uuid[];
  v_detected_examples bigint := 0;
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;

  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_comm_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
  v_has_reviews boolean := pg_catalog.to_regclass('public.uzta_reviews') is not null;
  v_has_apps boolean := pg_catalog.to_regclass('public.uzta_producer_applications') is not null;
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
  if p_seller_type is not null and p_seller_type not in ('professional', 'private') then
    raise exception 'Invalid seller type filter' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_ids := case when p_include_examples then '{}'::uuid[] else v_raw_ex end;

  if pg_catalog.cardinality(v_raw_ex) > 0 then
    select count(*) into v_detected_examples
    from public.uzta_producers p
    where p.id = any(v_raw_ex);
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

  -- Total count matching filters (does NOT aggregate orders/products for all rows).
  select count(*) into v_total
  from public.uzta_producers p
  where not (p.id = any(v_ex_ids))
    and (
      v_pattern is null
      or p.name ilike v_pattern escape '\'
      or p.location ilike v_pattern escape '\'
    )
    and (p_active is null or p.active is not distinct from p_active)
    and (p_seller_type is null or p.seller_type = p_seller_type)
    and (p_ecological is null or p.ecological is not distinct from p_ecological)
    and (
      p_has_products is null
      or (
        p_has_products is true
        and exists (
          select 1 from public.uzta_products pr
          where pr.producer_id = p.id and pr.active is true
        )
      )
      or (
        p_has_products is false
        and not exists (
          select 1 from public.uzta_products pr
          where pr.producer_id = p.id and pr.active is true
        )
      )
    );

  -- Paginate FIRST, then compute lateral aggregates strictly for the current page.
  with page_rows as (
    select
      p.id,
      p.owner_id,
      p.name,
      p.location,
      p.ecological,
      p.active,
      p.seller_type,
      p.created_at,
      (p.id = any(v_raw_ex)) as is_example
    from public.uzta_producers p
    where not (p.id = any(v_ex_ids))
      and (
        v_pattern is null
        or p.name ilike v_pattern escape '\'
        or p.location ilike v_pattern escape '\'
      )
      and (p_active is null or p.active is not distinct from p_active)
      and (p_seller_type is null or p.seller_type = p_seller_type)
      and (p_ecological is null or p.ecological is not distinct from p_ecological)
      and (
        p_has_products is null
        or (
          p_has_products is true
          and exists (
            select 1 from public.uzta_products pr
            where pr.producer_id = p.id and pr.active is true
          )
        )
        or (
          p_has_products is false
          and not exists (
            select 1 from public.uzta_products pr
            where pr.producer_id = p.id and pr.active is true
          )
        )
      )
    order by p.created_at desc, p.id desc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', pr_row.id,
        'owner_id', pr_row.owner_id,
        'name', pr_row.name,
        'location', pr_row.location,
        'ecological', pr_row.ecological,
        'active', pr_row.active,
        'seller_type', pr_row.seller_type,
        'created_at', pr_row.created_at,
        'is_example', pr_row.is_example,
        'has_application', false,
        'application_status', null,
        'is_legacy', false,
        'products_active', coalesce(prod.active_count, 0),
        'products_total', coalesce(prod.total_count, 0),
        'orders_pending', coalesce(ord.pending_count, 0),
        'orders_completed', coalesce(ord.completed_count, 0),
        'orders_cancelled', coalesce(ord.cancelled_count, 0),
        'orders_total', coalesce(ord.total_count, 0),
        'gross_cents', case when v_has_sales then 0 else null end,
        'rating_avg', null,
        'rating_count', 0
      )
      order by pr_row.created_at desc, pr_row.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows pr_row
  left join lateral (
    select
      count(*) filter (where pr.active is true)::bigint as active_count,
      count(*)::bigint as total_count
    from public.uzta_products pr
    where pr.producer_id = pr_row.id
  ) prod on true
  left join lateral (
    select
      count(*) filter (where o.status = 'Pendiente')::bigint as pending_count,
      count(*) filter (where o.status = 'Completado')::bigint as completed_count,
      count(*) filter (where o.status = 'Cancelado')::bigint as cancelled_count,
      count(*)::bigint as total_count
    from public.uzta_orders o
    where o.producer_id = pr_row.id
  ) ord on true;

  -- Enrich page rows with optional tables inside IF blocks (safe on partial schemas).
  if v_has_apps and pg_catalog.jsonb_array_length(v_items) > 0 then
    select coalesce(
      pg_catalog.jsonb_agg(
        (elem.val || coalesce(
          (
            select pg_catalog.jsonb_build_object(
              'has_application', true,
              'application_status', a.status,
              'is_legacy', coalesce(a.legacy, false)
            )
            from public.uzta_producer_applications a
            where a.user_id = (elem.val ->> 'owner_id')::uuid
            order by a.created_at desc, a.id desc
            limit 1
          ),
          '{}'::jsonb
        ))
        order by elem.ord
      ),
      '[]'::jsonb
    ) into v_items
    from pg_catalog.jsonb_array_elements(v_items) with ordinality as elem(val, ord);
  end if;

  if v_has_sales and pg_catalog.jsonb_array_length(v_items) > 0 then
    select coalesce(
      pg_catalog.jsonb_agg(
        (elem.val || pg_catalog.jsonb_build_object(
          'gross_cents', coalesce(
            (
              select sum(s.gross_cents)::bigint
              from public.uzta_sales s
              where s.producer_id = (elem.val ->> 'id')::uuid
                and not (
                  v_has_comm_events and exists (
                    select 1
                    from public.uzta_commission_events e
                    where e.sale_id = s.id and e.kind = 'void'
                  )
                )
            ),
            0
          )
        ))
        order by elem.ord
      ),
      '[]'::jsonb
    ) into v_items
    from pg_catalog.jsonb_array_elements(v_items) with ordinality as elem(val, ord);
  end if;

  if v_has_reviews and pg_catalog.jsonb_array_length(v_items) > 0 then
    select coalesce(
      pg_catalog.jsonb_agg(
        (elem.val || coalesce(
          (
            select pg_catalog.jsonb_build_object(
              'rating_avg', round(avg(r.rating), 2),
              'rating_count', count(*)::bigint
            )
            from public.uzta_reviews r
            where r.producer_id = (elem.val ->> 'id')::uuid
            having count(*) > 0
          ),
          pg_catalog.jsonb_build_object('rating_avg', null, 'rating_count', 0)
        ))
        order by elem.ord
      ),
      '[]'::jsonb
    ) into v_items
    from pg_catalog.jsonb_array_elements(v_items) with ordinality as elem(val, ord);
  end if;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total,
    'examples_included', p_include_examples,
    'detected_examples', v_detected_examples,
    'sales_available', v_has_sales,
    'reviews_available', v_has_reviews
  );
end;
$$;
revoke all on function uzta_private.admin_list_producers_v2(text, boolean, text, boolean, boolean, boolean, uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_producers_v2(text, boolean, text, boolean, boolean, boolean, uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_producers_v2(
  p_query text default null,
  p_active boolean default null,
  p_seller_type text default null,
  p_ecological boolean default null,
  p_has_products boolean default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_producers_v2(
    p_query,
    p_active,
    p_seller_type,
    p_ecological,
    p_has_products,
    p_include_examples,
    p_exclude_producer_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_producers_v2(text, boolean, text, boolean, boolean, boolean, uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_producers_v2(text, boolean, text, boolean, boolean, boolean, uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Full producer profile sheet (bounded related records, zero PII emails)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_get_producer_profile(
  p_producer_id uuid,
  p_days integer default 90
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

  v_farm public.uzta_producers%rowtype;
  v_app jsonb := null;

  v_has_availability boolean := false;
  v_has_opening_hours boolean := false;
  v_has_generated_col boolean := false;
  v_has_apps boolean := pg_catalog.to_regclass('public.uzta_producer_applications') is not null;
  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_comm_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
  v_has_reviews boolean := pg_catalog.to_regclass('public.uzta_reviews') is not null;
  v_has_slots boolean := pg_catalog.to_regclass('public.uzta_pickup_slots') is not null;

  v_opening_hours jsonb := null;

  v_prod_active bigint := 0;
  v_prod_hidden bigint := 0;
  v_prod_available bigint := 0;
  v_prod_upcoming bigint := 0;
  v_prod_sold_out bigint := 0;
  v_products_list jsonb := '[]'::jsonb;

  v_ord_pending bigint := 0;
  v_ord_completed bigint := 0;
  v_ord_cancelled bigint := 0;
  v_ord_overdue bigint := 0;
  v_ord_upcoming bigint := 0;
  v_orders_list jsonb := '[]'::jsonb;
  v_pickups_list jsonb := '[]'::jsonb;

  v_slots_manual bigint := 0;
  v_slots_generated bigint := 0;

  v_rev_gross_all bigint := 0;
  v_rev_sales_all bigint := 0;
  v_rev_voided_all bigint := 0;
  v_sales_series jsonb := '[]'::jsonb;

  v_reviews_json jsonb;
  v_rev_avg numeric := null;
  v_rev_total bigint := 0;
  v_s1 bigint := 0;
  v_s2 bigint := 0;
  v_s3 bigint := 0;
  v_s4 bigint := 0;
  v_s5 bigint := 0;
  v_reviews_list jsonb := '[]'::jsonb;

  v_recent_activity jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_producer_id is null then
    raise exception 'Producer identifier required' using errcode = '22023';
  end if;
  if p_days is null or p_days not in (30, 90) then
    raise exception 'Period must be 30 or 90 days' using errcode = '22023';
  end if;

  select * into v_farm from public.uzta_producers where id = p_producer_id;
  if not found then
    raise exception 'Producer not found' using errcode = 'P0002';
  end if;

  v_start_day := v_today - (p_days - 1);
  v_start_ts := (v_start_day::timestamp at time zone 'UTC');
  v_end_ts := ((v_today + 1)::timestamp at time zone 'UTC');

  -- Optional opening_hours column (added in later migration)
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uzta_producers' and column_name = 'opening_hours'
  ) into v_has_opening_hours;
  if v_has_opening_hours then
    select to_jsonb(p.opening_hours) into v_opening_hours
    from public.uzta_producers p where p.id = v_farm.id;
  end if;

  -- Latest producer application
  if v_has_apps then
    select pg_catalog.jsonb_build_object(
      'id', a.id,
      'status', a.status,
      'legacy', coalesce(a.legacy, false),
      'decided_at', a.decided_at,
      'reason', a.reason
    ) into v_app
    from public.uzta_producer_applications a
    where a.user_id = v_farm.owner_id
    order by a.created_at desc, a.id desc
    limit 1;
  end if;

  -- Products summary + bounded list (max 25)
  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'uzta_products' and column_name = 'availability'
  ) into v_has_availability;

  if v_has_availability then
    select
      count(*) filter (where pr.active is true),
      count(*) filter (where pr.active is not true),
      count(*) filter (where pr.active is true and pr.availability = 'available' and pr.stock_units > 0),
      count(*) filter (where pr.active is true and pr.availability = 'upcoming'),
      count(*) filter (where pr.active is true and pr.stock_units = 0 and pr.availability <> 'upcoming')
    into v_prod_active, v_prod_hidden, v_prod_available, v_prod_upcoming, v_prod_sold_out
    from public.uzta_products pr
    where pr.producer_id = v_farm.id;

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'name', x.name,
          'category', x.category,
          'price_cents', x.price_cents,
          'unit', x.unit,
          'stock_units', x.stock_units,
          'availability', x.availability,
          'active', x.active,
          'created_at', x.created_at
        )
        order by x.active desc, x.created_at desc, x.id desc
      ),
      '[]'::jsonb
    ) into v_products_list
    from (
      select pr.id, pr.name, pr.category, pr.price_cents, pr.unit, pr.stock_units, pr.availability, pr.active, pr.created_at
      from public.uzta_products pr
      where pr.producer_id = v_farm.id
      order by pr.active desc, pr.created_at desc, pr.id desc
      limit 25
    ) x;
  else
    select
      count(*) filter (where pr.active is true),
      count(*) filter (where pr.active is not true),
      count(*) filter (where pr.active is true and pr.stock_units > 0),
      0::bigint,
      count(*) filter (where pr.active is true and pr.stock_units = 0)
    into v_prod_active, v_prod_hidden, v_prod_available, v_prod_upcoming, v_prod_sold_out
    from public.uzta_products pr
    where pr.producer_id = v_farm.id;

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'name', x.name,
          'category', x.category,
          'price_cents', x.price_cents,
          'unit', x.unit,
          'stock_units', x.stock_units,
          'availability', case when x.stock_units > 0 then 'available' else 'sold_out' end,
          'active', x.active,
          'created_at', x.created_at
        )
        order by x.active desc, x.created_at desc, x.id desc
      ),
      '[]'::jsonb
    ) into v_products_list
    from (
      select pr.id, pr.name, pr.category, pr.price_cents, pr.unit, pr.stock_units, pr.active, pr.created_at
      from public.uzta_products pr
      where pr.producer_id = v_farm.id
      order by pr.active desc, pr.created_at desc, pr.id desc
      limit 25
    ) x;
  end if;

  -- Orders summary + bounded recent orders (max 20) + pending pickups (max 15)
  select
    count(*) filter (where o.status = 'Pendiente'),
    count(*) filter (where o.status = 'Completado'),
    count(*) filter (where o.status = 'Cancelado'),
    count(*) filter (where o.status = 'Pendiente' and o.pickup_ends_at < v_now),
    count(*) filter (where o.status = 'Pendiente' and o.pickup_ends_at >= v_now)
  into v_ord_pending, v_ord_completed, v_ord_cancelled, v_ord_overdue, v_ord_upcoming
  from public.uzta_orders o
  where o.producer_id = v_farm.id;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', x.id,
        'status', x.status,
        'total_cents', x.total_cents,
        'pickup_starts_at', x.pickup_starts_at,
        'pickup_ends_at', x.pickup_ends_at,
        'payment_preference', x.payment_preference,
        'created_at', x.created_at,
        'cancelled_at', x.cancelled_at
      )
      order by x.created_at desc, x.id desc
    ),
    '[]'::jsonb
  ) into v_orders_list
  from (
    select
      o.id,
      o.status,
      o.total_cents,
      o.pickup_starts_at,
      o.pickup_ends_at,
      o.payment_preference,
      o.created_at,
      o.cancelled_at
    from public.uzta_orders o
    where o.producer_id = v_farm.id
    order by o.created_at desc, o.id desc
    limit 20
  ) x;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', x.id,
        'total_cents', x.total_cents,
        'pickup_starts_at', x.pickup_starts_at,
        'pickup_ends_at', x.pickup_ends_at,
        'overdue', (x.pickup_ends_at < v_now)
      )
      order by x.pickup_starts_at asc, x.id asc
    ),
    '[]'::jsonb
  ) into v_pickups_list
  from (
    select o.id, o.total_cents, o.pickup_starts_at, o.pickup_ends_at
    from public.uzta_orders o
    where o.producer_id = v_farm.id
      and o.status = 'Pendiente'
    order by o.pickup_starts_at asc, o.id asc
    limit 15
  ) x;

  -- Upcoming pickup slots summary
  if v_has_slots then
    select exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'uzta_pickup_slots' and column_name = 'opening_hours_generated'
    ) into v_has_generated_col;

    if v_has_generated_col then
      select
        count(*) filter (where active is true and opening_hours_generated is not true),
        count(*) filter (where active is true and opening_hours_generated is true)
      into v_slots_manual, v_slots_generated
      from public.uzta_pickup_slots
      where producer_id = v_farm.id and starts_at > v_now;
    else
      select count(*) into v_slots_manual
      from public.uzta_pickup_slots
      where producer_id = v_farm.id and active is true and starts_at > v_now;
    end if;
  end if;

  -- Revenue & daily completed sales series (non-voided uzta_sales)
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'day', to_char(d.day, 'YYYY-MM-DD'),
        'gross_cents', 0,
        'sales_count', 0
      )
      order by d.day asc
    ),
    '[]'::jsonb
  ) into v_sales_series
  from pg_catalog.generate_series(v_start_day, v_today, interval '1 day') as d(day);

  if v_has_sales then
    with sales_base as (
      select
        s.id,
        s.completed_at,
        s.gross_cents,
        case
          when v_has_comm_events then exists (
            select 1 from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'void'
          )
          else false
        end as is_voided
      from public.uzta_sales s
      where s.producer_id = v_farm.id
    )
    select
      coalesce(sum(gross_cents) filter (where not is_voided), 0),
      count(*) filter (where not is_voided),
      count(*) filter (where is_voided)
    into v_rev_gross_all, v_rev_sales_all, v_rev_voided_all
    from sales_base;

    with sales_days as (
      select
        to_char((s.completed_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day_key,
        coalesce(sum(s.gross_cents), 0)::bigint as gross_cents,
        count(*)::bigint as sales_count
      from public.uzta_sales s
      where s.producer_id = v_farm.id
        and s.completed_at >= v_start_ts
        and s.completed_at < v_end_ts
        and not (
          v_has_comm_events and exists (
            select 1 from public.uzta_commission_events e
            where e.sale_id = s.id and e.kind = 'void'
          )
        )
      group by 1
    )
    select coalesce(
      pg_catalog.jsonb_agg(
        (elem.val || pg_catalog.jsonb_build_object(
          'gross_cents', coalesce(sd.gross_cents, 0),
          'sales_count', coalesce(sd.sales_count, 0)
        ))
        order by elem.ord
      ),
      '[]'::jsonb
    ) into v_sales_series
    from pg_catalog.jsonb_array_elements(v_sales_series) with ordinality as elem(val, ord)
    left join sales_days sd on sd.day_key = elem.val ->> 'day';
  end if;

  -- Reviews summary, star distribution, and latest 10 (no buyer IDs/emails)
  if v_has_reviews then
    select
      round(avg(r.rating), 2),
      count(*),
      count(*) filter (where r.rating = 1),
      count(*) filter (where r.rating = 2),
      count(*) filter (where r.rating = 3),
      count(*) filter (where r.rating = 4),
      count(*) filter (where r.rating = 5)
    into v_rev_avg, v_rev_total, v_s1, v_s2, v_s3, v_s4, v_s5
    from public.uzta_reviews r
    where r.producer_id = v_farm.id;

    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', x.id,
          'order_id', x.order_id,
          'rating', x.rating,
          'comment', x.comment,
          'comment_hidden', x.comment_hidden,
          'created_at', x.created_at
        )
        order by x.created_at desc, x.id desc
      ),
      '[]'::jsonb
    ) into v_reviews_list
    from (
      select r.id, r.order_id, r.rating, r.comment, r.comment_hidden, r.created_at
      from public.uzta_reviews r
      where r.producer_id = v_farm.id
      order by r.created_at desc, r.id desc
      limit 10
    ) x;

    v_reviews_json := pg_catalog.jsonb_build_object(
      'available', true,
      'average', v_rev_avg,
      'total', v_rev_total,
      'distribution', pg_catalog.jsonb_build_object(
        's1', v_s1, 's2', v_s2, 's3', v_s3, 's4', v_s4, 's5', v_s5
      ),
      'items', v_reviews_list
    );
  else
    v_reviews_json := pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table');
  end if;

  -- Recent business activity strictly for THIS producer (excludes admin_audit_log)
  v_recent_activity := '[]'::jsonb;

  if v_has_sales then
    select v_recent_activity || coalesce(
      pg_catalog.jsonb_agg(ev_json order by ev_at desc, ev_id desc),
      '[]'::jsonb
    ) into v_recent_activity
    from (
      select
        case
          when o.status = 'Completado' then coalesce(s.completed_at, o.created_at)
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
          'title', o.status,
          'amount_cents', case
            when o.status = 'Completado' then coalesce(s.gross_cents, o.total_cents)::bigint
            else o.total_cents::bigint
          end,
          'rating', null,
          'occurred_at', case
            when o.status = 'Completado' then coalesce(s.completed_at, o.created_at)
            when o.status = 'Cancelado' then coalesce(o.cancelled_at, o.created_at)
            else o.created_at
          end
        ) as ev_json
      from public.uzta_orders o
      left join public.uzta_sales s on s.order_id = o.id
      where o.producer_id = v_farm.id
      order by ev_at desc, o.id desc
      limit 12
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
          'title', o.status,
          'amount_cents', o.total_cents::bigint,
          'rating', null,
          'occurred_at', case
            when o.status = 'Cancelado' then coalesce(o.cancelled_at, o.created_at)
            else o.created_at
          end
        ) as ev_json
      from public.uzta_orders o
      where o.producer_id = v_farm.id
      order by ev_at desc, o.id desc
      limit 12
    ) sub_orders;
  end if;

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
        'amount_cents', pr.price_cents::bigint,
        'rating', null,
        'occurred_at', pr.created_at
      ) as ev_json
    from public.uzta_products pr
    where pr.producer_id = v_farm.id
    order by pr.created_at desc, pr.id desc
    limit 12
  ) sub_products;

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
          'title', left(r.comment, 90),
          'amount_cents', null,
          'rating', r.rating,
          'occurred_at', r.created_at
        ) as ev_json
      from public.uzta_reviews r
      where r.producer_id = v_farm.id
      order by r.created_at desc, r.id desc
      limit 10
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
    'opening_hours', v_opening_hours,
    'created_at', v_farm.created_at,
    'application', v_app,
    'period_days', p_days,
    'products', pg_catalog.jsonb_build_object(
      'active', v_prod_active,
      'available_in_stock', v_prod_available,
      'upcoming', v_prod_upcoming,
      'sold_out_active', v_prod_sold_out,
      'hidden', v_prod_hidden,
      'total', v_prod_active + v_prod_hidden,
      'items', v_products_list
    ),
    'orders', pg_catalog.jsonb_build_object(
      'pending', v_ord_pending,
      'completed', v_ord_completed,
      'cancelled', v_ord_cancelled,
      'overdue_pending', v_ord_overdue,
      'upcoming_pending', v_ord_upcoming,
      'total', v_ord_pending + v_ord_completed + v_ord_cancelled,
      'items', v_orders_list
    ),
    'pickups', pg_catalog.jsonb_build_object(
      'active_manual_upcoming', v_slots_manual,
      'active_generated_upcoming', v_slots_generated,
      'generated_slots_supported', v_has_generated_col,
      'items', v_pickups_list
    ),
    'revenue', case
      when v_has_sales then pg_catalog.jsonb_build_object(
        'available', true,
        'gross_cents_all', v_rev_gross_all,
        'sales_count_all', v_rev_sales_all,
        'voided_count_all', v_rev_voided_all,
        'series', v_sales_series
      )
      else pg_catalog.jsonb_build_object('available', false, 'reason', 'missing_table')
    end,
    'reviews', v_reviews_json,
    'recent_activity', v_recent_activity
  );
end;
$$;
revoke all on function uzta_private.admin_get_producer_profile(uuid, integer)
  from public, anon;
grant execute on function uzta_private.admin_get_producer_profile(uuid, integer)
  to authenticated;

create function public.uzta_admin_get_producer_profile(
  p_producer_id uuid,
  p_days integer default 90
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_get_producer_profile(p_producer_id, p_days);
$$;
revoke all on function public.uzta_admin_get_producer_profile(uuid, integer)
  from public, anon;
grant execute on function public.uzta_admin_get_producer_profile(uuid, integer)
  to authenticated;

notify pgrst, 'reload schema';
