-- Idempotent rollback for Block 4: Admin Customers and Finance RPCs.
-- Zero CASCADE statements; preserves all tables, sales, commission events, and Blocks 1-3 RPCs.

drop function if exists public.uzta_admin_list_finance_entries(text, uuid, text, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_finance_entries(text, uuid, text, boolean, uuid[], uuid[], integer, integer);

drop function if exists public.uzta_admin_finance_overview(integer, boolean, uuid[], uuid[]);
drop function if exists uzta_private.admin_finance_overview(integer, boolean, uuid[], uuid[]);

drop function if exists public.uzta_admin_get_customer_detail(uuid, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_get_customer_detail(uuid, boolean, uuid[], uuid[], integer, integer);

drop function if exists public.uzta_admin_list_customers(text, text, integer, text, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_customers(text, text, integer, text, boolean, uuid[], uuid[], integer, integer);

notify pgrst, 'reload schema';
