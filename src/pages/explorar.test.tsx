import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { Explorar } from "./explorar";
import { AppContext, type AppContextValue } from "../app-context";
import { emptyCloudData } from "../lib/cloud-data";
import { clearBuyerLocation, selectBuyerLocality } from "../lib/buyer-location";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, ...rest }: any) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useSearch: () => ({}),
}));
vi.mock("../components/producer-map", () => ({
  default: () => <div data-testid="producer-map" />,
}));

afterEach(() => {
  cleanup();
  clearBuyerLocation();
});

function renderExplorar() {
  const data = emptyCloudData();
  data.farms = [
    {
      id: "far",
      catalogVisible: true,
      name: "Finca Zorro",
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
      name: "Finca Alfa",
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
      id: "p-far",
      farmId: "far",
      name: "Miel",
      priceCents: 600,
      unit: "unidad",
      stock: 4,
      active: true,
      catalogVisible: true,
      featured: false,
      category: "Miel",
      crop: [0, 0, 0, 0],
    },
    {
      id: "p-near",
      farmId: "near",
      name: "Tomates",
      priceCents: 300,
      unit: "kg",
      stock: 4,
      active: true,
      catalogVisible: true,
      featured: false,
      category: "Verduras",
      crop: [0, 0, 0, 0],
    },
    {
      id: "p-nocoords",
      farmId: "nocoords",
      name: "Pan",
      priceCents: 350,
      unit: "unidad",
      stock: 4,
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
      <Explorar />
    </AppContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Lista" }));
}

function listNames() {
  const list = screen.getByRole("region", { name: "Lista de productores" });
  return within(list)
    .getAllByRole("article")
    .map((article) => article.querySelector("h3, strong, h2")?.textContent);
}

test("Explorar uses shared buyer location, sorts nearest first with missing coords last, and toggles sort order", () => {
  selectBuyerLocality("Bayona", { lat: 43.49, lng: -1.47 });
  renderExplorar();
  expect(listNames()).toEqual(["Finca Cercana", "Finca Zorro", "Finca Alfa"]);

  fireEvent.click(screen.getByRole("button", { name: /Filtros/i }));
  fireEvent.change(screen.getByLabelText("Ordenar por"), {
    target: { value: "name" },
  });
  expect(listNames()).toEqual(["Finca Alfa", "Finca Cercana", "Finca Zorro"]);
});

test("Explorar filters by locality when buyer coordinates are unavailable and preserves category filter", () => {
  renderExplorar();
  fireEvent.click(screen.getByRole("button", { name: /Filtros/i }));
  fireEvent.change(screen.getByLabelText("Localidad"), {
    target: { value: "Biarritz" },
  });
  expect(listNames()).toEqual(["Finca Alfa"]);

  fireEvent.change(screen.getByLabelText("Localidad"), {
    target: { value: "" },
  });
  fireEvent.change(screen.getByLabelText("Categoría"), {
    target: { value: "Miel" },
  });
  expect(listNames()).toEqual(["Finca Zorro"]);
});
