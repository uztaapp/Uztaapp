-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Block 5: Reviews (Reseñas) & Operational Incidents (Incidencias) for /admin.
--
-- Strictly additive: zero ALTER TABLE statements, zero new generic incidents table.
-- Preserves all Phase A, Phase B, Block 1, Block 2, Block 3, and Block 4 RPCs untouched.
-- Reuses existing uzta_private.commission_admins / commission_is_admin() and
-- append-only uzta_private.admin_audit_log / write_admin_audit().
--
-- Safety guarantees:
--   - Review moderation ONLY toggles public.uzta_reviews.comment_hidden (never deletes
--     reviews, never changes rating, never stores comment text or buyer_id in audit log).
--   - Overflow resolution ONLY sets uzta_private.stock_restoration_overflow.resolved_at
--     (never alters stock_units, never alters orders/reservations, never deletes rows).
--   - Both mutations lock the row FOR UPDATE and write admin_audit_log atomically
--     in the same transaction.
--   - Overdue pickups are NEVER inferred as completed; they remain 'pending'.
--   - Buyer / author privacy: only masked author_ref is returned, never raw buyer_id.

-- ---------------------------------------------------------------------------
-- 1. Global paginated reviews list (read-only)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_reviews(
  p_query text default null,
  p_producer_id uuid default null,
  p_rating integer default null,
  p_visibility text default 'all',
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
  v_query text := nullif(btrim(coalesce(p_query, '')), '');
  v_pattern text;
  v_visibility text := coalesce(nullif(btrim(coalesce(p_visibility, '')), ''), 'all');
  v_sort text := coalesce(nullif(btrim(coalesce(p_sort, '')), ''), 'recent');
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_has_reviews boolean := pg_catalog.to_regclass('public.uzta_reviews') is not null;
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
  if p_rating is not null and p_rating not between 1 and 5 then
    raise exception 'Rating must be between 1 and 5' using errcode = '22023';
  end if;
  if v_visibility not in ('all', 'visible', 'hidden') then
    raise exception 'Invalid visibility filter' using errcode = '22023';
  end if;
  if v_sort not in ('recent', 'oldest', 'rating_asc', 'rating_desc') then
    raise exception 'Invalid sort order' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  if not v_has_reviews then
    return pg_catalog.jsonb_build_object(
      'reviews_available', false,
      'moderation_available', false,
      'items', '[]'::jsonb,
      'total', 0,
      'limit', p_limit,
      'offset', p_offset,
      'has_more', false,
      'examples_included', p_include_examples,
      'detected_examples', 0
    );
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  if pg_catalog.cardinality(v_raw_ex_farm) > 0 or pg_catalog.cardinality(v_raw_ex_prod) > 0 then
    select count(*) into v_detected_examples
    from public.uzta_reviews r
    where r.producer_id = any(v_raw_ex_farm)
       or exists (
         select 1 from public.uzta_order_items oi
         where oi.order_id = r.order_id and oi.product_id = any(v_raw_ex_prod)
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

  select count(*) into v_total
  from public.uzta_reviews r
  left join public.uzta_producers p on p.id = r.producer_id
  where not (r.producer_id = any(v_ex_farm))
    and not exists (
      select 1 from public.uzta_order_items oi
      where oi.order_id = r.order_id and oi.product_id = any(v_ex_prod)
    )
    and (p_producer_id is null or r.producer_id = p_producer_id)
    and (p_rating is null or r.rating = p_rating)
    and (
      v_visibility = 'all'
      or (v_visibility = 'visible' and not r.comment_hidden)
      or (v_visibility = 'hidden' and r.comment_hidden)
    )
    and (
      v_pattern is null
      or coalesce(p.name, '') ilike v_pattern escape '\'
      or coalesce(r.comment, '') ilike v_pattern escape '\'
    );

  with page_rows as (
    select
      r.id,
      r.order_id,
      r.buyer_id,
      r.producer_id,
      coalesce(p.name, 'Productor') as producer_name,
      r.rating,
      r.comment,
      r.comment_hidden,
      r.created_at,
      (
        r.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = r.order_id and oi.product_id = any(v_raw_ex_prod)
        )
      ) as is_example
    from public.uzta_reviews r
    left join public.uzta_producers p on p.id = r.producer_id
    where not (r.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = r.order_id and oi.product_id = any(v_ex_prod)
      )
      and (p_producer_id is null or r.producer_id = p_producer_id)
      and (p_rating is null or r.rating = p_rating)
      and (
        v_visibility = 'all'
        or (v_visibility = 'visible' and not r.comment_hidden)
        or (v_visibility = 'hidden' and r.comment_hidden)
      )
      and (
        v_pattern is null
        or coalesce(p.name, '') ilike v_pattern escape '\'
        or coalesce(r.comment, '') ilike v_pattern escape '\'
      )
    order by
      case when v_sort = 'oldest' then r.created_at end asc nulls last,
      case when v_sort = 'rating_asc' then r.rating end asc nulls last,
      case when v_sort = 'rating_desc' then r.rating end desc nulls last,
      r.created_at desc,
      r.id desc
    limit p_limit
    offset p_offset
  )
  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', r.id,
        'order_id', r.order_id,
        'producer_id', r.producer_id,
        'producer_name', r.producer_name,
        'rating', r.rating,
        'comment', r.comment,
        'comment_hidden', r.comment_hidden,
        'created_at', r.created_at,
        'author_ref', left(r.buyer_id::text, 8) || '…' || right(r.buyer_id::text, 4),
        'is_example', r.is_example,
        'last_moderation', mod_ev.payload
      )
      order by
        case when v_sort = 'oldest' then r.created_at end asc nulls last,
        case when v_sort = 'rating_asc' then r.rating end asc nulls last,
        case when v_sort = 'rating_desc' then r.rating end desc nulls last,
        r.created_at desc,
        r.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from page_rows r
  left join lateral (
    select pg_catalog.jsonb_build_object(
      'action', l.action,
      'reason', l.reason,
      'actor_ref', left(l.actor_id::text, 8) || '…' || right(l.actor_id::text, 4),
      'created_at', l.created_at
    ) as payload
    from uzta_private.admin_audit_log l
    where l.target_table = 'public.uzta_reviews'
      and l.target_id = r.id::text
    order by l.created_at desc, l.id desc
    limit 1
  ) mod_ev on true;

  return pg_catalog.jsonb_build_object(
    'reviews_available', true,
    'moderation_available', true,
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
revoke all on function uzta_private.admin_list_reviews(text, uuid, integer, text, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_reviews(text, uuid, integer, text, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_reviews(
  p_query text default null,
  p_producer_id uuid default null,
  p_rating integer default null,
  p_visibility text default 'all',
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
  select uzta_private.admin_list_reviews(
    p_query,
    p_producer_id,
    p_rating,
    p_visibility,
    p_sort,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_reviews(text, uuid, integer, text, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_reviews(text, uuid, integer, text, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Atomic audited review comment visibility moderation
-- ---------------------------------------------------------------------------

create function uzta_private.admin_set_review_comment_hidden(
  p_review_id uuid,
  p_comment_hidden boolean,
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
  v_review public.uzta_reviews%rowtype;
  v_action text;
  v_audit_id uuid;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_review_id is null or p_comment_hidden is null then
    raise exception 'Review identifier and target visibility required' using errcode = '22023';
  end if;
  if char_length(v_reason) < 1 or char_length(v_reason) > 500 then
    raise exception 'Reason must be between 1 and 500 characters' using errcode = '22023';
  end if;

  select * into v_review
  from public.uzta_reviews
  where id = p_review_id
  for update;

  if not found then
    raise exception 'Review not found' using errcode = 'P0002';
  end if;
  if v_review.comment_hidden is not distinct from p_comment_hidden then
    raise exception 'Review comment is already in requested visibility state' using errcode = '22023';
  end if;

  -- Only toggles comment_hidden. Never deletes the review or alters its rating.
  update public.uzta_reviews
  set comment_hidden = p_comment_hidden
  where id = v_review.id;

  v_action := case
    when p_comment_hidden then 'review.hide_comment'
    else 'review.show_comment'
  end;

  -- Atomic audit entry: omits comment body and buyer_id to minimize personal data.
  v_audit_id := uzta_private.write_admin_audit(
    v_action,
    'public.uzta_reviews',
    v_review.id::text,
    pg_catalog.jsonb_build_object('comment_hidden', v_review.comment_hidden),
    pg_catalog.jsonb_build_object('comment_hidden', p_comment_hidden),
    v_reason
  );

  return pg_catalog.jsonb_build_object(
    'id', v_review.id,
    'previous_comment_hidden', v_review.comment_hidden,
    'comment_hidden', p_comment_hidden,
    'rating_unchanged', v_review.rating,
    'audit_id', v_audit_id
  );
end;
$$;
revoke all on function uzta_private.admin_set_review_comment_hidden(uuid, boolean, text)
  from public, anon;
grant execute on function uzta_private.admin_set_review_comment_hidden(uuid, boolean, text)
  to authenticated;

create function public.uzta_admin_set_review_comment_hidden(
  p_review_id uuid,
  p_comment_hidden boolean,
  p_reason text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.admin_set_review_comment_hidden(p_review_id, p_comment_hidden, p_reason);
$$;
revoke all on function public.uzta_admin_set_review_comment_hidden(uuid, boolean, text)
  from public, anon;
grant execute on function public.uzta_admin_set_review_comment_hidden(uuid, boolean, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Unified operational incidents inbox built strictly from real tables
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_incidents(
  p_type text default 'all',
  p_status text default 'open',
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
  v_type text := coalesce(nullif(btrim(coalesce(p_type, '')), ''), 'all');
  v_status text := coalesce(nullif(btrim(coalesce(p_status, '')), ''), 'open');
  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];
  v_has_overflow boolean := pg_catalog.to_regclass('uzta_private.stock_restoration_overflow') is not null;
  v_has_reviews boolean := pg_catalog.to_regclass('public.uzta_reviews') is not null;
  v_has_apps boolean := pg_catalog.to_regclass('public.uzta_producer_applications') is not null;

  v_c_overflow_open bigint := 0;
  v_c_overflow_resolved bigint := 0;
  v_c_overdue bigint := 0;
  v_c_paused bigint := 0;
  v_c_apps bigint := 0;
  v_c_low_rev bigint := 0;
  v_c_no_prod bigint := 0;
  v_c_sold_out bigint := 0;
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
  if v_type not in (
    'all',
    'stock_overflow',
    'overdue_pickup',
    'paused_producer_pending',
    'pending_application',
    'low_review',
    'active_producer_no_products',
    'sold_out_product'
  ) then
    raise exception 'Invalid incident type filter' using errcode = '22023';
  end if;
  if v_status not in ('open', 'resolved', 'all') then
    raise exception 'Invalid incident status filter' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  if v_has_overflow then
    select
      count(*) filter (where ov.resolved_at is null),
      count(*) filter (where ov.resolved_at is not null)
    into v_c_overflow_open, v_c_overflow_resolved
    from uzta_private.stock_restoration_overflow ov
    join public.uzta_orders o on o.id = ov.order_id
    where not (o.producer_id = any(v_ex_farm))
      and not (ov.product_id = any(v_ex_prod));
  end if;

  select count(*) into v_c_overdue
  from public.uzta_orders o
  where o.status = 'Pendiente'
    and o.pickup_ends_at < v_now
    and not (o.producer_id = any(v_ex_farm))
    and not exists (
      select 1 from public.uzta_order_items oi
      where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
    );

  select count(*) into v_c_paused
  from public.uzta_producers p
  where p.active is not true
    and not (p.id = any(v_ex_farm))
    and exists (
      select 1 from public.uzta_orders o
      where o.producer_id = p.id
        and o.status = 'Pendiente'
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
        )
    );

  if v_has_apps then
    select count(*) into v_c_apps
    from public.uzta_producer_applications a
    where a.status in ('pending', 'needs_info');
  end if;

  if v_has_reviews then
    select count(*) into v_c_low_rev
    from public.uzta_reviews r
    where r.rating <= 2
      and not (r.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = r.order_id and oi.product_id = any(v_ex_prod)
      );
  end if;

  select count(*) into v_c_no_prod
  from public.uzta_producers p
  where p.active is true
    and not (p.id = any(v_ex_farm))
    and not exists (
      select 1 from public.uzta_products pr
      where pr.producer_id = p.id and pr.active is true
    );

  select count(*) into v_c_sold_out
  from public.uzta_products pr
  join public.uzta_producers p on p.id = pr.producer_id
  where pr.active is true
    and pr.stock_units = 0
    and pr.availability <> 'upcoming'
    and not (pr.producer_id = any(v_ex_farm))
    and not (pr.id = any(v_ex_prod));

  with all_incidents as (
    select
      'stock_overflow:' || ov.id::text as incident_key,
      'stock_overflow'::text as incident_type,
      case when ov.resolved_at is null then 'pending' else 'resolved' end::text as status,
      'urgent'::text as severity,
      1 as severity_rank,
      ov.created_at as occurred_at,
      coalesce(pr.name, 'Producto') || ' (+' || ov.overflow_units::text || ' u.)' as title,
      case
        when ov.resolved_at is null then 'Excedente al restaurar stock tras cancelación. Requiere revisión manual; no se modifica stock automáticamente.'
        else 'Marcada como resuelta mediante registro auditado. No implicó cambios automáticos de stock.'
      end::text as description,
      o.producer_id,
      coalesce(p.name, o.producer_name)::text as producer_name,
      ov.order_id,
      ov.product_id,
      pr.name::text as product_name,
      null::uuid as review_id,
      ov.id as overflow_id,
      ov.overflow_units,
      null::bigint as pending_orders_count,
      null::smallint as rating,
      null::boolean as comment_hidden,
      ov.resolved_at,
      (o.producer_id = any(v_raw_ex_farm) or ov.product_id = any(v_raw_ex_prod)) as is_example
    from uzta_private.stock_restoration_overflow ov
    join public.uzta_orders o on o.id = ov.order_id
    left join public.uzta_products pr on pr.id = ov.product_id
    left join public.uzta_producers p on p.id = o.producer_id
    where v_has_overflow
      and not (o.producer_id = any(v_ex_farm))
      and not (ov.product_id = any(v_ex_prod))

    union all

    select
      'overdue_pickup:' || o.id::text,
      'overdue_pickup',
      'pending',
      'urgent',
      2,
      o.pickup_ends_at,
      'Recogida vencida · ' || o.producer_name,
      'La ventana de recogida finalizó y el pedido sigue en estado Pendiente. Nunca se asume completado.',
      o.producer_id,
      o.producer_name,
      o.id,
      null::uuid,
      null::text,
      null::uuid,
      null::uuid,
      null::integer,
      null::bigint,
      null::smallint,
      null::boolean,
      null::timestamptz,
      (
        o.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_raw_ex_prod)
        )
      )
    from public.uzta_orders o
    where o.status = 'Pendiente'
      and o.pickup_ends_at < v_now
      and not (o.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )

    union all

    select
      'paused_producer_pending:' || p.id::text,
      'paused_producer_pending',
      'pending',
      'warn',
      3,
      agg.earliest_pickup,
      p.name,
      'Productor pausado en tienda con ' || agg.pending_cnt::text || ' pedido(s) pendiente(s) de seguimiento.',
      p.id,
      p.name,
      null::uuid,
      null::uuid,
      null::text,
      null::uuid,
      null::uuid,
      null::integer,
      agg.pending_cnt,
      null::smallint,
      null::boolean,
      null::timestamptz,
      (p.id = any(v_raw_ex_farm))
    from public.uzta_producers p
    join lateral (
      select count(*)::bigint as pending_cnt, min(o.pickup_starts_at) as earliest_pickup
      from public.uzta_orders o
      where o.producer_id = p.id
        and o.status = 'Pendiente'
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
        )
    ) agg on agg.pending_cnt > 0
    where p.active is not true
      and not (p.id = any(v_ex_farm))

    union all

    select
      'pending_application:' || a.id::text,
      'pending_application',
      'pending',
      'urgent',
      2,
      a.created_at,
      a.activity_name,
      case
        when a.status = 'needs_info' then 'Solicitud de alta con información solicitada pendiente de respuesta.'
        else 'Solicitud de alta de productor pendiente de revisión.'
      end,
      null::uuid,
      a.activity_name,
      null::uuid,
      null::uuid,
      null::text,
      null::uuid,
      null::uuid,
      null::integer,
      null::bigint,
      null::smallint,
      null::boolean,
      null::timestamptz,
      false
    from public.uzta_producer_applications a
    where v_has_apps
      and a.status in ('pending', 'needs_info')

    union all

    select
      'low_review:' || r.id::text,
      'low_review',
      'pending',
      'warn',
      4,
      r.created_at,
      coalesce(p.name, 'Productor') || ' · ' || r.rating::text || '/5',
      case
        when r.comment_hidden then 'Reseña de valoración baja (comentario actualmente oculto).'
        when r.comment <> '' then 'Reseña de valoración baja con comentario visible.'
        else 'Reseña de valoración baja sin comentario.'
      end,
      r.producer_id,
      coalesce(p.name, 'Productor'),
      r.order_id,
      null::uuid,
      null::text,
      r.id,
      null::uuid,
      null::integer,
      null::bigint,
      r.rating,
      r.comment_hidden,
      null::timestamptz,
      (
        r.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = r.order_id and oi.product_id = any(v_raw_ex_prod)
        )
      )
    from public.uzta_reviews r
    left join public.uzta_producers p on p.id = r.producer_id
    where v_has_reviews
      and r.rating <= 2
      and not (r.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = r.order_id and oi.product_id = any(v_ex_prod)
      )

    union all

    select
      'active_producer_no_products:' || p.id::text,
      'active_producer_no_products',
      'pending',
      'info',
      5,
      p.created_at,
      p.name,
      'Productor visible en tienda pero sin ningún producto activo publicado.',
      p.id,
      p.name,
      null::uuid,
      null::uuid,
      null::text,
      null::uuid,
      null::uuid,
      null::integer,
      null::bigint,
      null::smallint,
      null::boolean,
      null::timestamptz,
      (p.id = any(v_raw_ex_farm))
    from public.uzta_producers p
    where p.active is true
      and not (p.id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_products pr
        where pr.producer_id = p.id and pr.active is true
      )

    union all

    select
      'sold_out_product:' || pr.id::text,
      'sold_out_product',
      'pending',
      'info',
      6,
      pr.created_at,
      pr.name,
      'Producto activo con stock 0 (no marcado como próximamente).',
      pr.producer_id,
      p.name,
      null::uuid,
      pr.id,
      pr.name,
      null::uuid,
      null::uuid,
      null::integer,
      null::bigint,
      null::smallint,
      null::boolean,
      null::timestamptz,
      (pr.producer_id = any(v_raw_ex_farm) or pr.id = any(v_raw_ex_prod))
    from public.uzta_products pr
    join public.uzta_producers p on p.id = pr.producer_id
    where pr.active is true
      and pr.stock_units = 0
      and pr.availability <> 'upcoming'
      and not (pr.producer_id = any(v_ex_farm))
      and not (pr.id = any(v_ex_prod))
  ),
  filtered as (
    select *
    from all_incidents i
    where (v_type = 'all' or i.incident_type = v_type)
      and (
        v_status = 'all'
        or (v_status = 'open' and i.status = 'pending')
        or (v_status = 'resolved' and i.status = 'resolved')
      )
  ),
  counted as (
    select count(*)::bigint as total from filtered
  ),
  page_rows as (
    select *
    from filtered i
    order by
      case when i.status = 'pending' then 0 else 1 end asc,
      i.severity_rank asc,
      i.occurred_at desc,
      i.incident_key asc
    limit p_limit
    offset p_offset
  )
  select
    (select total from counted),
    coalesce(
      (
        select pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object(
            'incident_key', r.incident_key,
            'incident_type', r.incident_type,
            'status', r.status,
            'severity', r.severity,
            'occurred_at', r.occurred_at,
            'title', r.title,
            'description', r.description,
            'producer_id', r.producer_id,
            'producer_name', r.producer_name,
            'order_id', r.order_id,
            'product_id', r.product_id,
            'product_name', r.product_name,
            'review_id', r.review_id,
            'overflow_id', r.overflow_id,
            'overflow_units', r.overflow_units,
            'pending_orders_count', r.pending_orders_count,
            'rating', r.rating,
            'comment_hidden', r.comment_hidden,
            'resolved_at', r.resolved_at,
            'resolution_audit', res_ev.payload,
            'is_example', r.is_example
          )
          order by
            case when r.status = 'pending' then 0 else 1 end asc,
            r.severity_rank asc,
            r.occurred_at desc,
            r.incident_key asc
        )
        from page_rows r
        left join lateral (
          select pg_catalog.jsonb_build_object(
            'actor_ref', left(l.actor_id::text, 8) || '…' || right(l.actor_id::text, 4),
            'reason', l.reason,
            'created_at', l.created_at
          ) as payload
          from uzta_private.admin_audit_log l
          where r.overflow_id is not null
            and l.target_table = 'uzta_private.stock_restoration_overflow'
            and l.target_id = r.overflow_id::text
          order by l.created_at desc, l.id desc
          limit 1
        ) res_ev on true
      ),
      '[]'::jsonb
    )
  into v_total, v_items;

  return pg_catalog.jsonb_build_object(
    'generated_at', v_now,
    'capabilities', pg_catalog.jsonb_build_object(
      'stock_overflow_available', v_has_overflow,
      'stock_overflow_mark_resolved', v_has_overflow,
      'stock_overflow_reviewed_state', false,
      'auto_stock_restore', false,
      'generic_incidents_table', false
    ),
    'counts', pg_catalog.jsonb_build_object(
      'stock_overflow_open', v_c_overflow_open,
      'stock_overflow_resolved', v_c_overflow_resolved,
      'overdue_pickup', v_c_overdue,
      'paused_producer_pending', v_c_paused,
      'pending_application', v_c_apps,
      'low_review', v_c_low_rev,
      'active_producer_no_products', v_c_no_prod,
      'sold_out_product', v_c_sold_out,
      'total_open', (
        v_c_overflow_open + v_c_overdue + v_c_paused +
        v_c_apps + v_c_low_rev + v_c_no_prod + v_c_sold_out
      )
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
revoke all on function uzta_private.admin_list_incidents(text, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_incidents(text, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

create function public.uzta_admin_list_incidents(
  p_type text default 'all',
  p_status text default 'open',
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
  select uzta_private.admin_list_incidents(
    p_type,
    p_status,
    p_include_examples,
    p_exclude_producer_ids,
    p_exclude_product_ids,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_incidents(text, text, boolean, uuid[], uuid[], integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_incidents(text, text, boolean, uuid[], uuid[], integer, integer)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Atomic audited resolution of stock_restoration_overflow (no stock mutation)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_resolve_stock_overflow(
  p_overflow_id uuid,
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
  v_row uzta_private.stock_restoration_overflow%rowtype;
  v_resolved_at timestamptz := pg_catalog.now();
  v_audit_id uuid;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_overflow_id is null then
    raise exception 'Overflow identifier required' using errcode = '22023';
  end if;
  if char_length(v_reason) < 1 or char_length(v_reason) > 500 then
    raise exception 'Reason must be between 1 and 500 characters' using errcode = '22023';
  end if;

  select * into v_row
  from uzta_private.stock_restoration_overflow
  where id = p_overflow_id
  for update;

  if not found then
    raise exception 'Overflow incident not found' using errcode = 'P0002';
  end if;
  if v_row.resolved_at is not null then
    raise exception 'Overflow incident is already resolved' using errcode = '22023';
  end if;

  -- Only marks resolved_at. Never alters stock_units, orders, or deletes the row.
  update uzta_private.stock_restoration_overflow
  set resolved_at = v_resolved_at
  where id = v_row.id;

  v_audit_id := uzta_private.write_admin_audit(
    'stock_overflow.resolve',
    'uzta_private.stock_restoration_overflow',
    v_row.id::text,
    pg_catalog.jsonb_build_object(
      'resolved_at', null,
      'overflow_units', v_row.overflow_units
    ),
    pg_catalog.jsonb_build_object(
      'resolved_at', v_resolved_at,
      'overflow_units', v_row.overflow_units
    ),
    v_reason
  );

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'order_id', v_row.order_id,
    'product_id', v_row.product_id,
    'overflow_units', v_row.overflow_units,
    'resolved_at', v_resolved_at,
    'audit_id', v_audit_id,
    'stock_modified', false
  );
end;
$$;
revoke all on function uzta_private.admin_resolve_stock_overflow(uuid, text)
  from public, anon;
grant execute on function uzta_private.admin_resolve_stock_overflow(uuid, text)
  to authenticated;

create function public.uzta_admin_resolve_stock_overflow(
  p_overflow_id uuid,
  p_reason text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.admin_resolve_stock_overflow(p_overflow_id, p_reason);
$$;
revoke all on function public.uzta_admin_resolve_stock_overflow(uuid, text)
  from public, anon;
grant execute on function public.uzta_admin_resolve_stock_overflow(uuid, text)
  to authenticated;

notify pgrst, 'reload schema';
