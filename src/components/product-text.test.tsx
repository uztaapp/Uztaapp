import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import {
  ProductName,
  ProductText,
  PRODUCT_TRANSLATION_LANGUAGES,
  generateProductTranslations,
  requestProductTranslationGeneration,
} from "./product-text";
import { setLanguage } from "../lib/language";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("../lib/cloud-client", () => ({
  UZTA_ORIGIN: "https://abgysktjctrxfkcejjwu.supabase.co",
  cloudClient: () => ({ auth: { getSession } }),
}));

const id1 = "30000000-0000-4000-8000-000000000001";
const id2 = "30000000-0000-4000-8000-000000000002";
const id3 = "30000000-0000-4000-8000-000000000003";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  setLanguage("es");
});

test("ProductName performs read-only lookup and caches clean null responses without refetching", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(null), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  setLanguage("en");

  const { unmount } = render(<ProductName id={id1} name="Tomates" enabled />);
  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
    id: id1,
    language: "en",
    action: "read",
  });
  expect(screen.getByText("Tomates")).toBeInTheDocument();
  unmount();

  render(<ProductName id={id1} name="Tomates" enabled />);
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("ProductText renders cached translation matching current source and falls back on source change", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          name: "Tomatoes",
          description: "Fresh garden tomatoes",
          sourceName: "Tomates",
          sourceDescription: "Tomates frescos",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(null), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  vi.stubGlobal("fetch", fetchMock);
  setLanguage("en");

  const { rerender } = render(
    <ProductText
      id={id2}
      name="Tomates"
      description="Tomates frescos"
      enabled
    />,
  );
  await screen.findByText("Tomatoes");
  expect(screen.getByText("Fresh garden tomatoes")).toBeInTheDocument();

  rerender(
    <ProductText
      id={id2}
      name="Tomates"
      description="Nueva descripción editada"
      enabled
    />,
  );
  await screen.findByText("Nueva descripción editada");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("requestProductTranslationGeneration requires session JWT and handles 200/202/429/422", async () => {
  const fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);

  getSession.mockResolvedValueOnce({ data: { session: null }, error: null });
  expect(await requestProductTranslationGeneration(id3, "fr")).toEqual({
    status: "error",
    code: 401,
  });
  expect(fetchMock).not.toHaveBeenCalled();

  getSession.mockResolvedValue({
    data: { session: { access_token: "owner-jwt" } },
    error: null,
  });

  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ status: "in_progress" }), { status: 202 }),
  );
  expect(await requestProductTranslationGeneration(id3, "fr")).toEqual({
    status: "in_progress",
  });

  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ error: "rate_limit" }), {
      status: 429,
      headers: { "Retry-After": "42" },
    }),
  );
  expect(await requestProductTranslationGeneration(id3, "fr")).toEqual({
    status: "rate_limited",
    retryAfterSeconds: 42,
  });

  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ error: "invalid_output" }), { status: 422 }),
  );
  expect(await requestProductTranslationGeneration(id3, "fr")).toEqual({
    status: "error",
    code: 422,
  });

  fetchMock.mockResolvedValueOnce(
    new Response(
      JSON.stringify({
        name: "Tomates",
        description: "Tomates rouges",
        sourceName: "Tomates",
        sourceDescription: "Tomates rojos",
      }),
      { status: 200 },
    ),
  );
  const ok = await requestProductTranslationGeneration(id3, "fr");
  expect(ok.status).toBe("ready");
  expect(fetchMock.mock.calls.at(-1)?.[1]?.headers).toMatchObject({
    Authorization: "Bearer owner-jwt",
  });
  expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toEqual({
    id: id3,
    language: "fr",
    action: "generate",
  });
});

test("generateProductTranslations requests all 4 languages sequentially and stops early on 429/403 without throwing", async () => {
  getSession.mockResolvedValue({
    data: { session: { access_token: "owner-jwt" } },
    error: null,
  });
  const fetchMock = vi.fn().mockImplementation(async (_url, init) => {
    const body = JSON.parse(String(init?.body));
    return new Response(
      JSON.stringify({
        name: `Name ${body.language}`,
        description: "",
        sourceName: "Miel",
        sourceDescription: "",
      }),
      { status: 200 },
    );
  });
  vi.stubGlobal("fetch", fetchMock);

  await generateProductTranslations(id3);
  expect(fetchMock).toHaveBeenCalledTimes(4);
  expect(
    fetchMock.mock.calls.map((c) => JSON.parse(String(c[1]?.body)).language),
  ).toEqual([...PRODUCT_TRANSLATION_LANGUAGES]);

  fetchMock.mockReset();
  fetchMock
    .mockResolvedValueOnce(new Response(JSON.stringify({ error: "provider" }), { status: 502 }))
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "rate_limit" }), {
        status: 429,
        headers: { "Retry-After": "60" },
      }),
    );
  await expect(generateProductTranslations(id3)).resolves.toBeUndefined();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
