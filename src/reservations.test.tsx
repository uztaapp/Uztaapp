import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
  within,
  act,
} from "@testing-library/react";
import { AppContext, type AppContextValue } from "./app-context";
import { seedStore, type LocalStore } from "./lib/local-model";
import { pendingCheckoutKey } from "./lib/checkout-receipt";
import { setLanguage, t, type Language } from "./lib/language";
import { Cesta } from "./pages/cesta";
import { Pedidos } from "./pages/pedidos";
import { PickupLocation } from "./components/pickup-location";
import { MyFavorites } from "./components/favorites";
const mocks = vi.hoisted(() => ({
  search: {} as Record<string, string>,
  navigate: vi.fn(),
  scanned: "",
}));
vi.mock("./components/reservation-qr", async (original) => ({
  ...(await original<typeof import("./components/reservation-qr")>()),
  ReservationScanner: ({ onRead }: { onRead: (id: string) => void }) => (
    <button onClick={() => onRead(mocks.scanned)}>
      Simular lectura de cámara
    </button>
  ),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, ...rest }: any) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useSearch: () => mocks.search,
  useNavigate: () => mocks.navigate,
}));
const USER = "00000000-0000-4000-8000-000000000001";
const RECEIPT = "00000000-0000-4000-8000-000000000099";
beforeEach(() => {
  localStorage.clear();
  setLanguage("es");
  mocks.search = {};
  mocks.navigate.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  setLanguage("es");
});
function fixture() {
  const data = seedStore();
  data.quantities = { tomates: 1 };
  data.message = "";
  data.farms[0].slots = [
    { id: "morning", date: "2040-01-02", start: "09:00", end: "10:00" },
    { id: "afternoon", date: "2040-01-02", start: "17:00", end: "18:00" },
    { id: "next", date: "2040-01-03", start: "09:00", end: "10:00" },
    { id: "past", date: "2020-01-01", start: "09:00", end: "10:00" },
  ];
  return data;
}
function wrap(
  data: LocalStore,
  run: any,
  child = <Cesta />,
  managedFarmId: string | null = null,
  refresh = vi.fn(),
) {
  return (
    <AppContext.Provider
      value={
        {
          data,
          run,
          show: vi.fn(),
          storageError: "",
          mode: "cloud",
          busy: false,
          userId: USER,
          managedFarmId,
          refresh,
        } as unknown as AppContextValue
      }
    >
      {child}
    </AppContext.Provider>
  );
}
function pickup() {
  fireEvent.click(screen.getByRole("button", { name: t("Elegir recogida") }));
  fireEvent.change(screen.getByLabelText(t("Fecha de recogida")), {
    target: { value: "2040-01-02" },
  });
  fireEvent.change(screen.getByLabelText(t("Franja horaria")), {
    target: { value: "afternoon" },
  });
}
function review() {
  pickup();
  fireEvent.click(screen.getByRole("button", { name: t("Revisar reserva") }));
}
test("date and offered time are selected separately; changing date clears the slot", () => {
  render(wrap(fixture(), vi.fn()));
  expect(
    screen.queryByRole("link", { name: "Abrir ubicación de recogida" }),
  ).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Elegir recogida" }));
  expect(screen.getByLabelText("Franja horaria")).toBeDisabled();
  expect(
    screen.queryByRole("option", { name: /2020/ }),
  ).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Fecha de recogida"), {
    target: { value: "2040-01-02" },
  });
  fireEvent.change(screen.getByLabelText("Franja horaria"), {
    target: { value: "afternoon" },
  });
  fireEvent.change(screen.getByLabelText("Fecha de recogida"), {
    target: { value: "2040-01-03" },
  });
  expect(screen.getByLabelText("Franja horaria")).toHaveValue("");
  expect(
    screen.queryByRole("option", { name: "17:00 – 18:00" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Revisar reserva" }),
  ).toBeDisabled();
});
test("repeated clicks submit once and the confirmation shows the original retry receipt", async () => {
  let finish!: (value: boolean) => void;
  const run = vi.fn(
    (_command: unknown) =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
  );
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({ id: RECEIPT, fingerprint: "previous attempt" }),
  );
  render(wrap(fixture(), run));
  review();
  const button = screen.getByRole("button", { name: "Confirmar reserva" });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "reserve",
    id: RECEIPT,
    slotId: "afternoon",
  });
  await act(async () => finish(true));
  expect(
    screen.getByRole("heading", { name: "Reserva registrada" }),
  ).toBeInTheDocument();
  expect(
    screen.getByText(RECEIPT.slice(0, 8).toUpperCase()),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Confirmar reserva" }),
  ).not.toBeInTheDocument();
});
test("failed confirmation can retry with the same id and never reports success early", async () => {
  const run = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(wrap(fixture(), run));
  review();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));
  await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
  expect(
    screen.queryByRole("heading", { name: "Reserva registrada" }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));
  await screen.findByRole("heading", { name: "Reserva registrada" });
  expect(run.mock.calls[0][0].id).toBe(run.mock.calls[1][0].id);
});
test("a changed price invalidates the review before any reservation call", () => {
  const data = fixture(),
    run = vi.fn();
  const view = render(wrap(data, run));
  review();
  const next = {
    ...data,
    products: data.products.map((p) =>
      p.id === "tomates" ? { ...p, priceCents: p.priceCents + 100 } : p,
    ),
  };
  view.rerender(wrap(next, run));
  expect(screen.getByRole("alert")).toHaveTextContent("han cambiado");
  expect(
    screen.getByRole("button", { name: "Confirmar reserva" }),
  ).toBeDisabled();
  expect(run).not.toHaveBeenCalled();
});
test("the visitor sees their items and total before sign-in, then chooses pickup", () => {
  const data = fixture();
  data.sessionActive = false;
  const run = vi.fn();
  const view = render(wrap(data, run));
  expect(screen.getByRole("heading", { name: "Tomates" })).toBeInTheDocument();
  expect(screen.getByLabelText("Total de productos")).toHaveTextContent("2,80");
  expect(screen.queryByLabelText("Correo electrónico")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Reservar" }));
  expect(screen.getByLabelText("Correo electrónico")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Tomates" })).toBeInTheDocument();
  expect(run).not.toHaveBeenCalled();
  view.rerender(wrap({ ...data, sessionActive: true }, run));
  expect(screen.queryByLabelText("Correo electrónico")).toBeNull();
  expect(screen.getByLabelText("Fecha de recogida")).toBeInTheDocument();
  expect(run).not.toHaveBeenCalled();
});

test("a different signed-in basket is shown for review before continuing", () => {
  const data = fixture();
  data.sessionActive = false;
  const run = vi.fn();
  const view = render(wrap(data, run));
  fireEvent.click(screen.getByRole("button", { name: "Reservar" }));
  view.rerender(
    wrap({ ...data, sessionActive: true, quantities: { tomates: 2 } }, run),
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    "La cesta ha cambiado al iniciar sesión",
  );
  expect(screen.queryByLabelText("Fecha de recogida")).toBeNull();
  expect(run).not.toHaveBeenCalled();
});

test("a mixed basket confirms one reservation and QR per seller", async () => {
  const data = fixture();
  const other = data.farms.find(
    (farm) =>
      farm.id === data.products.find((p) => p.id === "huevos-poules")!.farmId,
  )!;
  other.slots = [
    { id: "other-slot", date: "2040-01-02", start: "11:00", end: "12:00" },
  ];
  data.quantities["huevos-poules"] = 1;
  const run = vi.fn().mockResolvedValue(true);
  render(wrap(data, run));
  const confirm = screen.getByRole("button", { name: "Confirmar reservas" });
  expect(confirm).toBeDisabled();
  const [first, second] = screen.getAllByLabelText("Franja horaria");
  fireEvent.change(first, { target: { value: "morning" } });
  expect(confirm).toBeDisabled();
  fireEvent.change(second, { target: { value: "other-slot" } });
  fireEvent.click(confirm);
  await screen.findByRole("heading", { name: "Reservas registradas" });
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "reserve-many",
    orders: [{ slotId: "morning" }, { slotId: "other-slot" }],
  });
  await waitFor(() =>
    expect(
      screen.getAllByRole("img", { name: "QR de la reserva" }),
    ).toHaveLength(2),
  );
  for (const qr of screen.getAllByRole("img", { name: "QR de la reserva" })) {
    expect(qr.parentElement?.querySelectorAll("img")).toHaveLength(1);
  }
});
test("a private pickup map link exposes only the approximate public zone", () => {
  const farm = {
    ...fixture().farms[0],
    sellerType: "private" as const,
    position: { lat: 43.456123, lng: -1.456123 },
  };
  render(<PickupLocation farm={farm} />);
  const url = new URL(
    screen
      .getByRole("link", { name: "Abrir zona de recogida" })
      .getAttribute("href")!,
  );
  expect(url.hostname).toBe("www.google.com");
  expect(url.searchParams.get("query")).toMatch(/^43\.460000,/);
  expect(url.href).not.toContain("456123");
});
test("own buyer access cannot mark another seller's order collected", () => {
  const data = fixture(),
    order = data.orders[0];
  order.example = false;
  order.customerId = USER;
  mocks.search = { pedido: order.id, vista: "productor" };
  render(wrap(data, vi.fn(), <Pedidos />, "another-store"));
  expect(screen.getByRole("dialog")).toHaveTextContent(
    order.id.slice(0, 8).toUpperCase(),
  );
  expect(
    screen.queryByRole("button", { name: "Confirmar entrega" }),
  ).not.toBeInTheDocument();
});
test("a newly scanned order refreshes the seller's list and opens the reservation", async () => {
  const data = fixture();
  const farm = data.farms[0];
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  const order = {
    ...data.orders[0],
    farmId: farm.id,
    example: false,
    status: "Pendiente" as const,
  };
  data.orders = [];
  mocks.search = { vista: "productor" };
  mocks.scanned = order.id;
  const refresh = vi.fn().mockResolvedValue({ ...data, orders: [order] });
  const run = vi.fn();
  render(wrap(data, run, <Pedidos />, farm.id, refresh));
  fireEvent.click(
    screen.getByRole("button", { name: "Escanear QR de reserva" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Simular lectura de cámara" }),
  );
  await waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: "/pedidos",
      search: { pedido: order.id, vista: "productor" },
    }),
  );
  expect(refresh).toHaveBeenCalledOnce();
  expect(run).not.toHaveBeenCalled();
});
test("basket, favorites and order detail reuse the localized product name", async () => {
  setLanguage("fr");
  const data = fixture();
  const product = data.products.find((p) => p.id === "tomates")!;
  product.id = "00000000-0000-4000-8000-000000000072";
  product.description = "De temporada";
  data.quantities = { [product.id]: 1 };
  data.favorites = [product.id];
  const order = data.orders[0];
  order.example = false;
  order.customerId = USER;
  order.lines = [
    {
      productId: product.id,
      name: product.name,
      quantity: 1,
      priceCents: product.priceCents,
      unit: product.unit,
      crop: product.crop,
    },
  ];
  mocks.search = { pedido: order.id };
  const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json({
      sourceName: product.name,
      sourceDescription: product.description,
      name: "tomates de saison",
      description: "De saison",
    }),
  );
  render(
    wrap(
      data,
      vi.fn(),
      <>
        <Cesta />
        <MyFavorites />
        <Pedidos />
      </>,
    ),
  );
  const name = "Tomates de saison";
  expect(await screen.findByRole("heading", { name })).toBeInTheDocument();
  expect(screen.getByRole("link", { name })).toBeInTheDocument();
  expect(
    screen.getByRole("button", {
      name: `${t("Quitar de favoritos")}: ${name}`,
    }),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole("dialog")).getByText(name),
  ).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(1);
});
test.each(["es", "fr", "eu", "en"])(
  "checkout controls and payment notice are translated in %s",
  (language) => {
    setLanguage(language as Language);
    render(wrap(fixture(), vi.fn()));
    review();
    expect(
      screen.getByRole("button", { name: t("Confirmar reserva") }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        t(
          "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
        ),
      ),
    ).toBeInTheDocument();
  },
);
