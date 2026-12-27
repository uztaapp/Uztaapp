// Disposable in-memory PostgreSQL (PGlite) verification for Phase B: Admin Producers.
// Limitation: PGlite runs a single connection in memory, so true multi-session
// locking races and remote Supabase state are NOT claimed as proven here.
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

const adminId = "30000000-0000-4000-8000-000000000001";
const ownerA = "30000000-0000-4000-8000-000000000002";
const ownerB = "30000000-0000-4000-8000-000000000003";
const buyerId = "30000000-0000-4000-8000-000000000004";

const farmA = "30000000-0000-4000-8000-000000000011";
const farmB = "30000000-0000-4000-8000-000000000012";
const productA = "30000000-0000-4000-8000-000000000021";
const orderA = "30000000-0000-4000-8000-000000000031";
const manualSlotA = "30000000-0000-4000-8000-000000000041";

const migrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile("supabase/rollback/admin_producers.sql", "utf8");
const phaseBSql = await readFile(
  "supabase/migrations/20261227160000_admin_producers.sql",
  "utf8",
);

assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("Phase B rollback contains zero CASCADE statements");

const db = new PGlite();
try {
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

  for (const file of migrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${migrations.length} migrations`);

  await db.query("insert into auth.users(id) values ($1), ($2), ($3), ($4)", [
    adminId,
    ownerA,
    ownerB,
    buyerId,
  ]);
  await db.query("insert into uzta_private.commission_admins(user_id) values ($1)", [
    adminId,
  ]);
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Owner A', 'Huerta 100%_Sol', 'Irun', 'Verduras', 'Huerta ecológica', 'approved', null, true),
       ($2, 'Owner B', 'Quesería B', 'Tolosa', 'Lácteos', 'Queso artesanal', 'approved', 'professional', false)`,
    [ownerA, ownerB],
  );
  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, ecological, active, seller_type, opening_hours)
     values
       ($1, $3, 'Huerta 100%_Sol', 'Irun', true, true, 'professional', '[{"day":1,"start":"09:00","end":"11:00"}]'::jsonb),
       ($2, $4, 'Quesería B', 'Tolosa', false, false, 'professional', '[]'::jsonb)`,
    [farmA, farmB, ownerA, ownerB],
  );
  await db.query(
    `insert into public.uzta_products(id, producer_id, name, price_cents, unit, category, stock_units, active)
     values ($1, $2, 'Tomate', 350, 'kg', 'Verduras', 20, true)`,
    [productA, farmA],
  );
  await db.query(
    `insert into public.uzta_pickup_slots(id, producer_id, starts_at, ends_at, active, opening_hours_generated)
     values ($1, $2, now() + interval '3 days', now() + interval '3 days 2 hours', true, false)`,
    [manualSlotA, farmA],
  );
  await db.query(
    `insert into public.uzta_orders(id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at, status, total_cents)
     values ($1, $2, $3, 'Huerta 100%_Sol', now() + interval '3 days', now() + interval '3 days 2 hours', 'Pendiente', 700)`,
    [orderA, buyerId, farmA],
  );

  // 1. Authorization & isolation.
  await denied(
    () => asUser(db, buyerId, "select public.uzta_admin_list_producers()"),
    "non-admin denied uzta_admin_list_producers()",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_list_producers()"),
    "anon denied uzta_admin_list_producers()",
    "42501",
  );
  await denied(
    () => asUser(db, ownerA, "select public.uzta_admin_get_producer($1)", [farmA]),
    "producer owner denied uzta_admin_get_producer()",
    "42501",
  );
  await denied(
    () =>
      asUser(db, ownerA, "select public.uzta_admin_set_producer_active($1, false, 'Nope')", [
        farmA,
      ]),
    "producer owner denied uzta_admin_set_producer_active()",
    "42501",
  );
  await denied(
    () => asAnon(db, "select public.uzta_admin_set_producer_active($1, false, 'Nope')", [farmA]),
    "anon denied uzta_admin_set_producer_active()",
    "42501",
  );

  // 2. Search, escaped wildcards, filters, legacy detection, and detail view.
  const allRes = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_producers(null, null, 25, 0) as data",
  );
  assert.equal(allRes.rows[0].data.total, 2);
  const itemA = allRes.rows[0].data.items.find((i) => i.id === farmA);
  const itemB = allRes.rows[0].data.items.find((i) => i.id === farmB);
  assert.equal(itemA.is_legacy, true);
  assert.equal(itemA.products_active, 1);
  assert.equal(itemA.orders_pending, 1);
  assert.equal(itemB.is_legacy, false);
  assert.equal(itemB.active, false);

  const escapedSearch = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_producers('100%_Sol', null, 25, 0) as data",
  );
  assert.equal(escapedSearch.rows[0].data.total, 1);
  assert.equal(escapedSearch.rows[0].data.items[0].id, farmA);

  const wildcardNoMatch = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_producers('Huerta %X', null, 25, 0) as data",
  );
  assert.equal(wildcardNoMatch.rows[0].data.total, 0);

  const inactiveOnly = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_producers(null, false, 25, 0) as data",
  );
  assert.equal(inactiveOnly.rows[0].data.total, 1);
  assert.equal(inactiveOnly.rows[0].data.items[0].id, farmB);
  pass("search, wildcard escaping, active filter, legacy flag, and counts verified");

  // 3. Detail view including manual vs generated slots.
  const detailBefore = await asUser(
    db,
    adminId,
    "select public.uzta_admin_get_producer($1) as data",
    [farmA],
  );
  const d0 = detailBefore.rows[0].data;
  assert.equal(d0.application.legacy, true);
  assert.equal(d0.slots.active_manual_upcoming, 1);
  assert.ok(d0.slots.active_generated_upcoming > 0);
  pass("producer detail returns application, counts, and slot breakdown");

  // 4. Toggle active validation + effects on slots, orders, stock, and applications.
  await denied(
    () =>
      asUser(db, adminId, "select public.uzta_admin_set_producer_active($1, false, '   ')", [
        farmA,
      ]),
    "empty reason rejected",
    "22023",
  );
  await denied(
    () =>
      asUser(db, adminId, "select public.uzta_admin_set_producer_active($1, true, 'Same')", [
        farmA,
      ]),
    "no-op state toggle rejected",
    "22023",
  );

  const deactRes = await asUser(
    db,
    adminId,
    "select public.uzta_admin_set_producer_active($1, false, 'Pausa temporal de catálogo') as data",
    [farmA],
  );
  assert.equal(deactRes.rows[0].data.previous_active, true);
  assert.equal(deactRes.rows[0].data.active, false);
  assert.equal(deactRes.rows[0].data.pending_orders_untouched, 1);

  const afterDeact = await db.query(
    `select
       (select active from public.uzta_producers where id = $1) as farm_active,
       (select status from public.uzta_orders where id = $2) as order_status,
       (select stock_units from public.uzta_products where id = $3) as stock_units,
       (select status from public.uzta_producer_applications where user_id = $4) as app_status,
       (select active from public.uzta_pickup_slots where id = $5) as manual_slot_active,
       (select count(*)::int from public.uzta_pickup_slots where producer_id = $1 and opening_hours_generated and active) as gen_active`,
    [farmA, orderA, productA, ownerA, manualSlotA],
  );
  assert.deepEqual(afterDeact.rows[0], {
    farm_active: false,
    order_status: "Pendiente",
    stock_units: 20,
    app_status: "approved",
    manual_slot_active: true,
    gen_active: 0,
  });

  // Reactivate and verify generated slots return.
  const reactRes = await asUser(
    db,
    adminId,
    "select public.uzta_admin_set_producer_active($1, true, 'Reapertura verificada') as data",
    [farmA],
  );
  assert.equal(reactRes.rows[0].data.active, true);
  const genAfterReact = await db.query(
    "select count(*)::int as n from public.uzta_pickup_slots where producer_id = $1 and opening_hours_generated and active",
    [farmA],
  );
  assert.ok(genAfterReact.rows[0].n > 0);
  pass("toggle preserves orders, stock, approvals, and manual slots while syncing generated slots");

  // 5. Audit log entries created atomically with exact actor/states/reason.
  const auditRes = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_audit_log(null, 'public.uzta_producers', null, null, 10, 0) as data",
  );
  assert.equal(auditRes.rows[0].data.total, 2);
  const [latest, previous] = auditRes.rows[0].data.items;
  assert.equal(latest.action, "producer.activate");
  assert.equal(latest.actor_id, adminId);
  assert.deepEqual(latest.before_state, { active: false });
  assert.deepEqual(latest.after_state, { active: true });
  assert.equal(previous.action, "producer.deactivate");
  assert.equal(previous.reason, "Pausa temporal de catálogo");
  pass("audit events recorded with actor, before/after state, and reason");

  // Prove atomicity: if writing to admin_audit_log fails, producer update rolls back!
  await db.exec(`
    create function uzta_private._test_fail_audit() returns trigger language plpgsql as $$
    begin
      raise exception 'Simulated audit failure';
    end;
    $$;
    create trigger _test_fail_audit_trg before insert on uzta_private.admin_audit_log
      for each row execute function uzta_private._test_fail_audit();
  `);
  await denied(
    () =>
      asUser(db, adminId, "select public.uzta_admin_set_producer_active($1, false, 'Should rollback')", [
        farmA,
      ]),
    "simulated audit failure aborts admin_set_producer_active()",
  );
  const stillActive = await db.query(
    "select active from public.uzta_producers where id = $1",
    [farmA],
  );
  assert.equal(stillActive.rows[0].active, true);
  await db.exec(`
    drop trigger _test_fail_audit_trg on uzta_private.admin_audit_log;
    drop function uzta_private._test_fail_audit();
  `);
  pass("atomicity verified: failed audit write rolls back producer active update");

  // 6. Pagination limit checks (insert 101 more producers -> total 103).
  await db.query(
    `insert into public.uzta_producers(owner_id, name, location, active)
     select $1, 'Productor ' || g, 'Irun', (g % 2 = 0)
     from generate_series(1, 101) g`,
    [ownerA],
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers(null, null, 0, 0)"),
    "limit=0 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers(null, null, 101, 0)"),
    "limit=101 rejected",
    "22023",
  );
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_list_producers(null, null, 10, -1)"),
    "offset=-1 rejected",
    "22023",
  );
  const p1 = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_producers(null, null, 100, 0) as data",
  );
  const p2 = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_producers(null, null, 100, 100) as data",
  );
  assert.equal(p1.rows[0].data.items.length, 100);
  assert.equal(p1.rows[0].data.total, 103);
  assert.equal(p1.rows[0].data.has_more, true);
  assert.equal(p2.rows[0].data.items.length, 3);
  assert.equal(p2.rows[0].data.has_more, false);
  pass("producer pagination enforces max=100 and returns accurate pages");

  // 7. Rollback removes only Phase B functions, keeps producers & Phase A audit intact, re-applicable.
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  const gone = await db.query(
    `select
       to_regprocedure('public.uzta_admin_list_producers(text,boolean,integer,integer)') as l,
       to_regprocedure('public.uzta_admin_get_producer(uuid)') as g,
       to_regprocedure('public.uzta_admin_set_producer_active(uuid,boolean,text)') as s,
       to_regclass('uzta_private.admin_audit_log') as audit_tbl`,
  );
  assert.equal(gone.rows[0].l, null);
  assert.equal(gone.rows[0].g, null);
  assert.equal(gone.rows[0].s, null);
  assert.ok(gone.rows[0].audit_tbl);
  const auditCount = await db.query("select count(*)::int as n from uzta_private.admin_audit_log");
  assert.equal(auditCount.rows[0].n, 2);
  await db.exec(phaseBSql);
  pass("Phase B rollback is idempotent, keeps Phase A audit & data, and re-applies cleanly");
} finally {
  await db.close();
}

console.log(`\nALL ${checks} PHASE B ADMIN PRODUCER CHECKS PASSED`);
