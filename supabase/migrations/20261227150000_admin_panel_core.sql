-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Phase A: Admin panel core infrastructure.
--
-- Reuses existing uzta_private.commission_admins and uzta_private.commission_is_admin().
-- Does NOT introduce new admin roles, self-granting mechanisms, or modifications to
-- existing tables, flags, commissions, markets, or legal approvals.
--
-- All internal tables and helpers live in uzta_private with RLS enabled and zero direct
-- privileges for public, anon, or authenticated. Public wrappers use SECURITY INVOKER
-- with an empty search_path and verify admin status inside PostgreSQL.

-- ---------------------------------------------------------------------------
-- 1. Append-only administrative audit log (uzta_private.admin_audit_log)
-- ---------------------------------------------------------------------------

create table uzta_private.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id),
  action text not null
    constraint admin_audit_action_valid
    check (action ~ '^[a-z0-9_.:-]{2,80}$'),
  target_table text not null
    constraint admin_audit_target_table_valid
    check (target_table ~ '^[a-z0-9_.-]{2,100}$'),
  target_id text not null
    constraint admin_audit_target_id_valid
    check (char_length(btrim(target_id)) between 1 and 128),
  before_state jsonb
    constraint admin_audit_before_state_valid
    check (
      before_state is null
      or (
        pg_catalog.jsonb_typeof(before_state) = 'object'
        and pg_catalog.octet_length(before_state::text) <= 8192
      )
    ),
  after_state jsonb
    constraint admin_audit_after_state_valid
    check (
      after_state is null
      or (
        pg_catalog.jsonb_typeof(after_state) = 'object'
        and pg_catalog.octet_length(after_state::text) <= 8192
      )
    ),
  reason text not null default ''
    constraint admin_audit_reason_length
    check (char_length(reason) <= 500),
  created_at timestamptz not null default pg_catalog.now()
);

create index admin_audit_log_created_idx
  on uzta_private.admin_audit_log (created_at desc, id desc);
create index admin_audit_log_action_idx
  on uzta_private.admin_audit_log (action, created_at desc);
create index admin_audit_log_target_idx
  on uzta_private.admin_audit_log (target_table, target_id, created_at desc);

alter table uzta_private.admin_audit_log enable row level security;
revoke all on table uzta_private.admin_audit_log from public, anon, authenticated;

-- Enforce strict append-only semantics even for privileged contexts.
create function uzta_private.prevent_admin_audit_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Admin audit log is append-only' using errcode = '42501';
end;
$$;
revoke all on function uzta_private.prevent_admin_audit_mutation()
  from public, anon, authenticated;

create trigger admin_audit_log_no_update_delete
  before update or delete on uzta_private.admin_audit_log
  for each row execute function uzta_private.prevent_admin_audit_mutation();

create trigger admin_audit_log_no_truncate
  before truncate on uzta_private.admin_audit_log
  for each statement execute function uzta_private.prevent_admin_audit_mutation();

-- ---------------------------------------------------------------------------
-- 2. Private audit sanitization & writer helpers (never exposed publicly)
-- ---------------------------------------------------------------------------

-- Strips sensitive keys recursively (passwords, tokens, secrets, emails, phones)
-- so future admin RPCs cannot persist unnecessary personal data or credentials.
create function uzta_private.sanitize_audit_state(p_state jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_result jsonb := '{}'::jsonb;
  v_key text;
  v_val jsonb;
begin
  if p_state is null then
    return null;
  end if;
  if pg_catalog.jsonb_typeof(p_state) <> 'object' then
    raise exception 'Audit state must be a JSON object' using errcode = '22023';
  end if;
  for v_key, v_val in select * from pg_catalog.jsonb_each(p_state) loop
    if pg_catalog.lower(v_key) = any (array[
      'password', 'passwd', 'pwd', 'secret', 'client_secret',
      'token', 'access_token', 'refresh_token', 'id_token', 'jwt',
      'api_key', 'apikey', 'service_role', 'authorization', 'cookie',
      'session', 'email', 'contact_email', 'phone', 'contact_phone'
    ]) then
      continue;
    end if;
    if pg_catalog.jsonb_typeof(v_val) = 'object' then
      v_result := v_result || pg_catalog.jsonb_build_object(
        v_key,
        uzta_private.sanitize_audit_state(v_val)
      );
    elsif pg_catalog.jsonb_typeof(v_val) = 'array' then
      v_result := v_result || pg_catalog.jsonb_build_object(
        v_key,
        coalesce((
          select pg_catalog.jsonb_agg(
            case
              when pg_catalog.jsonb_typeof(elem) = 'object' then uzta_private.sanitize_audit_state(elem)
              else elem
            end
          )
          from pg_catalog.jsonb_array_elements(v_val) as elem
        ), '[]'::jsonb)
      );
    else
      v_result := v_result || pg_catalog.jsonb_build_object(v_key, v_val);
    end if;
  end loop;
  if pg_catalog.octet_length(v_result::text) > 8192 then
    raise exception 'Audit state exceeds size limit' using errcode = '22023';
  end if;
  return v_result;
end;
$$;
revoke all on function uzta_private.sanitize_audit_state(jsonb)
  from public, anon, authenticated;

-- Internal writer intended exclusively for future SECURITY DEFINER admin RPCs.
-- Actor identity is always read from auth.uid(), never accepted from a parameter.
create function uzta_private.write_admin_audit(
  p_action text,
  p_target_table text,
  p_target_id text,
  p_before jsonb default null,
  p_after jsonb default null,
  p_reason text default ''
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  insert into uzta_private.admin_audit_log (
    actor_id,
    action,
    target_table,
    target_id,
    before_state,
    after_state,
    reason
  ) values (
    v_actor,
    btrim(coalesce(p_action, '')),
    btrim(coalesce(p_target_table, '')),
    btrim(coalesce(p_target_id, '')),
    uzta_private.sanitize_audit_state(p_before),
    uzta_private.sanitize_audit_state(p_after),
    btrim(coalesce(p_reason, ''))
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function uzta_private.write_admin_audit(text, text, text, jsonb, jsonb, text)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Aggregated administrative overview (real counts only, never fake zeros)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_applications jsonb;
  v_producers jsonb;
  v_products jsonb;
  v_orders jsonb;
  v_stock_overflow jsonb;
  v_ai_usage jsonb;
  v_audit_total bigint := 0;
  v_pending_apps bigint;
  v_needs_info_apps bigint;
  v_has_v2_mode boolean := false;
  v_prod_active bigint;
  v_prod_inactive bigint;
  v_item_active bigint;
  v_item_inactive bigint;
  v_ord_pending bigint;
  v_ord_completed bigint;
  v_ord_cancelled bigint;
  v_ov_unresolved bigint;
  v_ov_total bigint;
  v_today date := (pg_catalog.now() at time zone 'UTC')::date;
  v_ai_features jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;

  -- Pending producer applications (read-only table check; never invokes V2 RPCs).
  if pg_catalog.to_regclass('public.uzta_producer_applications') is not null then
    select exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'uzta_producer_applications'
        and column_name = 'seller_mode'
    ) into v_has_v2_mode;

    select
      count(*) filter (where status = 'pending'),
      count(*) filter (where status = 'needs_info')
    into v_pending_apps, v_needs_info_apps
    from public.uzta_producer_applications;

    v_applications := pg_catalog.jsonb_build_object(
      'available', true,
      'pending', v_pending_apps,
      'needs_info', v_needs_info_apps,
      'schema_v2_present', v_has_v2_mode
    );
  else
    v_applications := pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'missing_table'
    );
  end if;

  -- Producers (active / inactive).
  if pg_catalog.to_regclass('public.uzta_producers') is not null then
    select
      count(*) filter (where active is true),
      count(*) filter (where active is not true)
    into v_prod_active, v_prod_inactive
    from public.uzta_producers;

    v_producers := pg_catalog.jsonb_build_object(
      'available', true,
      'active', v_prod_active,
      'inactive', v_prod_inactive,
      'total', v_prod_active + v_prod_inactive
    );
  else
    v_producers := pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'missing_table'
    );
  end if;

  -- Products (active / inactive).
  if pg_catalog.to_regclass('public.uzta_products') is not null then
    select
      count(*) filter (where active is true),
      count(*) filter (where active is not true)
    into v_item_active, v_item_inactive
    from public.uzta_products;

    v_products := pg_catalog.jsonb_build_object(
      'available', true,
      'active', v_item_active,
      'inactive', v_item_inactive,
      'total', v_item_active + v_item_inactive
    );
  else
    v_products := pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'missing_table'
    );
  end if;

  -- Orders / reservations (pending / completed / cancelled).
  if pg_catalog.to_regclass('public.uzta_orders') is not null then
    select
      count(*) filter (where status = 'Pendiente'),
      count(*) filter (where status = 'Completado'),
      count(*) filter (where status = 'Cancelado')
    into v_ord_pending, v_ord_completed, v_ord_cancelled
    from public.uzta_orders;

    v_orders := pg_catalog.jsonb_build_object(
      'available', true,
      'pending', v_ord_pending,
      'completed', v_ord_completed,
      'cancelled', v_ord_cancelled,
      'total', v_ord_pending + v_ord_completed + v_ord_cancelled
    );
  else
    v_orders := pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'missing_table'
    );
  end if;

  -- Unresolved stock restoration overflow incidents (introduced in M1).
  if pg_catalog.to_regclass('uzta_private.stock_restoration_overflow') is not null then
    select
      count(*) filter (where resolved_at is null),
      count(*)
    into v_ov_unresolved, v_ov_total
    from uzta_private.stock_restoration_overflow;

    v_stock_overflow := pg_catalog.jsonb_build_object(
      'available', true,
      'unresolved', v_ov_unresolved,
      'total', v_ov_total
    );
  else
    v_stock_overflow := pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'missing_table'
    );
  end if;

  -- Daily Gemini usage (only if Phase 11 tables exist in this database).
  if pg_catalog.to_regclass('uzta_private.ai_rate_config') is not null
     and pg_catalog.to_regclass('uzta_private.ai_daily_usage') is not null then
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'feature', c.feature,
          'used', coalesce(u.count, 0),
          'daily_limit', c.global_daily_limit
        )
        order by c.feature
      ),
      '[]'::jsonb
    ) into v_ai_features
    from uzta_private.ai_rate_config c
    left join uzta_private.ai_daily_usage u
      on u.feature = c.feature
      and u.usage_day = v_today;

    v_ai_usage := pg_catalog.jsonb_build_object(
      'available', true,
      'usage_day', v_today,
      'features', v_ai_features
    );
  else
    v_ai_usage := pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'missing_table'
    );
  end if;

  select count(*) into v_audit_total from uzta_private.admin_audit_log;

  return pg_catalog.jsonb_build_object(
    'generated_at', pg_catalog.now(),
    'applications', v_applications,
    'producers', v_producers,
    'products', v_products,
    'orders', v_orders,
    'stock_overflow', v_stock_overflow,
    'ai_usage', v_ai_usage,
    'markets', pg_catalog.jsonb_build_object(
      'available', false,
      'reason', 'disabled_by_config'
    ),
    'audit_total', v_audit_total
  );
end;
$$;
revoke all on function uzta_private.admin_overview() from public, anon;
grant execute on function uzta_private.admin_overview() to authenticated;

create function public.uzta_admin_overview()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_overview();
$$;
revoke all on function public.uzta_admin_overview() from public, anon;
grant execute on function public.uzta_admin_overview() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Paginated audit log reader (strict max 100 rows per request)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_audit_log(
  p_action text default null,
  p_target_table text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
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
  v_action text := nullif(btrim(coalesce(p_action, '')), '');
  v_target text := nullif(btrim(coalesce(p_target_table, '')), '');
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
  if p_from is not null and p_to is not null and p_from > p_to then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;
  if v_action is not null and char_length(v_action) > 80 then
    raise exception 'Invalid action filter' using errcode = '22023';
  end if;
  if v_target is not null and char_length(v_target) > 100 then
    raise exception 'Invalid target filter' using errcode = '22023';
  end if;

  select count(*) into v_total
  from uzta_private.admin_audit_log l
  where (v_action is null or l.action = v_action)
    and (v_target is null or l.target_table = v_target)
    and (p_from is null or l.created_at >= p_from)
    and (p_to is null or l.created_at < p_to);

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', page.id,
        'actor_id', page.actor_id,
        'action', page.action,
        'target_table', page.target_table,
        'target_id', page.target_id,
        'before_state', page.before_state,
        'after_state', page.after_state,
        'reason', page.reason,
        'created_at', page.created_at
      )
      order by page.created_at desc, page.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from (
    select
      l.id,
      l.actor_id,
      l.action,
      l.target_table,
      l.target_id,
      l.before_state,
      l.after_state,
      l.reason,
      l.created_at
    from uzta_private.admin_audit_log l
    where (v_action is null or l.action = v_action)
      and (v_target is null or l.target_table = v_target)
      and (p_from is null or l.created_at >= p_from)
      and (p_to is null or l.created_at < p_to)
    order by l.created_at desc, l.id desc
    limit p_limit
    offset p_offset
  ) page;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total
  );
end;
$$;
revoke all on function uzta_private.admin_list_audit_log(text, text, timestamptz, timestamptz, integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_audit_log(text, text, timestamptz, timestamptz, integer, integer)
  to authenticated;

create function public.uzta_admin_list_audit_log(
  p_action text default null,
  p_target_table text default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_audit_log(
    p_action,
    p_target_table,
    p_from,
    p_to,
    p_limit,
    p_offset
  );
$$;
revoke all on function public.uzta_admin_list_audit_log(text, text, timestamptz, timestamptz, integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_audit_log(text, text, timestamptz, timestamptz, integer, integer)
  to authenticated;

notify pgrst, 'reload schema';
