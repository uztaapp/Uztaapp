// Disposable in-memory PostgreSQL (PGlite) verification for Block 2: Admin Producers v2 & Profile.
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

const adminId = "40000000-0000-4000-8000-000000000001";
const ownerProId = "40000000-0000-4000-8000-000000000002";
const ownerPrivId = "40000000-0000-4000-8000-000000000003";
const ownerPausedId = "40000000-0000-4000-8000-000000000004";
const buyerId = "40000000-0000-4000-8000-000000000005";

const farmProId = "40000000-0000-4000-8000-000000000011";
const farmPrivId = "40000000-0000-4000-8000-000000000012";
const farmPausedId = "40000000-0000-4000-8000-000000000013";

const prodAvailId = "40000000-0000-4000-8000-000000000021";
const prodSoldOutId = "40000000-0000-4000-8000-000000000022";
const prodHiddenId = "40000000-0000-4000-8000-000000000023";
const prodPrivHiddenId = "40000000-0000-4000-8000-000000000024";

const ordCompletedA = "40000000-0000-4000-8000-000000000031";
const ordCompletedB = "40000000-0000-4000-8000-000000000032";
const ordVoided = "40000000-0000-4000-8000-000000000033";
const ordPendingOverdue = "40000000-0000-4000-8000-000000000034";
const ordPendingUpcoming = "40000000-0000-4000-8000-000000000035";
const ordCancelled = "40000000-0000-4000-8000-000000000036";
const ordExample = "40000000-0000-4000-8000-000000000037";

const allMigrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile("supabase/rollback/admin_producers_v2.sql", "utf8");
const migrationSql = await readFile(
  "supabase/migrations/20261228110000_admin_producers_v2.sql",
  "utf8",
);

assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("Block 2 rollback contains zero CASCADE statements");

// Scenario A: Full schema
const db = new PGlite();
try {
  await bootstrapBase(db);
  for (const file of allMigrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${allMigrations.length} migrations`);

  await db.query(
    "insert into auth.users(id) values ($1), ($2), ($3), ($4), ($5)",
    [adminId, ownerProId, ownerPrivId, ownerPausedId, buyerId],
  );
  await db.query("insert into uzta_private.commission_admins(user_id) values ($1)", [
    adminId,
  ]);

  // Approved applications matching each producer's seller_type (guard triggers).
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Ane', 'Huerta 100%_A', 'Donostia', 'Verduras', 'Huerta profesional ecológica', 'approved', 'professional', false),
       ($2, 'Jon', 'Manzanas Casero', 'Tolosa', 'Frutas', 'Venta particular', 'approved', 'private', false),
       ($3, 'Maite', 'Quesería Norte', 'Irun', 'Lácteos', 'Queso artesanal pausado', 'approved', null, true)`,
    [ownerProId, ownerPrivId, ownerPausedId],
  );

  await db.query(
    `insert into public.uzta_producers(
       id, owner_id, name, location, description, ecological, active, seller_type,
       eusko_notes, eusko_digital, opening_hours, created_at
     ) values
       ($1, $5, 'Huerta 100%_A', 'Donostia', 'Cultivo local certificado', true, true, 'professional', true, false, '[{"day":1,"start":"09:00","end":"11:00"}]'::jsonb, now() - interval '10 days'),
       ($2, $6, 'Manzanas Casero', 'Tolosa', 'Excedentes del caserío', false, true, 'private', false, false, '[]'::jsonb, now() - interval '20 days'),
       ($3, $7, 'Quesería Norte', 'Irun', 'Actualmente de pausa', true, false, 'professional', false, true, '[]'::jsonb, now() - interval '30 days'),
       ($4, $5, 'Productor Ejemplo', 'Demo', 'Ejemplo del mockup', false, true, 'professional', false, false, '[]'::jsonb, now() - interval '5 days')`,
    [farmProId, farmPrivId, farmPausedId, exProducerId, ownerProId, ownerPrivId, ownerPausedId],
  );

  // Products:
  // - farmPro: 1 available, 1 sold_out active, 1 hidden -> active=2, total=3
  // - farmPriv: 1 hidden only -> active=0, total=1 (counts as "Sin productos" publicados)
  // - farmPaused: 0 products
  await db.query(
    `insert into public.uzta_products(id, producer_id, name, price_cents, unit, category, stock_units, active, availability, created_at)
     values
       ($1, $5, 'Tomate feo', 400, 'kg', 'Verduras', 15, true, 'available', now() - interval '8 days'),
       ($2, $5, 'Pimiento verde', 300, 'kg', 'Verduras', 0, true, 'sold_out', now() - interval '7 days'),
       ($3, $5, 'Acelga oculta', 250, 'unidad', 'Verduras', 6, false, 'available', now() - interval '6 days'),
       ($4, $6, 'Manzana oculta', 200, 'kg', 'Frutas', 10, false, 'available', now() - interval '5 days')`,
    [prodAvailId, prodSoldOutId, prodHiddenId, prodPrivHiddenId, farmProId, farmPrivId],
  );

  // Orders:
  // - farmPro: 2 valid completed (1200 + 800 = 2000), 1 voided completed (1500), 1 overdue pending, 1 upcoming pending, 1 cancelled
  // - example producer: 1 completed (99000)
  await db.query(
    `insert into public.uzta_orders(
       id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at,
       status, total_cents, created_at, cancelled_at, cancelled_by
     ) values
       ($1, $8, $9, 'Huerta 100%_A', now() - interval '4 days', now() - interval '3 days', 'Completado', 1200, now() - interval '4 days', null, null),
       ($2, $8, $9, 'Huerta 100%_A', now() - interval '2 days', now() - interval '1 day', 'Completado', 800, now() - interval '2 days', null, null),
       ($3, $8, $9, 'Huerta 100%_A', now() - interval '5 days', now() - interval '4 days', 'Completado', 1500, now() - interval '5 days', null, null),
       ($4, $8, $9, 'Huerta 100%_A', now() - interval '3 days', now() - interval '2 days', 'Pendiente', 500, now() - interval '3 days', null, null),
       ($5, $8, $9, 'Huerta 100%_A', now() + interval '2 days', now() + interval '2 days 2 hours', 'Pendiente', 700, now() - interval '1 day', null, null),
       ($6, $8, $9, 'Huerta 100%_A', now() - interval '6 days', now() - interval '5 days', 'Cancelado', 400, now() - interval '7 days', now() - interval '6 days', $8),
       ($7, $8, $10, 'Productor Ejemplo', now() - interval '1 day', now() - interval '12 hours', 'Completado', 99000, now() - interval '1 day', null, null)`,
    [
      ordCompletedA,
      ordCompletedB,
      ordVoided,
      ordPendingOverdue,
      ordPendingUpcoming,
      ordCancelled,
      ordExample,
      buyerId,
      farmProId,
      exProducerId,
    ],
  );

  // Void one sale so gross excludes 1500.
  await db.query(
    `insert into public.uzta_commission_events(id, sale_id, kind, amount_cents, reference, actor_id)
     select gen_random_uuid(), s.id, 'void', 0, 'Anulación prueba', $2
     from public.uzta_sales s where s.order_id = $1`,
    [ordVoided, adminId],
  );

  // Manual future pickup slot for farmPro.
  await db.query(
    `insert into public.uzta_pickup_slots(id, producer_id, starts_at, ends_at, active, opening_hours_generated)
     values (gen_random_uuid(), $1, now() + interval '4 days', now() + interval '4 days 2 hours', true, false)`,
    [farmProId],
  );

  // Reviews for farmPro (ratings 5 and 3 -> avg 4.00); zero reviews for farmPriv / farmPaused.
  await db.query(
    `insert into public.uzta_reviews(order_id, buyer_id, producer_id, rating, comment, comment_hidden, created_at)
     values
       ($1, $3, $4, 5, 'Producto fresquísimo', false, now() - interval '2 days'),
       ($2, $3, $4, 3, 'Comentario moderado', true, now() - interval '1 day')`,
    [ordCompletedA, ordCompletedB, buyerId, farmProId],
  );

  // Admin audit entry (MUST NEVER appear in profile recent_activity).
  await db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [adminId]);
    await tx.query(
      `select uzta_private.write_admin_audit(
         'producer.audit_secret_marker',
         'public.uzta_producers',
         $1,
         '{"active":true}'::jsonb,
         '{"active":false}'::jsonb,
         'No debe aparecer en ficha comercial'
       )`,
      [farmProId],
    );
  });

  // 1. Access control (admin allowed, normal user & anon denied).
  await denied(
    () => asUser(db, buyerId, "select public.uzta_admin_list_producers_v2()"),
    "normal user denied uzta_admin_list_producers_v2",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_list_producers_v2()"),
    "anon denied uzta_admin_list_producers_v2",
    "42501",
  );
  await denied(
    () => asUser(db, ownerProId, "select public.uzta_admin_get_producer_profile($1, 90)", [farmProId]),
    "producer owner denied uzta_admin_get_producer_profile",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_get_producer_profile($1, 90)", [farmProId]),
    "anon denied uzta_admin_get_producer_profile",
    "42501",
  );
  await denied(
    () => asUser(db, buyerId, "select uzta_private.admin_get_producer_profile($1, 90)", [farmProId]),
    "normal user denied uzta_private.admin_get_producer_profile",
    "42501",
  );

  // 2. Parameter validation.
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers_v2(null, null, null, null, null, false, '{}'::uuid[], 0, 0)"),
    "limit=0 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers_v2(null, null, null, null, null, false, '{}'::uuid[], 101, 0)"),
    "limit=101 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers_v2(null, null, null, null, null, false, '{}'::uuid[], 25, -1)"),
    "offset=-1 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers_v2(null, null, 'invalid', null, null, false, '{}'::uuid[], 25, 0)"),
    "invalid seller_type rejected",
    "22023",
  );
  const oversize = Array.from({ length: 101 }, () => exProducerId);
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers_v2(null, null, null, null, null, false, $1::uuid[], 25, 0)", [oversize]),
    "oversize exclusion array (>100) rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_get_producer_profile($1, 14)", [farmProId]),
    "invalid profile period 14 rejected",
    "22023",
  );

  // 3. Default listing excludes examples and enriches commercial metrics.
  const baseList = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_producers_v2(null, null, null, null, null, false, $1::uuid[], 25, 0) as data",
      [[exProducerId]],
    )
  ).rows[0].data;
  assert.equal(baseList.total, 3);
  assert.equal(baseList.detected_examples, 1);
  assert.equal(baseList.examples_included, false);
  assert.equal(baseList.items.some((i) => i.id === exProducerId), false);
  const proRow = baseList.items.find((i) => i.id === farmProId);
  assert.equal(proRow.seller_type, "professional");
  assert.equal(proRow.application_status, "approved");
  assert.equal(proRow.products_active, 2);
  assert.equal(proRow.products_total, 3);
  assert.equal(proRow.orders_total, 6);
  assert.equal(proRow.orders_pending, 2);
  assert.equal(proRow.orders_completed, 3);
  assert.equal(proRow.orders_cancelled, 1);
  assert.equal(proRow.gross_cents, 2000); // 1200 + 800 (excludes voided 1500)
  assert.equal(Number(proRow.rating_avg), 4);
  assert.equal(proRow.rating_count, 2);
  const privRow = baseList.items.find((i) => i.id === farmPrivId);
  assert.equal(privRow.rating_avg, null);
  assert.equal(privRow.rating_count, 0);
  pass("default directory excludes examples and computes products, orders, sales (excl. voided), and ratings");

  // 4. Include examples toggle.
  const withExamples = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_producers_v2(null, null, null, null, null, true, $1::uuid[], 25, 0) as data",
      [[exProducerId]],
    )
  ).rows[0].data;
  assert.equal(withExamples.total, 4);
  assert.equal(withExamples.examples_included, true);
  assert.equal(withExamples.items.find((i) => i.id === exProducerId).is_example, true);
  pass("includeExamples=true restores example producer tagged with is_example=true");

  // 5. All filters + escaped search by name and locality.
  const listBy = async (args) =>
    (
      await asUser(
        db,
        adminId,
        "select public.uzta_admin_list_producers_v2($1, $2, $3, $4, $5, false, $6::uuid[], $7, $8) as data",
        [args.q ?? null, args.active ?? null, args.type ?? null, args.eco ?? null, args.hasProd ?? null, [exProducerId], args.limit ?? 25, args.offset ?? 0],
      )
    ).rows[0].data;

  assert.equal((await listBy({ active: true })).total, 2);
  assert.equal((await listBy({ active: false })).total, 1);
  assert.equal((await listBy({ type: "professional" })).total, 2);
  assert.equal((await listBy({ type: "private" })).total, 1);
  assert.equal((await listBy({ eco: true })).total, 2);
  assert.equal((await listBy({ hasProd: true })).total, 1); // only farmPro has active products
  assert.equal((await listBy({ hasProd: false })).total, 2); // farmPriv (only hidden) + farmPaused
  assert.equal((await listBy({ q: "100%_A" })).items[0].id, farmProId);
  assert.equal((await listBy({ q: "100%X" })).total, 0);
  assert.equal((await listBy({ q: "tolosa" })).items[0].id, farmPrivId);
  assert.equal((await listBy({ q: "irun" })).items[0].id, farmPausedId);
  pass("all 7 filters and escaped name/locality search return exact matches");

  // 6. Real pagination.
  const pg1 = await listBy({ limit: 2, offset: 0 });
  const pg2 = await listBy({ limit: 2, offset: 2 });
  assert.equal(pg1.items.length, 2);
  assert.equal(pg1.total, 3);
  assert.equal(pg1.has_more, true);
  assert.equal(pg2.items.length, 1);
  assert.equal(pg2.has_more, false);
  assert.equal(pg1.items[0].id !== pg2.items[0].id, true);
  pass("pagination returns accurate slices, totals, and has_more flags");

  // 7. Full producer profile (with data + reviews + business-only recent activity).
  const profilePro = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_get_producer_profile($1, 30) as data",
      [farmProId],
    )
  ).rows[0].data;
  assert.equal(profilePro.name, "Huerta 100%_A");
  assert.equal(profilePro.ecological, true);
  assert.equal(profilePro.eusko_notes, true);
  assert.equal("email" in profilePro, false);
  assert.equal(profilePro.products.active, 2);
  assert.equal(profilePro.products.available_in_stock, 1);
  assert.equal(profilePro.products.sold_out_active, 1);
  assert.equal(profilePro.products.hidden, 1);
  assert.equal(profilePro.products.items.length, 3);
  assert.equal(profilePro.orders.pending, 2);
  assert.equal(profilePro.orders.overdue_pending, 1);
  assert.equal(profilePro.orders.upcoming_pending, 1);
  assert.equal(profilePro.orders.completed, 3);
  assert.equal(profilePro.orders.cancelled, 1);
  assert.equal(profilePro.orders.items.length, 6);
  assert.equal(profilePro.pickups.items.length, 2);
  assert.equal(profilePro.pickups.items.some((p) => p.overdue === true), true);
  assert.equal(profilePro.pickups.active_manual_upcoming, 1);
  assert.ok(profilePro.pickups.active_generated_upcoming > 0);
  assert.equal(profilePro.revenue.gross_cents_all, 2000);
  assert.equal(profilePro.revenue.voided_count_all, 1);
  assert.equal(profilePro.revenue.series.length, 30);
  assert.equal(profilePro.reviews.available, true);
  assert.equal(Number(profilePro.reviews.average), 4);
  assert.equal(profilePro.reviews.total, 2);
  assert.deepEqual(profilePro.reviews.distribution, { s1: 0, s2: 0, s3: 1, s4: 0, s5: 1 });
  assert.equal(profilePro.reviews.items.length, 2);
  assert.equal("buyer_id" in profilePro.reviews.items[0], false);
  const actJson = JSON.stringify(profilePro.recent_activity);
  assert.equal(actJson.includes("audit_secret_marker"), false);
  assert.ok(profilePro.recent_activity.some((e) => e.kind === "product_added"));
  assert.ok(profilePro.recent_activity.some((e) => e.kind === "order_completed"));
  assert.ok(profilePro.recent_activity.some((e) => e.kind === "review_posted"));
  pass("producer profile returns bounded cross-entity data, 30-day series, star distribution, no PII/audit leaks");

  // 8. Zero-review producer profile & 90-day series.
  const profilePriv = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_get_producer_profile($1, 90) as data",
      [farmPrivId],
    )
  ).rows[0].data;
  assert.equal(profilePriv.revenue.series.length, 90);
  assert.equal(profilePriv.revenue.gross_cents_all, 0);
  assert.equal(profilePriv.reviews.available, true);
  assert.equal(profilePriv.reviews.average, null);
  assert.equal(profilePriv.reviews.total, 0);
  assert.equal(profilePriv.reviews.items.length, 0);
  pass("producer without reviews or sales returns null average, zero counts, and 90 zeroed buckets");

  // 9. Pause & reactivate via Phase B audited RPC preserves orders/sales/products/stock.
  const paused = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_set_producer_active($1, false, 'Revisión temporal de ficha') as data",
      [farmProId],
    )
  ).rows[0].data;
  assert.equal(paused.active, false);
  assert.equal(paused.pending_orders_untouched, 2);
  await asUser(
    db,
    adminId,
    "select public.uzta_admin_set_producer_active($1, true, 'Reapertura tras verificación') as data",
    [farmProId],
  );
  const afterToggle = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_get_producer_profile($1, 30) as data",
      [farmProId],
    )
  ).rows[0].data;
  assert.equal(afterToggle.active, true);
  assert.equal(afterToggle.orders.pending, 2);
  assert.equal(afterToggle.revenue.gross_cents_all, 2000);
  assert.equal(afterToggle.products.total, 3);
  const auditRows = await db.query(
    "select action, reason from uzta_private.admin_audit_log where target_id = $1 and action in ('producer.deactivate', 'producer.activate') order by created_at asc",
    [farmProId],
  );
  assert.equal(auditRows.rows.length, 2);
  assert.equal(auditRows.rows[0].action, "producer.deactivate");
  assert.equal(auditRows.rows[1].action, "producer.activate");
  pass("pause and reactivate preserve orders, sales, and products with atomic audit entries");

  // 10. Idempotent rollback preserves data and re-applies cleanly.
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  const gone = await db.query(
    `select
       to_regprocedure('public.uzta_admin_list_producers_v2(text,boolean,text,boolean,boolean,boolean,uuid[],integer,integer)') as l2,
       to_regprocedure('public.uzta_admin_get_producer_profile(uuid,integer)') as pf,
       to_regprocedure('public.uzta_admin_set_producer_active(uuid,boolean,text)') as set_act`,
  );
  assert.equal(gone.rows[0].l2, null);
  assert.equal(gone.rows[0].pf, null);
  assert.ok(gone.rows[0].set_act); // Phase B untouched
  await db.exec(migrationSql);
  pass("Block 2 rollback is idempotent, keeps Phase B RPC intact, and re-applies cleanly");
} finally {
  await db.close();
}

// Scenario B: Partial schema without reviews/applications v2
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
  await dbPartial.query("insert into uzta_private.commission_admins(user_id) values ($1)", [
    adminId,
  ]);
  await dbPartial.query(
    "insert into public.uzta_producers(id, owner_id, name, location, active) values ($1, $2, 'Finca Parcial', 'Orio', true)",
    [farmProId, adminId],
  );
  const pList = (
    await asUser(
      dbPartial,
      adminId,
      "select public.uzta_admin_list_producers_v2() as data",
    )
  ).rows[0].data;
  assert.equal(pList.reviews_available, false);
  assert.equal(pList.total, 1);
  const pProf = (
    await asUser(
      dbPartial,
      adminId,
      "select public.uzta_admin_get_producer_profile($1, 30) as data",
      [farmProId],
    )
  ).rows[0].data;
  assert.equal(pProf.reviews.available, false);
  assert.equal(pProf.revenue.available, true);
  pass("partial schema without reviews reports reviews.available=false cleanly");
} finally {
  await dbPartial.close();
}

console.log(`\nALL ${checks} BLOCK 2 ADMIN PRODUCERS V2 CHECKS PASSED`);
