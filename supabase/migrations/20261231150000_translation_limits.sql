-- Increase translate_product rate limits so producers publishing products
-- can save all 4 languages (es, fr, en, eu) reliably without hitting 429
-- after 3 products/minute or 10 products/day.
--
-- Previous limits: 12 / 60s per user, 40 / UTC day per user, 200 / UTC day global.
-- New limits:      60 / 60s per user, 400 / UTC day per user, 4000 / UTC day global.
--
-- Security model, RLS, owner-only generation, and read-only public lookup are unchanged.
-- All values stay within existing uzta_private.ai_rate_config CHECK constraints.

insert into uzta_private.ai_rate_config (
  feature,
  user_window_seconds,
  user_window_limit,
  user_daily_limit,
  global_daily_limit,
  updated_at
)
values (
  'translate_product',
  60,
  60,
  400,
  4000,
  pg_catalog.now()
)
on conflict (feature) do update
  set user_window_seconds = excluded.user_window_seconds,
      user_window_limit = excluded.user_window_limit,
      user_daily_limit = excluded.user_daily_limit,
      global_daily_limit = excluded.global_daily_limit,
      updated_at = pg_catalog.now();
