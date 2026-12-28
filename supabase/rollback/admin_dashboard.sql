-- Idempotent rollback for Block 1 (20261228100000_admin_dashboard.sql).
-- Drops only the read-only dashboard RPCs; preserves all tables, data, and Phases A/B.
-- Contains zero CASCADE statements.

drop function if exists public.uzta_admin_dashboard(integer, boolean, uuid[], uuid[]);
drop function if exists uzta_private.admin_dashboard(integer, boolean, uuid[], uuid[]);

notify pgrst, 'reload schema';
