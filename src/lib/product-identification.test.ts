import { afterEach, expect, test, vi } from "vitest";
import {
  identifyProduct,
  ProductIdentificationError,
} from "./product-identification";
import { setLanguage } from "./language";

const auth = vi.hoisted(() => vi.fn());
const invoke = vi.hoisted(() => vi.fn());
vi.mock("./cloud-client", () => ({
  cloudClient: () => ({ auth: { getSession: auth }, functions: { invoke } }),
}));

const photo = "data:image/jpeg;base64,cGl4ZWxz";
const result = {
  name: "Tomates",
  category: "Verduras",
  confidence: 0.9,
};

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  setLanguage("es");
});

test("calls the authenticated Supabase function with only the optimized photo, store and language", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });
  invoke.mockResolvedValue({ data: result, error: null });
  setLanguage("fr");
  const signal = new AbortController().signal;
  expect(await identifyProduct(photo, "farm", signal)).toEqual(result);
  expect(invoke).toHaveBeenCalledExactlyOnceWith("identify-product", {
    signal,
    headers: { Authorization: "Bearer test-session" },
    body: { photo, farmId: "farm", language: "fr" },
  });
});

test("no session prevents any invocation and reports auth error", async () => {
  auth.mockResolvedValue({ data: { session: null } });
  await expect(
    identifyProduct(photo, "farm", new AbortController().signal),
  ).rejects.toMatchObject({
    kind: "auth",
    message: expect.stringContaining("Inicia sesión"),
  });
  expect(invoke).not.toHaveBeenCalled();
});

test("differentiates HTTP error statuses cleanly", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });
  for (const [status, kind, text] of [
    [401, "auth", "Inicia sesión"],
    [408, "timeout", "tardó demasiado"],
    [504, "timeout", "tardó demasiado"],
    [429, "rate_limit", "demasiados análisis"],
    [503, "unconfigured", "no está configurada"],
    [422, "uncertain", "suficiente claridad"],
    [500, "service", "no respondió correctamente"],
    [502, "service", "no respondió correctamente"],
  ] as const) {
    invoke.mockResolvedValue({
      data: null,
      error: { context: new Response(null, { status }) },
    });
    await expect(
      identifyProduct(photo, "farm", new AbortController().signal),
    ).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ProductIdentificationError &&
        err.kind === kind &&
        err.status === status &&
        err.message.includes(text),
    );
  }
});

test("distinguishes timeout abort and network failures", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });

  const aborted = new AbortController();
  aborted.abort();
  await expect(
    identifyProduct(photo, "farm", aborted.signal),
  ).rejects.toMatchObject({ kind: "timeout" });

  invoke.mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
  await expect(
    identifyProduct(photo, "farm", new AbortController().signal),
  ).rejects.toMatchObject({ kind: "timeout" });

  invoke.mockResolvedValueOnce({
    data: null,
    error: { name: "FunctionsFetchError", message: "Failed to fetch" },
  });
  await expect(
    identifyProduct(photo, "farm", new AbortController().signal),
  ).rejects.toMatchObject({ kind: "network" });

  invoke.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  await expect(
    identifyProduct(photo, "farm", new AbortController().signal),
  ).rejects.toMatchObject({ kind: "network" });

  vi.stubGlobal("navigator", { onLine: false });
  await expect(
    identifyProduct(photo, "farm", new AbortController().signal),
  ).rejects.toMatchObject({ kind: "network" });
});

test("distinguishes empty responses from invalid or incomplete responses", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });
  for (const empty of [null, undefined, "", "   ", {}]) {
    invoke.mockResolvedValueOnce({ data: empty, error: null });
    await expect(
      identifyProduct(photo, "farm", new AbortController().signal),
    ).rejects.toMatchObject({ kind: "empty" });
  }
  for (const bad of [
    { name: "Tomates" },
    { name: "Tomates", category: "Verduras", confidence: 0.2 },
    { ...result, unit: "caja" },
    { ...result, description: "a".repeat(161) },
    { ...result, description: "Texto\ncon salto" },
    { ...result, price: 3 },
    { ...result, stock: 12 },
    { ...result, availability: "available" },
  ]) {
    invoke.mockResolvedValueOnce({ data: bad, error: null });
    await expect(
      identifyProduct(photo, "farm", new AbortController().signal),
    ).rejects.toMatchObject({ kind: "invalid" });
  }
});

test("accepts 4-field responses and normalizes blank description to null while keeping 3-field responses compatible", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });
  const full = {
    ...result,
    description: "Tomates rojos maduros en rama.",
    unit: "kg" as const,
  };
  invoke.mockResolvedValueOnce({ data: full, error: null });
  expect(
    await identifyProduct(photo, "farm", new AbortController().signal),
  ).toEqual(full);

  invoke.mockResolvedValueOnce({
    data: { ...result, description: "   ", unit: null },
    error: null,
  });
  expect(
    await identifyProduct(photo, "farm", new AbortController().signal),
  ).toEqual({ ...result, description: null, unit: null });
});

