-- Rollback for Phase A: 20261227150000_admin_panel_core.sql
--
-- Idempotent and strictly without CASCADE.
-- Removes ONLY the objects created by the admin panel core migration.
-- Does NOT modify existing UZTA tables, data, commission_admins, or policies.
--
-- DATA LOSS WARNING:
-- Dropping uzta_private.admin_audit_log permanently deletes all administrative
-- audit events stored in that table (actor_id, action, target_table, target_id,
-- before_state, after_state, reason, created_at). Export any required audit
-- records before running this rollback in an environment with real data.

-- 1. Drop public wrappers first.
drop function if exists public.uzta_admin_list_audit_log(text, text, timestamptz, timestamptz, integer, integer);
drop function if exists public.uzta_admin_overview();

-- 2. Drop private RPCs and helpers.
drop function if exists uzta_private.admin_list_audit_log(text, text, timestamptz, timestamptz, integer, integer);
drop function if exists uzta_private.admin_overview();
drop function if exists uzta_private.write_admin_audit(text, text, text, jsonb, jsonb, text);
drop function if exists uzta_private.sanitize_audit_state(jsonb);

-- 3. Drop append-only triggers only if the table still exists.
do $$
begin
  if pg_catalog.to_regclass('uzta_private.admin_audit_log') is not null then
    drop trigger if exists admin_audit_log_no_update_delete on uzta_private.admin_audit_log;
    drop trigger if exists admin_audit_log_no_truncate on uzta_private.admin_audit_log;
  end if;
end;
$$;

drop function if exists uzta_private.prevent_admin_audit_mutation();

-- 4. Drop indexes explicitly, then the audit log table.
drop index if exists uzta_private.admin_audit_log_target_idx;
drop index if exists uzta_private.admin_audit_log_action_idx;
drop index if exists uzta_private.admin_audit_log_created_idx;
drop table if exists uzta_private.admin_audit_log;

notify pgrst, 'reload schema';
