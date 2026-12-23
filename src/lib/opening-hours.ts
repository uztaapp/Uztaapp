import { z } from "zod";
import type { Slot } from "./local-model";

export const weekdays = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
] as const;

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const openingHoursSchema = z
  .array(
    z
      .object({
        day: z.number().int().min(1).max(7),
        start: time,
        end: time,
      })
      .refine((hours) => hours.start < hours.end),
  )
  .max(7)
  .refine(
    (hours) => new Set(hours.map((row) => row.day)).size === hours.length,
  );

export type OpeningHours = z.infer<typeof openingHoursSchema>;

function clockTime(minutes: number) {
  return (
    String(Math.floor(minutes / 60)).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}

export function openingPickupSlots(
  hours: OpeningHours,
  slots: Slot[],
  now = new Date(),
): Slot[] {
  const localNow = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Madrid",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
  const start = new Date(localNow.slice(0, 10) + "T12:00:00Z");
  const manual = slots.filter((slot) => !slot.recurring);
  const next = [...manual];
  for (let offset = 0; offset < 28; offset++) {
    const day = new Date(start);
    day.setUTCDate(start.getUTCDate() + offset);
    const date = day.toISOString().slice(0, 10);
    const window = hours.find((row) => row.day === (day.getUTCDay() || 7));
    if (!window) continue;
    const [openingHour, openingMinute] = window.start.split(":").map(Number);
    const [closingHour, closingMinute] = window.end.split(":").map(Number);
    const closing = closingHour * 60 + closingMinute;
    for (
      let minute = openingHour * 60 + openingMinute;
      minute < closing;
      minute += 60
    ) {
      const slotStart = clockTime(minute);
      const slotEnd = clockTime(Math.min(minute + 60, closing));
      if (date + " " + slotStart <= localNow) continue;
      if (
        manual.some(
          (slot) =>
            !slot.marketParticipationId &&
            !slot.marketLabel &&
            !slot.marketPickup &&
            slot.date === date &&
            slot.start < slotEnd &&
            slot.end > slotStart,
        )
      )
        continue;
      const old = slots.find(
        (slot) =>
          slot.recurring &&
          slot.date === date &&
          slot.start === slotStart &&
          slot.end === slotEnd,
      );
      next.push({
        id: old?.id ?? `weekly-${date}-${slotStart}-${slotEnd}`,
        date,
        start: slotStart,
        end: slotEnd,
        recurring: true,
      });
    }
  }
  return next;
}
