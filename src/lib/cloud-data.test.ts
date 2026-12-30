import { pendingBatchKey } from "./checkout-receipt";
import approvalConfig from "../../config/uzta-cloud.public.json";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import { z } from "zod";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import {
  madridToUtc,
  madridParts,
  readCloudCart,
  adoptGuestCart,
  writeCloudCart,
  cartKey,
  pendingCheckoutKey,
  emptyCloudData,
  loadCloudData,
  persistCloudCommand,
  cloudMessage,
} from "./cloud-data";
const USER = "00000000-0000-4000-8000-000000000001",
  OTHER = "00000000-0000-4000-8000-000000000002",
  FARM = "00000000-0000-4000-8000-000000000010",
  PRODUCT = "00000000-0000-4000-8000-000000000020",
  SLOT = "00000000-0000-4000-8000-000000000030",
  ORDER = "00000000-0000-4000-8000-000000000040",
  ORDER2 = "00000000-0000-4000-8000-000000000041";
const user = {
  id: USER,
  email: "cuenta@example.test",
  user_metadata: { display_name: "Nombre de alta", role: "admin" },
} as unknown as User;
function fixture() {
  const rows: Record<string, any[]> = {
    uzta_producers: [
      {
        id: FARM,
        owner_id: USER,
        name: "Mi huerta",
        location: "Bayona",
        description: "",
        ecological: true,
        active: true,
      },
    ],
    uzta_products: [
      {
        id: PRODUCT,
        producer_id: FARM,
        name: "Tomates",
        price_cents: 280,
        unit: "kg",
        category: "Verduras",
        stock_units: 20,
        active: true,
        featured: false,
      },
    ],
    uzta_pickup_slots: [
      {
        id: SLOT,
        producer_id: FARM,
        starts_at: "2040-01-02T16:00:00Z",
        ends_at: "2040-01-02T17:00:00Z",
        active: true,
      },
    ],
    uzta_profiles: [
      { user_id: USER, display_name: "Perfil guardado", location: "Ustaritz" },
    ],
    uzta_orders: [],
    uzta_favorites: [],
  };
  const log: {
    table: string;
    operation: string;
    value?: any;
    filters?: any[];
  }[] = [];
  const rpc = vi.fn(async (_name: string, _args: any) => ({
    data: ORDER,
    error: null,
  }));
  const api = {
    rpc,
    from: (table: string) => {
      let operation = "read",
        value: any,
        filters: any[] = [];
      let range: [number, number] | undefined;
      const builder: any = {
        select: () => builder,
        order: () => builder,
        range: (from: number, to: number) => {
          range = [from, to];
          return builder;
        },
        eq: (key: string, v: any) => {
          filters.push([key, v]);
          return builder;
        },
        insert: (v: any) => {
          operation = "insert";
          value = v;
          return builder;
        },
        upsert: (v: any) => {
          operation = "upsert";
          value = v;
          return builder;
        },
        update: (v: any) => {
          operation = "update";
          value = v;
          return builder;
        },
        delete: () => {
          operation = "delete";
          return builder;
        },
        maybeSingle: () => execute(true),
        single: () => execute(true),
        then: (resolve: any, reject: any) =>
          execute(false).then(resolve, reject),
      };
      async function execute(single: boolean) {
        log.push({ table, operation, value, filters });
        if (operation === "upsert" || operation === "insert") {
          if (table === "uzta_profiles" && !rows[table].length)
            rows[table].push(value);
          return { data: null, error: null };
        }
        const selected = (rows[table] ?? []).filter((r) =>
          filters.every(([key, v]) => r[key] === v),
        );
        return {
          data: single
            ? (selected[0] ?? null)
            : range
              ? selected.slice(range[0], range[1] + 1)
              : selected,
          error: null,
        };
      }
      return builder;
    },
  } as unknown as SupabaseClient;
  return { api, rows, log, rpc };
}
function order() {
  return {
    id: ORDER,
    customer_id: USER,
    producer_id: FARM,
    producer_name: "Mi huerta",
    pickup_starts_at: "2040-01-02T16:00:00Z",
    pickup_ends_at: "2040-01-02T17:00:00Z",
    message: "",
    status: "Pendiente",
    created_at: "2039-12-01T12:00:00Z",
    items: [
      {
        product_id: PRODUCT,
        product_name: "Tomates",
        unit_price_cents: 280,
        unit: "kg",
        quantity: 2,
      },
    ],
  };
}

it("saves edited shared pickup hours with the product through one atomic call", async () => {
  const f = fixture();
  const { data } = await loadCloudData(user, f.api);
  f.log.length = 0;
  const hours = [
    { day: 1, start: "09:00", end: "12:00" },
    { day: 5, start: "14:00", end: "18:00" },
  ];
  await persistCloudCommand(
    data,
    { type: "product", value: data.products[0], openingHours: hours },
    user,
    FARM,
    f.api,
  );
  expect(f.rpc).toHaveBeenCalledWith(
    "uzta_save_product_with_hours",
    expect.objectContaining({
      p_product: expect.objectContaining({ id: PRODUCT, producer_id: FARM }),
      p_opening_hours: hours,
    }),
  );
  expect(f.log.filter((entry) => entry.operation !== "read")).toHaveLength(0);
  f.rpc.mockResolvedValueOnce({
    data: null as unknown as string,
    error: { message: "transaction failed" } as any,
  });
  await expect(
    persistCloudCommand(
      data,
      { type: "product", value: data.products[0], openingHours: hours },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toBeDefined();
  expect(f.log.filter((entry) => entry.operation !== "read")).toHaveLength(0);
});
const activatedByDefault = approvalConfig.producerApprovalsReady;
// Preserve coverage of pre-activation compatibility; approval-specific cases opt in.
beforeEach(() => {
  localStorage.clear();
  approvalConfig.producerApprovalsReady = false;
});
afterEach(() => {
  vi.restoreAllMocks();
  approvalConfig.producerApprovalsReady = activatedByDefault;
});
describe("cloud data boundary", () => {
  it("loads every page of active pickup slots for a growing weekly catalogue", async () => {
    const f = fixture();
    const source = f.rows.uzta_pickup_slots[0];
    f.rows.uzta_pickup_slots = Array.from({ length: 1001 }, (_, index) => ({
      ...source,
      id: crypto.randomUUID(),
      opening_hours_generated: true,
    }));
    const { data } = await loadCloudData(user, f.api);
    expect(data.farms[0].slots).toHaveLength(1001);
    expect(data.farms[0].slots.every((slot) => slot.recurring)).toBe(true);
  });
  it("withdraws only the catalogue flag and detects a product outside the owned shop", async () => {
    const f = fixture();
    const { data } = await loadCloudData(user, f.api);
    await persistCloudCommand(
      data,
      { type: "withdraw-product", id: PRODUCT },
      user,
      FARM,
      f.api,
    );
    expect(f.log.at(-1)).toEqual({
      table: "uzta_products",
      operation: "update",
      value: { active: false },
      filters: [
        ["id", PRODUCT],
        ["producer_id", FARM],
      ],
    });
    await expect(
      persistCloudCommand(
        data,
        { type: "withdraw-product", id: PRODUCT },
        user,
        OTHER,
        f.api,
      ),
    ).rejects.toThrow(/no pertenece/);
  });
  it("persists only an uploaded photo reference, never its data URL or temporary signed URL", async () => {
    const f = fixture();
    const path = `${USER}/${FARM}/${PRODUCT}/${ORDER}.webp`;
    f.rows.uzta_products[0].photo_path = path;
    const upload = vi.fn().mockResolvedValue({ data: {}, error: null });
    const signed = `https://abgysktjctrxfkcejjwu.supabase.co/storage/v1/object/sign/uzta-product-photos/${path}?token=fixture`;
    (f.api as any).storage = {
      from: () => ({
        upload,
        createSignedUrls: vi.fn().mockResolvedValue({
          data: [{ path, signedUrl: signed }],
          error: null,
        }),
      }),
    };
    const { data } = await loadCloudData(user, f.api);
    expect(data.products[0].photoUrl).toBe(signed);
    f.log.length = 0;
    await persistCloudCommand(
      data,
      {
        type: "product",
        value: {
          ...data.products[0],
          photo: `data:image/webp;base64,${btoa("RIFFxxxxWEBPtest-pixels")}`,
        },
      },
      user,
      FARM,
      f.api,
    );
    const saved = f.log.find(
      (l) => l.table === "uzta_products" && l.operation === "upsert",
    )!.value;
    expect(saved.photo_path).toBe(upload.mock.calls[0][0]);
    expect(saved.photo_path).not.toBe(path);
    expect(saved).not.toHaveProperty("photo");
    expect(saved).not.toHaveProperty("photoUrl");
  });
  it("does not save product metadata when its photo upload fails", async () => {
    const f = fixture();
    const { data } = await loadCloudData(user, f.api);
    f.log.length = 0;
    (f.api as any).storage = {
      from: () => ({
        upload: vi.fn().mockResolvedValue({ error: { message: "offline" } }),
      }),
    };
    await expect(
      persistCloudCommand(
        data,
        {
          type: "product",
          value: {
            ...data.products[0],
            photo: `data:image/webp;base64,${btoa("RIFFxxxxWEBPtest-pixels")}`,
          },
        },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow(/subir/);
    expect(f.log).toHaveLength(0);
  });
  it("creates a store only for the verified account and excludes presentation-only fields", async () => {
    const f = fixture();
    const farm = {
      id: FARM,
      name: " Mi tienda ",
      location: "Localidad de prueba",
      description: "Prueba",
      ecological: false,
      distance: "Sin calcular",
      slots: [],
    };
    await persistCloudCommand(
      emptyCloudData(),
      { type: "farm", value: farm },
      user,
      null,
      f.api,
    );
    expect(f.log[0].value).toEqual({
      id: FARM,
      owner_id: USER,
      name: "Mi tienda",
      seller_type: null,
      eusko_notes: false,
      eusko_digital: false,
      location: "Localidad de prueba",
      description: "Prueba",
      ecological: false,
      active: true,
    });
    await expect(
      persistCloudCommand(
        emptyCloudData(),
        { type: "farm", value: farm },
        user,
        OTHER,
        f.api,
      ),
    ).rejects.toThrow(/pertenece/);
    expect(f.log).toHaveLength(1);
  });
  it("validates all new pickup slots before any store write", async () => {
    const f = fixture();
    const { data } = await loadCloudData(user, f.api);
    f.log.length = 0;
    const farm = {
      ...data.farms[0],
      name: "Cambio pendiente",
      slots: [
        { id: ORDER, date: "2040-01-03", start: "10:00", end: "11:00" },
        { id: ORDER2, date: "2040-01-03", start: "10:30", end: "11:30" },
      ],
    };
    await expect(
      persistCloudCommand(
        data,
        { type: "farm", value: farm },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow(/solapar/);
    expect(f.log).toHaveLength(0);
  });
  it("sends new pickup slots together with Madrid timezone conversion", async () => {
    const f = fixture();
    const { data } = await loadCloudData(user, f.api);
    f.log.length = 0;
    const farm = {
      ...data.farms[0],
      slots: [
        ...data.farms[0].slots,
        { id: ORDER, date: "2040-01-03", start: "10:00", end: "12:00" },
      ],
    };
    await persistCloudCommand(
      data,
      { type: "farm", value: farm },
      user,
      FARM,
      f.api,
    );
    expect(f.log).toHaveLength(1);
    expect(f.log[0]).toMatchObject({
      table: "uzta_pickup_slots",
      operation: "insert",
      value: [
        {
          id: ORDER,
          producer_id: FARM,
          starts_at: "2040-01-03T09:00:00.000Z",
          ends_at: "2040-01-03T11:00:00.000Z",
          active: true,
        },
      ],
    });
  });
  it("rejects invalid product values and another producer before writing", async () => {
    const f = fixture();
    const { data } = await loadCloudData(user, f.api);
    f.log.length = 0;
    await expect(
      persistCloudCommand(
        data,
        { type: "product", value: { ...data.products[0], priceCents: -1 } },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow();
    await expect(
      persistCloudCommand(
        data,
        { type: "product", value: { ...data.products[0], farmId: OTHER } },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow(/pertenece/);
    expect(f.log).toHaveLength(0);
    await persistCloudCommand(
      data,
      { type: "product", value: data.products[0] },
      user,
      FARM,
      f.api,
    );
    expect(f.log[0].value).toMatchObject({
      producer_id: FARM,
      price_cents: 280,
      stock_units: 20,
      featured: false,
    });
    expect(f.log[0].value).not.toHaveProperty("crop");
  });
  it("converts Madrid pickup times correctly and rejects DST gaps and ambiguous repeated hours", () => {
    expect(madridToUtc("2026-01-15", "17:00")).toBe("2026-01-15T16:00:00.000Z");
    expect(madridToUtc("2026-07-15", "17:00")).toBe("2026-07-15T15:00:00.000Z");
    expect(madridParts("2026-07-15T15:00:00Z").time).toBe("17:00");
    expect(() => madridToUtc("2026-03-29", "02:30")).toThrow(/horario/);
    expect(() => madridToUtc("2026-10-25", "02:30")).toThrow(/horario/);
  });
  it("scopes carts per account and never reads or migrates demonstration data", () => {
    localStorage.setItem("uzta.local.v1", "retained-demo");
    writeCloudCart(USER, {
      quantities: { [PRODUCT]: 2 },
      message: "Mi cuenta",
    });
    expect(readCloudCart(OTHER)).toEqual({ quantities: {}, message: "" });
    expect(readCloudCart(null)).toEqual({ quantities: {}, message: "" });
    expect(readCloudCart(USER).message).toBe("Mi cuenta");
    expect(localStorage.getItem("uzta.local.v1")).toBe("retained-demo");
  });
  it("public loading does not create profiles or read any private table", async () => {
    const f = fixture();
    const loaded = await loadCloudData(null, f.api);
    expect(f.log.map((x) => x.table).sort()).toEqual([
      "uzta_pickup_slots",
      "uzta_producers",
      "uzta_products",
    ]);
    expect(loaded.data.profile.name).toBe("");
    expect(loaded.data.orders).toEqual([]);
    expect(loaded.managedFarmId).toBeNull();
  });
  it("uses the verified account and an actual producer ID instead of demo identities", async () => {
    const f = fixture();
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.managedFarmId).toBe(FARM);
    expect(loaded.data.profile.name).toBe("Perfil guardado");
    expect(loaded.data.profile.email).toBe(user.email);
    expect(loaded.data.products[0].featured).toBe(false);
    expect(loaded.data.products[0].crop).toEqual([0, 0, 0, 0]);
    expect(loaded.data.farms[0].slots[0].start).toBe("17:00");
  });
  it("creates only the current verified profile, without trusting metadata roles", async () => {
    const f = fixture();
    f.rows.uzta_profiles = [];
    await loadCloudData(user, f.api);
    const inserted = f.log.find(
      (x) => x.table === "uzta_profiles" && x.operation === "upsert",
    )!.value;
    expect(inserted.user_id).toBe(USER);
    expect(inserted).not.toHaveProperty("role");
  });
  it("reuses a persisted receipt ID after an unknown transport error or page reload", async () => {
    const f = fixture();
    writeCloudCart(USER, { quantities: { [PRODUCT]: 2 }, message: "" });
    const { data } = await loadCloudData(user, f.api);
    f.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: "transport failed" },
    } as any);
    const first = {
      type: "reserve" as const,
      id: ORDER,
      slotId: SLOT,
      now: "2039-01-01T00:00:00Z",
    };
    await expect(
      persistCloudCommand(data, first, user, FARM, f.api),
    ).rejects.toBeTruthy();
    await persistCloudCommand(
      data,
      { ...first, id: ORDER2 },
      user,
      FARM,
      f.api,
    );
    expect(f.rpc.mock.calls.map((c) => c[1].p_id)).toEqual([ORDER, ORDER]);
    expect(f.rpc.mock.calls[1][1].p_items).toEqual([
      { product_id: PRODUCT, quantity: 2 },
    ]);
    expect(f.rpc.mock.calls[1][1]).not.toHaveProperty("price");
  });
  it("does not send a reservation if its receipt cannot first be saved", async () => {
    const f = fixture();
    writeCloudCart(USER, { quantities: { [PRODUCT]: 2 }, message: "" });
    const { data } = await loadCloudData(user, f.api);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw Error("full");
    });
    await expect(
      persistCloudCommand(
        data,
        { type: "reserve", id: ORDER, slotId: SLOT, now: "" },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow("full");
    expect(f.rpc).not.toHaveBeenCalled();
  });
  it("reconciles a confirmed receipt after reload without duplicating or keeping an already-reserved cart", async () => {
    const f = fixture();
    writeCloudCart(USER, { quantities: { [PRODUCT]: 2 }, message: "" });
    localStorage.setItem(
      pendingCheckoutKey(USER),
      JSON.stringify({ id: ORDER, fingerprint: "fixture" }),
    );
    f.rows.uzta_orders = [order()];
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.data.quantities).toEqual({});
    expect(readCloudCart(USER).quantities).toEqual({});
    expect(localStorage.getItem(pendingCheckoutKey(USER))).toBeNull();
    expect(loaded.data.orders[0].customerId).toBe(USER);
  });
  it("preserves a changed cart when recovering an older confirmed receipt", async () => {
    const f = fixture();
    writeCloudCart(USER, {
      quantities: { [PRODUCT]: 3 },
      message: "Otra cesta",
    });
    localStorage.setItem(
      pendingCheckoutKey(USER),
      JSON.stringify({ id: ORDER, fingerprint: "fixture" }),
    );
    f.rows.uzta_orders = [order()];
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.data.quantities[PRODUCT]).toBe(3);
    expect(loaded.data.message).toBe("Otra cesta");
  });
  it("keeps unavailable cart entries visible so they are not silently discarded", async () => {
    const f = fixture();
    writeCloudCart(USER, { quantities: { [ORDER2]: 1 }, message: "" });
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.data.products.find((p) => p.id === ORDER2)?.active).toBe(
      false,
    );
    expect(loaded.data.quantities[ORDER2]).toBe(1);
  });
});

it("private locations are normalized at the cloud boundary even if an old API returns precision", async () => {
  const f = fixture();
  Object.assign(f.rows.uzta_producers[0], {
    seller_type: "private",
    public_latitude: 43.456123,
    public_longitude: -1.456123,
  });
  const { data } = await loadCloudData(null, f.api);
  expect(data.farms[0].sellerType).toBe("private");
  expect(data.farms[0].position).toEqual({ lat: 43.46, lng: -1.46 });
});

it("writes a private seller with coarse coordinates and no administrative claims", async () => {
  const f = fixture();
  await persistCloudCommand(
    emptyCloudData(),
    {
      type: "farm",
      value: {
        id: FARM,
        name: "Public name",
        location: "Town",
        description: "",
        ecological: false,
        distance: "",
        slots: [],
        sellerType: "private",
        position: { lat: 43.456123, lng: -1.456123 },
      },
    },
    user,
    null,
    f.api,
  );
  expect(f.log[0].value).toMatchObject({
    owner_id: USER,
    seller_type: "private",
    public_latitude: 43.46,
    public_longitude: -1.46,
  });
  expect(f.log[0].value).not.toHaveProperty("role");
});

it("loads favorites again after sign-out and isolates account data", async () => {
  const f = fixture();
  f.rows.uzta_favorites = [{ user_id: USER, product_id: PRODUCT }];
  expect((await loadCloudData(user, f.api)).data.favorites).toEqual([PRODUCT]);
  expect((await loadCloudData(null, f.api)).data.favorites).toEqual([]);
  expect(
    (await loadCloudData({ ...user, id: OTHER }, f.api)).data.favorites,
  ).toEqual([]);
  expect((await loadCloudData(user, f.api)).data.favorites).toEqual([PRODUCT]);
});
it("writes and removes product favorites using only the current account", async () => {
  const f = fixture(),
    data = emptyCloudData();
  await persistCloudCommand(
    data,
    { type: "favorite", id: PRODUCT },
    user,
    null,
    f.api,
  );
  expect(f.log.at(-1)).toMatchObject({
    table: "uzta_favorites",
    operation: "upsert",
    value: { user_id: USER, product_id: PRODUCT },
  });
  data.favorites = [PRODUCT];
  await persistCloudCommand(
    data,
    { type: "favorite", id: PRODUCT },
    user,
    null,
    f.api,
  );
  expect(f.log.at(-1)).toMatchObject({
    operation: "delete",
    filters: [
      ["user_id", USER],
      ["product_id", PRODUCT],
    ],
  });
  await expect(
    persistCloudCommand(
      data,
      { type: "favorite", id: PRODUCT },
      null,
      null,
      f.api,
    ),
  ).rejects.toThrow();
});
it("seller favorites reuse loading and persistence when activated", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const before = config.sellerFavoritesReady;
  config.sellerFavoritesReady = true;
  try {
    const f = fixture();
    f.rows.uzta_producer_favorites = [{ user_id: USER, producer_id: FARM }];
    const data = (await loadCloudData(user, f.api)).data;
    expect(data.sellerFavorites).toEqual([FARM]);
    await persistCloudCommand(
      data,
      { type: "sellerFavorite", id: FARM },
      user,
      null,
      f.api,
    );
    expect(f.log.at(-1)).toMatchObject({
      table: "uzta_producer_favorites",
      operation: "delete",
      filters: [
        ["user_id", USER],
        ["producer_id", FARM],
      ],
    });
    data.sellerFavorites = [];
    await persistCloudCommand(
      data,
      { type: "sellerFavorite", id: FARM },
      user,
      null,
      f.api,
    );
    expect(f.log.at(-1)).toMatchObject({
      table: "uzta_producer_favorites",
      operation: "upsert",
      value: { user_id: USER, producer_id: FARM },
    });
  } finally {
    config.sellerFavoritesReady = before;
  }
});

it("persists seasonal availability and its estimate through existing product writes", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const before = config.availabilityReady;
  config.availabilityReady = true;
  try {
    const f = fixture();
    f.rows.uzta_products[0].availability = "upcoming";
    f.rows.uzta_products[0].expected_available_on = "2040-07-15";
    const loaded = await loadCloudData(user, f.api);
    const product = loaded.data.products[0];
    expect(product.availability).toBe("upcoming");
    expect(product.expectedAvailableOn).toBe("2040-07-15");
    await persistCloudCommand(
      loaded.data,
      { type: "product", value: product },
      user,
      FARM,
      f.api,
    );
    expect(f.log.at(-1)).toMatchObject({
      table: "uzta_products",
      value: { availability: "upcoming", expected_available_on: "2040-07-15" },
    });
    await expect(
      persistCloudCommand(
        loaded.data,
        {
          type: "product",
          value: { ...product, availability: "available", stock: 0 },
        },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow();
  } finally {
    config.availabilityReady = before;
  }
});
it("persists per-product ecological status when productEcologicalReady is enabled", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const before = config.productEcologicalReady;
  config.productEcologicalReady = true;
  try {
    const f = fixture();
    f.rows.uzta_products[0].ecological = false;
    const loaded = await loadCloudData(user, f.api);
    const product = loaded.data.products[0];
    expect(product.ecological).toBe(false);
    await persistCloudCommand(
      loaded.data,
      { type: "product", value: { ...product, ecological: true } },
      user,
      FARM,
      f.api,
    );
    expect(f.log.at(-1)).toMatchObject({
      table: "uzta_products",
      value: { ecological: true },
    });
    // Nullable/absent ecological remains undefined so product inherits farm.ecological
    delete f.rows.uzta_products[0].ecological;
    const inherited = await loadCloudData(user, f.api);
    expect(inherited.data.products[0].ecological).toBeUndefined();
  } finally {
    config.productEcologicalReady = before;
  }
});
it("real reservation rejects upcoming products even if they still have stock", async () => {
  const f = fixture(),
    loaded = await loadCloudData(user, f.api);
  const product = loaded.data.products[0];
  product.availability = "upcoming";
  loaded.data.quantities = { [PRODUCT]: 1 };
  await expect(
    persistCloudCommand(
      loaded.data,
      { type: "reserve", slotId: SLOT, id: ORDER, now: "2040-01-01T10:00:00Z" },
      user,
      null,
      f.api,
    ),
  ).rejects.toThrow();
  expect(f.rpc).not.toHaveBeenCalled();
});

it("saves the seller's declared Eusko methods through existing ownership writes", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const prior = config.euskoReady;
  config.euskoReady = true;
  try {
    const f = fixture();
    f.rows.uzta_producers[0].eusko_notes = true;
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.data.farms[0].euskoNotes).toBe(true);
    await persistCloudCommand(
      loaded.data,
      {
        type: "farm",
        value: {
          ...loaded.data.farms[0],
          euskoNotes: false,
          euskoDigital: true,
        },
      },
      user,
      FARM,
      f.api,
    );
    expect(
      f.log
        .filter((e) => e.table === "uzta_producers" && e.operation === "upsert")
        .at(-1),
    ).toMatchObject({
      value: { eusko_notes: false, eusko_digital: true, owner_id: USER },
    });
  } finally {
    config.euskoReady = prior;
  }
});
it("sends only an informational payment preference with unchanged reservation quantities", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const prior = config.euskoReady;
  config.euskoReady = true;
  try {
    const f = fixture();
    f.rows.uzta_producers[0].eusko_digital = true;
    const loaded = await loadCloudData(user, f.api);
    loaded.data.quantities = { [PRODUCT]: 1 };
    await persistCloudCommand(
      loaded.data,
      {
        type: "reserve",
        id: ORDER,
        slotId: SLOT,
        now: "2040-01-01T10:00:00Z",
        paymentPreference: "EUSKO",
      },
      user,
      null,
      f.api,
    );
    expect(f.rpc).toHaveBeenCalledWith(
      "uzta_reserve_order_payment",
      expect.objectContaining({
        p_preference: "EUSKO",
        p_items: [{ product_id: PRODUCT, quantity: 1 }],
      }),
    );
  } finally {
    config.euskoReady = prior;
  }
});

it("uses a Google display name only for a new profile, never for privileges", async () => {
  const f = fixture();
  f.rows.uzta_profiles = [];
  await loadCloudData(
    { ...user, user_metadata: { full_name: "Persona Google", role: "admin" } },
    f.api,
  );
  expect(
    f.log.find((e) => e.table === "uzta_profiles" && e.operation === "upsert"),
  ).toMatchObject({ value: { display_name: "Persona Google" } });
  expect(
    f.log.find((e) => e.table === "uzta_profiles" && e.operation === "upsert")
      ?.value,
  ).not.toHaveProperty("role");
});

it("legacy examples remain available to owner history but are not public offers", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const f = fixture(),
    farm = config.knownExampleProducerIds[0],
    product = config.knownExampleProductIds[0];
  f.rows.uzta_producers[0].id = farm;
  f.rows.uzta_products[0].producer_id = farm;
  f.rows.uzta_products[0].id = product;
  f.rows.uzta_pickup_slots[0].producer_id = farm;
  const data = (await loadCloudData(user, f.api)).data;
  expect(data.products).toHaveLength(1);
  expect(data.products[0].catalogVisible).toBe(false);
  expect(data.farms[0].catalogVisible).toBe(false);
  const { canReserve } = await import("./availability");
  expect(canReserve(data.products[0])).toBe(false);
  expect(
    f.log.filter((e) => e.table !== "uzta_profiles" && e.operation !== "read"),
  ).toEqual([]);
});

it("server approval result overrides ownership and editable metadata", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const previous = config.producerApprovalsReady;
  config.producerApprovalsReady = true;
  try {
    const f = fixture();
    f.rpc.mockResolvedValue({
      data: { approved: false, admin: false, status: "revoked" } as any,
      error: null,
    });
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.managedFarmId).toBeNull();
    expect(loaded.data.producerAccess?.admin).toBe(false);
    await expect(
      persistCloudCommand(
        loaded.data,
        { type: "complete", id: ORDER },
        user,
        FARM,
        f.api,
      ),
    ).rejects.toThrow("aprobación");
    expect(f.log.filter((e) => e.operation !== "read")).toEqual([]);
  } finally {
    config.producerApprovalsReady = previous;
  }
});
it("approval query errors never fall back to editable user metadata", async () => {
  const config = (await import("../../config/uzta-cloud.public.json")).default;
  const previous = config.producerApprovalsReady;
  config.producerApprovalsReady = true;
  try {
    const f = fixture();
    f.rpc.mockResolvedValue({
      data: null as any,
      error: { code: "42501" } as any,
    });
    await expect(loadCloudData(user, f.api)).rejects.toEqual({ code: "42501" });
  } finally {
    config.producerApprovalsReady = previous;
  }
});

it("activated approval loads a server-approved producer and preserves management access", async () => {
  approvalConfig.producerApprovalsReady = true;
  const f = fixture();
  f.rpc.mockResolvedValue({
    data: { approved: true, admin: false, status: "approved" } as any,
    error: null,
  });
  const loaded = await loadCloudData(user, f.api);
  expect(loaded.managedFarmId).toBe(FARM);
  expect(loaded.data.producerAccess?.approved).toBe(true);
  await persistCloudCommand(
    loaded.data,
    { type: "product", value: loaded.data.products[0] },
    user,
    FARM,
    f.api,
  );
  expect(
    f.log.some((e) => e.table === "uzta_products" && e.operation === "upsert"),
  ).toBe(true);
});

it("preserves original UTC pickup instants for cancellation during repeated local hours", async () => {
  for (const instant of ["2026-10-25T00:30:00Z", "2026-10-25T01:30:00Z"]) {
    const f = fixture();
    f.rows.uzta_orders = [
      {
        ...order(),
        pickup_starts_at: instant,
        pickup_ends_at: "2026-10-25T02:30:00Z",
      },
    ];
    const loaded = await loadCloudData(user, f.api);
    expect(loaded.data.orders[0].pickup.startsAt).toBe(instant);
    expect(loaded.data.orders[0].pickup.start).toBe("02:30");
  }
});

it("verified sign-in retains visitor basket once and never transfers it to a second account", () => {
  const guest = {
    quantities: { [PRODUCT]: 2 },
    message: "Recogida por la tarde",
  };
  writeCloudCart(null, guest);
  expect(adoptGuestCart(USER)).toBe(true);
  expect(readCloudCart(USER)).toEqual(guest);
  expect(readCloudCart(null)).toEqual({ quantities: {}, message: "" });
  expect(adoptGuestCart(OTHER)).toBe(false);
  expect(readCloudCart(OTHER)).toEqual({ quantities: {}, message: "" });
});
it("visitor basket never replaces a saved account basket or an uncertain reservation", () => {
  const guest = { quantities: { [PRODUCT]: 2 }, message: "Visitante" };
  const saved = { quantities: { [PRODUCT]: 1 }, message: "Cuenta" };
  writeCloudCart(null, guest);
  writeCloudCart(USER, saved);
  expect(adoptGuestCart(USER)).toBe(false);
  expect(readCloudCart(USER)).toEqual(saved);
  writeCloudCart(USER, { quantities: {}, message: "" });
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({ id: ORDER, fingerprint: "pending" }),
  );
  expect(adoptGuestCart(USER)).toBe(false);
  expect(readCloudCart(null)).toEqual(guest);
});

it("visitor basket stays separate when the account has an uncertain batch", () => {
  const guest = { quantities: { [PRODUCT]: 2 }, message: "" };
  writeCloudCart(null, guest);
  localStorage.setItem(pendingBatchKey(USER), "pending");
  expect(adoptGuestCart(USER)).toBe(false);
  expect(readCloudCart(null)).toEqual(guest);
  expect(readCloudCart(USER).quantities).toEqual({});
});

it("unreadable visitor storage cannot block sign-in or be silently erased", () => {
  localStorage.setItem(cartKey(null), "unreadable");
  expect(adoptGuestCart(USER)).toBe(false);
  expect(localStorage.getItem(cartKey(null))).toBe("unreadable");
  expect(localStorage.getItem(cartKey(USER))).toBeNull();
});

it("market pickup uses explicit wrapper and records the place in the retry fingerprint", async () => {
  const previous = approvalConfig.marketsReady;
  approvalConfig.marketsReady = true;
  try {
    const f = fixture();
    const { data } = await loadCloudData(user, f.api);
    data.quantities[PRODUCT] = 2;
    const s = data.farms[0].slots[0];
    s.marketParticipationId = FARM;
    s.marketPickup = {
      id: OTHER,
      name: "Isolated market",
      address: "Fixture",
      locality: "Fixture",
      lat: 43.49,
      lng: -1.47,
      date: s.date,
      timezone: "Europe/Paris",
    };
    await persistCloudCommand(
      data,
      { type: "reserve", id: ORDER, slotId: SLOT, now: "2039-01-01T00:00:00Z" },
      user,
      FARM,
      f.api,
    );
    expect(f.rpc).toHaveBeenCalledWith(
      "uzta_reserve_market_order",
      expect.objectContaining({ p_id: ORDER, p_slot: SLOT }),
    );
    const pending = JSON.parse(localStorage.getItem(pendingCheckoutKey(USER))!);
    expect(JSON.parse(pending.fingerprint).pickup.marketId).toBe(OTHER);
  } finally {
    approvalConfig.marketsReady = previous;
  }
});

it("updates only stock_units and availability with optimistic concurrency check", async () => {
  const f = fixture();
  const { data } = await loadCloudData(user, f.api);
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  await persistCloudCommand(
    data,
    { type: "product-stock", id: PRODUCT, stock: 0, expectedStock: 20 },
    user,
    FARM,
    f.api,
  );
  const updateCall = f.log.find(
    (entry) => entry.table === "uzta_products" && entry.operation === "update",
  );
  expect(updateCall?.value).toEqual({
    stock_units: 0,
    availability: "sold_out",
  });
  expect(updateCall?.filters).toEqual([
    ["id", PRODUCT],
    ["producer_id", FARM],
    ["stock_units", 20],
  ]);

  // Simulate another device or reservation changing stock_units before this update lands.
  f.rows.uzta_products[0].stock_units = 17;
  await expect(
    persistCloudCommand(
      data,
      { type: "product-stock", id: PRODUCT, stock: 19, expectedStock: 20 },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toThrow(/cambiaron mientras tanto/);
});

it("preserves upcoming availability when updating stock to zero in cloud", async () => {
  const f = fixture();
  f.rows.uzta_products[0].availability = "upcoming";
  f.rows.uzta_products[0].expected_available_on = "2040-07-15";
  const { data } = await loadCloudData(user, f.api);
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  await persistCloudCommand(
    data,
    { type: "product-stock", id: PRODUCT, stock: 0, expectedStock: 20 },
    user,
    FARM,
    f.api,
  );
  const updateCall = f.log.find(
    (entry) => entry.table === "uzta_products" && entry.operation === "update",
  );
  expect(updateCall?.value).toEqual({
    stock_units: 0,
    availability: "upcoming",
  });
});

it("refuses to reuse a pending single reservation ID when the basket, slot, or payment preference changed", async () => {
  const f = fixture();
  writeCloudCart(USER, { quantities: { [PRODUCT]: 2 }, message: "" });
  const { data } = await loadCloudData(user, f.api);
  f.rows.uzta_producers[0].eusko_digital = true;
  data.farms[0].euskoDigital = true;
  const previous = await import("./checkout-receipt");
  const originalFingerprint = previous.checkoutFingerprint(
    { [PRODUCT]: 2 },
    "",
    data.farms[0].slots[0],
  );
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({
      id: ORDER,
      fingerprint: originalFingerprint,
      paymentPreference: "EUR",
    }),
  );
  await expect(
    persistCloudCommand(
      data,
      {
        type: "reserve",
        id: ORDER2,
        slotId: SLOT,
        now: "2039-01-01T00:00:00Z",
        paymentPreference: "EUSKO",
      },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toThrow(/cambiar una reserva pendiente/);
  data.quantities[PRODUCT] = 3;
  await expect(
    persistCloudCommand(
      data,
      {
        type: "reserve",
        id: ORDER2,
        slotId: SLOT,
        now: "2039-01-01T00:00:00Z",
        paymentPreference: "EUR",
      },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toThrow(/cambiar una reserva pendiente/);
  expect(f.rpc).not.toHaveBeenCalled();
  expect(JSON.parse(localStorage.getItem(pendingCheckoutKey(USER))!).id).toBe(
    ORDER,
  );
});

it("corrupt single or batch pending markers never crash loadCloudData and block writes until cleared", async () => {
  const f = fixture();
  writeCloudCart(USER, { quantities: { [PRODUCT]: 1 }, message: "" });
  localStorage.setItem(pendingCheckoutKey(USER), "{broken-json");
  localStorage.setItem(pendingBatchKey(USER), "not-valid-batch");
  const loaded = await loadCloudData(user, f.api);
  expect(loaded.data.products).toHaveLength(1);
  expect(localStorage.getItem(pendingCheckoutKey(USER))).toBe("{broken-json");
  expect(localStorage.getItem(pendingBatchKey(USER))).toBe("not-valid-batch");
  await expect(
    persistCloudCommand(
      loaded.data,
      {
        type: "reserve",
        id: ORDER,
        slotId: SLOT,
        now: "2039-01-01T00:00:00Z",
      },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toThrow(/pendiente/i);
  expect(f.rpc).not.toHaveBeenCalled();
});

it("marks disappeared cart items as priceUnavailable and blocks reserving unverified prices", async () => {
  const f = fixture();
  writeCloudCart(USER, { quantities: { [ORDER2]: 1 }, message: "" });
  const loaded = await loadCloudData(user, f.api);
  const missing = loaded.data.products.find((p) => p.id === ORDER2);
  expect(missing?.priceUnavailable).toBe(true);
  await expect(
    persistCloudCommand(
      loaded.data,
      {
        type: "reserve",
        id: ORDER,
        slotId: SLOT,
        now: "2039-01-01T00:00:00Z",
      },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toThrow(/disponibilidad/i);
  expect(f.rpc).not.toHaveBeenCalled();
});

it("paginates more than 1,000 products and orders in 500-row blocks without duplicates or losses", async () => {
  const f = fixture();
  const makeUuid = (prefix: string, n: number) =>
    `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;
  const allProducts = Array.from({ length: 1120 }, (_, i) => ({
    id: makeUuid("10000000", i + 1),
    producer_id: FARM,
    name: `Producto ${i + 1}`,
    price_cents: 100 + i,
    unit: "unidad",
    category: "Verduras",
    stock_units: 5,
    active: true,
    featured: false,
  }));
  const allOrders = Array.from({ length: 1050 }, (_, i) => ({
    id: makeUuid("20000000", i + 1),
    producer_id: FARM,
    customer_id: USER,
    producer_name: "Mi huerta",
    created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
    pickup_starts_at: "2040-01-02T16:00:00Z",
    pickup_ends_at: "2040-01-02T17:00:00Z",
    message: "",
    status: "Pendiente",
    items: [
      {
        product_id: PRODUCT,
        product_name: "Tomates",
        unit_price_cents: 280,
        unit: "kg",
        quantity: 1,
      },
    ],
  })).reverse();
  const ranges: { table: string; from: number; to: number }[] = [];
  const origFrom = f.api.from;
  const paginatedApi = {
    ...f.api,
    from: (table: string) => {
      if (table !== "uzta_products" && table !== "uzta_orders") {
        return origFrom(table);
      }
      const source = table === "uzta_products" ? allProducts : allOrders;
      let range: [number, number] | undefined;
      const builder: any = {
        select: () => builder,
        order: () => builder,
        eq: () => builder,
        range: (from: number, to: number) => {
          range = [from, to];
          ranges.push({ table, from, to });
          return builder;
        },
        then: (resolve: any, reject: any) => {
          const [from, to] = range ?? [0, source.length - 1];
          // Inject a boundary duplicate to ensure deduplication across pages.
          const slice = source.slice(from, to + 1);
          const data =
            from > 0 && slice.length > 0 ? [source[from - 1], ...slice.slice(0, -1)] : slice;
          if (from > 0 && slice.length > 0 && from + slice.length === source.length) {
            data.push(slice[slice.length - 1]);
          }
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return builder;
    },
  } as unknown as SupabaseClient;

  const loaded = await loadCloudData(user, paginatedApi);
  expect(loaded.data.products).toHaveLength(1120);
  expect(new Set(loaded.data.products.map((p) => p.id)).size).toBe(1120);
  expect(loaded.data.orders).toHaveLength(1050);
  expect(new Set(loaded.data.orders.map((o) => o.id)).size).toBe(1050);
  expect(loaded.data.orders[0].id).toBe(allOrders[0].id);
  expect(loaded.data.orders[1049].id).toBe(allOrders[1049].id);
  expect(ranges.filter((r) => r.table === "uzta_products")).toEqual([
    { table: "uzta_products", from: 0, to: 499 },
    { table: "uzta_products", from: 500, to: 999 },
    { table: "uzta_products", from: 1000, to: 1499 },
  ]);
  expect(ranges.filter((r) => r.table === "uzta_orders")).toEqual([
    { table: "uzta_orders", from: 0, to: 499 },
    { table: "uzta_orders", from: 500, to: 999 },
    { table: "uzta_orders", from: 1000, to: 1499 },
  ]);
});

it("maps cancelled_at and cancelled_by without inventing historical values", async () => {
  const f = fixture();
  f.rows.uzta_orders = [
    {
      id: ORDER,
      producer_id: FARM,
      customer_id: USER,
      producer_name: "Mi huerta",
      created_at: "2026-10-01T10:00:00Z",
      pickup_starts_at: "2040-01-02T16:00:00Z",
      pickup_ends_at: "2040-01-02T17:00:00Z",
      message: "",
      status: "Cancelado",
      cancelled_at: "2026-10-02T09:15:00Z",
      cancelled_by: USER,
      items: [
        {
          product_id: PRODUCT,
          product_name: "Tomates",
          unit_price_cents: 280,
          unit: "kg",
          quantity: 2,
        },
      ],
    },
    {
      id: ORDER2,
      producer_id: FARM,
      customer_id: USER,
      producer_name: "Mi huerta",
      created_at: "2026-10-01T08:00:00Z",
      pickup_starts_at: "2040-01-02T16:00:00Z",
      pickup_ends_at: "2040-01-02T17:00:00Z",
      message: "",
      status: "Cancelado",
      cancelled_at: null,
      cancelled_by: null,
      items: [
        {
          product_id: PRODUCT,
          product_name: "Tomates",
          unit_price_cents: 250,
          unit: "kg",
          quantity: 1,
        },
      ],
    },
  ];
  const loaded = await loadCloudData(user, f.api);
  const first = loaded.data.orders.find((o) => o.id === ORDER)!;
  const second = loaded.data.orders.find((o) => o.id === ORDER2)!;
  expect(first.cancelledAt).toBe("2026-10-02T09:15:00Z");
  expect(first.cancelledBy).toBe(USER);
  expect(second.cancelledAt).toBeUndefined();
  expect(second.cancelledBy).toBeUndefined();
});

it("maps known Supabase P0001 errors to specific user-facing messages", () => {
  expect(
    cloudMessage({ code: "P0001", message: "Product unavailable" }),
  ).toBe("Stock insuficiente o producto no disponible.");
  expect(
    cloudMessage({ code: "P0001", message: "Insufficient stock for item" }),
  ).toBe("Stock insuficiente o producto no disponible.");
  expect(
    cloudMessage({ code: "P0001", message: "Pickup slot unavailable" }),
  ).toBe("La franja de recogida ya no está disponible o ha pasado.");
  expect(
    cloudMessage({ code: "P0001", message: "Eusko not accepted" }),
  ).toBe("Eusko no aceptado por este vendedor.");
  expect(
    cloudMessage({
      code: "P0001",
      message: "Completed reservation cannot be cancelled",
    }),
  ).toBe("Esta reserva ya está completada y no se puede cancelar.");
  expect(
    cloudMessage({
      code: "P0001",
      message: "Cancelled reservation cannot complete",
    }),
  ).toBe("Esta reserva está cancelada y no se puede completar.");
  expect(
    cloudMessage({
      code: "P0001",
      message: "Buyer cancellation deadline passed",
    }),
  ).toBe("El plazo para cancelar esta reserva ya ha pasado.");
  expect(cloudMessage({ code: "P0001", message: "Other error" })).toBe(
    "No se ha confirmado la operación. Revisa el stock, el productor y la franja de recogida.",
  );
  expect(cloudMessage({ code: "PGRST202", message: "Could not find the function" })).toBe(
    "Esta función no está disponible ahora mismo. Inténtalo más tarde.",
  );
  expect(cloudMessage(new Error("Failed to fetch"))).toBe(
    "No se pudo completar la operación. Comprueba tu conexión y vuelve a intentarlo.",
  );
  expect(cloudMessage(new Error("Revisa la disponibilidad de los productos de la cesta."))).toBe(
    "Revisa la disponibilidad de los productos de la cesta.",
  );
  expect(cloudMessage(z.object({ id: z.string().uuid() }).safeParse({ id: "bad" }).error)).toBe(
    "Los datos recibidos no son válidos. Actualiza la pantalla y vuelve a intentarlo.",
  );
});

it("clears pendingCheckoutKey when single reserve RPC fails with PGRST202", async () => {
  const f = fixture();
  writeCloudCart(USER, { quantities: { [PRODUCT]: 1 }, message: "" });
  const { data } = await loadCloudData(user, f.api);
  f.rpc.mockResolvedValueOnce({
    data: null as unknown as string,
    error: { code: "PGRST202", message: "Function not found" } as any,
  });
  await expect(
    persistCloudCommand(
      data,
      {
        type: "reserve",
        id: ORDER,
        slotId: SLOT,
        now: "2039-01-01T00:00:00Z",
        paymentPreference: "EUR",
      },
      user,
      FARM,
      f.api,
    ),
  ).rejects.toMatchObject({ code: "PGRST202" });
  expect(localStorage.getItem(pendingCheckoutKey(USER))).toBeNull();
});
