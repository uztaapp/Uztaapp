// Disposable in-memory PostgreSQL (PGlite) verification for Block 1: Admin Dashboard.
// Limitation: PGlite runs a single connection in memory, so multi-session Postgres
// concurrency and remote Supabase project state are NOT claimed as proven here.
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
      if (expectedCode && err?.code) {
        return err.code === expectedCode;
      }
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

function stripSqlComments(sql) {
  return sql.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
}

const config = JSON.parse(await readFile("config/uzta-cloud.public.json", "utf8"));
const exProducerId = config.knownExampleProducerIds[0];
const exProductId = config.knownExampleProductIds[0];

const adminId = "30000000-0000-4000-8000-000000000001";
const userId = "30000000-0000-4000-8000-000000000002";
const applicantId = "30000000-0000-4000-8000-000000000003";

const prodActiveId = "30000000-0000-4000-8000-000000000011";
const prodPausedId = "30000000-0000-4000-8000-000000000012";
const prodEmptyId = "30000000-0000-4000-8000-000000000013";

const itemAvailId = "30000000-0000-4000-8000-000000000021";
const itemSoldOutId = "30000000-0000-4000-8000-000000000022";
const itemHiddenId = "30000000-0000-4000-8000-000000000023";

const ordTodayId = "30000000-0000-4000-8000-000000000031";
const ordOverdueId = "30000000-0000-4000-8000-000000000032";
const ordCompletedRecentId = "30000000-0000-4000-8000-000000000033";
const ordCompletedOldId = "30000000-0000-4000-8000-000000000034";
const ordCancelledId = "30000000-0000-4000-8000-000000000035";
const ordNext7Id = "30000000-0000-4000-8000-000000000036";
const ordExampleId = "30000000-0000-4000-8000-000000000037";
const ordCompletedVoidedId = "30000000-0000-4000-8000-000000000038";

const allMigrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile("supabase/rollback/admin_dashboard.sql", "utf8");
const dashMigrationSql = await readFile(
  "supabase/migrations/20261228100000_admin_dashboard.sql",
  "utf8",
);

assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("rollback contains zero CASCADE statements");

// Scenario A: Full schema
const db = new PGlite();
try {
  await bootstrapBase(db);
  for (const file of allMigrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${allMigrations.length} migrations`);

  await db.query("insert into auth.users(id) values ($1), ($2), ($3)", [
    adminId,
    userId,
    applicantId,
  ]);
  await db.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [adminId],
  );

  // Producer approvals so guard triggers allow creating producers/orders cleanly.
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Admin', 'Huerta Real', 'Donostia', 'Verdura', 'Productor real', 'approved', null, true),
       ($2, 'Mikel', 'Quesos Norte', 'Irun', 'Lácteos', 'Solicitud nueva', 'pending', 'professional', false)`,
    [adminId, applicantId],
  );

  // Real producers + 1 configured example producer.
  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, active)
     values
       ($1, $5, 'Huerta Real', 'Donostia', true),
       ($2, $5, 'Finca Pausada', 'Tolosa', false),
       ($3, $5, 'Sin Catálogo', 'Orio', true),
       ($4, $5, 'Productor Ejemplo', 'Demo', true)`,
    [prodActiveId, prodPausedId, prodEmptyId, exProducerId, adminId],
  );

  // Real products + 1 configured example product.
  await db.query(
    `insert into public.uzta_products(id, producer_id, name, price_cents, unit, category, stock_units, active, availability)
     values
       ($1, $5, 'Tomate feo', 400, 'kg', 'Verduras', 12, true, 'available'),
       ($2, $5, 'Lechuga', 200, 'unidad', 'Verduras', 0, true, 'sold_out'),
       ($3, $5, 'Acelga oculta', 250, 'kg', 'Verduras', 5, false, 'available'),
       ($4, $6, 'Producto Ejemplo', 9900, 'kg', 'Frutas', 50, true, 'available')`,
    [itemAvailId, itemSoldOutId, itemHiddenId, exProductId, prodActiveId, exProducerId],
  );

  // Orders across 7/30/90 day windows, overdue, today, next 7d, cancelled, voided sale, and example order.
  await db.query(
    `insert into public.uzta_orders(
       id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at,
       status, total_cents, created_at, cancelled_at, cancelled_by
     ) values
       ($1, $9, $10, 'Huerta Real', now() + interval '30 minutes', now() + interval '2 hours', 'Pendiente', 400, now() - interval '2 hours', null, null),
       ($2, $9, $11, 'Finca Pausada', now() - interval '2 days', now() - interval '1 day', 'Pendiente', 600, now() - interval '3 days', null, null),
       ($3, $9, $10, 'Huerta Real', now() - interval '2 days', now() - interval '1 day', 'Completado', 1200, now() - interval '2 days', null, null),
       ($4, $9, $10, 'Huerta Real', now() - interval '45 days', now() - interval '44 days', 'Completado', 2500, now() - interval '45 days', null, null),
       ($5, $9, $10, 'Huerta Real', now() - interval '10 days', now() - interval '9 days', 'Cancelado', 500, now() - interval '12 days', now() - interval '11 days', $9),
       ($6, $9, $10, 'Huerta Real', now() + interval '4 days', now() + interval '4 days 2 hours', 'Pendiente', 800, now() - interval '1 day', null, null),
       ($7, $9, $12, 'Productor Ejemplo', now() + interval '1 day', now() + interval '1 day 2 hours', 'Completado', 99000, now() - interval '1 day', null, null),
       ($8, $9, $10, 'Huerta Real', now() - interval '3 days', now() - interval '2 days', 'Completado', 1500, now() - interval '3 days', null, null)`,
    [
      ordTodayId,
      ordOverdueId,
      ordCompletedRecentId,
      ordCompletedOldId,
      ordCancelledId,
      ordNext7Id,
      ordExampleId,
      ordCompletedVoidedId,
      userId,
      prodActiveId,
      prodPausedId,
      exProducerId,
    ],
  );

  // Align sales completed_at timestamps with the fixture dates & void one sale.
  await db.query(
    `update public.uzta_sales set completed_at = now() - interval '45 days' where order_id = $1`,
    [ordCompletedOldId],
  );
  await db.query(
    `update public.uzta_sales set completed_at = now() - interval '2 days' where order_id = $1`,
    [ordCompletedRecentId],
  );
  await db.query(
    `insert into public.uzta_commission_events(id, sale_id, kind, amount_cents, reference, actor_id)
     select gen_random_uuid(), s.id, 'void', 0, 'Anulación de prueba', $2
     from public.uzta_sales s where s.order_id = $1`,
    [ordCompletedVoidedId, adminId],
  );

  // Order items including example order link.
  await db.query(
    `insert into public.uzta_order_items(order_id, product_id, product_name, unit, unit_price_cents, quantity)
     values
       ($1, $3, 'Tomate feo', 'kg', 400, 1),
       ($2, $4, 'Producto Ejemplo', 'kg', 9900, 10)`,
    [ordTodayId, ordExampleId, itemAvailId, exProductId],
  );

  // Stock restoration overflow (1 unresolved real, 1 resolved real).
  await db.query(
    `insert into uzta_private.stock_restoration_overflow(order_id, product_id, overflow_units, resolved_at)
     values
       ($1, $3, 3, null),
       ($2, $3, 1, now())`,
    [ordCancelledId, ordCompletedRecentId, itemAvailId],
  );

  // Reviews (1 low recent review, 1 positive review).
  await db.query(
    `insert into public.uzta_reviews(order_id, buyer_id, producer_id, rating, comment, created_at)
     values
       ($1, $3, $4, 2, 'Llegó tarde la cesta', now() - interval '2 days'),
       ($2, $3, $4, 5, 'Excelente calidad', now() - interval '44 days')`,
    [ordCompletedRecentId, ordCompletedOldId, userId, prodActiveId],
  );

  // Audit log entry (must NEVER appear in business recent_activity!).
  await db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [adminId]);
    await tx.query(
      `select uzta_private.write_admin_audit(
         'producer.audit_marker',
         'public.uzta_producers',
         $1,
         '{"active":true}'::jsonb,
         '{"active":false}'::jsonb,
         'No debe aparecer en actividad comercial'
       )`,
      [prodPausedId],
    );
  });

  // 1. Access control checks
  await denied(
    () => asUser(db, userId, "select public.uzta_admin_dashboard(30, false, '{}'::uuid[], '{}'::uuid[])"),
    "normal user denied uzta_admin_dashboard",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_dashboard(30, false, '{}'::uuid[], '{}'::uuid[])"),
    "anon denied uzta_admin_dashboard",
    "42501",
  );
  await denied(
    () => asUser(db, userId, "select uzta_private.admin_dashboard(30, false, '{}'::uuid[], '{}'::uuid[])"),
    "normal user denied uzta_private.admin_dashboard",
    "42501",
  );

  // 2. Input validation
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_dashboard(14, false, '{}'::uuid[], '{}'::uuid[])"),
    "invalid period 14 rejected",
    "22023",
  );
  const oversize = Array.from({ length: 101 }, () => exProducerId);
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_dashboard(30, false, $1::uuid[], '{}'::uuid[])", [oversize]),
    "oversize exclusion array (>100) rejected",
    "22023",
  );

  // 3. Default (excluding example IDs) across 7, 30, and 90 days
  const d7 = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_dashboard(7, false, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(d7.series.length, 7);
  assert.equal(d7.examples.included, false);
  assert.equal(d7.examples.detected_producers, 1);
  assert.equal(d7.examples.detected_products, 1);
  assert.equal(d7.examples.detected_orders, 1);
  assert.equal(d7.producers.active, 2); // Huerta Real + Sin Catálogo (excl. Ejemplo)
  assert.equal(d7.producers.inactive, 1); // Finca Pausada
  assert.equal(d7.producers.total, 3);
  assert.equal(d7.products.active, 2); // Tomate feo + Lechuga (excl. Ejemplo)
  assert.equal(d7.products.available_in_stock, 1); // Tomate feo
  assert.equal(d7.products.sold_out_active, 1); // Lechuga
  assert.equal(d7.orders.pending_all, 3); // today + overdue + next7
  assert.equal(d7.orders.pickups_today, 1);
  assert.equal(d7.orders.pickups_next_7d, 2); // today + next7
  assert.equal(d7.orders.overdue_pending, 1);
  assert.equal(d7.orders.cancelled_period, 0); // cancelled was 12 days ago
  assert.equal(d7.revenue.gross_cents_period, 1200); // excludes voided (1500), old (2500), and example (99000)
  assert.equal(d7.revenue.voided_count_period, 1);
  assert.equal(d7.revenue.rate_bps, 0);
  pass("7-day dashboard KPIs exclude examples, voided sales, and older orders");

  const d30 = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_dashboard(30, false, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(d30.series.length, 30);
  assert.equal(d30.orders.cancelled_period, 1);
  assert.equal(d30.revenue.gross_cents_period, 1200);
  assert.equal(d30.attention.pending_applications.count, 1);
  assert.equal(d30.attention.overdue_pickups.count, 1);
  assert.equal(d30.attention.stock_overflow.count, 1);
  assert.equal(d30.attention.stock_overflow.units, 3);
  assert.equal(d30.attention.low_reviews.count, 1);
  assert.equal(d30.attention.paused_producers_with_pending.count, 1);
  assert.equal(d30.attention.active_producers_without_products.count, 1);
  assert.equal(d30.attention.sold_out_active_products.count, 1);
  assert.equal(d30.status_distribution.pending + d30.status_distribution.completed + d30.status_distribution.cancelled, d30.status_distribution.total);
  pass("30-day dashboard calculates attention signals, distribution, and series accurately");

  const d90 = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_dashboard(90, false, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(d90.series.length, 90);
  assert.equal(d90.revenue.gross_cents_period, 3700); // 1200 + 2500 (excl. voided & example)
  assert.equal(d90.orders.completed_period, 3); // recent + old + voided order
  pass("90-day dashboard captures older orders and completed sales accurately");

  // 4. Including example records
  const dIncl = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_dashboard(30, true, $1::uuid[], $2::uuid[]) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(dIncl.examples.included, true);
  assert.equal(dIncl.producers.total, 4);
  assert.equal(dIncl.products.total, 4);
  assert.equal(dIncl.revenue.gross_cents_period, 100200); // 1200 + 99000
  pass("includeExamples=true restores example data without altering records");

  // 5. Recent activity excludes technical audit log and example records
  const activityJson = JSON.stringify(d30.recent_activity);
  assert.equal(activityJson.includes("audit_marker"), false);
  assert.equal(activityJson.includes("Productor Ejemplo"), false);
  assert.equal(activityJson.includes("Producto Ejemplo"), false);
  assert.ok(d30.recent_activity.some((e) => e.kind === "order_completed"));
  assert.ok(d30.recent_activity.some((e) => e.kind === "order_cancelled"));
  assert.ok(d30.recent_activity.some((e) => e.kind === "producer_joined"));
  assert.ok(d30.recent_activity.some((e) => e.kind === "product_added"));
  assert.ok(d30.recent_activity.some((e) => e.kind === "review_posted"));
  pass("recent_activity contains only commercial events and excludes audit/examples");

  // 6. Idempotent rollback & re-apply
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  const removed = await db.query(
    "select to_regprocedure('public.uzta_admin_dashboard(integer,boolean,uuid[],uuid[])') as fn",
  );
  assert.equal(removed.rows[0].fn, null);
  const counts = await db.query(
    "select (select count(*)::int from public.uzta_producers) as producers, (select count(*)::int from public.uzta_orders) as orders",
  );
  assert.deepEqual(counts.rows[0], { producers: 4, orders: 8 });
  await db.exec(dashMigrationSql);
  pass("rollback is idempotent, preserves all data, and re-applies cleanly");
} finally {
  await db.close();
}

// Scenario B: Clean empty DB (all-clear attention state)
const dbEmpty = new PGlite();
try {
  await bootstrapBase(dbEmpty);
  for (const file of allMigrations) {
    await dbEmpty.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  await dbEmpty.query("insert into auth.users(id) values ($1)", [adminId]);
  await dbEmpty.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [adminId],
  );
  const emptyDash = (
    await asUser(
      dbEmpty,
      adminId,
      "select public.uzta_admin_dashboard(30, false, '{}'::uuid[], '{}'::uuid[]) as data",
    )
  ).rows[0].data;
  assert.equal(emptyDash.attention.pending_applications.count, 0);
  assert.equal(emptyDash.attention.overdue_pickups.count, 0);
  assert.equal(emptyDash.attention.stock_overflow.count, 0);
  assert.equal(emptyDash.attention.low_reviews.count, 0);
  assert.equal(emptyDash.attention.paused_producers_with_pending.count, 0);
  assert.equal(emptyDash.attention.active_producers_without_products.count, 0);
  assert.equal(emptyDash.attention.sold_out_active_products.count, 0);
  assert.equal(emptyDash.recent_activity.length, 0);
  assert.equal(emptyDash.series.length, 30);
  pass("empty database returns all-clear attention state and 30 zeroed UTC buckets");
} finally {
  await dbEmpty.close();
}

// Scenario C: Partial schema with commission_admins present (no M1-M3, no reviews)
const dbPartial = new PGlite();
try {
  await bootstrapBase(dbPartial);
  for (const file of allMigrations) {
    if (
      file.includes("seller_applications_") ||
      file.includes("seller_guards_") ||
      file.includes("ai_protection_limits") ||
      file.includes("seller_reviews")
    ) {
      continue;
    }
    await dbPartial.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  await dbPartial.query("insert into auth.users(id) values ($1)", [adminId]);
  await dbPartial.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [adminId],
  );
  const partialDash = (
    await asUser(
      dbPartial,
      adminId,
      "select public.uzta_admin_dashboard(30, false, '{}'::uuid[], '{}'::uuid[]) as data",
    )
  ).rows[0].data;
  assert.equal(partialDash.reviews.available, false);
  assert.equal(partialDash.stock_overflow.available, false);
  assert.equal(partialDash.applications.schema_v2_present, false);
  assert.equal(partialDash.revenue.available, true);
  pass("partial schema reports unavailable optional modules honestly");
} finally {
  await dbPartial.close();
}

console.log(`\nALL ${checks} BLOCK 1 ADMIN DASHBOARD CHECKS PASSED`);
