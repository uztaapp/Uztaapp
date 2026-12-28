import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminIncidentPage, AdminReviewPage } from "../../lib/admin";
import { AdminIncidentsPanel } from "./admin-incidents";
import { AdminReviewsPanel } from "./admin-reviews";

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
    const qs = search ? "?" + new URLSearchParams(search).toString() : "";
    return (
      <a href={`${to}${qs}`} className={className}>
        {children}
      </a>
    );
  },
}));

const fetchAdminReviewsMock = vi.fn();
const setAdminReviewCommentHiddenMock = vi.fn();
const fetchAdminIncidentsMock = vi.fn();
const resolveAdminStockOverflowMock = vi.fn();
const fetchAdminProducerOptionsMock = vi.fn();

vi.mock("../../lib/admin", async () => {
  const actual =
    await vi.importActual<typeof import("../../lib/admin")>("../../lib/admin");
  return {
    ...actual,
    fetchAdminReviews: (opts: unknown) => fetchAdminReviewsMock(opts),
    setAdminReviewCommentHidden: (id: string, hidden: boolean, reason: string) =>
      setAdminReviewCommentHiddenMock(id, hidden, reason),
    fetchAdminIncidents: (opts: unknown) => fetchAdminIncidentsMock(opts),
    resolveAdminStockOverflow: (id: string, reason: string) =>
      resolveAdminStockOverflowMock(id, reason),
    fetchAdminProducerOptions: (inc?: boolean) =>
      fetchAdminProducerOptionsMock(inc),
  };
});

const producerId = "71111111-1111-4111-8111-111111111111";
const orderId = "72222222-2222-4222-8222-222222222222";
const productId = "73333333-3333-4333-8333-333333333333";
const reviewId = "74444444-4444-4444-8444-444444444444";
const overflowId = "75555555-5555-4555-8555-555555555555";
const rawBuyerUuid = "76666666-6666-4666-8666-666666666666";

const sampleReviews: AdminReviewPage = {
  reviews_available: true,
  moderation_available: true,
  items: [
    {
      id: reviewId,
      order_id: orderId,
      producer_id: producerId,
      producer_name: "Baserri A",
      rating: 4,
      comment: "Producto fresco y puntual",
      comment_hidden: false,
      created_at: "2026-12-20T10:00:00Z",
      author_ref: "76666666…6666",
      is_example: false,
      last_moderation: null,
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
  detected_examples: 1,
};

const sampleIncidents: AdminIncidentPage = {
  generated_at: "2026-12-28T12:00:00Z",
  capabilities: {
    stock_overflow_available: true,
    stock_overflow_mark_resolved: true,
    stock_overflow_reviewed_state: false,
    auto_stock_restore: false,
    generic_incidents_table: false,
  },
  counts: {
    stock_overflow_open: 1,
    stock_overflow_resolved: 0,
    overdue_pickup: 1,
    paused_producer_pending: 0,
    pending_application: 1,
    low_review: 1,
    active_producer_no_products: 0,
    sold_out_product: 0,
    total_open: 4,
  },
  items: [
    {
      incident_key: `stock_overflow:${overflowId}`,
      incident_type: "stock_overflow",
      status: "pending",
      severity: "urgent",
      occurred_at: "2026-12-27T10:00:00Z",
      title: "Tomate (+3 u.)",
      description:
        "Excedente al restaurar stock tras cancelación. Requiere revisión manual; no se modifica stock automáticamente.",
      producer_id: producerId,
      producer_name: "Baserri A",
      order_id: orderId,
      product_id: productId,
      product_name: "Tomate",
      review_id: null,
      overflow_id: overflowId,
      overflow_units: 3,
      pending_orders_count: null,
      rating: null,
      comment_hidden: null,
      resolved_at: null,
      resolution_audit: null,
      is_example: false,
    },
    {
      incident_key: `overdue_pickup:${orderId}`,
      incident_type: "overdue_pickup",
      status: "pending",
      severity: "urgent",
      occurred_at: "2026-12-26T10:00:00Z",
      title: "Recogida vencida · Baserri A",
      description:
        "La ventana de recogida finalizó y el pedido sigue en estado Pendiente. Nunca se asume completado.",
      producer_id: producerId,
      producer_name: "Baserri A",
      order_id: orderId,
      product_id: null,
      product_name: null,
      review_id: null,
      overflow_id: null,
      overflow_units: null,
      pending_orders_count: null,
      rating: null,
      comment_hidden: null,
      resolved_at: null,
      resolution_audit: null,
      is_example: false,
    },
  ],
  total: 2,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
};

describe("Block 5 — AdminReviewsPanel & AdminIncidentsPanel", () => {
  beforeEach(() => {
    fetchAdminReviewsMock.mockReset();
    setAdminReviewCommentHiddenMock.mockReset();
    fetchAdminIncidentsMock.mockReset();
    resolveAdminStockOverflowMock.mockReset();
    fetchAdminProducerOptionsMock.mockReset();

    fetchAdminProducerOptionsMock.mockResolvedValue([
      {
        id: producerId,
        name: "Baserri A",
        location: "Tolosa",
        active: true,
        is_example: false,
      },
    ]);
  });

  afterEach(() => {
    cleanup();
  });

  it("renders anonymized author refs and requires confirmation + reason to hide comment (no delete/rating edit)", async () => {
    fetchAdminReviewsMock.mockResolvedValue(sampleReviews);
    setAdminReviewCommentHiddenMock.mockResolvedValue({
      id: reviewId,
      previous_comment_hidden: false,
      comment_hidden: true,
      rating_unchanged: 4,
      audit_id: "77777777-7777-4777-8777-777777777777",
    });

    render(<AdminReviewsPanel />);

    expect(await screen.findAllByText("Baserri A")).toHaveLength(3);
    expect(screen.getAllByText(/76666666…6666/).length).toBeGreaterThan(0);
    expect(screen.queryByText(rawBuyerUuid)).not.toBeInTheDocument();
    expect(screen.getByText(/Excluidas del listado: 1 reseña\(s\) de ejemplo/)).toBeInTheDocument();

    expect(screen.queryByRole("button", { name: /eliminar|borrar/i })).not.toBeInTheDocument();

    const hideButtons = screen.getAllByRole("button", { name: /Ocultar comentario/i });
    fireEvent.click(hideButtons[0]);

    const confirmBtn = screen.getAllByRole("button", { name: /Confirmar ocultación/i })[0];
    expect(confirmBtn).toBeDisabled();

    const reasonInput = screen.getAllByLabelText(/Motivo obligatorio/i)[0];
    fireEvent.change(reasonInput, { target: { value: "Contenido inapropiado" } });
    expect(confirmBtn).not.toBeDisabled();

    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(setAdminReviewCommentHiddenMock).toHaveBeenCalledWith(
        reviewId,
        true,
        "Contenido inapropiado",
      );
    });
    expect(
      await screen.findByText(/La valoración y la media del productor no se modificaron/i),
    ).toBeInTheDocument();
  });

  it("shows honest capabilities note, overdue pickups as pending, and audited resolution only for stock_overflow", async () => {
    fetchAdminIncidentsMock.mockResolvedValue(sampleIncidents);
    resolveAdminStockOverflowMock.mockResolvedValue({
      id: overflowId,
      order_id: orderId,
      product_id: productId,
      overflow_units: 3,
      resolved_at: "2026-12-28T12:05:00Z",
      audit_id: "78888888-8888-4888-8888-888888888888",
      stock_modified: false,
    });

    render(<AdminIncidentsPanel />);

    expect(await screen.findByText("Tomate (+3 u.)")).toBeInTheDocument();
    expect(screen.getByText("Recogida vencida · Baserri A")).toBeInTheDocument();
    expect(
      screen.getByText(/sin estado intermedio «revisada»/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Pendiente")).toHaveLength(2);

    // Only one "Marcar como resuelta" button (for stock_overflow, not overdue_pickup).
    const resolveButtons = screen.getAllByRole("button", {
      name: /Marcar como resuelta/i,
    });
    expect(resolveButtons).toHaveLength(1);

    fireEvent.click(resolveButtons[0]);

    const confirmBtn = screen.getByRole("button", {
      name: /Confirmar resolución/i,
    });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Motivo obligatorio/i), {
      target: { value: "Comprobado con el productor" },
    });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(resolveAdminStockOverflowMock).toHaveBeenCalledWith(
        overflowId,
        "Comprobado con el productor",
      );
    });
    expect(
      await screen.findByText(/El stock y los pedidos no se modificaron automáticamente/i),
    ).toBeInTheDocument();
  });
});
