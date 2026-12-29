import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminDashboard } from "../../lib/admin";
import { AdminOverviewPanel } from "./admin-overview";
import { AdminShell } from "./admin-shell";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
    className,
    "aria-current": ariaCurrent,
  }: {
    children: ReactNode;
    to: string;
    search?: Record<string, string>;
    className?: string;
    "aria-current"?: "page";
  }) => (
    <a
      href={search?.seccion ? `${to}?seccion=${search.seccion}` : to}
      className={className}
      aria-current={ariaCurrent}
    >
      {children}
    </a>
  ),
}));

const fetchAdminDashboardMock = vi.fn();

vi.mock("../../lib/admin", async () => {
  const actual =
    await vi.importActual<typeof import("../../lib/admin")>("../../lib/admin");
  return {
    ...actual,
    fetchAdminDashboard: (opts: unknown) => fetchAdminDashboardMock(opts),
  };
});

function buildDashboard(overrides: Partial<AdminDashboard> = {}): AdminDashboard {
  return {
    generated_at: "2026-12-28T10:00:00Z",
    period_days: 30,
    period_start: "2026-11-29",
    period_end: "2026-12-28",
    examples: {
      included: false,
      detected_producers: 1,
      detected_products: 1,
      detected_orders: 1,
    },
    producers: { available: true, active: 2, inactive: 1, total: 3 },
    applications: {
      available: true,
      pending: 1,
      needs_info: 0,
      oldest_pending_at: "2026-12-20T09:00:00Z",
      schema_v2_present: true,
    },
    products: {
      available: true,
      active: 4,
      inactive: 1,
      available_in_stock: 3,
      upcoming: 0,
      sold_out: 1,
      sold_out_active: 1,
      total: 5,
    },
    orders: {
      available: true,
      pending_all: 2,
      completed_all: 5,
      cancelled_all: 1,
      total_all: 8,
      pending_period: 2,
      completed_period: 3,
      cancelled_period: 1,
      total_period: 6,
      pickups_today: 1,
      pickups_next_7d: 2,
      overdue_pending: 1,
    },
    revenue: {
      available: true,
      source: "uzta_sales",
      gross_cents_period: 4850,
      gross_cents_all: 9100,
      commission_cents_period: 0,
      commission_cents_all: 0,
      sales_count_period: 3,
      sales_count_all: 5,
      voided_count_period: 0,
      rate_bps: 0,
      commercial_reviewed: false,
    },
    reviews: {
      available: true,
      low_recent_count: 0,
      avg_rating_period: 4.5,
      total_all: 4,
    },
    stock_overflow: {
      available: true,
      unresolved: 0,
      unresolved_units: 0,
      total: 0,
    },
    attention: {
      pending_applications: { count: 1, oldest_at: "2026-12-20T09:00:00Z" },
      overdue_pickups: {
        count: 1,
        items: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            producer_id: "22222222-2222-4222-8222-222222222222",
            producer_name: "Huerta Real",
            pickup_ends_at: "2026-12-26T18:00:00Z",
            total_cents: 1200,
          },
        ],
      },
      stock_overflow: { count: 0, units: 0, items: [] },
      low_reviews: { count: 0, items: [] },
      paused_producers_with_pending: { count: 0, items: [] },
      active_producers_without_products: { count: 0, items: [] },
      sold_out_active_products: { count: 0 },
    },
    series: [
      {
        day: "2026-12-26",
        orders_pending: 1,
        orders_completed: 1,
        orders_cancelled: 0,
        orders_total: 2,
        gross_cents: 1850,
      },
      {
        day: "2026-12-27",
        orders_pending: 1,
        orders_completed: 2,
        orders_cancelled: 1,
        orders_total: 4,
        gross_cents: 3000,
      },
    ],
    status_distribution: { pending: 2, completed: 3, cancelled: 1, total: 6 },
    recent_activity: [
      {
        kind: "order_completed",
        entity_id: "ord-1",
        title: "Huerta Real",
        subtitle: "",
        amount_cents: 1850,
        rating: null,
        status: "Completado",
        occurred_at: "2026-12-27T11:30:00Z",
      },
      {
        kind: "producer_joined",
        entity_id: "prod-1",
        title: "Miel de Gipuzkoa",
        subtitle: "Hernani",
        amount_cents: null,
        rating: null,
        status: "Activo",
        occurred_at: "2026-12-26T09:00:00Z",
      },
    ],
    ...overrides,
  };
}

describe("AdminOverviewPanel (Block 1 Control Center)", () => {
  beforeEach(() => {
    fetchAdminDashboardMock.mockReset();
  });
  afterEach(() => {
    cleanup();
  });

  it("renders KPIs, hides zero attention categories, and renders SVG charts + business activity", async () => {
    fetchAdminDashboardMock.mockResolvedValue(buildDashboard());

    render(<AdminOverviewPanel />);

    await waitFor(() => {
      expect(screen.getByText("Resumen de UZTA")).toBeInTheDocument();
    });
    const kpis = within(
      screen.getByRole("region", { name: "Indicadores principales" }),
    );
    expect(kpis.getByText("Ventas completadas de productores")).toBeInTheDocument();
    expect(kpis.getByText("Pedidos completados")).toBeInTheDocument();
    expect(kpis.getByText("Productores activos")).toBeInTheDocument();
    expect(kpis.getByText("Productos publicados")).toBeInTheDocument();
    expect(kpis.getByText(/48,50\s€/)).toBeInTheDocument();
    // Explicit separation between producer sales and UZTA own commission revenue
    expect(
      screen.getByText(/Ingresos propios de UZTA \(comisiones\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Excluidos de las métricas/)).toBeInTheDocument();
    expect(screen.getByText(/Tareas pendientes/)).toBeInTheDocument();
    expect(screen.getByText(/Incidencias que requieren atención/)).toBeInTheDocument();
    expect(screen.getByText(/1 solicitud de productor pendiente/)).toBeInTheDocument();
    expect(screen.getByText(/1 pedido pendiente con recogida vencida/)).toBeInTheDocument();
    // Zero-count attention categories must be hidden.
    expect(screen.queryByText(/desbordamiento de stock/)).not.toBeInTheDocument();
    expect(screen.queryByText(/reseña de 1–2 estrellas/)).not.toBeInTheDocument();
    // Quick links & business activity present.
    expect(screen.getByRole("link", { name: /Consultar productores/ })).toHaveAttribute("href", "/admin?seccion=productores");
    expect(screen.getByRole("link", { name: /Buscar productos/ })).toHaveAttribute("href", "/admin?seccion=productos");
    expect(screen.getByRole("link", { name: /Buscar pedidos/ })).toHaveAttribute("href", "/admin?seccion=pedidos");
    expect(screen.getByRole("link", { name: /Revisar incidencias/ })).toHaveAttribute("href", "/admin?seccion=incidencias");
    expect(screen.getByRole("link", { name: /Ver toda la actividad/ })).toHaveAttribute("href", "/admin?seccion=actividad");
    expect(screen.getByText("Miel de Gipuzkoa")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /evolución diaria de pedidos/i })).toBeInTheDocument();
  });

  it("switches period (7 / 30 / 90) and toggles example data inclusion", async () => {
    fetchAdminDashboardMock.mockResolvedValue(buildDashboard());

    render(<AdminOverviewPanel />);
    await waitFor(() => expect(fetchAdminDashboardMock).toHaveBeenCalledTimes(1));
    expect(fetchAdminDashboardMock).toHaveBeenLastCalledWith({
      days: 30,
      includeExamples: false,
    });

    fireEvent.click(screen.getByRole("button", { name: "7 días" }));
    await waitFor(() =>
      expect(fetchAdminDashboardMock).toHaveBeenLastCalledWith({
        days: 7,
        includeExamples: false,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "90 días" }));
    await waitFor(() =>
      expect(fetchAdminDashboardMock).toHaveBeenLastCalledWith({
        days: 90,
        includeExamples: false,
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Sin datos de ejemplo" }));
    await waitFor(() =>
      expect(fetchAdminDashboardMock).toHaveBeenLastCalledWith({
        days: 90,
        includeExamples: true,
      }),
    );
  });

  it("shows calm all-clear message when no tasks or incidents are pending", async () => {
    fetchAdminDashboardMock.mockResolvedValue(
      buildDashboard({
        attention: {
          pending_applications: { count: 0, oldest_at: null },
          overdue_pickups: { count: 0, items: [] },
          stock_overflow: { count: 0, units: 0, items: [] },
          low_reviews: { count: 0, items: [] },
          paused_producers_with_pending: { count: 0, items: [] },
          active_producers_without_products: { count: 0, items: [] },
          sold_out_active_products: { count: 0 },
        },
        recent_activity: [],
      }),
    );

    render(<AdminOverviewPanel />);
    await waitFor(() => {
      expect(
        screen.getByText(/No hay solicitudes pendientes ni recogidas vencidas/),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(/No hay incidencias de stock ni reseñas bajas/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Todavía no hay actividad comercial registrada/),
    ).toBeInTheDocument();
  });

  it("renders the 4-group, 12-item navigation, header identity, sign-out, collapse, and drawer", () => {
    const onSignOut = vi.fn();
    render(
      <AdminShell section="inicio" onSignOut={onSignOut}>
        <div>Contenido</div>
      </AdminShell>,
    );

    const topbar = within(
      screen.getByRole("banner", { name: "Barra superior de administración" }),
    );
    expect(topbar.getByText("CENTRO DE ADMINISTRACIÓN")).toBeInTheDocument();
    expect(topbar.getByText("Entorno privado")).toBeInTheDocument();
    expect(topbar.getByRole("link", { name: "Mi perfil" })).toHaveAttribute(
      "href",
      "/perfil",
    );
    fireEvent.click(topbar.getByRole("button", { name: "Cerrar sesión" }));
    expect(onSignOut).toHaveBeenCalledTimes(1);

    const sidebar = within(
      screen.getByRole("complementary", { name: "Navegación de administración" }),
    );
    expect(sidebar.getByRole("navigation", { name: "General" })).toBeInTheDocument();
    expect(sidebar.getByRole("navigation", { name: "Gestión" })).toBeInTheDocument();
    expect(sidebar.getByRole("navigation", { name: "Negocio" })).toBeInTheDocument();
    expect(sidebar.getByRole("navigation", { name: "Sistema" })).toBeInTheDocument();

    expect(sidebar.getByRole("link", { name: "Inicio" })).toHaveAttribute(
      "href",
      "/admin?seccion=inicio",
    );
    expect(sidebar.getByRole("link", { name: "Actividad" })).toHaveAttribute(
      "href",
      "/admin?seccion=actividad",
    );
    expect(sidebar.getByRole("link", { name: "Productores" })).toHaveAttribute(
      "href",
      "/admin?seccion=productores",
    );
    expect(sidebar.getByRole("link", { name: "Productos" })).toHaveAttribute(
      "href",
      "/admin?seccion=productos",
    );
    expect(sidebar.getByRole("link", { name: "Pedidos" })).toHaveAttribute(
      "href",
      "/admin?seccion=pedidos",
    );
    expect(sidebar.getByRole("link", { name: "Recogidas" })).toHaveAttribute(
      "href",
      "/admin?seccion=recogidas",
    );
    expect(sidebar.getByRole("link", { name: "Clientes" })).toHaveAttribute(
      "href",
      "/admin?seccion=clientes",
    );
    expect(sidebar.getByRole("link", { name: "Finanzas" })).toHaveAttribute(
      "href",
      "/admin?seccion=finanzas",
    );
    expect(sidebar.getByRole("link", { name: "Informes" })).toHaveAttribute(
      "href",
      "/admin/reports",
    );
    expect(
      sidebar.getByRole("link", { name: "Reseñas e incidencias" }),
    ).toHaveAttribute("href", "/admin?seccion=resenas");
    expect(sidebar.getByRole("link", { name: "Configuración" })).toHaveAttribute(
      "href",
      "/admin?seccion=configuracion",
    );
    expect(sidebar.getByRole("link", { name: "Auditoría" })).toHaveAttribute(
      "href",
      "/admin?seccion=auditoria",
    );

    // Toggle sidebar collapse
    const collapseBtn = screen.getByRole("button", { name: "Contraer barra lateral" });
    fireEvent.click(collapseBtn);
    expect(
      screen.getByRole("button", { name: "Expandir barra lateral" }),
    ).toHaveAttribute("aria-pressed", "true");

    // Open and close mobile/tablet drawer
    fireEvent.click(
      screen.getByRole("button", { name: "Abrir menú de administración" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Menú de administración" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cerrar menú" }));
    expect(
      screen.queryByRole("dialog", { name: "Menú de administración" }),
    ).not.toBeInTheDocument();
  });
});
