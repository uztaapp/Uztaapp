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
import {
  pendingCheckoutKey,
  pendingBatchKey,
  checkoutFingerprint,
} from "./lib/checkout-receipt";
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
  storageError = "",
) {
  return (
    <AppContext.Provider
      value={
        {
          data,
          run,
          show: vi.fn(),
          storageError,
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
  const data = fixture();
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({
      id: RECEIPT,
      fingerprint: checkoutFingerprint(
        data.quantities,
        data.message,
        data.farms[0].slots[1],
      ),
      paymentPreference: "EUR",
    }),
  );
  render(wrap(data, run));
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

test("a mixed basket separates date and time per seller, reviews, and confirms one reservation and QR per seller", async () => {
  const data = fixture();
  const other = data.farms.find(
    (farm) =>
      farm.id === data.products.find((p) => p.id === "huevos-poules")!.farmId,
  )!;
  other.slots = [
    { id: "other-slot", date: "2040-01-03", start: "11:00", end: "12:00" },
  ];
  data.quantities["huevos-poules"] = 1;
  const run = vi.fn().mockResolvedValue(true);
  render(wrap(data, run));
  const reviewBtn = screen.getByRole("button", { name: "Revisar reservas" });
  expect(reviewBtn).toBeDisabled();
  const [firstDate, secondDate] = screen.getAllByLabelText("Fecha de recogida");
  const [firstSlot, secondSlot] = screen.getAllByLabelText("Franja horaria");
  expect(firstSlot).toBeDisabled();
  expect(secondSlot).toBeDisabled();
  fireEvent.change(firstDate, { target: { value: "2040-01-02" } });
  fireEvent.change(firstSlot, { target: { value: "morning" } });
  expect(reviewBtn).toBeDisabled();
  fireEvent.change(secondDate, { target: { value: "2040-01-03" } });
  fireEvent.change(secondSlot, { target: { value: "other-slot" } });
  expect(reviewBtn).toBeEnabled();
  fireEvent.click(reviewBtn);
  const confirm = screen.getByRole("button", { name: "Confirmar reservas" });
  expect(confirm).toBeEnabled();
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

test("modified basket never reuses a previous pending receipt and requires checking orders first", async () => {
  const data = fixture();
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({ id: RECEIPT, fingerprint: "old-different-basket" }),
  );
  const run = vi.fn();
  const refresh = vi.fn().mockResolvedValue(data);
  render(wrap(data, run, <Cesta />, null, refresh));
  review();
  expect(
    screen.getByRole("button", { name: "Confirmar reserva" }),
  ).toBeDisabled();
  expect(
    screen.getByText(/no coincide con tu cesta actual/i),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Descartar intento pendiente" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Comprobar mis pedidos" }),
  );
  await screen.findByRole("button", { name: "Descartar intento pendiente" });
  expect(refresh).toHaveBeenCalledOnce();
  expect(run).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "Descartar intento pendiente" }),
  );
  expect(localStorage.getItem(pendingCheckoutKey(USER))).toBeNull();
  expect(
    screen.getByRole("button", { name: "Confirmar reserva" }),
  ).toBeEnabled();
});

test("recovering a reservation that reached the server shows its receipt instead of creating a duplicate", async () => {
  const data = fixture();
  const order = {
    ...data.orders[0],
    id: RECEIPT,
    farmId: data.farms[0].id,
    example: false,
    status: "Pendiente" as const,
  };
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({
      id: RECEIPT,
      fingerprint: checkoutFingerprint(
        data.quantities,
        data.message,
        data.farms[0].slots[1],
      ),
    }),
  );
  const run = vi.fn();
  const refresh = vi.fn().mockImplementation(async () => {
    localStorage.removeItem(pendingCheckoutKey(USER));
    return { ...data, quantities: {}, orders: [order] };
  });
  render(wrap(data, run, <Cesta />, null, refresh));
  fireEvent.click(
    screen.getByRole("button", { name: "Comprobar mis pedidos" }),
  );
  await screen.findByRole("heading", { name: "Reserva registrada" });
  expect(
    screen.getByText(RECEIPT.slice(0, 8).toUpperCase()),
  ).toBeInTheDocument();
  expect(run).not.toHaveBeenCalled();
});

test("recovering an older reservation with a modified basket preserves the new basket without confirming it", async () => {
  const data = fixture();
  const order = {
    ...data.orders[0],
    id: RECEIPT,
    farmId: data.farms[0].id,
    example: false,
    status: "Pendiente" as const,
  };
  localStorage.setItem(
    pendingCheckoutKey(USER),
    JSON.stringify({ id: RECEIPT, fingerprint: "older-cart" }),
  );
  const run = vi.fn();
  const refresh = vi.fn().mockImplementation(async () => {
    localStorage.removeItem(pendingCheckoutKey(USER));
    return { ...data, orders: [order] };
  });
  render(wrap(data, run, <Cesta />, null, refresh));
  fireEvent.click(
    screen.getByRole("button", { name: "Comprobar mis pedidos" }),
  );
  await screen.findByText(/reserva anterior ya registrada/i);
  expect(screen.queryByRole("heading", { name: "Reserva registrada" })).toBeNull();
  expect(run).not.toHaveBeenCalled();
});

test("corrupt pending batch marker does not break Cesta and can be cleared after checking orders", async () => {
  const data = fixture();
  localStorage.setItem(pendingBatchKey(USER), "{corrupt-json");
  const refresh = vi.fn().mockResolvedValue(data);
  const run = vi.fn();
  render(wrap(data, run, <Cesta />, null, refresh));
  expect(
    screen.getByText(/No se pudo leer el marcador de reserva pendiente/i),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Descartar intento pendiente" }),
  ).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "Comprobar mis pedidos" }),
  );
  const discard = await screen.findByRole("button", {
    name: "Descartar intento pendiente",
  });
  fireEvent.click(discard);
  expect(localStorage.getItem(pendingBatchKey(USER))).toBeNull();
  expect(run).not.toHaveBeenCalled();
});

test("multi-producer review invalidates when price, stock, or availability changes and preserves each producer payment and slot", async () => {
  const data = fixture();
  const other = data.farms.find(
    (farm) =>
      farm.id === data.products.find((p) => p.id === "huevos-poules")!.farmId,
  )!;
  data.farms[0].euskoDigital = true;
  other.euskoNotes = false;
  other.euskoDigital = false;
  other.slots = [
    { id: "other-slot", date: "2040-01-03", start: "11:00", end: "12:00" },
  ];
  data.quantities["huevos-poules"] = 1;
  const run = vi.fn().mockResolvedValue(true);
  const view = render(wrap(data, run));

  const [firstDate, secondDate] = screen.getAllByLabelText("Fecha de recogida");
  const [firstSlot, secondSlot] = screen.getAllByLabelText("Franja horaria");
  fireEvent.change(firstDate, { target: { value: "2040-01-02" } });
  fireEvent.change(firstSlot, { target: { value: "morning" } });
  fireEvent.change(secondDate, { target: { value: "2040-01-03" } });
  fireEvent.change(secondSlot, { target: { value: "other-slot" } });
  fireEvent.change(screen.getByLabelText("Preferencia de pago"), {
    target: { value: "EUSKO" },
  });
  expect(
    within(screen.getByText("Forma de pago").closest("div")!).getByText(
      "Por productor",
    ),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Revisar reservas" }));
  expect(
    screen.getByRole("button", { name: "Confirmar reservas" }),
  ).toBeEnabled();

  const updated = {
    ...data,
    products: data.products.map((p) =>
      p.id === "tomates"
        ? {
            ...p,
            priceCents: p.priceCents + 50,
            stock: p.stock - 1,
            availability: "available" as const,
          }
        : p,
    ),
  };
  view.rerender(wrap(updated, run));
  expect(screen.getByRole("alert")).toHaveTextContent("Precios");
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Existencias o disponibilidad",
  );
  expect(
    screen.getByRole("button", { name: "Confirmar reservas" }),
  ).toBeDisabled();

  fireEvent.click(
    screen.getByRole("button", { name: "Confirmar cambios y revisar" }),
  );
  const confirm = screen.getByRole("button", { name: "Confirmar reservas" });
  expect(confirm).toBeEnabled();
  fireEvent.click(confirm);
  await screen.findByRole("heading", { name: "Reservas registradas" });
  expect(run.mock.calls[0][0].orders).toEqual([
    expect.objectContaining({
      farmId: "urki",
      slotId: "morning",
      paymentPreference: "EUSKO",
    }),
    expect.objectContaining({
      farmId: "poules",
      slotId: "other-slot",
      paymentPreference: "EUR",
    }),
  ]);
});

test.each(["es", "fr", "eu", "en"])(
  "multi-producer review and pending recovery labels are translated in %s",
  (language) => {
    setLanguage(language as Language);
    const data = fixture();
    const other = data.farms.find(
      (farm) =>
        farm.id === data.products.find((p) => p.id === "huevos-poules")!.farmId,
    )!;
    other.slots = [
      { id: "other-slot", date: "2040-01-03", start: "11:00", end: "12:00" },
    ];
    data.quantities["huevos-poules"] = 1;
    localStorage.setItem(pendingBatchKey(USER), "{broken");
    render(wrap(data, vi.fn(), <Cesta />, null, vi.fn()));
    expect(
      screen.getByRole("button", { name: t("Revisar reservas") }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: t("Comprobar mis pedidos") }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        t(
          "No se pudo leer el marcador de reserva pendiente. Comprueba tus pedidos antes de descartarlo.",
        ),
      ),
    ).toBeInTheDocument();
  },
);

test("withdrawn product with positive stock never shows available stock and blocks checkout", () => {
  const data = fixture();
  data.products[0].active = false;
  data.products[0].stock = 5;
  render(wrap(data, vi.fn()));
  expect(
    screen.getByText("Producto retirado o no disponible."),
  ).toBeInTheDocument();
  expect(screen.queryByText("Disponible")).toBeNull();
  expect(screen.queryByText(/Revisa el stock disponible/i)).toBeNull();
  expect(
    screen.getByRole("button", { name: "Elegir recogida" }),
  ).toBeDisabled();
});

test("upcoming product with positive stock shows upcoming message and blocks checkout", () => {
  const data = fixture();
  data.products[0].availability = "upcoming";
  data.products[0].stock = 5;
  render(wrap(data, vi.fn()));
  expect(screen.getByText("Próximamente")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Producto próximamente disponible. Todavía no se puede reservar.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText("Disponible")).toBeNull();
  expect(
    screen.getByRole("button", { name: "Elegir recogida" }),
  ).toBeDisabled();
});

test("insufficient stock distinguishes remaining stock from unavailable or upcoming products", () => {
  const data = fixture();
  data.products[0].stock = 2;
  data.quantities.tomates = 4;
  render(wrap(data, vi.fn()));
  expect(screen.getByText("Sin stock suficiente.")).toBeInTheDocument();
  expect(screen.getByText(/Quedan 2 kg/)).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Elegir recogida" }),
  ).toBeDisabled();
});

test("missing product without price never displays 0,00 € and is not counted as free in the total", () => {
  const data = fixture();
  data.products.push({
    id: "missing-rls",
    farmId: "unavailable",
    name: "Producto no disponible",
    priceCents: 0,
    priceUnavailable: true,
    unit: "unidad",
    stock: 0,
    category: "Otros",
    crop: [0, 0, 0, 0],
    featured: false,
    active: false,
  });
  data.quantities["missing-rls"] = 2;
  render(wrap(data, vi.fn()));
  expect(screen.queryByText(/0,00\s*€/)).toBeNull();
  expect(screen.queryByText(/2,80\s*€.*Total/)).toBeNull();
  expect(
    screen.getByLabelText("Total de productos"),
  ).toHaveTextContent("Precio no disponible");
  expect(
    screen.getByText(
      "No se pudo calcular el total porque hay productos sin precio verificado.",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Revisar reservas" }),
  ).toBeDisabled();
});

test("review step button stays disabled offline and with storage error", () => {
  const data = fixture();
  const view = render(wrap(data, vi.fn()));
  pickup();
  expect(
    screen.getByRole("button", { name: "Revisar reserva" }),
  ).toBeEnabled();

  view.rerender(wrap(data, vi.fn(), <Cesta />, null, vi.fn(), "Error local"));
  expect(
    screen.getByRole("button", { name: "Revisar reserva" }),
  ).toBeDisabled();

  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  view.rerender(wrap(data, vi.fn()));
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
  expect(
    screen.getByRole("button", { name: "Revisar reserva" }),
  ).toBeDisabled();
});

test("saved reservation whose post-save reload fails shows complete snapshot receipt and refreshes on demand", async () => {
  const data = fixture();
  data.orders = [];
  const run = vi.fn().mockResolvedValue(true);
  const refresh = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockImplementationOnce(async () => {
      const cmd = run.mock.calls[0][0];
      const serverOrder = {
        id: cmd.id,
        farmId: data.farms[0].id,
        farmName: data.farms[0].name,
        createdAt: cmd.now,
        pickup: {
          id: "afternoon",
          date: "2040-01-02",
          start: "17:00",
          end: "18:00",
        },
        message: "",
        status: "Pendiente" as const,
        lines: [
          {
            productId: "tomates",
            name: "Tomates",
            priceCents: data.products[0].priceCents,
            unit: "kg",
            quantity: 1,
            crop: [0, 0, 0, 0],
          },
        ],
        example: false,
      };
      const updated = { ...data, orders: [serverOrder], quantities: {} };
      view.rerender(wrap(updated, run, <Cesta />, null, refresh));
      return updated;
    });
  const view = render(wrap(data, run, <Cesta />, null, refresh));
  review();
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));

  await screen.findByRole("heading", { name: "Reserva registrada" });
  expect(
    screen.getByText(
      "Algunos detalles de esta reserva podrían necesitar actualización.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText(data.farms[0].name)).toBeInTheDocument();
  expect(screen.getByText(/2 ene 2040.*17:00–18:00/)).toBeInTheDocument();
  expect(screen.getByText("Ustaritz")).toBeInTheDocument();
  expect(screen.getByText("Tomates")).toBeInTheDocument();
  expect(screen.getByText(/1 kg × 2,80\s*€/)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Añadir al calendario" }),
  ).toBeInTheDocument();
  expect(await screen.findByRole("img", { name: /QR/i })).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Actualizar detalle" }));
  await screen.findByText(
    "No se pudo actualizar el detalle todavía. Tu reserva sigue guardada.",
  );
  expect(screen.getByRole("heading", { name: "Reserva registrada" })).toBeInTheDocument();
  expect(screen.getByText("Tomates")).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Actualizar detalle" }));
  await waitFor(() =>
    expect(
      screen.queryByText(
        "Algunos detalles de esta reserva podrían necesitar actualización.",
      ),
    ).toBeNull(),
  );
  expect(refresh).toHaveBeenCalledTimes(2);
});

test("multi-producer receipt renders complete details per seller when reload fails", async () => {
  const data = fixture();
  data.orders = [];
  const other = data.farms.find(
    (farm) =>
      farm.id === data.products.find((p) => p.id === "huevos-poules")!.farmId,
  )!;
  other.slots = [
    { id: "other-slot", date: "2040-01-03", start: "11:00", end: "12:00" },
  ];
  data.quantities["huevos-poules"] = 1;
  const run = vi.fn().mockResolvedValue(true);
  render(wrap(data, run, <Cesta />, null, vi.fn()));
  const [firstDate, secondDate] = screen.getAllByLabelText("Fecha de recogida");
  const [firstSlot, secondSlot] = screen.getAllByLabelText("Franja horaria");
  fireEvent.change(firstDate, { target: { value: "2040-01-02" } });
  fireEvent.change(firstSlot, { target: { value: "morning" } });
  fireEvent.change(secondDate, { target: { value: "2040-01-03" } });
  fireEvent.change(secondSlot, { target: { value: "other-slot" } });
  fireEvent.click(screen.getByRole("button", { name: "Revisar reservas" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reservas" }));

  await screen.findByRole("heading", { name: "Reservas registradas" });
  expect(
    screen.getByText(
      "Algunos detalles de esta reserva podrían necesitar actualización.",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText(data.farms[0].name)).toBeInTheDocument();
  expect(screen.getByText(other.name)).toBeInTheDocument();
  expect(screen.getByText("Tomates")).toBeInTheDocument();
  expect(screen.getAllByRole("link", { name: "Añadir al calendario" })).toHaveLength(2);
  await waitFor(() =>
    expect(screen.getAllByRole("img", { name: /QR/i })).toHaveLength(2),
  );
});

test.each(["es", "fr", "eu", "en"])(
  "availability, missing price, and receipt refresh labels are translated in %s",
  (language) => {
    setLanguage(language as Language);
    const keys = [
      "Precio no disponible",
      "Sin stock suficiente.",
      "No queda stock disponible.",
      "Producto próximamente disponible. Todavía no se puede reservar.",
      "Producto retirado o no disponible.",
      "Algunos detalles de esta reserva podrían necesitar actualización.",
      "Actualizar detalle",
      "No se pudo actualizar el detalle todavía. Tu reserva sigue guardada.",
      "No se pudo calcular el total porque hay productos sin precio verificado.",
    ];
    for (const key of keys) {
      const value = t(key);
      expect(value).toBeTruthy();
      if (language !== "es") expect(value).not.toBe(key);
    }
  },
);

test("multi-producer pickup choices persist across reload without skipping explicit review and clear after confirm", async () => {
  sessionStorage.clear();
  const data = fixture();
  const other = data.farms.find(
    (farm) =>
      farm.id === data.products.find((p) => p.id === "huevos-poules")!.farmId,
  )!;
  other.slots = [
    { id: "other-slot", date: "2040-01-03", start: "11:00", end: "12:00" },
  ];
  data.quantities["huevos-poules"] = 1;
  const run = vi.fn().mockResolvedValue(true);

  // First mount: pick dates and slots for both producers.
  const first = render(wrap(data, run));
  const [firstDate, secondDate] = screen.getAllByLabelText("Fecha de recogida");
  const [firstSlot, secondSlot] = screen.getAllByLabelText("Franja horaria");
  fireEvent.change(firstDate, { target: { value: "2040-01-02" } });
  fireEvent.change(firstSlot, { target: { value: "morning" } });
  fireEvent.change(secondDate, { target: { value: "2040-01-03" } });
  fireEvent.change(secondSlot, { target: { value: "other-slot" } });
  expect(
    screen.getByRole("button", { name: "Revisar reservas" }),
  ).toBeEnabled();
  first.unmount();

  // Simulated reload: selections are restored, but buyer must still explicitly review before confirming.
  render(wrap(data, run));
  expect(
    screen.queryByRole("button", { name: "Confirmar reservas" }),
  ).toBeNull();
  const [restoredFirstSlot, restoredSecondSlot] =
    screen.getAllByLabelText("Franja horaria");
  expect(restoredFirstSlot).toHaveValue("morning");
  expect(restoredSecondSlot).toHaveValue("other-slot");
  const reviewBtn = screen.getByRole("button", { name: "Revisar reservas" });
  expect(reviewBtn).toBeEnabled();

  fireEvent.click(reviewBtn);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reservas" }));
  await screen.findByRole("heading", { name: "Reservas registradas" });
  expect(sessionStorage.getItem("uzta.multiChoice.v1:demo:guest")).toBeNull();

  // Corrupt sessionStorage draft never breaks Cesta.
  cleanup();
  sessionStorage.setItem("uzta.multiChoice.v1:demo:guest", "{invalid-json");
  render(wrap(data, run));
  expect(
    screen.getByRole("button", { name: "Revisar reservas" }),
  ).toBeDisabled();
});
