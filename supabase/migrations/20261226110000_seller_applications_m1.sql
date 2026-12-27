-- PREPARED ONLY. Do NOT apply remotely without explicit authorization.
-- M1: Additive seller application fields, lifecycle states, private event audit log,
-- and inactive commission schema readiness (rate_bps stays 0, commercial_reviewed stays false).

-- 1. Extend public.uzta_producer_applications additively (legacy rows keep NULLs safely).
alter table public.uzta_producer_applications
  add column if not exists seller_mode text
    constraint uzta_application_seller_mode_valid
    check (seller_mode is null or seller_mode in ('professional', 'private')),
  add column if not exists farm_name text
    constraint uzta_application_farm_name_length
    check (farm_name is null or char_length(btrim(farm_name)) <= 100),
  add column if not exists contact_email text
    constraint uzta_application_contact_email_valid
    check (
      contact_email is null
      or (
        char_length(btrim(contact_email)) between 5 and 200
        and contact_email ~ '^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]{2,}$'
      )
    ),
  add column if not exists contact_phone text
    constraint uzta_application_contact_phone_valid
    check (
      contact_phone is null
      or (
        char_length(btrim(contact_phone)) between 6 and 30
        and contact_phone ~ '^[+0-9()\s.-]+$'
        and char_length(regexp_replace(contact_phone, '[^0-9]', '', 'g')) between 6 and 15
      )
    ),
  add column if not exists products_summary text
    constraint uzta_application_products_summary_length
    check (products_summary is null or char_length(btrim(products_summary)) <= 400),
  add column if not exists surplus_justification text
    constraint uzta_application_surplus_justification_length
    check (surplus_justification is null or char_length(btrim(surplus_justification)) <= 600),
  add column if not exists documentation_notes text
    constraint uzta_application_documentation_notes_length
    check (documentation_notes is null or char_length(btrim(documentation_notes)) <= 500),
  add column if not exists website_url text
    constraint uzta_application_website_url_valid
    check (
      website_url is null
      or (
        char_length(website_url) <= 250
        and website_url ~ '^https?://([^/\s:@?#]+\.[a-zA-Z0-9-]+(:(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}))?|[^/\s:@?#]+:(6553[0-5]|655[0-2][0-9]|65[0-4][0-9]{2}|6[0-4][0-9]{3}|[1-5][0-9]{4}|[1-9][0-9]{0,3}))(/[^\s]*)?$'
        and website_url !~ '^https?://[^/\s]*@'
      )
    ),
  add column if not exists terms_version text
    constraint uzta_application_terms_version_length
    check (terms_version is null or char_length(btrim(terms_version)) between 1 and 64),
  add column if not exists accepted_at timestamptz,
  add column if not exists shown_commission_bps integer
    constraint uzta_application_commission_bps_valid
    check (shown_commission_bps is null or shown_commission_bps in (300, 500)),
  add column if not exists accepted_declarations jsonb,
  add column if not exists applicant_reply text not null default ''
    constraint uzta_application_applicant_reply_length
    check (char_length(applicant_reply) <= 1000),
  add column if not exists applicant_replied_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.uzta_producer_applications
  drop constraint if exists uzta_application_mode_commission,
  add constraint uzta_application_mode_commission
    check (
      seller_mode is null
      or shown_commission_bps is null
      or (seller_mode = 'professional' and shown_commission_bps = 300)
      or (seller_mode = 'private' and shown_commission_bps = 500)
    );

alter table public.uzta_producer_applications
  drop constraint if exists uzta_application_non_legacy_mode_required,
  add constraint uzta_application_non_legacy_mode_required
    check (legacy or seller_mode is not null);

-- Expand reason length modestly for clear needs_info / suspension explanations.
alter table public.uzta_producer_applications
  drop constraint if exists uzta_producer_applications_reason_check,
  add constraint uzta_producer_applications_reason_check
    check (char_length(reason) <= 500);

-- 2. Lifecycle states: pending, needs_info, approved, rejected, suspended, revoked.
alter table public.uzta_producer_applications
  drop constraint if exists uzta_producer_applications_status_check,
  add constraint uzta_producer_applications_status_check
    check (status in ('pending', 'needs_info', 'approved', 'rejected', 'suspended', 'revoked'));

drop index if exists public.uzta_one_producer_application;
create unique index uzta_one_producer_application
  on public.uzta_producer_applications(user_id)
  where status in ('pending', 'needs_info', 'approved', 'suspended', 'revoked');

-- 3. Server-side registry of valid terms versions (drafts remain marked as drafts).
create table if not exists uzta_private.producer_terms_versions (
  version text primary key check (char_length(btrim(version)) between 1 and 64),
  active boolean not null default true,
  is_draft boolean not null default true,
  created_at timestamptz not null default now()
);
alter table uzta_private.producer_terms_versions enable row level security;
revoke all on uzta_private.producer_terms_versions from public, anon, authenticated;

insert into uzta_private.producer_terms_versions (version, active, is_draft)
values ('draft-2026-12-26', true, true)
on conflict (version) do nothing;

-- 4. Private audit log for application lifecycle, internal notes, and checklists.
-- Never granted directly to applicants so internal notes cannot leak.
create table if not exists uzta_private.producer_application_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.uzta_producer_applications(id) on delete cascade,
  event_type text not null check (
    event_type in (
      'submitted',
      'needs_info',
      'applicant_reply',
      'approved',
      'rejected',
      'suspended',
      'revoked',
      'legacy_seeded'
    )
  ),
  from_status text,
  to_status text not null check (
    to_status in ('pending', 'needs_info', 'approved', 'rejected', 'suspended', 'revoked')
  ),
  actor_id uuid references auth.users(id),
  reason text not null default '' check (char_length(reason) <= 1000),
  internal_note text not null default '' check (char_length(internal_note) <= 2000),
  checks jsonb,
  created_at timestamptz not null default now()
);
create index if not exists uzta_producer_application_events_app_idx
  on uzta_private.producer_application_events(application_id, created_at desc, id desc);
alter table uzta_private.producer_application_events enable row level security;
revoke all on uzta_private.producer_application_events from public, anon, authenticated;

-- Seed one non-destructive audit marker for any pre-existing application rows.
insert into uzta_private.producer_application_events (
  application_id, event_type, from_status, to_status, actor_id, reason, created_at
)
select a.id, 'legacy_seeded', null, a.status, a.decided_by, a.reason, a.created_at
from public.uzta_producer_applications a
where not exists (
  select 1 from uzta_private.producer_application_events e where e.application_id = a.id
);

-- 5. Inactive per-modality commission readiness (M6).
-- Existing rate_bps remains 0 and commercial_reviewed remains false. No billing activated.
alter table uzta_private.commission_config
  add column if not exists rate_bps_professional integer
    constraint uzta_commission_rate_professional_valid
    check (rate_bps_professional is null or rate_bps_professional between 0 and 10000),
  add column if not exists rate_bps_private integer
    constraint uzta_commission_rate_private_valid
    check (rate_bps_private is null or rate_bps_private between 0 and 10000);

alter table public.uzta_sales
  add column if not exists seller_type text
    constraint uzta_sales_seller_type_valid
    check (seller_type is null or seller_type in ('professional', 'private'));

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

notify pgrst, 'reload schema';
