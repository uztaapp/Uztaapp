import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "../router";
import { categories } from "../lib/local-model";
import { DEMO_ENABLED_KEY, DEMO_STORAGE_KEY, setDemoEnabled } from "./demo-access";
import { DEMO_PHOTO_BY_CATEGORY } from "./demo-assets";
import { seedDemoSandbox } from "./demo-data";

const verifyAdminMock = vi.fn<() => Promise<boolean>>();

vi.mock("../components/producer-map", () => ({ default: () => null }));
vi.mock("../components/producer-location-map", () => ({ default: () => null }));
vi.mock("../lib/admin", async (importOriginal) => {
  const original = await importOriginal<typeof import("../lib/admin")>();
  return {
    ...original,
    verifyAdminAccess: () => verifyAdminMock(),
  };
});

const uuidRe =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  verifyAdminMock.mockReset();
  verifyAdminMock.mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("demo dataset contains 12 Iparralde farms, 60 products across all 14 categories, 20 reviews and 24 orders", () => {
  const seeded = seedDemoSandbox();
  expect(seeded.store.farms).toHaveLength(12);
  expect(seeded.store.products).toHaveLength(60);
  expect(seeded.reviews).toHaveLength(20);
  expect(seeded.store.orders).toHaveLength(24);

  const uniqueLocations = new Set(seeded.store.farms.map((f) => f.location));
  expect(uniqueLocations.size).toBe(12);

  const coveredCategories = new Set(seeded.store.products.map((p) => p.category));
  for (const cat of categories) {
    expect(coveredCategories.has(cat)).toBe(true);
  }

  for (const farm of seeded.store.farms) {
    expect(farm.id.startsWith("demo-farm-")).toBe(true);
    expect(uuidRe.test(farm.id)).toBe(false);
  }
  for (const product of seeded.store.products) {
    expect(product.id.startsWith("demo-prod-")).toBe(true);
    expect(uuidRe.test(product.id)).toBe(false);
  }
  for (const order of seeded.store.orders) {
    expect(order.id.startsWith("demo-order-")).toBe(true);
    expect(order.example).toBe(true);
    expect(uuidRe.test(order.id)).toBe(false);
  }
  for (const review of seeded.reviews) {
    expect(review.id.startsWith("demo-rev-")).toBe(true);
    expect(uuidRe.test(review.id)).toBe(false);
  }
  for (const cat of categories) {
    const src = DEMO_PHOTO_BY_CATEGORY[cat];
    expect(src).toBeTruthy();
    expect(src.startsWith("http")).toBe(false);
    expect(src.includes("/brand/icons/")).toBe(false);
  }
  const zeroCropProducts = seeded.store.products.filter(
    (p) => p.crop[2] <= 0 || p.crop[3] <= 0,
  );
  expect(zeroCropProducts.length).toBe(48);
  for (const product of zeroCropProducts) {
    expect(DEMO_PHOTO_BY_CATEGORY[product.category]).toBeTruthy();
  }
});

test("demo access is blocked when disabled in localStorage", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  expect(
    await screen.findByRole("heading", { name: "Demostración desactivada" }),
  ).toBeInTheDocument();
  expect(verifyAdminMock).not.toHaveBeenCalled();
  expect(screen.queryByText("DEMO · DATOS FICTICIOS")).not.toBeInTheDocument();
});

test("demo access is denied to non-admin users even when enabled locally", async () => {
  setDemoEnabled(true);
  verifyAdminMock.mockResolvedValue(false);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  expect(
    await screen.findByRole("heading", { name: "Acceso restringido" }),
  ).toBeInTheDocument();
  expect(verifyAdminMock).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("DEMO · DATOS FICTICIOS")).not.toBeInTheDocument();
});

test("demo routes stay isolated, make zero network requests and never mutate real localStorage keys", async () => {
  window.localStorage.setItem("uzta.local.v1", '{"sentinel":"keep"}');
  window.localStorage.setItem("uzta.showcase.v1", '{"sentinel":"showcase"}');
  setDemoEnabled(true);

  const network = vi.fn(() => {
    throw new Error("Unexpected network request inside /demo");
  });
  vi.stubGlobal("fetch", network);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  expect(
    await screen.findByRole("heading", { level: 1, name: "Productores cerca" }),
  ).toBeInTheDocument();
  expect(screen.getByText("DEMO · DATOS FICTICIOS")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reiniciar demo" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Volver a administración" }),
  ).toHaveAttribute("href", expect.stringContaining("/admin"));

  const nav = screen.getByRole("navigation", { name: "Navegación principal" });
  expect(within(nav).getByRole("link", { name: "Inicio" })).toHaveAttribute("href", "/demo");
  expect(within(nav).getByRole("link", { name: "Productores" })).toHaveAttribute(
    "href",
    "/demo/explorar",
  );
  expect(within(nav).getByRole("link", { name: "Cesta" })).toHaveAttribute(
    "href",
    "/demo/cesta",
  );
  expect(within(nav).getByRole("link", { name: "Perfil" })).toHaveAttribute(
    "href",
    "/demo/perfil",
  );

  for (const href of [
    "/demo/explorar",
    "/demo/productor?tienda=demo-farm-01",
    "/demo/cesta",
    "/demo/pedidos",
    "/demo/perfil",
  ]) {
    await act(async () => {
      await router.navigate({ href });
    });
    expect(screen.getByText("DEMO · DATOS FICTICIOS")).toBeInTheDocument();
  }

  // Producer reviews tab renders sandbox reviews without network calls
  await act(async () => {
    await router.navigate({ href: "/demo/productor?tienda=demo-farm-01" });
  });
  fireEvent.click(await screen.findByRole("tab", { name: "Opiniones" }));
  expect(await screen.findByRole("heading", { name: "Opiniones" })).toBeInTheDocument();

  expect(network).not.toHaveBeenCalled();
  expect(window.localStorage.getItem("uzta.local.v1")).toBe('{"sentinel":"keep"}');
  expect(window.localStorage.getItem("uzta.showcase.v1")).toBe(
    '{"sentinel":"showcase"}',
  );
  expect(window.localStorage.getItem(DEMO_ENABLED_KEY)).toBe("1");
}, 15000);

test("Inicio category carousels and /demo/explorar category bar work cleanly without network requests", async () => {
  setDemoEnabled(true);
  const network = vi.fn(() => {
    throw new Error("Unexpected network request inside /demo");
  });
  vi.stubGlobal("fetch", network);

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  const viewSwitch = within(
    await screen.findByRole("group", { name: "Vista de productos" }),
  );
  fireEvent.click(viewSwitch.getByRole("button", { name: "Categorías" }));
  expect(window.sessionStorage.getItem("uzta.demo-home-view.v1")).toBe(
    "categories",
  );
  expect(window.sessionStorage.getItem("uzta.home-view.v1")).toBeNull();

  const viewAllLinks = screen.getAllByRole("link", { name: "Ver todos" });
  expect(viewAllLinks.length).toBeGreaterThan(0);
  expect(viewAllLinks[0].getAttribute("href")).toMatch(
    /^\/demo\/explorar\?categoria=/,
  );
  // Missing demo products render bundled editorial photos instead of category icons.
  expect(document.querySelectorAll(".home-cat-card .photo-demo-icon")).toHaveLength(0);
  expect(document.querySelectorAll(".home-cat-card .photo-image").length).toBeGreaterThan(0);

  // Navigate to /demo/explorar (12 producers => opens in list view with category bar visible)
  await act(async () => {
    await router.navigate({ href: "/demo/explorar" });
  });
  const demoBar = within(
    await screen.findByRole("group", { name: "Categorías" }),
  );
  expect(demoBar.getAllByRole("button")).toHaveLength(15);
  expect(screen.getByRole("heading", { name: "12 productores" })).toBeInTheDocument();

  fireEvent.click(demoBar.getByRole("button", { name: "Miel" }));
  expect(demoBar.getByRole("button", { name: "Miel" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    screen.queryByRole("heading", { name: "12 productores" }),
  ).not.toBeInTheDocument();

  fireEvent.click(demoBar.getByRole("button", { name: "Todas" }));
  expect(demoBar.getByRole("button", { name: "Todas" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(screen.getByRole("heading", { name: "12 productores" })).toBeInTheDocument();
  expect(network).not.toHaveBeenCalled();
}, 15000);

test("basket mutation and Reiniciar demo work strictly inside sessionStorage", async () => {
  setDemoEnabled(true);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  const addButtons = await screen.findAllByRole("button", {
    name: /Añadir .+ a la cesta/i,
  });
  expect(addButtons.length).toBeGreaterThan(0);
  fireEvent.click(addButtons[0]);

  await waitFor(() => {
    const raw = window.sessionStorage.getItem(DEMO_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as {
      store: { quantities: Record<string, number> };
    };
    expect(
      Object.values(parsed.store.quantities).reduce((sum, n) => sum + n, 0),
    ).toBeGreaterThan(0);
  });

  // Cancel a pending order inside /demo/pedidos
  const seededBefore = JSON.parse(
    window.sessionStorage.getItem(DEMO_STORAGE_KEY)!,
  ) as { store: { orders: Array<{ id: string; status: string; customerId?: string }> } };
  const pendingOwn = seededBefore.store.orders.find(
    (o) => o.status === "Pendiente" && o.customerId === "demo-buyer-01",
  );
  if (pendingOwn) {
    await act(async () => {
      await router.navigate({
        href: `/demo/pedidos?pedido=${encodeURIComponent(pendingOwn.id)}`,
      });
    });
    const cancelBtn = screen.queryByRole("button", {
      name: /Cancelar reserva/i,
    });
    if (cancelBtn) {
      fireEvent.click(cancelBtn);
      const confirmBtn = screen.queryByRole("button", {
        name: /Confirmar cancelación/i,
      });
      if (confirmBtn) fireEvent.click(confirmBtn);
    }
  }

  fireEvent.click(screen.getByRole("button", { name: "Reiniciar demo" }));
  expect(
    await screen.findByText(
      "Demostración reiniciada con los datos ficticios iniciales.",
    ),
  ).toBeInTheDocument();
  const initialQuantities = seedDemoSandbox().store.quantities;
  const afterReset = JSON.parse(
    window.sessionStorage.getItem(DEMO_STORAGE_KEY)!,
  ) as { store: { quantities: Record<string, number>; orders: unknown[] } };
  expect(afterReset.store.quantities).toEqual(initialQuantities);
  expect(afterReset.store.orders).toHaveLength(24);
}, 15000);

test("navigating from /demo back to /admin and /admin/reports always renders inside UZTA provider", async () => {
  setDemoEnabled(true);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/demo"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  const backLink = await screen.findByRole("link", {
    name: "Volver a administración",
  });
  fireEvent.click(backLink);

  expect(
    await screen.findByRole(
      "heading",
      { name: "Acceso restringido" },
      { timeout: 8000 },
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("No se pudo mostrar esta pantalla"),
  ).not.toBeInTheDocument();

  await act(async () => {
    await router.navigate({ href: "/admin/reports" });
  });
  expect(
    await screen.findByRole(
      "heading",
      { name: "Acceso restringido" },
      { timeout: 8000 },
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByText("No se pudo mostrar esta pantalla"),
  ).not.toBeInTheDocument();
}, 15000);
