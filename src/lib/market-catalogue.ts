import catalogue from "../data/markets-initial.json";
import {
  marketSchema,
  ruleSchema,
  type Market,
  type MarketData,
} from "./markets";

export const marketCatalogue = catalogue;
export const verifiedMarketCatalogue = catalogue.filter(
  (entry) => entry.review_status === "verified",
);

// Real researched facts, rendered read-only using the existing calendar/list/map.
// This never supplies the Supabase provider, participation forms or checkout.
// The page calls it only in development / Vercel preview while activation is off.
export function marketCatalogueData(): MarketData {
  return {
    markets: verifiedMarketCatalogue.map((entry) =>
      marketSchema.parse({
        ...entry.data,
        id: entry.catalog_id,
        status: "published", // Calendar visibility only; not a database write.
        verified_at: entry.verified_on + "T00:00:00Z",
        updated_at: entry.verified_on + "T00:00:00Z",
      }),
    ),
    rules: verifiedMarketCatalogue.flatMap((entry) =>
      entry.rules.map((rule, index) =>
        ruleSchema.parse({
          ...rule,
          id: entry.catalog_id.slice(0, -4) + String(index).padStart(4, "0"),
          market_id: entry.catalog_id,
          participation_id: null,
        }),
      ),
    ),
    exceptions: [],
    participants: [],
  };
}

export function isCatalogueReview(
  enabled: boolean,
  cloudReady: boolean,
  error: string,
) {
  // Never use reference data to conceal a cloud query failure.
  return enabled && !cloudReady && !error;
}

// Public display only. These indications must never become pickup hours.
export const marketHoursHints: Readonly<
  Record<string, { label: string; range?: string }>
> = {
  // Tourism publishes 08:30–12:30, while the local commerce office publishes 08:00–13:00.
  "iparralde/hendaye-sokoburu": {
    label: "Horario aproximado",
    range: "08:30–12:30",
  },
  "iparralde/luz-exterieur": { label: "Por la mañana" },
  "iparralde/st-palais-vendredi": { label: "Por la mañana" },
  "iparralde/urt-hebdo": { label: "Por la mañana" },
  "iparralde/bidache-charnegou": { label: "Por la mañana" },
  "iparralde/arbonne": { label: "Por la mañana" },
  "iparralde/ustaritz": { label: "Por la mañana" },
  "iparralde/bayonne-pecherie": { label: "Según la pesca y las mareas" },
};

const verifiedLocations = new Map(
  verifiedMarketCatalogue
    .filter(({ data }) => data.latitude !== null && data.longitude !== null)
    .map(({ data }) => [data.source_key, data] as const),
);

export function withVerifiedMarketLocation(market: Market): Market {
  if (market.latitude !== null && market.longitude !== null) return market;
  const reference = verifiedLocations.get(market.source_key ?? "");
  return reference
    ? {
        ...market,
        address: reference.address || market.address,
        latitude: reference.latitude,
        longitude: reference.longitude,
      }
    : market;
}

// The indoor and outdoor schedules have different entrances at Les Halles.
const biarritzHalles = new Set([
  "iparralde/biarritz-halles",
  "iparralde/biarritz-producteurs",
  "iparralde/biarritz-createurs-halles-2026",
]);

export function marketVenueKey(market: Market) {
  if (market.latitude === null || market.longitude === null) return null;
  if (biarritzHalles.has(market.source_key ?? "")) return "biarritz-halles";
  return `${market.latitude.toFixed(6)},${market.longitude.toFixed(6)}`;
}
