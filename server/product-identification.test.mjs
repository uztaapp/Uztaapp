import { test } from "node:test";
import assert from "node:assert/strict";
import { createIdentification } from "./product-identification.mjs";
const user = "10000000-0000-4000-8000-000000000001";
const farm = "10000000-0000-4000-8000-000000000002";
const photo =
  "data:image/jpeg;base64," +
  Buffer.from("\xff\xd8\xff fake isolated image\xff\xd9", "latin1").toString(
    "base64",
  );
const value = {
  name: "Tomates",
  category: "Verduras",
  confidence: 0.9,
};
function fixture({
  approved = true,
  owns = true,
  authenticated = true,
  result = value,
  env = { GEMINI_API_KEY: "fake", GEMINI_MODEL: "test" },
} = {}) {
  const calls = [];
  let analyzed = 0;
  const handle = createIdentification({
    env,
    transport: async (url, options) => {
      assert.ok(url.startsWith("https://abgysktjctrxfkcejjwu.supabase.co/"));
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, "Bearer fake.jwt.token");
      calls.push(url);
      if (url.endsWith("/auth/v1/user"))
        return Response.json(
          { id: user },
          { status: authenticated ? 200 : 401 },
        );
      if (url.endsWith("uzta_producer_access"))
        return Response.json({ approved });
      return Response.json(owns ? [{ id: farm }] : []);
    },
    identify: async (input, prompt) => {
      analyzed++;
      if (input.language === "fr")
        assert.match(prompt, /exclusively in français/);
      assert.equal(input.farmId, farm);
      assert.match(prompt, /Do not infer prices, stock/);
      return { output_text: JSON.stringify(result) };
    },
  });
  const request = (
    body = { farmId: farm, language: "es", photo },
    headers = {},
  ) =>
    new Request("https://uzta.test/api/identify-product", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer fake.jwt.token",
        ...headers,
      },
      body: JSON.stringify(body),
    });
  return { handle, request, calls, analyzed: () => analyzed };
}
test("verified approved owner receives only reviewable text; no product or stock writes", async () => {
  const f = fixture();
  const response = await f.handle(f.request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), value);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(f.calls.length, 3);
  assert.equal(f.analyzed(), 1);
});
for (const [name, options, status] of [
  ["unverified identity", { authenticated: false }, 401],
  ["unapproved producer", { approved: false }, 403],
  ["another producer's farm", { owns: false }, 403],
  ["missing configuration", { env: {} }, 503],
])
  test(name + " never sends a photo to Google", async () => {
    const f = fixture(options);
    assert.equal((await f.handle(f.request())).status, status);
    assert.equal(f.analyzed(), 0);
  });
for (const result of [
  { ...value, price: 10 },
  { ...value, stock: 8 },
  { ...value, category: "unknown" },
  { ...value, name: "" },
  { ...value, confidence: 0.64 },
]) {
  test(
    "rejects unsafe or uncertain provider output " +
      JSON.stringify(result).slice(0, 80),
    async () => {
      const f = fixture({ result });
      assert.equal((await f.handle(f.request())).status, 422);
    },
  );
}
test("rejects invalid input and excessive bodies before external access", async () => {
  const f = fixture();
  for (const body of [
    { farmId: farm, language: "es", photo: "https://example.com/image" },
    { farmId: farm, language: "es", photo, price: 2 },
    { farmId: "bad", language: "es", photo },
    { farmId: farm, language: "es", photo: "x".repeat(680000) },
  ]) {
    assert.ok([400, 413].includes((await f.handle(f.request(body))).status));
  }
  assert.equal(f.calls.length, 0);
  assert.equal(f.analyzed(), 0);
});
test("missing session and unsupported methods never access external services", async () => {
  const f = fixture();
  assert.equal(
    (await f.handle(f.request(undefined, { Authorization: "" }))).status,
    401,
  );
  assert.equal(
    (await f.handle(new Request("https://uzta.test/api/identify-product")))
      .status,
    405,
  );
  assert.equal(f.calls.length, 0);
});

test("browser preflight only allows UZTA and sends no data to external services", async () => {
  const f = fixture();
  for (const origin of [
    "https://uzta.uzta-app.workers.dev",
    "https://uzta-nu.vercel.app",
    "http://127.0.0.1:5178",
  ]) {
    const response = await f.handle(
      new Request("https://uzta.test/api/identify-product", {
        method: "OPTIONS",
        headers: { Origin: origin },
      }),
    );
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("Access-Control-Allow-Origin"), origin);
    assert.match(
      response.headers.get("Access-Control-Allow-Headers"),
      /authorization/,
    );
    assert.equal(
      response.headers.get("Access-Control-Allow-Credentials"),
      null,
    );
  }
  assert.equal(f.calls.length, 0);
});

test("untrusted website origin is rejected before reading or sending the photo", async () => {
  const f = fixture();
  const response = await f.handle(
    f.request(undefined, { Origin: "https://untrusted.example" }),
  );
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(f.calls.length, 0);
  assert.equal(f.analyzed(), 0);
});

test("only GEMINI_API_KEY is required; response never contains the secret", async () => {
  const f = fixture({
    env: { GEMINI_API_KEY: "isolated-secret-never-return" },
  });
  const response = await f.handle(
    f.request(undefined, { Origin: "https://uzta.uzta-app.workers.dev" }),
  );
  assert.equal(response.status, 200);
  assert.equal(
    response.headers.get("Access-Control-Allow-Origin"),
    "https://uzta.uzta-app.workers.dev",
  );
  const body = await response.text();
  assert.ok(!body.includes("isolated-secret-never-return"));
  assert.deepEqual(JSON.parse(body), value);
});

test("French title retains the untranslated UZTA category and requests are limited", async () => {
  const expected = {
    name: "Pommes rouges",
    category: "Frutas",
    confidence: 0.9,
  };
  const f = fixture({ result: expected });
  for (let count = 0; count < 5; count++) {
    const response = await f.handle(
      f.request({ farmId: farm, language: "fr", photo }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
  }
  assert.equal((await f.handle(f.request())).status, 429);
  assert.equal(f.analyzed(), 5);
});

test("accepts brief description and valid unit, and normalizes null or blank description safely", async () => {
  const full = {
    name: "Huevos frescos",
    category: "Huevos",
    description: "Docena de huevos en caja abierta.",
    unit: "docena",
    confidence: 0.92,
  };
  const f1 = fixture({ result: full });
  const r1 = await f1.handle(f1.request());
  assert.equal(r1.status, 200);
  assert.deepEqual(await r1.json(), full);

  const f2 = fixture({
    result: { ...full, description: "   ", unit: null },
  });
  const r2 = await f2.handle(f2.request());
  assert.equal(r2.status, 200);
  assert.deepEqual(await r2.json(), {
    ...full,
    description: null,
    unit: null,
  });
});

for (const bad of [
  { ...value, unit: "caja" },
  { ...value, description: "a".repeat(161) },
  { ...value, description: "linea1\nlinea2" },
]) {
  test(
    "rejects invalid unit or description " +
      JSON.stringify(bad).slice(0, 70),
    async () => {
      const f = fixture({ result: bad });
      assert.equal((await f.handle(f.request())).status, 422);
    },
  );
}

