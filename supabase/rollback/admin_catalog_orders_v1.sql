-- Idempotent rollback for Block 3: Admin Products, Orders, and Pickups RPCs.
-- Zero CASCADE statements; preserves all tables, orders, stock, and Phase A/B/Block 1/Block 2 RPCs.

drop function if exists public.uzta_admin_list_pickups(text, uuid, text, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_pickups(text, uuid, text, boolean, uuid[], uuid[], integer, integer);

drop function if exists public.uzta_admin_get_order_detail(uuid);
drop function if exists uzta_private.admin_get_order_detail(uuid);

drop function if exists public.uzta_admin_list_orders(text, text, uuid, text, integer, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_orders(text, text, uuid, text, integer, boolean, uuid[], uuid[], integer, integer);

drop function if exists public.uzta_admin_get_product_detail(uuid);
drop function if exists uzta_private.admin_get_product_detail(uuid);

drop function if exists public.uzta_admin_list_products(text, uuid, text, text, boolean, boolean, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_products(text, uuid, text, text, boolean, boolean, boolean, uuid[], uuid[], integer, integer);

drop function if exists public.uzta_admin_list_producer_options(boolean, uuid[]);
drop function if exists uzta_private.admin_list_producer_options(boolean, uuid[]);

notify pgrst, 'reload schema';
