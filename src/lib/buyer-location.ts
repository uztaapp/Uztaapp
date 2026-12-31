import { useEffect, useSyncExternalStore } from "react";
import { validPosition, distanceKm, type Position } from "./nearby";
type Snapshot = {
  point: Position | null;
  locality: string;
  source: "automatic" | "manual" | null;
  status: "idle" | "pending" | "ready" | "unavailable";
};
const attemptKey = "uzta.buyer-location.attempted";
const lastPointKey = "uzta.buyer-location.last";
const AUTO_UPDATE_DISTANCE_KM = 2;
const RECHECK_INTERVAL_MS = 60_000;

function readCachedPoint(): Position | null {
  try {
    const raw = localStorage.getItem(lastPointKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { point?: unknown };
    return validPosition(parsed?.point) ? approximate(parsed.point) : null;
  } catch {
    return null;
  }
}

function saveCachedPoint(point: Position) {
  try {
    localStorage.setItem(
      lastPointKey,
      JSON.stringify({ point: approximate(point) }),
    );
  } catch {
    /* Private browsing or full storage keeps location in memory only. */
  }
}

function removeCachedPoint() {
  try {
    localStorage.removeItem(lastPointKey);
  } catch {
    /* Ignore storage errors. */
  }
}

const cachedPoint = readCachedPoint();
let snapshot: Snapshot = cachedPoint
  ? {
      point: cachedPoint,
      locality: "",
      source: "automatic",
      status: "ready",
    }
  : {
      point: null,
      locality: "",
      source: null,
      status: "idle",
    };
let hydratedFromCache = !!cachedPoint;
let lastCheckedAt = 0;
let inFlight = false;
let manualVersion = 0;
export function getBuyerLocation() {
  return snapshot;
}
const listeners = new Set<() => void>();
function update(next: Partial<Snapshot>) {
  snapshot = { ...snapshot, ...next };
  listeners.forEach((fn) => fn());
}
export function selectBuyerLocality(locality: string, point?: Position | null) {
  manualVersion++;
  hydratedFromCache = false;
  inFlight = false;
  update({
    locality: locality.trim().slice(0, 200),
    point: point && validPosition(point) ? approximate(point) : null,
    source: "manual",
    status: "ready",
  });
}
export function clearBuyerLocation() {
  manualVersion++;
  hydratedFromCache = false;
  inFlight = false;
  removeCachedPoint();
  update({
    point: null,
    locality: "",
    source: null,
    status: "idle",
  });
}
function approximate(p: Position): Position {
  return {
    lat: Math.round(p.lat * 100) / 100,
    lng: Math.round(p.lng * 100) / 100,
  };
}
export async function locateBuyer(automatic = false, onlyIfGranted = false) {
  if (inFlight || snapshot.status === "pending") return;
  if (automatic) {
    if (snapshot.source === "manual" || snapshot.status === "unavailable")
      return;
    if (snapshot.source === "automatic" && !hydratedFromCache && !onlyIfGranted)
      return;
    if (
      onlyIfGranted &&
      lastCheckedAt > 0 &&
      Date.now() - lastCheckedAt < RECHECK_INTERVAL_MS
    )
      return;
  }
  const version = manualVersion;
  const hadCachedPoint = hydratedFromCache && !!snapshot.point;
  let attempted = false;
  try {
    attempted = sessionStorage.getItem(attemptKey) === "1";
  } catch {
    /* Private browsing still uses the in-memory guard. */
  }
  let permission: PermissionState | undefined;
  try {
    permission = (await navigator.permissions?.query({ name: "geolocation" }))
      .state;
  } catch {
    /* Unsupported Permissions API. */
  }
  if (automatic) {
    if (onlyIfGranted && permission !== "granted") return;
    if (permission === "denied" || (attempted && permission !== "granted")) {
      if (!hadCachedPoint && !onlyIfGranted) update({ status: "unavailable" });
      return;
    }
  }
  if (
    inFlight ||
    getBuyerLocation().status === "pending" ||
    version !== manualVersion ||
    (automatic && snapshot.source === "manual")
  )
    return;
  if (!navigator.geolocation) {
    if (!hadCachedPoint && !onlyIfGranted) update({ status: "unavailable" });
    return;
  }
  const keepReady = !!snapshot.point && automatic;
  inFlight = true;
  if (!keepReady) update({ status: "pending" });
  lastCheckedAt = Date.now();
  try {
    sessionStorage.setItem(attemptKey, "1");
  } catch {
    /* No location is persisted in sessionStorage beyond the attempt flag. */
  }
  try {
    navigator.geolocation.getCurrentPosition(
      (result) => {
        if (version !== manualVersion) return;
        inFlight = false;
        const point = {
          lat: result.coords.latitude,
          lng: result.coords.longitude,
        };
        if (!validPosition(point)) {
          hydratedFromCache = false;
          if (!keepReady) update({ status: "unavailable" });
          return;
        }
        const prev = snapshot.point;
        const moved = !prev || distanceKm(prev, point) >= AUTO_UPDATE_DISTANCE_KM;
        saveCachedPoint(point);
        hydratedFromCache = false;
        // Keep the current list order stable when the user is still in the same area.
        if (automatic && prev && !moved && snapshot.source === "automatic") {
          return;
        }
        update({
          point,
          locality: "",
          source: "automatic",
          status: "ready",
        });
      },
      () => {
        if (version !== manualVersion) return;
        inFlight = false;
        hydratedFromCache = false;
        if (!keepReady) update({ status: "unavailable" });
      },
      { enableHighAccuracy: !onlyIfGranted, maximumAge: 120000, timeout: 10000 },
    );
  } catch {
    inFlight = false;
    hydratedFromCache = false;
    if (!keepReady) update({ status: "unavailable" });
  }
}
export function useBuyerLocation(automatic = false) {
  const value = useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => snapshot,
  );
  useEffect(() => {
    if (!automatic) return;
    void locateBuyer(true);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void locateBuyer(true, true);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [automatic]);
  return value;
}
export function nearbyLocality(
  point: Position | null,
  farms: {
    location: string;
    position?: Position | null;
    catalogVisible?: boolean;
  }[],
  maxDistanceKm = 20,
) {
  if (!point) return "";
  const sorted = farms
    .filter((f) => f.catalogVisible !== false && validPosition(f.position))
    .map((f) => ({
      label: f.location,
      distance: distanceKm(point, f.position!),
    }))
    .sort((a, b) => a.distance - b.distance);
  return sorted[0]?.distance <= maxDistanceKm ? sorted[0].label : "";
}
export function localityMatches(a: string, b: string) {
  const clean = (v: string) =>
    v
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase()
      .trim();
  return clean(a).includes(clean(b));
}
