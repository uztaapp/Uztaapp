import { z } from "zod";

export const pendingCheckoutKey = (userId: string) =>
  `uzta.cloud.checkout.v1.${userId}`;
export const pendingSchema = z.object({
  id: z.string().uuid(),
  fingerprint: z.string(),
  paymentPreference: z.enum(["EUR", "EUSKO"]).optional(),
});
export type PendingCheckout = z.infer<typeof pendingSchema>;

export const pendingBatchKey = (userId: string) =>
  `uzta.cloud.checkout.batch.v1.${userId}`;
export const pendingBatchSchema = z.object({
  fingerprint: z.string(),
  orders: z
    .array(
      z.object({
        id: z.uuid(),
        farmId: z.uuid(),
        slotId: z.uuid(),
        paymentPreference: z.enum(["EUR", "EUSKO"]),
      }),
    )
    .min(2)
    .max(20),
});
export type PendingBatch = z.infer<typeof pendingBatchSchema>;

export type PendingMarkerState<T> =
  | { status: "none" }
  | { status: "valid"; value: T; raw: string }
  | { status: "corrupt"; raw: string };

export function readPendingCheckout(
  userId: string,
): PendingMarkerState<PendingCheckout> {
  const raw = localStorage.getItem(pendingCheckoutKey(userId));
  if (raw === null) return { status: "none" };
  try {
    return { status: "valid", value: pendingSchema.parse(JSON.parse(raw)), raw };
  } catch {
    return { status: "corrupt", raw };
  }
}

export function readPendingBatch(
  userId: string,
): PendingMarkerState<PendingBatch> {
  const raw = localStorage.getItem(pendingBatchKey(userId));
  if (raw === null) return { status: "none" };
  try {
    return {
      status: "valid",
      value: pendingBatchSchema.parse(JSON.parse(raw)),
      raw,
    };
  } catch {
    return { status: "corrupt", raw };
  }
}

export type FingerprintSlot = {
  date: string;
  start: string;
  end: string;
  marketPickup?: { id: string } | undefined;
};

export function checkoutFingerprint(
  quantities: Record<string, number>,
  message: string,
  slot: FingerprintSlot | undefined,
) {
  return JSON.stringify({
    items: Object.entries(quantities)
      .filter(([, q]) => q > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
    message,
    pickup: slot
      ? {
          date: slot.date,
          start: slot.start,
          end: slot.end,
          ...(slot.marketPickup ? { marketId: slot.marketPickup.id } : {}),
        }
      : null,
  });
}

export function pendingMatchesCheckout(
  pending: PendingCheckout,
  fingerprint: string,
  paymentPreference?: "EUR" | "EUSKO",
) {
  if (pending.fingerprint !== fingerprint) return false;
  if (
    pending.paymentPreference !== undefined &&
    paymentPreference !== undefined &&
    pending.paymentPreference !== paymentPreference
  )
    return false;
  return true;
}

export function pendingBatchSelectionsKey(
  orders: readonly {
    farmId: string;
    slotId: string;
    paymentPreference: "EUR" | "EUSKO";
  }[],
) {
  return JSON.stringify(
    orders
      .map(({ farmId, slotId, paymentPreference }) => [
        farmId,
        slotId,
        paymentPreference,
      ])
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}

export function pendingReservationId(userId: string): string | null {
  const state = readPendingCheckout(userId);
  return state.status === "valid" ? state.value.id : null;
}

export function reservationCode(id: string) {
  return id.slice(0, 8).toUpperCase();
}

export type ReceiptSnapshotLine = {
  productId: string;
  name: string;
  unit: string;
  quantity: number;
  priceCents: number;
  crop: number[];
};

export type ReceiptSnapshot = {
  id: string;
  farmId: string;
  farmName: string;
  farmNameLanguage?: "es" | "fr" | "eu" | "en";
  location?: string;
  createdAt: string;
  pickup: import("./local-model").Slot;
  lines: ReceiptSnapshotLine[];
  message: string;
  paymentPreference?: "EUR" | "EUSKO";
};

export function receiptSnapshotOrder(
  snapshot: ReceiptSnapshot,
): import("./local-model").Order {
  return {
    id: snapshot.id,
    farmId: snapshot.farmId,
    farmName: snapshot.farmName,
    createdAt: snapshot.createdAt,
    pickup: snapshot.pickup,
    message: snapshot.message,
    status: "Pendiente",
    lines: snapshot.lines,
    example: false,
    paymentPreference: snapshot.paymentPreference ?? null,
  };
}


