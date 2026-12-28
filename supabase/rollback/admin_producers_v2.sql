-- Idempotent rollback for Block 2 (20261228110000_admin_producers_v2.sql).
-- Drops only the v2 read-only producer directory and profile RPCs.
-- Preserves all Phase A/B/Block 1 objects and all UZTA data. Zero CASCADE.

drop function if exists public.uzta_admin_get_producer_profile(uuid, integer);
drop function if exists uzta_private.admin_get_producer_profile(uuid, integer);
drop function if exists public.uzta_admin_list_producers_v2(text, boolean, text, boolean, boolean, boolean, uuid[], integer, integer);
drop function if exists uzta_private.admin_list_producers_v2(text, boolean, text, boolean, boolean, boolean, uuid[], integer, integer);

notify pgrst, 'reload schema';
