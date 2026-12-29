-- Idempotent rollback for Block 6: Administrative Reports Module (Informes).
-- Zero CASCADE. Preserves all existing tables, orders, sales, commissions, reviews,
-- stock overflow rows, audit log entries, and all Phase A / Phase B / Blocks 1–5 RPCs.

drop function if exists public.uzta_admin_get_report_record(uuid);
drop function if exists uzta_private.admin_get_report_record(uuid);

drop function if exists public.uzta_admin_list_report_records(text, uuid, integer, integer);
drop function if exists uzta_private.admin_list_report_records(text, uuid, integer, integer);

drop function if exists public.uzta_admin_create_report_record(
  text, text, date, date, text, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[], uuid, text
);
drop function if exists uzta_private.admin_create_report_record(
  text, text, date, date, text, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[], uuid, text
);

drop function if exists public.uzta_admin_report_data(
  text, date, date, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[]
);
drop function if exists uzta_private.admin_report_data(
  text, date, date, uuid, text, text, uuid, boolean, uuid[], uuid[], integer, text[]
);

drop function if exists public.uzta_admin_void_expense(uuid, text);
drop function if exists uzta_private.admin_void_expense(uuid, text);

drop function if exists public.uzta_admin_add_expense(date, text, text, bigint, text);
drop function if exists uzta_private.admin_add_expense(date, text, text, bigint, text);

drop function if exists public.uzta_admin_list_expenses(date, date, boolean, integer, integer);
drop function if exists uzta_private.admin_list_expenses(date, date, boolean, integer, integer);

drop trigger if exists admin_report_docs_no_truncate on uzta_private.admin_report_documents;
drop trigger if exists admin_report_docs_no_update_delete on uzta_private.admin_report_documents;
drop table if exists uzta_private.admin_report_documents;
drop function if exists uzta_private.prevent_admin_report_mutation();

drop table if exists uzta_private.admin_report_counters;

drop trigger if exists admin_expenses_protect_truncate on uzta_private.admin_expenses;
drop trigger if exists admin_expenses_protect_update_delete on uzta_private.admin_expenses;
drop table if exists uzta_private.admin_expenses;
drop function if exists uzta_private.protect_admin_expenses();

notify pgrst, 'reload schema';
