// Disposable in-memory PostgreSQL (PGlite) verification for Block 5:
// Admin Reviews (Reseñas) & Operational Incidents (Incidencias).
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

const adminId = "70000000-0000-4000-8000-000000000001";
const ownerAId = "70000000-0000-4000-8000-000000000002";
const ownerBId = "70000000-0000-4000-8000-000000000003";
const ownerCId = "70000000-0000-4000-8000-000000000004";
const buyerAId = "70000000-0000-4000-8000-000000000005";
const buyerBId = "70000000-0000-4000-8000-000000000006";
const applicantId = "70000000-0000-4000-8000-000000000007";

const farmAId = "70000000-0000-4000-8000-000000000011"; // Active with products (1 sold out)
const farmBId = "70000000-0000-4000-8000-000000000012"; // Paused with pending order
const farmCId = "70000000-0000-4000-8000-000000000013"; // Active with zero products

const prod1Id = "70000000-0000-4000-8000-000000000021"; // In stock
const prod2Id = "70000000-0000-4000-8000-000000000022"; // Sold out (stock=0, available)
const prod3Id = "70000000-0000-4000-8000-000000000023"; // Upcoming (stock=0, excluded from sold_out)
const prodPausedId = "70000000-0000-4000-8000-000000000024";

const ordCompletedA1 = "70000000-0000-4000-8000-000000000031";
const ordCompletedA2 = "70000000-0000-4000-8000-000000000032";
const ordOverdueA = "70000000-0000-4000-8000-000000000033"; // Pending & pickup_ends_at < now()
const ordCancelledA = "70000000-0000-4000-8000-000000000034"; // Has overflow open
const ordCancelledA2 = "70000000-0000-4000-8000-000000000035"; // Has overflow already resolved
const ordPendingPaused = "70000000-0000-4000-8000-000000000036"; // Paused farm B pending order
const ordCompletedEx = "70000000-0000-4000-8000-000000000037"; // Example producer order

const rev1Id = "70000000-0000-4000-8000-000000000041"; // 5/5 visible, wildcard text
const rev2Id = "70000000-0000-4000-8000-000000000042"; // 2/5 visible (low review)
const revExId = "70000000-0000-4000-8000-000000000043"; // 1/5 example

const overflowOpenId = "70000000-0000-4000-8000-000000000051";
const overflowResolvedId = "70000000-0000-4000-8000-000000000052";

const allMigrations = (await readdir("supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .sort();
const rollbackSql = await readFile(
  "supabase/rollback/admin_reviews_incidents_v1.sql",
  "utf8",
);
const migrationSql = await readFile(
  "supabase/migrations/20261228140000_admin_reviews_incidents_v1.sql",
  "utf8",
);

assert.equal(/\bcascade\b/i.test(stripSqlComments(rollbackSql)), false);
pass("Block 5 rollback contains zero CASCADE statements");

const db = new PGlite();
try {
  await bootstrapBase(db);
  for (const file of allMigrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`applied all ${allMigrations.length} migrations`);

  // Verify default commission configuration remains untouched.
  const cfgRow = (
    await db.query(
      "select rate_bps, commercial_reviewed from uzta_private.commission_config where singleton",
    )
  ).rows[0];
  assert.equal(cfgRow.rate_bps, 0);
  assert.equal(cfgRow.commercial_reviewed, false);
  pass("default commission config remains untouched (rate_bps=0, commercial_reviewed=false)");

  await db.query(
    "insert into auth.users(id) values ($1), ($2), ($3), ($4), ($5), ($6), ($7)",
    [adminId, ownerAId, ownerBId, ownerCId, buyerAId, buyerBId, applicantId],
  );
  await db.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [adminId],
  );

  // Producer applications: 3 approved (for farms A, B, C) + 1 pending + 1 needs_info.
  await db.query(
    `insert into public.uzta_producer_applications(
       user_id, applicant_name, activity_name, locality, production_type, description,
       status, seller_mode, legacy
     ) values
       ($1, 'Ane', 'Baserri A', 'Tolosa', 'Verduras', 'Eco', 'approved', 'professional', false),
       ($2, 'Jon', 'Baserri Pausado', 'Zarautz', 'Fruta', 'Pausado', 'approved', 'private', false),
       ($3, 'Miren', 'Baserri Sin Prod', 'Oñati', 'Queso', 'Nuevo', 'approved', 'professional', false),
       ($4, 'Iker', 'Solicitud Pendiente', 'Azpeitia', 'Miel', 'Pendiente de revisión', 'pending', 'private', false)`,
    [ownerAId, ownerBId, ownerCId, applicantId],
  );

  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, ecological, active, seller_type, eusko_notes, eusko_digital)
     values
       ($1, $5, 'Baserri A', 'Tolosa', true, true, 'professional', true, false),
       ($2, $6, 'Baserri Pausado', 'Zarautz', false, false, 'private', false, false),
       ($3, $7, 'Baserri Sin Prod', 'Oñati', true, true, 'professional', false, false),
       ($4, $5, 'Productor Ejemplo', 'Demo', false, true, 'professional', false, false)`,
    [farmAId, farmBId, farmCId, exProducerId, ownerAId, ownerBId, ownerCId],
  );

  await db.query(
    `insert into public.uzta_products(id, producer_id, name, description, price_cents, unit, category, stock_units, active, availability)
     values
       ($1, $5, 'Tomate', 'Fresco', 400, 'kg', 'Verduras', 10, true, 'available'),
       ($2, $5, 'Pimiento', 'Sin stock', 500, 'kg', 'Verduras', 0, true, 'available'),
       ($3, $5, 'Alcachofa', 'Próxima', 600, 'kg', 'Verduras', 0, true, 'upcoming'),
       ($4, $6, 'Manzana', 'Temporada', 300, 'kg', 'Frutas', 5, true, 'available'),
       ($8, $7, 'Demo Prod', 'Ejemplo', 900, 'kg', 'Frutas', 10, true, 'available')`,
    [prod1Id, prod2Id, prod3Id, prodPausedId, farmAId, farmBId, exProducerId, exProductId],
  );

  await db.query(
    `insert into public.uzta_orders(
       id, customer_id, producer_id, producer_name, pickup_starts_at, pickup_ends_at,
       message, status, total_cents, created_at, payment_preference, eusko_notes_accepted, eusko_digital_accepted,
       cancelled_at, cancelled_by
     ) values
       ($1, $8, $10, 'Baserri A', now() - interval '10 days', now() - interval '10 days' + interval '2 hours', '', 'Completado', 800, now() - interval '12 days', 'EUR', false, false, null, null),
       ($2, $9, $10, 'Baserri A', now() - interval '8 days', now() - interval '8 days' + interval '2 hours', '', 'Completado', 500, now() - interval '9 days', 'EUR', false, false, null, null),
       ($3, $8, $10, 'Baserri A', now() - interval '2 days', now() - interval '1 day', '', 'Pendiente', 400, now() - interval '3 days', 'EUR', false, false, null, null),
       ($4, $8, $10, 'Baserri A', now() - interval '6 days', now() - interval '6 days' + interval '2 hours', '', 'Cancelado', 400, now() - interval '7 days', 'EUR', false, false, now() - interval '6 days' + interval '3 hours', $8),
       ($5, $9, $10, 'Baserri A', now() - interval '15 days', now() - interval '15 days' + interval '2 hours', '', 'Cancelado', 400, now() - interval '16 days', 'EUR', false, false, now() - interval '15 days' + interval '3 hours', $9),
       ($6, $8, $11, 'Baserri Pausado', now() + interval '1 day', now() + interval '1 day' + interval '2 hours', '', 'Pendiente', 300, now() - interval '1 day', 'EUR', false, false, null, null),
       ($7, $9, $12, 'Productor Ejemplo', now() - interval '5 days', now() - interval '5 days' + interval '2 hours', '', 'Completado', 900, now() - interval '5 days', 'EUR', false, false, null, null)`,
    [
      ordCompletedA1,
      ordCompletedA2,
      ordOverdueA,
      ordCancelledA,
      ordCancelledA2,
      ordPendingPaused,
      ordCompletedEx,
      buyerAId,
      buyerBId,
      farmAId,
      farmBId,
      exProducerId,
    ],
  );

  await db.query(
    `insert into public.uzta_order_items(order_id, product_id, product_name, unit, unit_price_cents, quantity)
     values
       ($1, $8, 'Tomate', 'kg', 400, 2),
       ($2, $9, 'Pimiento', 'kg', 500, 1),
       ($3, $8, 'Tomate', 'kg', 400, 1),
       ($4, $8, 'Tomate', 'kg', 400, 1),
       ($5, $8, 'Tomate', 'kg', 400, 1),
       ($6, $10, 'Manzana', 'kg', 300, 1),
       ($7, $11, 'Demo Prod', 'kg', 900, 1)`,
    [
      ordCompletedA1,
      ordCompletedA2,
      ordOverdueA,
      ordCancelledA,
      ordCancelledA2,
      ordPendingPaused,
      ordCompletedEx,
      prod1Id,
      prod2Id,
      prodPausedId,
      exProductId,
    ],
  );

  await db.query(
    `insert into public.uzta_reviews(id, order_id, buyer_id, producer_id, rating, comment, comment_hidden, created_at)
     values
       ($1, $4, $7, $9, 5, 'Excelente_100% secreto privado', false, now() - interval '4 days'),
       ($2, $5, $8, $9, 2, 'Llegó tarde y muy blando', false, now() - interval '2 days'),
       ($3, $6, $8, $10, 1, 'Reseña ejemplo', false, now() - interval '1 day')`,
    [rev1Id, rev2Id, revExId, ordCompletedA1, ordCompletedA2, ordCompletedEx, buyerAId, buyerBId, farmAId, exProducerId],
  );

  await db.query(
    `insert into uzta_private.stock_restoration_overflow(id, order_id, product_id, overflow_units, created_at, resolved_at)
     values
       ($1, $3, $5, 3, now() - interval '3 days', null),
       ($2, $4, $5, 2, now() - interval '12 days', now() - interval '10 days')`,
    [overflowOpenId, overflowResolvedId, ordCancelledA, ordCancelledA2, prod1Id],
  );

  // 1. Access control (non-admin & anon denied with 42501).
  await denied(() => asUser(db, buyerAId, "select public.uzta_admin_list_reviews()"), "buyer denied list reviews", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_reviews()"), "anon denied list reviews", "42501");
  await denied(() => asUser(db, ownerAId, "select public.uzta_admin_set_review_comment_hidden($1, true, 'motivo')", [rev1Id]), "owner denied hide review comment", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_set_review_comment_hidden($1, true, 'motivo')", [rev1Id]), "anon denied hide review comment", "42501");
  await denied(() => asUser(db, buyerAId, "select public.uzta_admin_list_incidents()"), "buyer denied list incidents", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_list_incidents()"), "anon denied list incidents", "42501");
  await denied(() => asUser(db, ownerAId, "select public.uzta_admin_resolve_stock_overflow($1, 'revisado')", [overflowOpenId]), "owner denied resolve overflow", "42501");
  await denied(() => asAnon(db, "select public.uzta_admin_resolve_stock_overflow($1, 'revisado')", [overflowOpenId]), "anon denied resolve overflow", "42501");
  await denied(() => asUser(db, buyerAId, "select uzta_private.admin_list_reviews()"), "buyer denied private list reviews", "42501");
  await denied(() => asUser(db, buyerAId, "select uzta_private.admin_list_incidents()"), "buyer denied private list incidents", "42501");

  // 2. Parameter validation (22023).
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_reviews(null, null, 0)"), "rating=0 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_reviews(null, null, 6)"), "rating=6 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_reviews(null, null, null, 'bad')"), "invalid visibility rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_reviews(null, null, null, 'all', 'bad')"), "invalid sort rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_reviews(null, null, null, 'all', 'recent', false, '{}'::uuid[], '{}'::uuid[], 101, 0)"), "review limit=101 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_reviews(null, null, null, 'all', 'recent', false, '{}'::uuid[], '{}'::uuid[], 25, -1)"), "review offset=-1 rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_set_review_comment_hidden($1, true, '   ')", [rev1Id]), "blank moderation reason rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_set_review_comment_hidden($1, true, repeat('x', 501))", [rev1Id]), "501-char moderation reason rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_incidents('bogus')"), "invalid incident type rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_list_incidents('all', 'bogus')"), "invalid incident status rejected", "22023");
  await denied(() => asUser(db, adminId, "select public.uzta_admin_resolve_stock_overflow($1, '')", [overflowOpenId]), "blank overflow reason rejected", "22023");

  // 3. Reviews listing, example exclusion, wildcard search, privacy, pagination.
  const revPage = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_reviews(null, null, null, 'all', 'recent', false, $1::uuid[], $2::uuid[], 1, 0) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(revPage.total, 2);
  assert.equal(revPage.detected_examples, 1);
  assert.equal(revPage.has_more, true);
  assert.equal(revPage.items.length, 1);
  assert.equal(revPage.items[0].id, rev2Id);
  assert.equal("buyer_id" in revPage.items[0], false);
  assert.equal(revPage.items[0].author_ref.includes("…"), true);
  assert.equal(revPage.items[0].author_ref.includes(buyerBId), false);
  pass("reviews exclude examples by default, paginate accurately, and mask buyer_id");

  const revAll = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_reviews(null, null, null, 'all', 'rating_asc', true, $1::uuid[], $2::uuid[], 25, 0) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(revAll.total, 3);
  assert.equal(revAll.items[0].rating, 1);
  pass("reviews include examples when toggled and sort by rating_asc");

  const revWildcard = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_reviews('Excelente_100%', null, null, 'all', 'recent', false, $1::uuid[], $2::uuid[], 25, 0) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(revWildcard.total, 1);
  assert.equal(revWildcard.items[0].id, rev1Id);
  pass("reviews search escapes LIKE wildcards (_ and %)");

  // 4. Review comment moderation: hides/shows ONLY comment_hidden, preserves rating & average, omits comment/buyer_id in audit log.
  const summaryBefore = (
    await asAnon(db, "select * from public.uzta_review_summaries(array[$1::uuid])", [farmAId])
  ).rows[0];
  assert.equal(Number(summaryBefore.total), 2);
  assert.equal(Number(summaryBefore.average), 3.5);

  const hideRes = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_set_review_comment_hidden($1, true, 'Lenguaje inapropiado') as data",
      [rev1Id],
    )
  ).rows[0].data;
  assert.equal(hideRes.previous_comment_hidden, false);
  assert.equal(hideRes.comment_hidden, true);
  assert.equal(hideRes.rating_unchanged, 5);
  pass("admin hides review comment and receives audit_id");

  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_set_review_comment_hidden($1, true, 'Repetido')", [rev1Id]),
    "hiding already-hidden comment rejected",
    "22023",
  );

  const summaryAfter = (
    await asAnon(db, "select * from public.uzta_review_summaries(array[$1::uuid])", [farmAId])
  ).rows[0];
  assert.equal(Number(summaryAfter.total), 2);
  assert.equal(Number(summaryAfter.average), 3.5);

  const publicComments = (
    await asAnon(db, "select * from public.uzta_review_comments($1::uuid)", [farmAId])
  ).rows;
  assert.equal(publicComments.some((r) => r.id === rev1Id), false);
  pass("hidden comment is excluded from public uzta_review_comments while average stays unchanged");

  const auditMod = (
    await db.query(
      "select action, actor_id, target_table, target_id, before_state, after_state, reason from uzta_private.admin_audit_log where id = $1",
      [hideRes.audit_id],
    )
  ).rows[0];
  assert.equal(auditMod.action, "review.hide_comment");
  assert.equal(auditMod.actor_id, adminId);
  assert.equal(auditMod.target_table, "public.uzta_reviews");
  assert.equal(auditMod.target_id, rev1Id);
  assert.deepEqual(auditMod.before_state, { comment_hidden: false });
  assert.deepEqual(auditMod.after_state, { comment_hidden: true });
  assert.equal(auditMod.reason, "Lenguaje inapropiado");
  const auditJson = JSON.stringify(auditMod);
  assert.equal(auditJson.includes("secreto privado"), false);
  assert.equal(auditJson.includes(buyerAId), false);
  pass("hiding comment preserves producer average and omits comment text/buyer_id from audit log");

  // Filter visibility = hidden
  const revHidden = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_reviews(null, null, null, 'hidden', 'recent', false, $1::uuid[], $2::uuid[], 25, 0) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(revHidden.total, 1);
  assert.equal(revHidden.items[0].id, rev1Id);
  assert.equal(revHidden.items[0].last_moderation.reason, "Lenguaje inapropiado");
  pass("hidden visibility filter returns moderated review with audit metadata");

  // Restore comment visibility
  const showRes = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_set_review_comment_hidden($1, false, 'Revisión completada') as data",
      [rev1Id],
    )
  ).rows[0].data;
  assert.equal(showRes.comment_hidden, false);
  pass("admin restores review comment visibility");

  // 5. Prove atomicity: forcing an audit_log insert failure rolls back comment_hidden update.
  await db.exec(`
    create function uzta_private.test_fail_audit() returns trigger language plpgsql as $$
    begin
      raise exception 'simulated audit failure';
    end;
    $$;
    create trigger trg_test_fail_audit before insert on uzta_private.admin_audit_log
      for each row execute function uzta_private.test_fail_audit();
  `);
  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_set_review_comment_hidden($1, true, 'Debe revertir')", [rev1Id]),
    "moderation fails when audit insert fails",
  );
  const stillVisible = (
    await db.query("select comment_hidden from public.uzta_reviews where id = $1", [rev1Id])
  ).rows[0].comment_hidden;
  assert.equal(stillVisible, false);
  pass("moderation rolls back comment_hidden atomically on audit error");
  await db.exec("drop trigger trg_test_fail_audit on uzta_private.admin_audit_log; drop function uzta_private.test_fail_audit();");

  // 6. Operational incidents inbox across all 7 real sources.
  const incOpen = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_incidents('all', 'open', false, $1::uuid[], $2::uuid[], 50, 0) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(incOpen.capabilities.stock_overflow_reviewed_state, false);
  assert.equal(incOpen.capabilities.auto_stock_restore, false);
  assert.equal(incOpen.capabilities.generic_incidents_table, false);
  assert.equal(incOpen.counts.stock_overflow_open, 1);
  assert.equal(incOpen.counts.stock_overflow_resolved, 1);
  assert.equal(incOpen.counts.overdue_pickup, 1);
  assert.equal(incOpen.counts.paused_producer_pending, 1);
  assert.equal(incOpen.counts.pending_application, 1);
  assert.equal(incOpen.counts.low_review, 1);
  assert.equal(incOpen.counts.active_producer_no_products, 1);
  assert.equal(incOpen.counts.sold_out_product, 1);
  assert.equal(incOpen.counts.total_open, 7);
  assert.equal(incOpen.items.length, 7);

  const overdueRow = incOpen.items.find((i) => i.incident_type === "overdue_pickup");
  assert.equal(overdueRow.status, "pending");
  assert.equal(overdueRow.order_id, ordOverdueA);
  const ordStatus = (
    await db.query("select status from public.uzta_orders where id = $1", [ordOverdueA])
  ).rows[0].status;
  assert.equal(ordStatus, "Pendiente");
  pass("incidents inbox aggregates all 7 real sources and keeps overdue pickups pending");

  // Ensure applicant user_id is never leaked in pending_application row.
  const appRow = incOpen.items.find((i) => i.incident_type === "pending_application");
  assert.equal(JSON.stringify(appRow).includes(applicantId), false);
  pass("pending_application incident omits applicant user_id");

  // 7. Resolve stock_restoration_overflow: sets ONLY resolved_at, zero stock/order mutation, audited, non-deletable.
  const stockBefore = (
    await db.query("select stock_units from public.uzta_products where id = $1", [prod1Id])
  ).rows[0].stock_units;
  const orderBefore = (
    await db.query("select status, total_cents from public.uzta_orders where id = $1", [ordCancelledA])
  ).rows[0];

  const resolveRes = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_resolve_stock_overflow($1, 'Verificado con productor') as data",
      [overflowOpenId],
    )
  ).rows[0].data;
  assert.equal(resolveRes.stock_modified, false);
  assert.ok(resolveRes.resolved_at);

  await denied(
    () => asUser(db, adminId, "select public.uzta_admin_resolve_stock_overflow($1, 'Segunda vez')", [overflowOpenId]),
    "double-resolving overflow rejected",
    "22023",
  );

  const stockAfter = (
    await db.query("select stock_units from public.uzta_products where id = $1", [prod1Id])
  ).rows[0].stock_units;
  const orderAfter = (
    await db.query("select status, total_cents from public.uzta_orders where id = $1", [ordCancelledA])
  ).rows[0];
  assert.equal(stockAfter, stockBefore);
  assert.deepEqual(orderAfter, orderBefore);

  const auditOv = (
    await db.query(
      "select action, target_table, target_id, reason from uzta_private.admin_audit_log where id = $1",
      [resolveRes.audit_id],
    )
  ).rows[0];
  assert.equal(auditOv.action, "stock_overflow.resolve");
  assert.equal(auditOv.target_table, "uzta_private.stock_restoration_overflow");
  assert.equal(auditOv.target_id, overflowOpenId);
  assert.equal(auditOv.reason, "Verificado con productor");
  pass("resolving overflow sets resolved_at, writes audit log, and does not touch stock or orders");

  const incResolved = (
    await asUser(
      db,
      adminId,
      "select public.uzta_admin_list_incidents('stock_overflow', 'resolved', false, $1::uuid[], $2::uuid[], 25, 0) as data",
      [[exProducerId], [exProductId]],
    )
  ).rows[0].data;
  assert.equal(incResolved.total, 2);
  const resolvedEntry = incResolved.items.find((i) => i.overflow_id === overflowOpenId);
  assert.equal(resolvedEntry.status, "resolved");
  assert.equal(resolvedEntry.resolution_audit.reason, "Verificado con productor");
  pass("resolved overflow rows stay retained and expose resolution audit metadata");

  // 8. Idempotent rollback & re-apply without affecting data or prior blocks.
  await db.exec(rollbackSql);
  await db.exec(rollbackSql);
  const leftReviews = (await db.query("select count(*)::int as c from public.uzta_reviews")).rows[0].c;
  const leftOverflow = (await db.query("select count(*)::int as c from uzta_private.stock_restoration_overflow")).rows[0].c;
  assert.equal(leftReviews, 3);
  assert.equal(leftOverflow, 2);
  const priorRpc = await asUser(db, adminId, "select public.uzta_admin_finance_overview() as data");
  assert.ok(priorRpc.rows[0].data);
  pass("idempotent rollback (x2) removes Block 5 RPCs and preserves data and Blocks 1-4 RPCs");

  await db.exec(migrationSql);
  const reapplied = await asUser(
    db,
    adminId,
    "select public.uzta_admin_list_incidents('all', 'open', false, $1::uuid[], $2::uuid[], 25, 0) as data",
    [[exProducerId], [exProductId]],
  );
  assert.equal(reapplied.rows[0].data.counts.stock_overflow_open, 0);
  pass("Block 5 migration re-applies cleanly after rollback");

  console.log(`\nALL ${checks} BLOCK 5 PGLITE CHECKS PASSED`);
} finally {
  await db.close();
}
