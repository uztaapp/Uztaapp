import { selectBuyerLocality } from "./lib/buyer-location";
import React from "react";
import { test, expect, beforeEach, afterEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
} from "@testing-library/react";
import {
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "./router";
import { WELCOME_KEY } from "./lib/welcome";
import { STORAGE_KEY, seedStore, type LocalStore } from "./lib/local-model";
beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem(WELCOME_KEY, "seen");
  selectBuyerLocality("");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
async function open(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}

test("a removed product photo stays removed in order thumbnails", async () => {
  const data = seedStore();
  data.products.find((p) => p.id === "tomates")!.photo = null;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open("/pedidos");
  expect(
    screen.getByRole("img", { name: "Sin foto: Tomates" }),
  ).toBeInTheDocument();
});
test("manual locality filters the nearby catalogue without storing coordinates", async () => {
  await open("/");
  fireEvent.click(screen.getByRole("button", { name: "Elegir zona" }));
  fireEvent.change(screen.getByLabelText("Localidad"), {
    target: { value: "Ustaritz" },
  });
  fireEvent.change(screen.getByLabelText("Radio de búsqueda"), {
    target: { value: "5" },
  });
  expect(screen.queryByRole("button", { name: "Aplicar zona" })).toBeNull();
  expect(screen.getByRole("heading", { name: "Tomates" })).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Miel de flores · 500 g" }),
  ).not.toBeInTheDocument();
  expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
  expect(
    screen.getByRole("button", { name: "Ustaritz · 5 km" }),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Quitar filtro de zona" }),
  );
  expect(
    screen.getByRole("heading", { name: "Miel de flores · 500 g" }),
  ).toBeInTheDocument();
});

test("profile help explains the existing buyer and producer flows without promising payments", async () => {
  await open("/perfil?apartado=cuenta");
  fireEvent.click(screen.getByRole("button", { name: /Ayuda y soporte/ }));
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("Cómo usar UZTA");
  expect(dialog).toHaveTextContent("Comprar al productor");
  expect(dialog).toHaveTextContent("Gestionar tu tienda");
  expect(dialog).toHaveTextContent("todavía no tramita pagos");
});

test("home adds a non-featured product through the existing basket", async () => {
  const data = seedStore();
  const product = data.products.find((item) => item.id === "hierbas")!;
  product.featured = false;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  const router = await open("/");
  expect(
    screen.getByRole("heading", { name: "Hierbas aromáticas" }),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", {
      name: "Añadir Hierbas aromáticas a la cesta",
    }),
  );
  const stored: LocalStore = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
  expect(stored.quantities.hierbas).toBe(1);
  await act(async () => {
    await router.navigate({ to: "/cesta" });
  });
  expect(
    screen.getByRole("heading", { name: "Hierbas aromáticas" }),
  ).toBeInTheDocument();
});

test("an unavailable basket item must be removed or reduced before checkout", async () => {
  const data = seedStore();
  data.products[0].stock = 1;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open("/cesta");
  expect(
    screen.getByRole("button", { name: "Elegir recogida" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Reducir Tomates" }));
  expect(
    screen.getByRole("button", { name: "Elegir recogida" }),
  ).not.toBeDisabled();
});
test("producer product edits affect the catalogue and survive navigation", async () => {
  await open("/perfil?apartado=productos");
  fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]);
  fireEvent.change(screen.getByLabelText("Precio (€)"), {
    target: { value: "3.10" },
  });
  fireEvent.change(screen.getByLabelText("Existencias"), {
    target: { value: "0" },
  });
  fireEvent.change(screen.getByLabelText("Disponibilidad"), {
    target: { value: "sold_out" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar producto" }));
  expect(
    JSON.parse(localStorage.getItem(STORAGE_KEY)!).products[0].priceCents,
  ).toBe(310);
  cleanup();
  await open("/productor");
  expect(
    screen.getByRole("button", { name: "Aumentar Tomates" }),
  ).toBeDisabled();
});
test("pickup configuration appears in checkout without inventing availability", async () => {
  await open("/perfil?apartado=horarios");
  fireEvent.change(screen.getByLabelText("Fecha", { exact: true }), {
    target: { value: "2040-01-02" },
  });
  fireEvent.change(screen.getByLabelText("Desde", { exact: true }), {
    target: { value: "17:00" },
  });
  fireEvent.change(screen.getByLabelText("Hasta", { exact: true }), {
    target: { value: "18:00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Añadir franja" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Franja de recogida añadida",
  );
  cleanup();
  await open("/cesta");
  fireEvent.click(screen.getByRole("button", { name: "Elegir recogida" }));
  fireEvent.change(screen.getByLabelText("Fecha de recogida"), {
    target: { value: "2040-01-02" },
  });
  expect(
    screen.getByRole("option", { name: "17:00 – 18:00" }),
  ).toBeInTheDocument();
});
test("a reservation survives a reload and can be marked collected in the producer view", async () => {
  const data = seedStore();
  data.farms[0].slots = [
    {
      id: "market",
      date: "2040-01-01",
      start: "08:00",
      end: "12:00",
      marketLabel: "Mercado de prueba",
    },
    { id: "pickup", date: "2040-01-02", start: "17:00", end: "18:00" },
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open("/cesta");
  fireEvent.click(screen.getByRole("button", { name: "Elegir recogida" }));
  expect(
    screen.getByRole("heading", { name: "Recogida con el productor" }),
  ).toBeVisible();
  expect(
    screen
      .getByLabelText("Fecha de recogida")
      .querySelector('option[value="2040-01-01"]'),
  ).toBeNull();
  const market = screen.getByText("Recogida en mercado");
  expect(market.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(market);
  fireEvent.change(screen.getByLabelText("Franja de mercado"), {
    target: { value: "market" },
  });
  expect(screen.getByRole("button", { name: "Revisar reserva" })).toBeEnabled();
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Recogeré la cesta por la tarde." },
  });

  fireEvent.change(screen.getByLabelText("Fecha de recogida"), {
    target: { value: "2040-01-02" },
  });
  fireEvent.change(screen.getByLabelText("Franja horaria"), {
    target: { value: "pickup" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Revisar reserva" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));
  expect(
    await screen.findByRole("heading", { name: "Reserva registrada" }),
  ).toBeInTheDocument();
  const calendar = screen.getByRole("link", { name: "Añadir al calendario" });
  expect(calendar).toHaveAttribute("download", "recogida-uzta.ics");
  const calendarFile = decodeURIComponent(calendar.getAttribute("href")!);
  expect(calendarFile).toContain("DTSTART:20400102T160000Z");
  expect(calendarFile).toContain("DTEND:20400102T170000Z");
  fireEvent.click(screen.getByRole("link", { name: "Ver mi reserva" }));
  expect(
    await screen.findByRole("heading", { name: "Mis pedidos" }),
  ).toBeInTheDocument();
  expect(await screen.findByRole("dialog")).toHaveTextContent("14,30");
  expect(screen.getByRole("dialog")).toHaveTextContent("Recogeré la cesta");
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as LocalStore;
  expect(saved.orders.filter((o) => !o.example)).toHaveLength(1);
  expect(saved.products[0].stock).toBe(18);
  cleanup();
  await open(`/pedidos?vista=productor&pedido=${saved.orders[0].id}`);
  const collect = await screen.findByRole("button", {
    name: "Confirmar entrega",
  });
  expect(collect).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Código de reserva del comprador"), {
    target: { value: saved.orders[0].id.slice(0, 8).toUpperCase() },
  });
  expect(collect).toBeEnabled();
  fireEvent.click(collect);
  expect(screen.getByRole("dialog")).toHaveTextContent("Completado");
});
test("profile edits and favorites persist independently of navigation", async () => {
  await open("/perfil?apartado=cuenta");
  fireEvent.click(screen.getByRole("button", { name: "Editar perfil" }));
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Perfil de prueba" },
  });
  fireEvent.change(screen.getByLabelText("Ubicación"), {
    target: { value: "Ustaritz" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar perfil" }));
  expect(
    await screen.findByRole("heading", { name: "Perfil de prueba" }),
  ).toBeInTheDocument();
  cleanup();
  await open("/");
  expect(screen.getByRole("button", { name: "Ustaritz" })).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar en favoritos: Tomates" }),
  );
  cleanup();
  await open("/");
  expect(
    screen.getByRole("button", { name: "Quitar de favoritos: Tomates" }),
  ).toHaveAttribute("aria-pressed", "true");
});
test("failed local storage writes do not show a successful reservation or decrement stock", async () => {
  const data = seedStore();
  data.farms[0].slots = [
    { id: "pickup", date: "2040-01-02", start: "17:00", end: "18:00" },
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open("/cesta");
  fireEvent.click(screen.getByRole("button", { name: "Elegir recogida" }));
  fireEvent.change(screen.getByLabelText("Fecha de recogida"), {
    target: { value: "2040-01-02" },
  });
  fireEvent.change(screen.getByLabelText("Franja horaria"), {
    target: { value: "pickup" },
  });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("Almacenamiento local lleno");
  });
  fireEvent.click(screen.getByRole("button", { name: "Revisar reserva" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirmar reserva" }));
  expect(await screen.findByRole("dialog")).toHaveTextContent(
    "Almacenamiento local lleno",
  );
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
  expect(saved.quantities.tomates).toBe(2);
  expect(saved.products[0].stock).toBe(20);
});

test("dashboard publish shortcut opens the existing complete form", async () => {
  await open("/perfil?apartado=nuevo");
  expect(await screen.findByLabelText("Nombre")).toBeInTheDocument();
  expect(screen.getByLabelText("Precio (€)")).toHaveValue(null);
  expect(screen.getByLabelText("Existencias")).toHaveValue(null);
  expect(
    screen.getByRole("button", { name: "Publicar producto" }),
  ).toBeInTheDocument();
});

test("product quantity selector mirrors the basket and stops at available stock", async () => {
  const data = seedStore();
  data.quantities = {};
  data.products.find((p) => p.id === "tomates")!.stock = 1;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  await open("/productor?tienda=urki");
  const context = screen.getByRole("region", { name: "Recogida y pago" });
  expect(context).toHaveTextContent("Recogida con el productor");
  expect(context).toHaveTextContent("Paga directamente");
  expect(
    context.compareDocumentPosition(
      screen.getByRole("heading", { name: "Productos disponibles" }),
    ) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.getByText("Quedan 1 kg")).toBeInTheDocument();
  const plus = screen.getByRole("button", { name: "Aumentar Tomates" });
  expect(
    screen.getByRole("button", { name: "Reducir Tomates" }),
  ).toBeDisabled();
  fireEvent.click(plus);
  await vi.waitFor(() =>
    expect(
      screen.getByLabelText("Cantidad de Tomates", { selector: "output" }),
    ).toHaveTextContent("1 kg"),
  );
  expect(plus).toBeDisabled();
  expect(
    screen.getByRole("link", { name: "Ver cesta" }).parentElement,
  ).toHaveTextContent("2,80");
  fireEvent.click(screen.getByRole("button", { name: "Reducir Tomates" }));
  await vi.waitFor(() =>
    expect(
      screen.getByLabelText("Cantidad de Tomates", { selector: "output" }),
    ).toHaveTextContent("0"),
  );
  expect(plus).toBeEnabled();
});
