-- Idempotent rollback for Block 5: Reviews & Operational Incidents RPCs.
-- Zero CASCADE. Preserves all tables, reviews, orders, stock, overflow rows,
-- audit log entries, and all Phase A / Phase B / Blocks 1–4 RPCs untouched.

drop function if exists public.uzta_admin_resolve_stock_overflow(uuid, text);
drop function if exists uzta_private.admin_resolve_stock_overflow(uuid, text);

drop function if exists public.uzta_admin_list_incidents(text, text, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_incidents(text, text, boolean, uuid[], uuid[], integer, integer);

drop function if exists public.uzta_admin_set_review_comment_hidden(uuid, boolean, text);
drop function if exists uzta_private.admin_set_review_comment_hidden(uuid, boolean, text);

drop function if exists public.uzta_admin_list_reviews(text, uuid, integer, text, text, boolean, uuid[], uuid[], integer, integer);
drop function if exists uzta_private.admin_list_reviews(text, uuid, integer, text, text, boolean, uuid[], uuid[], integer, integer);

notify pgrst, 'reload schema';
