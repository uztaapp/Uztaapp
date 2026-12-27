// Disposable in-memory PostgreSQL only. No connection string, Docker or network.
import { PGlite } from "@electric-sql/pglite";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
const db = new PGlite();
let checks = 0;
const owner = "00000000-0000-4000-8000-000000000001";
const buyer = "00000000-0000-4000-8000-000000000002";
const stranger = "00000000-0000-4000-8000-000000000003";
const farm = "00000000-0000-4000-8000-000000000010";
const product = "00000000-0000-4000-8000-000000000020";
const hidden = "00000000-0000-4000-8000-000000000021";
const slot = "00000000-0000-4000-8000-000000000030";
const order = "00000000-0000-4000-8000-000000000040";
async function asUser(user, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      user,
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
async function denied(action, label) {
  await assert.rejects(action);
  checks++;
  console.log(`PASS ${label}`);
}
function pass(label) {
  checks++;
  console.log(`PASS ${label}`);
}
try {
  // Minimal Supabase auth/role fixture. Only this test process receives these roles.
  await db.exec(`create role anon nologin; create role authenticated nologin;create role service_role nologin bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
  // Storage API metadata fixture; no files, HTTP service or Supabase daemon.
  await db.exec(`create schema storage;
   create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
   create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,unique(bucket_id,name));
   alter table storage.objects enable row level security;
   grant usage on schema storage to anon,authenticated;
   grant select on storage.objects to anon,authenticated;
   grant insert,update,delete on storage.objects to authenticated;`);
  for (const file of (await readdir("supabase/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  pass("baseline migrations execute on empty PostgreSQL");
  await db.query("insert into auth.users(id) values ($1),($2),($3)", [
    owner,
    buyer,
    stranger,
  ]);
  const admin = "00000000-0000-4000-8000-000000000004";
  await db.query("insert into auth.users(id) values ($1)", [admin]);
  await db.query(
    "insert into uzta_private.commission_admins(user_id) values ($1)",
    [admin],
  );
  // Seed owner as a historical pre-M1 legacy producer application (no auth.uid()).
  const application = (
    await db.query(
      "insert into public.uzta_producer_applications(user_id,applicant_name,activity_name,locality,production_type,description,status,legacy,seller_mode,reason,decided_at,decided_by) values($1,'Productor local','Tienda de prueba','Bayona','Verduras','Producción propia de prueba aislada','approved',true,null,'Prueba aislada',now(),$2) returning id",
      [owner, admin],
    )
  ).rows[0].id;
  assert.ok(application);
  pass("historical legacy producer application seeded without modality");
  await asUser(
    owner,
    "insert into public.uzta_profiles(user_id,display_name) values($1,$2)",
    [owner, "Productor local"],
  );
  await asUser(
    owner,
    "insert into public.uzta_producers(id,owner_id,name,location) values($1,$2,$3,$4)",
    [farm, owner, "Tienda de prueba", "Bayona"],
  );
  await asUser(
    owner,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values($1,$2,'Tomates',280,'kg','Verduras',3)",
    [product, farm],
  );
  await asUser(
    owner,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units,active) values($1,$2,'Oculto',100,'kg','Verduras',1,false)",
    [hidden, farm],
  );
  await asUser(
    owner,
    "insert into public.uzta_pickup_slots(id,producer_id,starts_at,ends_at) values($1,$2,now()+interval '1 day',now()+interval '1 day 1 hour')",
    [slot, farm],
  );
  assert.equal(
    (await asAnon("select * from public.uzta_products")).rows.length,
    1,
  );
  pass("anonymous catalogue hides unpublished products");
  assert.equal(
    (await asUser(stranger, "select * from public.uzta_profiles")).rows.length,
    0,
  );
  pass("profiles are private to their owner");
  const tamper = await asUser(
    buyer,
    "update public.uzta_products set stock_units=100 where id=$1 returning id",
    [product],
  );
  assert.equal(tamper.rows.length, 0);
  pass("buyers cannot modify producer stock");
  assert.equal(
    (
      await asUser(
        buyer,
        "update public.uzta_profiles set user_id=$1 where user_id=$2 returning user_id",
        [buyer, owner],
      )
    ).rows.length,
    0,
  );
  pass("cross-user profile reassignment cannot affect another profile");
  const items = JSON.stringify([{ product_id: product, quantity: 2 }]);
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,$4)", [
    order,
    slot,
    items,
    "Mensaje de prueba",
  ]);
  let stored = (
    await asUser(buyer, "select * from public.uzta_orders where id=$1", [order])
  ).rows[0];
  assert.equal(Number(stored.total_cents), 560);
  assert.equal(
    (
      await db.query(
        "select stock_units from public.uzta_products where id=$1",
        [product],
      )
    ).rows[0].stock_units,
    1,
  );
  pass("reservation snapshots server prices and consumes stock atomically");
  const replySql =
    "insert into public.uzta_order_replies(order_id,body) values ($1,$2)";
  await denied(
    () => asUser(buyer, replySql, [order, "Prueba"]),
    "buyers cannot reply as the producer",
  );
  await denied(
    () => asUser(stranger, replySql, [order, "Prueba"]),
    "unrelated accounts cannot reply",
  );
  await asUser(owner, replySql, [order, "Nos vemos en la tienda"]);
  const readReply =
    "select body from public.uzta_order_replies where order_id=$1";
  assert.equal(
    (await asUser(buyer, readReply, [order])).rows[0].body,
    "Nos vemos en la tienda",
  );
  assert.equal(
    (await asUser(owner, readReply, [order])).rows[0].body,
    "Nos vemos en la tienda",
  );
  assert.equal((await asUser(stranger, readReply, [order])).rows.length, 0);
  await denied(
    () => asAnon(readReply, [order]),
    "anonymous accounts cannot read a reply",
  );
  await denied(
    () => asUser(owner, replySql, [order, "Duplicada"]),
    "a reservation keeps only one producer reply",
  );
  pass("only reservation participants can read the producer reply");
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,$4)", [
    order,
    slot,
    items,
    "Repetición",
  ]);
  assert.equal(
    (await db.query("select count(*)::int as n from public.uzta_orders"))
      .rows[0].n,
    1,
  );
  pass("repeated request does not double-reserve");
  await denied(
    () =>
      asUser(stranger, "select public.uzta_reserve_order($1,$2,$3::jsonb,$4)", [
        order,
        slot,
        items,
        "",
      ]),
    "another user cannot reuse a reservation identifier",
  );
  await denied(
    () =>
      asUser(
        buyer,
        "select public.uzta_reserve_order(gen_random_uuid(),$1,$2::jsonb,$3)",
        [slot, items, ""],
      ),
    "insufficient stock rejects the entire reservation",
  );
  assert.equal(
    (await db.query("select count(*)::int as n from public.uzta_orders"))
      .rows[0].n,
    1,
  );
  assert.equal(
    (
      await db.query(
        "select stock_units from public.uzta_products where id=$1",
        [product],
      )
    ).rows[0].stock_units,
    1,
  );
  pass("failed reservation rolls back order and stock changes");
  const partial = JSON.stringify([
    { product_id: product, quantity: 1 },
    { product_id: hidden, quantity: 1 },
  ]);
  await denied(
    () =>
      asUser(
        buyer,
        "select public.uzta_reserve_order(gen_random_uuid(),$1,$2::jsonb,$3)",
        [slot, partial, ""],
      ),
    "a failing second product rolls back the whole basket",
  );
  assert.equal(
    (
      await db.query(
        "select stock_units from public.uzta_products where id=$1",
        [product],
      )
    ).rows[0].stock_units,
    1,
  );
  pass("earlier inventory writes roll back after later item failure");
  await denied(
    () =>
      asAnon(
        `select public.uzta_reserve_order('${order}','${slot}','[]'::jsonb,'')`,
      ),
    "anonymous reservation RPC execution is denied",
  );
  assert.equal(
    (await asUser(stranger, "select * from public.uzta_orders")).rows.length,
    0,
  );
  assert.equal(
    (await asUser(stranger, "select * from public.uzta_order_items")).rows
      .length,
    0,
  );
  pass("unrelated users cannot read orders or lines");
  await denied(
    () => asAnon("select * from public.uzta_orders"),
    "anonymous order access is denied",
  );
  await denied(
    () =>
      asUser(
        buyer,
        "update public.uzta_orders set status='Completado' where id=$1",
        [order],
      ),
    "direct order status tampering is denied",
  );
  await denied(
    () => asUser(buyer, "select public.uzta_complete_order($1)", [order]),
    "customer cannot mark producer collection",
  );
  await asUser(owner, "select public.uzta_complete_order($1)", [order]);
  stored = (
    await asUser(buyer, "select * from public.uzta_orders where id=$1", [order])
  ).rows[0];
  assert.equal(stored.status, "Completado");
  pass("only the producer can complete collection");
  await asUser(
    owner,
    "update public.uzta_products set price_cents=990 where id=$1",
    [product],
  );
  assert.equal(
    (
      await asUser(
        buyer,
        "select unit_price_cents from public.uzta_order_items where order_id=$1",
        [order],
      )
    ).rows[0].unit_price_cents,
    280,
  );
  pass("price changes preserve past order snapshots");
  const photo1 = `${owner}/${farm}/${product}/${order}.webp`;
  const photo2 = `${owner}/${farm}/${hidden}/${order}.webp`;
  assert.equal(
    (
      await db.query(
        "select public from storage.buckets where id='uzta-product-photos'",
      )
    ).rows[0].public,
    false,
  );
  pass("product photo bucket is private");
  await denied(
    () =>
      asUser(
        buyer,
        "insert into storage.objects(bucket_id,name) values('uzta-product-photos',$1)",
        [photo1],
      ),
    "another account cannot upload under the producer namespace",
  );
  await asUser(
    owner,
    "insert into storage.objects(bucket_id,name) values('uzta-product-photos',$1),('uzta-product-photos',$2)",
    [photo1, photo2],
  );
  assert.equal((await asAnon("select * from storage.objects")).rows.length, 0);
  pass("unlinked uploaded photos remain private");
  await asUser(
    owner,
    "update public.uzta_products set photo_path=$1 where id=$2",
    [photo1, product],
  );
  assert.equal((await asAnon("select * from storage.objects")).rows.length, 1);
  pass("only a published product photo becomes readable for signing");
  await asUser(
    owner,
    "update public.uzta_products set photo_path=$1 where id=$2",
    [photo2, hidden],
  );
  assert.equal((await asAnon("select * from storage.objects")).rows.length, 1);
  assert.equal(
    (await asUser(owner, "select * from storage.objects")).rows.length,
    2,
  );
  pass("hidden product photos remain owner-only");
  await denied(
    () =>
      asUser(
        owner,
        "update public.uzta_products set photo_path=$1 where id=$2",
        [photo2, product],
      ),
    "a photo cannot be attached to a different product",
  );
  await denied(
    () =>
      asUser(
        owner,
        "update public.uzta_products set photo_path=$1 where id=$2",
        [`${owner}/${farm}/${product}/${slot}.webp`, product],
      ),
    "a missing file cannot be attached to a product",
  );
  assert.equal(
    (
      await asUser(
        owner,
        "delete from storage.objects where name=$1 returning id",
        [photo1],
      )
    ).rows.length,
    0,
  );
  assert.equal(
    (
      await asUser(
        owner,
        "update storage.objects set name=$1 where name=$2 returning id",
        [`${owner}/${farm}/${product}/${slot}.webp`, photo1],
      )
    ).rows.length,
    0,
  );
  pass(
    "existing photo objects cannot be deleted or overwritten through the app",
  );
  await asUser(
    owner,
    "update public.uzta_products set active=false where id=$1",
    [product],
  );
  assert.equal((await asAnon("select * from storage.objects")).rows.length, 0);
  pass("withdrawing a product prevents new anonymous access to its photo");
  await asUser(
    owner,
    "update public.uzta_producers set public_latitude=43.456789,public_longitude=-1.456789 where id=$1",
    [farm],
  );
  const point = (
    await asAnon(
      "select public_latitude,public_longitude from public.uzta_producers",
    )
  ).rows[0];
  assert.equal(Number(point.public_latitude), 43.456789);
  assert.equal(Number(point.public_longitude), -1.456789);
  pass("public producer coordinates are stored with six decimal places");
  await asUser(
    owner,
    "update public.uzta_producers set seller_type='private' where id=$1",
    [farm],
  );
  const privatePoint = (
    await asAnon(
      "select public_latitude,public_longitude from public.uzta_producers",
    )
  ).rows[0];
  assert.equal(Number(privatePoint.public_latitude), 43.46);
  assert.equal(Number(privatePoint.public_longitude), -1.46);
  await asUser(
    owner,
    "update public.uzta_producers set public_latitude=43.456123,public_longitude=-1.456123 where id=$1",
    [farm],
  );
  assert.equal(
    Number(
      (await asAnon("select public_latitude from public.uzta_producers"))
        .rows[0].public_latitude,
    ),
    43.46,
  );
  pass(
    "private seller conversion and direct coordinate writes never expose precise home points",
  );
  assert.equal(
    (
      await asUser(
        stranger,
        "update public.uzta_producers set seller_type='professional' where id=$1 returning id",
        [farm],
      )
    ).rows.length,
    0,
  );
  pass("another account cannot reclassify a seller");
  await asUser(
    owner,
    "update public.uzta_products set active=true, description='Cosecha del día' where id=$1",
    [product],
  );
  assert.equal(
    (
      await asAnon("select description from public.uzta_products where id=$1", [
        product,
      ])
    ).rows[0].description,
    "Cosecha del día",
  );
  pass("product descriptions use the existing product and ownership policies");
  await asUser(
    owner,
    "update public.uzta_products set stock_units=2 where id=$1",
    [product],
  );
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,$4)", [
    "00000000-0000-4000-8000-000000000099",
    slot,
    JSON.stringify([{ product_id: product, quantity: 1 }]),
    "Private seller reservation",
  ]);
  assert.equal(
    Number(
      (
        await db.query(
          "select stock_units from public.uzta_products where id=$1",
          [product],
        )
      ).rows[0].stock_units,
    ),
    1,
  );
  pass("private sellers use the same atomic stock and reservation flow");

  await denied(
    () =>
      asUser(
        owner,
        "update public.uzta_producers set seller_type='admin' where id=$1",
        [farm],
      ),
    "seller type cannot become an administrator role",
  );
  await asUser(
    owner,
    "update public.uzta_producers set seller_type='professional' where id=$1",
    [farm],
  );

  await denied(
    () =>
      asUser(
        owner,
        "update public.uzta_producers set public_latitude=100 where id=$1",
        [farm],
      ),
    "out-of-range producer coordinates are rejected",
  );
  await denied(
    () =>
      asUser(
        owner,
        "update public.uzta_producers set public_latitude=null where id=$1",
        [farm],
      ),
    "half-empty public coordinates are rejected",
  );
  const rls = await db.query(
    "select relname,relrowsecurity from pg_class where relname like 'uzta_%' and relkind='r'",
  );
  assert.equal(rls.rows.length, 18);
  assert.ok(rls.rows.every((r) => r.relrowsecurity));
  pass(
    "RLS enabled on all eighteen application tables, including order replies",
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'uzta_%' and p.prosecdef",
      )
    ).rows[0].n,
    0,
  );
  pass(
    "no privileged definer implementation is placed in the exposed public schema",
  );

  const batchSellers = ["51", "52"].map(
    (id) => `00000000-0000-4000-8000-0000000000${id}`,
  );
  const batchProducts = ["61", "62"].map(
    (id) => `00000000-0000-4000-8000-0000000000${id}`,
  );
  const batchSlots = ["71", "72"].map(
    (id) => `00000000-0000-4000-8000-0000000000${id}`,
  );
  const batchIds = ["81", "82"].map(
    (id) => `00000000-0000-4000-8000-0000000000${id}`,
  );
  for (const index of [0, 1]) {
    await db.query(
      "insert into public.uzta_producers(id,owner_id,name,location) values($1,$2,$3,'Bayona')",
      [batchSellers[index], owner, `Productor de prueba ${index}`],
    );
    await db.query(
      "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values($1,$2,'Tomates',280,'kg','Verduras',3)",
      [batchProducts[index], batchSellers[index]],
    );
    await db.query(
      "insert into public.uzta_pickup_slots(id,producer_id,starts_at,ends_at) values($1,$2,now()+interval '1 day',now()+interval '1 day 1 hour')",
      [batchSlots[index], batchSellers[index]],
    );
  }
  const batch = batchIds.map((id, index) => ({
    id,
    slot: batchSlots[index],
    preference: "EUR",
    items: [
      { product_id: batchProducts[index], quantity: index === 1 ? 4 : 1 },
    ],
  }));
  const reserveBatch = () =>
    asUser(buyer, "select public.uzta_reserve_orders($1::jsonb) as ids", [
      JSON.stringify(batch),
    ]);
  const stock = async () =>
    (
      await db.query(
        "select stock_units from public.uzta_products where id=any($1::uuid[]) order by id",
        [batchProducts],
      )
    ).rows.map((row) => Number(row.stock_units));
  await denied(
    reserveBatch,
    "mixed checkout rolls back when the second producer has insufficient stock",
  );
  assert.deepEqual(await stock(), [3, 3]);
  assert.equal(
    (
      await db.query(
        "select id from public.uzta_orders where id=any($1::uuid[])",
        [batchIds],
      )
    ).rows.length,
    0,
  );
  batch[1].items[0].quantity = 1;
  assert.deepEqual((await reserveBatch()).rows[0].ids, batchIds);
  assert.deepEqual((await reserveBatch()).rows[0].ids, batchIds);
  assert.deepEqual(await stock(), [2, 2]);
  pass(
    "mixed checkout returns one reservation per producer and retries do not decrement stock again",
  );

  const weeklyFarm = "00000000-0000-4000-8000-000000000070";
  const weeklyProduct = "00000000-0000-4000-8000-000000000071";
  const weeklyOrder = "00000000-0000-4000-8000-000000000072";
  const weeklyHours = JSON.stringify(
    [1, 2, 3, 4, 5].map((day) => ({ day, start: "10:00", end: "15:00" })),
  );
  await asUser(
    owner,
    "insert into public.uzta_producers(id,owner_id,name,location,opening_hours) values($1,$2,'Horario semanal','Bayona',$3::jsonb)",
    [weeklyFarm, owner, weeklyHours],
  );
  const weeklySlots = (
    await asAnon(
      "select id, starts_at, ends_at from public.uzta_pickup_slots where producer_id=$1 and active order by starts_at",
      [weeklyFarm],
    )
  ).rows;
  assert.ok(weeklySlots.length >= 95 && weeklySlots.length <= 100);
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.uzta_pickup_slots where producer_id=$1 and active and (extract(isodow from starts_at at time zone 'Europe/Madrid') not between 1 and 5 or (starts_at at time zone 'Europe/Madrid')::time < '10:00'::time or (ends_at at time zone 'Europe/Madrid')::time > '15:00'::time or ends_at-starts_at <> interval '1 hour')",
        [weeklyFarm],
      )
    ).rows[0].n,
    0,
  );
  pass(
    "a saved weekly schedule publishes bookable weekday pickups in local time",
  );
  await db.exec("select uzta_private.refresh_opening_pickups()");
  assert.deepEqual(
    (
      await asAnon(
        "select id, starts_at, ends_at from public.uzta_pickup_slots where producer_id=$1 and active order by starts_at",
        [weeklyFarm],
      )
    ).rows,
    weeklySlots,
  );
  pass(
    "renewing weekly pickups keeps slot identities and does not duplicate them",
  );
  await asUser(
    owner,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values($1,$2,'Lechuga',200,'unidad','Verduras',3)",
    [weeklyProduct, weeklyFarm],
  );
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,'')", [
    weeklyOrder,
    weeklySlots[0].id,
    JSON.stringify([{ product_id: weeklyProduct, quantity: 1 }]),
  ]);
  const weeklyReceipt = (
    await asUser(
      buyer,
      "select pickup_starts_at,pickup_ends_at from public.uzta_orders where id=$1",
      [weeklyOrder],
    )
  ).rows[0];
  assert.deepEqual(weeklyReceipt.pickup_starts_at, weeklySlots[0].starts_at);
  pass("the existing checkout reserves a generated weekly pickup");
  await asUser(
    owner,
    "update public.uzta_producers set opening_hours='[]'::jsonb where id=$1",
    [weeklyFarm],
  );
  assert.equal(
    (
      await asAnon(
        "select id from public.uzta_pickup_slots where producer_id=$1 and active",
        [weeklyFarm],
      )
    ).rows.length,
    0,
  );
  assert.deepEqual(
    (
      await asUser(
        buyer,
        "select pickup_starts_at,pickup_ends_at from public.uzta_orders where id=$1",
        [weeklyOrder],
      )
    ).rows[0],
    weeklyReceipt,
  );
  await denied(
    () =>
      asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,'')", [
        "00000000-0000-4000-8000-000000000073",
        weeklySlots[0].id,
        JSON.stringify([{ product_id: weeklyProduct, quantity: 1 }]),
      ]),
    "retiring weekly hours blocks new bookings and preserves existing collection times",
  );
  await denied(
    () => asAnon("select uzta_private.refresh_opening_pickups()"),
    "visitors cannot call the privileged schedule maintenance function",
  );

  const combinedProduct = "00000000-0000-4000-8000-000000000074";
  const combinedHours = [
    { day: 1, start: "09:00", end: "12:00" },
    { day: 5, start: "14:00", end: "17:00" },
  ];
  const combinedPayload = {
    id: combinedProduct,
    producer_id: weeklyFarm,
    name: "Producto con horario",
    price_cents: 420,
    unit: "kg",
    category: "Verduras",
    stock_units: 4,
    active: true,
    featured: true,
  };
  const saveCombined = (actor, payload, hours) =>
    asUser(
      actor,
      "select public.uzta_save_product_with_hours($1::jsonb,$2::jsonb)",
      [JSON.stringify(payload), JSON.stringify(hours)],
    );
  await saveCombined(owner, combinedPayload, combinedHours);
  assert.equal(
    (
      await db.query("select name from public.uzta_products where id=$1", [
        combinedProduct,
      ])
    ).rows[0].name,
    combinedPayload.name,
  );
  assert.deepEqual(
    (
      await db.query(
        "select opening_hours from public.uzta_producers where id=$1",
        [weeklyFarm],
      )
    ).rows[0].opening_hours,
    combinedHours,
  );
  assert.ok(
    (
      await asAnon(
        "select id from public.uzta_pickup_slots where producer_id=$1 and active",
        [weeklyFarm],
      )
    ).rows.length > 0,
  );
  pass(
    "publishing a product atomically saves shared daily hours and generates buyer pickup slots",
  );
  await denied(
    () =>
      saveCombined(owner, { ...combinedPayload, price_cents: -1 }, [
        { day: 2, start: "10:00", end: "11:00" },
      ]),
    "an invalid product rolls back the shared schedule update",
  );
  assert.deepEqual(
    (
      await db.query(
        "select opening_hours from public.uzta_producers where id=$1",
        [weeklyFarm],
      )
    ).rows[0].opening_hours,
    combinedHours,
  );
  await denied(
    () =>
      saveCombined(stranger, { ...combinedPayload, name: "Unauthorized" }, []),
    "another account cannot change a producer schedule via product publishing",
  );
  await denied(
    () =>
      asAnon(
        "select public.uzta_save_product_with_hours($1::jsonb,$2::jsonb)",
        [JSON.stringify(combinedPayload), "[]"],
      ),
    "signed-out visitors cannot publish products or hours",
  );
  await denied(
    () =>
      saveCombined(
        owner,
        { ...combinedPayload, created_at: "2000-01-01" },
        combinedHours,
      ),
    "combined publication accepts only supported product fields",
  );

  // ---- M1 / M2 / M3 seller applications, guards, and suspension lifecycle ----
  const proUser = "00000000-0000-4000-8000-000000000091";
  const privUser = "00000000-0000-4000-8000-000000000092";
  const proFarm = "00000000-0000-4000-8000-0000000000a1";
  const privFarm = "00000000-0000-4000-8000-0000000000a2";
  const privVeg = "00000000-0000-4000-8000-0000000000b1";
  const privSlot = "00000000-0000-4000-8000-0000000000c1";
  const privOrder = "00000000-0000-4000-8000-0000000000d1";
  await db.query("insert into auth.users(id) values ($1),($2)", [
    proUser,
    privUser,
  ]);
  const allDecl = JSON.stringify({
    truthful: true,
    meetsRequirements: true,
    productResponsibility: true,
    legalCompliance: true,
    understandsPlatform: true,
    acceptsCommission: true,
    understandsHandling: true,
  });
  const missingDecl = JSON.stringify({
    truthful: true,
    meetsRequirements: true,
    productResponsibility: false,
    legalCompliance: true,
    understandsPlatform: true,
    acceptsCommission: true,
    understandsHandling: true,
  });
  const submitSql =
    "select public.uzta_submit_seller_application($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb) id";
  // Legacy uzta_request_producer bypass is closed for both authenticated and anon roles
  await denied(
    () =>
      asUser(
        privUser,
        "select public.uzta_request_producer('Intento bypass','Baiona','Verduras','Intento sin declaraciones')",
      ),
    "authenticated users cannot bypass seller declarations via uzta_request_producer",
  );
  await denied(
    () =>
      asAnon(
        "select public.uzta_request_producer('Intento anon','Baiona','Verduras','Intento anon')",
      ),
    "anonymous visitors cannot call uzta_request_producer",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "insert into public.uzta_producer_applications(user_id,activity_name,locality,production_type,description,legacy,seller_mode) values($1,'Fake legacy','Baiona','Verduras','Fake',true,null)",
        [privUser],
      ),
    "authenticated users cannot forge legacy=true applications",
  );
  await denied(
    () =>
      db.query(
        "insert into public.uzta_producer_applications(user_id,activity_name,locality,production_type,description,legacy,seller_mode) values($1,'Null mode','Baiona','Verduras','Null mode',false,null)",
        [privUser],
      ),
    "non-legacy applications without seller_mode are rejected by trigger",
  );

  // Draft legal terms cannot be used to submit new applications
  await denied(
    () =>
      asUser(privUser, submitSql, [
        "private",
        "Ane Larrea",
        "",
        "ane@example.test",
        "+33 6 99 88 77 66",
        "Baiona",
        "Huerto doméstico",
        "Tomates",
        "Excedentes de huerta familiar.",
        "Huerto de 30m2 con tomates propios.",
        "Fotos disponibles",
        "",
        "draft-2026-12-26",
        allDecl,
      ]),
    "seller application rejects draft legal terms version",
  );

  // Insert a test-only approved (non-draft) terms version in disposable memory DB
  const testTerms = "test-approved-2026-12-26";
  await db.query(
    "insert into uzta_private.producer_terms_versions(version,active,is_draft) values($1,true,false)",
    [testTerms],
  );

  await denied(
    () =>
      asAnon(submitSql, [
        "private",
        "Ane",
        "",
        "ane@example.test",
        "600111222",
        "Baiona",
        "Huerta",
        "Tomates",
        "Excedentes de huerta familiar.",
        "Huerto de 30m2 con tomates propios.",
        "Fotos disponibles",
        "",
        testTerms,
        allDecl,
      ]),
    "unauthenticated users cannot submit seller applications",
  );
  await denied(
    () =>
      asUser(privUser, submitSql, [
        "private",
        "Ane",
        "",
        "ane@example.test",
        "600111222",
        "Baiona",
        "Huerta",
        "Tomates",
        "Excedentes de huerta familiar.",
        "Huerto de 30m2 con tomates propios.",
        "Fotos disponibles",
        "",
        testTerms,
        missingDecl,
      ]),
    "seller application rejects incomplete mandatory declarations",
  );
  await denied(
    () =>
      asUser(privUser, submitSql, [
        "private",
        "Ane",
        "",
        "ane@example.test",
        "600111222",
        "Baiona",
        "Huerta",
        "Tomates",
        "Excedentes de huerta familiar.",
        "Huerto de 30m2 con tomates propios.",
        "Fotos disponibles",
        "",
        "unknown-version",
        allDecl,
      ]),
    "seller application rejects invalid terms versions",
  );

  // Strict contact validation checks (email, phone, website URL)
  for (const [label, email, phone, url] of [
    ["malformed email", "a@", "+33 6 00 11 22 33", ""],
    ["punctuation-only phone", "ane@example.test", "------", ""],
    ["empty-host URL", "ane@example.test", "+33 6 00 11 22 33", "https://"],
    [
      "userinfo-in-URL",
      "ane@example.test",
      "+33 6 00 11 22 33",
      "https://user:pass@example.test",
    ],
    [
      "out-of-range-port-URL",
      "ane@example.test",
      "+33 6 00 11 22 33",
      "https://finca.example.test:99999/tienda",
    ],
  ]) {
    await denied(
      () =>
        asUser(privUser, submitSql, [
          "private",
          "Ane Larrea",
          "",
          email,
          phone,
          "Baiona",
          "Huerto doméstico",
          "Tomates",
          "Excedentes de huerta familiar.",
          "Huerto de 30m2 con tomates propios.",
          "Fotos disponibles",
          url,
          testTerms,
          allDecl,
        ]),
      `seller application rejects ${label}`,
    );
  }

  const proAppId = (
    await asUser(proUser, submitSql, [
      "professional",
      "Mikel Etxeberria",
      "Finca Mikel",
      "mikel@example.test",
      "+33 6 00 11 22 33",
      "Ustaritz",
      "Agricultura y miel",
      "Verduras, miel, huevos",
      "Explotación familiar registrada con venta directa.",
      "",
      "Registro agrícola disponible",
      "https://finca.example.test:8080/tienda",
      testTerms,
      allDecl,
    ])
  ).rows[0].id;
  const privAppId = (
    await asUser(privUser, submitSql, [
      "private",
      "Ane Larrea",
      "",
      "ane@example.test",
      "+33 6 99 88 77 66",
      "Baiona",
      "Huerto doméstico",
      "Tomates y manzanas",
      "Pequeño huerto familiar sin venta comercial.",
      "Solo excedentes de temporada de nuestro propio huerto.",
      "Podemos enviar fotos de la huerta",
      "",
      testTerms,
      allDecl,
    ])
  ).rows[0].id;
  const proRow = (
    await db.query(
      "select accepted_at, shown_commission_bps from public.uzta_producer_applications where id=$1",
      [proAppId],
    )
  ).rows[0];
  const privRow = (
    await db.query(
      "select accepted_at, shown_commission_bps from public.uzta_producer_applications where id=$1",
      [privAppId],
    )
  ).rows[0];
  assert.ok(proRow.accepted_at && privRow.accepted_at);
  assert.equal(proRow.shown_commission_bps, 300);
  assert.equal(privRow.shown_commission_bps, 500);
  pass("server records accepted_at and computes 3%/5% planned commission bps");

  // Trigger blocks mutating legacy flag on update
  await denied(
    () =>
      db.query(
        "update public.uzta_producer_applications set legacy=true where id=$1",
        [privAppId],
      ),
    "legacy flag cannot be modified on update",
  );

  // Commission config remains 0 and inactive!
  const commCfg = (
    await db.query(
      "select rate_bps, commercial_reviewed, rate_bps_professional, rate_bps_private from uzta_private.commission_config where singleton",
    )
  ).rows[0];
  assert.equal(commCfg.rate_bps, 0);
  assert.equal(commCfg.commercial_reviewed, false);
  assert.equal(commCfg.rate_bps_professional, null);
  assert.equal(commCfg.rate_bps_private, null);
  pass("commission_config remains 0 and unreviewed");

  const proChecks = JSON.stringify({
    activity_verified: true,
    own_or_declared_origin: true,
    categories_coherent: true,
    info_reviewed: true,
  });
  const privChecks = JSON.stringify({
    own_production: true,
    genuine_surplus: true,
    no_resale: true,
    allowed_categories: true,
    info_reviewed: true,
  });
  await denied(
    () =>
      asUser(
        privUser,
        "select public.uzta_review_producer($1,'approved','auto',$2::jsonb)",
        [privAppId, privChecks],
      ),
    "applicants cannot self-approve",
  );
  await denied(
    () =>
      asUser(
        admin,
        "select public.uzta_review_producer($1,'needs_info','')",
        [privAppId],
      ),
    "needs_info requires a reason",
  );
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'needs_info','Aclara tamaño del huerto',null,'Nota interna secreta')",
    [privAppId],
  );
  const myView = (
    await asUser(
      privUser,
      "select public.uzta_get_my_seller_application() app",
    )
  ).rows[0].app;
  assert.equal(myView.status, "needs_info");
  assert.equal(myView.reason, "Aclara tamaño del huerto");
  assert.equal(JSON.stringify(myView).includes("Nota interna secreta"), false);
  pass("applicant sees needs_info reason but never internal admin notes");

  await denied(
    () =>
      asUser(privUser, "select public.uzta_admin_application_events($1)", [
        privAppId,
      ]),
    "applicants cannot read admin-only audit events",
  );
  await denied(
    () =>
      asUser(privUser, "select uzta_private.admin_application_events($1)", [
        privAppId,
      ]),
    "non-admin direct call to uzta_private.admin_application_events raises 42501",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "select public.uzta_reply_seller_application($1,'Respuesta','{\"seller_mode\":\"professional\"}'::jsonb)",
        [privAppId],
      ),
    "applicant reply cannot tamper with seller_mode",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "select public.uzta_reply_seller_application($1,'Respuesta','{\"description\":\"Corta\"}'::jsonb)",
        [privAppId],
      ),
    "applicant reply enforces minimum description length (10 chars)",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "select public.uzta_reply_seller_application($1,'Respuesta',$2::jsonb)",
        [privAppId, JSON.stringify({ description: "x".repeat(1201) })],
      ),
    "applicant reply enforces maximum description length (1200 chars)",
  );
  await asUser(
    privUser,
    "select public.uzta_reply_seller_application($1,'Son 40 m2 familiares','{\"surplus_justification\":\"Huerto familiar de 40 m2 con tomates y calabacines.\"}'::jsonb)",
    [privAppId],
  );
  const afterReplyRow = (
    await db.query(
      "select status, reason, decided_at, decided_by, applicant_reply, applicant_replied_at from public.uzta_producer_applications where id=$1",
      [privAppId],
    )
  ).rows[0];
  assert.equal(afterReplyRow.status, "pending");
  assert.equal(afterReplyRow.reason, "");
  assert.equal(afterReplyRow.decided_at, null);
  assert.equal(afterReplyRow.decided_by, null);
  assert.equal(afterReplyRow.applicant_reply, "Son 40 m2 familiares");
  assert.ok(afterReplyRow.applicant_replied_at);
  pass("needs_info reply clears stale decision fields while recording applicant_replied_at");

  // Full 900-char applicant_reply must be preserved in producer_application_events.reason without truncation
  const longReply = "Detalle completo del huerto. " + "r".repeat(870);
  assert.ok(longReply.length > 500 && longReply.length <= 1000);
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'needs_info','Confirma variedad',null,'')",
    [proAppId],
  );
  await asUser(
    proUser,
    "select public.uzta_reply_seller_application($1,$2,'{}'::jsonb)",
    [proAppId, longReply],
  );
  const proEvents = (
    await asUser(admin, "select public.uzta_admin_application_events($1) ev", [
      proAppId,
    ])
  ).rows[0].ev;
  assert.ok(
    proEvents.some(
      (e) => e.event_type === "applicant_reply" && e.reason === longReply,
    ),
  );
  pass("applicant_reply up to 1000 chars is preserved intact in audit timeline");

  // Non-legacy seller_mode cannot be NULL via INSERT (even with trigger disabled) or UPDATE (trigger + CHECK)
  const badUser = "00000000-0000-4000-8000-000000000093";
  await db.query("insert into auth.users(id) values ($1)", [badUser]);
  await db.exec("alter table public.uzta_producer_applications disable trigger uzta_producer_application_legacy_guard");
  await denied(
    () =>
      db.query(
        "insert into public.uzta_producer_applications(user_id,applicant_name,activity_name,locality,production_type,description,status,legacy,seller_mode) values($1,'Bad user','Bad row','Baiona','Verduras','Inconsistent row','pending',false,null)",
        [badUser],
      ),
    "table CHECK rejects non-legacy INSERT with NULL seller_mode even when trigger is disabled",
  );
  await db.exec("alter table public.uzta_producer_applications enable trigger uzta_producer_application_legacy_guard");
  await denied(
    () =>
      db.query(
        "update public.uzta_producer_applications set seller_mode=null where id=$1",
        [privAppId],
      ),
    "UPDATE cannot clear seller_mode to NULL on a non-legacy application",
  );

  // review_producer refuses to approve non-legacy row missing consent OR referencing a draft terms version
  const draftBadId = (
    await db.query(
      "insert into public.uzta_producer_applications(user_id,applicant_name,activity_name,locality,production_type,description,status,legacy,seller_mode,terms_version,accepted_at,accepted_declarations) values($1,'Draft user','Draft row','Baiona','Verduras','Draft terms row','pending',false,'private','draft-2026-12-26',now(),$2::jsonb) returning id",
      [badUser, allDecl],
    )
  ).rows[0].id;
  await denied(
    () =>
      asUser(
        admin,
        "select public.uzta_review_producer($1,'approved','Intento',$2::jsonb)",
        [draftBadId, privChecks],
      ),
    "admin cannot approve non-legacy row whose terms_version is still a draft",
  );
  await db.query("delete from public.uzta_producer_applications where id=$1", [
    draftBadId,
  ]);

  // approved_seller_mode() still fails closed (42501) on a corrupted approved non-legacy row
  // (temporarily bypass CHECK + trigger solely to test defense-in-depth, then restore immediately)
  await db.exec("alter table public.uzta_producer_applications drop constraint uzta_application_non_legacy_mode_required");
  await db.exec("alter table public.uzta_producer_applications disable trigger uzta_producer_application_legacy_guard");
  try {
    const badAppId = (
      await db.query(
        "insert into public.uzta_producer_applications(user_id,applicant_name,activity_name,locality,production_type,description,status,legacy,seller_mode) values($1,'Bad user','Bad row','Baiona','Verduras','Inconsistent row','approved',false,null) returning id",
        [badUser],
      )
    ).rows[0].id;
    await db.exec("alter table public.uzta_producer_applications enable trigger uzta_producer_application_legacy_guard");
    await denied(
      () =>
        asUser(
          badUser,
          "insert into public.uzta_producers(id,owner_id,name,location) values(gen_random_uuid(),$1,'Bad Farm','Baiona')",
          [badUser],
        ),
      "corrupted approved non-legacy row with NULL seller_mode fails closed on store insert",
    );
    await db.query("delete from public.uzta_producer_applications where id=$1", [
      badAppId,
    ]);
  } finally {
    await db.exec("alter table public.uzta_producer_applications enable trigger uzta_producer_application_legacy_guard");
    await db.exec("alter table public.uzta_producer_applications add constraint uzta_application_non_legacy_mode_required check (legacy or seller_mode is not null)");
  }
  await db.query("delete from auth.users where id=$1", [badUser]);

  await denied(
    () =>
      asUser(
        admin,
        "select public.uzta_review_producer($1,'approved','ok','{\"own_production\":true}'::jsonb)",
        [privAppId],
      ),
    "admin cannot approve a private seller without complete checklist",
  );
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'approved','Verificado',$2::jsonb,'Checklist ok')",
    [privAppId, privChecks],
  );
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'approved','Verificado pro',$2::jsonb,'Pro ok')",
    [proAppId, proChecks],
  );
  const adminEvents = (
    await asUser(admin, "select public.uzta_admin_application_events($1) ev", [
      privAppId,
    ])
  ).rows[0].ev;
  assert.ok(adminEvents.some((e) => e.internal_note === "Nota interna secreta"));
  assert.ok(adminEvents.some((e) => e.reason === "Aclara tamaño del huerto" && e.to_status === "needs_info"));
  assert.ok(adminEvents.some((e) => e.event_type === "applicant_reply"));
  assert.ok(adminEvents.some((e) => e.checks?.no_resale === true));
  pass("admin audit history retains original needs_info reason, internal notes, replies, and checklists");

  // Seller mode lock & coordinate rounding trigger ordering
  await denied(
    () =>
      asUser(
        privUser,
        "insert into public.uzta_producers(id,owner_id,name,location,seller_type) values($1,$2,'Huerto Ane','Baiona','professional')",
        [privFarm, privUser],
      ),
    "private seller cannot create a store as professional",
  );
  await asUser(
    privUser,
    "insert into public.uzta_producers(id,owner_id,name,location,public_latitude,public_longitude) values($1,$2,'Huerto Ane','Baiona',43.49291,-1.47482)",
    [privFarm, privUser],
  );
  const storedPrivFarm = (
    await db.query(
      "select seller_type, public_latitude, public_longitude from public.uzta_producers where id=$1",
      [privFarm],
    )
  ).rows[0];
  assert.equal(storedPrivFarm.seller_type, "private");
  assert.equal(Number(storedPrivFarm.public_latitude), 43.49);
  assert.equal(Number(storedPrivFarm.public_longitude), -1.47);
  pass("private seller store locks seller_type and rounds coordinates automatically");
  await denied(
    () =>
      asUser(
        privUser,
        "update public.uzta_producers set seller_type='professional' where id=$1",
        [privFarm],
      ),
    "private seller cannot switch seller_type to professional after creation",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "update public.uzta_producers set seller_type=null where id=$1",
        [privFarm],
      ),
    "private seller cannot clear seller_type from non-null to NULL on update",
  );

  // Updating ONLY coordinates on a pre-existing private farm with seller_type = NULL
  // triggers uzta_00_producer_seller_mode_guard to fill seller_type='private' and rounds coordinates
  await db.exec("alter table public.uzta_producers disable trigger uzta_00_producer_seller_mode_guard");
  await db.query("update public.uzta_producers set seller_type=null where id=$1", [privFarm]);
  await db.exec("alter table public.uzta_producers enable trigger uzta_00_producer_seller_mode_guard");
  await asUser(
    privUser,
    "update public.uzta_producers set public_latitude=43.51987, public_longitude=-1.49876 where id=$1",
    [privFarm],
  );
  const roundedOnCoordsOnly = (
    await db.query(
      "select seller_type, public_latitude, public_longitude from public.uzta_producers where id=$1",
      [privFarm],
    )
  ).rows[0];
  assert.equal(roundedOnCoordsOnly.seller_type, "private");
  assert.equal(Number(roundedOnCoordsOnly.public_latitude), 43.52);
  assert.equal(Number(roundedOnCoordsOnly.public_longitude), -1.5);
  pass("coordinate-only update on NULL seller_type private farm locks modality and rounds coords");

  // Category guards (insert + update + RPC)
  await asUser(
    proUser,
    "insert into public.uzta_producers(id,owner_id,name,location,seller_type) values($1,$2,'Finca Mikel','Ustaritz','professional')",
    [proFarm, proUser],
  );
  await asUser(
    proUser,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values(gen_random_uuid(),$1,'Miel de bosque',900,'unidad','Miel',5)",
    [proFarm],
  );
  pass("professional producer keeps access to all allowed categories");
  for (const forbidden of ["Huevos", "Miel", "Conservas", "Lácteos", "Carne"]) {
    await denied(
      () =>
        asUser(
          privUser,
          "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values(gen_random_uuid(),$1,'No permitido',400,'unidad',$2,2)",
          [privFarm, forbidden],
        ),
      `private seller cannot publish ${forbidden}`,
    );
  }
  await asUser(
    privUser,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values($1,$2,'Tomates',300,'kg','Verduras',4)",
    [privVeg, privFarm],
  );
  await asUser(
    privUser,
    "update public.uzta_products set category='Frutas' where id=$1",
    [privVeg],
  );
  await denied(
    () =>
      asUser(
        privUser,
        "update public.uzta_products set category='Huevos' where id=$1",
        [privVeg],
      ),
    "private seller cannot reclassify existing product to excluded category",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "select public.uzta_save_product_with_hours($1::jsonb,'[]'::jsonb)",
        [
          JSON.stringify({
            id: privVeg,
            producer_id: privFarm,
            name: "Tomates",
            price_cents: 300,
            unit: "kg",
            category: "Miel",
            stock_units: 4,
            active: true,
            featured: true,
          }),
        ],
      ),
    "private seller cannot bypass category guard via RPC",
  );

  // Diagnostic helper detects pre-existing incompatible private-seller products without deleting them
  await db.exec("alter table public.uzta_products disable trigger uzta_product_private_category_guard");
  const legacyPrivHoney = (
    await db.query(
      "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values(gen_random_uuid(),$1,'Miel previa',800,'unidad','Miel',1) returning id",
      [privFarm],
    )
  ).rows[0].id;
  await db.exec("alter table public.uzta_products enable trigger uzta_product_private_category_guard");
  const incompat = (
    await db.query("select * from uzta_private.check_private_seller_incompatible_products()")
  ).rows;
  assert.ok(incompat.some((r) => r.product_id === legacyPrivHoney && r.category === "Miel"));
  await db.query("delete from public.uzta_products where id=$1", [legacyPrivHoney]);
  pass("diagnostic query detects incompatible private-seller products without deleting them");

  // Suspended seller: catalog blocked, buyer retains rights, seller reads & can cancel pending order
  // and cannot insert new order replies via RLS while reading existing replies remains intact.
  await asUser(
    privUser,
    "insert into public.uzta_pickup_slots(id,producer_id,starts_at,ends_at) values($1,$2,now()+interval '2 days',now()+interval '2 days 1 hour')",
    [privSlot, privFarm],
  );
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,'Paso por la tarde')", [
    privOrder,
    privSlot,
    JSON.stringify([{ product_id: privVeg, quantity: 2 }]),
  ]);
  await asUser(
    privUser,
    "insert into public.uzta_order_replies(order_id,body) values($1,'Perfecto, te espero')",
    [privOrder],
  );
  await denied(
    () =>
      asUser(admin, "select public.uzta_review_producer($1,'suspended','')", [
        privAppId,
      ]),
    "suspension requires a reason",
  );
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'suspended','Revisión de incidencia')",
    [privAppId],
  );
  assert.equal(
    (
      await asAnon(
        "select id from public.uzta_products where producer_id=$1",
        [privFarm],
      )
    ).rows.length,
    0,
  );
  await denied(
    () =>
      asUser(
        privUser,
        "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values(gen_random_uuid(),$1,'Peras',250,'kg','Frutas',3)",
        [privFarm],
      ),
    "suspended seller cannot publish new products",
  );
  await denied(
    () =>
      asUser(buyer, "select public.uzta_reserve_order(gen_random_uuid(),$1,$2::jsonb,'')", [
        privSlot,
        JSON.stringify([{ product_id: privVeg, quantity: 1 }]),
      ]),
    "buyers cannot place new orders with a suspended seller",
  );
  await denied(
    () => asUser(privUser, "select public.uzta_complete_order($1)", [privOrder]),
    "suspended seller cannot complete orders",
  );
  await denied(
    () =>
      asUser(
        privUser,
        "insert into public.uzta_order_replies(order_id,body) values($1,'Respuesta bloqueada')",
        [privOrder],
      ),
    "suspended seller cannot insert new order replies via RLS",
  );
  assert.equal(
    (
      await asUser(privUser, "select body from public.uzta_order_replies where order_id=$1", [
        privOrder,
      ])
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await asUser(buyer, "select body from public.uzta_order_replies where order_id=$1", [
        privOrder,
      ])
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await asUser(privUser, "select id from public.uzta_orders where id=$1", [
        privOrder,
      ])
    ).rows.length,
    1,
  );
  assert.equal(
    (
      await asUser(buyer, "select id from public.uzta_orders where id=$1", [
        privOrder,
      ])
    ).rows.length,
    1,
  );
  // Make pickup_starts_at past to confirm suspended seller can still cancel after buyer deadline
  await db.query("update public.uzta_orders set pickup_starts_at=now()-interval '1 hour' where id=$1", [privOrder]);
  await asUser(privUser, "select public.uzta_cancel_order($1)", [privOrder]);
  assert.equal(
    (
      await db.query(
        "select stock_units from public.uzta_products where id=$1",
        [privVeg],
      )
    ).rows[0].stock_units,
    4,
  );
  assert.equal(
    (
      await asUser(privUser, "select id from public.uzta_orders where id=$1", [
        privOrder,
      ])
    ).rows.length,
    0,
  );
  pass("suspended seller reads existing replies, cannot reply, and can cancel past-deadline pending orders to restore stock");

  // Re-approve private seller then test stock restoration cap overflow (99999 + 3 -> 100000 + overflow 2)
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'approved','Resuelto',$2::jsonb)",
    [privAppId, privChecks],
  );
  const overflowProd = "00000000-0000-4000-8000-0000000000b2";
  const overflowOrder = "00000000-0000-4000-8000-0000000000d3";
  await asUser(
    privUser,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values($1,$2,'Zanahorias',200,'kg','Verduras',99999)",
    [overflowProd, privFarm],
  );
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,'')", [
    overflowOrder,
    privSlot,
    JSON.stringify([{ product_id: overflowProd, quantity: 3 }]),
  ]);
  await db.query("update public.uzta_products set stock_units=99999 where id=$1", [overflowProd]);
  await asUser(buyer, "select public.uzta_cancel_order($1)", [overflowOrder]);
  assert.equal(
    (
      await db.query("select stock_units from public.uzta_products where id=$1", [overflowProd])
    ).rows[0].stock_units,
    100000,
  );
  const overflowRec = (
    await db.query(
      "select overflow_units from uzta_private.stock_restoration_overflow where order_id=$1 and product_id=$2",
      [overflowOrder, overflowProd],
    )
  ).rows[0];
  assert.equal(overflowRec.overflow_units, 2);
  pass("cancel_order caps stock at 100000 and logs exact overflow units without failing or losing units");

  // Revoke private seller: revoked seller loses order visibility
  const privOrder2 = "00000000-0000-4000-8000-0000000000d2";
  await asUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,'')", [
    privOrder2,
    privSlot,
    JSON.stringify([{ product_id: privVeg, quantity: 1 }]),
  ]);
  await asUser(
    admin,
    "select public.uzta_review_producer($1,'revoked','Incumplimiento grave')",
    [privAppId],
  );
  assert.equal(
    (
      await asUser(privUser, "select id from public.uzta_orders where id=$1", [
        privOrder2,
      ])
    ).rows.length,
    0,
  );
  await asUser(buyer, "select public.uzta_cancel_order($1)", [privOrder2]);
  assert.equal(
    (
      await db.query(
        "select stock_units from public.uzta_products where id=$1",
        [privVeg],
      )
    ).rows[0].stock_units,
    4,
  );
  pass("revoked seller cannot read orders while buyer can still cancel and restore stock");

  // Legacy seller (owner) still operates with NULL seller_mode
  await asUser(
    owner,
    "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values(gen_random_uuid(),$1,'Queso legacy',800,'unidad','Lácteos',2)",
    [farm],
  );
  pass("legacy approved producer continues operating without forced modality change");

  const sellerEvolutionRollback = await readFile(
    new URL(
      "../supabase/rollback/seller_applications_evolution.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await assert.rejects(() => db.exec(sellerEvolutionRollback));
  await db.exec("rollback");
  pass("seller applications rollback refuses to discard structured seller applications");

  const rollback = await readFile(
    new URL(
      "../supabase/rollback/seller_types_and_product_details.sql",
      import.meta.url,
    ),
    "utf8",
  );
  await assert.rejects(() => db.exec(rollback));
  await db.exec("rollback");
  pass("schema rollback refuses to discard populated seller fields");
  await db.exec(
    "drop trigger if exists uzta_00_producer_seller_mode_guard on public.uzta_producers; drop trigger if exists uzta_product_translation_invalidate on public.uzta_products; update public.uzta_producers set seller_type=null; update public.uzta_products set description='';",
  );
  await db.exec(rollback);
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from information_schema.columns where table_schema='public' and table_name='uzta_producers' and column_name='seller_type'",
      )
    ).rows[0].n,
    0,
  );
  pass("schema rollback succeeds when the added fields are empty");

  // Fresh disposable DB verifying clean M1-M3 rollback AND rollback data guards
  const rbDb = new PGlite();
  try {
    await rbDb.exec(`create role anon nologin; create role authenticated nologin;create role service_role nologin bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
      create schema storage;
      create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon,authenticated;
      grant select on storage.objects to anon,authenticated;
      grant insert,update,delete on storage.objects to authenticated;`);
    for (const file of (await readdir("supabase/migrations"))
      .filter((f) => f.endsWith(".sql"))
      .sort())
      await rbDb.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    const rbAsUser = (user, sql, params = []) =>
      rbDb.transaction(async (tx) => {
        await tx.exec("set local role authenticated");
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user]);
        return tx.query(sql, params);
      });
    await rbDb.query("insert into auth.users(id) values ($1),($2),($3)", [owner, buyer, admin]);
    await rbDb.query("insert into uzta_private.commission_admins(user_id) values ($1)", [admin]);
    const legacyApp = (
      await rbDb.query(
        "insert into public.uzta_producer_applications(user_id,applicant_name,activity_name,locality,production_type,description,status,legacy,reason,decided_at,decided_by) values($1,'Old','Finca Old','Baiona','Verduras','Datos previos','approved',true,'ok',now(),$2) returning id",
        [owner, admin],
      )
    ).rows[0].id;

    // Refusal check 1: long reason (> 300) blocks rollback
    await rbDb.query("update public.uzta_producer_applications set reason=$2 where id=$1", [legacyApp, "a".repeat(301)]);
    await assert.rejects(() => rbDb.exec(sellerEvolutionRollback));
    await rbDb.exec("rollback");
    await rbDb.query("update public.uzta_producer_applications set reason='ok' where id=$1", [legacyApp]);
    pass("rollback refuses when reason exceeds legacy 300-char limit");

    // Refusal check 2: custom terms version blocks rollback
    await rbDb.query("insert into uzta_private.producer_terms_versions(version,active,is_draft) values('v1-legal',true,false)");
    await assert.rejects(() => rbDb.exec(sellerEvolutionRollback));
    await rbDb.exec("rollback");
    await rbDb.query("delete from uzta_private.producer_terms_versions where version='v1-legal'");
    pass("rollback refuses when non-draft terms versions exist");

    // Refusal check 2b: in-place edit of draft-2026-12-26 blocks rollback
    await rbDb.query("update uzta_private.producer_terms_versions set is_draft=false where version='draft-2026-12-26'");
    await assert.rejects(() => rbDb.exec(sellerEvolutionRollback));
    await rbDb.exec("rollback");
    await rbDb.query("update uzta_private.producer_terms_versions set is_draft=true, active=false where version='draft-2026-12-26'");
    await assert.rejects(() => rbDb.exec(sellerEvolutionRollback));
    await rbDb.exec("rollback");
    await rbDb.query("update uzta_private.producer_terms_versions set is_draft=true, active=true where version='draft-2026-12-26'");
    pass("rollback refuses when draft-2026-12-26 is edited in place (is_draft=false or active=false)");

    // Refusal check 3: applicant_reply blocks rollback
    await rbDb.query("update public.uzta_producer_applications set applicant_reply='detalle' where id=$1", [legacyApp]);
    await assert.rejects(() => rbDb.exec(sellerEvolutionRollback));
    await rbDb.exec("rollback");
    await rbDb.query("update public.uzta_producer_applications set applicant_reply='' where id=$1", [legacyApp]);
    pass("rollback refuses when applicant_reply data exists");

    // Now run clean rollback with only legacy data present
    await rbDb.exec(sellerEvolutionRollback);
    // Verify restored functions & policies work cleanly
    const accessAfter = (await rbAsUser(owner, "select public.uzta_producer_access() acc")).rows[0].acc;
    assert.equal(accessAfter.approved, true);
    const reqUser = "00000000-0000-4000-8000-000000000099";
    await rbDb.query("insert into auth.users(id) values ($1)", [reqUser]);
    const reqId = (
      await rbAsUser(reqUser, "select public.uzta_request_producer('Nueva','Baiona','Verduras','Huerta propia') id")
    ).rows[0].id;
    await rbAsUser(admin, "select public.uzta_review_producer($1,'approved','Aprobada')", [reqId]);
    // Verify reason CHECK <= 300 restored
    await assert.rejects(() =>
      rbDb.query("update public.uzta_producer_applications set reason=$2 where id=$1", [reqId, "x".repeat(301)]),
    );
    // Verify order read, reply read/insert, and cancel_order work after rollback
    const rbFarm = "00000000-0000-4000-8000-0000000000f1";
    const rbProd = "00000000-0000-4000-8000-0000000000f2";
    const rbSlot = "00000000-0000-4000-8000-0000000000f3";
    const rbOrd = "00000000-0000-4000-8000-0000000000f4";
    await rbAsUser(owner, "insert into public.uzta_producers(id,owner_id,name,location) values($1,$2,'Finca Old','Baiona')", [rbFarm, owner]);
    await rbAsUser(owner, "insert into public.uzta_products(id,producer_id,name,price_cents,unit,category,stock_units) values($1,$2,'Tomate',200,'kg','Verduras',5)", [rbProd, rbFarm]);
    await rbAsUser(owner, "insert into public.uzta_pickup_slots(id,producer_id,starts_at,ends_at) values($1,$2,now()+interval '1 day',now()+interval '1 day 1 hour')", [rbSlot, rbFarm]);
    await rbAsUser(buyer, "select public.uzta_reserve_order($1,$2,$3::jsonb,'Hola')", [rbOrd, rbSlot, JSON.stringify([{ product_id: rbProd, quantity: 1 }])]);
    await rbAsUser(owner, "insert into public.uzta_order_replies(order_id,body) values($1,'Ok')", [rbOrd]);
    await rbAsUser(owner, "select public.uzta_cancel_order($1)", [rbOrd]);
    assert.equal(
      (await rbDb.query("select stock_units from public.uzta_products where id=$1", [rbProd])).rows[0].stock_units,
      5,
    );
    // Verify no M1-M3 tables remain
    assert.equal(
      (await rbDb.query("select count(*)::int n from pg_tables where schemaname='uzta_private' and tablename in ('producer_application_events','producer_terms_versions','stock_restoration_overflow')")).rows[0].n,
      0,
    );
    pass("clean rollback restores 3-arg RPCs, request_producer, order/reply policies, cancel_order, and legacy checks");
  } finally {
    await rbDb.close();
  }

  // Fresh disposable DB verifying partial-migration rollback (before M1-M3 were applied)
  const partialDb = new PGlite();
  try {
    await partialDb.exec(`create role anon nologin; create role authenticated nologin;create role service_role nologin bypassrls;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
      create schema storage;
      create table storage.buckets(id text primary key,name text not null,public boolean not null default false,file_size_limit bigint,allowed_mime_types text[]);
      create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text references storage.buckets(id),name text not null,unique(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon,authenticated;
      grant select on storage.objects to anon,authenticated;
      grant insert,update,delete on storage.objects to authenticated;`);
    for (const file of (await readdir("supabase/migrations"))
      .filter((f) => f.endsWith(".sql") && f < "20261226110000_")
      .sort())
      await partialDb.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
    await partialDb.exec(sellerEvolutionRollback);
    pass("rollback succeeds safely on pre-M1 state without missing table/column errors");

    // Apply ONLY M1 (partial state without M2/M3) and verify rollback still succeeds safely
    await partialDb.exec(await readFile("supabase/migrations/20261226110000_seller_applications_m1.sql", "utf8"));
    await partialDb.exec(sellerEvolutionRollback);
    pass("rollback succeeds safely on partial M1-only state");
  } finally {
    await partialDb.close();
  }

  console.log(
    `${checks} database checks passed. PostgreSQL memory only; Supabase stack remains untested.`,
  );
} finally {
  await db.close();
}
