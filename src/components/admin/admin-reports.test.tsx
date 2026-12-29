import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AdminReportsPanel } from "./admin-reports";
import { generateReportPdfDoc } from "../../lib/admin-reports-pdf";
import type { AdminReportData } from "../../lib/admin-reports";

const fetchReportDataMock = vi.fn();
const listRecordsMock = vi.fn();
const listExpensesMock = vi.fn();
const listProducerOptsMock = vi.fn();

vi.mock("../../lib/admin", async () => {
  const actual = await vi.importActual<typeof import("../../lib/admin")>("../../lib/admin");
  return {
    ...actual,
    fetchAdminProducerOptions: (...args: unknown[]) => listProducerOptsMock(...args),
  };
});

vi.mock("../../lib/admin-reports", async () => {
  const actual = await vi.importActual<typeof import("../../lib/admin-reports")>(
    "../../lib/admin-reports",
  );
  return {
    ...actual,
    fetchAdminReportData: (...args: unknown[]) => fetchReportDataMock(...args),
    listAdminReportRecords: (...args: unknown[]) => listRecordsMock(...args),
    listAdminExpenses: (...args: unknown[]) => listExpensesMock(...args),
  };
});

const monthlySummaryPayload: AdminReportData = {
  report_type: "monthly_summary",
  generated_at: "2026-12-28T12:00:00Z",
  period_from: "2026-12-01",
  period_to: "2026-12-31",
  examples_included: false,
  detected_example_orders: 0,
  commission_config: {
    rate_bps: 0,
    commercial_reviewed: false,
    commission_active: false,
    invoicing_available: false,
    bank_payouts_available: false,
  },
  data: {
    platform_revenue: {
      own_revenue_cents: 0,
      commission_base_cents: 0,
      commission_registered_cents: 0,
      commission_collected_cents: 0,
      commission_pending_cents: 0,
      commission_adjusted_cents: 0,
      voided_sales_count: 0,
    },
    producer_sales_context: { sales_count: 2, gross_cents: 4500 },
    expenses: { count: 0, total_cents: 0, items: [] },
    result: {
      before_tax_cents: 0,
      cash_before_tax_cents: 0,
      tax_reserve_bps: 2000,
      tax_reserve_cents: 0,
      cash_tax_reserve_cents: 0,
      estimated_available_cents: 0,
      cash_estimated_available_cents: 0,
    },
    monthly_comparison: [
      {
        month: "2026-11",
        commission_effective_cents: 0,
        commission_collected_cents: 0,
        expenses_cents: 0,
        result_before_tax_cents: 0,
      },
      {
        month: "2026-12",
        commission_effective_cents: 0,
        commission_collected_cents: 0,
        expenses_cents: 0,
        result_before_tax_cents: 0,
      },
    ],
    annual_summary: {
      year: 2026,
      sales_count: 2,
      producer_gross_cents: 4500,
      commission_effective_cents: 0,
      commission_collected_cents: 0,
      commission_pending_cents: 0,
      expenses_cents: 0,
      result_before_tax_cents: 0,
      cash_result_before_tax_cents: 0,
    },
  },
};

const producerStatementPayload: AdminReportData = {
  report_type: "producer_statement",
  generated_at: "2026-12-28T12:00:00Z",
  period_from: "2026-12-01",
  period_to: "2026-12-31",
  examples_included: false,
  detected_example_orders: 0,
  commission_config: {
    rate_bps: 0,
    commercial_reviewed: false,
    commission_active: false,
    invoicing_available: false,
    bank_payouts_available: false,
  },
  data: {
    producer: {
      id: "81000000-0000-4000-8000-000000000001",
      ref: "81000000…0001",
      name: "Baserri Berria",
      location: "Tolosa",
      seller_type: "professional",
      ecological: true,
      active: true,
    },
    orders_summary: { total: 1, pending: 0, completed: 1, cancelled: 0 },
    pickups_summary: { completed: 1, pending: 0, overdue: 0 },
    sales_summary: {
      completed_sales_count: 1,
      voided_sales_count: 0,
      gross_cents: 1500,
      seller_net_cents: 1500,
    },
    commission_summary: {
      commission_active: false,
      rate_bps: 0,
      base_cents: 1500,
      calculated_cents: 0,
      adjusted_cents: 0,
      effective_cents: 0,
      collected_cents: 0,
      pending_cents: 0,
    },
    operations: [
      {
        order_id: "83000000-0000-4000-8000-000000000001",
        order_ref: "83000000…0001",
        created_at: "2026-12-20T10:00:00Z",
        status: "Completado",
        total_cents: 1500,
        commission_status: "not_active",
        items: [
          {
            product_name: "Tomate Feo",
            unit: "kg",
            unit_price_cents: 500,
            quantity: 3,
            line_cents: 1500,
          },
        ],
      },
    ],
    incidents: [],
  },
};

describe("Block 6 Admin Reports & PDF generation", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    listProducerOptsMock.mockReset().mockResolvedValue([
      {
        id: "81000000-0000-4000-8000-000000000001",
        name: "Baserri Berria",
        location: "Tolosa",
        active: true,
        is_example: false,
      },
    ]);
    fetchReportDataMock.mockReset().mockResolvedValue(monthlySummaryPayload);
    listRecordsMock.mockReset().mockResolvedValue({
      items: [],
      total: 0,
      limit: 25,
      offset: 0,
      has_more: false,
    });
    listExpensesMock.mockReset().mockResolvedValue({
      items: [],
      total: 0,
      active_total_cents: 0,
      limit: 50,
      offset: 0,
      has_more: false,
    });
  });

  it("renders all 6 report types, previews MI RESUMEN MENSUAL with commission disabled warning", async () => {
    render(<AdminReportsPanel />);

    expect(screen.getAllByRole("radio")).toHaveLength(6);
    fireEvent.click(screen.getByRole("button", { name: "Previsualizar informe" }));

    await waitFor(() =>
      expect(screen.getByText("MI RESUMEN MENSUAL")).toBeInTheDocument(),
    );
    expect(screen.getByText("COMISIÓN NO ACTIVADA")).toBeInTheDocument();
    expect(
      screen.getByText(/No es una nómina ni un documento salarial/),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sin gastos registrados en este periodo."),
    ).toBeInTheDocument();
  });

  it("switches to History and Expenses tabs cleanly", async () => {
    render(<AdminReportsPanel />);

    fireEvent.click(screen.getByRole("tab", { name: "Historial y versiones" }));
    await waitFor(() =>
      expect(screen.getByText("Aún no se ha emitido ningún informe.")).toBeInTheDocument(),
    );

    fireEvent.click(screen.getByRole("tab", { name: "Gastos registrados" }));
    await waitFor(() =>
      expect(
        screen.getByText("Sin gastos registrados en este periodo."),
      ).toBeInTheDocument(),
    );
  });

  it("generates real valid PDF binaries for ES/FR/EN/EU with unique filename and page count", async () => {
    const esPdf = await generateReportPdfDoc({
      reportNumber: "UZTA-MEN-202612-0001",
      reportType: "monthly_summary",
      version: 1,
      language: "es",
      periodFrom: "2026-12-01",
      periodTo: "2026-12-31",
      title: "MI RESUMEN MENSUAL",
      issuedAt: "2026-12-28T12:00:00Z",
      contentSha256: "a".repeat(64),
      snapshot: monthlySummaryPayload,
    });
    const header = new TextDecoder("latin1").decode(esPdf.bytes.slice(0, 8));
    expect(header.startsWith("%PDF-")).toBe(true);
    expect(esPdf.bytes.byteLength).toBeGreaterThan(2000);
    expect(esPdf.fileName).toBe("UZTA-MEN-202612-0001_es.pdf");
    expect(esPdf.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);

    const proPdf = await generateReportPdfDoc({
      reportNumber: "UZTA-PRO-202612-0001",
      reportType: "producer_statement",
      version: 2,
      language: "fr",
      periodFrom: "2026-12-01",
      periodTo: "2026-12-31",
      title: "RELEVÉ MENSUEL PAR PRODUCTEUR",
      issuedAt: "2026-12-28T12:00:00Z",
      reason: "Correction test",
      snapshot: producerStatementPayload,
    });
    const proHeader = new TextDecoder("latin1").decode(proPdf.bytes.slice(0, 8));
    expect(proHeader.startsWith("%PDF-")).toBe(true);
    expect(proPdf.fileName).toBe("UZTA-PRO-202612-0001_fr.pdf");

    const euPdf = await generateReportPdfDoc({
      reportNumber: "UZTA-MEN-202612-0002",
      reportType: "monthly_summary",
      version: 1,
      language: "eu",
      periodFrom: "2026-12-01",
      periodTo: "2026-12-31",
      title: "NIRE HILEROKO LABURPENA",
      issuedAt: "2026-12-28T12:00:00Z",
      snapshot: monthlySummaryPayload,
    });
    expect(new TextDecoder("latin1").decode(euPdf.bytes.slice(0, 5))).toBe("%PDF-");

    const enPdf = await generateReportPdfDoc({
      reportNumber: "UZTA-MEN-202612-0003",
      reportType: "monthly_summary",
      version: 1,
      language: "en",
      periodFrom: "2026-12-01",
      periodTo: "2026-12-31",
      title: "MY MONTHLY SUMMARY",
      issuedAt: "2026-12-28T12:00:00Z",
      snapshot: monthlySummaryPayload,
    });
    expect(new TextDecoder("latin1").decode(enPdf.bytes.slice(0, 5))).toBe("%PDF-");
  });
});
