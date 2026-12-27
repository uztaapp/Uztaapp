-- Rollback for Phase B: 20261227160000_admin_producers.sql
--
-- Idempotent and strictly without CASCADE.
-- Removes ONLY the RPCs created by the Phase B admin producers migration.
-- Does NOT modify public.uzta_producers, orders, products, applications,
-- or existing audit entries inside uzta_private.admin_audit_log (Phase A).

drop function if exists public.uzta_admin_set_producer_active(uuid, boolean, text);
drop function if exists public.uzta_admin_get_producer(uuid);
drop function if exists public.uzta_admin_list_producers(text, boolean, integer, integer);

drop function if exists uzta_private.admin_set_producer_active(uuid, boolean, text);
drop function if exists uzta_private.admin_get_producer(uuid);
drop function if exists uzta_private.admin_list_producers(text, boolean, integer, integer);

notify pgrst, 'reload schema';
