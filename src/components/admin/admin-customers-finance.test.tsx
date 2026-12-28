import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AdminCustomerDetail,
  AdminCustomerPage,
  AdminFinanceEntriesPage,
  AdminFinanceOverview,
} from "../../lib/admin";
import { AdminCustomersPanel } from "./admin-customers";
import { AdminFinancePanel } from "./admin-finance";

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
  }) => {
    const qs = search
      ? "?" + new URLSearchParams(search).toString()
      : "";
    return (
      <a href={`${to}${qs}`} className={className}>
        {children}
      </a>
    );
  },
}));

const fetchAdminCustomersMock = vi.fn();
const fetchAdminCustomerDetailMock = vi.fn();
const fetchAdminFinanceOverviewMock = vi.fn();
const fetchAdminFinanceEntriesMock = vi.fn();
const fetchAdminProducerOptionsMock = vi.fn();

vi.mock("../../lib/admin", async () => {
  const actual =
    await vi.importActual<typeof import("../../lib/admin")>("../../lib/admin");
  return {
    ...actual,
    fetchAdminCustomers: (opts: unknown) => fetchAdminCustomersMock(opts),
    fetchAdminCustomerDetail: (id: string, opts: unknown) =>
      fetchAdminCustomerDetailMock(id, opts),
    fetchAdminFinanceOverview: (opts: unknown) =>
      fetchAdminFinanceOverviewMock(opts),
    fetchAdminFinanceEntries: (opts: unknown) =>
      fetchAdminFinanceEntriesMock(opts),
    fetchAdminProducerOptions: (inc?: boolean) =>
      fetchAdminProducerOptionsMock(inc),
  };
});

const custId = "61111111-1111-4111-8111-111111111111";
const orderId = "62222222-2222-4222-8222-222222222222";
const saleId = "63333333-3333-4333-8333-333333333333";
const prodId = "64444444-4444-4444-8444-444444444444";

const sampleCustomerPage: AdminCustomerPage = {
  items: [
    {
      id: custId,
      buyer_name: "Maite Sarasola",
      buyer_ref: "61111111…1111",
      orders_total: 3,
      orders_pending: 1,
      orders_completed: 2,
      orders_cancelled: 0,
      completed_gross_cents: 4550,
      first_order_at: "2026-10-02T10:00:00Z",
      last_order_at: "2026-12-20T11:30:00Z",
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
  detected_example_orders: 2,
};

const sampleCustomerDetail: AdminCustomerDetail = {
  id: custId,
  buyer_name: "Maite Sarasola",
  buyer_ref: "61111111…1111",
  profile_available: true,
  profile_created_at: "2026-09-15T09:00:00Z",
  summary: {
    orders_total: 3,
    orders_pending: 1,
    orders_completed: 2,
    orders_cancelled: 0,
    completed_gross_cents: 4550,
    first_order_at: "2026-10-02T10:00:00Z",
    last_order_at: "2026-12-20T11:30:00Z",
    preferred_eur: 2,
    preferred_eusko: 1,
    preferred_none: 0,
  },
  orders: [
    {
      id: orderId,
      created_at: "2026-12-20T11:30:00Z",
      producer_id: prodId,
      producer_name: "Huerta Real",
      total_cents: 2250,
      status: "Completado",
      payment_preference: "EUSKO",
      pickup_starts_at: "2026-12-21T10:00:00Z",
      pickup_ends_at: "2026-12-21T12:00:00Z",
      pickup_overdue: false,
      items_count: 2,
      is_example: false,
    },
  ],
  total: 3,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
};

function buildFinanceOverview(
  overrides: Partial<AdminFinanceOverview> = {},
): AdminFinanceOverview {
  return {
    generated_at: "2026-12-28T10:00:00Z",
    months: 6,
    examples: { included: false, detected_sales: 1 },
    sales_available: true,
    events_available: true,
    config_available: true,
    capabilities: {
      invoices: false,
      payouts: false,
      payment_processor: false,
      manual_commission_events: true,
    },
    config: {
      rate_bps: 0,
      commercial_reviewed: false,
      rate_bps_professional: null,
      rate_bps_private: null,
      last_rate_change_at: null,
    },
    producer_sales: {
      completed_sales_all: 4,
      gross_cents_all: 12000,
      seller_net_cents_all: 12000,
      voided_sales_count: 1,
      gross_cents_period: 8500,
      completed_sales_period: 3,
    },
    platform_revenue: {
      base_calculated_cents_all: 0,
      adjusted_cents_all: 0,
      effective_cents_all: 0,
      collected_events_cents_all: 0,
      pending_cents_all: 0,
      collect_events_count: 0,
      adjust_events_count: 0,
      effective_cents_period: 0,
      collected_events_cents_period: 0,
    },
    monthly_series: [
      { month: "2026-07", gross_cents: 0, sales_count: 0, commission_effective_cents: 0, commission_collected_cents: 0 },
      { month: "2026-08", gross_cents: 0, sales_count: 0, commission_effective_cents: 0, commission_collected_cents: 0 },
      { month: "2026-09", gross_cents: 3500, sales_count: 1, commission_effective_cents: 0, commission_collected_cents: 0 },
      { month: "2026-10", gross_cents: 0, sales_count: 0, commission_effective_cents: 0, commission_collected_cents: 0 },
      { month: "2026-11", gross_cents: 4500, sales_count: 2, commission_effective_cents: 0, commission_collected_cents: 0 },
      { month: "2026-12", gross_cents: 4000, sales_count: 1, commission_effective_cents: 0, commission_collected_cents: 0 },
    ],
    ...overrides,
  };
}

const sampleEntriesPage: AdminFinanceEntriesPage = {
  sales_available: true,
  items: [
    {
      sale_id: saleId,
      order_id: orderId,
      completed_at: "2026-12-20T12:00:00Z",
      producer_id: prodId,
      producer_name: "Huerta Real",
      seller_type: "professional",
      gross_cents: 4000,
      rate_bps: 0,
      base_commission_cents: 0,
      adjusted_cents: 0,
      effective_commission_cents: 0,
      collected_cents: 0,
      pending_cents: 0,
      seller_net_cents: 4000,
      voided: false,
      declared_at: null,
      is_example: false,
      record_status: "zero_rate",
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
};

describe("Block 4 — AdminCustomersPanel & AdminFinancePanel", () => {
  beforeEach(() => {
    fetchAdminCustomersMock.mockReset();
    fetchAdminCustomerDetailMock.mockReset();
    fetchAdminFinanceOverviewMock.mockReset();
    fetchAdminFinanceEntriesMock.mockReset();
    fetchAdminProducerOptionsMock.mockReset();
    fetchAdminProducerOptionsMock.mockResolvedValue([
      {
        id: prodId,
        name: "Huerta Real",
        location: "Donostia",
        active: true,
        is_example: false,
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders customers list with privacy minimization, example note, filters, and links to Block 3 order detail", async () => {
    fetchAdminCustomersMock.mockResolvedValue(sampleCustomerPage);
    fetchAdminCustomerDetailMock.mockResolvedValue(sampleCustomerDetail);

    render(<AdminCustomersPanel />);

    await waitFor(() => {
      expect(screen.getAllByText("Maite Sarasola").length).toBeGreaterThan(0);
    });
    // Masked buyer_ref visible, full UUID never rendered in text.
    expect(screen.getAllByText("61111111…1111").length).toBeGreaterThan(0);
    expect(screen.queryByText(custId)).not.toBeInTheDocument();
    expect(screen.getByText(/Excluidos del agregado: 2/)).toBeInTheDocument();

    // Filter chip triggers RPC call.
    fireEvent.click(screen.getByRole("button", { name: "Con pendientes" }));
    await waitFor(() => {
      expect(fetchAdminCustomersMock).toHaveBeenLastCalledWith(
        expect.objectContaining({ activity: "with_pending", offset: 0 }),
      );
    });

    // Open customer detail sheet and check link to Block 3 order detail.
    const table = screen.getByRole("table");
    fireEvent.click(within(table).getByRole("button", { name: "Ver ficha" }));

    await waitFor(() => {
      expect(fetchAdminCustomerDetailMock).toHaveBeenCalledWith(custId, {
        includeExamples: false,
        limit: 25,
        offset: 0,
      });
    });

    expect(
      screen.getByText(/No se muestran correos, direcciones, contraseñas ni tokens/),
    ).toBeInTheDocument();
    expect(screen.queryByText(custId)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Bloquear|Eliminar|Editar/i }),
    ).not.toBeInTheDocument();

    const detailTable = screen.getByRole("table");
    const orderLink = within(detailTable).getByRole("link", {
      name: "Ver pedido",
    });
    expect(orderLink).toHaveAttribute(
      "href",
      `/admin?seccion=pedidos&pedido=${orderId}`,
    );
  });

  it("separates producer sales from UZTA revenue, highlights 0% inactive commission, and denies fake invoices/payouts", async () => {
    fetchAdminFinanceOverviewMock.mockResolvedValue(buildFinanceOverview());
    fetchAdminFinanceEntriesMock.mockResolvedValue(sampleEntriesPage);

    render(<AdminFinancePanel />);

    await waitFor(() => {
      expect(screen.getByText("1. Ventas de productores")).toBeInTheDocument();
    });

    expect(
      screen.getByText("2. Ingresos de UZTA (comisiones registradas)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /no existen tablas de facturas, ni de transferencias bancarias\/pagos a productores/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/UZTA no está registrando una comisión comercial activa/i),
    ).toBeInTheDocument();

    // Ensure 3 % is NEVER presented as active.
    expect(screen.queryByText(/3\s*%/)).not.toBeInTheDocument();

    const producerSection = screen.getByRole("region", {
      name: "Ventas de productores",
    });
    expect(within(producerSection).getAllByText(/120\s€/)).toHaveLength(2);

    const uztaSection = screen.getByRole("region", { name: "Ingresos de UZTA" });
    expect(within(uztaSection).getAllByText(/0\s€/).length).toBeGreaterThanOrEqual(
      3,
    );

    // Monthly volume SVG renders; commissions chart shows honest empty state at 0 €.
    expect(
      screen.getByRole("img", {
        name: /evolución mensual de ventas de productores/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/No hay comisiones registradas \(0 €\)/),
    ).toBeInTheDocument();

    // Entries table links directly to Block 3 order and Block 2 producer.
    const table = screen.getByRole("table");
    expect(
      within(table).getByRole("link", { name: "62222222…2222" }),
    ).toHaveAttribute("href", `/admin?seccion=pedidos&pedido=${orderId}`);
    expect(
      within(table).getByRole("link", { name: "Huerta Real" }),
    ).toHaveAttribute("href", `/admin?seccion=productores&productor=${prodId}`);
    expect(within(table).getByText("Sin comisión (0 %)")).toBeInTheDocument();

    // Switching monthly window calls RPC with 12.
    fireEvent.click(screen.getByRole("button", { name: "12 meses" }));
    await waitFor(() => {
      expect(fetchAdminFinanceOverviewMock).toHaveBeenLastCalledWith({
        months: 12,
        includeExamples: false,
      });
    });
  });

  it("renders monthly commissions SVG when real registered commissions exist", async () => {
    fetchAdminFinanceOverviewMock.mockResolvedValue(
      buildFinanceOverview({
        config: {
          rate_bps: 250,
          commercial_reviewed: true,
          rate_bps_professional: 250,
          rate_bps_private: 0,
          last_rate_change_at: "2026-12-01T10:00:00Z",
        },
        platform_revenue: {
          base_calculated_cents_all: 300,
          adjusted_cents_all: -50,
          effective_cents_all: 250,
          collected_events_cents_all: 100,
          pending_cents_all: 150,
          collect_events_count: 1,
          adjust_events_count: 1,
          effective_cents_period: 250,
          collected_events_cents_period: 100,
        },
        monthly_series: [
          {
            month: "2026-10",
            gross_cents: 4000,
            sales_count: 1,
            commission_effective_cents: 100,
            commission_collected_cents: 50,
          },
          {
            month: "2026-11",
            gross_cents: 8000,
            sales_count: 2,
            commission_effective_cents: 150,
            commission_collected_cents: 50,
          },
        ],
      }),
    );
    fetchAdminFinanceEntriesMock.mockResolvedValue({
      ...sampleEntriesPage,
      items: [
        {
          ...sampleEntriesPage.items[0],
          rate_bps: 250,
          base_commission_cents: 100,
          adjusted_cents: 0,
          effective_commission_cents: 100,
          collected_cents: 40,
          pending_cents: 60,
          seller_net_cents: 3900,
          record_status: "partial_collection",
        },
      ],
    });

    render(<AdminFinancePanel />);

    await waitFor(() => {
      expect(
        screen.getByRole("img", {
          name: /gráfico mensual de comisiones registradas/i,
        }),
      ).toBeInTheDocument();
    });
    const table = screen.getByRole("table");
    expect(within(table).getByText("Cobro parcial")).toBeInTheDocument();
    expect(
      screen.queryByText(/UZTA no está registrando una comisión comercial activa/i),
    ).not.toBeInTheDocument();
  });
});
