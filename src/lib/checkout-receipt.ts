import { z } from "zod";
export const pendingCheckoutKey = (userId: string) =>
  `uzta.cloud.checkout.v1.${userId}`;
export const pendingSchema = z.object({
  id: z.string().uuid(),
  fingerprint: z.string(),
});
export function pendingReservationId(userId: string): string | null {
  const raw = localStorage.getItem(pendingCheckoutKey(userId));
  return raw ? pendingSchema.parse(JSON.parse(raw)).id : null;
}

export function reservationCode(id: string) {
  return id.slice(0, 8).toUpperCase();
}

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
