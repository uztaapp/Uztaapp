import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { AppContext, type AppContextValue } from "../app-context";
import config from "../../config/uzta-cloud.public.json";
import legal from "../../config/uzta-legal.public.json";
import { emptyCloudData } from "../lib/cloud-data";
import { setLanguage, type Language } from "../lib/language";
import {
  SELLER_TERMS_VERSION,
  acceptanceKeys,
  buildLegacyProducerPayload,
  isSafeHttpUrl,
  sellApplicationSchema,
} from "../lib/sell-application";
import { sellCopy } from "../lib/sell-copy";
import { Vender } from "./vender";

const mocks = vi.hoisted(() => ({
  send: vi.fn().mockResolvedValue(undefined),
  submitV2: vi.fn().mockResolvedValue(undefined),
  reply: vi.fn().mockResolvedValue(undefined),
  loadMyApp: vi.fn().mockResolvedValue(null),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("../lib/producer-approval", async (original) => ({
  ...(await original<typeof import("../lib/producer-approval")>()),
  sendProducerRequest: mocks.send,
  submitSellerApplicationV2: mocks.submitV2,
  replySellerApplication: mocks.reply,
  loadMySellerApplication: mocks.loadMyApp,
}));

const wasReady = config.producerApprovalsReady;
const wasV2Ready = config.sellerApplicationsV2Ready;

beforeEach(() => {
  config.producerApprovalsReady = true;
  config.sellerApplicationsV2Ready = false;
  setLanguage("es");
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  setLanguage("es");
  config.producerApprovalsReady = wasReady;
  config.sellerApplicationsV2Ready = wasV2Ready;
});

function mountVender({
  mode = "demo",
  userId = null,
  status = null,
  reason = null,
  applicationId = null,
  refresh = vi.fn().mockResolvedValue(undefined),
}: {
  mode?: "demo" | "cloud";
  userId?: string | null;
  status?:
    | "pending"
    | "needs_info"
    | "approved"
    | "rejected"
    | "suspended"
    | "revoked"
    | null;
  reason?: string | null;
  applicationId?: string | null;
  refresh?: ReturnType<typeof vi.fn>;
} = {}) {
  const data = emptyCloudData();
  data.sessionActive = mode === "demo" || !!userId;
  data.profile = {
    name: "Jon Etxeberria",
    email: "jon@example.test",
    location: "Bayona",
    language: "Español",
  };
  data.producerAccess = {
    approved: status === "approved",
    admin: false,
    status,
    reason,
    application_id: applicationId,
  };
  render(
    <AppContext.Provider
      value={
        {
          data,
          mode,
          userId,
          managedFarmId: null,
          busy: false,
          refresh,
          run: vi.fn(),
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Vender />
    </AppContext.Provider>,
  );
  return { refresh };
}

function fillCommonFields() {
  fireEvent.change(screen.getByLabelText("Nombre y apellidos"), {
    target: { value: "Jon Etxeberria" },
  });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: "jon@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Teléfono de contacto"), {
    target: { value: "+33 6 12 34 56 78" },
  });
  fireEvent.change(screen.getByLabelText("Municipio y ubicación"), {
    target: { value: "Ustaritz" },
  });
  fireEvent.change(screen.getByLabelText("Actividad"), {
    target: { value: "Huerta de temporada" },
  });
  fireEvent.change(screen.getByLabelText("Productos que deseas ofrecer"), {
    target: { value: "Tomates y lechugas frescas" },
  });
  fireEvent.change(screen.getByLabelText("Descripción de tu producción"), {
    target: { value: "Producción pequeña de temporada sin químicos." },
  });
}

function checkAllAcceptances() {
  const group = screen.getByRole("group", {
    name: "Aceptación expresa obligatoria",
  });
  for (const checkbox of within(group).getAllByRole("checkbox")) {
    fireEvent.click(checkbox);
  }
}

test("renders complete Sell on UZTA content in all four languages without mixing languages", () => {
  for (const lang of ["es", "fr", "en", "eu"] as Language[]) {
    setLanguage(lang);
    const copy = sellCopy[lang];
    const view = render(<Vender />);

    expect(
      screen.getByRole("heading", { level: 1, name: copy.heroTitle }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByText(/3\s*%|%\s*3/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/5\s*%|%\s*5/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(copy.priv.excludedText)).toBeInTheDocument();
    expect(screen.getByText(copy.responsibilityIntro)).toBeInTheDocument();
    expect(copy.faq).toHaveLength(10);
    expect(copy.approvalStates).toHaveLength(5);
    expect(
      screen.getByRole("link", { name: new RegExp(legal.contactEmail) }),
    ).toHaveAttribute("href", "mailto:" + legal.contactEmail);
    expect(
      screen.getByRole("link", { name: copy.termsLink }),
    ).toHaveAttribute("href", "/condiciones");
    expect(
      screen.getByRole("link", { name: copy.privacyLink }),
    ).toHaveAttribute("href", "/privacidad");

    if (lang !== "es") {
      expect(copy.heroTitle).not.toBe(sellCopy.es.heroTitle);
      expect(copy.responsibilityTitle).not.toBe(
        sellCopy.es.responsibilityTitle,
      );
      expect(copy.formTitle).not.toBe(sellCopy.es.formTitle);
    }
    view.unmount();
  }
});

test("all seven express acceptance checkboxes start unchecked and are mandatory", async () => {
  mountVender({ mode: "demo" });
  const group = screen.getByRole("group", {
    name: "Aceptación expresa obligatoria",
  });
  const boxes = within(group).getAllByRole("checkbox");
  expect(boxes).toHaveLength(acceptanceKeys.length);
  for (const box of boxes) expect(box).not.toBeChecked();

  fillCommonFields();
  fireEvent.change(screen.getByLabelText("Nombre de la explotación o marca"), {
    target: { value: "Huerta Ustaritz" },
  });
  fireEvent.change(
    screen.getByLabelText("Documentación disponible para verificar tu actividad"),
    { target: { value: "Registro de explotación disponible" } },
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Enviar solicitud de incorporación" }),
  );
  expect(await screen.findByText(/Debes aceptar expresamente/)).toBeVisible();
  expect(mocks.send).not.toHaveBeenCalled();
});

test("form adapts fields and commission rate between professional (3 %) and private (5 %)", () => {
  mountVender({ mode: "demo" });
  expect(
    screen.getByLabelText("Nombre de la explotación o marca"),
  ).toBeInTheDocument();
  expect(
    screen.queryByLabelText(
      "Justificación de producción propia y excedentes reales",
    ),
  ).toBeNull();
  expect(screen.getByText(/modalidad: 3 %/)).toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", {
      name: "Particular con excedentes (5 % previsto)",
    }),
  );
  expect(
    screen.getByLabelText("Nombre del huerto o espacio (opcional)"),
  ).toBeInTheDocument();
  expect(
    screen.getByLabelText(
      "Justificación de producción propia y excedentes reales",
    ),
  ).toBeInTheDocument();
  expect(screen.getByText(/modalidad: 5 %/)).toBeInTheDocument();
});

test("rejects unsafe URL schemes and validates demo mode honestly without saving or granting access", async () => {
  mountVender({ mode: "demo" });
  expect(isSafeHttpUrl("https://example.com")).toBe(true);
  expect(isSafeHttpUrl("http://example.com")).toBe(true);
  expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
  expect(isSafeHttpUrl("data:text/html,test")).toBe(false);

  fillCommonFields();
  fireEvent.change(screen.getByLabelText("Nombre de la explotación o marca"), {
    target: { value: "Huerta Ustaritz" },
  });
  fireEvent.change(
    screen.getByLabelText("Página web o redes sociales (opcional)"),
    { target: { value: "javascript:alert(1)" } },
  );
  fireEvent.change(
    screen.getByLabelText("Documentación disponible para verificar tu actividad"),
    { target: { value: "Ficha de explotación" } },
  );
  checkAllAcceptances();
  fireEvent.click(
    screen.getByRole("button", { name: "Enviar solicitud de incorporación" }),
  );
  expect(
    await screen.findByText("La URL debe empezar por http:// o https://."),
  ).toBeInTheDocument();

  fireEvent.change(
    screen.getByLabelText("Página web o redes sociales (opcional)"),
    { target: { value: "https://huerta.example.test" } },
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Enviar solicitud de incorporación" }),
  );
  expect(
    await screen.findByText(/No se ha guardado ninguna solicitud ni concedido/),
  ).toBeInTheDocument();
  expect(mocks.send).not.toHaveBeenCalled();
});

test("signed-out cloud visitor sees sign-in notice and disabled submit button", () => {
  mountVender({ mode: "cloud", userId: null });
  expect(
    screen.getByText(/necesitas iniciar sesión con tu cuenta de UZTA/),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Enviar solicitud de incorporación" }),
  ).toBeDisabled();
  expect(mocks.send).not.toHaveBeenCalled();
});

test("signed-in cloud user submits private surplus application through existing RPC with consent stamp", async () => {
  const { refresh } = mountVender({
    mode: "cloud",
    userId: "user-123",
    status: null,
  });
  fireEvent.click(
    screen.getByRole("button", {
      name: "Particular con excedentes (5 % previsto)",
    }),
  );
  fillCommonFields();
  fireEvent.change(
    screen.getByLabelText(
      "Justificación de producción propia y excedentes reales",
    ),
    {
      target: {
        value: "Huerto familiar de 40 m2 con excedentes de tomates en verano.",
      },
    },
  );
  fireEvent.change(
    screen.getByLabelText(
      "Información adicional para verificar que no hay reventa",
    ),
    {
      target: {
        value: "Puedo mostrar fotos del huerto en la verificación.",
      },
    },
  );
  checkAllAcceptances();
  fireEvent.click(
    screen.getByRole("button", { name: "Enviar solicitud de incorporación" }),
  );

  await waitFor(() => expect(mocks.send).toHaveBeenCalledTimes(1));
  const sent = mocks.send.mock.calls[0][0];
  expect(sent.locality).toBe("Ustaritz");
  expect(sent.production).toContain("Particular");
  expect(sent.description).toContain("5 % previsto");
  expect(sent.description).toContain(SELLER_TERMS_VERSION);
  expect(sent.description).not.toContain("+33 6 12 34 56 78");
  expect(sent.description).not.toContain("jon@example.test");
  await waitFor(() => expect(refresh).toHaveBeenCalled());
});

test("existing pending, approved, and revoked server statuses block duplicate submissions", () => {
  mountVender({ mode: "cloud", userId: "u1", status: "pending" });
  expect(
    screen.getByText("Tu solicitud está pendiente de aprobación"),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Enviar solicitud de incorporación" }),
  ).toBeNull();
  cleanup();

  mountVender({ mode: "cloud", userId: "u1", status: "approved" });
  expect(
    screen.getByText("Tu cuenta ya está aprobada para vender"),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Ir a mi panel" }),
  ).toHaveAttribute("href", "/perfil");
  cleanup();

  mountVender({ mode: "cloud", userId: "u1", status: "revoked" });
  expect(
    screen.getByText("Tu permiso de vendedor está revocado o suspendido"),
  ).toBeInTheDocument();
});

test("legacy RPC payload keeps consent stamp even when text approaches 2000 chars", () => {
  const valid = sellApplicationSchema.parse({
    fullName: "Ana",
    farmName: "Finca Ana",
    email: "ana@example.test",
    phone: "600123456",
    municipality: "Bayona",
    mode: "professional",
    activity: "Agricultura",
    products: "A".repeat(400),
    description: "B".repeat(1200),
    surplusJustification: "",
    website: "https://ana.example.test",
    documentation: "C".repeat(500),
    acceptances: {
      truthful: true,
      meetsRequirements: true,
      productResponsibility: true,
      legalCompliance: true,
      understandsPlatform: true,
      acceptsCommission: true,
      understandsHandling: true,
    },
  });
  const payload = buildLegacyProducerPayload(valid, "2026-12-26T12:00:00.000Z");
  expect(payload.description.length).toBeLessThanOrEqual(2000);
  expect(payload.description).toContain(SELLER_TERMS_VERSION);
  expect(payload.description).toContain("2026-12-26T12:00:00.000Z");
  expect(payload.description).toContain("3 % previsto");
});

test("v2 structured submission calls server RPC when sellerApplicationsV2Ready is enabled", async () => {
  config.sellerApplicationsV2Ready = true;
  mountVender({ mode: "cloud", userId: "user-123", status: null });
  fillCommonFields();
  fireEvent.change(screen.getByLabelText("Nombre de la explotación o marca"), {
    target: { value: "Huerta Ustaritz" },
  });
  fireEvent.change(
    screen.getByLabelText("Documentación disponible para verificar tu actividad"),
    { target: { value: "Registro de explotación" } },
  );
  checkAllAcceptances();
  fireEvent.click(
    screen.getByRole("button", { name: "Enviar solicitud de incorporación" }),
  );
  await waitFor(() => expect(mocks.submitV2).toHaveBeenCalledTimes(1));
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.submitV2.mock.calls[0][1]).toBe(SELLER_TERMS_VERSION);
});

test("needs_info status shows reply form and submits applicant clarification", async () => {
  config.sellerApplicationsV2Ready = true;
  const appId = "00000000-0000-4000-8000-000000000088";
  mocks.loadMyApp.mockResolvedValueOnce({
    id: appId,
    status: "needs_info",
    seller_mode: "private",
    applicant_name: "Jon",
    locality: "Ustaritz",
    activity_name: "Jon",
    production_type: "Particular",
    description: "Huerto",
    surplus_justification: "Huerto familiar pequeño",
    documentation_notes: "Fotos",
    reason: "Indica los metros aproximados del huerto",
    legacy: false,
    created_at: "2026-12-26T10:00:00Z",
    events: [],
  });
  const { refresh } = mountVender({
    mode: "cloud",
    userId: "user-123",
    status: "needs_info",
    applicationId: appId,
  });
  expect(
    await screen.findByText(/Indica los metros aproximados del huerto/),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Tu respuesta"), {
    target: { value: "Son 35 metros cuadrados de uso familiar." },
  });
  fireEvent.click(screen.getByRole("button", { name: "Enviar respuesta" }));
  await waitFor(() =>
    expect(mocks.reply).toHaveBeenCalledWith(
      appId,
      "Son 35 metros cuadrados de uso familiar.",
      {},
    ),
  );
  await waitFor(() => expect(refresh).toHaveBeenCalled());
});

test("suspended status blocks new submissions and links to pending orders", () => {
  mountVender({
    mode: "cloud",
    userId: "u1",
    status: "suspended",
    reason: "Incidencia en revisión",
  });
  expect(
    screen.getByText("Tu cuenta de vendedor está suspendida temporalmente"),
  ).toBeInTheDocument();
  expect(screen.getByText(/Incidencia en revisión/)).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Ver pedidos pendientes" }),
  ).toHaveAttribute("href", "/pedidos");
});

