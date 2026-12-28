// Disposable in-memory PostgreSQL (PGlite) verification for Block 4:
// Admin Customers (Clientes) and Finance (Finanzas) — strictly read-only.
// Limitation: PGlite runs a single connection in memory, so multi-session Postgres
// concurrency and remote Supabase state are NOT claimed as proven here.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";

let checks = 0;
function pass(label) {
  checks++;
  console.log(`PASS ${label}`);
}

async function denied(action, label, expectedCode) {
  await assert.rejects(
    action,
    (err) => {
      if (expectedCode && err?.code) return err.code === expectedCode;
      return true;
    },
    `Expected rejection for: ${label}`,
  );
  pass(label);
}

function stripSqlComments(sql) {
  return sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

async function bootstrapBase(db) {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    grant usage on schema public, auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    create schema storage;
    create table storage.buckets(id text primary key, name text not null, public boolean not null default false, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id), name text not null, unique(bucket_id, name));
    alter table storage.objects enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant select on storage.objects to anon, authenticated;
    grant insert, update, delete on storage.objects to authenticated;
  `);
}

async function asUser(db, user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user]);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: user }),
    ]);
    return tx.query(sql, params);
  });
}

async function asAnon(db, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role anon");
    return tx.query(sql, params);
  });
}

const config = JSON.parse(await readFile("config/uzta-cloud.public.json", "utf8"));
const exProducerId = config.knownExampleProducerIds[0];
const exProductId = config.knownExampleProductIds[0];

const adminId = "60000000-0000-4000-8000-000000000001";
const ownerAId = "60000000-0000-4000-8000-000000000002";
const buyerAId = "60000000-0000-4000-8000-000000000003";
const buyerBId = "60000000-0000-4000-8000-000000000004";
const buyerCId = "60000000-0000-4000-8000-000000000005";

const farmAId = "60000000-0000-4000-8000-000000000011";
const prod1Id = "60000000-0000-4000-8000-000000000021";
const prod2Id = "60000000-0000-4000-8000-000000000022";

const ordA1 = "60000000-0000-4000-8000-000000000031"; // buyerA Completed (multi-item)
const ordA2 = "60000000-0000-4000-8000-000000000032"; // buyerA Pending
const ordA3 = "60000000-0000-4000-8000-000000000033"; // buyerA Completed, sale VOIDED
const ordB1 = "60000000-0000-4000-8000-000000000034"; // buyerB Completed (high gross, no profile)
const ordB2 = "60000000-0000-4000-8000-000000000035"; // buyerB Cancelled
const ordC1 = "60000000-0000-4000-8000-000000000036"; // buyerC Example only

const allMigrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile(
  "supabase/rollback/admin_customers_finance_v1.sql",
  "utf8",
);
const migrationSql = await readFile(
  "supabase/migrations/20261228130000_admin_customers_finance_v1.sql",
  "utf8",
);

assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("Block 4 rollback contains zero CASCADE statements");

const db = new PGlite();
try {
  await bootstrapBase(db);
  for (const file of allMigrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${allMigrations.length} migrations`);

  // Verify default commission configuration is untouched (0 %, not reviewed).
  const cfgRow = (
    await db.query(
      "select rate_bps, commercial_reviewed from uzta_private.commission_config where singleton",
    )
  ).rows[0];
  assert.equal(cfgRow.rate_bps, 0);
  assert.equal(cfgRow.commercial_reviewed, false);
  pass("default commission config remains rate_bps=0 and commercial_reviewed=false");

  await db.query(
    "insert into auth.users(id) values ($1), ($2), ($3), ($4), ($5)",
    [adminId, ownerAId, buyerAId, buyerBId, buyerCId],
  );
  await db.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [adminId],
  );
  // buyerA has a profile; buyerB intentionally does not (tests null profile fallback).
  await db.query(
    "insert into public.uzta_profiles(user_id, display_name, location) values ($1, 'Maite_100%', 'Donostia')",
    [buyerAId],
  );
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Ane', 'Baserri Berria', 'Tolosa', 'Verduras', 'Eco pro', 'approved', 'professional', false)`,
    [ownerAId],
  );
  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, ecological, active, seller_type, eusko_notes, eusko_digital)
     values
       ($1, $3, 'Baserri Berria', 'Tolosa', true, true, 'professional', true, false),
       ($2, $3, 'Productor Ejemplo', 'Demo', false, true, 'professional', false, false)`,
    [farmAId, exProducerId, ownerAId],
  );
  await db.query(
    `insert into public.uzta_products(id, producer_id, name, description, price_cents, unit, category, stock_units, active, availability)
     values
       ($1, $4, 'Tomate', 'Local', 400, 'kg', 'Verduras', 20, true, 'available'),
       ($2, $4, 'Queso', 'Curado', 1200, 'unidad', 'Lácteos', 10, true, 'available'),
       ($3, $5, 'Mock', 'Ejemplo', 5000, 'kg', 'Frutas', 10, true, 'available')`,
    [prod1Id, prod2Id, exProductId, farmAId, exProducerId],
  );

  // Seed orders covering multiple buyers, statuses, multi-line orders, voided sale, and example order.
  await db.query(
    `insert into public.uzta_orders(
       id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at,
       message, status, total_cents, created_at, payment_preference, eusko_notes_accepted, eusko_digital_accepted,
       cancelled_at, cancelled_by
     ) values
       ($1, $7, $10, 'Baserri Berria', now() - interval '20 days', now() - interval '20 days' + interval '2 hours', '', 'Completado', 2000, now() - interval '22 days', 'EUSKO', true, false, null, null),
       ($2, $7, $10, 'Baserri Berria', now() + interval '2 days', now() + interval '2 days' + interval '2 hours', '', 'Pendiente', 800, now() - interval '2 days', 'EUR', true, false, null, null),
       ($3, $7, $10, 'Baserri Berria', now() - interval '15 days', now() - interval '15 days' + interval '2 hours', '', 'Completado', 1500, now() - interval '16 days', null, false, false, null, null),
       ($4, $8, $10, 'Baserri Berria', now() - interval '45 days', now() - interval '45 days' + interval '2 hours', '', 'Completado', 5000, now() - interval '46 days', 'EUR', true, false, null, null),
       ($5, $8, $10, 'Baserri Berria', now() - interval '10 days', now() - interval '10 days' + interval '2 hours', '', 'Cancelado', 1200, now() - interval '11 days', 'EUR', false, false, now() - interval '10 days' + interval '3 hours', $8),
       ($6, $9, $11, 'Productor Ejemplo', now() - interval '1 day', now() - interval '1 day' + interval '2 hours', '', 'Completado', 9900, now() - interval '1 day', 'EUR', false, false, null, null)`,
    [ordA1, ordA2, ordA3, ordB1, ordB2, ordC1, buyerAId, buyerBId, buyerCId, farmAId, exProducerId],
  );

  // Multi-item order ordA1 (2 lines) proves no fan-out duplication on customer/finance sums.
  await db.query(
    `insert into public.uzta_order_items(order_id, product_id, product_name, unit, unit_price_cents, quantity)
     values
       ($1, $7, 'Tomate', 'kg', 400, 2),
       ($1, $8, 'Queso', 'unidad', 1200, 1),
       ($2, $7, 'Tomate', 'kg', 400, 2),
       ($3, $7, 'Tomate', 'kg', 500, 3),
       ($4, $8, 'Queso', 'unidad', 1000, 5),
       ($5, $8, 'Queso', 'unidad', 1200, 1),
       ($6, $9, 'Mock', 'kg', 9900, 1)`,
    [ordA1, ordA2, ordA3, ordB1, ordB2, ordC1, prod1Id, prod2Id, exProductId],
  );

  // Trigger auto-created uzta_sales rows for ordA1, ordA3, ordB1, ordC1 at 0%.
  // First verify the real 0% overview BEFORE adding synthetic event test fixtures.
  const ovZero = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_finance_overview(6, false, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(ovZero.config.rate_bps, 0);
  assert.equal(ovZero.config.commercial_reviewed, false);
  assert.equal(ovZero.capabilities.invoices, false);
  assert.equal(ovZero.capabilities.payouts, false);
  assert.equal(ovZero.capabilities.payment_processor, false);
  assert.equal(ovZero.examples.detected_sales, 1);
  assert.equal(ovZero.producer_sales.completed_sales_all, 3);
  assert.equal(ovZero.producer_sales.gross_cents_all, 8500);
  assert.equal(ovZero.producer_sales.seller_net_cents_all, 8500);
  assert.equal(ovZero.platform_revenue.effective_cents_all, 0);
  assert.equal(ovZero.platform_revenue.collected_events_cents_all, 0);
  assert.equal(ovZero.platform_revenue.pending_cents_all, 0);
  assert.equal(ovZero.monthly_series.length, 6);
  pass("default 0% finance overview reports no invoices/payouts and separates sales vs 0 EUR commissions");

  // 1. Access control (non-admin & anon denied with 42501).
  await denied(() => asUser(db, buyerAId, "select public.uzta_admin_list_customers()"), "buyer denied list customers", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_customers()"), "anon denied list customers", "42501");
  await denied(() => asUser(db, ownerAId, "select public.uzta_admin_get_customer_detail($1)", [buyerAId]), "owner denied customer detail", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_get_customer_detail($1)", [buyerAId]), "anon denied customer detail", "42501");
  await denied(() => asUser(db, buyerAId, "select public.uzta_admin_finance_overview()"), "buyer denied finance overview", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_finance_overview()"), "anon denied finance overview", "42501");
  await denied(() => asUser(db, ownerAId, "select public.uzta_admin_list_finance_entries()"), "owner denied finance entries", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_finance_entries()"), "anon denied finance entries", "42501");
  await denied(() => asUser(db, buyerAId, "select uzta_private.admin_finance_overview()"), "buyer denied private finance RPC", "42501");

  // 2. Parameter validation (22023).
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_customers(null, 'bad')"), "invalid customer activity rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_customers(null, null, 14)"), "invalid customer period rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_customers(null, null, null, 'bad')"), "invalid customer sort rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_customers(null, null, null, 'recent', false, '{}'::uuid[], '{}'::uuid[], 101, 0)"), "customer limit=101 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_customers(null, null, null, 'recent', false, '{}'::uuid[], '{}'::uuid[], 25, -1)"), "customer offset=-1 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_finance_overview(9)"), "invalid finance months=9 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_finance_entries(null, null, 'bogus')"), "invalid finance status rejected", "22023");

  // 3. Add disposable commission event fixtures to verify void/adjust/collect math.
  // Make sale for ordA1 have rate_bps=300 (60c base), adjust -10c (50c eff), collect 20c (30c pend).
  // Make sale for ordB1 have rate_bps=200 (100c base), collect 100c (0c pend).
  // Void sale for ordA3 (excluded from gross, completed count, effective, pending).
  await db.query(
    `update public.uzta_sales set rate_bps=300, commission_cents=60, seller_net_cents=1940, completed_at=now() - interval '20 days' where order_id=$1`,
    [ordA1],
  );
  await db.query(
    `update public.uzta_sales set rate_bps=200, commission_cents=100, seller_net_cents=4900, completed_at=now() - interval '45 days' where order_id=$1`,
    [ordB1],
  );
  await db.query(
    `update public.uzta_sales set rate_bps=300, commission_cents=45, seller_net_cents=1455, completed_at=now() - interval '15 days' where order_id=$1`,
    [ordA3],
  );
  const saleA1Id = (await db.query("select id from public.uzta_sales where order_id=$1", [ordA1])).rows[0].id;
  const saleA3Id = (await db.query("select id from public.uzta_sales where order_id=$1", [ordA3])).rows[0].id;
  const saleB1Id = (await db.query("select id from public.uzta_sales where order_id=$1", [ordB1])).rows[0].id;

  await db.query(
    `insert into public.uzta_commission_events(id, sale_id, kind, amount_cents, reference, actor_id)
     values
       (gen_random_uuid(), $1, 'adjust', -10, 'Ajuste prueba', $4),
       (gen_random_uuid(), $1, 'collect', 20, 'Cobro parcial', $4),
       (gen_random_uuid(), $2, 'collect', 100, 'Cobro total', $4),
       (gen_random_uuid(), $3, 'void', 0, 'Venta anulada', $4)`,
    [saleA1Id, saleB1Id, saleA3Id, adminId],
  );

  // 4. Customers list: example exclusion, no fan-out, voided sale excluded from gross, privacy check.
  const listCust = async (args = {}) =>
    (
      await asUser(
        db,
        adminId,
        "select public.uzta_admin_list_customers($1,$2,$3,$4,$5,$6::uuid[],$7::uuid[],$8,$9) as data",
        [
          args.q ?? null,
          args.activity ?? null,
          args.period ?? null,
          args.sort ?? "recent",
          args.includeExamples ?? false,
          [exProducerId],
          [exProductId],
          args.limit ?? 25,
          args.offset ?? 0,
        ],
      )
    ).rows[0].data;

  const custExcl = await listCust();
  assert.equal(custExcl.total, 2);
  assert.equal(custExcl.detected_example_orders, 1);
  // Most recent is buyerA (ordA2 at -2d)
  assert.equal(custExcl.items[0].id, buyerAId);
  assert.equal(custExcl.items[0].buyer_name, "Maite_100%");
  assert.equal(custExcl.items[0].orders_total, 3);
  assert.equal(custExcl.items[0].orders_pending, 1);
  assert.equal(custExcl.items[0].orders_completed, 2);
  assert.equal(custExcl.items[0].orders_cancelled, 0);
  // Gross excludes voided sale ordA3 (1500c) and does not duplicate multi-item ordA1 (2000c)!
  assert.equal(custExcl.items[0].completed_gross_cents, 2000);
  assert.equal(custExcl.items[0].buyer_ref, "60000000…0003");
  // Ensure no email/password/token/address fields exist.
  const custKeys = Object.keys(custExcl.items[0]);
  for (const forbidden of ["email", "password", "token", "address", "phone"]) {
    assert.equal(custKeys.includes(forbidden), false);
  }
  pass("customers list aggregates cleanly without fan-out, excludes voided & example amounts, and minimizes PII");

  // Search escapes LIKE wildcards (% and _).
  const custSearch = await listCust({ q: "Maite_100%" });
  assert.equal(custSearch.total, 1);
  assert.equal(custSearch.items[0].id, buyerAId);
  // Activity filters, period, sorting, pagination, and includeExamples.
  assert.equal((await listCust({ activity: "with_pending" })).total, 1);
  assert.equal((await listCust({ activity: "cancelled" })).total, 1);
  assert.equal((await listCust({ period: 7 })).total, 1);
  assert.equal((await listCust({ sort: "amount" })).items[0].id, buyerBId);
  assert.equal((await listCust({ sort: "orders" })).items[0].id, buyerAId);
  const page1 = await listCust({ limit: 1, offset: 0 });
  assert.equal(page1.has_more, true);
  assert.equal(page1.items.length, 1);
  const page2 = await listCust({ limit: 1, offset: 1 });
  assert.equal(page2.has_more, false);
  assert.equal(page2.items.length, 1);
  assert.notEqual(page1.items[0].id, page2.items[0].id);
  assert.equal((await listCust({ includeExamples: true })).total, 3);
  pass("customers search escaping, filters, period, sorting, pagination, and example toggle work");

  // 5. Customer detail sheet.
  const detA = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_get_customer_detail($1, false, $2::uuid[], $3::uuid[], 2, 0) as data",
      [buyerAId, [exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(detA.profile_available, true);
  assert.equal(detA.summary.orders_total, 3);
  assert.equal(detA.summary.completed_gross_cents, 2000);
  assert.equal(detA.summary.preferred_eur, 1);
  assert.equal(detA.summary.preferred_eusko, 1);
  assert.equal(detA.summary.preferred_none, 1);
  assert.equal(detA.orders.length, 2);
  assert.equal(detA.has_more, true);
  const detB = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_get_customer_detail($1, false, $2::uuid[], $3::uuid[], 25, 0) as data",
      [buyerBId, [exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(detB.profile_available, false);
  assert.equal(detB.buyer_name, null);
  pass("customer detail returns summary, EUR/Eusko counts, null-profile fallback, and paginated order history");

  // 6. Finance overview matching with adjust/collect/void events and uzta_commission_summary.
  const ov = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_finance_overview(12, false, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(ov.monthly_series.length, 12);
  assert.equal(ov.producer_sales.completed_sales_all, 2);
  assert.equal(ov.producer_sales.voided_sales_count, 1);
  assert.equal(ov.producer_sales.gross_cents_all, 7000); // 2000 + 5000 (voided 1500 excluded)
  assert.equal(ov.producer_sales.seller_net_cents_all, 6840); // 1940 + 4900
  assert.equal(ov.platform_revenue.base_calculated_cents_all, 160); // 60 + 100
  assert.equal(ov.platform_revenue.adjusted_cents_all, -10);
  assert.equal(ov.platform_revenue.effective_cents_all, 150); // 50 + 100
  assert.equal(ov.platform_revenue.collected_events_cents_all, 120); // 20 + 100
  assert.equal(ov.platform_revenue.pending_cents_all, 30); // 30 + 0
  assert.equal(ov.platform_revenue.collect_events_count, 2);
  assert.equal(ov.platform_revenue.adjust_events_count, 1);

  const summary = (
    await asUser(
      db,
      adminId,
      "select * from public.uzta_commission_summary()",
    )
  ).rows[0];
  // Summary includes example sale (9900c), so compare with includeExamples=true!
  const ovIncl = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_finance_overview(12, true, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(Number(summary.gross_cents), ovIncl.producer_sales.gross_cents_all);
  assert.equal(Number(summary.calculated_cents), ovIncl.platform_revenue.effective_cents_all);
  assert.equal(Number(summary.collected_cents), ovIncl.platform_revenue.collected_events_cents_all);
  assert.equal(Number(summary.pending_cents), ovIncl.platform_revenue.pending_cents_all);
  pass("finance overview matches uzta_commission_summary exactly across adjust/collect/void events");

  // 7. Finance entries list & filters (1 row per sale, zero duplicate rows).
  const listFin = async (args = {}) =>
    (
      await asUser(
        db,
        adminId,
        "select public.uzta_admin_list_finance_entries($1,$2,$3,$4,$5::uuid[],$6::uuid[],$7,$8) as data",
        [
          args.q ?? null,
          args.producer ?? null,
          args.status ?? "all",
          args.includeExamples ?? false,
          [exProducerId],
          [exProductId],
          args.limit ?? 25,
          args.offset ?? 0,
        ],
      )
    ).rows[0].data;

  const finAll = await listFin();
  assert.equal(finAll.total, 3);
  const byOrder = Object.fromEntries(finAll.items.map((r) => [r.order_id, r]));
  assert.equal(byOrder[ordA1].record_status, "partial_collection");
  assert.equal(byOrder[ordA1].effective_commission_cents, 50);
  assert.equal(byOrder[ordA1].collected_cents, 20);
  assert.equal(byOrder[ordA1].pending_cents, 30);
  assert.equal(byOrder[ordB1].record_status, "collected");
  assert.equal(byOrder[ordA3].record_status, "voided");
  assert.equal((await listFin({ status: "voided" })).total, 1);
  assert.equal((await listFin({ status: "pending_collection" })).total, 1);
  assert.equal((await listFin({ status: "collected" })).total, 1);
  assert.equal((await listFin({ status: "with_commission" })).total, 2);
  assert.equal((await listFin({ includeExamples: true })).total, 4);
  assert.equal((await listFin({ q: "Baserri" })).total, 3);
  pass("finance entries statuses, filters, search, and example toggle work without duplicate rows");

  // 8. Verify idempotent rollback (x2) and clean re-apply, preserving Blocks 1-3 RPCs.
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_customers()"), "RPC removed after rollback");
  assert.equal((await db.query("select count(*)::int as c from public.uzta_orders")).rows[0].c, 6);
  assert.equal((await asUser(db, adminId, "select public.uzta_admin_list_orders() as data")).rows[0].data.total, 6);
  await db.exec(migrationSql);
  assert.equal((await listCust()).total, 2);
  pass("idempotent rollback preserves data and Blocks 1-3 RPCs, and migration re-applies cleanly");

  // 9. Graceful unavailable state when uzta_sales / uzta_commission_events are absent.
  const partialDb = new PGlite();
  try {
    await bootstrapBase(partialDb);
    // Apply all migrations EXCEPT sales_commissions (or simply drop sales tables after migration to simulate missing tables).
    for (const file of allMigrations) {
      await partialDb.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    }
    await partialDb.query("insert into auth.users(id) values ($1)", [adminId]);
    await partialDb.query("insert into uzta_private.commission_admins(user_id) values ($1)", [adminId]);
    await partialDb.exec("drop table public.uzta_commission_events; drop table public.uzta_sales;");
    const partialOv = (
      await asUser(partialDb, adminId, "select public.uzta_admin_finance_overview() as data")
    ).rows[0].data;
    assert.equal(partialOv.sales_available, false);
    assert.equal(partialOv.events_available, false);
    const partialEntries = (
      await asUser(partialDb, adminId, "select public.uzta_admin_list_finance_entries() as data")
    ).rows[0].data;
    assert.equal(partialEntries.sales_available, false);
    assert.equal(partialEntries.total, 0);
    pass("partial schema without uzta_sales reports sales_available=false cleanly");
  } finally {
    await partialDb.close();
  }

  console.log(`\nALL ${checks} BLOCK 4 PGLITE CHECKS PASSED`);
} finally {
  await db.close();
}
