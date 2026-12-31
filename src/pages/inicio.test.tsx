import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { Inicio } from "./inicio";
import { AppContext, type AppContextValue } from "../app-context";
import { emptyCloudData } from "../lib/cloud-data";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, ...rest }: any) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
afterEach(cleanup);
function home(error = "", withProduct = false, sample = false, quantity = 0) {
  const data = emptyCloudData();
  const run = vi.fn();
  if (withProduct) {
    data.farms = [
      {
        id: "farm",
        catalogVisible: !sample,
        name: "Tienda registrada",
        location: "Bayona",
        description: "",
        ecological: false,
        distance: "",
        slots: [],
      },
    ];
    data.products = [
      {
        id: "product",
        farmId: "farm",
        name: "Producto registrado",
        priceCents: 250,
        unit: "kg",
        stock: 9,
        active: true,
        catalogVisible: !sample,
        featured: false,
        category: "Verduras",
        crop: [0, 0, 0, 0],
      },
    ];
  }
  const view = (currentQuantity: number) => (
    <AppContext.Provider
      value={
        {
          data: {
            ...data,
            quantities: { ...data.quantities, product: currentQuantity },
          },
          mode: "cloud",
          busy: false,
          storageError: error,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Inicio />
    </AppContext.Provider>
  );
  const { rerender } = render(view(quantity));
  return { run, setQuantity: (next: number) => rerender(view(next)) };
}
test("home displays active Supabase products even when they are not featured", () => {
  home("", true);
  expect(
    screen.getByRole("heading", { name: "Producto registrado" }),
  ).toBeInTheDocument();
});
test("home shows the basket quantity and lets it be reduced at the stock limit", () => {
  const { run } = home("", true, false, 9);
  const controls = within(
    screen.getByRole("group", { name: "Cantidad de Producto registrado" }),
  );
  expect(controls.getByRole("status")).toHaveTextContent("9");
  expect(
    controls.getByRole("button", {
      name: "Añadir Producto registrado a la cesta",
    }),
  ).toBeDisabled();
  fireEvent.click(
    controls.getByRole("button", { name: "Reducir Producto registrado" }),
  );
  expect(run).toHaveBeenCalledWith({
    type: "quantity",
    id: "product",
    delta: -1,
  });
});
test("home keeps the favorite and add buttons in their layout slots as quantity changes", () => {
  const { setQuantity } = home("", true);
  const favorite = () =>
    screen.getByRole("button", {
      name: "Guardar en favoritos: Producto registrado",
    });
  const add = () =>
    screen.getByRole("button", {
      name: "Añadir Producto registrado a la cesta",
    });
  const controls = within(
    screen.getByRole("group", { name: "Cantidad de Producto registrado" }),
  );
  const heartButton = favorite();
  const addButton = add();
  expect(heartButton).toHaveClass("home-result-favorite");
  expect(addButton).toHaveClass("home-increase");
  expect(controls.queryByRole("status")).not.toBeInTheDocument();

  setQuantity(1);
  expect(controls.getByRole("status")).toHaveTextContent("1");
  expect(favorite()).toBe(heartButton);
  expect(add()).toBe(addButton);

  setQuantity(0);
  expect(controls.queryByRole("status")).not.toBeInTheDocument();
  expect(favorite()).toBe(heartButton);
  expect(add()).toBe(addButton);
});
test("empty catalogue offers explore and publish actions", () => {
  home();
  expect(
    screen.getByText("Todavía no hay productos publicados."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Publicar productos" }),
  ).toHaveAttribute("href", "/perfil");
});
test("catalogue error is never presented as an empty result", () => {
  home("Connection failed");
  expect(
    screen.queryByText("Todavía no hay productos publicados."),
  ).not.toBeInTheDocument();
});

test("a known inherited sample is not mistaken for a real catalogue or a connection error", () => {
  home("", true, true);
  expect(screen.queryByText("Producto registrado")).toBeNull();
  expect(screen.queryByText("Tienda registrada")).toBeNull();
  expect(
    screen.getByText("Todavía no hay productos publicados."),
  ).toBeInTheDocument();
});

test("Inicio shows producers first and searches product and producer names locally", () => {
  home("", true);
  const sections = screen.getAllByRole("region");
  expect(
    sections.map((region) => region.getAttribute("aria-labelledby")),
  ).toEqual(["home-producers-title", "home-products-title"]);
  expect(
    within(sections[0]).getByRole("heading", { name: "Tienda registrada" }),
  ).toBeInTheDocument();
  expect(
    within(sections[0]).queryByRole("button", {
      name: "Guardar en favoritos: Tienda registrada",
    }),
  ).not.toBeInTheDocument();
  expect(
    within(sections[1]).getByRole("button", {
      name: "Guardar en favoritos: Producto registrado",
    }),
  ).toBeInTheDocument();
  expect(
    within(sections[0]).getByText("Producto registrado"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", {
      name: "Mercados de esta semana · punto de recogida",
    }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("Elige productor")).not.toBeInTheDocument();
  expect(screen.queryByRole("combobox", { name: "Disponibilidad" })).toBeNull();
  expect(screen.queryByLabelText("Categorías")).toBeNull();
  expect(
    screen.getByRole("button", {
      name: "Añadir Producto registrado a la cesta",
    }),
  ).toBeEnabled();
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "tiénda" } });
  expect(
    within(sections[1]).getByRole("heading", { name: "Producto registrado" }),
  ).toBeInTheDocument();
  fireEvent.change(search, { target: { value: "limones" } });
  expect(
    within(sections[1]).queryByRole("heading", { name: "Producto registrado" }),
  ).toBeNull();
  expect(within(sections[1]).getByRole("status")).toHaveTextContent(
    "No hay productos",
  );
  expect(
    within(sections[0]).getByRole("heading", { name: "Tienda registrada" }),
  ).toBeInTheDocument();
});

test("Inicio shows available nearest products first with locality and never invents missing distances", async () => {
  const { clearBuyerLocation, selectBuyerLocality } =
    await import("../lib/buyer-location");
  selectBuyerLocality("Bayona", { lat: 43.49, lng: -1.47 });
  try {
    const data = emptyCloudData();
    data.farms = [
      {
        id: "far",
        catalogVisible: true,
        name: "Finca Lejana",
        location: "Pau",
        description: "",
        ecological: false,
        distance: "",
        position: { lat: 43.3, lng: -0.37 },
        slots: [],
      },
      {
        id: "near",
        catalogVisible: true,
        name: "Finca Cercana",
        location: "Bayona",
        description: "",
        ecological: false,
        distance: "",
        position: { lat: 43.495, lng: -1.475 },
        slots: [],
      },
      {
        id: "nocoords",
        catalogVisible: true,
        name: "Finca Sin Mapa",
        location: "Biarritz",
        description: "",
        ecological: false,
        distance: "",
        position: null,
        slots: [],
      },
    ];
    data.products = [
      {
        id: "p-sold",
        farmId: "near",
        name: "Fresas agotadas",
        priceCents: 400,
        unit: "kg",
        stock: 0,
        active: true,
        catalogVisible: true,
        featured: false,
        category: "Frutas",
        crop: [0, 0, 0, 0],
      },
      {
        id: "p-far",
        farmId: "far",
        name: "Miel lejana",
        priceCents: 700,
        unit: "unidad",
        stock: 5,
        active: true,
        catalogVisible: true,
        featured: false,
        category: "Miel",
        crop: [0, 0, 0, 0],
      },
      {
        id: "p-near",
        farmId: "near",
        name: "Lechuga cercana",
        priceCents: 200,
        unit: "unidad",
        stock: 5,
        active: true,
        catalogVisible: true,
        featured: false,
        category: "Verduras",
        crop: [0, 0, 0, 0],
      },
      {
        id: "p-nocoords",
        farmId: "nocoords",
        name: "Pan sin mapa",
        priceCents: 350,
        unit: "unidad",
        stock: 3,
        active: true,
        catalogVisible: true,
        featured: false,
        category: "Pan",
        crop: [0, 0, 0, 0],
      },
    ];
    render(
      <AppContext.Provider
        value={
          {
            data,
            mode: "cloud",
            busy: false,
            storageError: "",
            run: vi.fn(),
            show: vi.fn(),
          } as unknown as AppContextValue
        }
      >
        <Inicio />
      </AppContext.Provider>,
    );
    const productsRegion = screen
      .getAllByRole("region")
      .find(
        (region) => region.getAttribute("aria-labelledby") === "home-products-title",
      )!;
    const headings = within(productsRegion)
      .getAllByRole("heading")
      .filter((h) => h.tagName === "H3")
      .map((h) => h.textContent);
    expect(headings).toEqual([
      "Lechuga cercana",
      "Miel lejana",
      "Pan sin mapa",
      "Fresas agotadas",
    ]);
    const nearCard = within(productsRegion)
      .getByRole("heading", { name: "Lechuga cercana" })
      .closest("article")!;
    expect(nearCard).toHaveTextContent(/Bayona.*km/);
    const noCoordsCard = within(productsRegion)
      .getByRole("heading", { name: "Pan sin mapa" })
      .closest("article")!;
    expect(noCoordsCard).toHaveTextContent("Biarritz");
    expect(noCoordsCard).not.toHaveTextContent(/\dkm|km$/);
  } finally {
    clearBuyerLocation();
  }
});

test("Inicio requests automatic location on open to keep nearby products updated", async () => {
  const getCurrentPosition = vi.fn();
  const prior = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  try {
    sessionStorage.clear();
    localStorage.clear();
    home("", true);
    await waitFor(() => expect(getCurrentPosition).toHaveBeenCalledTimes(1));
  } finally {
    if (prior) Object.defineProperty(navigator, "geolocation", prior);
    else Reflect.deleteProperty(navigator, "geolocation");
    sessionStorage.clear();
    localStorage.clear();
  }
});
