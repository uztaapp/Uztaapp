import { madridToUtc } from "./cloud-data";
import { t } from "./language";
import type { Farm, Order } from "./local-model";

const timestamp = (value: string) =>
  new Date(value).toISOString().replace(/[-:]|\.\d{3}/g, "");

function escapeText(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[,;]/g, "\\$&");
}

function fold(line: string) {
  const utf8 = new TextEncoder();
  let bytes = 0;
  let folded = "";
  for (const character of line) {
    const size = utf8.encode(character).length;
    if (bytes + size > 75) {
      folded += "\r\n ";
      bytes = 1;
    }
    folded += character;
    bytes += size;
  }
  return folded;
}

export function pickupCalendarUrl(order: Order, farm?: Farm) {
  const { pickup } = order;
  const market = pickup.marketPickup;
  try {
    const zone = market?.timezone;
    const start =
      pickup.startsAt ?? madridToUtc(pickup.date, pickup.start, zone);
    const end = madridToUtc(pickup.date, pickup.end, zone);
    const location = market
      ? [market.name, market.address, market.locality]
          .filter(Boolean)
          .join(", ")
      : (farm?.location ?? pickup.marketLabel ?? "");
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//UZTA//Pickup//EN",
      "BEGIN:VEVENT",
      "UID:" + escapeText(order.id) + "@uzta",
      "DTSTAMP:" + timestamp(order.createdAt),
      "DTSTART:" + timestamp(start),
      ...(Date.parse(end) > Date.parse(start)
        ? ["DTEND:" + timestamp(end)]
        : []),
      "SUMMARY:" + escapeText(t("Recogida") + " · " + order.farmName),
      "LOCATION:" + escapeText(location),
      "END:VEVENT",
      "END:VCALENDAR",
      "",
    ];
    return (
      "data:text/calendar;charset=utf-8," +
      encodeURIComponent(lines.map(fold).join("\r\n"))
    );
  } catch {
    return undefined;
  }
}
