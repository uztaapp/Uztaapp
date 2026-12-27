-- Run ONLY with explicit authorization and after rolling back the frontend.
-- Refuses to discard any structured seller applications, events, replies,
-- new commission rates, sales seller_type values, long reasons, or overflow records.
begin;

do $$
declare
  v_app_predicates text[] := array[
    $p$status in ('needs_info', 'suspended')$p$,
    $p$char_length(reason) > 300$p$
  ];
  v_col text;
  v_found boolean;
  v_comm_predicates text[] := array[]::text[];
begin
  -- Check optional columns on public.uzta_producer_applications safely for partial states.
  foreach v_col in array array[
    'seller_mode',
    'farm_name',
    'contact_email',
    'contact_phone',
    'products_summary',
    'surplus_justification',
    'documentation_notes',
    'website_url',
    'terms_version',
    'accepted_at',
    'shown_commission_bps',
    'accepted_declarations',
    'applicant_replied_at'
  ] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'uzta_producer_applications'
        and column_name = v_col
    ) then
      v_app_predicates := array_append(v_app_predicates, format('%I is not null', v_col));
    end if;
  end loop;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'uzta_producer_applications'
      and column_name = 'applicant_reply'
  ) then
    v_app_predicates := array_append(v_app_predicates, $p$applicant_reply <> ''$p$);
  end if;

  execute format(
    'select exists (select 1 from public.uzta_producer_applications where %s)',
    array_to_string(v_app_predicates, ' or ')
  ) into v_found;
  if v_found then
    raise exception 'Structured seller application data exists. Keep schema and roll back frontend only, or export before rollback.';
  end if;

  if to_regclass('uzta_private.producer_application_events') is not null then
    execute $q$
      select exists (
        select 1 from uzta_private.producer_application_events
        where event_type <> 'legacy_seeded'
           or internal_note <> ''
           or checks is not null
      )
    $q$ into v_found;
    if v_found then
      raise exception 'Audit events or internal notes exist. Export before rollback.';
    end if;
  end if;

  foreach v_col in array array['rate_bps_professional', 'rate_bps_private'] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'uzta_private'
        and table_name = 'commission_config'
        and column_name = v_col
    ) then
      v_comm_predicates := array_append(v_comm_predicates, format('%I is not null', v_col));
    end if;
  end loop;
  if array_length(v_comm_predicates, 1) > 0 then
    execute format(
      'select exists (select 1 from uzta_private.commission_config where %s)',
      array_to_string(v_comm_predicates, ' or ')
    ) into v_found;
    if v_found then
      raise exception 'Per-modality commission rates are populated. Export before rollback.';
    end if;
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'uzta_sales'
      and column_name = 'seller_type'
  ) then
    execute 'select exists (select 1 from public.uzta_sales where seller_type is not null)'
      into v_found;
    if v_found then
      raise exception 'Sales seller_type values exist. Export before rollback.';
    end if;
  end if;

  if to_regclass('uzta_private.stock_restoration_overflow') is not null then
    execute 'select exists (select 1 from uzta_private.stock_restoration_overflow)'
      into v_found;
    if v_found then
      raise exception 'Stock restoration overflow records exist. Reconcile and export before rollback.';
    end if;
  end if;

  if to_regclass('uzta_private.producer_terms_versions') is not null then
    execute $q$
      select exists (
        select 1 from uzta_private.producer_terms_versions
        where version <> 'draft-2026-12-26'
           or not is_draft
           or not active
      )
    $q$ into v_found;
    if v_found then
      raise exception 'Approved or custom producer terms versions exist. Export before rollback.';
    end if;
  end if;
end $$;

-- 1. Restore original RLS policies and functions that depend on M2/M3 helpers FIRST.
drop policy if exists uzta_order_producer_approval on public.uzta_orders;
create policy uzta_order_producer_approval on public.uzta_orders
  as restrictive for select to authenticated using (
    customer_id = (select auth.uid())
    or (
      (select uzta_private.producer_approved(auth.uid()))
      and exists (
        select 1 from public.uzta_producers p
        where p.id = producer_id and p.owner_id = (select auth.uid())
      )
    )
  );

drop policy if exists uzta_order_reply_insert on public.uzta_order_replies;
create policy uzta_order_reply_insert on public.uzta_order_replies
  for insert to authenticated with check (
    exists (
      select 1
      from public.uzta_orders o
      join public.uzta_producers p on p.id = o.producer_id
      where o.id = order_id
        and p.owner_id = (select auth.uid())
        and btrim(o.message) <> ''
    )
  );

create or replace function uzta_private.guard_order_producer()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
begin
  select owner_id into owner from public.uzta_producers where id = new.producer_id;
  if not uzta_private.producer_approved(owner)
     and (tg_op = 'INSERT' or (new.status is distinct from old.status and (new.status = 'Completado' or new.customer_id is distinct from auth.uid()))) then
    raise exception 'Producer access unavailable' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.guard_order_producer() from public, anon, authenticated;

create or replace function uzta_private.cancel_order(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  o public.uzta_orders;
  owner uuid;
  item record;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into o from public.uzta_orders where id = p_id for update;
  if not found then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  select owner_id into owner from public.uzta_producers where id = o.producer_id for share;
  if auth.uid() is distinct from o.customer_id and auth.uid() is distinct from owner then
    raise exception 'Reservation unavailable' using errcode = '42501';
  end if;
  if o.status = 'Cancelado' then
    return;
  end if;
  if o.status <> 'Pendiente' then
    raise exception 'Completed reservation cannot be cancelled';
  end if;
  if auth.uid() is distinct from owner and o.pickup_starts_at <= now() then
    raise exception 'Buyer cancellation deadline passed';
  end if;
  for item in select product_id, quantity from public.uzta_order_items where order_id = o.id order by product_id loop
    perform id from public.uzta_products where id = item.product_id for update;
    if not found then
      raise exception 'Inventory item unavailable';
    end if;
    update public.uzta_products set stock_units = stock_units + item.quantity where id = item.product_id;
  end loop;
  update public.uzta_orders set status = 'Cancelado', cancelled_at = now(), cancelled_by = auth.uid() where id = o.id;
end;
$$;
revoke all on function uzta_private.cancel_order(uuid) from public, anon;
grant execute on function uzta_private.cancel_order(uuid) to authenticated;

create or replace function uzta_private.producer_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'approved', uzta_private.producer_approved(auth.uid()),
    'admin', case when auth.uid() is null then false else uzta_private.commission_is_admin() end,
    'status', (
      select status from public.uzta_producer_applications
      where user_id = auth.uid()
      order by created_at desc, id desc
      limit 1
    )
  );
$$;
revoke all on function uzta_private.producer_access() from public, anon;
grant execute on function uzta_private.producer_access() to authenticated;

create or replace function uzta_private.request_producer(
  p_activity text,
  p_locality text,
  p_type text,
  p_description text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  newid uuid;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 3));
  if exists (
    select 1 from public.uzta_producer_applications
    where user_id = actor and status in ('pending', 'approved', 'revoked')
  ) then
    raise exception 'Application already active';
  end if;
  if p_activity is null or p_locality is null or p_type is null or p_description is null then
    raise exception 'Missing application fields';
  end if;
  insert into public.uzta_producer_applications (
    user_id, applicant_name, activity_name, locality, production_type, description
  ) values (
    actor,
    coalesce((select display_name from public.uzta_profiles where user_id = actor), 'Cuenta'),
    trim(p_activity),
    trim(p_locality),
    trim(p_type),
    trim(p_description)
  ) returning id into newid;
  return newid;
end;
$$;
revoke all on function uzta_private.request_producer(text,text,text,text) from public, anon;
grant execute on function uzta_private.request_producer(text,text,text,text) to authenticated;
revoke all on function public.uzta_request_producer(text,text,text,text) from public, anon;
grant execute on function public.uzta_request_producer(text,text,text,text) to authenticated;

drop function if exists public.uzta_review_producer(uuid, text, text, jsonb, text);
drop function if exists uzta_private.review_producer(uuid, text, text, jsonb, text);

create or replace function uzta_private.review_producer(p_id uuid, p_action text, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.uzta_producer_applications;
begin
  if not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  select * into r from public.uzta_producer_applications where id = p_id for update;
  if not found then
    raise exception 'Application unavailable';
  end if;
  if not (
    (p_action in ('approved', 'rejected') and r.status = 'pending')
    or (p_action = 'revoked' and r.status = 'approved')
    or (p_action = 'approved' and r.status = 'revoked')
  ) then
    raise exception 'Invalid transition';
  end if;
  update public.uzta_producer_applications
  set status = p_action,
      decided_at = now(),
      decided_by = auth.uid(),
      reason = coalesce(p_reason, '')
  where id = p_id;
end;
$$;
revoke all on function uzta_private.review_producer(uuid, text, text) from public, anon;
grant execute on function uzta_private.review_producer(uuid, text, text) to authenticated;

create or replace function public.uzta_review_producer(p_id uuid, p_action text, p_reason text default '')
returns void language sql security invoker set search_path = '' as $$
  select uzta_private.review_producer(p_id, p_action, p_reason);
$$;
revoke all on function public.uzta_review_producer(uuid, text, text) from public, anon;
grant execute on function public.uzta_review_producer(uuid, text, text) to authenticated;

-- 2. Drop M3/M2 triggers, helper functions, and new private tables now that nothing depends on them.
drop trigger if exists uzta_product_private_category_guard on public.uzta_products;
drop function if exists uzta_private.check_private_seller_incompatible_products();
drop function if exists uzta_private.guard_private_product_category();
drop function if exists uzta_private.private_category_allowed(text);

drop trigger if exists uzta_00_producer_seller_mode_guard on public.uzta_producers;
drop function if exists uzta_private.guard_producer_seller_mode();

drop trigger if exists uzta_producer_application_legacy_guard on public.uzta_producer_applications;
drop function if exists uzta_private.guard_producer_application_legacy();

drop function if exists public.uzta_admin_application_events(uuid);
drop function if exists uzta_private.admin_application_events(uuid);
drop function if exists public.uzta_reply_seller_application(uuid, text, jsonb);
drop function if exists uzta_private.reply_seller_application(uuid, text, jsonb);
drop function if exists public.uzta_submit_seller_application(text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb);
drop function if exists uzta_private.submit_seller_application(text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb);
drop function if exists public.uzta_get_my_seller_application();
drop function if exists uzta_private.get_my_seller_application();
drop function if exists uzta_private.approved_seller_mode(uuid);
drop function if exists uzta_private.my_producer_status();
drop function if exists uzta_private.producer_status(uuid);
drop function if exists uzta_private.valid_seller_checklist(text, jsonb);
drop function if exists uzta_private.valid_seller_declarations(jsonb);

drop table if exists uzta_private.stock_restoration_overflow;
drop table if exists uzta_private.producer_application_events;
drop table if exists uzta_private.producer_terms_versions;

-- 3. Remove additive columns and restore original constraints/index.
alter table public.uzta_sales drop column if exists seller_type;
alter table uzta_private.commission_config
  drop column if exists rate_bps_professional,
  drop column if exists rate_bps_private;

alter table public.uzta_producer_applications
  drop constraint if exists uzta_application_non_legacy_mode_required,
  drop constraint if exists uzta_application_mode_commission,
  drop column if exists seller_mode,
  drop column if exists farm_name,
  drop column if exists contact_email,
  drop column if exists contact_phone,
  drop column if exists products_summary,
  drop column if exists surplus_justification,
  drop column if exists documentation_notes,
  drop column if exists website_url,
  drop column if exists terms_version,
  drop column if exists accepted_at,
  drop column if exists shown_commission_bps,
  drop column if exists accepted_declarations,
  drop column if exists applicant_reply,
  drop column if exists applicant_replied_at,
  drop column if exists updated_at;

alter table public.uzta_producer_applications
  drop constraint if exists uzta_producer_applications_reason_check,
  add constraint uzta_producer_applications_reason_check
    check (char_length(reason) <= 300);

drop index if exists public.uzta_one_producer_application;
alter table public.uzta_producer_applications
  drop constraint if exists uzta_producer_applications_status_check,
  add constraint uzta_producer_applications_status_check
    check (status in ('pending', 'approved', 'rejected', 'revoked'));
create unique index uzta_one_producer_application
  on public.uzta_producer_applications(user_id)
  where status in ('pending', 'approved', 'revoked');

notify pgrst, 'reload schema';

commit;
