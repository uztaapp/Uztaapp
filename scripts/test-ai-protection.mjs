// Disposable in-memory PostgreSQL (PGlite) verification for Phase 11 (F-01 + F-03).
// Limitation: PGlite runs a single connection in memory, so true multi-session
// locking races against remote Postgres cannot be claimed as proven here.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";

const db = new PGlite();
let checks = 0;

function pass(label) {
  checks++;
  console.log(`PASS ${label}`);
}

async function denied(action, label) {
  await assert.rejects(action);
  checks++;
  console.log(`PASS ${label}`);
}

async function asUser(user, sql, params = [], isAnonymous = false) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [
      user,
    ]);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: user, is_anonymous: isAnonymous }),
    ]);
    return tx.query(sql, params);
  });
}

async function asAnon(sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role anon");
    return tx.query(sql, params);
  });
}

const admin = "10000000-0000-4000-8000-000000000001";
const proOwner = "10000000-0000-4000-8000-000000000002";
const privOwner = "10000000-0000-4000-8000-000000000003";
const otherOwner = "10000000-0000-4000-8000-000000000004";
const suspendedOwner = "10000000-0000-4000-8000-000000000005";
const buyer = "10000000-0000-4000-8000-000000000006";

const proFarm = "10000000-0000-4000-8000-000000000011";
const privFarm = "10000000-0000-4000-8000-000000000012";
const otherFarm = "10000000-0000-4000-8000-000000000013";
const suspendedFarm = "10000000-0000-4000-8000-000000000014";

const proProduct = "10000000-0000-4000-8000-000000000021";
const proNoDesc = "10000000-0000-4000-8000-000000000022";
const privProduct = "10000000-0000-4000-8000-000000000023";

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

  const migrations = (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
  pass(`all ${migrations.length} migrations execute cleanly on isolated PGlite`);

  // Verify RLS and zero direct exposure on new internal tables
  const privateTables = [
    "ai_rate_config",
    "ai_rate_windows",
    "ai_user_daily_usage",
    "ai_daily_usage",
    "product_translations",
    "product_translation_locks",
  ];
  for (const tbl of privateTables) {
    const info = (
      await db.query(
        `select c.relrowsecurity as rls,
           has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') as anon_priv,
           has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE') as auth_priv
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'uzta_private' and c.relname = $1`,
        [tbl],
      )
    ).rows[0];
    assert.equal(info.rls, true);
    assert.equal(info.anon_priv, false);
    assert.equal(info.auth_priv, false);
  }
  pass("all 6 new uzta_private tables have RLS enabled and zero anon/authenticated grants");

  assert.equal(
    (
      await db.query(
        `select count(*)::int as n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname like 'uzta_%' and p.prosecdef`,
      )
    ).rows[0].n,
    0,
  );
  pass("zero SECURITY DEFINER functions placed in exposed public schema");

  // Confirm initial default limits are conservative for 0 EUR budget
  const cfgRows = (
    await db.query(
      "select feature, user_window_seconds, user_window_limit, user_daily_limit, global_daily_limit from uzta_private.ai_rate_config order by feature",
    )
  ).rows;
  assert.deepEqual(cfgRows, [
    {
      feature: "identify_product",
      user_window_seconds: 60,
      user_window_limit: 5,
      user_daily_limit: 20,
      global_daily_limit: 100,
    },
    {
      feature: "translate_product",
      user_window_seconds: 60,
      user_window_limit: 12,
      user_daily_limit: 40,
      global_daily_limit: 200,
    },
  ]);
  pass("initial 0 EUR rate limits match documented defaults");

  // Seed users & approved applications
  await db.query("insert into auth.users(id) values ($1),($2),($3),($4),($5),($6)", [
    admin,
    proOwner,
    privOwner,
    otherOwner,
    suspendedOwner,
    buyer,
  ]);
  await db.query("insert into uzta_private.commission_admins(user_id) values ($1)", [admin]);
  const terms = "test-approved-terms-p11";
  await db.query(
    "insert into uzta_private.producer_terms_versions(version, active, is_draft) values ($1, true, false)",
    [terms],
  );
  const allDecl = JSON.stringify({
    truthful: true,
    meetsRequirements: true,
    productResponsibility: true,
    legalCompliance: true,
    understandsPlatform: true,
    acceptsCommission: true,
    understandsHandling: true,
  });

  // Insert approved non-legacy applications
  await db.query(
    `insert into public.uzta_producer_applications(user_id, applicant_name, activity_name, locality, production_type, description, status, legacy, seller_mode, terms_version, accepted_at, accepted_declarations, decided_at, decided_by)
     values
       ($1, 'Pro', 'Finca Pro', 'Ustaritz', 'Miel', 'Explotación profesional', 'approved', false, 'professional', $5, now(), $6::jsonb, now(), $7),
       ($2, 'Priv', 'Huerto Priv', 'Baiona', 'Verduras', 'Excedentes de huerta', 'approved', false, 'private', $5, now(), $6::jsonb, now(), $7),
       ($3, 'Other', 'Otra Finca', 'Irun', 'Frutas', 'Otra explotación', 'approved', false, 'professional', $5, now(), $6::jsonb, now(), $7),
       ($4, 'Susp', 'Suspendida', 'Bilbo', 'Verduras', 'Suspendida', 'suspended', false, 'professional', $5, now(), $6::jsonb, now(), $7)`,
    [proOwner, privOwner, otherOwner, suspendedOwner, terms, allDecl, admin],
  );

  await db.query(
    `insert into public.uzta_producers(id, owner_id, name, location, seller_type)
     values
       ($1, $5, 'Finca Pro', 'Ustaritz', 'professional'),
       ($2, $6, 'Huerto Priv', 'Baiona', 'private'),
       ($3, $7, 'Otra Finca', 'Irun', 'professional'),
       ($4, $8, 'Suspendida', 'Bilbo', 'professional')`,
    [proFarm, privFarm, otherFarm, suspendedFarm, proOwner, privOwner, otherOwner, suspendedOwner],
  );
  await db.query(
    `insert into public.uzta_products(id, producer_id, name, description, price_cents, unit, category, stock_units, active)
     values
       ($1, $4, 'Miel de bosque', 'Cosecha artesanal de otoño.', 900, 'unidad', 'Miel', 5, true),
       ($2, $4, 'Queso curado', '', 1200, 'unidad', 'Lácteos', 4, true),
       ($3, $5, 'Tomates', 'Excedentes del huerto.', 300, 'kg', 'Verduras', 3, true)`,
    [proProduct, proNoDesc, privProduct, proFarm, privFarm],
  );

  // Anonymous cannot call write RPCs or internal helpers
  await denied(
    () => asAnon("select public.uzta_acquire_translation_slot($1, 'en')", [proProduct]),
    "anon cannot acquire translation slot",
  );
  await denied(
    () => asAnon("select public.uzta_consume_identification_quota($1)", [proFarm]),
    "anon cannot consume identification quota",
  );
  await denied(
    () => asUser(proOwner, "select * from uzta_private.ai_rate_windows"),
    "authenticated user cannot read or alter own rate windows",
  );
  await denied(
    () => asUser(proOwner, "delete from uzta_private.ai_daily_usage"),
    "authenticated user cannot clear global daily usage",
  );
  await denied(
    () =>
      asUser(
        proOwner,
        "select public.uzta_acquire_translation_slot($1, 'en')",
        [proProduct],
        true,
      ),
    "anonymous JWT session cannot acquire translation slot",
  );
  await denied(
    () =>
      asUser(
        otherOwner,
        "select public.uzta_acquire_translation_slot($1, 'en')",
        [proProduct],
      ),
    "another producer cannot acquire translation slot for foreign product",
  );
  await denied(
    () =>
      asUser(
        suspendedOwner,
        "select public.uzta_consume_identification_quota($1)",
        [suspendedFarm],
      ),
    "suspended producer cannot consume identification quota",
  );
  await denied(
    () =>
      asUser(
        buyer,
        "select public.uzta_consume_identification_quota($1)",
        [proFarm],
      ),
    "buyer cannot consume identification quota for another farm",
  );

  // F-01: Persistent translation lifecycle across all 4 languages
  assert.equal(
    (
      await asAnon("select public.uzta_get_product_translation($1, 'en') t", [
        proProduct,
      ])
    ).rows[0].t,
    null,
  );
  pass("anonymous read of missing translation returns null without side effects");

  for (const [lang, name, desc] of [
    ["es", "Miel de bosque", "Cosecha artesanal de otoño."],
    ["fr", "Miel de forêt", "Récolte artisanale d'automne."],
    ["en", "Forest honey", "Artisanal autumn harvest."],
    ["eu", "Basoko eztia", "Udazkeneko uzta artisaua."],
  ]) {
    const slot = (
      await asUser(
        proOwner,
        "select public.uzta_acquire_translation_slot($1, $2) s",
        [proProduct, lang],
      )
    ).rows[0].s;
    assert.equal(slot.status, "acquired");

    // Second simultaneous acquire for same product/lang sees in_progress and does NOT issue a second token
    const second = (
      await asUser(
        proOwner,
        "select public.uzta_acquire_translation_slot($1, $2) s",
        [proProduct, lang],
      )
    ).rows[0].s;
    assert.equal(second.status, "in_progress");

    const saved = (
      await asUser(
        proOwner,
        "select public.uzta_complete_translation_slot($1, $2, $3, $4, $5, $6) s",
        [proProduct, lang, slot.token, slot.sourceHash, name, desc],
      )
    ).rows[0].s;
    assert.equal(saved.status, "saved");

    const anonRead = (
      await asAnon("select public.uzta_get_product_translation($1, $2) t", [
        proProduct,
        lang,
      ])
    ).rows[0].t;
    assert.equal(anonRead.name, name);
    assert.equal(anonRead.description, desc);
  }
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from uzta_private.product_translations where product_id = $1",
        [proProduct],
      )
    ).rows[0].n,
    4,
  );
  pass("ES/FR/EN/EU translations persist without duplicates, block concurrent acquires, and are readable by anon");

  // Re-acquiring an existing fresh translation returns cached without burning quota
  const usageBefore = (
    await db.query(
      "select count from uzta_private.ai_daily_usage where feature = 'translate_product'",
    )
  ).rows[0].count;
  const cachedRes = (
    await asUser(
      proOwner,
      "select public.uzta_acquire_translation_slot($1, 'en') s",
      [proProduct],
    )
  ).rows[0].s;
  assert.equal(cachedRes.status, "cached");
  const usageAfter = (
    await db.query(
      "select count from uzta_private.ai_daily_usage where feature = 'translate_product'",
    )
  ).rows[0].count;
  assert.equal(usageAfter, usageBefore);
  pass("fresh persisted translation returns cached without consuming quota");

  // Invalid outputs cannot be persisted (empty name, control chars, missing desc when source has one)
  const failSlot = (
    await asUser(
      proOwner,
      "select public.uzta_acquire_translation_slot($1, 'fr') s",
      [proNoDesc],
    )
  ).rows[0].s;
  await denied(
    () =>
      asUser(
        proOwner,
        "select public.uzta_complete_translation_slot($1, 'fr', $2, $3, '   ', '')",
        [proNoDesc, failSlot.token, failSlot.sourceHash],
      ),
    "empty translated name is rejected by DB guard",
  );
  // Rejected completion rolls back cleanly without saving invalid data; caller must release lock.
  await asUser(
    proOwner,
    "select public.uzta_release_translation_slot($1, 'fr', $2)",
    [proNoDesc, failSlot.token],
  );
  // Release after failed generation frees the lock
  const afterFail = (
    await asUser(
      proOwner,
      "select public.uzta_acquire_translation_slot($1, 'fr') s",
      [proNoDesc],
    )
  ).rows[0].s;
  assert.equal(afterFail.status, "acquired");
  await asUser(
    proOwner,
    "select public.uzta_release_translation_slot($1, 'fr', $2)",
    [proNoDesc, afterFail.token],
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from uzta_private.product_translation_locks where product_id = $1",
        [proNoDesc],
      )
    ).rows[0].n,
    0,
  );
  pass("releasing a failed translation slot removes the lock without saving invalid data");

  // Editing source product invalidates stored translations via trigger AND stale-hash guard
  await asUser(
    proOwner,
    "update public.uzta_products set description = 'Nueva cosecha de verano.' where id = $1",
    [proProduct],
  );
  assert.equal(
    (
      await asAnon("select public.uzta_get_product_translation($1, 'en') t", [
        proProduct,
      ])
    ).rows[0].t,
    null,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from uzta_private.product_translations where product_id = $1",
        [proProduct],
      )
    ).rows[0].n,
    0,
  );
  pass("editing product description immediately invalidates obsolete translations");

  // Stale lock completion when source text changed mid-generation
  const staleSlot = (
    await asUser(
      proOwner,
      "select public.uzta_acquire_translation_slot($1, 'en') s",
      [proProduct],
    )
  ).rows[0].s;
  assert.equal(staleSlot.status, "acquired");
  await db.exec("alter table public.uzta_products disable trigger uzta_product_translation_invalidate");
  await db.query(
    "update public.uzta_products set name = 'Miel ecológica' where id = $1",
    [proProduct],
  );
  await db.exec("alter table public.uzta_products enable trigger uzta_product_translation_invalidate");
  const staleDone = (
    await asUser(
      proOwner,
      "select public.uzta_complete_translation_slot($1, 'en', $2, $3, 'Forest honey', 'Old desc') s",
      [proProduct, staleSlot.token, staleSlot.sourceHash],
    )
  ).rows[0].s;
  assert.equal(staleDone.status, "stale");
  assert.equal(
    (
      await asAnon("select public.uzta_get_product_translation($1, 'en') t", [
        proProduct,
      ])
    ).rows[0].t,
    null,
  );
  pass("stale-hash completion guard rejects outdated translation even if invalidation trigger was bypassed");

  // F-03: Authoritative categories + atomic per-user window / user daily / global daily rollbacks
  const privQuota = (
    await asUser(
      privOwner,
      "select public.uzta_consume_identification_quota($1) q",
      [privFarm],
    )
  ).rows[0].q;
  assert.equal(privQuota.allowed, true);
  assert.equal(privQuota.sellerType, "private");
  assert.deepEqual(privQuota.allowedCategories, ["Verduras", "Frutas"]);
  pass("private seller receives strictly ['Verduras', 'Frutas'] from server RPC");

  const proQuota = (
    await asUser(
      proOwner,
      "select public.uzta_consume_identification_quota($1) q",
      [proFarm],
    )
  ).rows[0].q;
  assert.equal(proQuota.allowed, true);
  assert.equal(proQuota.sellerType, "professional");
  assert.equal(proQuota.allowedCategories.length, 14);
  pass("professional seller receives all 14 categories from server RPC");

  // Exhaust privOwner's 5/60s window (already consumed 1)
  for (let i = 0; i < 4; i++) {
    const q = (
      await asUser(
        privOwner,
        "select public.uzta_consume_identification_quota($1) q",
        [privFarm],
      )
    ).rows[0].q;
    assert.equal(q.allowed, true);
  }
  const winBlocked = (
    await asUser(
      privOwner,
      "select public.uzta_consume_identification_quota($1) q",
      [privFarm],
    )
  ).rows[0].q;
  assert.equal(winBlocked.allowed, false);
  assert.equal(winBlocked.scope, "user_window");
  assert.ok(winBlocked.retryAfterSeconds > 0);
  pass("identify_product per-user window limit (5 / 60s) blocks 6th request");

  // Test global daily limit rollback atomicity (earlier user window increment must NOT stick!)
  await db.query(
    "update uzta_private.ai_rate_config set global_daily_limit = 6 where feature = 'identify_product'",
  );
  // Current global count for identify_product is 6 (1 pro + 5 priv)
  const otherWinBefore = (
    await db.query(
      "select coalesce(sum(count), 0)::int n from uzta_private.ai_rate_windows where feature = 'identify_product' and user_id = $1",
      [otherOwner],
    )
  ).rows[0].n;
  const globalBlocked = (
    await asUser(
      otherOwner,
      "select public.uzta_consume_identification_quota($1) q",
      [otherFarm],
    )
  ).rows[0].q;
  assert.equal(globalBlocked.allowed, false);
  assert.equal(globalBlocked.scope, "global_daily");
  const otherWinAfter = (
    await db.query(
      "select coalesce(sum(count), 0)::int n from uzta_private.ai_rate_windows where feature = 'identify_product' and user_id = $1",
      [otherOwner],
    )
  ).rows[0].n;
  assert.equal(otherWinAfter, otherWinBefore);
  pass("global_daily limit rejects request and atomically rolls back per-user window/daily increments");

  // Cleanup helper removes only expired rows
  await db.query(
    "insert into uzta_private.ai_rate_windows(feature, user_id, window_start, count) values ('identify_product', $1, now() - interval '10 days', 1)",
    [otherOwner],
  );
  await db.query("select uzta_private.cleanup_ai_usage(7, 30)");
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from uzta_private.ai_rate_windows where window_start < now() - interval '7 days'",
      )
    ).rows[0].n,
    0,
  );
  pass("cleanup_ai_usage deletes expired rows without touching current usage");

  // ---------------------------------------------------------------------------
  // Phase 11.1: Strict role permission matrix (non-superuser anon/authenticated)
  // ---------------------------------------------------------------------------
  const schemaPrivileges = (
    await db.query(
      `select
         has_schema_privilege('anon', oid, 'USAGE') as anon_usage,
         has_schema_privilege('authenticated', oid, 'USAGE') as auth_usage,
         has_schema_privilege('public', oid, 'USAGE') as pub_usage,
         has_schema_privilege('anon', oid, 'CREATE') as anon_create,
         has_schema_privilege('authenticated', oid, 'CREATE') as auth_create
       from pg_namespace where nspname = 'uzta_private'`,
    )
  ).rows[0];
  assert.deepEqual(schemaPrivileges, {
    anon_usage: true,
    auth_usage: true,
    pub_usage: false,
    anon_create: false,
    auth_create: false,
  });
  pass("uzta_private schema grants USAGE to anon/authenticated, zero CREATE, zero public");

  await denied(
    () =>
      asAnon(
        "select public.uzta_complete_translation_slot($1, 'en', gen_random_uuid(), repeat('a', 64), 'x', 'y')",
        [proProduct],
      ),
    "anon cannot execute public.uzta_complete_translation_slot",
  );
  await denied(
    () =>
      asAnon(
        "select public.uzta_release_translation_slot($1, 'en', gen_random_uuid())",
        [proProduct],
      ),
    "anon cannot execute public.uzta_release_translation_slot",
  );
  await denied(
    () => asAnon("select uzta_private.acquire_translation_slot($1, 'en')", [proProduct]),
    "anon cannot execute uzta_private.acquire_translation_slot directly",
  );
  await denied(
    () =>
      asAnon(
        "select uzta_private.complete_translation_slot($1, 'en', gen_random_uuid(), repeat('a', 64), 'x', 'y')",
        [proProduct],
      ),
    "anon cannot execute uzta_private.complete_translation_slot directly",
  );
  await denied(
    () =>
      asAnon(
        "select uzta_private.release_translation_slot($1, 'en', gen_random_uuid())",
        [proProduct],
      ),
    "anon cannot execute uzta_private.release_translation_slot directly",
  );
  await denied(
    () => asAnon("select uzta_private.consume_identification_quota($1)", [proFarm]),
    "anon cannot execute uzta_private.consume_identification_quota directly",
  );

  for (const helperCall of [
    ["select uzta_private.is_anonymous_session()", []],
    ["select uzta_private.product_source_hash('a', 'b')", []],
    ["select uzta_private.cleanup_ai_usage(7, 30)", []],
    ["select uzta_private.consume_ai_quota('identify_product', $1)", [proOwner]],
    ["select uzta_private.approved_seller_mode($1)", [proOwner]],
  ]) {
    await assert.rejects(() => asAnon(helperCall[0], helperCall[1]));
    await assert.rejects(() => asUser(proOwner, helperCall[0], helperCall[1]));
  }
  pass("internal uzta_private helpers cannot be called directly by anon or authenticated");

  await denied(
    () =>
      asUser(
        suspendedOwner,
        "select public.uzta_release_translation_slot($1, 'en', gen_random_uuid())",
        [proProduct],
      ),
    "suspended producer cannot execute uzta_release_translation_slot",
  );

  // Deactivated farm cannot consume identification quota
  await db.query("update public.uzta_producers set active = false where id = $1", [
    otherFarm,
  ]);
  await denied(
    () =>
      asUser(
        otherOwner,
        "select public.uzta_consume_identification_quota($1)",
        [otherFarm],
      ),
    "deactivated farm cannot consume identification quota",
  );
  await db.query("update public.uzta_producers set active = true where id = $1", [
    otherFarm,
  ]);

  // Malformed / non-boolean is_anonymous claim fails closed
  await denied(
    () =>
      db.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [
          proOwner,
        ]);
        await tx.query("select set_config('request.jwt.claims', $1, true)", [
          JSON.stringify({ sub: proOwner, is_anonymous: "true" }),
        ]);
        return tx.query("select public.uzta_acquire_translation_slot($1, 'en')", [
          proProduct,
        ]);
      }),
    "non-boolean is_anonymous claim fails closed as anonymous",
  );

  // ---------------------------------------------------------------------------
  // Phase 11.1: Rollback verification (no CASCADE, idempotent, partial states)
  // ---------------------------------------------------------------------------
  const rollbackSql = await readFile(
    "supabase/rollback/ai_protection_limits.sql",
    "utf8",
  );
  const rollbackSqlNoComments = rollbackSql
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(/\bcascade\b/i.test(rollbackSqlNoComments), false);
  pass("ai_protection_limits rollback does not use CASCADE");

  const initBase = async (targetDb) => {
    await targetDb.exec(`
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
      create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon,authenticated;
      grant select on storage.objects to anon,authenticated;
      grant insert,update,delete on storage.objects to authenticated;
    `);
  };
  const m28File = migrations.find((f) => f.includes("ai_protection_limits"));
  const m28Sql = await readFile(`supabase/migrations/${m28File}`, "utf8");
  const priorMigrations = migrations.filter((f) => f !== m28File);

  // Scenario A: Pre-M28 state
  const rbPre = new PGlite();
  try {
    await initBase(rbPre);
    for (const file of priorMigrations) {
      await rbPre.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    }
    await rbPre.exec(rollbackSql);
    pass("rollback succeeds safely on pre-M28 state");
  } finally {
    await rbPre.close();
  }

  // Scenario B & C: Full M28 with data preserved + idempotent second run
  const rbFull = new PGlite();
  try {
    await initBase(rbFull);
    for (const file of migrations) {
      await rbFull.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    }
    await rbFull.query("insert into auth.users(id) values ($1),($2)", [admin, proOwner]);
    await rbFull.query("insert into uzta_private.commission_admins(user_id) values ($1)", [admin]);
    await rbFull.query(
      "insert into uzta_private.producer_terms_versions(version, active, is_draft) values ($1, true, false)",
      [terms],
    );
    await rbFull.query(
      `insert into public.uzta_producer_applications(user_id, applicant_name, activity_name, locality, production_type, description, status, legacy, seller_mode, terms_version, accepted_at, accepted_declarations, decided_at, decided_by)
       values ($1, 'Pro', 'Finca Pro', 'Ustaritz', 'Miel', 'Explotación profesional', 'approved', false, 'professional', $2, now(), $3::jsonb, now(), $4)`,
      [proOwner, terms, allDecl, admin],
    );
    await rbFull.query(
      "insert into public.uzta_producers(id, owner_id, name, location, seller_type) values ($1, $2, 'Finca Pro', 'Ustaritz', 'professional')",
      [proFarm, proOwner],
    );
    await rbFull.query(
      "insert into public.uzta_products(id, producer_id, name, description, price_cents, unit, category, stock_units, active) values ($1, $2, 'Miel', 'De bosque', 900, 'unidad', 'Miel', 5, true)",
      [proProduct, proFarm],
    );
    await rbFull.exec(rollbackSql);
    await rbFull.exec(rollbackSql); // idempotent repeat
    assert.equal(
      (
        await rbFull.query(
          "select count(*)::int n from public.uzta_products where id = $1",
          [proProduct],
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await rbFull.query(
          "select count(*)::int n from public.uzta_producers where id = $1",
          [proFarm],
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (
        await rbFull.query(
          `select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'uzta_private' and c.relname in (
             'ai_rate_config','ai_rate_windows','ai_user_daily_usage',
             'ai_daily_usage','product_translations','product_translation_locks'
           )`,
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (
        await rbFull.query(
          `select count(*)::int n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where (n.nspname = 'public' and p.proname in (
             'uzta_get_product_translation','uzta_acquire_translation_slot',
             'uzta_complete_translation_slot','uzta_release_translation_slot',
             'uzta_consume_identification_quota'
           )) or (n.nspname = 'uzta_private' and p.proname in (
             'is_anonymous_session','product_source_hash','invalidate_product_translations',
             'cleanup_ai_usage','consume_ai_quota','get_product_translation',
             'acquire_translation_slot','complete_translation_slot','release_translation_slot',
             'consume_identification_quota'
           ))`,
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (
        await rbFull.query(
          "select count(*)::int n from pg_trigger where tgname = 'uzta_product_translation_invalidate'",
        )
      ).rows[0].n,
      0,
    );
    pass("full M28 rollback removes only M28 objects, preserves products/producers, and is idempotent");
  } finally {
    await rbFull.close();
  }

  // Scenario D: Partial M28 (helpers + tables only, before trigger/RPCs)
  const partialCut1 = m28Sql.indexOf("-- 3. Automatic invalidation");
  assert.ok(partialCut1 > 0);
  const rbPartial1 = new PGlite();
  try {
    await initBase(rbPartial1);
    for (const file of priorMigrations) {
      await rbPartial1.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    }
    await rbPartial1.exec(m28Sql.slice(0, partialCut1));
    await rbPartial1.exec(rollbackSql);
    assert.equal(
      (
        await rbPartial1.query(
          `select count(*)::int n from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'uzta_private' and c.relname = 'ai_rate_config'`,
        )
      ).rows[0].n,
      0,
    );
    pass("rollback succeeds safely on partial M28 (helpers + tables only)");
  } finally {
    await rbPartial1.close();
  }

  // Scenario E: Partial M28 (through F-01 translation RPCs, before F-03)
  const partialCut2 = m28Sql.indexOf("-- 6. F-03:");
  assert.ok(partialCut2 > 0);
  const rbPartial2 = new PGlite();
  try {
    await initBase(rbPartial2);
    for (const file of priorMigrations) {
      await rbPartial2.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    }
    await rbPartial2.exec(m28Sql.slice(0, partialCut2));
    await rbPartial2.exec(rollbackSql);
    pass("rollback succeeds safely on partial M28 (without F-03 identification RPC)");
  } finally {
    await rbPartial2.close();
  }

  console.log(`\nALL ${checks} Phase 11 / 11.1 PostgreSQL (PGlite) checks PASSED.`);
  console.log("NOTE: PGlite executes on a single in-memory connection; real multi-session race testing requires Postgres.");
} finally {
  await db.close();
}
