import React from "react";
import { test, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import config from "../../config/uzta-cloud.public.json";
import { AppContext, type AppContextValue } from "../app-context";
import { emptyCloudData } from "../lib/cloud-data";
import { Pedidos } from "../pages/pedidos";
import { Perfil } from "../pages/perfil";
import {
  ProducerApplication,
  ProducerRequestsAdmin,
} from "./producer-application";
import * as service from "../lib/producer-approval";

const mocks = vi.hoisted(() => ({
  search: {} as Record<string, string>,
  load: vi.fn().mockResolvedValue([]),
  events: vi.fn().mockResolvedValue([]),
  review: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, hash, state, ...props }: any) => (
    <a href={hash ? `${to}#${hash}` : to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => mocks.search,
}));
vi.mock("./sales-panel", () => ({
  SalesLinks: () => null,
  SalesPanel: () => null,
}));
vi.mock("../lib/producer-approval", async (original) => ({
  ...(await original<typeof service>()),
  loadProducerRequests: mocks.load,
  loadApplicationEvents: mocks.events,
  reviewProducerRequest: mocks.review,
}));

const wasReady = config.producerApprovalsReady;
const wasV2Ready = config.sellerApplicationsV2Ready;

beforeEach(() => {
  config.producerApprovalsReady = true;
  config.sellerApplicationsV2Ready = true;
  mocks.search = {};
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  config.producerApprovalsReady = wasReady;
  config.sellerApplicationsV2Ready = wasV2Ready;
});

function mount(
  node: React.ReactNode,
  access: NonNullable<ReturnType<typeof emptyCloudData>["producerAccess"]> = {
    approved: false,
    admin: false,
    status: null,
  },
) {
  const data = emptyCloudData();
  data.sessionActive = true;
  data.profile = {
    name: "Comprador",
    location: "Baiona",
    email: "buyer@example.test",
    language: "Español",
  };
  data.producerAccess = access;
  const refresh = vi.fn().mockResolvedValue(undefined);
  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: null,
          userId: "buyer",
          mode: "cloud",
          busy: false,
          refresh,
          show: vi.fn(),
          run: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      {node}
    </AppContext.Provider>,
  );
  return refresh;
}

test("buyer direct product URL redirects to unified /vender flow with no legacy inline form", () => {
  mocks.search = { apartado: "productos" };
  mount(<Perfil />);
  expect(
    screen.getByRole("heading", { name: "Quiero ser productor" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Solicitar acceso en Vender en UZTA" }),
  ).toHaveAttribute("href", "/vender#solicitud-vendedor");
  expect(
    screen.queryByLabelText("Nombre de la explotación o actividad"),
  ).toBeNull();
  expect(screen.queryByText("Crear mi tienda")).toBeNull();
});

test("pending, needs_info, rejected, suspended, and revoked states guide user appropriately", () => {
  mount(<ProducerApplication />, {
    approved: false,
    admin: false,
    status: "pending",
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "pendiente de aprobación",
  );
  expect(
    screen.queryByRole("link", { name: "Solicitar acceso en Vender en UZTA" }),
  ).toBeNull();
  cleanup();

  mount(<ProducerApplication />, {
    approved: false,
    admin: false,
    status: "needs_info",
    reason: "Aclara el tamaño del huerto",
  });
  expect(screen.getByText(/Aclara el tamaño del huerto/)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Responder solicitud de información" }),
  ).toHaveAttribute("href", "/vender#solicitud-vendedor");
  cleanup();

  mount(<ProducerApplication />, {
    approved: false,
    admin: false,
    status: "rejected",
  });
  expect(
    screen.getByRole("link", { name: "Enviar nueva solicitud" }),
  ).toHaveAttribute("href", "/vender#solicitud-vendedor");
  cleanup();

  mount(<ProducerApplication />, {
    approved: false,
    admin: false,
    status: "suspended",
    reason: "Revisión de incidencia",
  });
  expect(screen.getByRole("status")).toHaveTextContent("suspendida");
  expect(
    screen.getByRole("link", { name: "Ver pedidos pendientes" }),
  ).toHaveAttribute("href", "/pedidos");
  cleanup();

  mount(<ProducerApplication />, {
    approved: false,
    admin: false,
    status: "revoked",
  });
  expect(
    screen.queryByRole("link", { name: "Enviar nueva solicitud" }),
  ).toBeNull();
});

test("approved producer without a shop reaches store creation", () => {
  mount(<Perfil />, { approved: true, admin: false, status: "approved" });
  expect(
    screen.getByRole("button", { name: "Crear mi tienda" }),
  ).toBeInTheDocument();
});

test("buyers cannot open the administration queue", () => {
  mount(<ProducerRequestsAdmin />);
  expect(screen.getByRole("alert")).toHaveTextContent("administración");
  expect(mocks.load).not.toHaveBeenCalled();
});

test("admin must complete private seller checklist before approving and can add internal note", async () => {
  const request = {
    id: "00000000-0000-4000-8000-000000000008",
    user_id: "00000000-0000-4000-8000-000000000099",
    applicant_name: "Ane",
    activity_name: "Ane Larrea",
    locality: "Baiona",
    production_type: "Particular · Huerto",
    description: "Excedentes de temporada.",
    status: "pending",
    created_at: "2026-11-04T10:00:00Z",
    reason: "",
    legacy: false,
    seller_mode: "private",
    contact_email: "ane@example.test",
    contact_phone: "+33 6 00 00 00 00",
    products_summary: "Tomates",
    surplus_justification: "Huerto familiar de 40 m2.",
    documentation_notes: "Fotos disponibles",
    terms_version: "draft-2026-12-26",
    accepted_at: "2026-12-26T10:00:00Z",
    shown_commission_bps: 500,
    accepted_declarations: {
      truthful: true,
      meetsRequirements: true,
      productResponsibility: true,
      legalCompliance: true,
      understandsPlatform: true,
      acceptsCommission: true,
      understandsHandling: true,
    },
  };
  mocks.load
    .mockResolvedValueOnce([request])
    .mockResolvedValueOnce([{ ...request, status: "approved" }]);
  mocks.events.mockResolvedValueOnce([
    {
      id: "ev-1",
      event_type: "submitted",
      from_status: null,
      to_status: "pending",
      reason: "",
      internal_note: "Nota previa interna",
      created_at: "2026-12-26T10:00:00Z",
    },
  ]);

  mount(<ProducerRequestsAdmin />, {
    approved: false,
    admin: true,
    status: null,
  });
  expect(
    await screen.findByText("Particular · 5 % previsto"),
  ).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Revisar solicitud" }),
  );
  expect(await screen.findByText(/Nota previa interna/)).toBeInTheDocument();
  expect(screen.getByText(/ane@example.test/)).toBeInTheDocument();
  expect(screen.getByText(/7 declaraciones aceptadas/)).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Aprobar" }));
  const confirm = screen.getByRole("button", { name: "Confirmar" });
  expect(confirm).toBeDisabled();

  for (const checkbox of screen.getAllByRole("checkbox")) {
    fireEvent.click(checkbox);
  }
  expect(confirm).not.toBeDisabled();

  fireEvent.change(
    screen.getByLabelText(/Nota interna administrativa/),
    { target: { value: "Verificado en llamada" } },
  );
  fireEvent.click(confirm);

  expect(await screen.findByText("Solicitud actualizada.")).toBeInTheDocument();
  expect(mocks.review).toHaveBeenCalledWith(
    request.id,
    "approved",
    "",
    {
      own_production: true,
      genuine_surplus: true,
      no_resale: true,
      allowed_categories: true,
      info_reviewed: true,
    },
    "Verificado en llamada",
  );
});

test("admin must provide a reason before requesting info, rejecting, suspending, or revoking", async () => {
  const request = {
    id: "00000000-0000-4000-8000-000000000018",
    user_id: "00000000-0000-4000-8000-000000000099",
    applicant_name: "Mikel",
    activity_name: "Finca Mikel",
    locality: "Ustaritz",
    production_type: "Profesional",
    description: "Actividad agrícola.",
    status: "pending",
    created_at: "2026-11-04T10:00:00Z",
    reason: "",
    legacy: false,
    seller_mode: "professional",
  };
  mocks.load.mockResolvedValue([request]);
  mount(<ProducerRequestsAdmin />, {
    approved: false,
    admin: true,
    status: null,
  });
  fireEvent.click(
    await screen.findByRole("button", { name: "Revisar solicitud" }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Pedir información" }));
  const confirm = screen.getByRole("button", { name: "Confirmar" });
  expect(confirm).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Motivo visible/), {
    target: { value: "Confirma dirección de recogida" },
  });
  expect(confirm).not.toBeDisabled();
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(mocks.review).toHaveBeenCalledWith(
      request.id,
      "needs_info",
      "Confirma dirección de recogida",
      null,
      "",
    ),
  );
});

test("buyer direct received-orders URL retains purchases without producer tools", () => {
  mocks.search = { vista: "productor" };
  mount(<Pedidos />);
  expect(screen.getByRole("tab", { name: "Compras" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.queryByRole("tab", { name: "Como productor" })).toBeNull();
});

test("needs_info and suspended actions are hidden and blocked when sellerApplicationsV2Ready is false", async () => {
  config.sellerApplicationsV2Ready = false;
  const pendingReq = {
    id: "00000000-0000-4000-8000-000000000028",
    user_id: "00000000-0000-4000-8000-000000000099",
    applicant_name: "Mikel",
    activity_name: "Finca Mikel",
    locality: "Ustaritz",
    production_type: "Profesional",
    description: "Actividad agrícola.",
    status: "pending",
    created_at: "2026-11-04T10:00:00Z",
    reason: "",
    legacy: true,
  };
  const approvedReq = {
    ...pendingReq,
    id: "00000000-0000-4000-8000-000000000029",
    activity_name: "Finca Aprobada",
    status: "approved",
  };
  mocks.load.mockResolvedValue([pendingReq, approvedReq]);

  mount(<ProducerRequestsAdmin />, {
    approved: false,
    admin: true,
    status: null,
  });

  fireEvent.click(
    await screen.findByRole("button", { name: "Revisar solicitud" }),
  );
  expect(
    screen.getByRole("button", { name: "Aprobar" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Rechazar" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Pedir información" }),
  ).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
  fireEvent.click(screen.getByText(/Solicitudes revisadas/));
  fireEvent.click(
    screen.getByRole("button", { name: "Consultar detalles" }),
  );
  expect(
    screen.getByRole("button", { name: "Revocar permiso" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Suspender" })).toBeNull();

  const actual = await vi.importActual<typeof service>(
    "../lib/producer-approval",
  );
  await expect(
    actual.reviewProducerRequest(
      pendingReq.id,
      "needs_info",
      "Falta un dato",
    ),
  ).rejects.toThrow("Esta acción no está disponible todavía.");
  await expect(
    actual.reviewProducerRequest(
      approvedReq.id,
      "suspended",
      "Incidencia",
    ),
  ).rejects.toThrow("Esta acción no está disponible todavía.");
});

test("needs_info and suspended actions are visible when sellerApplicationsV2Ready is true", async () => {
  config.sellerApplicationsV2Ready = true;
  const pendingReq = {
    id: "00000000-0000-4000-8000-000000000038",
    user_id: "00000000-0000-4000-8000-000000000099",
    applicant_name: "Mikel",
    activity_name: "Finca Mikel",
    locality: "Ustaritz",
    production_type: "Profesional",
    description: "Actividad agrícola.",
    status: "pending",
    created_at: "2026-11-04T10:00:00Z",
    reason: "",
    legacy: false,
    seller_mode: "professional",
  };
  const approvedReq = {
    ...pendingReq,
    id: "00000000-0000-4000-8000-000000000039",
    activity_name: "Finca Aprobada",
    status: "approved",
  };
  mocks.load.mockResolvedValue([pendingReq, approvedReq]);

  mount(<ProducerRequestsAdmin />, {
    approved: false,
    admin: true,
    status: null,
  });

  fireEvent.click(
    await screen.findByRole("button", { name: "Revisar solicitud" }),
  );
  expect(
    screen.getByRole("button", { name: "Pedir información" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
  fireEvent.click(screen.getByText(/Solicitudes revisadas/));
  fireEvent.click(
    screen.getByRole("button", { name: "Consultar detalles" }),
  );
  expect(
    screen.getByRole("button", { name: "Suspender" }),
  ).toBeInTheDocument();
});
