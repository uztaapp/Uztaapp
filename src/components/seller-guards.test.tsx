import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import config from "../../config/uzta-cloud.public.json";
import { AppContext, type AppContextValue } from "../app-context";
import { emptyCloudData } from "../lib/cloud-data";
import { setLanguage, type Language } from "../lib/language";
import { sellerReviewCopy } from "../lib/seller-review-copy";
import { isCategoryAllowedForSeller } from "../lib/sellers";
import { CreateStore } from "./create-store";
import { Gestion } from "../pages/gestion";
import { Pedidos } from "../pages/pedidos";

const mockSearch = vi.hoisted(() => ({ current: {} as Record<string, string> }));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => mockSearch.current,
}));

vi.mock("./store-location-picker", () => ({
  default: () => null,
}));

const wasApprovals = config.producerApprovalsReady;
const wasCancellations = config.cancellationsReady;

beforeEach(() => {
  config.producerApprovalsReady = true;
  config.cancellationsReady = true;
  mockSearch.current = {};
  setLanguage("es");
});

afterEach(() => {
  cleanup();
  setLanguage("es");
  config.producerApprovalsReady = wasApprovals;
  config.cancellationsReady = wasCancellations;
});

function mountCloud(node: React.ReactNode, data: ReturnType<typeof emptyCloudData>, managedFarmId: string | null) {
  return render(
    <AppContext.Provider
      value={
        {
          data,
          mode: "cloud",
          userId: "00000000-0000-4000-8000-000000000092",
          managedFarmId,
          busy: false,
          storageError: "",
          refresh: vi.fn().mockResolvedValue(undefined),
          run: vi.fn().mockResolvedValue(true),
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      {node}
    </AppContext.Provider>,
  );
}

test("CreateStore locks sellerType to server-approved private modality", () => {
  const data = emptyCloudData();
  data.sessionActive = true;
  data.producerAccess = {
    approved: true,
    admin: false,
    status: "approved",
    seller_mode: "private",
    legacy: false,
  };
  mountCloud(<CreateStore />, data, null);
  const select = screen.getByLabelText("Tipo de vendedor") as HTMLSelectElement;
  expect(select).toBeDisabled();
  expect(select.value).toBe("private");
  expect(screen.getByText(/Modalidad fijada/)).toBeInTheDocument();
});

test("Gestion restricts private non-legacy seller to fresh produce categories only", () => {
  const data = emptyCloudData();
  data.sessionActive = true;
  data.producerAccess = {
    approved: true,
    admin: false,
    status: "approved",
    seller_mode: "private",
    legacy: false,
  };
  data.farms = [
    {
      id: "farm-1",
      name: "Huerto Ane",
      location: "Baiona",
      description: "",
      distance: "",
      ecological: false,
      sellerType: "private",
      slots: [],
    },
  ];
  mountCloud(<Gestion section="productos" create />, data, "farm-1");
  expect(
    screen.getByRole("button", { name: "Verduras" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Frutas" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Huevos" })).toBeNull();
  const catSelect = screen.getByLabelText("Categoría") as HTMLSelectElement;
  const options = Array.from(catSelect.options).map((o) => o.value);
  expect(options).toEqual(["Verduras", "Frutas"]);
  expect(isCategoryAllowedForSeller("Huevos", "private", false)).toBe(false);
  expect(isCategoryAllowedForSeller("Huevos", "private", true)).toBe(true);
  expect(isCategoryAllowedForSeller("Miel", "professional", false)).toBe(true);
});

test("suspended seller sees pending orders read-only in Pedidos without QR scanner or completion button", () => {
  const data = emptyCloudData();
  data.sessionActive = true;
  data.producerAccess = {
    approved: false,
    admin: false,
    status: "suspended",
    seller_mode: "private",
    reason: "Incidencia abierta",
  };
  data.orders = [
    {
      id: "00000000-0000-4000-8000-0000000000d9",
      customerId: "00000000-0000-4000-8000-000000000002",
      farmId: "farm-1",
      farmName: "Huerto Ane",
      createdAt: "2026-12-26T10:00:00Z",
      pickup: {
        id: "slot-1",
        date: "2026-12-28",
        start: "10:00",
        end: "11:00",
        startsAt: "2026-12-28T09:00:00Z",
      },
      message: "Paso por la mañana",
      status: "Pendiente",
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          unit: "kg",
          priceCents: 300,
          quantity: 1,
          crop: [0, 0, 1, 1],
        },
      ],
      example: false,
    },
  ];
  mountCloud(<Pedidos />, data, null);
  const tab = screen.getByRole("tab", { name: "Como productor" });
  fireEvent.click(tab);
  expect(
    screen.getByText(/suspendida temporalmente/),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Escanear QR/ }),
  ).toBeNull();
  expect(
    screen.queryByRole("button", { name: /Confirmar entrega/ }),
  ).toBeNull();
  expect(screen.getByText(/Paso por la mañana/)).toBeInTheDocument();
  expect(screen.getByText(/1 kg Tomates/)).toBeInTheDocument();
});

test("suspended seller can cancel a pending order even after pickup deadline has passed", () => {
  const data = emptyCloudData();
  data.sessionActive = true;
  data.producerAccess = {
    approved: false,
    admin: false,
    status: "suspended",
    seller_mode: "private",
    reason: "Incidencia abierta",
  };
  data.orders = [
    {
      id: "00000000-0000-4000-8000-0000000000da",
      customerId: "00000000-0000-4000-8000-000000000002",
      farmId: "farm-1",
      farmName: "Huerto Ane",
      createdAt: "2020-01-01T10:00:00Z",
      pickup: {
        id: "slot-past",
        date: "2020-01-02",
        start: "10:00",
        end: "11:00",
        startsAt: "2020-01-02T09:00:00Z",
      },
      message: "Recogida vencida",
      status: "Pendiente",
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          unit: "kg",
          priceCents: 300,
          quantity: 1,
          crop: [0, 0, 1, 1],
        },
      ],
      example: false,
    },
  ];
  mockSearch.current = {
    vista: "productor",
    pedido: "00000000-0000-4000-8000-0000000000da",
  };
  mountCloud(<Pedidos />, data, null);
  const cancelBtn = screen.getByRole("button", { name: "Cancelar reserva" });
  expect(cancelBtn).toBeEnabled();
  expect(screen.queryByRole("button", { name: /Escanear QR/ })).toBeNull();
  expect(screen.queryByRole("button", { name: /Confirmar entrega/ })).toBeNull();
  expect(screen.queryByRole("textbox")).toBeNull();
});

test("suspended seller sees buyer orders only in Como productor and own reservations only in Compras", () => {
  const selfUserId = "00000000-0000-4000-8000-000000000092";
  const data = emptyCloudData();
  data.sessionActive = true;
  data.producerAccess = {
    approved: false,
    admin: false,
    status: "suspended",
    seller_mode: "private",
    reason: "Incidencia abierta",
  };
  data.orders = [
    {
      id: "00000000-0000-4000-8000-0000000000db",
      customerId: "00000000-0000-4000-8000-000000000002",
      farmId: "farm-1",
      farmName: "Huerto Ane",
      createdAt: "2026-12-26T10:00:00Z",
      pickup: {
        id: "slot-1",
        date: "2026-12-28",
        start: "10:00",
        end: "11:00",
        startsAt: "2026-12-28T09:00:00Z",
      },
      message: "Pedido de comprador",
      status: "Pendiente",
      lines: [
        {
          productId: "p1",
          name: "Tomates",
          unit: "kg",
          priceCents: 300,
          quantity: 1,
          crop: [0, 0, 1, 1],
        },
      ],
      example: false,
    },
    {
      id: "00000000-0000-4000-8000-0000000000dc",
      customerId: selfUserId,
      farmId: "farm-2",
      farmName: "Finca Externa",
      createdAt: "2026-12-26T11:00:00Z",
      pickup: {
        id: "slot-2",
        date: "2026-12-29",
        start: "12:00",
        end: "13:00",
        startsAt: "2026-12-29T11:00:00Z",
      },
      message: "Mi propia compra",
      status: "Pendiente",
      lines: [
        {
          productId: "p2",
          name: "Manzanas",
          unit: "kg",
          priceCents: 250,
          quantity: 2,
          crop: [0, 0, 1, 1],
        },
      ],
      example: false,
    },
  ];

  mountCloud(<Pedidos />, data, null);
  expect(screen.getByRole("tab", { name: "Compras" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("Finca Externa")).toBeInTheDocument();
  expect(screen.queryByText("Pedido de comprador")).toBeNull();

  fireEvent.click(screen.getByRole("tab", { name: "Como productor" }));
  expect(screen.getByText("Pedido de comprador")).toBeInTheDocument();
  expect(screen.getByText(/1 kg Tomates/)).toBeInTheDocument();
  expect(screen.queryByText("Finca Externa")).toBeNull();
  expect(screen.queryByText("Mi propia compra")).toBeNull();
});

test("sellerReviewCopy provides distinct translations for es, fr, en, and eu", () => {
  for (const lang of ["es", "fr", "en", "eu"] as Language[]) {
    setLanguage(lang);
    const c = sellerReviewCopy[lang];
    expect(Object.keys(c.statusLabels)).toEqual([
      "pending",
      "needs_info",
      "approved",
      "rejected",
      "suspended",
      "revoked",
    ]);
    if (lang !== "es") {
      expect(c.entry.title).not.toBe(sellerReviewCopy.es.entry.title);
      expect(c.admin.title).not.toBe(sellerReviewCopy.es.admin.title);
    }
  }
});
