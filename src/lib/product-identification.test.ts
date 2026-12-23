import { afterEach, expect, test, vi } from "vitest";
import { identifyProduct } from "./product-identification";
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
test("no session prevents any invocation", async () => {
  auth.mockResolvedValue({ data: { session: null } });
  await expect(
    identifyProduct(photo, "farm", new AbortController().signal),
  ).rejects.toThrow("Inicia sesión");
  expect(invoke).not.toHaveBeenCalled();
});
test("missing secret and uncertain recognition preserve manual fallback", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });
  for (const [status, message] of [
    [503, "no está configurada"],
    [422, "suficiente claridad"],
  ] as const) {
    invoke.mockResolvedValue({
      data: null,
      error: { context: new Response(null, { status }) },
    });
    await expect(
      identifyProduct(photo, "farm", new AbortController().signal),
    ).rejects.toThrow(message);
  }
});
test("rejects injected price or stock in responses", async () => {
  auth.mockResolvedValue({
    data: { session: { access_token: "test-session" } },
  });
  for (const extra of [{ price: 3 }, { stock: 12 }]) {
    invoke.mockResolvedValue({ data: { ...result, ...extra }, error: null });
    await expect(
      identifyProduct(photo, "farm", new AbortController().signal),
    ).rejects.toThrow("manualmente");
  }
});
