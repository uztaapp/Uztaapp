import React from "react";
import { test, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { Pedidos } from "./pedidos";
import { AppContext, type AppContextValue } from "../app-context";
import { emptyCloudData } from "../lib/cloud-data";
import { setLanguage, t, type Language } from "../lib/language";
import type { Order } from "../lib/local-model";
import config from "../../config/uzta-cloud.public.json";

const mocks = vi.hoisted(() => ({
  search: { pedido: "order" } as { pedido?: string; vista?: string },
  navigate: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  useSearch: () => mocks.search,
  useNavigate: () => mocks.navigate,
  Link: ({ children, to, search, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));
const ready = config.cancellationsReady;
const approvals = config.producerApprovalsReady;
beforeEach(() => {
  config.cancellationsReady = true;
  config.producerApprovalsReady = false;
  mocks.search = { pedido: "order" };
  mocks.navigate.mockReset();
  setLanguage("es");
  vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  setLanguage("es");
  config.cancellationsReady = ready;
  config.producerApprovalsReady = approvals;
});
function mount(
  startsAt: string,
  status: "Pendiente" | "Completado" | "Cancelado" = "Pendiente",
  extra: Partial<Order> = {},
  options: {
    userId?: string;
    managedFarmId?: string | null;
    orders?: Order[];
    search?: { pedido?: string; vista?: string };
  } = {},
) {
  if (options.search) mocks.search = options.search;
  const data = emptyCloudData();
  data.sessionActive = true;
  data.orders = options.orders ?? [
    {
      id: "order",
      farmId: "seller",
      farmName: "Tienda aislada",
      customerId: "buyer",
      createdAt: "2026-10-01T10:00:00Z",
      pickup: {
        id: "slot",
        date: "2026-10-25",
        start: "02:30",
        end: "03:30",
        startsAt,
      },
      message: "",
      status,
      example: false,
      lines: [
        {
          productId: "p",
          name: "Huevos",
          priceCents: 199,
          unit: "docena",
          quantity: 2,
          crop: [0, 0, 0, 0],
        },
      ],
      ...extra,
    },
  ];
  return render(
    <AppContext.Provider
      value={
        {
          data,
          userId: options.userId ?? "buyer",
          managedFarmId: options.managedFarmId ?? null,
          mode: "cloud",
          busy: false,
          run: vi.fn(),
          refresh: vi.fn(),
          storageError: "",
        } as unknown as AppContextValue
      }
    >
      <Pedidos />
    </AppContext.Provider>,
  );
}
test("autumn clock-change reservation uses its original UTC instant without crashing", () => {
  vi.setSystemTime(new Date("2026-10-25T00:00:00Z"));
  mount("2026-10-25T00:30:00Z");
  expect(
    screen.getByRole("button", { name: "Cancelar reserva" }),
  ).toBeEnabled();
});
test("the second repeated 02:30 remains cancellable until its own UTC start", () => {
  vi.setSystemTime(new Date("2026-10-25T00:45:00Z"));
  mount("2026-10-25T01:30:00Z");
  expect(
    screen.getByRole("button", { name: "Cancelar reserva" }),
  ).toBeEnabled();
});
test("buyer cancellation closes at the exact start without throwing on repeated hours", () => {
  vi.setSystemTime(new Date("2026-10-25T00:30:00Z"));
  mount("2026-10-25T00:30:00Z");
  expect(
    screen.getByRole("button", { name: "Cancelar reserva" }),
  ).toBeDisabled();
  expect(
    screen.getByText(
      "El plazo para cancelar esta reserva ya ha pasado porque la franja de recogida ha comenzado.",
    ),
  ).toBeInTheDocument();
});
test("cancelled reservations keep their detail but no second cancellation action", () => {
  vi.setSystemTime(new Date("2026-10-24T00:00:00Z"));
  mount("2026-10-25T00:30:00Z", "Cancelado");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Cancelar reserva" })).toBeNull();
});

test("shows historical unit price alongside quantity and subtotal in order detail", () => {
  vi.setSystemTime(new Date("2026-10-24T00:00:00Z"));
  mount("2026-10-25T00:30:00Z");
  const dialog = screen.getByRole("dialog");
  expect(within(dialog).getByText(/2 docena × 1,99\s*€/)).toBeInTheDocument();
  expect(within(dialog).getAllByText(/3,98\s*€/).length).toBeGreaterThanOrEqual(1);
});

test("displays cancellation timestamp and actor when available without inventing missing history", () => {
  vi.setSystemTime(new Date("2026-10-24T00:00:00Z"));
  const view = mount("2026-10-25T00:30:00Z", "Cancelado", {
    cancelledAt: "2026-10-23T14:30:00Z",
    cancelledBy: "buyer",
  });
  expect(screen.getByText("Cancelada por ti")).toBeInTheDocument();
  expect(screen.getByText(/Cancelada el/)).toBeInTheDocument();

  view.unmount();
  mount("2026-10-25T00:30:00Z", "Cancelado", {
    cancelledAt: "2026-10-23T14:30:00Z",
    cancelledBy: "seller-owner",
  });
  expect(screen.getByText("Cancelada por el vendedor")).toBeInTheDocument();

  cleanup();
  mount("2026-10-25T00:30:00Z", "Cancelado", {
    cancelledAt: undefined,
    cancelledBy: undefined,
  });
  expect(screen.queryByText(/Cancelada el/)).toBeNull();
  expect(screen.queryByText(/Cancelada por/)).toBeNull();
});

test("syncs tab dynamically with ?vista=productor and blocks opening orders outside the active tab", () => {
  vi.setSystemTime(new Date("2026-10-24T00:00:00Z"));
  const buyerOrder: Order = {
    id: "buyer-order-1",
    farmId: "other-farm",
    farmName: "Otra finca",
    customerId: "owner",
    createdAt: "2026-10-01T10:00:00Z",
    pickup: { id: "s1", date: "2026-10-28", start: "09:00", end: "10:00" },
    message: "",
    status: "Pendiente",
    example: false,
    lines: [
      {
        productId: "p1",
        name: "Tomates",
        priceCents: 200,
        unit: "kg",
        quantity: 1,
        crop: [0, 0, 0, 0],
      },
    ],
  };
  const sellerOrder: Order = {
    id: "seller-order-2",
    farmId: "my-farm",
    farmName: "Mi finca",
    customerId: "someone-else",
    createdAt: "2026-10-02T10:00:00Z",
    pickup: { id: "s2", date: "2026-10-27", start: "10:00", end: "11:00" },
    message: "",
    status: "Pendiente",
    example: false,
    lines: [
      {
        productId: "p2",
        name: "Queso",
        priceCents: 500,
        unit: "unidad",
        quantity: 1,
        crop: [0, 0, 0, 0],
      },
    ],
  };
  const view = mount("2026-10-25T00:30:00Z", "Pendiente", {}, {
    userId: "owner",
    managedFarmId: "my-farm",
    orders: [buyerOrder, sellerOrder],
    search: { pedido: "seller-order-2" },
  });
  // Seller order cannot open in Compras tab
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(
    screen.getByText(
      "Esta reserva no está disponible para tu cuenta. Actualiza los pedidos si acabas de reservar.",
    ),
  ).toBeInTheDocument();

  // Switching URL search to vista=productor syncs the tab and allows opening sellerOrder
  mocks.search = { pedido: "seller-order-2", vista: "productor" };
  const data = emptyCloudData();
  data.sessionActive = true;
  data.orders = [buyerOrder, sellerOrder];
  view.rerender(
    <AppContext.Provider
      value={
        {
          data,
          userId: "owner",
          managedFarmId: "my-farm",
          mode: "cloud",
          busy: false,
          run: vi.fn(),
          refresh: vi.fn(),
          storageError: "",
        } as unknown as AppContextValue
      }
    >
      <Pedidos />
    </AppContext.Provider>,
  );
  expect(screen.getByRole("tab", { name: "Como productor" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

test("filters orders by status and reservation code and sorts producer orders by pickup slot", () => {
  vi.setSystemTime(new Date("2026-10-24T00:00:00Z"));
  const orders: Order[] = [
    {
      id: "aaaa1111-0000-4000-8000-000000000001",
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "c1",
      createdAt: "2026-10-03T10:00:00Z",
      pickup: {
        id: "s1",
        date: "2026-10-29",
        start: "16:00",
        end: "17:00",
        startsAt: "2026-10-29T15:00:00Z",
      },
      message: "Tarde",
      status: "Pendiente",
      example: false,
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          priceCents: 200,
          unit: "kg",
          quantity: 1,
          crop: [0, 0, 0, 0],
        },
      ],
    },
    {
      id: "bbbb2222-0000-4000-8000-000000000002",
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "c2",
      createdAt: "2026-10-01T10:00:00Z",
      pickup: {
        id: "s2",
        date: "2026-10-26",
        start: "09:00",
        end: "10:00",
        startsAt: "2026-10-26T08:00:00Z",
      },
      message: "Temprano",
      status: "Completado",
      example: false,
      lines: [
        {
          productId: "p2",
          name: "Miel",
          priceCents: 600,
          unit: "unidad",
          quantity: 1,
          crop: [0, 0, 0, 0],
        },
      ],
    },
  ];
  mount("2026-10-25T00:30:00Z", "Pendiente", {}, {
    userId: "owner",
    managedFarmId: "my-farm",
    orders,
    search: { vista: "productor" },
  });

  // Sort by pickup date and time slot puts BBBB2222 (Oct 26) before AAAA1111 (Oct 29)
  fireEvent.change(screen.getByLabelText("Ordenar por"), {
    target: { value: "pickup" },
  });
  const cards = screen.getAllByRole("button").filter((b) =>
    b.classList.contains("order-card"),
  );
  expect(cards[0]).toHaveTextContent("BBBB2222");
  expect(cards[1]).toHaveTextContent("AAAA1111");

  // Status filter
  fireEvent.click(screen.getByRole("button", { name: "Completados" }));
  expect(screen.getByText(/BBBB2222/)).toBeInTheDocument();
  expect(screen.queryByText(/AAAA1111/)).toBeNull();

  // Search by code with no matches shows clear filters
  fireEvent.change(
    screen.getByLabelText("Buscar por código de reserva"),
    { target: { value: "#ZZZZ" } },
  );
  expect(
    screen.getByText("No hay pedidos que coincidan con los filtros."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Limpiar filtros" }));
  expect(screen.getByText(/AAAA1111/)).toBeInTheDocument();
  expect(screen.getByText(/BBBB2222/)).toBeInTheDocument();

  // Search with leading # matches
  fireEvent.change(
    screen.getByLabelText("Buscar por código de reserva"),
    { target: { value: "#aaaa1111" } },
  );
  expect(screen.getByText(/AAAA1111/)).toBeInTheDocument();
  expect(screen.queryByText(/BBBB2222/)).toBeNull();
});

test.each(["es", "fr", "eu", "en"])(
  "orders filters, cancellation info, deadline note, and P0001 error messages are translated in %s",
  (language) => {
    setLanguage(language as Language);
    const keys = [
      "Filtrar por estado",
      "Buscar por código de reserva",
      "Ordenar por",
      "Más recientes",
      "Fecha y franja de recogida",
      "No hay pedidos que coincidan con los filtros.",
      "Limpiar filtros",
      "Cancelada el",
      "Cancelada por ti",
      "Cancelada por el comprador",
      "Cancelada por el vendedor",
      "El plazo para cancelar esta reserva ya ha pasado porque la franja de recogida ha comenzado.",
      "El plazo para cancelar esta reserva ya ha pasado.",
      "Esta reserva ya está completada y no se puede cancelar.",
      "Esta reserva está cancelada y no se puede completar.",
      "La franja de recogida ya no está disponible o ha pasado.",
      "Stock insuficiente o producto no disponible.",
      "Eusko no aceptado por este vendedor.",
    ];
    for (const key of keys) {
      const value = t(key);
      expect(value).toBeTruthy();
      if (language !== "es") expect(value).not.toBe(key);
    }
  },
);

test("producer Por franja view groups pending pickups, excludes cancelled orders, and hides buyer ids", () => {
  vi.setSystemTime(new Date("2026-10-26T08:30:00Z"));
  const orders: Order[] = [
    {
      id: "aaaa1111-0000-4000-8000-000000000001",
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "private-buyer-id-123",
      createdAt: "2026-10-24T10:00:00Z",
      pickup: {
        id: "s1",
        date: "2026-10-26",
        start: "09:00",
        end: "10:00",
        startsAt: "2026-10-26T08:00:00Z",
      },
      message: "Sin bolsa",
      status: "Pendiente",
      example: false,
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          priceCents: 300,
          unit: "kg",
          quantity: 2,
          crop: [0, 0, 0, 0],
        },
      ],
    },
    {
      id: "bbbb2222-0000-4000-8000-000000000002",
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "private-buyer-id-456",
      createdAt: "2026-10-24T11:00:00Z",
      pickup: {
        id: "s1",
        date: "2026-10-26",
        start: "09:00",
        end: "10:00",
        startsAt: "2026-10-26T08:00:00Z",
      },
      message: "Cancelado por imprevisto",
      status: "Cancelado",
      example: false,
      lines: [
        {
          productId: "p2",
          name: "Miel",
          priceCents: 600,
          unit: "unidad",
          quantity: 1,
          crop: [0, 0, 0, 0],
        },
      ],
    },
  ];
  mount(
    "2026-10-26T08:00:00Z",
    "Pendiente",
    {},
    {
      userId: "owner",
      managedFarmId: "my-farm",
      orders,
      search: { vista: "productor" },
    },
  );
  // Flat list shows product quantities and hides buyer UUID
  expect(screen.getByText("2 kg Tomates")).toBeInTheDocument();
  expect(screen.queryByText(/private-buyer-id-123/)).toBeNull();

  // Switch to Por franja pickup preparation view
  fireEvent.click(screen.getByRole("button", { name: "Por franja" }));
  expect(screen.getByText("Recogida en curso")).toBeInTheDocument();
  expect(screen.getByText("#AAAA1111")).toBeInTheDocument();
  expect(screen.getByText("2 kg Tomates")).toBeInTheDocument();
  expect(screen.getByText("Sin bolsa")).toBeInTheDocument();
  expect(screen.queryByText("#BBBB2222")).toBeNull();
  expect(screen.queryByText("Cancelado por imprevisto")).toBeNull();
  expect(screen.queryByText(/private-buyer-id-/)).toBeNull();
});

test("producer delivery confirmation prevents double clicks and shows clear feedback", async () => {
  vi.setSystemTime(new Date("2026-10-25T00:00:00Z"));
  let resolveRun: (value: boolean) => void = () => {};
  const run = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        resolveRun = resolve;
      }),
  );
  const orderId = "aaaa1111-0000-4000-8000-000000000001";
  mocks.search = { pedido: orderId, vista: "productor" };
  const data = emptyCloudData();
  data.sessionActive = true;
  data.orders = [
    {
      id: orderId,
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "buyer-1",
      createdAt: "2026-10-24T10:00:00Z",
      pickup: {
        id: "s1",
        date: "2026-10-26",
        start: "09:00",
        end: "10:00",
        startsAt: "2026-10-26T08:00:00Z",
      },
      message: "",
      status: "Pendiente",
      example: false,
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          priceCents: 300,
          unit: "kg",
          quantity: 1,
          crop: [0, 0, 0, 0],
        },
      ],
    },
  ];
  render(
    <AppContext.Provider
      value={
        {
          data,
          userId: "owner",
          managedFarmId: "my-farm",
          mode: "cloud",
          busy: false,
          run,
          refresh: vi.fn(),
          storageError: "",
        } as unknown as AppContextValue
      }
    >
      <Pedidos />
    </AppContext.Provider>,
  );

  fireEvent.change(screen.getByLabelText("Código de reserva del comprador"), {
    target: { value: "AAAA1111" },
  });
  const confirm = screen.getByRole("button", { name: "Confirmar entrega" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith({ type: "complete", id: orderId });
  resolveRun(true);
  expect(await screen.findByText("Entrega confirmada.")).toBeInTheDocument();
});

test("producer list view uses reservationCode as heading without duplication and renders multi-product lines for pending and cancelled orders", () => {
  vi.setSystemTime(new Date("2026-10-24T00:00:00Z"));
  const orders: Order[] = [
    {
      id: "cccc3333-0000-4000-8000-000000000003",
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "c1",
      createdAt: "2026-10-24T10:00:00Z",
      pickup: {
        id: "s1",
        date: "2026-10-28",
        start: "10:00",
        end: "11:00",
        startsAt: "2026-10-28T09:00:00Z",
      },
      message: "Llevaré caja",
      status: "Pendiente",
      example: false,
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          priceCents: 300,
          unit: "kg",
          quantity: 2,
          crop: [0, 0, 0, 0],
        },
        {
          productId: "p2",
          name: "Huevos",
          priceCents: 400,
          unit: "docena",
          quantity: 1,
          crop: [0, 0, 0, 0],
        },
      ],
    },
    {
      id: "dddd4444-0000-4000-8000-000000000004",
      farmId: "my-farm",
      farmName: "Mi finca",
      customerId: "c2",
      createdAt: "2026-10-24T09:00:00Z",
      pickup: {
        id: "s2",
        date: "2026-10-29",
        start: "11:00",
        end: "12:00",
        startsAt: "2026-10-29T10:00:00Z",
      },
      message: "",
      status: "Cancelado",
      example: false,
      lines: [
        {
          productId: "p3",
          name: "Miel",
          priceCents: 600,
          unit: "unidad",
          quantity: 1,
          crop: [0, 0, 0, 0],
        },
      ],
    },
  ];
  mount("2026-10-28T09:00:00Z", "Pendiente", {}, {
    userId: "owner",
    managedFarmId: "my-farm",
    orders,
    search: { vista: "productor" },
  });

  const cards = screen
    .getAllByRole("button")
    .filter((b) => b.classList.contains("order-card"));
  expect(cards).toHaveLength(2);

  // Heading shows reservation code instead of producer's own farm name, with no duplicate reference line.
  expect(within(cards[0]).getByRole("heading", { level: 2 })).toHaveTextContent(
    "#CCCC3333",
  );
  expect(within(cards[0]).queryByText(/Número de reserva/)).toBeNull();
  expect(within(cards[0]).queryByText("Mi finca")).toBeNull();
  expect(within(cards[0]).getByText("2 kg Tomates")).toBeInTheDocument();
  expect(within(cards[0]).getByText("1 docena Huevos")).toBeInTheDocument();
  expect(within(cards[0]).getByText("Llevaré caja")).toBeInTheDocument();
  expect(within(cards[0]).getByText("Pendiente")).toBeInTheDocument();

  expect(within(cards[1]).getByRole("heading", { level: 2 })).toHaveTextContent(
    "#DDDD4444",
  );
  expect(within(cards[1]).queryByText(/Número de reserva/)).toBeNull();
  expect(within(cards[1]).getByText("1 unidad Miel")).toBeInTheDocument();
  expect(within(cards[1]).getByText("Cancelado")).toBeInTheDocument();
});
