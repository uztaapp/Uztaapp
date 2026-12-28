import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminProducerProfile, AdminProducerV2Page } from "../../lib/admin";
import { AdminProducersPanel } from "./admin-producers";

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    to,
    search,
    className,
  }: {
    children: ReactNode;
    to: string;
    search?: Record<string, string>;
    className?: string;
  }) => (
    <a href={search?.seccion ? `${to}?seccion=${search.seccion}` : to} className={className}>
      {children}
    </a>
  ),
}));

const fetchListMock = vi.fn();
const fetchProfileMock = vi.fn();
const setActiveMock = vi.fn();

vi.mock("../../lib/admin", async () => {
  const actual =
    await vi.importActual<typeof import("../../lib/admin")>("../../lib/admin");
  return {
    ...actual,
    fetchAdminProducersV2: (opts: unknown) => fetchListMock(opts),
    fetchAdminProducerProfile: (id: string, days?: number) => fetchProfileMock(id, days),
    setAdminProducerActive: (id: string, active: boolean, reason: string) =>
      setActiveMock(id, active, reason),
  };
});

const producerId = "40000000-0000-4000-8000-000000000011";

function buildList(overrides: Partial<AdminProducerV2Page> = {}): AdminProducerV2Page {
  return {
    items: [
      {
        id: producerId,
        owner_id: "40000000-0000-4000-8000-000000000002",
        name: "Huerta Etxeberria",
        location: "Donostia",
        ecological: true,
        active: true,
        seller_type: "professional",
        created_at: "2026-12-01T10:00:00Z",
        is_example: false,
        has_application: true,
        application_status: "approved",
        is_legacy: false,
        products_active: 2,
        products_total: 3,
        orders_pending: 1,
        orders_completed: 4,
        orders_cancelled: 0,
        orders_total: 5,
        gross_cents: 6450,
        rating_avg: 4.5,
        rating_count: 2,
      },
      {
        id: "40000000-0000-4000-8000-000000000012",
        owner_id: "40000000-0000-4000-8000-000000000003",
        name: "Manzanas Casero",
        location: "Tolosa",
        ecological: false,
        active: false,
        seller_type: "private",
        created_at: "2026-11-20T08:00:00Z",
        is_example: false,
        has_application: true,
        application_status: "approved",
        is_legacy: false,
        products_active: 0,
        products_total: 0,
        orders_pending: 0,
        orders_completed: 0,
        orders_cancelled: 0,
        orders_total: 0,
        gross_cents: 0,
        rating_avg: null,
        rating_count: 0,
      },
    ],
    total: 3,
    limit: 25,
    offset: 0,
    has_more: true,
    examples_included: false,
    detected_examples: 1,
    sales_available: true,
    reviews_available: true,
    ...overrides,
  };
}

function buildProfile(overrides: Partial<AdminProducerProfile> = {}): AdminProducerProfile {
  return {
    id: producerId,
    owner_id: "40000000-0000-4000-8000-000000000002",
    name: "Huerta Etxeberria",
    location: "Donostia",
    description: "Verdura local de temporada.",
    ecological: true,
    active: true,
    seller_type: "professional",
    eusko_notes: true,
    eusko_digital: false,
    opening_hours: [],
    created_at: "2026-12-01T10:00:00Z",
    application: {
      id: "app-1",
      status: "approved",
      legacy: false,
      decided_at: "2026-11-30T12:00:00Z",
      reason: "",
    },
    period_days: 90,
    products: {
      active: 2,
      available_in_stock: 1,
      upcoming: 0,
      sold_out_active: 1,
      hidden: 1,
      total: 3,
      items: [
        {
          id: "pr-1",
          name: "Tomate feo",
          category: "Verduras",
          price_cents: 400,
          unit: "kg",
          stock_units: 12,
          availability: "available",
          active: true,
          created_at: "2026-12-05T09:00:00Z",
        },
      ],
    },
    orders: {
      pending: 1,
      completed: 4,
      cancelled: 0,
      overdue_pending: 1,
      upcoming_pending: 0,
      total: 5,
      items: [
        {
          id: "ord-11111111-1111",
          status: "Pendiente",
          total_cents: 1200,
          pickup_starts_at: "2026-12-20T09:00:00Z",
          pickup_ends_at: "2026-12-20T11:00:00Z",
          payment_preference: "EUR",
          created_at: "2026-12-19T12:00:00Z",
          cancelled_at: null,
        },
      ],
    },
    pickups: {
      active_manual_upcoming: 1,
      active_generated_upcoming: 2,
      generated_slots_supported: true,
      items: [
        {
          id: "ord-11111111-1111",
          total_cents: 1200,
          pickup_starts_at: "2026-12-20T09:00:00Z",
          pickup_ends_at: "2026-12-20T11:00:00Z",
          overdue: true,
        },
      ],
    },
    revenue: {
      available: true,
      gross_cents_all: 6450,
      sales_count_all: 4,
      voided_count_all: 0,
      series: [
        { day: "2026-12-26", gross_cents: 2450, sales_count: 1 },
        { day: "2026-12-27", gross_cents: 4000, sales_count: 3 },
      ],
    },
    reviews: {
      available: true,
      average: 4.5,
      total: 2,
      distribution: { s1: 0, s2: 0, s3: 0, s4: 1, s5: 1 },
      items: [
        {
          id: "rv-1",
          order_id: "ord-1",
          rating: 5,
          comment: "Calidad excelente",
          comment_hidden: false,
          created_at: "2026-12-26T15:00:00Z",
        },
      ],
    },
    recent_activity: [
      {
        kind: "product_added",
        entity_id: "pr-1",
        title: "Tomate feo",
        amount_cents: 400,
        rating: null,
        occurred_at: "2026-12-05T09:00:00Z",
      },
    ],
    ...overrides,
  };
}

describe("AdminProducersPanel (Block 2 Directory & Profile)", () => {
  beforeEach(() => {
    fetchListMock.mockReset();
    fetchProfileMock.mockReset();
    setActiveMock.mockReset();
  });
  afterEach(() => {
    cleanup();
  });

  it("renders enriched directory table, example exclusion notice, and sends quick filters/search/toggle", async () => {
    fetchListMock.mockResolvedValue(buildList());

    render(<AdminProducersPanel />);

    await waitFor(() => {
      expect(screen.getByRole("table")).toBeInTheDocument();
    });
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Huerta Etxeberria")).toBeInTheDocument();
    expect(table.getByText(/Donostia · Ecológico/)).toBeInTheDocument();
    expect(table.getByText(/64,50\s€/)).toBeInTheDocument();
    expect(table.getByText("4.5 (2)")).toBeInTheDocument();
    expect(table.getByText("Manzanas Casero")).toBeInTheDocument();
    expect(table.getByText("Pausado")).toBeInTheDocument();
    expect(screen.getByText(/Excluidos del listado y métricas: 1/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Ecológicos" }));
    await waitFor(() =>
      expect(fetchListMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ ecological: true, includeExamples: false, offset: 0 }),
      ),
    );

    fireEvent.change(screen.getByLabelText("Buscar por nombre o localidad"), {
      target: { value: "Tolosa" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    await waitFor(() =>
      expect(fetchListMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ query: "Tolosa", ecological: true }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Sin productores de ejemplo" }));
    await waitFor(() =>
      expect(fetchListMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ includeExamples: true, offset: 0 }),
      ),
    );

    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() =>
      expect(fetchListMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ offset: 25, limit: 25 }),
      ),
    );
  });

  it("opens full producer profile, navigates across tabs, shows zero-review state, and pauses with reason", async () => {
    fetchListMock.mockResolvedValue(buildList());
    fetchProfileMock.mockResolvedValue(buildProfile());
    setActiveMock.mockResolvedValue({
      producer_id: producerId,
      previous_active: true,
      active: false,
      pending_orders_untouched: 1,
    });

    render(<AdminProducersPanel />);

    await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
    const table = within(screen.getByRole("table"));
    fireEvent.click(table.getAllByRole("button", { name: "Ver ficha" })[0]);

    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Huerta Etxeberria" })).toBeInTheDocument(),
    );
    expect(
      screen.getByText(/Pausar un productor mediante active = false no equivale a revocar/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Aprobación / Revocación" }),
    ).toHaveAttribute("href", "/admin?seccion=solicitudes");

    // Cross-navigation across tabs
    fireEvent.click(screen.getByRole("tab", { name: /Productos/ }));
    expect(screen.getByText("Tomate feo")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver todos en Productos" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Pedidos/ }));
    expect(
      screen.getByRole("link", { name: "Ver todos en Pedidos" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Recogidas/ }));
    expect(screen.getByText("Vencida")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Abrir agenda de recogidas" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Reseñas/ }));
    expect(screen.getByText("Calidad excelente")).toBeInTheDocument();

    // Pause with mandatory reason
    fireEvent.click(screen.getByRole("button", { name: "Pausar visibilidad" }));
    fireEvent.change(screen.getByLabelText(/Motivo obligatorio/), {
      target: { value: "Revisión de catálogo" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pausa" }));

    await waitFor(() =>
      expect(setActiveMock).toHaveBeenCalledWith(producerId, false, "Revisión de catálogo"),
    );
    await waitFor(() =>
      expect(screen.getByText(/Productor pausado y auditado/)).toBeInTheDocument(),
    );
  });

  it("shows honest empty state when a producer has no reviews", async () => {
    fetchProfileMock.mockResolvedValue(
      buildProfile({
        reviews: {
          available: true,
          average: null,
          total: 0,
          distribution: { s1: 0, s2: 0, s3: 0, s4: 0, s5: 0 },
          items: [],
        },
        revenue: {
          available: true,
          gross_cents_all: 0,
          sales_count_all: 0,
          voided_count_all: 0,
          series: [{ day: "2026-12-27", gross_cents: 0, sales_count: 0 }],
        },
      }),
    );

    render(<AdminProducersPanel initialProducerId={producerId} />);

    await waitFor(() =>
      expect(
        screen.getByText("Este productor todavía no tiene reseñas."),
      ).toBeInTheDocument(),
    );
    expect(fetchListMock).not.toHaveBeenCalled();
    expect(
      screen.getByText(/No hay ventas completadas suficientes/),
    ).toBeInTheDocument();
  });
});
