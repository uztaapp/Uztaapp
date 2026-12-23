import { AppContext, type AppContextValue } from "../app-context";
import { seedStore } from "../lib/local-model";
import { MarketManager } from "./market-manager";
import React from "react";
import { test, expect, vi, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";
import {
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "../router";
import { emptyMarkets, type MarketData } from "../lib/markets";
import { setLanguage, t } from "../lib/language";
import { marketLabels } from "../lib/market-labels";
import type { ExploreEntry } from "../lib/explore";
const mocked = vi.hoisted(() => ({
  data: null as MarketData | null,
  error: "",
  loading: false,
  catalogueReview: false,
  save: vi.fn().mockResolvedValue(null),
  saveException: vi.fn().mockResolvedValue(undefined),
}));
vi.mock("../lib/market-catalogue", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../lib/market-catalogue")>();
  return {
    ...actual,
    isCatalogueReview: (...args: Parameters<typeof actual.isCatalogueReview>) =>
      mocked.catalogueReview || actual.isCatalogueReview(...args),
  };
});
vi.mock("../lib/market-api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/market-api")>()),
  marketRpc: mocked.save,
  saveMarketException: mocked.saveException,
}));
vi.mock("./market-data", () => ({
  useMarkets: () => ({
    ...mocked,
    data: mocked.data ?? emptyMarkets(),
    reload: vi.fn(),
  }),
}));
vi.mock("./producer-map", () => ({
  default: ({
    kind,
    entries,
    onSelect,
  }: {
    kind: string;
    entries: ExploreEntry[];
    onSelect: (entry: ExploreEntry) => void;
  }) => (
    <div aria-label={"Map " + kind}>
      {entries.map((entry) => (
        <button key={entry.farm.id} onClick={() => onSelect(entry)}>
          {entry.farm.name}
        </button>
      ))}
    </div>
  ),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  setLanguage("es");
  mocked.data = null;
  mocked.error = "";
  mocked.catalogueReview = false;
});
test("preview renders the verified real catalogue in calendar, list and existing map without sellers", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T10:00:00Z"));
  mocked.catalogueReview = true;
  await open();
  expect(screen.getByText(/Catálogo real en revisión/)).toBeInTheDocument();
  expect(screen.getByRole("tab", { name: "Lista" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.queryByRole("link", { name: /Marché de Quintaou/ })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Calendario" }));
  fireEvent.change(screen.getByLabelText("Mes"), {
    target: { value: "2026-11" },
  });
  const seventh = screen
    .getAllByRole("button", { name: /Con mercados/ })
    .find((b) => b.textContent?.startsWith("7"))!;
  fireEvent.click(seventh);
  expect(
    screen.getByRole("link", { name: /Marché de la Basse-Ville/ }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Marché de la Haute-Ville/ }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Lista" }));
  fireEvent.click(screen.getByRole("button", { name: /Otros mercados/ }));
  const quintaou = screen.getByRole("link", { name: /Marché de Quintaou/ });
  expect(quintaou).not.toHaveTextContent("Sin vendedores de UZTA inscritos");
  expect(quintaou).toHaveAttribute(
    "href",
    expect.stringContaining("google.com/maps"),
  );
  fireEvent.click(await screen.findByRole("tab", { name: "Mapa" }));
  expect(await screen.findByLabelText("Map markets")).toBeInTheDocument();
});
const id = (n: number) =>
  `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
async function open(path = "/mercados") {
  localStorage.clear();
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}
function fixture() {
  return {
    markets: [
      {
        id: id(1),
        name: "Mercado de prueba aislada",
        kind: "producers" as const,
        description: "",
        locality: "Baiona",
        address: "",
        region: "Iparralde",
        latitude: 43.49,
        longitude: -1.47,
        timezone: "Europe/Paris" as const,
        categories: [],
        status: "published" as const,
        source_url: "https://example.invalid",
        source_key: "test",
        source_license: "test",
        verified_at: "2026-10-29T00:00:00Z",
        updated_at: "2026-10-29T00:00:00Z",
      },
    ],
    rules: [
      {
        id: id(2),
        market_id: id(1),
        participation_id: null,
        frequency: "weekly" as const,
        starts_on: "2026-01-01",
        ends_on: null,
        weekdays: [6],
        ordinal: null,
        opens: "09:00",
        closes: "13:00",
      },
    ],
    exceptions: [],
    participants: [],
  };
}
test("public empty calendar has seven columns, month navigation and existing bottom bar", async () => {
  await open();
  expect(screen.getByRole("tab", { name: "Lista" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  fireEvent.click(screen.getByRole("tab", { name: "Calendario" }));
  const month = screen.getByLabelText("Mes") as HTMLInputElement;
  const before = month.value;
  fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
  expect(month.value).not.toBe(before);
  expect(screen.getByRole("link", { name: "Cesta" })).toBeInTheDocument();
  expect(
    screen.getByRole("heading", {
      name: "No hay mercados para esta selección",
    }),
  ).toBeInTheDocument();
});
test("real query error does not masquerade as an empty market catalogue", async () => {
  mocked.error = "No se pudieron cargar los mercados. Inténtalo de nuevo.";
  await open();
  expect(screen.getByText(mocked.error)).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", {
      name: "No hay mercados para esta selección",
    }),
  ).toBeNull();
});
test("calendar and list show the same market with its location and actual attendance", async () => {
  mocked.data = fixture();
  await open();
  fireEvent.click(screen.getByRole("tab", { name: "Calendario" }));
  fireEvent.click(screen.getAllByRole("button", { name: /Con mercados/ })[0]);
  expect(
    screen.getAllByText("Mercado de prueba aislada").length,
  ).toBeGreaterThan(0);
  fireEvent.click(screen.getByRole("tab", { name: "Lista" }));
  expect(
    screen.queryByRole("link", { name: /Mercado de prueba aislada/ }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Todos · 1" }));
  expect(
    screen.getByRole("button", { name: /Otros mercados/ }),
  ).toHaveAttribute("aria-expanded", "true");
  const card = screen.getAllByRole("link", {
    name: /Mercado de prueba aislada/,
  })[0];
  expect(card).toHaveAttribute(
    "href",
    expect.stringContaining("google.com/maps"),
  );
  expect(card).not.toHaveTextContent("Sin vendedores de UZTA inscritos");
  fireEvent.click(screen.getByRole("button", { name: "Con UZTA · 0" }));
  expect(
    screen.queryByRole("link", { name: /Mercado de prueba aislada/ }),
  ).toBeNull();
});
test("the calendar highlights only dates with confirmed UZTA attendance", async () => {
  const data = fixture();
  const month = new Date();
  month.setDate(1);
  month.setMonth(month.getMonth() + 1);
  const prefix = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}`;
  mocked.data = {
    ...data,
    participants: [
      {
        id: id(3),
        market_id: id(1),
        producer_id: seedStore().farms[0].id,
        active: true,
        pickup_enabled: false,
        cutoff_minutes: 60,
        own_production: true,
        production_kind: "farm",
      },
      {
        id: id(5),
        market_id: id(1),
        producer_id: seedStore().farms[1].id,
        active: true,
        pickup_enabled: false,
        cutoff_minutes: 60,
        own_production: true,
        production_kind: "farm",
      },
    ],
    rules: [
      {
        ...data.rules[0],
        frequency: "once",
        starts_on: prefix + "-03",
        ends_on: prefix + "-04",
      },
      {
        ...data.rules[0],
        id: id(4),
        participation_id: id(3),
        frequency: "once",
        starts_on: prefix + "-03",
      },
      {
        ...data.rules[0],
        id: id(6),
        participation_id: id(5),
        frequency: "once",
        starts_on: prefix + "-03",
      },
    ],
  };
  await open();
  expect(
    screen.getByRole("heading", { name: "Con productores UZTA · 1" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: /Mercado de prueba aislada/ }),
  ).toBeInTheDocument();
  const producerDisclosure = screen
    .getByText("Ver productores")
    .closest("details");
  expect(producerDisclosure).not.toHaveAttribute("open");
  fireEvent.click(screen.getByText("Ver productores"));
  expect(producerDisclosure).toHaveAttribute("open");
  expect(
    within(producerDisclosure!).getByRole("link", {
      name: seedStore().farms[0].name,
    }),
  ).toHaveAttribute("href", `/productor?tienda=${seedStore().farms[0].id}`);
  fireEvent.click(screen.getByRole("tab", { name: "Calendario" }));
  fireEvent.click(screen.getByRole("button", { name: "Mes siguiente" }));
  const attended = screen.getByRole("button", {
    name: /Con vendedores de UZTA/,
  });
  expect(attended).toHaveClass("has-uzta-sellers");
  expect(screen.getAllByRole("button", { name: /Con mercados/ })).toHaveLength(
    2,
  );
  fireEvent.click(attended);
  const sellers = within(
    screen.getByRole("list", { name: "Con vendedores de UZTA" }),
  );
  expect(sellers.getAllByRole("listitem")).toHaveLength(2);
  for (const farm of seedStore().farms.slice(0, 2)) {
    expect(sellers.getByRole("link", { name: farm.name })).toHaveAttribute(
      "href",
      `/productor?tienda=${farm.id}`,
    );
  }
  expect(
    screen.getByRole("link", { name: /Mercado de prueba aislada/ }),
  ).toHaveAttribute("href", expect.stringContaining("google.com/maps"));
  fireEvent.click(screen.getByRole("button", { name: /Con mercados$/ }));
  expect(
    screen.queryByRole("list", { name: "Con vendedores de UZTA" }),
  ).toBeNull();
});
test("existing Leaflet map component receives market mode", async () => {
  mocked.data = fixture();
  await open();
  fireEvent.click(screen.getByRole("tab", { name: "Mapa" }));
  expect(await screen.findByLabelText("Map markets")).toBeInTheDocument();
});
test("Les Halles has one map pin even with different entrance coordinates", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T10:00:00Z"));
  mocked.catalogueReview = true;
  await open();
  const mapTab = screen.getByRole("tab", { name: "Mapa" });
  fireEvent.click(mapTab);
  const map = within(await screen.findByLabelText("Map markets"));
  const halles = map.getAllByRole("button", {
    name: /Halles de Biarritz|^Marché des producteurs des Halles$/,
  });
  // Bayonne has an independent producers' market with the same title.
  const biarritz = halles.filter((pin) =>
    pin.textContent?.includes("Halles de Biarritz"),
  );
  expect(biarritz).toHaveLength(1);
  expect(biarritz[0]).toHaveTextContent("Marché des producteurs des Halles");
  fireEvent.click(biarritz[0]);
  expect(mapTab).toHaveAttribute("aria-selected", "true");
  const daily = screen.getByRole("link", {
    name: /Halles de Biarritz Biarritz/,
  });
  const weekly = screen.getByRole("link", {
    name: /Marché des producteurs des Halles Biarritz/,
  });
  expect(daily.getAttribute("href")).not.toBe(weekly.getAttribute("href"));
  expect(
    map.getByRole("button", { name: /Marché aux produits locaux/ }),
  ).toBeInTheDocument();
});
test("market interface strings available in all four existing languages", () => {
  for (const lang of ["es", "fr", "eu", "en"] as const) {
    setLanguage(lang);
    for (const [es, translated] of Object.entries(marketLabels)) {
      expect(translated).toHaveLength(3);
      expect(t(es).trim()).not.toBe("");
    }
    expect(t("Mercados y ferias")).toBe(
      lang === "es"
        ? "Mercados y ferias"
        : lang === "fr"
          ? "Marchés et foires"
          : lang === "eu"
            ? "Azokak eta feriak"
            : "Markets and fairs",
    );
  }
});

test("producer selects a published date directly and keeps previously saved dates", async () => {
  const data = fixture();
  const farm = seedStore();
  const market = data.markets[0];
  const start = new Date();
  const day = (offset: number) =>
    new Date(start.getTime() + offset * 86400000).toISOString().slice(0, 10);
  const first = day(3);
  const next = day(4);
  mocked.data = {
    ...data,
    participants: [
      {
        id: id(3),
        market_id: market.id,
        producer_id: farm.farms[0].id,
        active: true,
        pickup_enabled: false,
        cutoff_minutes: 75,
        own_production: true,
        production_kind: "farm",
      },
    ],
    rules: [
      {
        ...data.rules[0],
        frequency: "once",
        starts_on: first,
        ends_on: next,
        weekdays: [],
      },
      {
        ...data.rules[0],
        id: id(4),
        participation_id: id(3),
        frequency: "once",
        starts_on: first,
        weekdays: [],
      },
    ],
  };
  render(
    <AppContext.Provider
      value={{ data: farm, managedFarmId: farm.farms[0].id } as AppContextValue}
    >
      <MarketManager />
    </AppContext.Provider>,
  );
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "Baiona" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: /Mercado de prueba aislada/ }),
  );
  expect(screen.getByRole("checkbox", { name: /Ya apuntado/ })).toBeDisabled();
  fireEvent.click(
    screen
      .getAllByRole("checkbox")
      .find(
        (checkbox) =>
          !checkbox.hasAttribute("disabled") && !checkbox.closest("details"),
      )!,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar participación" }),
  );
  await screen.findByText("Participación guardada");
  expect(mocked.save).toHaveBeenCalledWith(
    "uzta_save_market_participation",
    expect.objectContaining({
      p_cutoff: 75,
      p_rules: [
        expect.objectContaining({ starts_on: first }),
        expect.objectContaining({
          starts_on: next,
          opens: "09:00",
          closes: "13:00",
        }),
      ],
    }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: /Mercado de prueba aislada/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Desapuntarme" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirmar",
    }),
  );
  await screen.findByText("Participación retirada");
  expect(mocked.saveException).toHaveBeenCalledWith({
    market_id: market.id,
    participation_id: id(3),
    day: first,
    cancelled: true,
    opens: null,
    closes: null,
  });
  fireEvent.click(
    screen.getByRole("button", { name: /Mercado de prueba aislada/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Dejar este mercado" }));
  fireEvent.click(
    within(screen.getByRole("dialog")).getByRole("button", {
      name: "Confirmar",
    }),
  );
  await screen.findByText("Participación retirada");
  expect(mocked.save).toHaveBeenLastCalledWith(
    "uzta_save_market_participation",
    expect.objectContaining({ p_market: market.id, p_active: false }),
  );
});
