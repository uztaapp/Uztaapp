-- Phase 11 (F-01 + F-03): Persistent product translations, in-flight locks,
-- atomic per-user and global daily Gemini rate limits, and server-side seller
-- category scoping for product identification.
--
-- Budget constraint: 0 EUR (pure PostgreSQL inside Supabase; no Redis/KV/external service).
-- All internal tables live in uzta_private with RLS enabled and zero privileges
-- for public, anon, or authenticated. Exposed wrappers in public are SECURITY INVOKER.
--
-- Initial conservative limits (adjustable via uzta_private.ai_rate_config):
--   identify_product:  5 / 60s per user, 20 / UTC day per user, 100 / UTC day global.
--   translate_product: 12 / 60s per user, 40 / UTC day per user, 200 / UTC day global.
--
-- Note: Do NOT apply remotely without explicit authorization and coordinated
-- Edge Function deployment. Builds on existing M1-M3 schema (approved_seller_mode).

-- ---------------------------------------------------------------------------
-- 1. Helpers (private, non-exposed)
-- ---------------------------------------------------------------------------

create or replace function uzta_private.is_anonymous_session()
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_raw text := nullif(pg_catalog.current_setting('request.jwt.claims', true), '');
  v_claims jsonb;
  v_flag jsonb;
begin
  if v_raw is null then
    return false;
  end if;
  begin
    v_claims := v_raw::jsonb;
  exception when others then
    return true;
  end;
  if pg_catalog.jsonb_typeof(v_claims) is distinct from 'object' then
    return true;
  end if;
  if not (v_claims ? 'is_anonymous') then
    return false;
  end if;
  v_flag := v_claims -> 'is_anonymous';
  if pg_catalog.jsonb_typeof(v_flag) = 'null' then
    return false;
  end if;
  if pg_catalog.jsonb_typeof(v_flag) = 'boolean' then
    return (v_flag)::boolean;
  end if;
  return true;
end;
$$;
revoke all on function uzta_private.is_anonymous_session() from public, anon, authenticated;

create or replace function uzta_private.product_source_hash(
  p_name text,
  p_description text
)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.encode(
    pg_catalog.sha256(
      pg_catalog.convert_to(
        coalesce(p_name, '') || E'\x1f' || coalesce(p_description, ''),
        'UTF8'
      )
    ),
    'hex'
  );
$$;
revoke all on function uzta_private.product_source_hash(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Internal tables in uzta_private (RLS ON, zero direct client access)
--    Named without the 'uzta_' prefix to match uzta_private conventions.
-- ---------------------------------------------------------------------------

create table uzta_private.ai_rate_config (
  feature text primary key check (feature in ('identify_product', 'translate_product')),
  user_window_seconds integer not null check (user_window_seconds between 10 and 3600),
  user_window_limit integer not null check (user_window_limit between 1 and 500),
  user_daily_limit integer not null check (user_daily_limit between 1 and 5000),
  global_daily_limit integer not null check (global_daily_limit between 1 and 50000),
  updated_at timestamptz not null default pg_catalog.now()
);
alter table uzta_private.ai_rate_config enable row level security;
revoke all on table uzta_private.ai_rate_config from public, anon, authenticated;

insert into uzta_private.ai_rate_config (
  feature,
  user_window_seconds,
  user_window_limit,
  user_daily_limit,
  global_daily_limit
)
values
  ('identify_product', 60, 5, 20, 100),
  ('translate_product', 60, 12, 40, 200)
on conflict (feature) do nothing;

create table uzta_private.ai_rate_windows (
  feature text not null references uzta_private.ai_rate_config(feature),
  user_id uuid not null references auth.users(id) on delete cascade,
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (feature, user_id, window_start)
);
create index ai_rate_windows_expiry_idx
  on uzta_private.ai_rate_windows (window_start);
alter table uzta_private.ai_rate_windows enable row level security;
revoke all on table uzta_private.ai_rate_windows from public, anon, authenticated;

create table uzta_private.ai_user_daily_usage (
  feature text not null references uzta_private.ai_rate_config(feature),
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (feature, user_id, usage_day)
);
create index ai_user_daily_usage_expiry_idx
  on uzta_private.ai_user_daily_usage (usage_day);
alter table uzta_private.ai_user_daily_usage enable row level security;
revoke all on table uzta_private.ai_user_daily_usage from public, anon, authenticated;

create table uzta_private.ai_daily_usage (
  feature text not null references uzta_private.ai_rate_config(feature),
  usage_day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (feature, usage_day)
);
create index ai_daily_usage_expiry_idx
  on uzta_private.ai_daily_usage (usage_day);
alter table uzta_private.ai_daily_usage enable row level security;
revoke all on table uzta_private.ai_daily_usage from public, anon, authenticated;

create table uzta_private.product_translations (
  product_id uuid not null references public.uzta_products(id) on delete cascade,
  language text not null check (language in ('es', 'fr', 'en', 'eu')),
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  source_name text not null check (length(btrim(source_name)) between 1 and 100),
  source_description text not null default '' check (length(source_description) <= 2000),
  translated_name text not null check (
    length(btrim(translated_name)) between 1 and 300
    and translated_name !~ E'[\\x00-\\x1F\\x7F]'
  ),
  translated_description text not null default '' check (
    length(translated_description) <= 6000
    and translated_description !~ E'[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]'
    and (
      (length(btrim(source_description)) = 0 and translated_description = '')
      or (length(btrim(source_description)) > 0 and length(btrim(translated_description)) > 0)
    )
  ),
  updated_at timestamptz not null default pg_catalog.now(),
  primary key (product_id, language)
);
alter table uzta_private.product_translations enable row level security;
revoke all on table uzta_private.product_translations from public, anon, authenticated;

create table uzta_private.product_translation_locks (
  product_id uuid not null references public.uzta_products(id) on delete cascade,
  language text not null check (language in ('es', 'fr', 'en', 'eu')),
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  token uuid not null,
  locked_until timestamptz not null,
  primary key (product_id, language)
);
create index product_translation_locks_expiry_idx
  on uzta_private.product_translation_locks (locked_until);
alter table uzta_private.product_translation_locks enable row level security;
revoke all on table uzta_private.product_translation_locks from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Automatic invalidation when product source text changes
-- ---------------------------------------------------------------------------

create or replace function uzta_private.invalidate_product_translations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name
     or new.description is distinct from old.description then
    delete from uzta_private.product_translation_locks where product_id = new.id;
    delete from uzta_private.product_translations where product_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.invalidate_product_translations() from public, anon, authenticated;

drop trigger if exists uzta_product_translation_invalidate on public.uzta_products;
create trigger uzta_product_translation_invalidate
  after update of name, description on public.uzta_products
  for each row execute function uzta_private.invalidate_product_translations();

-- ---------------------------------------------------------------------------
-- 4. Bounded cleanup & atomic rate-limit enforcement
-- ---------------------------------------------------------------------------

create or replace function uzta_private.cleanup_ai_usage(
  p_window_days integer default 7,
  p_daily_days integer default 30
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (pg_catalog.now() at time zone 'UTC')::date;
begin
  delete from uzta_private.ai_rate_windows
  where ctid in (
    select ctid from uzta_private.ai_rate_windows
    where window_start < pg_catalog.now() - pg_catalog.make_interval(days => greatest(p_window_days, 1))
    limit 200
    for update skip locked
  );

  delete from uzta_private.ai_user_daily_usage
  where ctid in (
    select ctid from uzta_private.ai_user_daily_usage
    where usage_day < v_today - greatest(p_daily_days, 2)
    limit 200
    for update skip locked
  );

  delete from uzta_private.ai_daily_usage
  where ctid in (
    select ctid from uzta_private.ai_daily_usage
    where usage_day < v_today - greatest(p_daily_days, 2)
    limit 200
    for update skip locked
  );

  delete from uzta_private.product_translation_locks
  where ctid in (
    select ctid from uzta_private.product_translation_locks
    where locked_until < pg_catalog.now() - interval '1 hour'
    limit 200
    for update skip locked
  );
end;
$$;
revoke all on function uzta_private.cleanup_ai_usage(integer, integer) from public, anon, authenticated;

-- Atomic check-and-increment across user window, user daily, and global daily caps.
-- SECURITY DEFINER justified: internal tables have zero client privileges;
-- callers never choose p_user_id or limits. Runs inside a subtransaction so that
-- hitting a later cap rolls back earlier increments atomically.
create or replace function uzta_private.consume_ai_quota(
  p_feature text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cfg uzta_private.ai_rate_config;
  v_now timestamptz := pg_catalog.now();
  v_today date := (v_now at time zone 'UTC')::date;
  v_window_start timestamptz;
  v_window_count integer;
  v_user_day_count integer;
  v_global_day_count integer;
  v_scope text;
  v_retry integer;
begin
  select * into v_cfg
  from uzta_private.ai_rate_config
  where feature = p_feature;

  if not found then
    raise exception 'Unknown AI feature' using errcode = '22023';
  end if;

  if p_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  v_window_start := pg_catalog.to_timestamp(
    pg_catalog.floor(extract(epoch from v_now) / v_cfg.user_window_seconds)
    * v_cfg.user_window_seconds
  );

  -- Bounded opportunistic maintenance (no external cron required).
  perform uzta_private.cleanup_ai_usage(7, 30);

  begin
    insert into uzta_private.ai_rate_windows (feature, user_id, window_start, count)
    values (p_feature, p_user_id, v_window_start, 1)
    on conflict (feature, user_id, window_start) do update
      set count = uzta_private.ai_rate_windows.count + 1
      where uzta_private.ai_rate_windows.count < v_cfg.user_window_limit
    returning count into v_window_count;

    if v_window_count is null then
      v_scope := 'user_window';
      v_retry := greatest(
        1,
        pg_catalog.ceil(
          extract(epoch from (v_window_start + pg_catalog.make_interval(secs => v_cfg.user_window_seconds) - v_now))
        )::integer
      );
      raise exception 'AI rate limit exceeded' using errcode = 'UZQ01';
    end if;

    insert into uzta_private.ai_user_daily_usage (feature, user_id, usage_day, count)
    values (p_feature, p_user_id, v_today, 1)
    on conflict (feature, user_id, usage_day) do update
      set count = uzta_private.ai_user_daily_usage.count + 1
      where uzta_private.ai_user_daily_usage.count < v_cfg.user_daily_limit
    returning count into v_user_day_count;

    if v_user_day_count is null then
      v_scope := 'user_daily';
      v_retry := greatest(
        1,
        pg_catalog.ceil(
          extract(epoch from (((v_today + 1)::timestamp at time zone 'UTC') - v_now))
        )::integer
      );
      raise exception 'AI daily user limit exceeded' using errcode = 'UZQ01';
    end if;

    insert into uzta_private.ai_daily_usage (feature, usage_day, count)
    values (p_feature, v_today, 1)
    on conflict (feature, usage_day) do update
      set count = uzta_private.ai_daily_usage.count + 1
      where uzta_private.ai_daily_usage.count < v_cfg.global_daily_limit
    returning count into v_global_day_count;

    if v_global_day_count is null then
      v_scope := 'global_daily';
      v_retry := greatest(
        1,
        pg_catalog.ceil(
          extract(epoch from (((v_today + 1)::timestamp at time zone 'UTC') - v_now))
        )::integer
      );
      raise exception 'AI global daily limit exceeded' using errcode = 'UZQ01';
    end if;
  exception
    when sqlstate 'UZQ01' then
      return pg_catalog.jsonb_build_object(
        'allowed', false,
        'scope', v_scope,
        'retryAfterSeconds', v_retry
      );
  end;

  return pg_catalog.jsonb_build_object(
    'allowed', true,
    'retryAfterSeconds', 0
  );
end;
$$;
revoke all on function uzta_private.consume_ai_quota(text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. F-01: Persistent product translation RPCs
-- ---------------------------------------------------------------------------

-- Read-only lookup for visitors (anonymous or signed in). Never calls Gemini or writes.
create or replace function uzta_private.get_product_translation(
  p_product_id uuid,
  p_language text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_product record;
  v_hash text;
  v_tr uzta_private.product_translations;
begin
  if p_product_id is null or p_language not in ('es', 'fr', 'en', 'eu') then
    return null;
  end if;

  select p.id, p.name, coalesce(p.description, '') as description
    into v_product
  from public.uzta_products p
  join public.uzta_producers f on f.id = p.producer_id
  where p.id = p_product_id
    and p.active = true
    and f.active = true
    and (
      uzta_private.producer_approved(f.owner_id)
      or f.owner_id = auth.uid()
    );

  if not found then
    return null;
  end if;

  v_hash := uzta_private.product_source_hash(v_product.name, v_product.description);

  select * into v_tr
  from uzta_private.product_translations
  where product_id = p_product_id
    and language = p_language
    and source_hash = v_hash;

  if not found then
    return null;
  end if;

  return pg_catalog.jsonb_build_object(
    'name', v_tr.translated_name,
    'description', v_tr.translated_description,
    'sourceName', v_product.name,
    'sourceDescription', v_product.description
  );
end;
$$;
revoke all on function uzta_private.get_product_translation(uuid, text) from public;
grant execute on function uzta_private.get_product_translation(uuid, text) to anon, authenticated;

create or replace function public.uzta_get_product_translation(
  p_product_id uuid,
  p_language text
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select uzta_private.get_product_translation(p_product_id, p_language);
$$;
revoke all on function public.uzta_get_product_translation(uuid, text) from public;
grant execute on function public.uzta_get_product_translation(uuid, text) to anon, authenticated;

-- Authenticated producer-only slot acquisition with atomic lock + quota consumption.
-- SECURITY DEFINER justified: writes private lock and quota tables; enforces
-- non-anonymous authenticated caller, producer approval, and product ownership.
create or replace function uzta_private.acquire_translation_slot(
  p_product_id uuid,
  p_language text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_product record;
  v_hash text;
  v_tr uzta_private.product_translations;
  v_token uuid := pg_catalog.gen_random_uuid();
  v_acquired uuid;
  v_quota jsonb;
begin
  if v_user is null or uzta_private.is_anonymous_session() then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not uzta_private.producer_approved(v_user) then
    raise exception 'Approved producer required' using errcode = '42501';
  end if;

  if p_product_id is null or p_language not in ('es', 'fr', 'en', 'eu') then
    raise exception 'Invalid translation input' using errcode = '22023';
  end if;

  select p.id, p.name, coalesce(p.description, '') as description, f.owner_id, p.active, f.active as farm_active
    into v_product
  from public.uzta_products p
  join public.uzta_producers f on f.id = p.producer_id
  where p.id = p_product_id;

  if not found then
    return pg_catalog.jsonb_build_object('status', 'not_found');
  end if;

  if v_product.owner_id is distinct from v_user then
    raise exception 'Product does not belong to caller' using errcode = '42501';
  end if;

  if not v_product.active or not v_product.farm_active then
    return pg_catalog.jsonb_build_object('status', 'not_found');
  end if;

  v_hash := uzta_private.product_source_hash(v_product.name, v_product.description);

  select * into v_tr
  from uzta_private.product_translations
  where product_id = p_product_id
    and language = p_language
    and source_hash = v_hash;

  if found then
    return pg_catalog.jsonb_build_object(
      'status', 'cached',
      'name', v_tr.translated_name,
      'description', v_tr.translated_description,
      'sourceName', v_product.name,
      'sourceDescription', v_product.description
    );
  end if;

  -- Acquire short lease only if no active lock exists for the same source hash.
  insert into uzta_private.product_translation_locks (
    product_id, language, source_hash, token, locked_until
  )
  values (
    p_product_id, p_language, v_hash, v_token, pg_catalog.now() + interval '30 seconds'
  )
  on conflict (product_id, language) do update
    set source_hash = excluded.source_hash,
        token = excluded.token,
        locked_until = excluded.locked_until
    where uzta_private.product_translation_locks.locked_until <= pg_catalog.now()
       or uzta_private.product_translation_locks.source_hash <> excluded.source_hash
  returning token into v_acquired;

  if v_acquired is null then
    return pg_catalog.jsonb_build_object('status', 'in_progress');
  end if;

  v_quota := uzta_private.consume_ai_quota('translate_product', v_user);
  if coalesce((v_quota ->> 'allowed')::boolean, false) is not true then
    delete from uzta_private.product_translation_locks
    where product_id = p_product_id
      and language = p_language
      and token = v_acquired;

    return pg_catalog.jsonb_build_object(
      'status', 'rate_limited',
      'scope', v_quota ->> 'scope',
      'retryAfterSeconds', coalesce((v_quota ->> 'retryAfterSeconds')::integer, 60)
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'status', 'acquired',
    'token', v_acquired,
    'sourceHash', v_hash,
    'sourceName', v_product.name,
    'sourceDescription', v_product.description
  );
end;
$$;
revoke all on function uzta_private.acquire_translation_slot(uuid, text) from public, anon;
grant execute on function uzta_private.acquire_translation_slot(uuid, text) to authenticated;

create or replace function public.uzta_acquire_translation_slot(
  p_product_id uuid,
  p_language text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.acquire_translation_slot(p_product_id, p_language);
$$;
revoke all on function public.uzta_acquire_translation_slot(uuid, text) from public, anon;
grant execute on function public.uzta_acquire_translation_slot(uuid, text) to authenticated;

-- Persist a validated translation iff the caller owns the product, holds the active
-- lock token, and the product source text hash has not changed since acquisition.
create or replace function uzta_private.complete_translation_slot(
  p_product_id uuid,
  p_language text,
  p_token uuid,
  p_source_hash text,
  p_name text,
  p_description text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_product record;
  v_current_hash text;
  v_lock uzta_private.product_translation_locks;
  v_clean_name text := pg_catalog.btrim(coalesce(p_name, ''));
  v_clean_desc text := coalesce(p_description, '');
begin
  if v_user is null or uzta_private.is_anonymous_session() then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not uzta_private.producer_approved(v_user) then
    raise exception 'Approved producer required' using errcode = '42501';
  end if;

  if p_product_id is null
     or p_language not in ('es', 'fr', 'en', 'eu')
     or p_token is null
     or p_source_hash is null
     or p_source_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid translation payload' using errcode = '22023';
  end if;

  select p.id, p.name, coalesce(p.description, '') as description, f.owner_id, p.active, f.active as farm_active
    into v_product
  from public.uzta_products p
  join public.uzta_producers f on f.id = p.producer_id
  where p.id = p_product_id
  for share of p;

  if not found or v_product.owner_id is distinct from v_user then
    raise exception 'Product does not belong to caller' using errcode = '42501';
  end if;

  select * into v_lock
  from uzta_private.product_translation_locks
  where product_id = p_product_id
    and language = p_language
    and token = p_token
  for update;

  if not found or v_lock.locked_until <= pg_catalog.now() or v_lock.source_hash is distinct from p_source_hash then
    return pg_catalog.jsonb_build_object('status', 'invalid_lock');
  end if;

  v_current_hash := uzta_private.product_source_hash(v_product.name, v_product.description);
  if v_current_hash is distinct from p_source_hash or not v_product.active or not v_product.farm_active then
    delete from uzta_private.product_translation_locks
    where product_id = p_product_id
      and language = p_language
      and token = p_token;
    return pg_catalog.jsonb_build_object('status', 'stale');
  end if;

  if length(v_clean_name) = 0
     or length(v_clean_name) > 300
     or v_clean_name ~ E'[\\x00-\\x1F\\x7F]'
     or length(v_clean_desc) > 6000
     or v_clean_desc ~ E'[\\x00-\\x08\\x0B\\x0C\\x0E-\\x1F\\x7F]' then
    raise exception 'Invalid translated text' using errcode = '22023';
  end if;

  if length(pg_catalog.btrim(v_product.description)) = 0 then
    v_clean_desc := '';
  elsif length(pg_catalog.btrim(v_clean_desc)) = 0 then
    raise exception 'Missing translated description' using errcode = '22023';
  end if;

  insert into uzta_private.product_translations (
    product_id,
    language,
    source_hash,
    source_name,
    source_description,
    translated_name,
    translated_description,
    updated_at
  )
  values (
    p_product_id,
    p_language,
    v_current_hash,
    v_product.name,
    v_product.description,
    v_clean_name,
    v_clean_desc,
    pg_catalog.now()
  )
  on conflict (product_id, language) do update
    set source_hash = excluded.source_hash,
        source_name = excluded.source_name,
        source_description = excluded.source_description,
        translated_name = excluded.translated_name,
        translated_description = excluded.translated_description,
        updated_at = excluded.updated_at;

  delete from uzta_private.product_translation_locks
  where product_id = p_product_id
    and language = p_language
    and token = p_token;

  return pg_catalog.jsonb_build_object(
    'status', 'saved',
    'name', v_clean_name,
    'description', v_clean_desc,
    'sourceName', v_product.name,
    'sourceDescription', v_product.description
  );
end;
$$;
revoke all on function uzta_private.complete_translation_slot(uuid, text, uuid, text, text, text) from public, anon;
grant execute on function uzta_private.complete_translation_slot(uuid, text, uuid, text, text, text) to authenticated;

create or replace function public.uzta_complete_translation_slot(
  p_product_id uuid,
  p_language text,
  p_token uuid,
  p_source_hash text,
  p_name text,
  p_description text
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.complete_translation_slot(
    p_product_id, p_language, p_token, p_source_hash, p_name, p_description
  );
$$;
revoke all on function public.uzta_complete_translation_slot(uuid, text, uuid, text, text, text) from public, anon;
grant execute on function public.uzta_complete_translation_slot(uuid, text, uuid, text, text, text) to authenticated;

-- Release lock after upstream failure without persisting invalid output.
create or replace function uzta_private.release_translation_slot(
  p_product_id uuid,
  p_language text,
  p_token uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null or uzta_private.is_anonymous_session() then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not uzta_private.producer_approved(v_user) then
    raise exception 'Approved producer required' using errcode = '42501';
  end if;

  if p_product_id is null
     or p_language not in ('es', 'fr', 'en', 'eu')
     or p_token is null then
    raise exception 'Invalid translation payload' using errcode = '22023';
  end if;

  if not exists (
    select 1
    from public.uzta_products p
    join public.uzta_producers f on f.id = p.producer_id
    where p.id = p_product_id and f.owner_id = v_user
  ) then
    raise exception 'Product does not belong to caller' using errcode = '42501';
  end if;

  delete from uzta_private.product_translation_locks
  where product_id = p_product_id
    and language = p_language
    and token = p_token;
end;
$$;
revoke all on function uzta_private.release_translation_slot(uuid, text, uuid) from public, anon;
grant execute on function uzta_private.release_translation_slot(uuid, text, uuid) to authenticated;

create or replace function public.uzta_release_translation_slot(
  p_product_id uuid,
  p_language text,
  p_token uuid
)
returns void
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.release_translation_slot(p_product_id, p_language, p_token);
$$;
revoke all on function public.uzta_release_translation_slot(uuid, text, uuid) from public, anon;
grant execute on function public.uzta_release_translation_slot(uuid, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. F-03: Persistent identification quota + authoritative seller categories
-- ---------------------------------------------------------------------------

-- SECURITY DEFINER justified: reads approved_seller_mode & writes private quota tables.
-- Enforces non-anonymous authenticated caller, producer approval, and farm ownership.
-- Determines seller modality server-side (fails safe to 'private' if either
-- approved_seller_mode or uzta_producers.seller_type is 'private').
create or replace function uzta_private.consume_identification_quota(
  p_farm_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_farm record;
  v_approved_mode text;
  v_seller_type text;
  v_categories jsonb;
  v_quota jsonb;
begin
  if v_user is null or uzta_private.is_anonymous_session() then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if not uzta_private.producer_approved(v_user) then
    raise exception 'Approved producer required' using errcode = '42501';
  end if;

  if p_farm_id is null then
    raise exception 'Invalid farm identifier' using errcode = '22023';
  end if;

  select id, owner_id, seller_type
    into v_farm
  from public.uzta_producers
  where id = p_farm_id and owner_id = v_user and active = true;

  if not found then
    raise exception 'Farm does not belong to caller' using errcode = '42501';
  end if;

  v_approved_mode := uzta_private.approved_seller_mode(v_user);
  if v_approved_mode = 'private' or v_farm.seller_type = 'private' then
    v_seller_type := 'private';
    v_categories := pg_catalog.jsonb_build_array('Verduras', 'Frutas');
  else
    v_seller_type := 'professional';
    v_categories := pg_catalog.jsonb_build_array(
      'Verduras', 'Frutas', 'Huevos', 'Lácteos', 'Pan', 'Carne',
      'Aves', 'Miel', 'Aceite', 'Vino', 'Conservas', 'Plantas',
      'Flores', 'Otros'
    );
  end if;

  v_quota := uzta_private.consume_ai_quota('identify_product', v_user);
  if coalesce((v_quota ->> 'allowed')::boolean, false) is not true then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'scope', v_quota ->> 'scope',
      'retryAfterSeconds', coalesce((v_quota ->> 'retryAfterSeconds')::integer, 60)
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'allowed', true,
    'sellerType', v_seller_type,
    'allowedCategories', v_categories
  );
end;
$$;
revoke all on function uzta_private.consume_identification_quota(uuid) from public, anon;
grant execute on function uzta_private.consume_identification_quota(uuid) to authenticated;

create or replace function public.uzta_consume_identification_quota(
  p_farm_id uuid
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select uzta_private.consume_identification_quota(p_farm_id);
$$;
revoke all on function public.uzta_consume_identification_quota(uuid) from public, anon;
grant execute on function public.uzta_consume_identification_quota(uuid) to authenticated;

notify pgrst, 'reload schema';
