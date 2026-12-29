import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "./router";
import { seedStore, STORAGE_KEY } from "./lib/local-model";
import { setLanguage, t, type Language } from "./lib/language";
import type { ExploreEntry } from "./lib/explore";
vi.mock("./components/producer-map", () => ({
  default: ({
    entries,
    onSelect,
    onGroup,
  }: {
    entries: ExploreEntry[];
    onSelect: (entry: ExploreEntry) => void;
    onGroup: (entries: ExploreEntry[]) => void;
  }) => (
    <div aria-label="Mapa de prueba">
      <button onClick={() => onGroup(entries)}>Agrupar productores</button>
      {entries
        .filter((e) => e.farm.position)
        .map((e) => (
          <button key={e.farm.id} onClick={() => onSelect(e)}>
            Marcador {e.farm.name}
          </button>
        ))}
    </div>
  ),
}));
beforeEach(() => {
  localStorage.clear();
  setLanguage("es");
});
afterEach(() => {
  cleanup();
  setLanguage("es");
  vi.unstubAllGlobals();
});
async function open() {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/explorar"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: t("Productores"), level: 1 });
  await screen.findByLabelText("Mapa de prueba");
}
test("map selection opens a closable store card; list shares the search", async () => {
  const data = seedStore();
  const first = data.products.find((p) => p.farmId === "urki")!;
  const upcoming = {
    id: "direct",
    date: "2099-11-08",
    start: "08:00",
    end: "12:30",
  };
  data.farms[0].slots = [upcoming];
  data.farms[1].slots = [
    { ...upcoming, id: "market", marketLabel: "Mercado" },
    { ...upcoming, id: "past", date: "2000-11-08" },
  ];
  data.products.push(
    { ...first, id: "extra-1", name: "Habas de prueba" },
    { ...first, id: "extra-2", name: "Puerros de prueba" },
    { ...first, id: "extra-3", name: "Guisantes de prueba" },
  );
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open();
  fireEvent.click(
    screen.getByRole("button", { name: "Marcador Ferme de l’Urki" }),
  );
  const preview = within(
    screen.getByRole("complementary", { name: "Productores seleccionados" }),
  );
  expect(preview.getByRole("link", { name: /Ver productos/ })).toHaveAttribute(
    "href",
    "/productor?tienda=urki",
  );
  expect(preview.getByRole("link", { name: "Cómo llegar" })).toHaveAttribute(
    "href",
    expect.stringContaining("https://www.google.com/maps/"),
  );
  expect(preview.queryByText("Guisantes de prueba")).not.toBeInTheDocument();
  expect(
    preview.queryByRole("button", { name: /favoritos/ }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Agrupar productores" }));
  expect(
    screen.queryByRole("complementary", { name: "Productores seleccionados" }),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Marcador Ferme de l’Urki" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Cerrar tarjeta" }));
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
  const list = within(
    screen.getByRole("region", { name: "Lista de productores" }),
  );
  const urki = list.getByRole("link", { name: /Ferme de l’Urki/ });
  expect(urki).toHaveAttribute("href", "/productor?tienda=urki");
  expect(urki).toHaveTextContent(/Ustaritz · 3 km.*Tomates · Zanahorias/);
  expect(urki).toHaveTextContent("Recogida en la granja");
  expect(urki).not.toHaveTextContent(/Guisantes de prueba|€/);
  expect(
    list.getByRole("link", { name: /Les Poules Heureuses/ }),
  ).not.toHaveTextContent("Recogida en la granja");
  fireEvent.change(
    screen.getByRole("textbox", {
      name: "Buscar productos, productores o localidades",
    }),
    { target: { value: "aromaticas" } },
  );
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Ferme Borda");
  expect(
    list.queryByRole("link", { name: /Ferme de l’Urki/ }),
  ).not.toBeInTheDocument();
});
test("seller types filter the same map and list without guessing legacy types", async () => {
  const data = seedStore();
  data.farms[0].sellerType = "professional";
  data.farms[1].sellerType = "private";
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Particulares" }));
  expect(
    screen.getByRole("button", { name: "Marcador Les Poules Heureuses" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Marcador Ferme de l’Urki" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Les Poules Heureuses");
  fireEvent.click(screen.getByRole("button", { name: "Agricultores" }));
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Ferme de l’Urki");
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).not.toHaveTextContent("Les Poules Heureuses");
});

test("missing public coordinates show a truthful map notice and preserve list access", async () => {
  const data = seedStore();
  data.farms.forEach((f) => (f.position = null));
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open();
  expect(
    screen.getByText(/todavía no tienen coordenadas públicas/),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Marcador/ }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Ferme de l’Urki");
});
test("location is requested only on click and denied permission leaves filters usable", async () => {
  const getCurrentPosition = vi.fn((_ok, error) => error({ code: 1 }));
  const prior = Object.getOwnPropertyDescriptor(navigator, "geolocation");
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  try {
    await open();
    expect(getCurrentPosition).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: "Centrar en mi ubicación" }),
    );
    expect(screen.getByRole("alert")).toHaveTextContent("No se pudo obtener");
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByLabelText("Categoría")).toBeInTheDocument();
    expect(screen.queryByLabelText("Latitud")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Longitud")).not.toBeInTheDocument();
  } finally {
    if (prior) Object.defineProperty(navigator, "geolocation", prior);
    else Reflect.deleteProperty(navigator, "geolocation");
  }
});

test.each([
  ["fr", "Particuliers"],
  ["en", "Private sellers"],
  ["eu", "Partikularrak"],
])(
  "seller controls use %s translations without translating stored identifiers",
  async (language, label) => {
    setLanguage(language as Language);
    const data = seedStore();
    data.farms[0].sellerType = "private";
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    await open();
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(
      screen.getByRole("button", { name: "Marcador Ferme de l’Urki" }),
    ).toBeInTheDocument();
    expect(
      JSON.parse(localStorage.getItem(STORAGE_KEY)!).farms[0].sellerType,
    ).toBe("private");
  },
);

test("six matching producers open in list and an explicit map choice survives filtering", async () => {
  const data = seedStore();
  const farm = { ...data.farms[0], id: "sixth", name: "Sexto productor" };
  data.farms.push(farm);
  data.products.push({
    ...data.products[0],
    id: "sixth-product",
    farmId: farm.id,
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open();
  expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent(farm.name);
  fireEvent.click(screen.getByRole("button", { name: "Mapa" }));
  expect(
    screen.getByRole("button", { name: "Marcador Sexto productor" }),
  ).toBeInTheDocument();
  fireEvent.change(
    screen.getByRole("textbox", {
      name: "Buscar productos, productores o localidades",
    }),
    { target: { value: "Sexto productor" } },
  );
  expect(screen.getByRole("button", { name: "Mapa" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    screen.queryByRole("button", { name: "Marcador Ferme de l’Urki" }),
  ).toBeNull();
});

test("horizontal category bar is hidden on map view, appears on list view with Todas plus 14 categories, and reuses Explorar filter state", async () => {
  await open();
  // Hidden in map view by default when <= 5 producers
  expect(
    screen.queryByRole("group", { name: "Categorías" }),
  ).not.toBeInTheDocument();

  // Appears in list view
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
  const bar = within(screen.getByRole("group", { name: "Categorías" }));
  const buttons = bar.getAllByRole("button");
  expect(buttons).toHaveLength(15);
  expect(buttons[0]).toHaveTextContent("Todas");
  expect(buttons[0]).toHaveAttribute("aria-pressed", "true");
  expect(buttons[0].querySelector("img")).toHaveAttribute(
    "src",
    "/brand/icons/basket.png",
  );
  for (const button of buttons) {
    expect(button.querySelector("img")?.getAttribute("src")).toMatch(
      /^\/brand\/icons\/[a-z]+\.png$/,
    );
  }

  fireEvent.click(bar.getByRole("button", { name: "Miel" }));
  expect(bar.getByRole("button", { name: "Miel" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(bar.getByRole("button", { name: "Todas" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Huerta Lorea");
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).not.toHaveTextContent("Ferme de l’Urki");

  // Syncs with the Filtros select without duplicate state
  fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
  expect(screen.getByLabelText("Categoría")).toHaveValue("Miel");

  // Switching back to map view hides the horizontal category bar while keeping the filter active
  fireEvent.click(screen.getByRole("button", { name: "Mapa" }));
  expect(
    screen.queryByRole("group", { name: "Categorías" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Marcador Huerta Lorea" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Marcador Ferme de l’Urki" }),
  ).not.toBeInTheDocument();

  // Back to list view and reset via Todas
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
  const listBar = within(screen.getByRole("group", { name: "Categorías" }));
  fireEvent.click(listBar.getByRole("button", { name: "Todas" }));
  expect(listBar.getByRole("button", { name: "Todas" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Ferme de l’Urki");
});

test("opening /explorar?categoria=Miel starts in list view with Miel selected", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/explorar?categoria=Miel"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: t("Productores"), level: 1 });
  expect(screen.getByRole("button", { name: "Lista" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const bar = within(screen.getByRole("group", { name: "Categorías" }));
  expect(bar.getByRole("button", { name: "Miel" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(
    screen.getByRole("region", { name: "Lista de productores" }),
  ).toHaveTextContent("Huerta Lorea");
});

test.each([
  ["fr", "Liste", "Catégories", "Toutes", "Œufs"],
  ["en", "List", "Categories", "All", "Eggs"],
  ["eu", "Zerrenda", "Kategoriak", "Guztiak", "Arrautzak"],
])(
  "category bar uses %s translations cleanly in list view",
  async (language, listLabel, groupLabel, allLabel, eggsLabel) => {
    setLanguage(language as Language);
    await open();
    fireEvent.click(screen.getByRole("button", { name: listLabel }));
    const bar = within(screen.getByRole("group", { name: groupLabel }));
    expect(bar.getByRole("button", { name: allLabel })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(bar.getByRole("button", { name: eggsLabel }));
    expect(bar.getByRole("button", { name: eggsLabel })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  },
);

