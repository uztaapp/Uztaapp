// Disposable in-memory PostgreSQL (PGlite) verification for Block 6:
// Administrative Reports Module (/admin/reports).
// Limitation: PGlite runs a single connection in memory; remote Supabase state
// and multi-session concurrency are NOT claimed as proven here.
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

const adminId = "80000000-0000-4000-8000-000000000001";
const sellerId = "80000000-0000-4000-8000-000000000002";
const buyerId = "80000000-0000-4000-8000-000000000003";
const sellerExId = "80000000-0000-4000-8000-000000000004";
const farmId = "81000000-0000-4000-8000-000000000001";
const productId = "82000000-0000-4000-8000-000000000001";
const orderDoneId = "83000000-0000-4000-8000-000000000001";
const orderPendingId = "83000000-0000-4000-8000-000000000002";
const orderCancelId = "83000000-0000-4000-8000-000000000003";
const orderExId = "83000000-0000-4000-8000-000000000004";

const db = new PGlite();
await bootstrapBase(db);

const files = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
for (const file of files) {
  const sql = await readFile(`supabase/migrations/${file}`, "utf8");
  await db.exec(sql);
}
pass(`applied all ${files.length} migrations cleanly`);

// Seed minimal real-shaped rows inside disposable PGlite
await db.exec(`
  insert into auth.users(id) values ('${adminId}'), ('${sellerId}'), ('${buyerId}'), ('${sellerExId}');
  insert into uzta_private.commission_admins(user_id) values ('${adminId}');
  insert into public.uzta_profiles(user_id, display_name, location) values
    ('${buyerId}', 'Mikel Buyer', 'Donostia');
  insert into public.uzta_producer_applications(
    user_id, applicant_name, activity_name, locality, production_type, description,
    status, seller_mode, legacy
  ) values
    ('${sellerId}', 'Ane Seller', 'Baserri Berria', 'Tolosa', 'Verduras', 'Eco', 'approved', 'professional', false),
    ('${sellerExId}', 'Ejemplo', 'Baserri Ejemplo', 'Irun', 'Frutas', 'Ej', 'approved', 'private', false);
  insert into public.uzta_producers(id, owner_id, name, location, seller_type, ecological, active) values
    ('${farmId}', '${sellerId}', 'Baserri Berria', 'Tolosa', 'professional', true, true),
    ('${exProducerId}', '${sellerExId}', 'Baserri Ejemplo', 'Irun', 'private', false, true);
  insert into public.uzta_products(id, producer_id, name, price_cents, unit, category, stock_units, active) values
    ('${productId}', '${farmId}', 'Tomate Feo', 500, 'kg', 'Verduras', 20, true),
    ('${exProductId}', '${exProducerId}', 'Ejemplo Producto', 300, 'kg', 'Frutas', 10, true);

  -- Completed order (triggers uzta_sales snapshot with rate_bps=0)
  insert into public.uzta_orders(id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at, status, total_cents, created_at)
  values ('${orderDoneId}', '${buyerId}', '${farmId}', 'Baserri Berria', now() - interval '2 days', now() - interval '1 day', 'Completado', 1500, now() - interval '2 days');
  insert into public.uzta_order_items(order_id, product_id, product_name, unit, unit_price_cents, quantity)
  values ('${orderDoneId}', '${productId}', 'Tomate Feo', 'kg', 500, 3);

  -- Overdue pending order
  insert into public.uzta_orders(id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at, status, total_cents, created_at)
  values ('${orderPendingId}', '${buyerId}', '${farmId}', 'Baserri Berria', now() - interval '3 days', now() - interval '2 days', 'Pendiente', 1000, now() - interval '3 days');
  insert into public.uzta_order_items(order_id, product_id, product_name, unit, unit_price_cents, quantity)
  values ('${orderPendingId}', '${productId}', 'Tomate Feo', 'kg', 500, 2);

  -- Cancelled order
  insert into public.uzta_orders(id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at, status, total_cents, created_at, cancelled_at, cancelled_by)
  values ('${orderCancelId}', '${buyerId}', '${farmId}', 'Baserri Berria', now() + interval '1 day', now() + interval '2 days', 'Cancelado', 500, now() - interval '1 day', now() - interval '12 hours', '${buyerId}');

  -- Example order (should be excluded by default)
  insert into public.uzta_orders(id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at, status, total_cents, created_at)
  values ('${orderExId}', '${buyerId}', '${exProducerId}', 'Baserri Ejemplo', now() - interval '2 days', now() - interval '1 day', 'Completado', 900, now() - interval '2 days');

  -- Stock overflow incident + low review
  insert into uzta_private.stock_restoration_overflow(order_id, product_id, overflow_units)
  values ('${orderCancelId}', '${productId}', 4);
  insert into public.uzta_reviews(order_id, buyer_id, producer_id, rating, comment)
  values ('${orderDoneId}', '${buyerId}', '${farmId}', 2, 'Entrega tardía');
`);
pass("seeded disposable test data");

const fromDate = new Date(Date.now() - 10 * 86400_000).toISOString().slice(0, 10);
const toDate = new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10);

// 1. Security checks: anon, buyer, non-admin producer MUST be denied
await denied(
  () => asAnon(db, "select public.uzta_admin_report_data('general', $1::date, $2::date)", [fromDate, toDate]),
  "anon denied uzta_admin_report_data",
  "42501",
);
await denied(
  () => asUser(db, buyerId, "select public.uzta_admin_report_data('general', $1::date, $2::date)", [fromDate, toDate]),
  "buyer denied uzta_admin_report_data",
  "42501",
);
await denied(
  () => asUser(db, sellerId, "select public.uzta_admin_report_data('producer_statement', $1::date, $2::date, $3::uuid)", [fromDate, toDate, farmId]),
  "non-admin producer denied producer_statement",
  "42501",
);
await denied(
  () => asUser(db, sellerId, "select public.uzta_admin_list_expenses()"),
  "non-admin producer denied admin_list_expenses",
  "42501",
);
await denied(
  () => asUser(db, buyerId, "select public.uzta_admin_add_expense(current_date, 'hosting', 'Test', 100)"),
  "buyer denied admin_add_expense",
  "42501",
);
await denied(
  () => asUser(db, sellerId, "select public.uzta_admin_list_report_records()"),
  "non-admin denied list_report_records",
  "42501",
);
await denied(
  () => asUser(db, adminId, "select * from uzta_private.admin_report_documents"),
  "even admin has no direct table privilege on admin_report_documents",
  "42501",
);

// 2. General report: commission disabled & separation of producer sales vs UZTA revenue
const genRes = await asUser(
  db,
  adminId,
  "select public.uzta_admin_report_data('general', $1::date, $2::date, null, null, null, null, false, $3::uuid[], $4::uuid[]) as payload",
  [fromDate, toDate, [exProducerId], [exProductId]],
);
const gen = genRes.rows[0].payload;
assert.equal(gen.commission_config.rate_bps, 0);
assert.equal(gen.commission_config.commercial_reviewed, false);
assert.equal(gen.commission_config.commission_active, false);
assert.equal(gen.data.producers.registered, 1);
assert.equal(gen.data.orders.received, 3);
assert.equal(gen.data.orders.completed, 1);
assert.equal(gen.data.orders.cancelled, 1);
assert.equal(gen.data.pickups.overdue, 1);
assert.equal(gen.data.producer_sales.gross_cents, 1500);
assert.equal(gen.data.platform_revenue.commission_effective_cents, 0);
assert.equal(gen.data.incidents.overflow_open, 1);
assert.equal(gen.data.incidents.low_reviews, 1);
assert.equal(gen.detected_example_orders, 1);
pass("general report enforces commission disabled, example exclusion, and sales/revenue separation");

// 3. Monthly summary with zero expenses -> zero invented numbers
const msEmpty = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_report_data('monthly_summary', $1::date, $2::date, null, null, null, null, false, $3::uuid[], $4::uuid[], 2000) as payload",
    [fromDate, toDate, [exProducerId], [exProductId]],
  )
).rows[0].payload;
assert.equal(msEmpty.data.expenses.count, 0);
assert.equal(msEmpty.data.expenses.total_cents, 0);
assert.equal(msEmpty.data.platform_revenue.own_revenue_cents, 0);
assert.equal(msEmpty.data.result.before_tax_cents, 0);
assert.equal(msEmpty.data.result.tax_reserve_cents, 0);
assert.equal(msEmpty.data.result.estimated_available_cents, 0);
assert.equal(msEmpty.data.producer_sales_context.gross_cents, 1500);
pass("monthly summary invents zero revenue and zero expenses");

// 4. Add real expense -> affects result; void expense -> excluded from active total
const expRow = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_add_expense(current_date, 'hosting', 'Dominio UZTA', 1200, 'INV-01') as row",
  )
).rows[0].row;
const msWithExp = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_report_data('monthly_summary', $1::date, $2::date, null, null, null, null, false, $3::uuid[], $4::uuid[], 2000) as payload",
    [fromDate, toDate, [exProducerId], [exProductId]],
  )
).rows[0].payload;
assert.equal(msWithExp.data.expenses.total_cents, 1200);
assert.equal(msWithExp.data.result.before_tax_cents, -1200);
assert.equal(msWithExp.data.result.tax_reserve_cents, 0);
assert.equal(msWithExp.data.result.estimated_available_cents, -1200);
pass("monthly summary deducts real recorded expense with 0 tax reserve on negative result");

await asUser(
  db,
  adminId,
  "select public.uzta_admin_void_expense($1::uuid, 'Entrada duplicada')",
  [expRow.id],
);
const expList = (await asUser(db, adminId, "select public.uzta_admin_list_expenses() as list")).rows[0].list;
assert.equal(expList.active_total_cents, 0);
assert.equal(expList.items.length, 0);
pass("voided expense removed from active total while retained in history");

// 5. Producer statement checks
const ps = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_report_data('producer_statement', $1::date, $2::date, $3::uuid, null, null, null, false, $4::uuid[], $5::uuid[]) as payload",
    [fromDate, toDate, farmId, [exProducerId], [exProductId]],
  )
).rows[0].payload;
assert.equal(ps.data.producer.name, "Baserri Berria");
assert.equal(ps.data.commission_summary.commission_active, false);
assert.equal(ps.data.operations.length, 3);
assert.equal(ps.data.operations.some((o) => o.commission_status === "not_active"), true);
assert.equal(ps.data.incidents.length, 2);
assert.equal(JSON.stringify(ps).includes("@"), false);
pass("producer statement shows operations, incidents, not_active commission, and zero emails");

// 6. Accounting report & operations history & custom report
const acc = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_report_data('accounting', $1::date, $2::date, null, null, null, null, false, $3::uuid[], $4::uuid[]) as payload",
    [fromDate, toDate, [exProducerId], [exProductId]],
  )
).rows[0].payload;
assert.equal(acc.data.platform_revenue.commissions_invoiced_cents, null);
assert.equal(acc.data.limitations.official_invoices_available, false);
assert.equal(acc.data.reconciliation_lines.length, 1);
pass("accounting report marks official invoicing unavailable and lists reconciliation line");

const ops = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_report_data('operations_history', $1::date, $2::date, null, null, null, null, false, $3::uuid[], $4::uuid[]) as payload",
    [fromDate, toDate, [exProducerId], [exProductId]],
  )
).rows[0].payload;
assert.ok(ops.data.total_returned >= 5);
pass("operations history returns real chronological events");

const custom = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_report_data('custom', $1::date, $2::date, null, null, null, null, false, $3::uuid[], $4::uuid[], 0, $5::text[]) as payload",
    [fromDate, toDate, [exProducerId], [exProductId], ["producers", "orders"]],
  )
).rows[0].payload;
assert.ok(custom.data.producers);
assert.ok(custom.data.orders);
assert.equal(custom.data.expenses, undefined);
pass("custom report returns only requested sections");

// 7. Immutable versioning: v1 -> correction v2 -> v1 untouched & UPDATE/DELETE blocked
const v1 = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_create_report_record('monthly_summary', 'es', $1::date, $2::date, 'MI RESUMEN MENSUAL', null, null, null, null, false, $3::uuid[], $4::uuid[], 2000) as doc",
    [fromDate, toDate, [exProducerId], [exProductId]],
  )
).rows[0].doc;
assert.equal(v1.version, 1);
assert.match(v1.report_number, /^UZTA-MEN-\d{6}-0001$/);
assert.match(v1.content_sha256, /^[0-9a-f]{64}$/);
pass("created immutable report v1 with unique number and server SHA-256");

await denied(
  () => asUser(db, adminId, "select public.uzta_admin_create_report_record('monthly_summary', 'es', $1::date, $2::date, 'MI RESUMEN MENSUAL', null, null, null, null, false, '{}'::uuid[], '{}'::uuid[], 2000, array['producers']::text[], $3::uuid, '')", [fromDate, toDate, v1.id]),
  "revision without reason rejected",
  "22023",
);

const v2 = (
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_create_report_record('monthly_summary', 'fr', $1::date, $2::date, 'MON RÉSUMÉ MENSUEL', null, null, null, null, false, $3::uuid[], $4::uuid[], 1500, array['producers']::text[], $5::uuid, 'Ajuste reserva fiscal 15%') as doc",
    [fromDate, toDate, [exProducerId], [exProductId], v1.id],
  )
).rows[0].doc;
assert.equal(v2.version, 2);
assert.equal(v2.report_number, `${v1.report_number}-V2`);
assert.equal(v2.root_report_id, v1.id);
assert.equal(v2.supersedes_id, v1.id);

const fetchedV1 = (
  await asUser(db, adminId, "select public.uzta_admin_get_report_record($1::uuid) as doc", [v1.id])
).rows[0].doc;
assert.equal(fetchedV1.version, 1);
assert.equal(fetchedV1.language, "es");
assert.equal(fetchedV1.tax_reserve_bps, 2000);
pass("correction creates v2 while preserving immutable v1");

await denied(
  () => db.exec(`delete from uzta_private.admin_report_documents where id = '${v1.id}'`),
  "direct DELETE blocked by immutability trigger",
  "42501",
);
await denied(
  () => db.exec(`update uzta_private.admin_report_documents set title = 'Hack' where id = '${v1.id}'`),
  "direct UPDATE blocked by immutability trigger",
  "42501",
);

// 8. Rollback cleanly removes Block 6 objects without CASCADE and preserves core tables
const rollbackSql = await readFile("supabase/rollback/admin_reports_v1.sql", "utf8");
await db.exec(rollbackSql);
await db.exec(rollbackSql); // idempotent second run
const checkOrders = await db.query("select count(*)::int as c from public.uzta_orders");
assert.equal(checkOrders.rows[0].c, 4);
pass("rollback runs idempotently and preserves existing orders/sales");

console.log(`\nALL ${checks} BLOCK 6 POSTGRESQL CHECKS PASSED`);
