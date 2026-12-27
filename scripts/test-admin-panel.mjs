// Disposable in-memory PostgreSQL (PGlite) verification for Phase A: Admin Panel Core.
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
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [
      user,
    ]);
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
  return sql
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
}

const adminId = "20000000-0000-4000-8000-000000000001";
const userId = "20000000-0000-4000-8000-000000000002";
const producerActiveId = "20000000-0000-4000-8000-000000000011";
const producerInactiveId = "20000000-0000-4000-8000-000000000012";
const prodActiveId = "20000000-0000-4000-8000-000000000021";
const prodInactiveId = "20000000-0000-4000-8000-000000000022";
const orderPendingId = "20000000-0000-4000-8000-000000000031";
const orderCompletedId = "20000000-0000-4000-8000-000000000032";
const orderCancelledId = "20000000-0000-4000-8000-000000000033";

const allMigrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile("supabase/rollback/admin_panel_core.sql", "utf8");
const coreMigrationSql = await readFile(
  "supabase/migrations/20261227150000_admin_panel_core.sql",
  "utf8",
);

// 0. Static rollback check: no CASCADE in SQL statements.
assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("rollback contains zero CASCADE statements");

// ---------------------------------------------------------------------------
// Scenario A: Full schema (all migrations applied)
// ---------------------------------------------------------------------------
const db = new PGlite();
try {
  await bootstrapBase(db);
  for (const file of allMigrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${allMigrations.length} migrations`);

  await db.query("insert into auth.users(id) values ($1), ($2)", [
    adminId,
    userId,
  ]);
  await db.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [adminId],
  );

  // Seed representative data directly as owner.
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Ana', 'Huerta Norte', 'Irun', 'Verdura', 'Huerta local', 'pending', 'professional', false),
       ($2, 'Admin', 'Finca Activa', 'Donostia', 'Verdura', 'Huerta de prueba', 'approved', null, true)`,
    [userId, adminId],
  );
  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, active)
     values
       ($1, $3, 'Finca Activa', 'Donostia', true),
       ($2, $3, 'Finca Pausada', 'Tolosa', false)`,
    [producerActiveId, producerInactiveId, adminId],
  );
  await db.query(
    `insert into public.uzta_products(id, producer_id, name, price_cents, unit, category, stock_units, active)
     values
       ($1, $3, 'Tomate', 350, 'kg', 'Verduras', 10, true),
       ($2, $3, 'Pimiento', 400, 'kg', 'Verduras', 5, false)`,
    [prodActiveId, prodInactiveId, producerActiveId],
  );
  await db.query(
    `insert into public.uzta_orders(
       id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at,
       status, total_cents, cancelled_at, cancelled_by
     ) values
       ($1, $4, $5, 'Finca Activa', now() + interval '1 day', now() + interval '1 day 2 hours', 'Pendiente', 350, null, null),
       ($2, $4, $5, 'Finca Activa', now() - interval '2 days', now() - interval '2 days' + interval '2 hours', 'Completado', 700, null, null),
       ($3, $4, $5, 'Finca Activa', now() + interval '2 days', now() + interval '2 days 2 hours', 'Cancelado', 350, now(), $4)`,
    [orderPendingId, orderCompletedId, orderCancelledId, userId, producerActiveId],
  );
  await db.query(
    `insert into uzta_private.stock_restoration_overflow(order_id, product_id, overflow_units, resolved_at)
     values
       ($1, $3, 4, null),
       ($2, $3, 2, now())`,
    [orderPendingId, orderCompletedId, prodActiveId],
  );
  await db.query(
    `insert into uzta_private.ai_daily_usage(feature, usage_day, count)
     values ('identify_product', (now() at time zone 'UTC')::date, 7)`,
  );

  // 1. Authorization tests (admin vs normal user vs anon).
  const adminAccess = await asUser(db, adminId, "select public.uzta_commission_access() as ok");
  assert.equal(adminAccess.rows[0].ok, true);
  pass("admin verified by uzta_commission_access()");

  const userAccess = await asUser(db, userId, "select public.uzta_commission_access() as ok");
  assert.equal(userAccess.rows[0].ok, false);
  pass("normal user rejected by uzta_commission_access()");

  await denied(
    () => asAnon(db, "select public.uzta_commission_access()"),
    "anon denied uzta_commission_access()",
    "42501",
  );

  // 2. Isolation tests: non-admin & anon blocked from overview, audit log, and private internals.
  await denied(
    () => asUser(db, userId, "select public.uzta_admin_overview()"),
    "normal user denied uzta_admin_overview()",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_overview()"),
    "anon denied uzta_admin_overview()",
    "42501",
  );
  await denied(
    () => asUser(db, userId, "select public.uzta_admin_list_audit_log()"),
    "normal user denied uzta_admin_list_audit_log()",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_list_audit_log()"),
    "anon denied uzta_admin_list_audit_log()",
    "42501",
  );
  await denied(
    () => asUser(db, adminId, "select * from uzta_private.admin_audit_log"),
    "even admin denied direct SELECT on uzta_private.admin_audit_log",
    "42501",
  );
  await denied(
    () =>
      asUser(
        db,
        adminId,
        "insert into uzta_private.admin_audit_log(actor_id, action, target_table, target_id) values ($1, 'fake.event', 'public.uzta_producers', 'x')",
        [adminId],
      ),
    "even admin denied direct INSERT on uzta_private.admin_audit_log",
    "42501",
  );
  await denied(
    () =>
      asUser(
        db,
        adminId,
        "select uzta_private.write_admin_audit('fake.event', 'public.uzta_producers', 'x')",
      ),
    "direct EXECUTE on uzta_private.write_admin_audit denied to authenticated",
    "42501",
  );
  await denied(
    () =>
      asUser(
        db,
        adminId,
        "select uzta_private.sanitize_audit_state('{\"a\":1}'::jsonb)",
      ),
    "direct EXECUTE on uzta_private.sanitize_audit_state denied to authenticated",
    "42501",
  );

  // 3. Real aggregated overview metrics.
  const overviewRes = await asUser(db, adminId, "select public.uzta_admin_overview() as data");
  const ov = overviewRes.rows[0].data;
  assert.equal(ov.applications.available, true);
  assert.equal(ov.applications.pending, 1);
  assert.equal(ov.producers.active, 1);
  assert.equal(ov.producers.inactive, 1);
  assert.equal(ov.products.active, 1);
  assert.equal(ov.products.inactive, 1);
  assert.equal(ov.orders.pending, 1);
  assert.equal(ov.orders.completed, 1);
  assert.equal(ov.orders.cancelled, 1);
  assert.equal(ov.stock_overflow.available, true);
  assert.equal(ov.stock_overflow.unresolved, 1);
  assert.equal(ov.stock_overflow.total, 2);
  assert.equal(ov.ai_usage.available, true);
  const idUsage = ov.ai_usage.features.find((f) => f.feature === "identify_product");
  assert.equal(idUsage.used, 7);
  assert.equal(idUsage.daily_limit, 100);
  assert.equal(ov.markets.available, false);
  assert.equal(ov.markets.reason, "disabled_by_config");
  pass("admin overview returns exact real counts and keeps markets disabled");

  // 4. Audit writer sanitization + actor binding (tested via controlled admin transaction).
  const writtenId = await db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [adminId]);
    const res = await tx.query(
      `select uzta_private.write_admin_audit(
         'producer.deactivate',
         'public.uzta_producers',
         $1,
         $2::jsonb,
         $3::jsonb,
         'Revisión temporal'
       ) as id`,
      [
        producerActiveId,
        JSON.stringify({
          active: true,
          email: "secret@example.com",
          password: "hidden",
          nested: { token: "abc", keep: "ok" },
          items: [{ phone: "600000000", label: "keep-item" }],
        }),
        JSON.stringify({ active: false, api_key: "sk-fake", contact_email: "x@y.z" }),
      ],
    );
    return res.rows[0].id;
  });
  assert.ok(writtenId);

  const firstPage = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_audit_log('producer.deactivate', 'public.uzta_producers', null, null, 25, 0) as data",
  );
  const auditRow = firstPage.rows[0].data.items[0];
  assert.equal(auditRow.actor_id, adminId);
  assert.equal("email" in auditRow.before_state, false);
  assert.equal("password" in auditRow.before_state, false);
  assert.equal("token" in auditRow.before_state.nested, false);
  assert.equal(auditRow.before_state.nested.keep, "ok");
  assert.equal("phone" in auditRow.before_state.items[0], false);
  assert.equal(auditRow.before_state.items[0].label, "keep-item");
  assert.equal("api_key" in auditRow.after_state, false);
  assert.equal("contact_email" in auditRow.after_state, false);
  assert.equal(auditRow.after_state.active, false);
  pass("audit writer binds actor_id to auth.uid() and strips secrets/PII recursively");

  // 5. Append-only enforcement (even as table owner!).
  await denied(
    () =>
      db.query(
        "update uzta_private.admin_audit_log set reason = 'tampered' where id = $1",
        [writtenId],
      ),
    "UPDATE on admin_audit_log blocked by append-only trigger",
    "42501",
  );
  await denied(
    () =>
      db.query("delete from uzta_private.admin_audit_log where id = $1", [
        writtenId,
      ]),
    "DELETE on admin_audit_log blocked by append-only trigger",
    "42501",
  );
  await denied(
    () => db.exec("truncate uzta_private.admin_audit_log"),
    "TRUNCATE on admin_audit_log blocked by append-only trigger",
    "42501",
  );

  // 6. Pagination & strict limits (insert 105 rows total, verify max 100 and offset/filter).
  await db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [adminId]);
    for (let i = 0; i < 104; i++) {
      await tx.query(
        `select uzta_private.write_admin_audit(
           $1, 'public.uzta_products', $2, null, '{"active":false}'::jsonb, 'Prueba'
         )`,
        [i % 2 === 0 ? "product.hide" : "product.show", `prod-${i}`],
      );
    }
  });

  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_audit_log(null, null, null, null, 0, 0)"),
    "limit=0 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_audit_log(null, null, null, null, 101, 0)"),
    "limit=101 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_audit_log(null, null, null, null, 10, -1)"),
    "offset=-1 rejected",
    "22023",
  );
  await denied(
    () =>
      asUser(
        db,
        adminId,
        "select public.uzta_admin_list_audit_log(null, null, '2026-12-30T00:00:00Z', '2026-12-01T00:00:00Z', 10, 0)",
      ),
    "inverted date range rejected",
    "22023",
  );

  const page100 = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_audit_log(null, null, null, null, 100, 0) as data",
  );
  assert.equal(page100.rows[0].data.items.length, 100);
  assert.equal(page100.rows[0].data.total, 105);
  assert.equal(page100.rows[0].data.has_more, true);

  const page2 = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_audit_log(null, null, null, null, 100, 100) as data",
  );
  assert.equal(page2.rows[0].data.items.length, 5);
  assert.equal(page2.rows[0].data.has_more, false);

  const filtered = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_audit_log('product.hide', null, null, null, 100, 0) as data",
  );
  assert.equal(filtered.rows[0].data.total, 52);
  pass("pagination max=100, offset, has_more, and filters enforced accurately");

  // 7. Rollback test: removes only Phase A objects, preserves all UZTA data, idempotent, re-applicable.
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  const checkRemoved = await db.query(
    `select
       to_regclass('uzta_private.admin_audit_log') as tbl,
       to_regprocedure('public.uzta_admin_overview()') as ov,
       to_regprocedure('public.uzta_admin_list_audit_log(text,text,timestamptz,timestamptz,integer,integer)') as lst`,
  );
  assert.equal(checkRemoved.rows[0].tbl, null);
  assert.equal(checkRemoved.rows[0].ov, null);
  assert.equal(checkRemoved.rows[0].lst, null);

  const preserved = await db.query(
    `select
       (select count(*)::int from public.uzta_producers) as producers,
       (select count(*)::int from public.uzta_products) as products,
       (select count(*)::int from public.uzta_orders) as orders,
       (select count(*)::int from uzta_private.commission_admins) as admins`,
  );
  assert.deepEqual(preserved.rows[0], {
    producers: 2,
    products: 2,
    orders: 3,
    admins: 1,
  });

  await db.exec(coreMigrationSql);
  pass("rollback is idempotent, preserves all UZTA data, and migration re-applies cleanly");
} finally {
  await db.close();
}

// ---------------------------------------------------------------------------
// Scenario B: Without M1-M3 and without Phase 11 (honest missing-schema flags)
// ---------------------------------------------------------------------------
const dbPartial = new PGlite();
try {
  await bootstrapBase(dbPartial);
  for (const file of allMigrations) {
    if (
      file.includes("seller_applications_") ||
      file.includes("seller_guards_") ||
      file.includes("ai_protection_limits")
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
  const partialRes = await asUser(
    dbPartial,
    adminId,
    "select public.uzta_admin_overview() as data",
  );
  const pov = partialRes.rows[0].data;
  assert.equal(pov.stock_overflow.available, false);
  assert.equal(pov.stock_overflow.reason, "missing_table");
  assert.equal(pov.ai_usage.available, false);
  assert.equal(pov.ai_usage.reason, "missing_table");
  assert.equal(pov.applications.available, true);
  assert.equal(pov.applications.schema_v2_present, false);
  pass("partial schema reports unavailable modules instead of fake zeros");
} finally {
  await dbPartial.close();
}

console.log(`\nALL ${checks} PHASE A ADMIN CHECKS PASSED`);
