import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AppContext, type AppContextValue } from "../app-context";
import { seedStore, type Product } from "../lib/local-model";
import { Gestion } from "./gestion";
import { setLanguage, t, type Language } from "../lib/language";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));

afterEach(() => {
  cleanup();
  setLanguage("es");
  vi.resetAllMocks();
});

function makeProducts(): Product[] {
  const base = seedStore().products[0];
  return [
    {
      ...base,
      id: "p-avail",
      farmId: "urki",
      name: "Tomates",
      description: "Recogidos esta mañana",
      priceCents: 350,
      unit: "kg",
      stock: 8,
      active: true,
      featured: true,
      availability: "available",
      photoPath: "owner/urki/p-avail/photo.webp",
      crop: [1, 2, 3, 4],
    },
    {
      ...base,
      id: "p-sold",
      farmId: "urki",
      name: "Acelgas",
      description: "",
      priceCents: 200,
      unit: "unidad",
      stock: 0,
      active: true,
      featured: false,
      availability: "sold_out",
    },
    {
      ...base,
      id: "p-upcoming",
      farmId: "urki",
      name: "Cerezas",
      description: "",
      priceCents: 500,
      unit: "kg",
      stock: 0,
      active: true,
      featured: false,
      availability: "upcoming",
      expectedAvailableOn: "2027-06-01",
    },
    {
      ...base,
      id: "p-withdrawn",
      farmId: "urki",
      name: "Calabazas",
      description: "De invierno",
      priceCents: 400,
      unit: "unidad",
      stock: 4,
      active: false,
      featured: false,
      availability: "available",
    },
  ];
}

function mountGestion(
  run = vi.fn().mockResolvedValue(true),
  products = makeProducts(),
) {
  const data = seedStore();
  data.products = products;
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  return render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "demo",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" />
    </AppContext.Provider>,
  );
}

test("filters products by available, sold out, upcoming, and withdrawn with real counts", () => {
  mountGestion();
  expect(screen.getByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Disponibles (1)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Agotados (1)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Próximamente (1)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Retirados (1)" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Disponibles (1)" }));
  expect(screen.getByText("Tomates")).toBeInTheDocument();
  expect(screen.queryByText("Acelgas")).toBeNull();
  expect(screen.queryByText("Cerezas")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Agotados (1)" }));
  expect(screen.getByText("Acelgas")).toBeInTheDocument();
  expect(screen.queryByText("Tomates")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Próximamente (1)" }));
  expect(screen.getByText("Cerezas")).toBeInTheDocument();
  expect(screen.queryByText("Acelgas")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Retirados (1)" }));
  expect(screen.getByText("Calabazas")).toBeInTheDocument();
  expect(screen.getByText("Retirado")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Volver a publicar" }),
  ).toBeInTheDocument();
});

test("editing price preserves unmodified product fields including photoPath, crop, description, featured, and active", async () => {
  const run = vi.fn().mockResolvedValue(true);
  mountGestion(run);

  fireEvent.click(screen.getByRole("button", { name: "Disponibles (1)" }));
  fireEvent.click(screen.getByRole("button", { name: "Editar" }));
  fireEvent.change(screen.getByLabelText("Precio (€)"), {
    target: { value: "4.25" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar producto" }));

  await waitFor(() => expect(run).toHaveBeenCalledOnce());
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "product",
    value: {
      id: "p-avail",
      name: "Tomates",
      description: "Recogidos esta mañana",
      priceCents: 425,
      unit: "kg",
      stock: 8,
      active: true,
      featured: true,
      photoPath: "owner/urki/p-avail/photo.webp",
      crop: [1, 2, 3, 4],
    },
  });
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Producto guardado.",
  );
});

test("prevents duplicate withdraw and republish submissions on rapid double clicks", async () => {
  let resolveRun: (value: boolean) => void = () => {};
  const run = vi.fn<(command: unknown) => Promise<boolean>>(
    () =>
      new Promise<boolean>((resolve) => {
        resolveRun = resolve;
      }),
  );
  mountGestion(run);

  // Withdraw double click
  fireEvent.click(screen.getByRole("button", { name: "Disponibles (1)" }));
  fireEvent.click(screen.getByRole("button", { name: "Retirar" }));
  const confirm = screen.getByRole("button", { name: "Retirar del catálogo" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith({
    type: "withdraw-product",
    id: "p-avail",
  });
  await act(async () => resolveRun(true));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Producto retirado del catálogo.",
  );

  // Republish double click
  run.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Retirados (1)" }));
  const republish = screen.getByRole("button", { name: "Volver a publicar" });
  fireEvent.click(republish);
  fireEvent.click(republish);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "product",
    value: {
      id: "p-withdrawn",
      active: true,
      priceCents: 400,
      stock: 4,
      description: "De invierno",
    },
  });
  await act(async () => resolveRun(true));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Producto vuelto a publicar.",
  );
});

test.each(["es", "fr", "eu", "en"])(
  "new producer panel and product management labels are translated in %s",
  (language) => {
    setLanguage(language as Language);
    const keys = [
      "Agotados",
      "Retirados",
      "Retirado",
      "Próximas recogidas",
      "Preparación de recogidas",
      "Recogida en curso",
      "Por franja",
      "Lista completa",
      "No hay recogidas pendientes.",
      "No hay productos en este estado.",
      "Filtrar productos",
      "Entrega confirmada.",
      "Reserva cancelada. Las existencias han sido devueltas.",
      "Volver a publicar",
      "Producto vuelto a publicar.",
    ];
    for (const key of keys) {
      const value = t(key);
      expect(value).toBeTruthy();
      if (language !== "es") expect(value).not.toBe(key);
    }
  },
);
