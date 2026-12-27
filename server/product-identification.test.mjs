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
const allCategories = [
  "Verduras",
  "Frutas",
  "Huevos",
  "Lácteos",
  "Pan",
  "Carne",
  "Aves",
  "Miel",
  "Aceite",
  "Vino",
  "Conservas",
  "Plantas",
  "Flores",
  "Otros",
];

function fixture({
  approved = true,
  owns = true,
  authenticated = true,
  anonymous = false,
  sellerType = "professional",
  quotaServerSellerType,
  quotaStatus = 200,
  quotaLimit = 5,
  globalDailyLimit = 100,
  quotaScope = "user_window",
  quotaFail = false,
  quotaMalformed = false,
  result = value,
  env = { GEMINI_API_KEY: "fake", GEMINI_MODEL: "test" },
  useRealGoogleTransport = false,
  googleResponseBody,
} = {}) {
  const calls = [];
  const prompts = [];
  const googleBodies = [];
  let analyzed = 0;
  let quotaCount = 0;

  const handle = createIdentification({
    env,
    transport: async (url, options) => {
      if (useRealGoogleTransport && url.startsWith("https://generativelanguage.googleapis.com/")) {
        googleBodies.push(JSON.parse(options.body));
        return Response.json(googleResponseBody);
      }
      assert.ok(url.startsWith("https://abgysktjctrxfkcejjwu.supabase.co/"));
      assert.equal(options.redirect, "error");
      assert.equal(options.headers.Authorization, "Bearer fake.jwt.token");
      calls.push(url);
      if (url.endsWith("/auth/v1/user"))
        return Response.json(
          { id: user, is_anonymous: anonymous },
          { status: authenticated ? 200 : 401 },
        );
      if (url.endsWith("uzta_producer_access"))
        return Response.json({ approved });
      if (url.includes("/rest/v1/uzta_producers?"))
        return Response.json(
          owns ? [{ id: farm, seller_type: sellerType }] : [],
        );
      if (url.endsWith("uzta_consume_identification_quota")) {
        if (quotaFail) throw new Error("db_down");
        if (quotaStatus !== 200)
          return Response.json({ error: "db" }, { status: quotaStatus });
        if (quotaMalformed) return Response.json({ unexpected: true });
        quotaCount++;
        if (quotaCount > quotaLimit) {
          return Response.json({
            allowed: false,
            scope: quotaScope,
            retryAfterSeconds: quotaScope === "user_window" ? 45 : 3600,
          });
        }
        if (quotaCount > globalDailyLimit) {
          return Response.json({
            allowed: false,
            scope: "global_daily",
            retryAfterSeconds: 3600,
          });
        }
        const effective = quotaServerSellerType ?? sellerType;
        return Response.json({
          allowed: true,
          sellerType: effective,
          allowedCategories:
            effective === "private" ? ["Verduras", "Frutas"] : allCategories,
        });
      }
      throw new Error("Unexpected URL: " + url);
    },
    ...(useRealGoogleTransport
      ? {}
      : {
          identify: async (input, prompt) => {
            analyzed++;
            prompts.push(prompt);
            if (input.language === "fr")
              assert.match(prompt, /exclusively in français/);
            assert.equal(input.farmId, farm);
            assert.match(prompt, /Do not infer prices, stock/);
            return { output_text: JSON.stringify(result) };
          },
        }),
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
  return {
    handle,
    request,
    calls,
    prompts,
    googleBodies,
    analyzed: () => analyzed,
  };
}

test("verified approved owner receives only reviewable text; no product or stock writes", async () => {
  const f = fixture();
  const response = await f.handle(f.request());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), value);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(f.calls.length, 4);
  assert.equal(f.analyzed(), 1);
});

for (const [name, options, status] of [
  ["unverified identity", { authenticated: false }, 401],
  ["anonymous JWT session", { anonymous: true }, 401],
  ["unapproved producer", { approved: false }, 403],
  ["another producer's farm", { owns: false }, 403],
  ["missing configuration", { env: {} }, 503],
  ["quota DB outage fails closed", { quotaFail: true }, 503],
  ["quota DB HTTP 500 fails closed", { quotaStatus: 500 }, 503],
  ["quota malformed payload fails closed", { quotaMalformed: true }, 503],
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

test("rejects invalid input, tampered category/sellerType, and excessive bodies before external access", async () => {
  const f = fixture();
  for (const body of [
    { farmId: farm, language: "es", photo: "https://example.com/image" },
    { farmId: farm, language: "es", photo, price: 2 },
    { farmId: farm, language: "es", photo, category: "Miel" },
    { farmId: farm, language: "es", photo, sellerType: "professional" },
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

test("French title retains the untranslated UZTA category and persistent rate limit returns 429 with Retry-After", async () => {
  const expected = {
    name: "Pommes rouges",
    category: "Frutas",
    confidence: 0.9,
  };
  const f = fixture({ result: expected, quotaLimit: 5 });
  for (let count = 0; count < 5; count++) {
    const response = await f.handle(
      f.request({ farmId: farm, language: "fr", photo }),
    );
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), expected);
  }
  const limited = await f.handle(f.request());
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("Retry-After"), "45");
  assert.deepEqual(await limited.json(), {
    error: "rate_limit",
    scope: "user_window",
  });
  assert.equal(f.analyzed(), 5);
});

test("global daily limit returns 429 with Retry-After and stops Gemini calls", async () => {
  const f = fixture({ quotaLimit: 10, globalDailyLimit: 2 });
  assert.equal((await f.handle(f.request())).status, 200);
  assert.equal((await f.handle(f.request())).status, 200);
  const limited = await f.handle(f.request());
  assert.equal(limited.status, 429);
  assert.equal(limited.headers.get("Retry-After"), "3600");
  assert.deepEqual(await limited.json(), {
    error: "rate_limit",
    scope: "global_daily",
  });
  assert.equal(f.analyzed(), 2);
});

test("simultaneous requests honor persistent quota atomically", async () => {
  const f = fixture({ quotaLimit: 3 });
  const responses = await Promise.all(
    Array.from({ length: 6 }, () => f.handle(f.request())),
  );
  const okCount = responses.filter((r) => r.status === 200).length;
  const limitedCount = responses.filter((r) => r.status === 429).length;
  assert.equal(okCount, 3);
  assert.equal(limitedCount, 3);
  assert.equal(f.analyzed(), 3);
});

test("private seller prompt and JSON schema expose ONLY Verduras and Frutas, even if farm row says professional", async () => {
  const f = fixture({
    sellerType: "professional",
    quotaServerSellerType: "private",
    useRealGoogleTransport: true,
    googleResponseBody: {
      status: "completed",
      steps: [
        {
          type: "model_output",
          content: [
            {
              type: "text",
              text: JSON.stringify({
                name: "Manzanas rojas",
                category: "Frutas",
                description: null,
                unit: "kg",
                confidence: 0.91,
              }),
            },
          ],
        },
      ],
    },
  });
  const response = await f.handle(f.request());
  assert.equal(response.status, 200);
  assert.equal(f.googleBodies.length, 1);
  const body = f.googleBodies[0];
  assert.deepEqual(body.response_format.schema.properties.category.enum, [
    "Verduras",
    "Frutas",
  ]);
  const promptText = body.input[0].text;
  assert.match(promptText, /Verduras, Frutas/);
  assert.doesNotMatch(promptText, /Miel|Huevos|Conservas|Lácteos|Carne|Otros/);
  assert.match(promptText, /category Verduras/);
});

test("private seller rejects disallowed category returned by provider with 422", async () => {
  for (const forbidden of ["Huevos", "Miel", "Conservas", "Lácteos", "Carne", "Otros"]) {
    const f = fixture({
      sellerType: "private",
      result: { name: "Producto", category: forbidden, confidence: 0.95 },
    });
    const response = await f.handle(f.request());
    assert.equal(response.status, 422);
    assert.equal(f.prompts.length, 1);
    assert.doesNotMatch(f.prompts[0], new RegExp(forbidden));
  }
});

test("professional seller keeps all 14 categories in prompt and accepts them", async () => {
  const f = fixture({
    sellerType: "professional",
    result: { name: "Miel local", category: "Miel", confidence: 0.94 },
  });
  const response = await f.handle(f.request());
  assert.equal(response.status, 200);
  assert.equal((await response.json()).category, "Miel");
  for (const cat of allCategories) {
    assert.ok(f.prompts[0].includes(cat), `Missing category ${cat}`);
  }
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
