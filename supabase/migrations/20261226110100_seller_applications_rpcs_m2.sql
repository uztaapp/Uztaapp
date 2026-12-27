-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- M2: Server-authoritative RPCs for structured seller applications, applicant replies
-- to needs_info, admin review with mandatory reasons & checklists, and isolated audit history.

-- 1. Pure validation helpers (private schema).
create or replace function uzta_private.valid_seller_declarations(p_decl jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    jsonb_typeof(p_decl) = 'object'
    and (p_decl - array[
      'truthful',
      'meetsRequirements',
      'productResponsibility',
      'legalCompliance',
      'understandsPlatform',
      'acceptsCommission',
      'understandsHandling'
    ]) = '{}'::jsonb
    and p_decl -> 'truthful' = 'true'::jsonb
    and p_decl -> 'meetsRequirements' = 'true'::jsonb
    and p_decl -> 'productResponsibility' = 'true'::jsonb
    and p_decl -> 'legalCompliance' = 'true'::jsonb
    and p_decl -> 'understandsPlatform' = 'true'::jsonb
    and p_decl -> 'acceptsCommission' = 'true'::jsonb
    and p_decl -> 'understandsHandling' = 'true'::jsonb,
    false
  );
$$;
revoke all on function uzta_private.valid_seller_declarations(jsonb) from public, anon, authenticated;

create or replace function uzta_private.valid_seller_checklist(p_mode text, p_checks jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(
    case
      when jsonb_typeof(p_checks) is distinct from 'object' then false
      when p_mode = 'private' then
        (p_checks - array[
          'own_production',
          'genuine_surplus',
          'no_resale',
          'allowed_categories',
          'info_reviewed'
        ]) = '{}'::jsonb
        and p_checks -> 'own_production' = 'true'::jsonb
        and p_checks -> 'genuine_surplus' = 'true'::jsonb
        and p_checks -> 'no_resale' = 'true'::jsonb
        and p_checks -> 'allowed_categories' = 'true'::jsonb
        and p_checks -> 'info_reviewed' = 'true'::jsonb
      when p_mode = 'professional' then
        (p_checks - array[
          'activity_verified',
          'own_or_declared_origin',
          'categories_coherent',
          'info_reviewed'
        ]) = '{}'::jsonb
        and p_checks -> 'activity_verified' = 'true'::jsonb
        and p_checks -> 'own_or_declared_origin' = 'true'::jsonb
        and p_checks -> 'categories_coherent' = 'true'::jsonb
        and p_checks -> 'info_reviewed' = 'true'::jsonb
      else
        (p_checks - array['info_reviewed']) = '{}'::jsonb
        and p_checks -> 'info_reviewed' = 'true'::jsonb
    end,
    false
  );
$$;
revoke all on function uzta_private.valid_seller_checklist(text, jsonb) from public, anon, authenticated;

-- 2. Private status/mode helpers. Never expose another user's status to authenticated callers.
create or replace function uzta_private.producer_status(p_user uuid)
returns text language sql stable security definer set search_path = '' as $$
  select status
  from public.uzta_producer_applications
  where user_id = p_user
  order by created_at desc, id desc
  limit 1;
$$;
revoke all on function uzta_private.producer_status(uuid) from public, anon, authenticated;

create or replace function uzta_private.my_producer_status()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then null
    else uzta_private.producer_status(auth.uid())
  end;
$$;
revoke all on function uzta_private.my_producer_status() from public, anon;
grant execute on function uzta_private.my_producer_status() to authenticated;

create or replace function uzta_private.approved_seller_mode(p_user uuid)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_legacy boolean;
  v_mode text;
begin
  if p_user is null then
    return null;
  end if;
  select a.legacy, a.seller_mode
    into v_legacy, v_mode
  from public.uzta_producer_applications a
  where a.user_id = p_user
    and a.status = 'approved'
  order by a.decided_at desc nulls last, a.created_at desc, a.id desc
  limit 1;

  if not found or v_legacy is true then
    return null;
  end if;
  if v_mode not in ('professional', 'private') or v_mode is null then
    raise exception 'Inconsistent seller modality on approved application' using errcode = '42501';
  end if;
  return v_mode;
end;
$$;
revoke all on function uzta_private.approved_seller_mode(uuid) from public, anon, authenticated;

-- Guard legacy immutability and prevent inserting non-legacy rows without seller_mode via any path.
create or replace function uzta_private.guard_producer_application_legacy()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.legacy is true and auth.uid() is not null then
      raise exception 'Legacy flag cannot be set by users' using errcode = '42501';
    end if;
    if new.legacy is false and new.seller_mode is null then
      raise exception 'Seller mode required for non-legacy applications' using errcode = '42501';
    end if;
  elsif tg_op = 'UPDATE' then
    if new.legacy is distinct from old.legacy then
      raise exception 'Legacy flag cannot be modified' using errcode = '42501';
    end if;
    if new.legacy is false and new.seller_mode is null then
      raise exception 'Seller mode required for non-legacy applications' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function uzta_private.guard_producer_application_legacy() from public, anon, authenticated;

drop trigger if exists uzta_producer_application_legacy_guard on public.uzta_producer_applications;
create trigger uzta_producer_application_legacy_guard
  before insert or update on public.uzta_producer_applications
  for each row execute function uzta_private.guard_producer_application_legacy();

-- 3. Extended producer_access() (backwards compatible with {approved, admin, status}).
-- Never exposes internal notes, checklists, or other users' data.
create or replace function uzta_private.producer_access()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'approved', uzta_private.producer_approved(auth.uid()),
    'admin', case when auth.uid() is null then false else uzta_private.commission_is_admin() end,
    'status', latest.status,
    'seller_mode', latest.seller_mode,
    'application_id', latest.id,
    'reason', latest.reason,
    'legacy', coalesce(latest.legacy, false),
    'terms_version', latest.terms_version,
    'accepted_at', latest.accepted_at,
    'shown_commission_bps', latest.shown_commission_bps,
    'applicant_reply', coalesce(latest.applicant_reply, ''),
    'applicant_replied_at', latest.applicant_replied_at
  )
  from (select 1) s
  left join lateral (
    select
      a.id, a.status, a.seller_mode, a.reason, a.legacy,
      a.terms_version, a.accepted_at, a.shown_commission_bps,
      a.applicant_reply, a.applicant_replied_at
    from public.uzta_producer_applications a
    where a.user_id = auth.uid()
    order by a.created_at desc, a.id desc
    limit 1
  ) latest on true;
$$;
revoke all on function uzta_private.producer_access() from public, anon;
grant execute on function uzta_private.producer_access() to authenticated;

-- 4. Applicant-only view of own latest application & non-internal status timeline.
create or replace function uzta_private.get_my_seller_application()
returns jsonb language sql stable security definer set search_path = '' as $$
  select case
    when auth.uid() is null then null
    else (
      select jsonb_build_object(
        'id', a.id,
        'status', a.status,
        'seller_mode', a.seller_mode,
        'applicant_name', a.applicant_name,
        'farm_name', a.farm_name,
        'contact_email', a.contact_email,
        'contact_phone', a.contact_phone,
        'locality', a.locality,
        'activity_name', a.activity_name,
        'production_type', a.production_type,
        'products_summary', a.products_summary,
        'description', a.description,
        'surplus_justification', a.surplus_justification,
        'documentation_notes', a.documentation_notes,
        'website_url', a.website_url,
        'terms_version', a.terms_version,
        'accepted_at', a.accepted_at,
        'shown_commission_bps', a.shown_commission_bps,
        'reason', a.reason,
        'applicant_reply', a.applicant_reply,
        'applicant_replied_at', a.applicant_replied_at,
        'legacy', a.legacy,
        'created_at', a.created_at,
        'decided_at', a.decided_at,
        'events', coalesce((
          select jsonb_agg(
            jsonb_build_object(
              'id', e.id,
              'event_type', e.event_type,
              'from_status', e.from_status,
              'to_status', e.to_status,
              'reason', e.reason,
              'created_at', e.created_at
            )
            order by e.created_at desc, e.id desc
          )
          from uzta_private.producer_application_events e
          where e.application_id = a.id
        ), '[]'::jsonb)
      )
      from public.uzta_producer_applications a
      where a.user_id = auth.uid()
      order by a.created_at desc, a.id desc
      limit 1
    )
  end;
$$;
revoke all on function uzta_private.get_my_seller_application() from public, anon;
grant execute on function uzta_private.get_my_seller_application() to authenticated;

create or replace function public.uzta_get_my_seller_application()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select uzta_private.get_my_seller_application();
$$;
revoke all on function public.uzta_get_my_seller_application() from public, anon;
grant execute on function public.uzta_get_my_seller_application() to authenticated;

-- 5. Structured seller application submission (server sets accepted_at & shown_commission_bps).
create or replace function uzta_private.submit_seller_application(
  p_mode text,
  p_full_name text,
  p_farm_name text,
  p_email text,
  p_phone text,
  p_locality text,
  p_activity text,
  p_products text,
  p_description text,
  p_surplus_justification text,
  p_documentation_notes text,
  p_website_url text,
  p_terms_version text,
  p_accepted_declarations jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  v_mode text := btrim(coalesce(p_mode, ''));
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_farm_name text := nullif(btrim(coalesce(p_farm_name, '')), '');
  v_email text := btrim(coalesce(p_email, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_locality text := btrim(coalesce(p_locality, ''));
  v_activity text := btrim(coalesce(p_activity, ''));
  v_products text := btrim(coalesce(p_products, ''));
  v_description text := btrim(coalesce(p_description, ''));
  v_surplus text := nullif(btrim(coalesce(p_surplus_justification, '')), '');
  v_docs text := btrim(coalesce(p_documentation_notes, ''));
  v_website text := nullif(btrim(coalesce(p_website_url, '')), '');
  v_terms text := btrim(coalesce(p_terms_version, ''));
  v_bps integer;
  v_activity_name text;
  v_prod_type text;
  v_new_id uuid;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text, 3));
  if exists (
    select 1 from public.uzta_producer_applications
    where user_id = actor
      and status in ('pending', 'needs_info', 'approved', 'suspended', 'revoked')
  ) then
    raise exception 'Application already active';
  end if;
  if v_mode not in ('professional', 'private') then
    raise exception 'Invalid seller mode';
  end if;
  if char_length(v_full_name) not between 2 and 120 then
    raise exception 'Invalid applicant name';
  end if;
  if v_mode = 'professional' and (v_farm_name is null or char_length(v_farm_name) < 2) then
    raise exception 'Farm name required for professional sellers';
  end if;
  if v_farm_name is not null and char_length(v_farm_name) > 100 then
    raise exception 'Farm name too long';
  end if;
  if char_length(v_email) not between 5 and 200
     or v_email !~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]{2,}$' then
    raise exception 'Invalid contact email';
  end if;
  if char_length(v_phone) not between 6 and 30
     or v_phone !~ '^[+0-9()\s.-]+$'
     or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 6 and 15 then
    raise exception 'Invalid contact phone';
  end if;
  if char_length(v_locality) not between 2 and 200 then
    raise exception 'Invalid locality';
  end if;
  if char_length(v_activity) not between 2 and 100 then
    raise exception 'Invalid activity';
  end if;
  if char_length(v_products) not between 2 and 400 then
    raise exception 'Invalid products summary';
  end if;
  if char_length(v_description) not between 10 and 1200 then
    raise exception 'Invalid description';
  end if;
  if v_mode = 'private' and (v_surplus is null or char_length(v_surplus) < 10) then
    raise exception 'Surplus justification required for private sellers';
  end if;
  if v_surplus is not null and char_length(v_surplus) > 600 then
    raise exception 'Surplus justification too long';
  end if;
  if char_length(v_docs) not between 5 and 500 then
    raise exception 'Invalid documentation notes';
  end if;
  if v_website is not null and (
    char_length(v_website) > 250
    or v_website !~ '^https?://([^/\s:@?#]+\.[a-zA-Z0-9-]+(:(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}))?|[^/\s:@?#]+:(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}))(/[^\s]*)?$'
    or v_website ~ '^https?://[^/\s]*@'
  ) then
    raise exception 'Invalid website URL';
  end if;
  if not exists (
    select 1 from uzta_private.producer_terms_versions
    where version = v_terms and active and not is_draft
  ) then
    raise exception 'Terms version is missing, inactive, or still a draft';
  end if;
  if uzta_private.valid_seller_declarations(p_accepted_declarations) is not true then
    raise exception 'All declarations must be accepted';
  end if;

  -- Server-authoritative planned commission rate (informative only; billing remains 0).
  v_bps := case when v_mode = 'professional' then 300 else 500 end;
  v_activity_name := left(case when v_mode = 'professional' then v_farm_name else v_full_name end, 100);
  v_prod_type := left((case when v_mode = 'professional' then 'Profesional' else 'Particular' end) || ' · ' || v_activity, 100);

  insert into public.uzta_producer_applications (
    user_id, applicant_name, activity_name, locality, production_type, description,
    status, legacy, seller_mode, farm_name, contact_email, contact_phone,
    products_summary, surplus_justification, documentation_notes, website_url,
    terms_version, accepted_at, shown_commission_bps, accepted_declarations, updated_at
  ) values (
    actor, v_full_name, v_activity_name, v_locality, v_prod_type, left(v_description, 2000),
    'pending', false, v_mode, v_farm_name, v_email, v_phone,
    v_products, v_surplus, v_docs, v_website,
    v_terms, now(), v_bps, p_accepted_declarations, now()
  ) returning id into v_new_id;

  insert into uzta_private.producer_application_events (
    application_id, event_type, from_status, to_status, actor_id, reason
  ) values (
    v_new_id, 'submitted', null, 'pending', actor, ''
  );

  return v_new_id;
end;
$$;
revoke all on function uzta_private.submit_seller_application(text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb) from public, anon;
grant execute on function uzta_private.submit_seller_application(text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

create or replace function public.uzta_submit_seller_application(
  p_mode text,
  p_full_name text,
  p_farm_name text,
  p_email text,
  p_phone text,
  p_locality text,
  p_activity text,
  p_products text,
  p_description text,
  p_surplus_justification text,
  p_documentation_notes text,
  p_website_url text,
  p_terms_version text,
  p_accepted_declarations jsonb
) returns uuid language sql security invoker set search_path = '' as $$
  select uzta_private.submit_seller_application(
    p_mode, p_full_name, p_farm_name, p_email, p_phone, p_locality,
    p_activity, p_products, p_description, p_surplus_justification,
    p_documentation_notes, p_website_url, p_terms_version, p_accepted_declarations
  );
$$;
revoke all on function public.uzta_submit_seller_application(text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb) from public, anon;
grant execute on function public.uzta_submit_seller_application(text,text,text,text,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

-- 6. Applicant reply to needs_info (whitelisted fields only; never alters mode/consent/status arbitrarily).
create or replace function uzta_private.reply_seller_application(
  p_id uuid,
  p_reply text,
  p_updates jsonb default '{}'::jsonb
) returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  r public.uzta_producer_applications;
  v_reply text := btrim(coalesce(p_reply, ''));
  v_updates jsonb := coalesce(p_updates, '{}'::jsonb);
  v_locality text;
  v_products text;
  v_description text;
  v_surplus text;
  v_docs text;
  v_website text;
  v_email text;
  v_phone text;
begin
  if actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if jsonb_typeof(v_updates) is distinct from 'object' then
    raise exception 'Invalid updates payload';
  end if;
  if (v_updates - array[
    'locality',
    'products_summary',
    'description',
    'surplus_justification',
    'documentation_notes',
    'website_url',
    'contact_email',
    'contact_phone'
  ]) <> '{}'::jsonb then
    raise exception 'Unsupported field in reply';
  end if;
  if char_length(v_reply) not between 1 and 1000 then
    raise exception 'Reply text required';
  end if;
  select * into r from public.uzta_producer_applications where id = p_id for update;
  if not found or r.user_id is distinct from actor then
    raise exception 'Application unavailable' using errcode = '42501';
  end if;
  if r.status <> 'needs_info' then
    raise exception 'Application does not await information';
  end if;

  v_locality := case when v_updates ? 'locality' then btrim(coalesce(v_updates->>'locality', '')) else r.locality end;
  v_products := case when v_updates ? 'products_summary' then btrim(coalesce(v_updates->>'products_summary', '')) else r.products_summary end;
  v_description := case when v_updates ? 'description' then btrim(coalesce(v_updates->>'description', '')) else r.description end;
  v_surplus := case when v_updates ? 'surplus_justification' then nullif(btrim(coalesce(v_updates->>'surplus_justification', '')), '') else r.surplus_justification end;
  v_docs := case when v_updates ? 'documentation_notes' then btrim(coalesce(v_updates->>'documentation_notes', '')) else r.documentation_notes end;
  v_website := case when v_updates ? 'website_url' then nullif(btrim(coalesce(v_updates->>'website_url', '')), '') else r.website_url end;
  v_email := case when v_updates ? 'contact_email' then btrim(coalesce(v_updates->>'contact_email', '')) else r.contact_email end;
  v_phone := case when v_updates ? 'contact_phone' then btrim(coalesce(v_updates->>'contact_phone', '')) else r.contact_phone end;

  if char_length(v_locality) not between 2 and 200 then raise exception 'Invalid locality'; end if;
  if v_products is not null and char_length(v_products) not between 2 and 400 then raise exception 'Invalid products summary'; end if;
  if char_length(v_description) not between 10 and 1200 then raise exception 'Invalid description'; end if;
  if r.seller_mode = 'private' and v_updates ? 'surplus_justification' and (v_surplus is null or char_length(v_surplus) < 10) then
    raise exception 'Surplus justification required for private sellers';
  end if;
  if v_surplus is not null and char_length(v_surplus) > 600 then raise exception 'Surplus justification too long'; end if;
  if v_docs is not null and char_length(v_docs) not between 5 and 500 then raise exception 'Invalid documentation notes'; end if;
  if v_website is not null and (
    char_length(v_website) > 250
    or v_website !~ '^https?://([^/\s:@?#]+\.[a-zA-Z0-9-]+(:(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}))?|[^/\s:@?#]+:(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}))(/[^\s]*)?$'
    or v_website ~ '^https?://[^/\s]*@'
  ) then
    raise exception 'Invalid website URL';
  end if;
  if v_email is not null and (
    char_length(v_email) not between 5 and 200
    or v_email !~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]{2,}$'
  ) then
    raise exception 'Invalid contact email';
  end if;
  if v_phone is not null and (
    char_length(v_phone) not between 6 and 30
    or v_phone !~ '^[+0-9()\s.-]+$'
    or char_length(regexp_replace(v_phone, '[^0-9]', '', 'g')) not between 6 and 15
  ) then
    raise exception 'Invalid contact phone';
  end if;

  update public.uzta_producer_applications
  set status = 'pending',
      locality = v_locality,
      products_summary = v_products,
      description = v_description,
      surplus_justification = v_surplus,
      documentation_notes = v_docs,
      website_url = v_website,
      contact_email = v_email,
      contact_phone = v_phone,
      applicant_reply = v_reply,
      applicant_replied_at = now(),
      reason = '',
      decided_at = null,
      decided_by = null,
      updated_at = now()
  where id = p_id;

  insert into uzta_private.producer_application_events (
    application_id, event_type, from_status, to_status, actor_id, reason
  ) values (
    p_id, 'applicant_reply', 'needs_info', 'pending', actor, v_reply
  );
end;
$$;
revoke all on function uzta_private.reply_seller_application(uuid,text,jsonb) from public, anon;
grant execute on function uzta_private.reply_seller_application(uuid,text,jsonb) to authenticated;

create or replace function public.uzta_reply_seller_application(
  p_id uuid,
  p_reply text,
  p_updates jsonb default '{}'::jsonb
) returns void language sql security invoker set search_path = '' as $$
  select uzta_private.reply_seller_application(p_id, p_reply, p_updates);
$$;
revoke all on function public.uzta_reply_seller_application(uuid,text,jsonb) from public, anon;
grant execute on function public.uzta_reply_seller_application(uuid,text,jsonb) to authenticated;

-- 7. Evolve uzta_review_producer with mandatory reasons, checklists, and private event logging.
-- Drop old 3-arg signatures to avoid overload ambiguity; defaults keep 3-arg calls compatible.
drop function if exists public.uzta_review_producer(uuid, text, text);
drop function if exists uzta_private.review_producer(uuid, text, text);

create function uzta_private.review_producer(
  p_id uuid,
  p_action text,
  p_reason text default '',
  p_checks jsonb default null,
  p_internal_note text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  r public.uzta_producer_applications;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_note text := btrim(coalesce(p_internal_note, ''));
begin
  if not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  if char_length(v_reason) > 500 then
    raise exception 'Reason too long';
  end if;
  if char_length(v_note) > 2000 then
    raise exception 'Internal note too long';
  end if;
  select * into r from public.uzta_producer_applications where id = p_id for update;
  if not found then
    raise exception 'Application unavailable';
  end if;
  if not (
    (r.status = 'pending' and p_action in ('needs_info', 'approved', 'rejected'))
    or (r.status = 'needs_info' and p_action = 'rejected')
    or (r.status = 'approved' and p_action in ('suspended', 'revoked'))
    or (r.status = 'suspended' and p_action in ('approved', 'revoked'))
    or (r.status = 'revoked' and p_action = 'approved')
  ) then
    raise exception 'Invalid transition';
  end if;

  if p_action in ('needs_info', 'rejected', 'suspended', 'revoked') and v_reason = '' then
    raise exception 'Reason required';
  end if;
  if p_action = 'approved' then
    if not r.legacy then
      if r.seller_mode is null or r.seller_mode not in ('professional', 'private') then
        raise exception 'Seller mode required for non-legacy applications' using errcode = '42501';
      end if;
      if r.accepted_at is null
         or r.terms_version is null
         or uzta_private.valid_seller_declarations(r.accepted_declarations) is not true then
        raise exception 'Accepted declarations and legal version required' using errcode = '42501';
      end if;
      if not exists (
        select 1 from uzta_private.producer_terms_versions
        where version = r.terms_version and active and not is_draft
      ) then
        raise exception 'Terms version is missing, inactive, or still a draft' using errcode = '42501';
      end if;
    end if;
    if uzta_private.valid_seller_checklist(r.seller_mode, p_checks) is not true then
      raise exception 'Verification checklist required';
    end if;
  end if;

  update public.uzta_producer_applications
  set status = p_action,
      decided_at = now(),
      decided_by = auth.uid(),
      reason = v_reason,
      updated_at = now()
  where id = p_id;

  insert into uzta_private.producer_application_events (
    application_id, event_type, from_status, to_status, actor_id, reason, internal_note, checks
  ) values (
    p_id, p_action, r.status, p_action, auth.uid(), v_reason, v_note,
    case when p_action = 'approved' then p_checks else null end
  );
end;
$$;
revoke all on function uzta_private.review_producer(uuid,text,text,jsonb,text) from public, anon;
grant execute on function uzta_private.review_producer(uuid,text,text,jsonb,text) to authenticated;

create function public.uzta_review_producer(
  p_id uuid,
  p_action text,
  p_reason text default '',
  p_checks jsonb default null,
  p_internal_note text default ''
) returns void language sql security invoker set search_path = '' as $$
  select uzta_private.review_producer(p_id, p_action, p_reason, p_checks, p_internal_note);
$$;
revoke all on function public.uzta_review_producer(uuid,text,text,jsonb,text) from public, anon;
grant execute on function public.uzta_review_producer(uuid,text,text,jsonb,text) to authenticated;

-- 8. Admin-only audit history & internal notes reader.
-- Private function also raises 42501 so direct calls never leak or return null silently.
create or replace function uzta_private.admin_application_events(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', e.id,
        'event_type', e.event_type,
        'from_status', e.from_status,
        'to_status', e.to_status,
        'actor_id', e.actor_id,
        'reason', e.reason,
        'internal_note', e.internal_note,
        'checks', e.checks,
        'created_at', e.created_at
      )
      order by e.created_at desc, e.id desc
    )
    from uzta_private.producer_application_events e
    where e.application_id = p_id
  ), '[]'::jsonb);
end;
$$;
revoke all on function uzta_private.admin_application_events(uuid) from public, anon;
grant execute on function uzta_private.admin_application_events(uuid) to authenticated;

create or replace function public.uzta_admin_application_events(p_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
begin
  if not uzta_private.commission_is_admin() then
    raise exception 'Admin required' using errcode = '42501';
  end if;
  return uzta_private.admin_application_events(p_id);
end;
$$;
revoke all on function public.uzta_admin_application_events(uuid) from public, anon;
grant execute on function public.uzta_admin_application_events(uuid) to authenticated;

-- 9. Retire legacy uzta_request_producer so no new application can bypass
-- seller_mode, legal terms version, or the 7 mandatory declarations.
-- Historical legacy rows (legacy = true) remain untouched and fully supported.
create or replace function uzta_private.request_producer(
  p_activity text,
  p_locality text,
  p_type text,
  p_description text
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  raise exception 'Legacy application endpoint retired; use uzta_submit_seller_application'
    using errcode = '42501';
end;
$$;
revoke all on function uzta_private.request_producer(text,text,text,text) from public, anon, authenticated;
revoke all on function public.uzta_request_producer(text,text,text,text) from public, anon, authenticated;

notify pgrst, 'reload schema';
