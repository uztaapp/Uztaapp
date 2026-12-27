-- Idempotent rollback for supabase/migrations/20261227120000_ai_protection_limits.sql (Phase 11).
--
-- Scope:
--   - Removes ONLY the objects created by migration 20261227120000_ai_protection_limits.sql.
--   - Does NOT use CASCADE.
--   - Does NOT modify or delete uzta_products, uzta_producers, uzta_orders, uzta_pickup_slots,
--     uzta_producer_applications, or any historical migration object.
--   - Safe on full application, partial application, and repeated runs.
--
-- Functionality lost after running this rollback:
--   - Persistent product translations in uzta_private.product_translations are removed
--     (visitors fall back to original product text).
--   - Persistent per-user and global daily Gemini quotas and in-flight translation locks
--     are removed (ai_rate_config, ai_rate_windows, ai_user_daily_usage, ai_daily_usage,
--     product_translation_locks).
--   - Automatic translation invalidation trigger on uzta_products is removed.
--   - Server-side category scoping RPC uzta_consume_identification_quota is removed.
--   - Coordinated Edge Functions (translate-product, identify-product) MUST be disabled
--     or rolled back together with this script so they do not fail closed with HTTP 503.

begin;

-- 1. Drop trigger on public.uzta_products first so column dependencies are released.
drop trigger if exists uzta_product_translation_invalidate on public.uzta_products;

-- 2. Drop exposed SECURITY INVOKER wrappers in public.
drop function if exists public.uzta_consume_identification_quota(uuid);
drop function if exists public.uzta_release_translation_slot(uuid, text, uuid);
drop function if exists public.uzta_complete_translation_slot(uuid, text, uuid, text, text, text);
drop function if exists public.uzta_acquire_translation_slot(uuid, text);
drop function if exists public.uzta_get_product_translation(uuid, text);

-- 3. Drop private RPC implementations.
drop function if exists uzta_private.consume_identification_quota(uuid);
drop function if exists uzta_private.release_translation_slot(uuid, text, uuid);
drop function if exists uzta_private.complete_translation_slot(uuid, text, uuid, text, text, text);
drop function if exists uzta_private.acquire_translation_slot(uuid, text);
drop function if exists uzta_private.get_product_translation(uuid, text);

-- 4. Drop internal helpers and trigger function.
drop function if exists uzta_private.consume_ai_quota(text, uuid);
drop function if exists uzta_private.cleanup_ai_usage(integer, integer);
drop function if exists uzta_private.invalidate_product_translations();
drop function if exists uzta_private.product_source_hash(text, text);
drop function if exists uzta_private.is_anonymous_session();

-- 5. Drop explicit secondary indexes created by migration 28.
drop index if exists uzta_private.product_translation_locks_expiry_idx;
drop index if exists uzta_private.ai_daily_usage_expiry_idx;
drop index if exists uzta_private.ai_user_daily_usage_expiry_idx;
drop index if exists uzta_private.ai_rate_windows_expiry_idx;

-- 6. Drop private tables in child-before-parent order (no CASCADE).
drop table if exists uzta_private.product_translation_locks;
drop table if exists uzta_private.product_translations;
drop table if exists uzta_private.ai_daily_usage;
drop table if exists uzta_private.ai_user_daily_usage;
drop table if exists uzta_private.ai_rate_windows;
drop table if exists uzta_private.ai_rate_config;

notify pgrst, 'reload schema';

commit;
