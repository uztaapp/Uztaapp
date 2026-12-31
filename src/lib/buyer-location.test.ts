import { test, expect, vi, beforeEach, afterEach } from "vitest";
beforeEach(() => {
  vi.resetModules();
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());
function browser(state: PermissionState = "prompt") {
  const get = vi.fn();
  vi.stubGlobal("navigator", {
    permissions: { query: vi.fn().mockResolvedValue({ state }) },
    geolocation: { getCurrentPosition: get },
  });
  return get;
}
test("automatic location preserves device precision in memory and persists only the attempt flag", async () => {
  const get = browser();
  const m = await import("./buyer-location");
  await m.locateBuyer(true);
  get.mock.calls[0][0]({
    coords: { latitude: 43.123456, longitude: -1.234567 },
  });
  expect(m.getBuyerLocation().point).toEqual({
    lat: 43.123456,
    lng: -1.234567,
  });
  expect(sessionStorage.length).toBe(1);
  expect(sessionStorage.getItem("uzta.buyer-location.attempted")).toBe("1");
});
test("denied automatic permission never prompts again", async () => {
  const get = browser("denied");
  const m = await import("./buyer-location");
  await m.locateBuyer(true);
  await m.locateBuyer(true);
  expect(get).not.toHaveBeenCalled();
  expect(m.getBuyerLocation().status).toBe("unavailable");
});
test("parallel automatic attempts share one request and a late result cannot replace a manual choice", async () => {
  const get = browser();
  const m = await import("./buyer-location");
  await Promise.all([m.locateBuyer(true), m.locateBuyer(true)]);
  expect(get).toHaveBeenCalledTimes(1);
  m.selectBuyerLocality("Ustaritz");
  get.mock.calls[0][0]({ coords: { latitude: 43.12, longitude: -1.23 } });
  expect(m.getBuyerLocation()).toMatchObject({
    source: "manual",
    locality: "Ustaritz",
    point: null,
  });
});
test("a previous prompt is not repeated on reload", async () => {
  sessionStorage.setItem("uzta.buyer-location.attempted", "1");
  const get = browser();
  const m = await import("./buyer-location");
  await m.locateBuyer(true);
  expect(get).not.toHaveBeenCalled();
});
test("manual locality is kept until explicitly requesting device location", async () => {
  const get = browser();
  const m = await import("./buyer-location");
  m.selectBuyerLocality("Bayona");
  await m.locateBuyer(true);
  expect(get).not.toHaveBeenCalled();
  await m.locateBuyer();
  get.mock.calls[0][0]({
    coords: { latitude: 43.123456, longitude: -1.234567 },
  });
  expect(m.getBuyerLocation().source).toBe("automatic");
});

test("hydrates cached approximate point immediately, keeps order on small drift, and updates when moving >= 2 km", async () => {
  localStorage.setItem(
    "uzta.buyer-location.last",
    JSON.stringify({ point: { lat: 43.49, lng: -1.47 } }),
  );
  const get = browser("granted");
  const m = await import("./buyer-location");
  expect(m.getBuyerLocation()).toEqual({
    point: { lat: 43.49, lng: -1.47 },
    locality: "",
    source: "automatic",
    status: "ready",
  });
  await Promise.all([m.locateBuyer(true), m.locateBuyer(true)]);
  expect(get).toHaveBeenCalledTimes(1);
  // Small GPS drift (< 2 km) keeps the rendered point stable.
  get.mock.calls[0][0]({
    coords: { latitude: 43.493, longitude: -1.472 },
  });
  expect(m.getBuyerLocation().point).toEqual({ lat: 43.49, lng: -1.47 });

  // Returning to the app after moving to another town (>= 2 km) updates automatically.
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61_000);
  try {
    await m.locateBuyer(true, true);
    get.mock.calls[1][0]({
      coords: { latitude: 43.3183, longitude: -1.9812 },
    });
    expect(m.getBuyerLocation().point).toEqual({
      lat: 43.3183,
      lng: -1.9812,
    });
    expect(JSON.parse(localStorage.getItem("uzta.buyer-location.last")!)).toEqual({
      point: { lat: 43.32, lng: -1.98 },
    });
  } finally {
    now.mockRestore();
  }
});

test("background refresh failure preserves cached point", async () => {
  localStorage.setItem(
    "uzta.buyer-location.last",
    JSON.stringify({ point: { lat: 43.49, lng: -1.47 } }),
  );
  const get = browser("granted");
  const m = await import("./buyer-location");
  await m.locateBuyer(true);
  get.mock.calls[0][1]({ code: 3 });
  expect(m.getBuyerLocation()).toEqual({
    point: { lat: 43.49, lng: -1.47 },
    locality: "",
    source: "automatic",
    status: "ready",
  });
  m.clearBuyerLocation();
  expect(localStorage.getItem("uzta.buyer-location.last")).toBeNull();
});
