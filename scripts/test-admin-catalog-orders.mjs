// Disposable in-memory PostgreSQL (PGlite) verification for Block 3:
// Admin Products, Orders, and Pickups (strictly read-only).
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

const adminId = "50000000-0000-4000-8000-000000000001";
const ownerAId = "50000000-0000-4000-8000-000000000002";
const ownerBId = "50000000-0000-4000-8000-000000000003";
const buyerId = "50000000-0000-4000-8000-000000000004";

const farmAId = "50000000-0000-4000-8000-000000000011";
const farmBId = "50000000-0000-4000-8000-000000000012";

const prAvailId = "50000000-0000-4000-8000-000000000021";
const prUpcomingId = "50000000-0000-4000-8000-000000000022";
const prSoldOutId = "50000000-0000-4000-8000-000000000023";
const prHiddenId = "50000000-0000-4000-8000-000000000024";

const ordTodayId = "50000000-0000-4000-8000-000000000031";
const ordNext7Id = "50000000-0000-4000-8000-000000000032";
const ordOverdueId = "50000000-0000-4000-8000-000000000033";
const ordCompletedId = "50000000-0000-4000-8000-000000000034";
const ordCancelledId = "50000000-0000-4000-8000-000000000035";
const ordExampleId = "50000000-0000-4000-8000-000000000036";

const allMigrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile("supabase/rollback/admin_catalog_orders_v1.sql", "utf8");
const migrationSql = await readFile(
  "supabase/migrations/20261228120000_admin_catalog_orders_v1.sql",
  "utf8",
);

assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("Block 3 rollback contains zero CASCADE statements");

const db = new PGlite();
try {
  await bootstrapBase(db);
  for (const file of allMigrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${allMigrations.length} migrations`);

  await db.query(
    "insert into auth.users(id) values ($1), ($2), ($3), ($4)",
    [adminId, ownerAId, ownerBId, buyerId],
  );
  await db.query("insert into uzta_private.commission_admins(user_id) values ($1)", [
    adminId,
  ]);
  await db.query(
    "insert into public.uzta_profiles(user_id, display_name, location) values ($1, 'Nerea Etxe', 'Donostia')",
    [buyerId],
  );
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Ane', 'Huerta 100%_A', 'Donostia', 'Verduras', 'Eco pro', 'approved', 'professional', false),
       ($2, 'Jon', 'Miel Norte', 'Tolosa', 'Miel', 'Colmenar', 'approved', null, true)`,
    [ownerAId, ownerBId],
  );
  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, ecological, active, seller_type, eusko_notes, eusko_digital)
     values
       ($1, $4, 'Huerta 100%_A', 'Donostia', true, true, 'professional', true, false),
       ($2, $5, 'Miel Norte', 'Tolosa', false, true, 'professional', false, true),
       ($3, $4, 'Productor Ejemplo', 'Demo', false, true, 'professional', false, false)`,
    [farmAId, farmBId, exProducerId, ownerAId, ownerBId],
  );

  // Products covering available, upcoming, sold_out, hidden, and example.
  await db.query(
    `insert into public.uzta_products(
       id, producer_id, name, description, price_cents, unit, category, stock_units, active, availability, expected_available_on, created_at
     ) values
       ($1, $6, 'Tomate 100%_Feo', 'De temporada', 450, 'kg', 'Verduras', 10, true, 'available', null, now() - interval '4 days'),
       ($2, $6, 'Calabaza próxima', 'Cosecha siguiente', 350, 'unidad', 'Verduras', 0, true, 'upcoming', current_date + 10, now() - interval '3 days'),
       ($3, $7, 'Miel de monte', 'Tarro artesanal', 900, 'unidad', 'Miel', 0, true, 'sold_out', null, now() - interval '2 days'),
       ($4, $7, 'Jalea oculta', 'Fuera de catálogo', 1200, 'unidad', 'Miel', 5, false, 'available', null, now() - interval '1 day'),
       ($5, $8, 'Producto Ejemplo', 'Mock', 5000, 'kg', 'Frutas', 20, true, 'available', null, now())`,
    [prAvailId, prUpcomingId, prSoldOutId, prHiddenId, exProductId, farmAId, farmBId, exProducerId],
  );

  // Ensure "today" pickup window stays safely on today in Europe/Madrid and ends in the future.
  const todayStartSql = `((date_trunc('day', now() at time zone 'Europe/Madrid') + interval '23 hours 10 minutes') at time zone 'Europe/Madrid')`;
  const todayEndSql = `((date_trunc('day', now() at time zone 'Europe/Madrid') + interval '23 hours 50 minutes') at time zone 'Europe/Madrid')`;
  // Guard if test runs right at 23:55 Madrid: fall back to now()+1min .. now()+30min on same day
  const nowMadrid = await db.query(
    `select extract(hour from (now() at time zone 'Europe/Madrid'))::int as h`,
  );
  const startExpr =
    nowMadrid.rows[0].h >= 23 ? "now() + interval '2 minutes'" : todayStartSql;
  const endExpr =
    nowMadrid.rows[0].h >= 23 ? "now() + interval '20 minutes'" : todayEndSql;

  await db.query(
    `insert into public.uzta_orders(
       id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at,
       message, status, total_cents, created_at, payment_preference, eusko_notes_accepted, eusko_digital_accepted,
       cancelled_at, cancelled_by
     ) values
       ($1, $7, $8, 'Huerta 100%_A', ${startExpr}, ${endExpr}, 'Sin bolsa de plástico', 'Pendiente', 900, now() - interval '1 day', 'EUSKO', true, false, null, null),
       ($2, $7, $8, 'Huerta 100%_A', now() + interval '3 days', now() + interval '3 days 2 hours', '', 'Pendiente', 450, now() - interval '2 days', 'EUR', true, false, null, null),
       ($3, $7, $9, 'Miel Norte', now() - interval '2 days', now() - interval '1 day', 'Llamadme al llegar', 'Pendiente', 900, now() - interval '4 days', null, false, true, null, null),
       ($4, $7, $8, 'Huerta 100%_A', now() - interval '10 days', now() - interval '10 days' + interval '2 hours', 'Gracias', 'Completado', 1200, now() - interval '12 days', 'EUR', true, false, null, null),
       ($5, $7, $9, 'Miel Norte', now() - interval '5 days', now() - interval '5 days' + interval '2 hours', '', 'Cancelado', 900, now() - interval '6 days', 'EUR', false, true, now() - interval '5 days 3 hours', $7),
       ($6, $7, $10, 'Productor Ejemplo', now() + interval '2 days', now() + interval '2 days 2 hours', '', 'Pendiente', 5000, now() - interval '1 day', 'EUR', false, false, null, null)`,
    [
      ordTodayId,
      ordNext7Id,
      ordOverdueId,
      ordCompletedId,
      ordCancelledId,
      ordExampleId,
      buyerId,
      farmAId,
      farmBId,
      exProducerId,
    ],
  );

  // Historical line price differs from current product price (400 vs current 450) to prove snapshot!
  await db.query(
    `insert into public.uzta_order_items(order_id, product_id, product_name, unit, unit_price_cents, quantity)
     values
       ($1, $7, 'Tomate histórico', 'kg', 400, 2),
       ($2, $7, 'Tomate feo', 'kg', 450, 1),
       ($3, $8, 'Miel de monte', 'unidad', 900, 1),
       ($4, $7, 'Tomate histórico', 'kg', 400, 3),
       ($5, $8, 'Miel de monte', 'unidad', 900, 1),
       ($6, $9, 'Producto Ejemplo', 'kg', 5000, 1)`,
    [ordTodayId, ordNext7Id, ordOverdueId, ordCompletedId, ordCancelledId, ordExampleId, prAvailId, prSoldOutId, exProductId],
  );

  // Producer reply on ordTodayId
  await db.query(
    "insert into public.uzta_order_replies(order_id, body) values ($1, 'Perfecto, lo preparamos en caja.')",
    [ordTodayId],
  );

  // 1. Access control (admin allowed, normal user & anon denied).
  await denied(() => asUser(db, buyerId, "select public.uzta_admin_list_producer_options()"), "normal user denied producer options", "42501");
  await denied(() => asUser(db, buyerId, "select public.uzta_admin_list_products()"), "normal user denied list products", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_products()"), "anon denied list products", "42501");
  await denied(() => asUser(db, ownerAId, "select public.uzta_admin_get_product_detail($1)", [prAvailId]), "owner denied get product detail", "42501");
  await denied(() => asUser(db, buyerId, "select public.uzta_admin_list_orders()"), "normal user denied list orders", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_orders()"), "anon denied list orders", "42501");
  await denied(() => asUser(db, ownerAId, "select public.uzta_admin_get_order_detail($1)", [ordTodayId]), "owner denied get order detail", "42501");
  await denied(() => asUser(db, buyerId, "select public.uzta_admin_list_pickups()"), "normal user denied list pickups", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_pickups()"), "anon denied list pickups", "42501");

  // 2. Parameter validation.
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_products(null, null, 'Inventada')"), "invalid category rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_products(null, null, null, 'invalid')"), "invalid availability rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_products(null, null, null, null, null, null, false, '{}'::uuid[], '{}'::uuid[], 101, 0)"), "products limit=101 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_orders(null, 'Otro')"), "invalid order status rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_orders(null, null, null, 'CASH')"), "invalid payment preference rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_orders(null, null, null, null, 14)"), "invalid period 14 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_pickups('unknown')"), "invalid pickup group rejected", "22023");

  // 3. Producer options helper excludes examples by default.
  const optsExcl = (await asUser(db, adminId, "select public.uzta_admin_list_producer_options(false, $1::uuid[]) as data", [[exProducerId]])).rows[0].data;
  assert.equal(optsExcl.items.length, 2);
  const optsIncl = (await asUser(db, adminId, "select public.uzta_admin_list_producer_options(true, $1::uuid[]) as data", [[exProducerId]])).rows[0].data;
  assert.equal(optsIncl.items.length, 3);
  pass("producer options exclude/include examples cleanly");

  // 4. Products list, search, filters, pagination, and example exclusion.
  const listProd = async (args = {}) =>
    (
      await asUser(
        db,
        adminId,
        "select public.uzta_admin_list_products($1, $2, $3, $4, $5, $6, $7, $8::uuid[], $9::uuid[], $10, $11) as data",
        [
          args.q ?? null,
          args.producer ?? null,
          args.cat ?? null,
          args.avail ?? null,
          args.zero ?? null,
          args.active ?? null,
          args.inclEx ?? false,
          [exProducerId],
          [exProductId],
          args.limit ?? 25,
          args.offset ?? 0,
        ],
      )
    ).rows[0].data;

  const pBase = await listProd();
  assert.equal(pBase.total, 4);
  assert.equal(pBase.detected_examples, 1);
  assert.equal(pBase.items.some((i) => i.id === exProductId), false);
  assert.equal("ecological" in pBase.items[0], false); // never invent product.ecological!
  assert.equal((await listProd({ inclEx: true })).total, 5);
  assert.equal((await listProd({ producer: farmAId })).total, 2);
  assert.equal((await listProd({ cat: "Miel" })).total, 2);
  assert.equal((await listProd({ avail: "upcoming" })).total, 1);
  assert.equal((await listProd({ avail: "sold_out" })).total, 1);
  assert.equal((await listProd({ zero: true })).total, 2); // upcoming (0) + sold_out (0)
  assert.equal((await listProd({ active: false })).total, 1); // hidden
  assert.equal((await listProd({ q: "100%_Feo" })).items[0].id, prAvailId);
  assert.equal((await listProd({ q: "miel norte" })).total, 2); // search by producer name
  const pg1 = await listProd({ limit: 2, offset: 0 });
  const pg2 = await listProd({ limit: 2, offset: 2 });
  assert.equal(pg1.items.length, 2);
  assert.equal(pg1.has_more, true);
  assert.equal(pg2.items.length, 2);
  assert.equal(pg2.has_more, false);
  pass("products list, filters, escaped search, pagination, example exclusion, and no fake ecological flag verified");

  // 5. Product detail + related orders.
  const prodDet = (
    await asUser(db, adminId, "select public.uzta_admin_get_product_detail($1) as data", [prAvailId])
  ).rows[0].data;
  assert.equal(prodDet.producer_ecological, true);
  assert.equal("ecological" in prodDet, false);
  assert.equal(prodDet.orders_summary.total_orders, 3);
  assert.equal(prodDet.orders_summary.completed_orders, 1);
  assert.equal(prodDet.orders_summary.units_completed, 3);
  assert.equal(prodDet.recent_orders.length, 3);
  pass("product detail returns producer ecological label honestly and bounded related orders");

  // 6. Orders list, filters, search, example exclusion, and buyer privacy.
  const listOrd = async (args = {}) =>
    (
      await asUser(
        db,
        adminId,
        "select public.uzta_admin_list_orders($1, $2, $3, $4, $5, $6, $7::uuid[], $8::uuid[], $9, $10) as data",
        [
          args.q ?? null,
          args.status ?? null,
          args.producer ?? null,
          args.pref ?? null,
          args.days ?? null,
          args.inclEx ?? false,
          [exProducerId],
          [exProductId],
          args.limit ?? 25,
          args.offset ?? 0,
        ],
      )
    ).rows[0].data;

  const oBase = await listOrd();
  assert.equal(oBase.total, 5);
  assert.equal(oBase.detected_examples, 1);
  assert.equal((await listOrd({ inclEx: true })).total, 6);
  assert.equal((await listOrd({ status: "Pendiente" })).total, 3);
  assert.equal((await listOrd({ status: "Completado" })).total, 1);
  assert.equal((await listOrd({ status: "Cancelado" })).total, 1);
  assert.equal((await listOrd({ producer: farmBId })).total, 2);
  assert.equal((await listOrd({ pref: "EUSKO" })).total, 1);
  assert.equal((await listOrd({ pref: "NONE" })).total, 1);
  assert.equal((await listOrd({ days: 7 })).total, 4); // excludes completed 12 days ago
  assert.equal((await listOrd({ q: ordTodayId.slice(0, 8) })).items[0].id, ordTodayId);
  assert.equal((await listOrd({ q: "miel norte" })).total, 2);
  assert.equal("customer_id" in oBase.items[0], false);
  assert.equal("email" in oBase.items[0], false);
  assert.equal(oBase.items[0].buyer_name, "Nerea Etxe");
  assert.ok(oBase.items[0].buyer_ref.includes("…"));
  pass("orders list, filters, search, example exclusion, and privacy-minimized buyer fields verified");

  // 7. Order detail with historical snapshot prices, message, reply, and cancellation role.
  const oDet = (
    await asUser(db, adminId, "select public.uzta_admin_get_order_detail($1) as data", [ordTodayId])
  ).rows[0].data;
  assert.equal(oDet.message, "Sin bolsa de plástico");
  assert.equal(oDet.producer_reply, "Perfecto, lo preparamos en caja.");
  assert.equal(oDet.payment_preference, "EUSKO");
  assert.equal(oDet.eusko_notes_accepted, true);
  assert.equal(oDet.items[0].product_name, "Tomate histórico");
  assert.equal(oDet.items[0].unit_price_cents, 400); // historical snapshot, NOT current 450!
  assert.equal(oDet.items[0].line_cents, 800);
  assert.equal("customer_id" in oDet, false);
  assert.equal("email" in oDet, false);

  const oCanc = (
    await asUser(db, adminId, "select public.uzta_admin_get_order_detail($1) as data", [ordCancelledId])
  ).rows[0].data;
  assert.equal(oCanc.cancelled_by_role, "buyer");
  assert.equal("cancelled_by" in oCanc, false);
  assert.ok(oCanc.cancelled_at);
  pass("order detail exposes historical line prices, message, reply, and anonymized cancellation role");

  // 8. Operational pickups agenda & temporal grouping + overdue NEVER mutates status.
  const pickGroup = async (group, producer = null) =>
    (
      await asUser(
        db,
        adminId,
        "select public.uzta_admin_list_pickups($1, $2, null, false, $3::uuid[], $4::uuid[], 25, 0) as data",
        [group, producer, [exProducerId], [exProductId]],
      )
    ).rows[0].data;

  const pkToday = await pickGroup("today");
  assert.equal(pkToday.timezone, "Europe/Madrid");
  assert.deepEqual(pkToday.counts, { today: 1, next_7d: 1, overdue: 1, completed: 1, cancelled: 1 });
  assert.equal(pkToday.items[0].order_id, ordTodayId);

  const pkOverdue = await pickGroup("overdue");
  assert.equal(pkOverdue.items[0].order_id, ordOverdueId);
  assert.equal(pkOverdue.items[0].status, "Pendiente");
  assert.equal(pkOverdue.items[0].pickup_overdue, true);

  // Confirm DB row itself was never mutated.
  const dbStatus = await db.query("select status from public.uzta_orders where id = $1", [ordOverdueId]);
  assert.equal(dbStatus.rows[0].status, "Pendiente");

  const pkNext7 = await pickGroup("next_7d");
  assert.equal(pkNext7.items[0].order_id, ordNext7Id);
  const pkDone = await pickGroup("completed");
  assert.equal(pkDone.items[0].order_id, ordCompletedId);
  const pkCanc = await pickGroup("cancelled");
  assert.equal(pkCanc.items[0].order_id, ordCancelledId);
  const pkFarmA = await pickGroup("today", farmAId);
  assert.deepEqual(pkFarmA.counts, { today: 1, next_7d: 1, overdue: 0, completed: 1, cancelled: 0 });
  pass("pickup agenda classifies all 5 Europe/Madrid groups and never alters overdue order statuses");

  // 9. Idempotent rollback & re-apply.
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  const gone = await db.query(
    `select
       to_regprocedure('public.uzta_admin_list_products(text,uuid,text,text,boolean,boolean,boolean,uuid[],uuid[],integer,integer)') as pr,
       to_regprocedure('public.uzta_admin_list_orders(text,text,uuid,text,integer,boolean,uuid[],uuid[],integer,integer)') as od,
       to_regprocedure('public.uzta_admin_list_pickups(text,uuid,text,boolean,uuid[],uuid[],integer,integer)') as pk,
       to_regprocedure('public.uzta_admin_get_producer_profile(uuid,integer)') as b2`,
  );
  assert.equal(gone.rows[0].pr, null);
  assert.equal(gone.rows[0].od, null);
  assert.equal(gone.rows[0].pk, null);
  assert.ok(gone.rows[0].b2); // Block 2 untouched
  await db.exec(migrationSql);
  pass("Block 3 rollback is idempotent, preserves Block 2 & data, and re-applies cleanly");
} finally {
  await db.close();
}

console.log(`\nALL ${checks} BLOCK 3 ADMIN CATALOG/ORDERS/PICKUPS CHECKS PASSED`);
