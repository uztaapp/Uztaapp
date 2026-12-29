-- =============================================================================
-- UZTA — INSTALADOR CONSOLIDADO DEL PANEL DE ADMINISTRACIÓN (/admin)
-- =============================================================================
-- Proyecto destino previsto : Supabase abgysktjctrxfkcejjwu
-- Ejecución                 : Manual desde Supabase SQL Editor (NO ejecutado)
-- Atomicidad                : Transacción única BEGIN ... COMMIT (todo o nada)
--
-- QUÉ INCLUYE (contenido REAL y verbatim de los archivos del repositorio):
--   0. Pre-comprobaciones estrictas (dependencias, columnas, cero colisiones,
--      comisiones en 0 / commercial_reviewed = false).
--   1. ÚNICAMENTE la tabla aislada uzta_private.stock_restoration_overflow
--      (líneas 168-180 de supabase/migrations/20261226110000_seller_applications_m1.sql).
--      NO ejecuta el resto de seller_applications_m1.sql ni activa Seller Applications V2.
--   2. 20261227150000_admin_panel_core.sql
--   3. 20261227160000_admin_producers.sql
--   4. 20261228100000_admin_dashboard.sql
--   5. 20261228110000_admin_producers_v2.sql
--   6. 20261228120000_admin_catalog_orders_v1.sql
--   7. 20261228130000_admin_customers_finance_v1.sql
--   8. 20261228140000_admin_reviews_incidents_v1.sql
--   9. 20261228150000_admin_reports_v1.sql
--  10. Verificaciones de integridad (29 RPC públicas, 29 privadas, helpers,
--      triggers, 5 tablas privadas con RLS y privilegios mínimos, comisiones
--      intactas y prueba real en solo lectura de producer_statement y
--      operations_history con stock_restoration_overflow vacía).
--
-- GARANTÍAS:
--   - NO sobrescribe ni elimina objetos existentes.
--   - NO modifica tablas ni datos comerciales, pedidos, reservas, stock ni auth.
--   - NO altera rate_bps (0) ni commercial_reviewed (false).
--   - NO activa marketsReady ni sellerApplicationsV2Ready.
--   - NO inserta filas manualmente en supabase_migrations.schema_migrations.
--     Tras ejecutar este instalador, registra únicamente las 8 versiones admin
--     con el comando oficial: supabase migration repair --status applied ...
--     (NO marcar 20261226110000 como aplicada). Ver admin_panel_install_README.md.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- PASO 0: Pre-comprobaciones estrictas de dependencias, columnas y colisiones
-- -----------------------------------------------------------------------------
do $$
declare
  v_missing text[] := '{}'::text[];
  v_conflicts text[] := '{}'::text[];
  v_obj text;
  v_col record;
  v_rate_bps integer;
  v_comm_reviewed boolean;
  v_singleton_count integer;
begin
  -- 0.1 Esquema privado, auth y privilegio USAGE
  if not exists (select 1 from pg_catalog.pg_namespace where nspname = 'uzta_private') then
    v_missing := array_append(v_missing, 'schema:uzta_private');
  elsif not pg_catalog.has_schema_privilege('authenticated', 'uzta_private', 'USAGE') then
    v_missing := array_append(v_missing, 'privilege:authenticated USAGE on schema uzta_private');
  end if;

  if pg_catalog.to_regclass('auth.users') is null then
    v_missing := array_append(v_missing, 'table:auth.users');
  end if;

  if pg_catalog.to_regprocedure('uzta_private.commission_is_admin()') is null then
    v_missing := array_append(v_missing, 'function:uzta_private.commission_is_admin()');
  end if;

  if pg_catalog.to_regclass('uzta_private.commission_admins') is null then
    v_missing := array_append(v_missing, 'table:uzta_private.commission_admins');
  end if;

  -- 0.2 Las 13 tablas prerrequisito existentes
  foreach v_obj in array array[
    'public.uzta_producers',
    'public.uzta_products',
    'public.uzta_orders',
    'public.uzta_order_items',
    'public.uzta_order_replies',
    'public.uzta_producer_applications',
    'public.uzta_pickup_slots',
    'public.uzta_profiles',
    'public.uzta_reviews',
    'public.uzta_sales',
    'public.uzta_commission_events',
    'uzta_private.commission_config',
    'uzta_private.commission_rates'
  ] loop
    if pg_catalog.to_regclass(v_obj) is null then
      v_missing := array_append(v_missing, 'table:' || v_obj);
    end if;
  end loop;

  -- 0.3 Columnas críticas requeridas (22 críticas + columnas base usadas en joins/filtros)
  for v_col in
    select *
    from (values
      ('public', 'uzta_producers', 'id'),
      ('public', 'uzta_producers', 'owner_id'),
      ('public', 'uzta_producers', 'name'),
      ('public', 'uzta_producers', 'location'),
      ('public', 'uzta_producers', 'description'),
      ('public', 'uzta_producers', 'ecological'),
      ('public', 'uzta_producers', 'active'),
      ('public', 'uzta_producers', 'created_at'),
      ('public', 'uzta_producers', 'seller_type'),
      ('public', 'uzta_producers', 'eusko_notes'),
      ('public', 'uzta_producers', 'eusko_digital'),
      ('public', 'uzta_products', 'id'),
      ('public', 'uzta_products', 'producer_id'),
      ('public', 'uzta_products', 'name'),
      ('public', 'uzta_products', 'price_cents'),
      ('public', 'uzta_products', 'unit'),
      ('public', 'uzta_products', 'category'),
      ('public', 'uzta_products', 'stock_units'),
      ('public', 'uzta_products', 'active'),
      ('public', 'uzta_products', 'created_at'),
      ('public', 'uzta_products', 'availability'),
      ('public', 'uzta_products', 'expected_available_on'),
      ('public', 'uzta_products', 'featured'),
      ('public', 'uzta_orders', 'id'),
      ('public', 'uzta_orders', 'customer_id'),
      ('public', 'uzta_orders', 'producer_id'),
      ('public', 'uzta_orders', 'producer_name'),
      ('public', 'uzta_orders', 'pickup_starts_at'),
      ('public', 'uzta_orders', 'pickup_ends_at'),
      ('public', 'uzta_orders', 'message'),
      ('public', 'uzta_orders', 'status'),
      ('public', 'uzta_orders', 'total_cents'),
      ('public', 'uzta_orders', 'created_at'),
      ('public', 'uzta_orders', 'cancelled_at'),
      ('public', 'uzta_orders', 'cancelled_by'),
      ('public', 'uzta_orders', 'payment_preference'),
      ('public', 'uzta_orders', 'eusko_notes_accepted'),
      ('public', 'uzta_orders', 'eusko_digital_accepted'),
      ('public', 'uzta_order_items', 'order_id'),
      ('public', 'uzta_order_items', 'product_id'),
      ('public', 'uzta_order_items', 'product_name'),
      ('public', 'uzta_order_items', 'unit'),
      ('public', 'uzta_order_items', 'unit_price_cents'),
      ('public', 'uzta_order_items', 'quantity'),
      ('public', 'uzta_order_items', 'line_cents'),
      ('public', 'uzta_order_replies', 'order_id'),
      ('public', 'uzta_order_replies', 'body'),
      ('public', 'uzta_reviews', 'id'),
      ('public', 'uzta_reviews', 'order_id'),
      ('public', 'uzta_reviews', 'buyer_id'),
      ('public', 'uzta_reviews', 'producer_id'),
      ('public', 'uzta_reviews', 'rating'),
      ('public', 'uzta_reviews', 'comment'),
      ('public', 'uzta_reviews', 'comment_hidden'),
      ('public', 'uzta_reviews', 'created_at'),
      ('public', 'uzta_producer_applications', 'activity_name'),
      ('public', 'uzta_producer_applications', 'decided_at'),
      ('public', 'uzta_producer_applications', 'legacy'),
      ('public', 'uzta_producer_applications', 'reason'),
      ('public', 'uzta_profiles', 'user_id'),
      ('public', 'uzta_profiles', 'display_name'),
      ('public', 'uzta_profiles', 'created_at'),
      ('public', 'uzta_sales', 'id'),
      ('public', 'uzta_sales', 'order_id'),
      ('public', 'uzta_sales', 'producer_id'),
      ('public', 'uzta_sales', 'completed_at'),
      ('public', 'uzta_sales', 'gross_cents'),
      ('public', 'uzta_sales', 'rate_bps'),
      ('public', 'uzta_sales', 'commission_cents'),
      ('public', 'uzta_sales', 'seller_net_cents'),
      ('public', 'uzta_sales', 'declared_at'),
      ('public', 'uzta_commission_events', 'sale_id'),
      ('public', 'uzta_commission_events', 'kind'),
      ('public', 'uzta_commission_events', 'amount_cents'),
      ('public', 'uzta_commission_events', 'reference'),
      ('public', 'uzta_commission_events', 'created_at'),
      ('uzta_private', 'commission_config', 'singleton'),
      ('uzta_private', 'commission_config', 'rate_bps'),
      ('uzta_private', 'commission_config', 'commercial_reviewed'),
      ('uzta_private', 'commission_rates', 'created_at')
    ) as req(table_schema, table_name, column_name)
  loop
    if not exists (
      select 1
      from information_schema.columns c
      where c.table_schema = v_col.table_schema
        and c.table_name = v_col.table_name
        and c.column_name = v_col.column_name
    ) then
      v_missing := array_append(
        v_missing,
        'column:' || v_col.table_schema || '.' || v_col.table_name || '.' || v_col.column_name
      );
    end if;
  end loop;

  if pg_catalog.cardinality(v_missing) > 0 then
    raise exception 'Pre-check abortado. Faltan dependencias requeridas: %',
      pg_catalog.array_to_string(v_missing, ', ')
      using errcode = '42P01';
  end if;

  -- 0.4 Si uzta_private.stock_restoration_overflow ya existiera, verificar esquema compatible
  if pg_catalog.to_regclass('uzta_private.stock_restoration_overflow') is not null then
    for v_col in
      select *
      from (values
        ('uzta_private', 'stock_restoration_overflow', 'id'),
        ('uzta_private', 'stock_restoration_overflow', 'order_id'),
        ('uzta_private', 'stock_restoration_overflow', 'product_id'),
        ('uzta_private', 'stock_restoration_overflow', 'overflow_units'),
        ('uzta_private', 'stock_restoration_overflow', 'created_at'),
        ('uzta_private', 'stock_restoration_overflow', 'resolved_at')
      ) as req(table_schema, table_name, column_name)
    loop
      if not exists (
        select 1
        from information_schema.columns c
        where c.table_schema = v_col.table_schema
          and c.table_name = v_col.table_name
          and c.column_name = v_col.column_name
      ) then
        v_conflicts := array_append(
          v_conflicts,
          'incompatible_table:uzta_private.stock_restoration_overflow falta columna ' || v_col.column_name
        );
      end if;
    end loop;
  end if;

  -- 0.5 Verificar que comisiones siguen en su estado aprobado (0 / false)
  select count(*) into v_singleton_count
  from uzta_private.commission_config
  where singleton is true;

  if v_singleton_count <> 1 then
    raise exception 'Pre-check abortado. uzta_private.commission_config debe tener exactamente 1 fila singleton (encontradas: %)',
      v_singleton_count
      using errcode = '22023';
  end if;

  select c.rate_bps, c.commercial_reviewed
  into v_rate_bps, v_comm_reviewed
  from uzta_private.commission_config c
  where c.singleton is true;

  if v_rate_bps is distinct from 0 or v_comm_reviewed is distinct from false then
    raise exception 'Pre-check abortado. Estado inesperado de comisiones (rate_bps=%, commercial_reviewed=%). Esperado: 0 / false.',
      v_rate_bps, v_comm_reviewed
      using errcode = '22023';
  end if;

  -- 0.6 Comprobar cero colisiones con las 4 tablas nuevas y las 29+29+5 funciones
  foreach v_obj in array array[
    'uzta_private.admin_audit_log',
    'uzta_private.admin_expenses',
    'uzta_private.admin_report_counters',
    'uzta_private.admin_report_documents'
  ] loop
    if pg_catalog.to_regclass(v_obj) is not null then
      v_conflicts := array_append(v_conflicts, 'table_exists:' || v_obj);
    end if;
  end loop;

  for v_obj in
    select 'public.' || r.routine_name
    from information_schema.routines r
    where r.routine_schema = 'public'
      and r.routine_name = any(array[
        'uzta_admin_overview',
        'uzta_admin_list_audit_log',
        'uzta_admin_list_producers',
        'uzta_admin_get_producer',
        'uzta_admin_set_producer_active',
        'uzta_admin_dashboard',
        'uzta_admin_list_producers_v2',
        'uzta_admin_get_producer_profile',
        'uzta_admin_list_producer_options',
        'uzta_admin_list_products',
        'uzta_admin_get_product_detail',
        'uzta_admin_list_orders',
        'uzta_admin_get_order_detail',
        'uzta_admin_list_pickups',
        'uzta_admin_list_customers',
        'uzta_admin_get_customer_detail',
        'uzta_admin_finance_overview',
        'uzta_admin_list_finance_entries',
        'uzta_admin_list_reviews',
        'uzta_admin_set_review_comment_hidden',
        'uzta_admin_list_incidents',
        'uzta_admin_resolve_stock_overflow',
        'uzta_admin_list_expenses',
        'uzta_admin_add_expense',
        'uzta_admin_void_expense',
        'uzta_admin_report_data',
        'uzta_admin_create_report_record',
        'uzta_admin_list_report_records',
        'uzta_admin_get_report_record'
      ])
  loop
    v_conflicts := array_append(v_conflicts, 'function_exists:' || v_obj);
  end loop;

  for v_obj in
    select 'uzta_private.' || r.routine_name
    from information_schema.routines r
    where r.routine_schema = 'uzta_private'
      and r.routine_name = any(array[
        'prevent_admin_audit_mutation',
        'sanitize_audit_state',
        'write_admin_audit',
        'admin_overview',
        'admin_list_audit_log',
        'admin_list_producers',
        'admin_get_producer',
        'admin_set_producer_active',
        'admin_dashboard',
        'admin_list_producers_v2',
        'admin_get_producer_profile',
        'admin_list_producer_options',
        'admin_list_products',
        'admin_get_product_detail',
        'admin_list_orders',
        'admin_get_order_detail',
        'admin_list_pickups',
        'admin_list_customers',
        'admin_get_customer_detail',
        'admin_finance_overview',
        'admin_list_finance_entries',
        'admin_list_reviews',
        'admin_set_review_comment_hidden',
        'admin_list_incidents',
        'admin_resolve_stock_overflow',
        'protect_admin_expenses',
        'prevent_admin_report_mutation',
        'admin_list_expenses',
        'admin_add_expense',
        'admin_void_expense',
        'admin_report_data',
        'admin_create_report_record',
        'admin_list_report_records',
        'admin_get_report_record'
      ])
  loop
    v_conflicts := array_append(v_conflicts, 'function_exists:' || v_obj);
  end loop;

  if pg_catalog.cardinality(v_conflicts) > 0 then
    raise exception 'Pre-check abortado. Colisiones o incompatibilidades detectadas: %',
      pg_catalog.array_to_string(v_conflicts, ', ')
      using errcode = '42710';
  end if;

  raise notice 'PASO 0 OK: dependencias, columnas, comisiones (0/false) y cero colisiones verificados.';
end;
$$;

-- -----------------------------------------------------------------------------
-- PASO 1: Tabla aislada uzta_private.stock_restoration_overflow
-- Fuente exacta: supabase/migrations/20261226110000_seller_applications_m1.sql (líneas 168-180)
-- NO incluye el resto de seller_applications_m1.sql ni activa Seller Applications V2.
-- -----------------------------------------------------------------------------
-- 6. Traceable overflow log when cancelling an order would push stock_units past 100000.
-- Keeps cancellations unblocked without silently discarding inventory units.
create table if not exists uzta_private.stock_restoration_overflow (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.uzta_orders(id) on delete restrict,
  product_id uuid not null references public.uzta_products(id) on delete restrict,
  overflow_units integer not null check (overflow_units > 0),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique (order_id, product_id)
);
alter table uzta_private.stock_restoration_overflow enable row level security;
revoke all on uzta_private.stock_restoration_overflow from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- PASO 2: Etapa 1A — Núcleo administrativo y auditoría append-only
-- Fuente exacta (verbatim): supabase/migrations/20261227150000_admin_panel_core.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 3: Etapa 1B — Productores base y cambio auditado de visibilidad
-- Fuente exacta (verbatim): supabase/migrations/20261227160000_admin_producers.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 4: Etapa 2 — Bloque 1: Dashboard / Inicio
-- Fuente exacta (verbatim): supabase/migrations/20261228100000_admin_dashboard.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 5: Etapa 3A — Bloque 2: Directorio y ficha de productores v2
-- Fuente exacta (verbatim): supabase/migrations/20261228110000_admin_producers_v2.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 6: Etapa 3B — Bloque 3: Catálogo, pedidos y recogidas
-- Fuente exacta (verbatim): supabase/migrations/20261228120000_admin_catalog_orders_v1.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 7: Etapa 4 — Bloque 4: Clientes y finanzas
-- Fuente exacta (verbatim): supabase/migrations/20261228130000_admin_customers_finance_v1.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 8: Etapa 5 — Bloque 5: Reseñas e incidencias
-- Fuente exacta (verbatim): supabase/migrations/20261228140000_admin_reviews_incidents_v1.sql
-- -----------------------------------------------------------------------------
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

-- -----------------------------------------------------------------------------
-- PASO 9: Etapa 6 — Bloque 6: Informes y gastos internos
-- Fuente exacta (verbatim): supabase/migrations/20261228150000_admin_reports_v1.sql
-- -----------------------------------------------------------------------------
-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- Block 6: Administrative Reports Module (Informes) for /admin/reports.
--
-- Strictly additive: zero ALTER TABLE on existing public/uzta_private tables.
-- Zero modifications to existing Phase A, Phase B, and Blocks 1–5 RPCs.
-- Zero modifications to commissions (rate_bps stays 0, commercial_reviewed stays false).
-- Zero paid Storage buckets, zero public URLs, zero invented invoices or bank payouts.
--
-- Free (0 EUR) immutable document versioning strategy:
--   Report snapshots are stored deterministically in PostgreSQL (uzta_private.admin_report_documents)
--   with SHA-256 checksum, sequential unique report number, language, version chain, and
--   append-only immutability triggers. Authorized admins re-render the exact PDF client-side
--   from the immutable snapshot at any time without external storage costs.

-- ---------------------------------------------------------------------------
-- 1. Optional private expense ledger (empty by default, zero invented data)
-- ---------------------------------------------------------------------------

create table uzta_private.admin_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null,
  category text not null
    constraint admin_expenses_category_valid
    check (category in ('hosting', 'software', 'legal', 'marketing', 'fees', 'hardware', 'other')),
  description text not null
    constraint admin_expenses_description_valid
    check (char_length(btrim(description)) between 1 and 200),
  amount_cents bigint not null
    constraint admin_expenses_amount_valid
    check (amount_cents > 0 and amount_cents <= 1000000000),
  currency text not null default 'EUR'
    constraint admin_expenses_currency_valid
    check (currency = 'EUR'),
  reference text not null default ''
    constraint admin_expenses_reference_valid
    check (char_length(reference) <= 120),
  actor_id uuid not null references auth.users(id),
  created_at timestamptz not null default pg_catalog.now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id),
  void_reason text not null default ''
    constraint admin_expenses_void_reason_valid
    check (char_length(void_reason) <= 300),
  constraint admin_expenses_void_trace
    check (
      (voided_at is null and voided_by is null)
      or (voided_at is not null and voided_by is not null and char_length(btrim(void_reason)) between 3 and 300)
    )
);

create index admin_expenses_date_idx
  on uzta_private.admin_expenses (expense_date desc, created_at desc, id desc);

alter table uzta_private.admin_expenses enable row level security;
revoke all on table uzta_private.admin_expenses from public, anon, authenticated;

create function uzta_private.protect_admin_expenses()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op in ('DELETE', 'TRUNCATE') then
    raise exception 'Expenses cannot be deleted; void them instead' using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'Voided expenses are immutable' using errcode = '42501';
    end if;
    if new.id is distinct from old.id
      or new.expense_date is distinct from old.expense_date
      or new.category is distinct from old.category
      or new.description is distinct from old.description
      or new.amount_cents is distinct from old.amount_cents
      or new.currency is distinct from old.currency
      or new.reference is distinct from old.reference
      or new.actor_id is distinct from old.actor_id
      or new.created_at is distinct from old.created_at
    then
      raise exception 'Core expense fields are immutable; void and re-enter instead' using errcode = '42501';
    end if;
    if new.voided_at is null then
      raise exception 'Only voiding an expense is permitted' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.protect_admin_expenses()
  from public, anon, authenticated;

create trigger admin_expenses_protect_update_delete
  before update or delete on uzta_private.admin_expenses
  for each row execute function uzta_private.protect_admin_expenses();

create trigger admin_expenses_protect_truncate
  before truncate on uzta_private.admin_expenses
  for each statement execute function uzta_private.protect_admin_expenses();

-- ---------------------------------------------------------------------------
-- 2. Sequential report number counter & immutable report documents ledger
-- ---------------------------------------------------------------------------

create table uzta_private.admin_report_counters (
  period_key text primary key
    constraint admin_report_counters_key_valid
    check (period_key ~ '^[A-Z]{3}-[0-9]{6}$'),
  last_seq integer not null
    constraint admin_report_counters_seq_valid
    check (last_seq >= 1 and last_seq <= 9999)
);
alter table uzta_private.admin_report_counters enable row level security;
revoke all on table uzta_private.admin_report_counters from public, anon, authenticated;

create table uzta_private.admin_report_documents (
  id uuid primary key default gen_random_uuid(),
  report_number text not null unique
    constraint admin_report_number_valid
    check (report_number ~ '^UZTA-[A-Z]{3}-[0-9]{6}-[0-9]{4}(-V[0-9]+)?$'),
  report_type text not null
    constraint admin_report_type_valid
    check (report_type in (
      'general',
      'monthly_summary',
      'producer_statement',
      'operations_history',
      'accounting',
      'custom'
    )),
  root_report_id uuid not null references uzta_private.admin_report_documents(id),
  supersedes_id uuid references uzta_private.admin_report_documents(id),
  version integer not null default 1
    constraint admin_report_version_valid
    check (version >= 1 and version <= 999),
  language text not null
    constraint admin_report_language_valid
    check (language in ('es', 'fr', 'en', 'eu')),
  period_from date not null,
  period_to date not null,
  constraint admin_report_period_valid check (period_to >= period_from),
  producer_id uuid references public.uzta_producers(id),
  title text not null
    constraint admin_report_title_valid
    check (char_length(btrim(title)) between 1 and 160),
  reason text not null default ''
    constraint admin_report_reason_valid
    check (char_length(reason) <= 400),
  tax_reserve_bps integer not null default 0
    constraint admin_report_tax_bps_valid
    check (tax_reserve_bps between 0 and 6000),
  filters jsonb not null default '{}'::jsonb
    constraint admin_report_filters_valid
    check (
      pg_catalog.jsonb_typeof(filters) = 'object'
      and pg_catalog.octet_length(filters::text) <= 8192
    ),
  payload_snapshot jsonb not null
    constraint admin_report_payload_valid
    check (
      pg_catalog.jsonb_typeof(payload_snapshot) = 'object'
      and pg_catalog.octet_length(payload_snapshot::text) <= 524288
    ),
  content_sha256 text not null
    constraint admin_report_sha256_valid
    check (content_sha256 ~ '^[0-9a-f]{64}$'),
  actor_id uuid not null references auth.users(id),
  created_at timestamptz not null default pg_catalog.now(),
  constraint admin_report_version_chain_valid
    check (
      (version = 1 and supersedes_id is null and root_report_id = id)
      or (version > 1 and supersedes_id is not null and root_report_id <> id and char_length(btrim(reason)) >= 3)
    )
);

create index admin_report_docs_created_idx
  on uzta_private.admin_report_documents (created_at desc, id desc);
create index admin_report_docs_type_idx
  on uzta_private.admin_report_documents (report_type, created_at desc);
create index admin_report_docs_root_idx
  on uzta_private.admin_report_documents (root_report_id, version desc);
create index admin_report_docs_producer_idx
  on uzta_private.admin_report_documents (producer_id, created_at desc)
  where producer_id is not null;

alter table uzta_private.admin_report_documents enable row level security;
revoke all on table uzta_private.admin_report_documents from public, anon, authenticated;

create function uzta_private.prevent_admin_report_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Report documents are immutable; create a new version instead' using errcode = '42501';
end;
$$;
revoke all on function uzta_private.prevent_admin_report_mutation()
  from public, anon, authenticated;

create trigger admin_report_docs_no_update_delete
  before update or delete on uzta_private.admin_report_documents
  for each row execute function uzta_private.prevent_admin_report_mutation();

create trigger admin_report_docs_no_truncate
  before truncate on uzta_private.admin_report_documents
  for each statement execute function uzta_private.prevent_admin_report_mutation();

-- ---------------------------------------------------------------------------
-- 3. Expense RPCs (private + public SECURITY INVOKER wrappers)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_list_expenses(
  p_from date default null,
  p_to date default null,
  p_include_voided boolean default false,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_total bigint := 0;
  v_active_cents bigint := 0;
  v_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_from is not null and p_to is not null and p_to < p_from then
    raise exception 'Invalid date range' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Limit must be between 1 and 100' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'Invalid offset' using errcode = '22023';
  end if;

  select
    count(*)::bigint,
    coalesce(sum(e.amount_cents) filter (where e.voided_at is null), 0)::bigint
  into v_total, v_active_cents
  from uzta_private.admin_expenses e
  where (p_from is null or e.expense_date >= p_from)
    and (p_to is null or e.expense_date <= p_to)
    and (p_include_voided or e.voided_at is null);

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', r.id,
        'expense_date', r.expense_date,
        'category', r.category,
        'description', r.description,
        'amount_cents', r.amount_cents,
        'currency', r.currency,
        'reference', r.reference,
        'actor_ref', left(r.actor_id::text, 8) || '…' || right(r.actor_id::text, 4),
        'created_at', r.created_at,
        'voided_at', r.voided_at,
        'void_reason', r.void_reason
      )
      order by r.expense_date desc, r.created_at desc, r.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from (
    select e.*
    from uzta_private.admin_expenses e
    where (p_from is null or e.expense_date >= p_from)
      and (p_to is null or e.expense_date <= p_to)
      and (p_include_voided or e.voided_at is null)
    order by e.expense_date desc, e.created_at desc, e.id desc
    limit p_limit
    offset p_offset
  ) r;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'active_total_cents', v_active_cents,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total
  );
end;
$$;
revoke all on function uzta_private.admin_list_expenses(date, date, boolean, integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_expenses(date, date, boolean, integer, integer)
  to authenticated;

create function public.uzta_admin_list_expenses(
  p_from date default null,
  p_to date default null,
  p_include_voided boolean default false,
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_expenses(p_from, p_to, p_include_voided, p_limit, p_offset);
$$;
revoke all on function public.uzta_admin_list_expenses(date, date, boolean, integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_expenses(date, date, boolean, integer, integer)
  to authenticated;

create function uzta_private.admin_add_expense(
  p_expense_date date,
  p_category text,
  p_description text,
  p_amount_cents bigint,
  p_reference text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_desc text := btrim(coalesce(p_description, ''));
  v_ref text := btrim(coalesce(p_reference, ''));
  v_row uzta_private.admin_expenses;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_expense_date is null then
    raise exception 'Expense date is required' using errcode = '22023';
  end if;
  if p_category is null or p_category not in ('hosting', 'software', 'legal', 'marketing', 'fees', 'hardware', 'other') then
    raise exception 'Invalid expense category' using errcode = '22023';
  end if;
  if char_length(v_desc) < 1 or char_length(v_desc) > 200 then
    raise exception 'Description must be between 1 and 200 characters' using errcode = '22023';
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 1000000000 then
    raise exception 'Invalid expense amount' using errcode = '22023';
  end if;
  if char_length(v_ref) > 120 then
    raise exception 'Reference too long' using errcode = '22023';
  end if;

  insert into uzta_private.admin_expenses (
    expense_date, category, description, amount_cents, reference, actor_id
  ) values (
    p_expense_date, p_category, v_desc, p_amount_cents, v_ref, v_actor
  )
  returning * into v_row;

  perform uzta_private.write_admin_audit(
    'admin.expense.create',
    'uzta_private.admin_expenses',
    v_row.id::text,
    null,
    pg_catalog.jsonb_build_object(
      'expense_date', v_row.expense_date,
      'category', v_row.category,
      'amount_cents', v_row.amount_cents
    ),
    v_desc
  );

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'expense_date', v_row.expense_date,
    'category', v_row.category,
    'description', v_row.description,
    'amount_cents', v_row.amount_cents,
    'currency', v_row.currency,
    'reference', v_row.reference,
    'created_at', v_row.created_at
  );
end;
$$;
revoke all on function uzta_private.admin_add_expense(date, text, text, bigint, text)
  from public, anon;
grant execute on function uzta_private.admin_add_expense(date, text, text, bigint, text)
  to authenticated;

create function public.uzta_admin_add_expense(
  p_expense_date date,
  p_category text,
  p_description text,
  p_amount_cents bigint,
  p_reference text default ''
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.admin_add_expense(p_expense_date, p_category, p_description, p_amount_cents, p_reference);
$$;
revoke all on function public.uzta_admin_add_expense(date, text, text, bigint, text)
  from public, anon;
grant execute on function public.uzta_admin_add_expense(date, text, text, bigint, text)
  to authenticated;

create function uzta_private.admin_void_expense(
  p_id uuid,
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
  v_row uzta_private.admin_expenses;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'Expense ID required' using errcode = '22023';
  end if;
  if char_length(v_reason) < 3 or char_length(v_reason) > 300 then
    raise exception 'Void reason must be between 3 and 300 characters' using errcode = '22023';
  end if;

  select * into v_row
  from uzta_private.admin_expenses
  where id = p_id
  for update;

  if not found then
    raise exception 'Expense not found' using errcode = 'P0002';
  end if;
  if v_row.voided_at is not null then
    raise exception 'Expense already voided' using errcode = '22023';
  end if;

  update uzta_private.admin_expenses
  set voided_at = pg_catalog.now(),
      voided_by = v_actor,
      void_reason = v_reason
  where id = p_id
  returning * into v_row;

  perform uzta_private.write_admin_audit(
    'admin.expense.void',
    'uzta_private.admin_expenses',
    v_row.id::text,
    pg_catalog.jsonb_build_object('voided', false, 'amount_cents', v_row.amount_cents),
    pg_catalog.jsonb_build_object('voided', true, 'voided_at', v_row.voided_at),
    v_reason
  );

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'voided_at', v_row.voided_at,
    'void_reason', v_row.void_reason
  );
end;
$$;
revoke all on function uzta_private.admin_void_expense(uuid, text)
  from public, anon;
grant execute on function uzta_private.admin_void_expense(uuid, text)
  to authenticated;

create function public.uzta_admin_void_expense(
  p_id uuid,
  p_reason text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.admin_void_expense(p_id, p_reason);
$$;
revoke all on function public.uzta_admin_void_expense(uuid, text)
  from public, anon;
grant execute on function public.uzta_admin_void_expense(uuid, text)
  to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Authoritative read-only report builder RPC (covers all 6 report types)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_report_data(
  p_type text,
  p_from date,
  p_to date,
  p_producer_id uuid default null,
  p_status text default null,
  p_operation_type text default null,
  p_order_id uuid default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_tax_reserve_bps integer default 0,
  p_sections text[] default array['producers','products','orders','pickups','sales_commissions','incidents','expenses']::text[]
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_start_ts timestamptz;
  v_end_ts timestamptz;
  v_year_start date;
  v_year_end date;
  v_year_start_ts timestamptz;
  v_year_end_ts timestamptz;

  v_raw_ex_farm uuid[] := coalesce(p_exclude_producer_ids, '{}'::uuid[]);
  v_raw_ex_prod uuid[] := coalesce(p_exclude_product_ids, '{}'::uuid[]);
  v_ex_farm uuid[];
  v_ex_prod uuid[];

  v_has_sales boolean := pg_catalog.to_regclass('public.uzta_sales') is not null;
  v_has_events boolean := pg_catalog.to_regclass('public.uzta_commission_events') is not null;
  v_has_config boolean := pg_catalog.to_regclass('uzta_private.commission_config') is not null;
  v_has_reviews boolean := pg_catalog.to_regclass('public.uzta_reviews') is not null;
  v_has_overflow boolean := pg_catalog.to_regclass('uzta_private.stock_restoration_overflow') is not null;

  v_rate_bps integer := 0;
  v_commercial_reviewed boolean := false;
  v_commission_active boolean := false;
  v_config_json jsonb;

  v_status text := nullif(btrim(coalesce(p_status, '')), '');
  v_op_type text := nullif(btrim(coalesce(p_operation_type, '')), '');
  v_sections text[] := coalesce(p_sections, '{}'::text[]);
  v_tax_bps integer := coalesce(p_tax_reserve_bps, 0);

  v_body jsonb := '{}'::jsonb;
  v_producer jsonb := null;
  v_producers_count bigint := 0;
  v_producers_active bigint := 0;
  v_products_total bigint := 0;
  v_products_published bigint := 0;
  v_products_available bigint := 0;
  v_orders_total bigint := 0;
  v_orders_pending bigint := 0;
  v_orders_completed bigint := 0;
  v_orders_cancelled bigint := 0;
  v_pickups_completed bigint := 0;
  v_pickups_pending bigint := 0;
  v_pickups_overdue bigint := 0;
  v_sales_count bigint := 0;
  v_voided_sales_count bigint := 0;
  v_gross_cents bigint := 0;
  v_seller_net_cents bigint := 0;
  v_comm_base_cents bigint := 0;
  v_comm_adjusted_cents bigint := 0;
  v_comm_effective_cents bigint := 0;
  v_comm_collected_cents bigint := 0;
  v_comm_pending_cents bigint := 0;
  v_expenses_cents bigint := 0;
  v_expenses_count bigint := 0;
  v_overflow_open bigint := 0;
  v_overflow_resolved bigint := 0;
  v_low_reviews bigint := 0;
  v_result_before_tax bigint := 0;
  v_cash_result_before_tax bigint := 0;
  v_tax_reserve_cents bigint := 0;
  v_cash_tax_reserve_cents bigint := 0;
  v_estimated_avail_cents bigint := 0;
  v_cash_estimated_avail_cents bigint := 0;
  v_series jsonb := '[]'::jsonb;
  v_rows jsonb := '[]'::jsonb;
  v_annual jsonb := '{}'::jsonb;
  v_expenses_items jsonb := '[]'::jsonb;
  v_ops jsonb := '[]'::jsonb;
  v_incidents jsonb := '[]'::jsonb;
  v_detected_examples bigint := 0;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_type is null or p_type not in (
    'general', 'monthly_summary', 'producer_statement', 'operations_history', 'accounting', 'custom'
  ) then
    raise exception 'Invalid report type' using errcode = '22023';
  end if;
  if p_from is null or p_to is null or p_to < p_from then
    raise exception 'Invalid report period' using errcode = '22023';
  end if;
  if (p_to - p_from) > 731 then
    raise exception 'Report period cannot exceed 2 years' using errcode = '22023';
  end if;
  if v_tax_bps < 0 or v_tax_bps > 6000 then
    raise exception 'Tax reserve bps must be between 0 and 6000' using errcode = '22023';
  end if;
  if v_status is not null and v_status not in ('Pendiente', 'Completado', 'Cancelado') then
    raise exception 'Invalid order status filter' using errcode = '22023';
  end if;
  if v_op_type is not null and v_op_type not in (
    'order_created', 'order_cancelled', 'sale_completed', 'commission_collect',
    'commission_adjust', 'commission_void', 'stock_overflow', 'expense', 'audit'
  ) then
    raise exception 'Invalid operation type filter' using errcode = '22023';
  end if;
  if pg_catalog.cardinality(v_raw_ex_farm) > 100 or pg_catalog.cardinality(v_raw_ex_prod) > 100 then
    raise exception 'Exclusion list exceeds maximum of 100 items' using errcode = '22023';
  end if;
  if p_type = 'producer_statement' and p_producer_id is null then
    raise exception 'Producer is required for producer statement' using errcode = '22023';
  end if;

  v_start_ts := (p_from::timestamp at time zone 'UTC');
  v_end_ts := ((p_to + 1)::timestamp at time zone 'UTC');
  v_year_start := date_trunc('year', p_to::timestamp)::date;
  v_year_end := (date_trunc('year', p_to::timestamp) + interval '1 year' - interval '1 day')::date;
  v_year_start_ts := (v_year_start::timestamp at time zone 'UTC');
  v_year_end_ts := ((v_year_end + 1)::timestamp at time zone 'UTC');

  v_ex_farm := case when p_include_examples then '{}'::uuid[] else v_raw_ex_farm end;
  v_ex_prod := case when p_include_examples then '{}'::uuid[] else v_raw_ex_prod end;

  if pg_catalog.cardinality(v_raw_ex_farm) > 0 or pg_catalog.cardinality(v_raw_ex_prod) > 0 then
    select count(*) into v_detected_examples
    from public.uzta_orders o
    where o.created_at >= v_start_ts and o.created_at < v_end_ts
      and (
        o.producer_id = any(v_raw_ex_farm)
        or exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_raw_ex_prod)
        )
      );
  end if;

  -- Authoritative commission configuration snapshot
  if v_has_config then
    select coalesce(c.rate_bps, 0), coalesce(c.commercial_reviewed, false)
    into v_rate_bps, v_commercial_reviewed
    from uzta_private.commission_config c
    where c.singleton is true;
  end if;
  v_commission_active := (v_rate_bps > 0 and v_commercial_reviewed);
  v_config_json := pg_catalog.jsonb_build_object(
    'rate_bps', v_rate_bps,
    'commercial_reviewed', v_commercial_reviewed,
    'commission_active', v_commission_active,
    'invoicing_available', false,
    'bank_payouts_available', false
  );

  -- Common active expenses for the selected period
  select
    count(*)::bigint,
    coalesce(sum(e.amount_cents), 0)::bigint,
    coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'id', e.id,
          'expense_date', e.expense_date,
          'category', e.category,
          'description', e.description,
          'amount_cents', e.amount_cents,
          'reference', e.reference
        )
        order by e.expense_date asc, e.created_at asc
      ),
      '[]'::jsonb
    )
  into v_expenses_count, v_expenses_cents, v_expenses_items
  from uzta_private.admin_expenses e
  where e.voided_at is null
    and e.expense_date >= p_from
    and e.expense_date <= p_to;

  -- Common producers / products snapshot
  select count(*)::bigint, count(*) filter (where pr.active)::bigint
  into v_producers_count, v_producers_active
  from public.uzta_producers pr
  where not (pr.id = any(v_ex_farm))
    and (p_producer_id is null or pr.id = p_producer_id);

  select
    count(*)::bigint,
    count(*) filter (where pd.active)::bigint,
    count(*) filter (where pd.active and pd.stock_units > 0 and pd.availability = 'available')::bigint
  into v_products_total, v_products_published, v_products_available
  from public.uzta_products pd
  join public.uzta_producers pr on pr.id = pd.producer_id
  where not (pd.producer_id = any(v_ex_farm))
    and not (pd.id = any(v_ex_prod))
    and (p_producer_id is null or pd.producer_id = p_producer_id);

  -- Common orders / pickups for period
  select
    count(*)::bigint,
    count(*) filter (where o.status = 'Pendiente')::bigint,
    count(*) filter (where o.status = 'Completado')::bigint,
    count(*) filter (where o.status = 'Cancelado')::bigint,
    count(*) filter (where o.status = 'Completado')::bigint,
    count(*) filter (where o.status = 'Pendiente' and o.pickup_ends_at >= v_now)::bigint,
    count(*) filter (where o.status = 'Pendiente' and o.pickup_ends_at < v_now)::bigint
  into
    v_orders_total, v_orders_pending, v_orders_completed, v_orders_cancelled,
    v_pickups_completed, v_pickups_pending, v_pickups_overdue
  from public.uzta_orders o
  where o.created_at >= v_start_ts and o.created_at < v_end_ts
    and not (o.producer_id = any(v_ex_farm))
    and not exists (
      select 1 from public.uzta_order_items oi
      where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
    )
    and (p_producer_id is null or o.producer_id = p_producer_id)
    and (v_status is null or o.status = v_status)
    and (p_order_id is null or o.id = p_order_id);

  -- Common sales & commissions cleanly separated
  if v_has_sales then
    with sale_agg as (
      select
        s.id,
        s.order_id,
        s.producer_id,
        s.completed_at,
        s.gross_cents,
        s.rate_bps,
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
      where s.completed_at >= v_start_ts and s.completed_at < v_end_ts
        and not (s.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
        )
        and (p_producer_id is null or s.producer_id = p_producer_id)
        and (p_order_id is null or s.order_id = p_order_id)
    )
    select
      count(*) filter (where not is_voided)::bigint,
      count(*) filter (where is_voided)::bigint,
      coalesce(sum(gross_cents) filter (where not is_voided), 0)::bigint,
      coalesce(sum(seller_net_cents) filter (where not is_voided), 0)::bigint,
      coalesce(sum(commission_cents) filter (where not is_voided), 0)::bigint,
      coalesce(sum(adjusted_cents) filter (where not is_voided), 0)::bigint,
      coalesce(sum(commission_cents + adjusted_cents) filter (where not is_voided), 0)::bigint,
      coalesce(sum(collected_cents), 0)::bigint,
      coalesce(sum(greatest(0, commission_cents + adjusted_cents - collected_cents)) filter (where not is_voided), 0)::bigint
    into
      v_sales_count, v_voided_sales_count, v_gross_cents, v_seller_net_cents,
      v_comm_base_cents, v_comm_adjusted_cents, v_comm_effective_cents,
      v_comm_collected_cents, v_comm_pending_cents
    from sale_agg;
  end if;

  -- Common incidents counts
  if v_has_overflow then
    select
      count(*) filter (where ov.resolved_at is null)::bigint,
      count(*) filter (where ov.resolved_at is not null)::bigint
    into v_overflow_open, v_overflow_resolved
    from uzta_private.stock_restoration_overflow ov
    join public.uzta_orders o on o.id = ov.order_id
    where ov.created_at >= v_start_ts and ov.created_at < v_end_ts
      and not (o.producer_id = any(v_ex_farm))
      and not (ov.product_id = any(v_ex_prod))
      and (p_producer_id is null or o.producer_id = p_producer_id);
  end if;

  if v_has_reviews then
    select count(*)::bigint into v_low_reviews
    from public.uzta_reviews r
    where r.created_at >= v_start_ts and r.created_at < v_end_ts
      and r.rating <= 2
      and not (r.producer_id = any(v_ex_farm))
      and (p_producer_id is null or r.producer_id = p_producer_id);
  end if;

  -- Monthly comparison series (6 months ending at p_to month) for monthly_summary / accounting / general
  if p_type in ('general', 'monthly_summary', 'accounting') then
    with months as (
      select gs::date as month_start
      from pg_catalog.generate_series(
        date_trunc('month', p_to::timestamp)::date - interval '5 months',
        date_trunc('month', p_to::timestamp)::date,
        interval '1 month'
      ) as gs
    ),
    sales_by_m as (
      select
        date_trunc('month', s.completed_at at time zone 'UTC')::date as month_start,
        coalesce(sum(s.gross_cents) filter (where not is_voided), 0)::bigint as gross_cents,
        count(*) filter (where not is_voided)::bigint as sales_count,
        coalesce(sum(s.commission_cents + adjusted_cents) filter (where not is_voided), 0)::bigint as comm_effective_cents,
        coalesce(sum(collected_cents), 0)::bigint as comm_collected_cents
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
        where s.completed_at >= ((date_trunc('month', p_to::timestamp)::date - interval '5 months')::timestamp at time zone 'UTC')
          and s.completed_at < (((date_trunc('month', p_to::timestamp)::date + interval '1 month')::date)::timestamp at time zone 'UTC')
          and not (s.producer_id = any(v_ex_farm))
          and not exists (
            select 1 from public.uzta_order_items oi
            where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
          )
      ) s
      group by 1
    ),
    orders_by_m as (
      select
        date_trunc('month', o.created_at at time zone 'UTC')::date as month_start,
        count(*)::bigint as orders_count,
        count(*) filter (where o.status = 'Completado')::bigint as completed_count,
        count(*) filter (where o.status = 'Cancelado')::bigint as cancelled_count
      from public.uzta_orders o
      where o.created_at >= ((date_trunc('month', p_to::timestamp)::date - interval '5 months')::timestamp at time zone 'UTC')
        and o.created_at < (((date_trunc('month', p_to::timestamp)::date + interval '1 month')::date)::timestamp at time zone 'UTC')
        and not (o.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
        )
      group by 1
    ),
    exp_by_m as (
      select
        date_trunc('month', e.expense_date::timestamp)::date as month_start,
        coalesce(sum(e.amount_cents), 0)::bigint as expenses_cents
      from uzta_private.admin_expenses e
      where e.voided_at is null
        and e.expense_date >= (date_trunc('month', p_to::timestamp)::date - interval '5 months')::date
        and e.expense_date <= p_to
      group by 1
    )
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'month', to_char(m.month_start, 'YYYY-MM'),
          'orders_count', coalesce(om.orders_count, 0),
          'completed_count', coalesce(om.completed_count, 0),
          'cancelled_count', coalesce(om.cancelled_count, 0),
          'gross_cents', coalesce(sm.gross_cents, 0),
          'sales_count', coalesce(sm.sales_count, 0),
          'commission_effective_cents', coalesce(sm.comm_effective_cents, 0),
          'commission_collected_cents', coalesce(sm.comm_collected_cents, 0),
          'expenses_cents', coalesce(em.expenses_cents, 0),
          'result_before_tax_cents', coalesce(sm.comm_effective_cents, 0) - coalesce(em.expenses_cents, 0)
        )
        order by m.month_start asc
      ),
      '[]'::jsonb
    ) into v_series
    from months m
    left join sales_by_m sm on sm.month_start = m.month_start
    left join orders_by_m om on om.month_start = m.month_start
    left join exp_by_m em on em.month_start = m.month_start;
  end if;

  -- Annual summary for monthly_summary / accounting
  if p_type in ('monthly_summary', 'accounting') then
    declare
      v_yr_gross bigint := 0;
      v_yr_sales bigint := 0;
      v_yr_eff bigint := 0;
      v_yr_col bigint := 0;
      v_yr_pend bigint := 0;
      v_yr_adj bigint := 0;
      v_yr_exp bigint := 0;
    begin
      if v_has_sales then
        with ys as (
          select
            s.gross_cents,
            s.commission_cents,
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
          where s.completed_at >= v_year_start_ts and s.completed_at < v_year_end_ts
            and not (s.producer_id = any(v_ex_farm))
            and not exists (
              select 1 from public.uzta_order_items oi
              where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
            )
        )
        select
          count(*) filter (where not is_voided)::bigint,
          coalesce(sum(gross_cents) filter (where not is_voided), 0)::bigint,
          coalesce(sum(adjusted_cents) filter (where not is_voided), 0)::bigint,
          coalesce(sum(commission_cents + adjusted_cents) filter (where not is_voided), 0)::bigint,
          coalesce(sum(collected_cents), 0)::bigint,
          coalesce(sum(greatest(0, commission_cents + adjusted_cents - collected_cents)) filter (where not is_voided), 0)::bigint
        into v_yr_sales, v_yr_gross, v_yr_adj, v_yr_eff, v_yr_col, v_yr_pend
        from ys;
      end if;

      select coalesce(sum(e.amount_cents), 0)::bigint into v_yr_exp
      from uzta_private.admin_expenses e
      where e.voided_at is null
        and e.expense_date >= v_year_start
        and e.expense_date <= v_year_end;

      v_annual := pg_catalog.jsonb_build_object(
        'year', extract(year from p_to)::integer,
        'sales_count', v_yr_sales,
        'producer_gross_cents', v_yr_gross,
        'commission_adjusted_cents', v_yr_adj,
        'commission_effective_cents', v_yr_eff,
        'commission_collected_cents', v_yr_col,
        'commission_pending_cents', v_yr_pend,
        'expenses_cents', v_yr_exp,
        'result_before_tax_cents', v_yr_eff - v_yr_exp,
        'cash_result_before_tax_cents', v_yr_col - v_yr_exp
      );
    end;

    v_result_before_tax := v_comm_effective_cents - v_expenses_cents;
    v_cash_result_before_tax := v_comm_collected_cents - v_expenses_cents;
    v_tax_reserve_cents := case
      when v_result_before_tax > 0 then floor((v_result_before_tax::numeric * v_tax_bps + 5000) / 10000)::bigint
      else 0::bigint
    end;
    v_cash_tax_reserve_cents := case
      when v_cash_result_before_tax > 0 then floor((v_cash_result_before_tax::numeric * v_tax_bps + 5000) / 10000)::bigint
      else 0::bigint
    end;
    v_estimated_avail_cents := v_result_before_tax - v_tax_reserve_cents;
    v_cash_estimated_avail_cents := v_cash_result_before_tax - v_cash_tax_reserve_cents;
  end if;

  -- Type-specific payload assembly
  if p_type = 'general' then
    v_body := pg_catalog.jsonb_build_object(
      'producers', pg_catalog.jsonb_build_object(
        'registered', v_producers_count,
        'active', v_producers_active,
        'inactive', v_producers_count - v_producers_active
      ),
      'products', pg_catalog.jsonb_build_object(
        'total', v_products_total,
        'published', v_products_published,
        'available', v_products_available
      ),
      'orders', pg_catalog.jsonb_build_object(
        'received', v_orders_total,
        'pending', v_orders_pending,
        'completed', v_orders_completed,
        'cancelled', v_orders_cancelled
      ),
      'pickups', pg_catalog.jsonb_build_object(
        'completed', v_pickups_completed,
        'pending', v_pickups_pending,
        'overdue', v_pickups_overdue
      ),
      'producer_sales', pg_catalog.jsonb_build_object(
        'sales_count', v_sales_count,
        'voided_sales_count', v_voided_sales_count,
        'gross_cents', v_gross_cents,
        'seller_net_cents', v_seller_net_cents
      ),
      'platform_revenue', pg_catalog.jsonb_build_object(
        'commission_base_cents', v_comm_base_cents,
        'commission_adjusted_cents', v_comm_adjusted_cents,
        'commission_effective_cents', v_comm_effective_cents,
        'commission_collected_cents', v_comm_collected_cents,
        'commission_pending_cents', v_comm_pending_cents,
        'expenses_cents', v_expenses_cents
      ),
      'incidents', pg_catalog.jsonb_build_object(
        'overflow_open', v_overflow_open,
        'overflow_resolved', v_overflow_resolved,
        'low_reviews', v_low_reviews
      ),
      'monthly_series', v_series
    );

  elsif p_type = 'monthly_summary' then
    v_body := pg_catalog.jsonb_build_object(
      'platform_revenue', pg_catalog.jsonb_build_object(
        'own_revenue_cents', v_comm_effective_cents,
        'commission_base_cents', v_comm_base_cents,
        'commission_registered_cents', v_comm_effective_cents,
        'commission_collected_cents', v_comm_collected_cents,
        'commission_pending_cents', v_comm_pending_cents,
        'commission_adjusted_cents', v_comm_adjusted_cents,
        'voided_sales_count', v_voided_sales_count
      ),
      'producer_sales_context', pg_catalog.jsonb_build_object(
        'sales_count', v_sales_count,
        'gross_cents', v_gross_cents
      ),
      'expenses', pg_catalog.jsonb_build_object(
        'count', v_expenses_count,
        'total_cents', v_expenses_cents,
        'items', v_expenses_items
      ),
      'result', pg_catalog.jsonb_build_object(
        'before_tax_cents', v_result_before_tax,
        'cash_before_tax_cents', v_cash_result_before_tax,
        'tax_reserve_bps', v_tax_bps,
        'tax_reserve_cents', v_tax_reserve_cents,
        'cash_tax_reserve_cents', v_cash_tax_reserve_cents,
        'estimated_available_cents', v_estimated_avail_cents,
        'cash_estimated_available_cents', v_cash_estimated_avail_cents
      ),
      'monthly_comparison', v_series,
      'annual_summary', v_annual
    );

  elsif p_type = 'producer_statement' then
    select pg_catalog.jsonb_build_object(
      'id', pr.id,
      'ref', left(pr.id::text, 8) || '…' || right(pr.id::text, 4),
      'name', pr.name,
      'location', pr.location,
      'seller_type', pr.seller_type,
      'ecological', pr.ecological,
      'active', pr.active,
      'eusko_notes', pr.eusko_notes,
      'eusko_digital', pr.eusko_digital,
      'created_at', pr.created_at
    ) into v_producer
    from public.uzta_producers pr
    where pr.id = p_producer_id;

    if v_producer is null then
      raise exception 'Producer not found' using errcode = 'P0002';
    end if;

    -- Operations (orders + historical line items + sale/commission snapshot)
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'order_id', o.id,
          'order_ref', left(o.id::text, 8) || '…' || right(o.id::text, 4),
          'created_at', o.created_at,
          'status', o.status,
          'pickup_starts_at', o.pickup_starts_at,
          'pickup_ends_at', o.pickup_ends_at,
          'pickup_overdue', (o.status = 'Pendiente' and o.pickup_ends_at < v_now),
          'payment_preference', o.payment_preference,
          'total_cents', o.total_cents,
          'cancelled_at', o.cancelled_at,
          'cancelled_by_role', case
            when o.status <> 'Cancelado' then null
            when o.cancelled_by = o.customer_id then 'buyer'
            when o.cancelled_by = pr.owner_id then 'producer'
            else 'admin_or_other'
          end,
          'buyer_ref', left(o.customer_id::text, 8) || '…' || right(o.customer_id::text, 4),
          'sale_id', s.id,
          'sale_rate_bps', s.rate_bps,
          'commission_base_cents', case when s.id is not null and not coalesce(ev.is_voided, false) then s.gross_cents else 0 end,
          'commission_cents', case when s.id is not null and not coalesce(ev.is_voided, false) then s.commission_cents else 0 end,
          'commission_adjusted_cents', coalesce(ev.adjusted_cents, 0),
          'commission_effective_cents', case when s.id is not null and not coalesce(ev.is_voided, false) then s.commission_cents + coalesce(ev.adjusted_cents, 0) else 0 end,
          'commission_collected_cents', coalesce(ev.collected_cents, 0),
          'commission_voided', coalesce(ev.is_voided, false),
          'commission_status', case
            when not v_commission_active and coalesce(s.rate_bps, 0) = 0 and coalesce(ev.adjusted_cents, 0) = 0 then 'not_active'
            when coalesce(ev.is_voided, false) then 'voided'
            when s.id is null then 'no_sale'
            when (s.commission_cents + coalesce(ev.adjusted_cents, 0)) = 0 then 'zero_rate'
            when coalesce(ev.collected_cents, 0) >= (s.commission_cents + coalesce(ev.adjusted_cents, 0)) then 'collected'
            when coalesce(ev.collected_cents, 0) > 0 then 'partial'
            else 'pending'
          end,
          'items', coalesce((
            select pg_catalog.jsonb_agg(
              pg_catalog.jsonb_build_object(
                'product_id', oi.product_id,
                'product_name', oi.product_name,
                'unit', oi.unit,
                'unit_price_cents', oi.unit_price_cents,
                'quantity', oi.quantity,
                'line_cents', oi.line_cents
              )
              order by oi.product_name asc
            )
            from public.uzta_order_items oi
            where oi.order_id = o.id
          ), '[]'::jsonb)
        )
        order by o.created_at asc, o.id asc
      ),
      '[]'::jsonb
    ) into v_rows
    from public.uzta_orders o
    join public.uzta_producers pr on pr.id = o.producer_id
    left join public.uzta_sales s on s.order_id = o.id
    left join lateral (
      select
        coalesce(sum(e.amount_cents) filter (where e.kind = 'adjust'), 0)::bigint as adjusted_cents,
        coalesce(sum(e.amount_cents) filter (where e.kind = 'collect'), 0)::bigint as collected_cents,
        coalesce(bool_or(e.kind = 'void'), false) as is_voided
      from public.uzta_commission_events e
      where e.sale_id = s.id
    ) ev on v_has_events and s.id is not null
    where o.producer_id = p_producer_id
      and o.created_at >= v_start_ts and o.created_at < v_end_ts
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
      )
      and (v_status is null or o.status = v_status);

    -- Incidents affecting this producer in period
    select coalesce(
      pg_catalog.jsonb_agg(inc_row order by inc_row ->> 'created_at' desc),
      '[]'::jsonb
    ) into v_incidents
    from (
      select pg_catalog.jsonb_build_object(
        'kind', 'stock_overflow',
        'created_at', ov.created_at,
        'order_ref', left(ov.order_id::text, 8) || '…' || right(ov.order_id::text, 4),
        'detail', ov.overflow_units::text || ' u.',
        'resolved', (ov.resolved_at is not null)
      ) as inc_row
      from uzta_private.stock_restoration_overflow ov
      join public.uzta_orders o on o.id = ov.order_id
      where v_has_overflow
        and o.producer_id = p_producer_id
        and ov.created_at >= v_start_ts and ov.created_at < v_end_ts
      union all
      select pg_catalog.jsonb_build_object(
        'kind', 'low_review',
        'created_at', r.created_at,
        'order_ref', left(r.order_id::text, 8) || '…' || right(r.order_id::text, 4),
        'detail', r.rating::text || '/5',
        'resolved', r.comment_hidden
      ) as inc_row
      from public.uzta_reviews r
      where v_has_reviews
        and r.producer_id = p_producer_id
        and r.rating <= 2
        and r.created_at >= v_start_ts and r.created_at < v_end_ts
    ) t;

    v_body := pg_catalog.jsonb_build_object(
      'producer', v_producer,
      'orders_summary', pg_catalog.jsonb_build_object(
        'total', v_orders_total,
        'pending', v_orders_pending,
        'completed', v_orders_completed,
        'cancelled', v_orders_cancelled
      ),
      'pickups_summary', pg_catalog.jsonb_build_object(
        'completed', v_pickups_completed,
        'pending', v_pickups_pending,
        'overdue', v_pickups_overdue
      ),
      'sales_summary', pg_catalog.jsonb_build_object(
        'completed_sales_count', v_sales_count,
        'voided_sales_count', v_voided_sales_count,
        'gross_cents', v_gross_cents,
        'seller_net_cents', v_seller_net_cents
      ),
      'commission_summary', pg_catalog.jsonb_build_object(
        'commission_active', v_commission_active,
        'rate_bps', v_rate_bps,
        'base_cents', v_gross_cents,
        'calculated_cents', v_comm_base_cents,
        'adjusted_cents', v_comm_adjusted_cents,
        'effective_cents', v_comm_effective_cents,
        'collected_cents', v_comm_collected_cents,
        'pending_cents', v_comm_pending_cents
      ),
      'operations', v_rows,
      'incidents', v_incidents
    );

  elsif p_type = 'operations_history' then
    with events as (
      select
        o.created_at as occurred_at,
        'order_created'::text as op_type,
        o.status as status,
        o.producer_id as producer_id,
        o.producer_name as producer_name,
        o.id as order_id,
        o.total_cents as amount_cents,
        ('Pedido ' || left(o.id::text, 8) || '…' || right(o.id::text, 4))::text as summary
      from public.uzta_orders o
      where o.created_at >= v_start_ts and o.created_at < v_end_ts
        and not (o.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
        )
        and (p_producer_id is null or o.producer_id = p_producer_id)
        and (v_status is null or o.status = v_status)
        and (p_order_id is null or o.id = p_order_id)

      union all

      select
        o.cancelled_at as occurred_at,
        'order_cancelled'::text as op_type,
        o.status as status,
        o.producer_id as producer_id,
        o.producer_name as producer_name,
        o.id as order_id,
        o.total_cents as amount_cents,
        ('Cancelación ' || left(o.id::text, 8) || '…' || right(o.id::text, 4))::text as summary
      from public.uzta_orders o
      where o.status = 'Cancelado'
        and o.cancelled_at is not null
        and o.cancelled_at >= v_start_ts and o.cancelled_at < v_end_ts
        and not (o.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = o.id and oi.product_id = any(v_ex_prod)
        )
        and (p_producer_id is null or o.producer_id = p_producer_id)
        and (v_status is null or o.status = v_status)
        and (p_order_id is null or o.id = p_order_id)

      union all

      select
        s.completed_at as occurred_at,
        'sale_completed'::text as op_type,
        'Completado'::text as status,
        s.producer_id as producer_id,
        coalesce(pr.name, 'Productor') as producer_name,
        s.order_id as order_id,
        s.gross_cents as amount_cents,
        ('Venta completada ' || left(s.order_id::text, 8) || '…' || right(s.order_id::text, 4))::text as summary
      from public.uzta_sales s
      left join public.uzta_producers pr on pr.id = s.producer_id
      where v_has_sales
        and s.completed_at >= v_start_ts and s.completed_at < v_end_ts
        and not (s.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
        )
        and (p_producer_id is null or s.producer_id = p_producer_id)
        and (v_status is null or v_status = 'Completado')
        and (p_order_id is null or s.order_id = p_order_id)

      union all

      select
        e.created_at as occurred_at,
        ('commission_' || e.kind)::text as op_type,
        e.kind as status,
        s.producer_id as producer_id,
        coalesce(pr.name, 'Productor') as producer_name,
        s.order_id as order_id,
        e.amount_cents as amount_cents,
        coalesce(nullif(btrim(e.reference), ''), ('Evento comisión ' || e.kind))::text as summary
      from public.uzta_commission_events e
      join public.uzta_sales s on s.id = e.sale_id
      left join public.uzta_producers pr on pr.id = s.producer_id
      where v_has_events
        and e.created_at >= v_start_ts and e.created_at < v_end_ts
        and not (s.producer_id = any(v_ex_farm))
        and not exists (
          select 1 from public.uzta_order_items oi
          where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
        )
        and (p_producer_id is null or s.producer_id = p_producer_id)
        and (p_order_id is null or s.order_id = p_order_id)

      union all

      select
        ov.created_at as occurred_at,
        'stock_overflow'::text as op_type,
        case when ov.resolved_at is null then 'Pendiente' else 'Resuelto' end as status,
        o.producer_id as producer_id,
        o.producer_name as producer_name,
        ov.order_id as order_id,
        null::bigint as amount_cents,
        ('Exceso restauración stock: ' || ov.overflow_units::text || ' u.')::text as summary
      from uzta_private.stock_restoration_overflow ov
      join public.uzta_orders o on o.id = ov.order_id
      where v_has_overflow
        and ov.created_at >= v_start_ts and ov.created_at < v_end_ts
        and not (o.producer_id = any(v_ex_farm))
        and not (ov.product_id = any(v_ex_prod))
        and (p_producer_id is null or o.producer_id = p_producer_id)
        and (p_order_id is null or ov.order_id = p_order_id)

      union all

      select
        (ex.expense_date::timestamp at time zone 'UTC') as occurred_at,
        'expense'::text as op_type,
        case when ex.voided_at is null then 'Activo' else 'Anulado' end as status,
        null::uuid as producer_id,
        null::text as producer_name,
        null::uuid as order_id,
        ex.amount_cents as amount_cents,
        ex.description as summary
      from uzta_private.admin_expenses ex
      where ex.expense_date >= p_from and ex.expense_date <= p_to
        and p_producer_id is null
        and p_order_id is null

      union all

      select
        al.created_at as occurred_at,
        'audit'::text as op_type,
        'Registrado'::text as status,
        null::uuid as producer_id,
        null::text as producer_name,
        null::uuid as order_id,
        null::bigint as amount_cents,
        (al.action || case when al.reason <> '' then ' · ' || al.reason else '' end)::text as summary
      from uzta_private.admin_audit_log al
      where al.created_at >= v_start_ts and al.created_at < v_end_ts
        and p_producer_id is null
        and p_order_id is null
    ),
    filtered_events as (
      select *
      from events
      where (v_op_type is null or op_type = v_op_type)
      order by occurred_at desc
      limit 250
    )
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'occurred_at', fe.occurred_at,
          'op_type', fe.op_type,
          'status', fe.status,
          'producer_id', fe.producer_id,
          'producer_name', fe.producer_name,
          'order_ref', case when fe.order_id is not null then left(fe.order_id::text, 8) || '…' || right(fe.order_id::text, 4) else null end,
          'amount_cents', fe.amount_cents,
          'summary', fe.summary
        )
        order by fe.occurred_at desc
      ),
      '[]'::jsonb
    ) into v_ops
    from filtered_events fe;

    v_body := pg_catalog.jsonb_build_object(
      'total_returned', pg_catalog.jsonb_array_length(v_ops),
      'limit_applied', 250,
      'events', v_ops
    );

  elsif p_type = 'accounting' then
    -- Reconciliation lines (sales + commission events snapshot)
    select coalesce(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object(
          'sale_ref', left(s.id::text, 8) || '…' || right(s.id::text, 4),
          'order_ref', left(s.order_id::text, 8) || '…' || right(s.order_id::text, 4),
          'completed_at', s.completed_at,
          'producer_name', coalesce(pr.name, 'Productor'),
          'gross_cents', s.gross_cents,
          'rate_bps', s.rate_bps,
          'commission_base_cents', s.commission_cents,
          'adjusted_cents', coalesce(ev.adjusted_cents, 0),
          'effective_cents', case when coalesce(ev.is_voided, false) then 0 else s.commission_cents + coalesce(ev.adjusted_cents, 0) end,
          'collected_cents', coalesce(ev.collected_cents, 0),
          'pending_cents', case when coalesce(ev.is_voided, false) then 0 else greatest(0, s.commission_cents + coalesce(ev.adjusted_cents, 0) - coalesce(ev.collected_cents, 0)) end,
          'voided', coalesce(ev.is_voided, false)
        )
        order by s.completed_at asc, s.id asc
      ),
      '[]'::jsonb
    ) into v_rows
    from public.uzta_sales s
    left join public.uzta_producers pr on pr.id = s.producer_id
    left join lateral (
      select
        coalesce(sum(e.amount_cents) filter (where e.kind = 'adjust'), 0)::bigint as adjusted_cents,
        coalesce(sum(e.amount_cents) filter (where e.kind = 'collect'), 0)::bigint as collected_cents,
        coalesce(bool_or(e.kind = 'void'), false) as is_voided
      from public.uzta_commission_events e
      where e.sale_id = s.id
    ) ev on v_has_events
    where v_has_sales
      and s.completed_at >= v_start_ts and s.completed_at < v_end_ts
      and not (s.producer_id = any(v_ex_farm))
      and not exists (
        select 1 from public.uzta_order_items oi
        where oi.order_id = s.order_id and oi.product_id = any(v_ex_prod)
      );

    v_body := pg_catalog.jsonb_build_object(
      'platform_revenue', pg_catalog.jsonb_build_object(
        'own_revenue_cents', v_comm_effective_cents,
        'commissions_generated_cents', v_comm_base_cents,
        'commissions_invoiced_cents', null,
        'commissions_collected_cents', v_comm_collected_cents,
        'commissions_pending_cents', v_comm_pending_cents,
        'adjustments_cents', v_comm_adjusted_cents,
        'voided_sales_count', v_voided_sales_count
      ),
      'producer_sales_context', pg_catalog.jsonb_build_object(
        'sales_count', v_sales_count,
        'gross_cents', v_gross_cents,
        'seller_net_cents', v_seller_net_cents
      ),
      'expenses', pg_catalog.jsonb_build_object(
        'count', v_expenses_count,
        'total_cents', v_expenses_cents,
        'items', v_expenses_items
      ),
      'result_before_tax_cents', v_result_before_tax,
      'cash_result_before_tax_cents', v_cash_result_before_tax,
      'monthly_summary', v_series,
      'annual_summary', v_annual,
      'reconciliation_lines', v_rows,
      'limitations', pg_catalog.jsonb_build_object(
        'official_invoices_available', false,
        'tax_returns_available', false,
        'bank_statements_available', false
      )
    );

  elsif p_type = 'custom' then
    v_body := pg_catalog.jsonb_build_object('sections_included', pg_catalog.to_jsonb(v_sections));
    if 'producers' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'producers', pg_catalog.jsonb_build_object(
          'registered', v_producers_count,
          'active', v_producers_active,
          'inactive', v_producers_count - v_producers_active
        )
      );
    end if;
    if 'products' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'products', pg_catalog.jsonb_build_object(
          'total', v_products_total,
          'published', v_products_published,
          'available', v_products_available
        )
      );
    end if;
    if 'orders' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'orders', pg_catalog.jsonb_build_object(
          'received', v_orders_total,
          'pending', v_orders_pending,
          'completed', v_orders_completed,
          'cancelled', v_orders_cancelled
        )
      );
    end if;
    if 'pickups' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'pickups', pg_catalog.jsonb_build_object(
          'completed', v_pickups_completed,
          'pending', v_pickups_pending,
          'overdue', v_pickups_overdue
        )
      );
    end if;
    if 'sales_commissions' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'producer_sales', pg_catalog.jsonb_build_object(
          'sales_count', v_sales_count,
          'voided_sales_count', v_voided_sales_count,
          'gross_cents', v_gross_cents,
          'seller_net_cents', v_seller_net_cents
        ),
        'platform_revenue', pg_catalog.jsonb_build_object(
          'commission_base_cents', v_comm_base_cents,
          'commission_adjusted_cents', v_comm_adjusted_cents,
          'commission_effective_cents', v_comm_effective_cents,
          'commission_collected_cents', v_comm_collected_cents,
          'commission_pending_cents', v_comm_pending_cents
        )
      );
    end if;
    if 'incidents' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'incidents', pg_catalog.jsonb_build_object(
          'overflow_open', v_overflow_open,
          'overflow_resolved', v_overflow_resolved,
          'low_reviews', v_low_reviews
        )
      );
    end if;
    if 'expenses' = any(v_sections) then
      v_body := v_body || pg_catalog.jsonb_build_object(
        'expenses', pg_catalog.jsonb_build_object(
          'count', v_expenses_count,
          'total_cents', v_expenses_cents,
          'items', v_expenses_items
        )
      );
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'report_type', p_type,
    'generated_at', v_now,
    'period_from', p_from,
    'period_to', p_to,
    'examples_included', p_include_examples,
    'detected_example_orders', v_detected_examples,
    'commission_config', v_config_json,
    'data', v_body
  );
end;
$$;
revoke all on function uzta_private.admin_report_data(text, date, date, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[])
  from public, anon;
grant execute on function uzta_private.admin_report_data(text, date, date, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[])
  to authenticated;

create function public.uzta_admin_report_data(
  p_type text,
  p_from date,
  p_to date,
  p_producer_id uuid default null,
  p_status text default null,
  p_operation_type text default null,
  p_order_id uuid default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_tax_reserve_bps integer default 0,
  p_sections text[] default array['producers','products','orders','pickups','sales_commissions','incidents','expenses']::text[]
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_report_data(
    p_type, p_from, p_to, p_producer_id, p_status, p_operation_type, p_order_id,
    p_include_examples, p_exclude_producer_ids, p_exclude_product_ids, p_tax_reserve_bps, p_sections
  );
$$;
revoke all on function public.uzta_admin_report_data(text, date, date, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[])
  from public, anon;
grant execute on function public.uzta_admin_report_data(text, date, date, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Immutable report versioning RPCs (server-computed snapshot + SHA-256)
-- ---------------------------------------------------------------------------

create function uzta_private.admin_create_report_record(
  p_type text,
  p_language text,
  p_from date,
  p_to date,
  p_title text,
  p_producer_id uuid default null,
  p_status text default null,
  p_operation_type text default null,
  p_order_id uuid default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_tax_reserve_bps integer default 0,
  p_sections text[] default array['producers','products','orders','pickups','sales_commissions','incidents','expenses']::text[],
  p_supersedes_id uuid default null,
  p_reason text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_title text := btrim(coalesce(p_title, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_prefix text;
  v_period_key text;
  v_seq integer;
  v_new_id uuid := gen_random_uuid();
  v_root_id uuid;
  v_version integer := 1;
  v_report_number text;
  v_prev uzta_private.admin_report_documents;
  v_payload jsonb;
  v_sha256 text;
  v_filters jsonb;
  v_row uzta_private.admin_report_documents;
begin
  if v_actor is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_language is null or p_language not in ('es', 'fr', 'en', 'eu') then
    raise exception 'Invalid report language' using errcode = '22023';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 160 then
    raise exception 'Report title must be between 1 and 160 characters' using errcode = '22023';
  end if;
  if char_length(v_reason) > 400 then
    raise exception 'Reason too long' using errcode = '22023';
  end if;

  -- Compute authoritative snapshot strictly on the server inside PostgreSQL.
  v_payload := uzta_private.admin_report_data(
    p_type, p_from, p_to, p_producer_id, p_status, p_operation_type, p_order_id,
    p_include_examples, p_exclude_producer_ids, p_exclude_product_ids, p_tax_reserve_bps, p_sections
  );

  if pg_catalog.octet_length(v_payload::text) > 524288 then
    raise exception 'Report snapshot exceeds maximum size (512 KB); narrow the period or filters' using errcode = '22023';
  end if;

  v_sha256 := pg_catalog.encode(
    pg_catalog.sha256(pg_catalog.convert_to(v_payload::text, 'UTF8')),
    'hex'
  );

  if p_supersedes_id is not null then
    if char_length(v_reason) < 3 then
      raise exception 'Correction reason is required for a new version' using errcode = '22023';
    end if;
    select * into v_prev
    from uzta_private.admin_report_documents
    where id = p_supersedes_id
    for update;
    if not found then
      raise exception 'Previous report version not found' using errcode = 'P0002';
    end if;
    if v_prev.report_type is distinct from p_type then
      raise exception 'Cannot supersede a report of a different type' using errcode = '22023';
    end if;
    v_root_id := v_prev.root_report_id;
    select coalesce(max(version), 1) + 1 into v_version
    from uzta_private.admin_report_documents
    where root_report_id = v_root_id;
    select regexp_replace(d.report_number, '-V[0-9]+$', '') || '-V' || v_version::text
    into v_report_number
    from uzta_private.admin_report_documents d
    where d.id = v_root_id;
  else
    v_prefix := case p_type
      when 'general' then 'GEN'
      when 'monthly_summary' then 'MEN'
      when 'producer_statement' then 'PRO'
      when 'operations_history' then 'OPS'
      when 'accounting' then 'GES'
      when 'custom' then 'PER'
    end;
    v_period_key := v_prefix || '-' || to_char(p_to, 'YYYYMM');
    insert into uzta_private.admin_report_counters (period_key, last_seq)
    values (v_period_key, 1)
    on conflict (period_key) do update
      set last_seq = uzta_private.admin_report_counters.last_seq + 1
    returning last_seq into v_seq;
    v_report_number := 'UZTA-' || v_period_key || '-' || lpad(v_seq::text, 4, '0');
    v_root_id := v_new_id;
  end if;

  v_filters := pg_catalog.jsonb_build_object(
    'status', p_status,
    'operation_type', p_operation_type,
    'order_id', p_order_id,
    'include_examples', coalesce(p_include_examples, false),
    'sections', coalesce(p_sections, '{}'::text[])
  );

  insert into uzta_private.admin_report_documents (
    id, report_number, report_type, root_report_id, supersedes_id, version,
    language, period_from, period_to, producer_id, title, reason,
    tax_reserve_bps, filters, payload_snapshot, content_sha256, actor_id
  ) values (
    v_new_id, v_report_number, p_type, v_root_id, p_supersedes_id, v_version,
    p_language, p_from, p_to, p_producer_id, v_title, v_reason,
    coalesce(p_tax_reserve_bps, 0), v_filters, v_payload, v_sha256, v_actor
  )
  returning * into v_row;

  perform uzta_private.write_admin_audit(
    case when v_version = 1 then 'admin.report.generate' else 'admin.report.revise' end,
    'uzta_private.admin_report_documents',
    v_row.id::text,
    case when p_supersedes_id is not null then pg_catalog.jsonb_build_object('supersedes_id', p_supersedes_id) else null end,
    pg_catalog.jsonb_build_object(
      'report_number', v_row.report_number,
      'report_type', v_row.report_type,
      'version', v_row.version,
      'language', v_row.language,
      'sha256', v_row.content_sha256
    ),
    v_reason
  );

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'report_number', v_row.report_number,
    'report_type', v_row.report_type,
    'root_report_id', v_row.root_report_id,
    'supersedes_id', v_row.supersedes_id,
    'version', v_row.version,
    'language', v_row.language,
    'period_from', v_row.period_from,
    'period_to', v_row.period_to,
    'producer_id', v_row.producer_id,
    'title', v_row.title,
    'reason', v_row.reason,
    'tax_reserve_bps', v_row.tax_reserve_bps,
    'filters', v_row.filters,
    'payload_snapshot', v_row.payload_snapshot,
    'content_sha256', v_row.content_sha256,
    'actor_ref', left(v_row.actor_id::text, 8) || '…' || right(v_row.actor_id::text, 4),
    'created_at', v_row.created_at
  );
end;
$$;
revoke all on function uzta_private.admin_create_report_record(
  text, text, date, date, text, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[], uuid, text
) from public, anon;
grant execute on function uzta_private.admin_create_report_record(
  text, text, date, date, text, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[], uuid, text
) to authenticated;

create function public.uzta_admin_create_report_record(
  p_type text,
  p_language text,
  p_from date,
  p_to date,
  p_title text,
  p_producer_id uuid default null,
  p_status text default null,
  p_operation_type text default null,
  p_order_id uuid default null,
  p_include_examples boolean default false,
  p_exclude_producer_ids uuid[] default '{}'::uuid[],
  p_exclude_product_ids uuid[] default '{}'::uuid[],
  p_tax_reserve_bps integer default 0,
  p_sections text[] default array['producers','products','orders','pickups','sales_commissions','incidents','expenses']::text[],
  p_supersedes_id uuid default null,
  p_reason text default ''
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.admin_create_report_record(
    p_type, p_language, p_from, p_to, p_title, p_producer_id, p_status, p_operation_type,
    p_order_id, p_include_examples, p_exclude_producer_ids, p_exclude_product_ids,
    p_tax_reserve_bps, p_sections, p_supersedes_id, p_reason
  );
$$;
revoke all on function public.uzta_admin_create_report_record(
  text, text, date, date, text, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[], uuid, text
) from public, anon;
grant execute on function public.uzta_admin_create_report_record(
  text, text, date, date, text, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[], uuid, text
) to authenticated;

create function uzta_private.admin_list_report_records(
  p_type text default null,
  p_producer_id uuid default null,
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
  v_total bigint := 0;
  v_items jsonb := '[]'::jsonb;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_type is not null and p_type not in (
    'general', 'monthly_summary', 'producer_statement', 'operations_history', 'accounting', 'custom'
  ) then
    raise exception 'Invalid report type filter' using errcode = '22023';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 then
    raise exception 'Limit must be between 1 and 100' using errcode = '22023';
  end if;
  if p_offset is null or p_offset < 0 or p_offset > 100000 then
    raise exception 'Invalid offset' using errcode = '22023';
  end if;

  select count(*)::bigint into v_total
  from uzta_private.admin_report_documents d
  where (p_type is null or d.report_type = p_type)
    and (p_producer_id is null or d.producer_id = p_producer_id);

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', r.id,
        'report_number', r.report_number,
        'report_type', r.report_type,
        'root_report_id', r.root_report_id,
        'supersedes_id', r.supersedes_id,
        'version', r.version,
        'language', r.language,
        'period_from', r.period_from,
        'period_to', r.period_to,
        'producer_id', r.producer_id,
        'producer_name', r.producer_name,
        'title', r.title,
        'reason', r.reason,
        'tax_reserve_bps', r.tax_reserve_bps,
        'content_sha256', r.content_sha256,
        'actor_ref', left(r.actor_id::text, 8) || '…' || right(r.actor_id::text, 4),
        'created_at', r.created_at
      )
      order by r.created_at desc, r.id desc
    ),
    '[]'::jsonb
  ) into v_items
  from (
    select d.*, pr.name as producer_name
    from uzta_private.admin_report_documents d
    left join public.uzta_producers pr on pr.id = d.producer_id
    where (p_type is null or d.report_type = p_type)
      and (p_producer_id is null or d.producer_id = p_producer_id)
    order by d.created_at desc, d.id desc
    limit p_limit
    offset p_offset
  ) r;

  return pg_catalog.jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'limit', p_limit,
    'offset', p_offset,
    'has_more', (p_offset::bigint + pg_catalog.jsonb_array_length(v_items)) < v_total
  );
end;
$$;
revoke all on function uzta_private.admin_list_report_records(text, uuid, integer, integer)
  from public, anon;
grant execute on function uzta_private.admin_list_report_records(text, uuid, integer, integer)
  to authenticated;

create function public.uzta_admin_list_report_records(
  p_type text default null,
  p_producer_id uuid default null,
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_list_report_records(p_type, p_producer_id, p_limit, p_offset);
$$;
revoke all on function public.uzta_admin_list_report_records(text, uuid, integer, integer)
  from public, anon;
grant execute on function public.uzta_admin_list_report_records(text, uuid, integer, integer)
  to authenticated;

create function uzta_private.admin_get_report_record(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_row record;
begin
  if auth.uid() is null or not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if p_id is null then
    raise exception 'Report ID required' using errcode = '22023';
  end if;

  select d.*, pr.name as producer_name
  into v_row
  from uzta_private.admin_report_documents d
  left join public.uzta_producers pr on pr.id = d.producer_id
  where d.id = p_id;

  if not found then
    raise exception 'Report document not found' using errcode = 'P0002';
  end if;

  return pg_catalog.jsonb_build_object(
    'id', v_row.id,
    'report_number', v_row.report_number,
    'report_type', v_row.report_type,
    'root_report_id', v_row.root_report_id,
    'supersedes_id', v_row.supersedes_id,
    'version', v_row.version,
    'language', v_row.language,
    'period_from', v_row.period_from,
    'period_to', v_row.period_to,
    'producer_id', v_row.producer_id,
    'producer_name', v_row.producer_name,
    'title', v_row.title,
    'reason', v_row.reason,
    'tax_reserve_bps', v_row.tax_reserve_bps,
    'filters', v_row.filters,
    'payload_snapshot', v_row.payload_snapshot,
    'content_sha256', v_row.content_sha256,
    'actor_ref', left(v_row.actor_id::text, 8) || '…' || right(v_row.actor_id::text, 4),
    'created_at', v_row.created_at
  );
end;
$$;
revoke all on function uzta_private.admin_get_report_record(uuid)
  from public, anon;
grant execute on function uzta_private.admin_get_report_record(uuid)
  to authenticated;

create function public.uzta_admin_get_report_record(p_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.admin_get_report_record(p_id);
$$;
revoke all on function public.uzta_admin_get_report_record(uuid)
  from public, anon;
grant execute on function public.uzta_admin_get_report_record(uuid)
  to authenticated;

notify pgrst, 'reload schema';

-- -----------------------------------------------------------------------------
-- PASO 10: Comprobaciones de integridad y prueba real en solo lectura
-- -----------------------------------------------------------------------------
do $$
declare
  v_public_rpcs text[] := array[
    'uzta_admin_overview',
    'uzta_admin_list_audit_log',
    'uzta_admin_list_producers',
    'uzta_admin_get_producer',
    'uzta_admin_set_producer_active',
    'uzta_admin_dashboard',
    'uzta_admin_list_producers_v2',
    'uzta_admin_get_producer_profile',
    'uzta_admin_list_producer_options',
    'uzta_admin_list_products',
    'uzta_admin_get_product_detail',
    'uzta_admin_list_orders',
    'uzta_admin_get_order_detail',
    'uzta_admin_list_pickups',
    'uzta_admin_list_customers',
    'uzta_admin_get_customer_detail',
    'uzta_admin_finance_overview',
    'uzta_admin_list_finance_entries',
    'uzta_admin_list_reviews',
    'uzta_admin_set_review_comment_hidden',
    'uzta_admin_list_incidents',
    'uzta_admin_resolve_stock_overflow',
    'uzta_admin_list_expenses',
    'uzta_admin_add_expense',
    'uzta_admin_void_expense',
    'uzta_admin_report_data',
    'uzta_admin_create_report_record',
    'uzta_admin_list_report_records',
    'uzta_admin_get_report_record'
  ];
  v_private_rpcs text[] := array[
    'admin_overview',
    'admin_list_audit_log',
    'admin_list_producers',
    'admin_get_producer',
    'admin_set_producer_active',
    'admin_dashboard',
    'admin_list_producers_v2',
    'admin_get_producer_profile',
    'admin_list_producer_options',
    'admin_list_products',
    'admin_get_product_detail',
    'admin_list_orders',
    'admin_get_order_detail',
    'admin_list_pickups',
    'admin_list_customers',
    'admin_get_customer_detail',
    'admin_finance_overview',
    'admin_list_finance_entries',
    'admin_list_reviews',
    'admin_set_review_comment_hidden',
    'admin_list_incidents',
    'admin_resolve_stock_overflow',
    'admin_list_expenses',
    'admin_add_expense',
    'admin_void_expense',
    'admin_report_data',
    'admin_create_report_record',
    'admin_list_report_records',
    'admin_get_report_record'
  ];
  v_internal_only text[] := array[
    'prevent_admin_audit_mutation',
    'sanitize_audit_state',
    'write_admin_audit',
    'protect_admin_expenses',
    'prevent_admin_report_mutation'
  ];
  v_private_tables text[] := array[
    'stock_restoration_overflow',
    'admin_audit_log',
    'admin_expenses',
    'admin_report_counters',
    'admin_report_documents'
  ];
  v_count integer;
  v_bad integer;
  v_rate_bps integer;
  v_comm_reviewed boolean;
  v_admin_id uuid;
  v_producer_id uuid;
  v_prev_sub text;
  v_prev_claims text;
  v_res jsonb;
begin
  -- 10.1 Exactamente 29 RPC públicas SECURITY INVOKER con search_path = '' y sin anon/PUBLIC
  select count(*) into v_count
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = any(v_public_rpcs);
  if v_count <> 29 then
    raise exception 'Integrity check failed: expected 29 public RPCs, found %', v_count;
  end if;

  select count(*) into v_bad
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = any(v_public_rpcs)
    and (
      p.prosecdef is true
      or not exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=""', 'search_path=')
      )
      or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      or not pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    );
  if v_bad > 0 then
    raise exception 'Integrity check failed: % public RPC(s) violate INVOKER/search_path/grant rules', v_bad;
  end if;

  -- 10.2 Exactamente 29 RPC privadas SECURITY DEFINER con search_path = '' y sin anon/PUBLIC
  select count(*) into v_count
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'uzta_private' and p.proname = any(v_private_rpcs);
  if v_count <> 29 then
    raise exception 'Integrity check failed: expected 29 private RPCs, found %', v_count;
  end if;

  select count(*) into v_bad
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'uzta_private'
    and p.proname = any(v_private_rpcs)
    and (
      p.prosecdef is not true
      or not exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=""', 'search_path=')
      )
      or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      or not pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    );
  if v_bad > 0 then
    raise exception 'Integrity check failed: % private RPC(s) violate DEFINER/search_path/grant rules', v_bad;
  end if;

  -- 10.3 Los 5 helpers/triggers internos: search_path = '' y cero EXECUTE para anon/authenticated
  select count(*) into v_count
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'uzta_private' and p.proname = any(v_internal_only);
  if v_count <> 5 then
    raise exception 'Integrity check failed: expected 5 internal helpers/triggers, found %', v_count;
  end if;

  select count(*) into v_bad
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'uzta_private'
    and p.proname = any(v_internal_only)
    and (
      not exists (
        select 1 from unnest(coalesce(p.proconfig, '{}'::text[])) cfg
        where cfg in ('search_path=""', 'search_path=')
      )
      or pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE')
      or pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE')
    );
  if v_bad > 0 then
    raise exception 'Integrity check failed: % internal helper/trigger(s) violate search_path/revoke rules', v_bad;
  end if;

  -- 10.4 Las 5 tablas privadas: existen, RLS activado y cero privilegios para anon/authenticated/PUBLIC
  select count(*) into v_count
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'uzta_private'
    and c.relname = any(v_private_tables)
    and c.relkind = 'r';
  if v_count <> 5 then
    raise exception 'Integrity check failed: expected 5 private tables, found %', v_count;
  end if;

  select count(*) into v_bad
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'uzta_private'
    and c.relname = any(v_private_tables)
    and (
      c.relrowsecurity is not true
      or pg_catalog.has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
      or pg_catalog.has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    );
  if v_bad > 0 then
    raise exception 'Integrity check failed: % private table(s) lack RLS or leak privileges', v_bad;
  end if;

  -- 10.5 Los 6 triggers append-only / inmutabilidad creados
  select count(*) into v_count
  from pg_catalog.pg_trigger t
  join pg_catalog.pg_class c on c.oid = t.tgrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'uzta_private'
    and not t.tgisinternal
    and (c.relname, t.tgname) in (
      ('admin_audit_log', 'admin_audit_log_no_update_delete'),
      ('admin_audit_log', 'admin_audit_log_no_truncate'),
      ('admin_expenses', 'admin_expenses_protect_update_delete'),
      ('admin_expenses', 'admin_expenses_protect_truncate'),
      ('admin_report_documents', 'admin_report_docs_no_update_delete'),
      ('admin_report_documents', 'admin_report_docs_no_truncate')
    );
  if v_count <> 6 then
    raise exception 'Integrity check failed: expected 6 immutability triggers, found %', v_count;
  end if;

  -- 10.6 Comisiones permanecen intactas (0 / false)
  select c.rate_bps, c.commercial_reviewed
  into v_rate_bps, v_comm_reviewed
  from uzta_private.commission_config c
  where c.singleton is true;

  if v_rate_bps is distinct from 0 or v_comm_reviewed is distinct from false then
    raise exception 'Integrity check failed: commission_config altered (rate_bps=%, commercial_reviewed=%)',
      v_rate_bps, v_comm_reviewed;
  end if;

  -- 10.7 Prueba real de solo lectura: operations_history y producer_statement
  --      con uzta_private.stock_restoration_overflow vacía (0 filas)
  select ca.user_id into v_admin_id
  from uzta_private.commission_admins ca
  order by ca.user_id
  limit 1;

  if v_admin_id is null then
    raise notice 'SMOKE TEST PARCIAL: uzta_private.commission_admins está vacía; se omite ejecución autenticada de informes.';
  else
    v_prev_sub := pg_catalog.current_setting('request.jwt.claim.sub', true);
    v_prev_claims := pg_catalog.current_setting('request.jwt.claims', true);

    perform pg_catalog.set_config('request.jwt.claim.sub', v_admin_id::text, true);
    perform pg_catalog.set_config(
      'request.jwt.claims',
      pg_catalog.jsonb_build_object('sub', v_admin_id::text, 'role', 'authenticated')::text,
      true
    );

    -- operations_history (solo lectura, válido incluso con 0 filas en pedidos/overflow)
    v_res := public.uzta_admin_report_data(
      'operations_history',
      (pg_catalog.now() at time zone 'UTC')::date - 30,
      (pg_catalog.now() at time zone 'UTC')::date
    );
    if v_res ->> 'report_type' is distinct from 'operations_history' then
      raise exception 'Smoke test failed: operations_history returned unexpected payload';
    end if;

    -- producer_statement (solo lectura, requiere al menos 1 productor real)
    select pr.id into v_producer_id
    from public.uzta_producers pr
    order by pr.created_at asc, pr.id asc
    limit 1;

    if v_producer_id is null then
      raise notice 'SMOKE TEST PARCIAL: public.uzta_producers está vacía; no se pudo invocar producer_statement con un productor real.';
    else
      v_res := public.uzta_admin_report_data(
        'producer_statement',
        (pg_catalog.now() at time zone 'UTC')::date - 30,
        (pg_catalog.now() at time zone 'UTC')::date,
        v_producer_id
      );
      if v_res ->> 'report_type' is distinct from 'producer_statement' then
        raise exception 'Smoke test failed: producer_statement returned unexpected payload';
      end if;
    end if;

    -- Verificación adicional de lectura de incidencias y dashboard con overflow vacía
    v_res := public.uzta_admin_list_incidents('all', 'open');
    if (v_res -> 'capabilities' ->> 'stock_overflow_available')::boolean is not true then
      raise exception 'Smoke test failed: stock_overflow_available expected true';
    end if;

    v_res := public.uzta_admin_dashboard(30);
    if (v_res -> 'stock_overflow' ->> 'available')::boolean is not true then
      raise exception 'Smoke test failed: dashboard stock_overflow.available expected true';
    end if;

    -- Restaurar configuración de sesión inmediatamente
    perform pg_catalog.set_config('request.jwt.claim.sub', coalesce(v_prev_sub, ''), true);
    perform pg_catalog.set_config('request.jwt.claims', coalesce(v_prev_claims, ''), true);

    raise notice 'SMOKE TEST OK: operations_history, producer_statement (si había productor), list_incidents y dashboard ejecutados con stock_restoration_overflow vacía.';
  end if;

  raise notice 'PASO 10 OK: integridad completa verificada. Listo para COMMIT.';
end;
$$;

commit;

-- -----------------------------------------------------------------------------
-- RESUMEN FINAL DE SOLO LECTURA (se muestra como resultado en SQL Editor)
-- -----------------------------------------------------------------------------
select
  (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname like 'uzta_admin_%' and p.proname <> 'uzta_admin_application_events') as public_admin_rpcs_expected_29,
  (select count(*) from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'uzta_private' and p.proname like 'admin_%') as private_admin_rpcs_expected_29,
  (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'uzta_private' and c.relname in (
     'stock_restoration_overflow', 'admin_audit_log', 'admin_expenses', 'admin_report_counters', 'admin_report_documents'
   ) and c.relrowsecurity is true) as private_tables_with_rls_expected_5,
  (select count(*) from uzta_private.stock_restoration_overflow) as overflow_rows,
  (select rate_bps from uzta_private.commission_config where singleton is true) as rate_bps_expected_0,
  (select commercial_reviewed from uzta_private.commission_config where singleton is true) as commercial_reviewed_expected_false;
