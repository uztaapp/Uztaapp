import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AdminOrderDetail,
  AdminOrderPage,
  AdminPickupPage,
  AdminProductDetail,
  AdminProductPage,
} from "../../lib/admin";
import { AdminOrdersPanel } from "./admin-orders";
import { AdminPickupsPanel } from "./admin-pickups";
import { AdminProductsPanel } from "./admin-products";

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
      ? new URLSearchParams(
          Object.entries(search).filter(([, v]) => typeof v === "string"),
        ).toString()
      : "";
    return (
      <a href={qs ? `${to}?${qs}` : to} className={className}>
        {children}
      </a>
    );
  },
}));

vi.mock("../../design", () => ({
  useDemo: () => ({ userId: "admin-test-uid" }),
}));

vi.mock("../../lib/cloud-client", () => ({
  cloudClient: () => ({}),
}));

vi.mock("../../lib/cloud-photos", () => ({
  PHOTO_BUCKET: "uzta-product-photos",
  loadProductPhotos: vi.fn().mockResolvedValue(new Map()),
}));

const listOptsMock = vi.fn();
const listProductsMock = vi.fn();
const getProductDetailMock = vi.fn();
const listOrdersMock = vi.fn();
const getOrderDetailMock = vi.fn();
const listPickupsMock = vi.fn();

vi.mock("../../lib/admin", async () => {
  const actual =
    await vi.importActual<typeof import("../../lib/admin")>("../../lib/admin");
  return {
    ...actual,
    fetchAdminProducerOptions: (incl?: boolean) => listOptsMock(incl),
    fetchAdminProducts: (f: unknown) => listProductsMock(f),
    fetchAdminProductDetail: (id: string) => getProductDetailMock(id),
    fetchAdminOrders: (f: unknown) => listOrdersMock(f),
    fetchAdminOrderDetail: (id: string) => getOrderDetailMock(id),
    fetchAdminPickups: (f: unknown) => listPickupsMock(f),
  };
});

const farmId = "50000000-0000-4000-8000-000000000011";
const productId = "50000000-0000-4000-8000-000000000021";
const orderId = "50000000-0000-4000-8000-000000000031";

const productPage: AdminProductPage = {
  items: [
    {
      id: productId,
      producer_id: farmId,
      producer_name: "Huerta Etxe",
      producer_location: "Donostia",
      producer_active: true,
      producer_ecological: true,
      name: "Tomate feo",
      category: "Verduras",
      price_cents: 450,
      unit: "kg",
      stock_units: 10,
      availability: "available",
      expected_available_on: null,
      active: true,
      photo_path: null,
      created_at: "2026-12-20T10:00:00Z",
      is_example: false,
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
  detected_examples: 1,
};

const productDetail: AdminProductDetail = {
  id: productId,
  producer_id: farmId,
  producer_name: "Huerta Etxe",
  producer_location: "Donostia",
  producer_active: true,
  producer_ecological: true,
  name: "Tomate feo",
  description: "De temporada",
  category: "Verduras",
  price_cents: 450,
  unit: "kg",
  stock_units: 10,
  availability: "available",
  expected_available_on: null,
  active: true,
  featured: true,
  photo_path: null,
  created_at: "2026-12-20T10:00:00Z",
  orders_summary: {
    total_orders: 1,
    pending_orders: 1,
    completed_orders: 0,
    cancelled_orders: 0,
    units_completed: 0,
    units_pending: 2,
  },
  recent_orders: [
    {
      order_id: orderId,
      status: "Pendiente",
      quantity: 2,
      unit_price_cents: 400,
      line_cents: 800,
      created_at: "2026-12-27T10:00:00Z",
      pickup_starts_at: "2026-12-29T09:00:00Z",
      pickup_ends_at: "2026-12-29T11:00:00Z",
      payment_preference: "EUSKO",
    },
  ],
};

const orderPage: AdminOrderPage = {
  items: [
    {
      id: orderId,
      created_at: "2026-12-27T10:00:00Z",
      producer_id: farmId,
      producer_name: "Huerta Etxe",
      buyer_name: "Nerea Etxe",
      buyer_ref: "50000000…0004",
      items_count: 1,
      units_count: 2,
      total_cents: 800,
      status: "Pendiente",
      pickup_starts_at: "2026-12-26T09:00:00Z",
      pickup_ends_at: "2026-12-26T11:00:00Z",
      pickup_overdue: true,
      pickup_place: "Donostia",
      payment_preference: "EUSKO",
      is_example: false,
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
  detected_examples: 0,
};

const orderDetail: AdminOrderDetail = {
  id: orderId,
  status: "Pendiente",
  created_at: "2026-12-27T10:00:00Z",
  total_cents: 800,
  producer_id: farmId,
  producer_name: "Huerta Etxe",
  producer_location: "Donostia",
  producer_active: true,
  buyer_name: "Nerea Etxe",
  buyer_ref: "50000000…0004",
  pickup_starts_at: "2026-12-26T09:00:00Z",
  pickup_ends_at: "2026-12-26T11:00:00Z",
  pickup_overdue: true,
  pickup_place: "Donostia",
  pickup_market: null,
  message: "Sin bolsa de plástico",
  producer_reply: "Lo preparamos en caja.",
  payment_preference: "EUSKO",
  eusko_notes_accepted: true,
  eusko_digital_accepted: false,
  cancelled_at: null,
  cancelled_by_role: null,
  items: [
    {
      product_id: productId,
      product_name: "Tomate histórico",
      unit: "kg",
      unit_price_cents: 400,
      quantity: 2,
      line_cents: 800,
    },
  ],
};

const pickupPage: AdminPickupPage = {
  group: "overdue",
  timezone: "Europe/Madrid",
  counts: { today: 0, next_7d: 1, overdue: 1, completed: 2, cancelled: 0 },
  items: [
    {
      order_id: orderId,
      status: "Pendiente",
      pickup_starts_at: "2026-12-26T09:00:00Z",
      pickup_ends_at: "2026-12-26T11:00:00Z",
      pickup_overdue: true,
      pickup_place: "Donostia",
      producer_id: farmId,
      producer_name: "Huerta Etxe",
      buyer_name: "Nerea Etxe",
      buyer_ref: "50000000…0004",
      total_cents: 800,
      items_count: 1,
      payment_preference: "EUSKO",
      cancelled_at: null,
    },
  ],
  total: 1,
  limit: 25,
  offset: 0,
  has_more: false,
  examples_included: false,
};

describe("Block 3 admin panels (Products, Orders, Pickups)", () => {
  beforeEach(() => {
    listOptsMock.mockReset().mockResolvedValue([
      { id: farmId, name: "Huerta Etxe", location: "Donostia", active: true, is_example: false },
    ]);
    listProductsMock.mockReset().mockResolvedValue(productPage);
    getProductDetailMock.mockReset().mockResolvedValue(productDetail);
    listOrdersMock.mockReset().mockResolvedValue(orderPage);
    getOrderDetailMock.mockReset().mockResolvedValue(orderDetail);
    listPickupsMock.mockReset().mockResolvedValue(pickupPage);
  });
  afterEach(() => {
    cleanup();
  });

  it("renders read-only Products catalog, filters, example notice, and opens product detail", async () => {
    render(<AdminProductsPanel />);

    await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
    expect(screen.getByText(/Excluidos del catálogo: 1/)).toBeInTheDocument();
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Tomate feo")).toBeInTheDocument();
    expect(table.getByRole("link", { name: "Huerta Etxe" })).toHaveAttribute(
      "href",
      `/admin?seccion=productores&productor=${farmId}`,
    );

    fireEvent.click(table.getByRole("button", { name: "Ver ficha" }));
    await waitFor(() =>
      expect(screen.getByText(/Modo solo consulta/)).toBeInTheDocument(),
    );
    expect(
      screen.getByText("No existe campo ecológico por producto."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver pedido" }),
    ).toHaveAttribute("href", `/admin?seccion=pedidos&pedido=${orderId}`);
  });

  it("renders Orders list and read-only detail with historical lines, reply, and buyer privacy", async () => {
    render(<AdminOrdersPanel />);

    await waitFor(() => expect(screen.getByRole("table")).toBeInTheDocument());
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Nerea Etxe")).toBeInTheDocument();
    expect(table.getByText("Pendiente de seguimiento")).toBeInTheDocument();

    fireEvent.click(table.getByRole("button", { name: "Ver pedido" }));
    await waitFor(() =>
      expect(screen.getByText("Líneas históricas del pedido")).toBeInTheDocument(),
    );
    expect(screen.getByText("Tomate histórico")).toBeInTheDocument();
    expect(screen.getByText("Sin bolsa de plástico")).toBeInTheDocument();
    expect(screen.getByText("Lo preparamos en caja.")).toBeInTheDocument();
    expect(screen.getByText(/Ficha de solo lectura/)).toBeInTheDocument();
    expect(screen.getByText("Comprador (sin correo)")).toBeInTheDocument();
    expect(screen.getByText("50000000…0004")).toBeInTheDocument();
    expect(screen.queryByText(/Bloque 4/)).not.toBeInTheDocument();
  });

  it("switches Pickups tabs and warns overdue pickups remain Pendiente", async () => {
    render(<AdminPickupsPanel />);

    await waitFor(() =>
      expect(screen.getByRole("tab", { name: /Pendientes vencidas/ })).toBeInTheDocument(),
    );
    fireEvent.click(screen.getByRole("tab", { name: /Pendientes vencidas/ }));
    await waitFor(() =>
      expect(
        screen.getByText(/permanecen en estado Pendiente para seguimiento manual/),
      ).toBeInTheDocument(),
    );
    const table = within(screen.getByRole("table"));
    expect(table.getByRole("link", { name: "Ver pedido" })).toHaveAttribute(
      "href",
      `/admin?seccion=pedidos&pedido=${orderId}`,
    );
  });
});
