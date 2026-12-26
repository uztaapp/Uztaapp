import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { seedStore, STORAGE_KEY } from "../lib/local-model";
import { AppContext, type AppContextValue } from "../app-context";
import { Productor } from "./productor";
import { routeTree } from "../router";
vi.mock("../components/producer-location-map", () => ({
  default: () => <div aria-label="Mapa de ubicación del productor" />,
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem("uzta.welcome.v1", "seen");
});
afterEach(cleanup);

test("the product sheet applies a provisional quantity only on add, without exceeding stock", async () => {
  const seed = seedStore();
  seed.products.find((product) => product.id === "tomates")!.stock = 3;
  seed.quantities = { tomates: 1 };
  seed.farms.find((farm) => farm.id === "urki")!.slots = [
    {
      id: "market",
      date: "2040-01-01",
      start: "08:00",
      end: "12:00",
      marketLabel: "Mercado de prueba",
    },
    { id: "direct", date: "2040-01-02", start: "17:00", end: "18:00" },
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ["/productor?tienda=urki"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  const pickup = within(
    screen.getByRole("region", { name: "Recogida y pago" }),
  );
  expect(pickup.getByText("Recogida con el productor")).toBeVisible();
  expect(pickup.getByText(/17:00/)).toBeVisible();
  expect(pickup.queryByText("Mercado de prueba")).toBeNull();

  const description = screen.getByText(seed.farms[0].description);
  for (const name of ["Información", "Horarios", "Opiniones", "Productos"]) {
    fireEvent.click(screen.getByRole("tab", { name }));
    expect(description).toBeVisible();
    expect(description.closest(".producer-intro")).not.toBeNull();
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      `tab-${name}`,
    );
  }

  fireEvent.click(screen.getByRole("link", { name: "Ver ficha de Tomates" }));
  const sheet = within(
    await screen.findByRole("dialog", { name: "Ficha del producto" }),
  );
  expect(sheet.getByRole("heading", { name: "Tomates" })).toBeInTheDocument();
  expect(sheet.getByText("Recogida con el productor")).toBeInTheDocument();
  expect(sheet.getByText(/17:00/)).toBeInTheDocument();
  expect(sheet.getByText("Quedan 3 kg")).toBeInTheDocument();
  const increase = sheet.getByRole("button", { name: "Aumentar Tomates" });
  fireEvent.click(increase);
  expect(increase).toBeDisabled();
  expect(sheet.getByRole("status")).toHaveTextContent("2 kg");
  expect(localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(seed));

  fireEvent.click(
    sheet.getByRole("button", { name: /Añadir a la cesta.*5,60/ }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(router.state.location.search).toEqual({ tienda: "urki" });
  expect(
    screen.getByLabelText("Cantidad de Tomates", { selector: "output" }),
  ).toHaveTextContent("3 kg");
});

test("hides stock on upcoming and sold_out products and blocks unpriced totals/additions", async () => {
  const data = seedStore();
  const base = data.products.find((p) => p.id === "tomates")!;
  data.products = [
    {
      ...base,
      id: "tomates-unpriced",
      name: "Tomates",
      priceCents: 0,
      priceUnavailable: true,
      stock: 4,
      availability: "available",
      active: true,
    },
    {
      ...base,
      id: "fresas-upcoming",
      name: "Fresas",
      priceCents: 450,
      stock: 5,
      availability: "upcoming",
      active: true,
    },
    {
      ...base,
      id: "acelgas-soldout",
      name: "Acelgas",
      priceCents: 200,
      stock: 0,
      availability: "sold_out",
      active: true,
    },
  ];
  data.quantities = { "tomates-unpriced": 1 };

  const root = createRootRoute({
    component: () => (
      <AppContext.Provider
        value={
          {
            data,
            mode: "demo",
            busy: false,
            storageError: "",
            managedFarmId: null,
            userId: null,
            run: vi.fn().mockResolvedValue(true),
            show: vi.fn(),
            switchMode: vi.fn(),
            refresh: vi.fn(),
            signIn: vi.fn(),
            signUp: vi.fn(),
            signOut: vi.fn(),
          } as unknown as AppContextValue
        }
      >
        <Outlet />
      </AppContext.Provider>
    ),
  });
  const producerRoute = createRoute({
    getParentRoute: () => root,
    path: "/productor",
    validateSearch: (s: Record<string, unknown>) => ({
      tienda: typeof s.tienda === "string" ? s.tienda : undefined,
      producto: typeof s.producto === "string" ? s.producto : undefined,
    }),
    component: Productor,
  });
  const cestaRoute = createRoute({
    getParentRoute: () => root,
    path: "/cesta",
    component: () => null,
  });
  const router = createRouter({
    routeTree: root.addChildren([producerRoute, cestaRoute]),
    history: createMemoryHistory({
      initialEntries: ["/productor?tienda=urki"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  // Heading counts only reservable + verified-price products.
  expect(screen.getByText("0 disponibles")).toBeInTheDocument();

  // Floating basket bar never shows 0,00 € for an unpriced item.
  const basketBar = screen.getByRole("link", { name: "Ver cesta" })
    .parentElement!;
  expect(basketBar).toHaveTextContent("Precio no disponible");
  expect(basketBar).not.toHaveTextContent("0,00");

  // Cards: upcoming & sold_out never show "Quedan {stock}".
  expect(screen.queryByText(/Quedan 5/)).toBeNull();
  expect(screen.queryByText(/Quedan 0/)).toBeNull();
  expect(screen.getByText("Próximamente")).toBeInTheDocument();
  expect(screen.getByText("Agotado")).toBeInTheDocument();

  // Unpriced, upcoming, and sold_out products cannot be increased.
  expect(
    screen.getByRole("button", { name: "Aumentar Tomates" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Aumentar Fresas" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Aumentar Acelgas" }),
  ).toBeDisabled();

  // Opening sheet for unpriced product blocks add and hides 0,00 €.
  fireEvent.click(screen.getByRole("link", { name: "Ver ficha de Tomates" }));
  const unpricedSheet = within(
    await screen.findByRole("dialog", { name: "Ficha del producto" }),
  );
  expect(
    unpricedSheet.getAllByText(/Precio no disponible/).length,
  ).toBeGreaterThanOrEqual(2);
  expect(unpricedSheet.queryByText(/0,00/)).toBeNull();
  expect(
    unpricedSheet.getByRole("button", { name: /Añadir a la cesta/ }),
  ).toBeDisabled();
  fireEvent.click(unpricedSheet.getByRole("button", { name: "Cerrar diálogo" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  // Opening sheet for upcoming product hides stock and disables add.
  fireEvent.click(screen.getByRole("link", { name: "Ver ficha de Fresas" }));
  const upcomingSheet = within(
    await screen.findByRole("dialog", { name: "Ficha del producto" }),
  );
  expect(upcomingSheet.queryByText(/Quedan 5/)).toBeNull();
  expect(upcomingSheet.getByText("Próximamente")).toBeInTheDocument();
  expect(
    upcomingSheet.getByRole("button", { name: /Añadir a la cesta/ }),
  ).toBeDisabled();
  fireEvent.click(upcomingSheet.getByRole("button", { name: "Cerrar diálogo" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  // Opening sheet for sold_out product hides stock and disables add.
  fireEvent.click(screen.getByRole("link", { name: "Ver ficha de Acelgas" }));
  const soldOutSheet = within(
    await screen.findByRole("dialog", { name: "Ficha del producto" }),
  );
  expect(soldOutSheet.queryByText(/Quedan 0/)).toBeNull();
  expect(soldOutSheet.getByText("Agotado")).toBeInTheDocument();
  expect(
    soldOutSheet.getByRole("button", { name: /Añadir a la cesta/ }),
  ).toBeDisabled();
});

test("product sheet respects per-product ecological override and omits duplicate footer line", async () => {
  const data = seedStore();
  const farm = data.farms.find((f) => f.id === "urki")!;
  farm.ecological = true;
  const base = data.products.find((p) => p.id === "tomates")!;
  data.products = [
    {
      ...base,
      id: "tomates-no-bio",
      name: "Tomates",
      ecological: false,
      priceCents: 200,
      stock: 5,
      availability: "available",
      active: true,
    },
    {
      ...base,
      id: "peras-bio",
      name: "Peras",
      ecological: true,
      priceCents: 300,
      stock: 5,
      availability: "available",
      active: true,
    },
  ];
  data.quantities = {};
  data.favorites = [];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ["/productor?tienda=urki"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  fireEvent.click(screen.getByRole("link", { name: "Ver ficha de Tomates" }));
  const nonBioDialog = await screen.findByRole("dialog", {
    name: "Ficha del producto",
  });
  expect(within(nonBioDialog).queryByText("Ecológico")).toBeNull();
  const footer = nonBioDialog.querySelector(".producer-sheet-footer")!;
  expect(footer.querySelector("span")).toBeNull();
  expect(
    within(nonBioDialog).getByRole("button", {
      name: /Añadir a la cesta.*2,00/,
    }),
  ).toBeInTheDocument();
  fireEvent.click(
    within(nonBioDialog).getByRole("button", { name: "Cerrar diálogo" }),
  );
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  // When farm is non-ecological, a product marked ecological: true still shows the badge.
  const data2 = seedStore();
  data2.farms.find((f) => f.id === "urki")!.ecological = false;
  data2.products = [
    {
      ...base,
      id: "peras-bio",
      name: "Peras",
      ecological: true,
      priceCents: 300,
      stock: 5,
      availability: "available",
      active: true,
    },
  ];
  data2.quantities = {};
  data2.favorites = [];
  cleanup();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data2));
  const router2 = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ["/productor?tienda=urki&producto=peras-bio"],
    }),
  });
  await router2.load();
  render(<RouterProvider router={router2} />);
  const bioDialog = await screen.findByRole("dialog", {
    name: "Ficha del producto",
  });
  expect(within(bioDialog).getByText("Ecológico")).toBeInTheDocument();
});


