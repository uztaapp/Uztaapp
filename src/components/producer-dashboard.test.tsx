import React from "react";
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { ProducerDashboard } from "./producer-dashboard";
import { AppContext, type AppContextValue } from "../app-context";
import { setLanguage, t } from "../lib/language";
import { producerActivityLabels } from "../lib/producer-activity-labels";
import { seedStore } from "../lib/local-model";
vi.mock("./notification-bell", () => ({
  NotificationBell: () => <button aria-label="Notificaciones" />,
}));
vi.mock("../pages/gestion", () => ({
  Gestion: ({ section, create }: any) => (
    <p>
      {section}:{String(create)}
    </p>
  ),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, ...props }: any) => (
    <a
      href={to + (search ? "?" + new URLSearchParams(search).toString() : "")}
      {...props}
    >
      {children}
    </a>
  ),
}));
afterEach(() => {
  cleanup();
  setLanguage("es");
});
function mount(
  owner: string | null,
  empty = false,
  update = (_data: ReturnType<typeof seedStore>) => {},
  section = "panel",
) {
  const data = seedStore();
  data.producerAccess = {
    approved: !!owner,
    admin: false,
    status: owner ? "approved" : null,
  };
  if (empty) {
    data.products = [];
    data.orders = [];
  }
  update(data);
  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: owner,
          mode: "cloud",
          busy: false,
        } as unknown as AppContextValue
      }
    >
      <ProducerDashboard section={section} />
    </AppContext.Provider>,
  );
}
test("buyers cannot see producer tools", () => {
  mount(null);
  expect(screen.queryByText("Gestión rápida")).toBeNull();
});
test("empty stores show honest empty states", () => {
  mount("urki", true);
  expect(
    screen.getByText("Todo al día. No tienes tareas pendientes."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: /Productos activos/ }),
  ).toHaveTextContent("0");
});
test("seller actions retain existing destinations", () => {
  mount("urki");
  expect(
    screen.getAllByRole("link", { name: /Añadir producto/ })[0],
  ).toHaveAttribute("href", "/perfil?apartado=nuevo");
  expect(screen.getByText("Productos activos")).toBeInTheDocument();
});

test("adding a product on a touch device navigates without opening a camera picker", () => {
  const preventNavigation = (event: Event) => event.preventDefault();
  document.addEventListener("click", preventNavigation);
  const matchMedia = window.matchMedia;
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
  const picker = vi
    .spyOn(HTMLInputElement.prototype, "click")
    .mockImplementation(() => {});
  try {
    mount("urki");
    for (const link of screen.getAllByRole("link", {
      name: /Añadir producto/,
    })) {
      fireEvent.click(link);
      expect(link).toHaveAttribute("href", "/perfil?apartado=nuevo");
    }
    expect(picker).not.toHaveBeenCalled();
    expect(document.querySelector("input[capture]")).toBeNull();
  } finally {
    document.removeEventListener("click", preventNavigation);
    picker.mockRestore();
    window.matchMedia = matchMedia;
  }
});

test("real activity counters are scoped to the managed farm and exclude example orders", () => {
  mount("urki", true, (data) => {
    const base = seedStore();
    data.products = [
      { ...base.products[0], farmId: "urki", stock: 0 },
      { ...base.products[0], id: "other", farmId: "another", active: true },
    ];
    const order = { ...base.orders[0], farmId: "urki", example: false };
    data.orders = [
      { ...order, id: "pending", status: "Pendiente" },
      { ...order, id: "completed", status: "Completado" },
      { ...order, id: "cancelled", status: "Cancelado" },
      { ...order, id: "example", status: "Completado", example: true },
      { ...order, id: "other-order", farmId: "another", status: "Pendiente" },
    ];
  });
  expect(
    screen.getByRole("link", { name: /Productos activos/ }),
  ).toHaveTextContent("1");
  expect(
    screen.getByRole("link", { name: /Reservas pendientes/ }),
  ).toHaveTextContent("1");
  expect(
    screen.getByRole("link", { name: /Entregas realizadas/ }),
  ).toHaveTextContent("1");
  expect(
    screen.getByRole("link", { name: /Producto agotado/ }),
  ).toHaveAttribute("href", "/perfil?apartado=productos");
  expect(
    screen.getByRole("link", { name: /Reponer producto/ }),
  ).toHaveAttribute("href", "/perfil?apartado=productos");
});

test("markets section and metric are hidden from producer dashboard", () => {
  mount("urki", true);
  expect(
    screen.queryByRole("link", { name: /Próximos mercados confirmados/ }),
  ).toBeNull();
  expect(screen.queryByRole("link", { name: /Mis mercados/ })).toBeNull();
  expect(screen.queryByRole("link", { name: /Añadir mercado/ })).toBeNull();
});

test("all tasks remain accessible through Show all", () => {
  mount("urki", true, (data) => {
    const order = seedStore().orders[0];
    data.orders = Array.from({ length: 7 }, (_, i) => ({
      ...order,
      id: "task" + i,
      farmId: "urki",
      example: false,
      status: "Pendiente",
    }));
  });
  expect(
    screen.getAllByRole("link", {
      name: /Gestionar reserva|Confirmar entrega/,
    }),
  ).toHaveLength(5);
  fireEvent.click(screen.getByRole("button", { name: "Ver todas" }));
  expect(
    screen.getAllByRole("link", {
      name: /Gestionar reserva|Confirmar entrega/,
    }),
  ).toHaveLength(7);
});

test("existing product creation form is reused outside activity home", () => {
  mount("urki", false, () => {}, "nuevo");
  expect(screen.getByText("productos:true")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Mi actividad" })).toBeNull();
});

test("activity labels available in all four existing languages", () => {
  for (const lang of ["es", "fr", "en", "eu"] as const) {
    setLanguage(lang);
    for (const key of Object.keys(producerActivityLabels)) {
      expect(t(key).length).toBeGreaterThan(0);
      if (lang !== "es") expect(t(key)).not.toBe(key);
    }
  }
});

test("pickup preparation groups exclude cancelled orders and never expose buyer email or internal id", () => {
  mount("urki", true, (data) => {
    const base = seedStore();
    data.products = [
      { ...base.products[0], id: "p1", farmId: "urki", stock: 5, active: true, availability: "available" },
      { ...base.products[0], id: "p2", farmId: "urki", stock: 0, active: true, availability: "sold_out" },
    ];
    const order = { ...base.orders[0], farmId: "urki", example: false };
    data.orders = [
      {
        ...order,
        id: "aaaa1111-0000-4000-8000-000000000001",
        customerId: "secret-buyer-uuid-999",
        status: "Pendiente",
        message: "Sin bolsa",
        pickup: {
          id: "slot-1",
          date: "2026-12-28",
          start: "10:00",
          end: "11:00",
          startsAt: "2026-12-28T09:00:00Z",
        },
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
        ...order,
        id: "bbbb2222-0000-4000-8000-000000000002",
        customerId: "secret-cancelled-uuid",
        status: "Cancelado",
        message: "Pedido cancelado",
        pickup: {
          id: "slot-1",
          date: "2026-12-28",
          start: "10:00",
          end: "11:00",
          startsAt: "2026-12-28T09:00:00Z",
        },
      },
    ];
  });
  expect(screen.getByRole("link", { name: /Disponibles/ })).toHaveTextContent("1");
  expect(screen.getByRole("link", { name: /Agotados/ })).toHaveTextContent("1");
  expect(screen.getByRole("link", { name: /Próximas recogidas/ })).toHaveTextContent("1");
  const section = screen.getByRole("region", { name: "Preparación de recogidas" });
  expect(section).toHaveTextContent("#AAAA1111");
  expect(section).toHaveTextContent("2 kg Tomates");
  expect(section).toHaveTextContent("Sin bolsa");
  expect(section).not.toHaveTextContent("BBBB2222");
  expect(section).not.toHaveTextContent("Pedido cancelado");
  expect(section).not.toHaveTextContent("secret-buyer-uuid-999");
  expect(section).not.toHaveTextContent(/@/);
});
