import { describe, it, expect } from "vitest";
import {
  seedStore,
  transition,
  readStore,
  STORAGE_KEY,
  lineTotal,
  storeSchema,
  type LocalStore,
} from "./local-model";
const slot = {
  id: "slot-test",
  date: "2040-01-02",
  start: "17:00",
  end: "18:00",
};
function ready() {
  const s = seedStore();
  s.farms[0].slots = [slot];
  return s;
}
const reserve = {
  type: "reserve" as const,
  id: "reserva-test",
  slotId: slot.id,
  now: "2039-12-01T12:00:00Z",
};
describe("UZTA local reservations", () => {
  it("keeps existing reservations and inventory when the producer withdraws a product", () => {
    const booked = transition(ready(), reserve);
    const product = booked.products.find((p) => p.farmId === "urki")!;
    const updated = transition(booked, {
      type: "withdraw-product",
      id: product.id,
    });
    expect(updated.orders).toEqual(booked.orders);
    expect(updated.products.find((p) => p.id === product.id)).toEqual({
      ...product,
      active: false,
    });
    const other = booked.products.find((p) => p.farmId !== "urki")!;
    expect(() =>
      transition(booked, { type: "withdraw-product", id: other.id }),
    ).toThrow(/no pertenece/);
  });
  it("rejects overlapping, invalid and past pickup slots", () => {
    const s = ready();
    expect(() =>
      transition(s, {
        type: "farm",
        value: {
          ...s.farms[0],
          slots: [
            slot,
            { ...slot, id: "overlap", start: "17:30", end: "18:30" },
          ],
        },
      }),
    ).toThrow(/solapar/);
    expect(() =>
      transition(s, {
        type: "farm",
        value: { ...s.farms[0], slots: [{ ...slot, date: "2020-01-01" }] },
      }),
    ).toThrow(/futuros/);
    expect(
      storeSchema.safeParse({
        ...s,
        farms: [
          { ...s.farms[0], slots: [{ ...slot, start: "99:00" }] },
          ...s.farms.slice(1),
        ],
      }).success,
    ).toBe(false);
  });
  it("saves one complete snapshot, decrements inventory and clears the basket atomically", () => {
    const before = ready();
    const next = transition(before, reserve);
    const order = next.orders[0];
    expect(order.example).toBe(false);
    expect(order.lines.length).toBeGreaterThan(1);
    expect(order.pickup).toEqual(slot);
    expect(next.orders.filter((saved) => saved.id === reserve.id)).toHaveLength(
      1,
    );
    expect(lineTotal(order.lines)).toBe(1430);
    expect(next.quantities).toEqual({});
    expect(next.products[0].stock).toBe(18);
    expect(before.products[0].stock).toBe(20);
    const changed = transition(next, {
      type: "product",
      value: { ...next.products[0], priceCents: 900, name: "Otro nombre" },
    });
    expect(changed.orders[0].lines[0].priceCents).toBe(280);
    expect(changed.orders[0].lines[0].name).toBe("Tomates");
  });
  it("does not duplicate a repeated checkout request", () => {
    const saved = transition(ready(), reserve);
    const repeated = transition(saved, reserve);
    expect(repeated).toBe(saved);
    expect(repeated.products[0].stock).toBe(18);
  });
  it("rejects stock overselling and permits a mixed basket", () => {
    const s = ready();
    expect(() =>
      transition(s, { type: "quantity", id: "tomates", delta: 100 }),
    ).toThrow(/stock/);
    expect(
      transition(s, { type: "quantity", id: "huevos-poules", delta: 1 })
        .quantities,
    ).toMatchObject({ tomates: 2, "huevos-poules": 1 });
    s.products[0].stock = 1;
    expect(() => transition(s, reserve)).toThrow(/disponibilidad/);
    expect(s.orders).toEqual(seedStore().orders);
    expect(s.products[0].stock).toBe(1);
  });
  it("rejects missing or expired pickup slots and a closed local profile", () => {
    expect(() => transition(seedStore(), reserve)).toThrow(/fecha/);
    const s = ready();
    expect(() =>
      transition(s, { ...reserve, now: "2041-01-01T00:00:00Z" }),
    ).toThrow(/fecha/);
    s.sessionActive = false;
    expect(() => transition(s, reserve)).toThrow(/perfil/);
  });
  it("roundtrips local data and rejects corrupted storage without writing or deleting anything", () => {
    const data = transition(ready(), reserve);
    expect(readStore({ getItem: () => JSON.stringify(data) }).value).toEqual(
      data,
    );
    const invalid = readStore({ getItem: () => "{invalid" });
    expect(invalid.error).toContain("conservar");
    const wrong = structuredClone(data);
    wrong.products[0].priceCents = -1;
    expect(storeSchema.safeParse(wrong).success).toBe(false);
    expect(STORAGE_KEY).toBe("uzta.local.v1");
  });
  it("keeps immutable reservation pickup details after a slot is removed", () => {
    const saved = transition(ready(), reserve);
    const next = transition(saved, {
      type: "farm",
      value: { ...saved.farms[0], slots: [] },
    });
    expect(next.orders[0].pickup).toEqual(slot);
  });
  it("updates stock quickly, syncs availability, preserves price/orders, and rejects invalid or stale updates", () => {
    const booked = transition(ready(), reserve);
    const product = booked.products.find((p) => p.farmId === "urki")!;
    const originalPrice = product.priceCents;
    const originalOrders = booked.orders;

    const zeroed = transition(booked, {
      type: "product-stock",
      id: product.id,
      stock: 0,
      expectedStock: product.stock,
    });
    const zeroedProduct = zeroed.products.find((p) => p.id === product.id)!;
    expect(zeroedProduct.stock).toBe(0);
    expect(zeroedProduct.availability).toBe("sold_out");
    expect(zeroedProduct.priceCents).toBe(originalPrice);
    expect(zeroed.orders).toEqual(originalOrders);

    const restocked = transition(zeroed, {
      type: "product-stock",
      id: product.id,
      stock: 9,
      expectedStock: 0,
    });
    const restockedProduct = restocked.products.find((p) => p.id === product.id)!;
    expect(restockedProduct.stock).toBe(9);
    expect(restockedProduct.availability).toBe("available");

    expect(() =>
      transition(restocked, {
        type: "product-stock",
        id: product.id,
        stock: 4,
        expectedStock: 0,
      }),
    ).toThrow(/cambiaron mientras tanto/);

    for (const bad of [-1, 1.5, 100001]) {
      expect(() =>
        transition(restocked, {
          type: "product-stock",
          id: product.id,
          stock: bad,
          expectedStock: 9,
        }),
      ).toThrow();
    }

    const upcoming = structuredClone(restocked);
    const upcomingProduct = upcoming.products.find((p) => p.id === product.id)!;
    upcomingProduct.availability = "upcoming";
    const stillUpcoming = transition(upcoming, {
      type: "product-stock",
      id: product.id,
      stock: 0,
      expectedStock: 9,
    });
    expect(
      stillUpcoming.products.find((p) => p.id === product.id)?.availability,
    ).toBe("upcoming");

    const other = booked.products.find((p) => p.farmId !== "urki")!;
    expect(() =>
      transition(booked, {
        type: "product-stock",
        id: other.id,
        stock: 3,
        expectedStock: other.stock,
      }),
    ).toThrow(/no pertenece/);

    const closed = { ...restocked, sessionActive: false };
    expect(() =>
      transition(closed, {
        type: "product-stock",
        id: product.id,
        stock: 1,
        expectedStock: 9,
      }),
    ).toThrow(/perfil/);
  });

  it("restores stock and availability on cancel without turning upcoming products available", () => {
    const base = ready();
    const first = base.products.find((p) => p.id === "tomates")!;
    const second = base.products.find((p) => p.farmId === "urki" && p.id !== "tomates")!;
    // Reserve all remaining stock of tomates (sold_out) and part of second product.
    first.stock = 2;
    first.availability = "available";
    second.stock = 3;
    second.availability = "available";
    base.quantities = { [first.id]: 2, [second.id]: 1 };

    const booked = transition(base, reserve);
    expect(booked.products.find((p) => p.id === first.id)?.stock).toBe(0);
    expect(booked.products.find((p) => p.id === first.id)?.availability).toBe(
      "sold_out",
    );

    // Mark second product as upcoming before cancelling to ensure upcoming stays upcoming.
    const withUpcoming = structuredClone(booked);
    withUpcoming.products.find((p) => p.id === second.id)!.availability =
      "upcoming";

    const cancelled = transition(withUpcoming, {
      type: "cancel",
      id: reserve.id,
    });
    const restoredFirst = cancelled.products.find((p) => p.id === first.id)!;
    const restoredSecond = cancelled.products.find((p) => p.id === second.id)!;
    expect(restoredFirst.stock).toBe(2);
    expect(restoredFirst.availability).toBe("available");
    expect(restoredSecond.stock).toBe(3);
    expect(restoredSecond.availability).toBe("upcoming");
    expect(cancelled.orders.find((o) => o.id === reserve.id)?.status).toBe(
      "Cancelado",
    );

    // Repeating cancel does not double-restore stock.
    const cancelledAgain = transition(cancelled, {
      type: "cancel",
      id: reserve.id,
    });
    expect(cancelledAgain).toBe(cancelled);
    expect(cancelledAgain.products.find((p) => p.id === first.id)?.stock).toBe(2);
  });
});
