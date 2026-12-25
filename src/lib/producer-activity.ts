import type { LocalStore, Order } from "./local-model";
import { availabilityOf } from "./availability";
import {
  addDays,
  localDay,
  marketPresence,
  pickupInstant,
  type MarketData,
} from "./markets";

export type PickupGroup = {
  key: string;
  date: string;
  start: string;
  end: string;
  startsAtMs: number;
  isDue: boolean;
  orders: Order[];
};

export function orderPickupStartMs(order: Order): number {
  try {
    const value = Date.parse(
      order.pickup.startsAt ??
        pickupInstant(order.pickup.date, order.pickup.start, "Europe/Madrid"),
    );
    return Number.isFinite(value) ? value : Number.MAX_SAFE_INTEGER;
  } catch {
    return Number.MAX_SAFE_INTEGER;
  }
}

export function groupOrdersByPickupSlot(
  orders: readonly Order[],
  now = new Date(),
): PickupGroup[] {
  const nowMs = now.getTime();
  const buckets = new Map<string, PickupGroup>();
  for (const order of orders) {
    if (order.status !== "Pendiente" || order.example) continue;
    const key = `${order.pickup.date}|${order.pickup.start}|${order.pickup.end}`;
    const startsAtMs = orderPickupStartMs(order);
    const hasExactStart = order.pickup.startsAt
      ? Number.isFinite(Date.parse(order.pickup.startsAt))
      : false;
    const isDue = hasExactStart && Date.parse(order.pickup.startsAt!) <= nowMs;
    const existing = buckets.get(key);
    if (existing) {
      existing.orders.push(order);
      if (startsAtMs < existing.startsAtMs) existing.startsAtMs = startsAtMs;
      if (isDue) existing.isDue = true;
    } else {
      buckets.set(key, {
        key,
        date: order.pickup.date,
        start: order.pickup.start,
        end: order.pickup.end,
        startsAtMs,
        isDue,
        orders: [order],
      });
    }
  }
  return [...buckets.values()]
    .map((group) => ({
      ...group,
      orders: group.orders
        .slice()
        .sort(
          (a, b) =>
            a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        ),
    }))
    .sort(
      (a, b) =>
        a.startsAtMs - b.startsAtMs ||
        a.date.localeCompare(b.date) ||
        a.start.localeCompare(b.start) ||
        a.end.localeCompare(b.end),
    );
}

// Presentation only: existing stock, reservation and attendance rules stay intact.
export function producerActivity(
  data: LocalStore,
  farmId: string,
  now = new Date(),
) {
  const products = data.products.filter(
    (p) => p.farmId === farmId && p.catalogVisible !== false,
  );
  const orders = data.orders.filter((o) => o.farmId === farmId && !o.example);
  const pending = orders.filter((o) => o.status === "Pendiente");
  const collectionDue = new Set(
    pending
      .filter((o) => {
        // A missing timestamp does not prove that collection has begun.
        const start = o.pickup.startsAt ? Date.parse(o.pickup.startsAt) : NaN;
        return Number.isFinite(start) && start <= now.getTime();
      })
      .map((o) => o.id),
  );
  const available = products.filter(
    (p) => p.active && availabilityOf(p) === "available",
  );
  const upcomingProducts = products.filter(
    (p) => p.active && availabilityOf(p) === "upcoming",
  );
  const withdrawn = products.filter((p) => !p.active);
  const upcomingPickups = groupOrdersByPickupSlot(pending, now);
  return {
    products,
    orders,
    pending,
    collectionDue,
    active: products.filter((p) => p.active).length,
    completed: orders.filter((o) => o.status === "Completado").length,
    available,
    upcomingProducts,
    withdrawn,
    upcomingPickups,
    depleted: products.filter(
      (p) => p.active && availabilityOf(p) === "sold_out",
    ),
  };
}

export function producerMarketActivity(
  data: MarketData,
  farmId: string,
  now = new Date(),
) {
  const today = localDay(now);
  const occurrences = data.participants
    .filter((p) => p.producer_id === farmId && p.active)
    .flatMap((p) => marketPresence(data, p, today, addDays(today, 90)))
    .filter((o) => {
      if (o.day !== today || !o.closes) return true;
      try {
        return (
          Date.parse(pickupInstant(o.day, o.closes, o.market.timezone)) >
          now.getTime()
        );
      } catch {
        return false;
      }
    })
    .sort((a, b) =>
      (a.day + (a.opens ?? "")).localeCompare(b.day + (b.opens ?? "")),
    );
  const seen = new Set<string>();
  return occurrences.filter((o) => {
    if (seen.has(o.market.id)) return false;
    seen.add(o.market.id);
    return true;
  });
}
