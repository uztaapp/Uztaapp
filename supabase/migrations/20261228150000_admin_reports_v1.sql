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
