import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AppContext, type AppContextValue } from "../app-context";
import { seedStore, type Product } from "../lib/local-model";
import { Gestion } from "./gestion";
import { setLanguage, t, type Language } from "../lib/language";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
vi.mock("../components/store-location-picker", () => ({
  default: () => <div aria-label="Mapa de ubicación" />,
}));
const generateProductTranslations = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("../components/product-text", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../components/product-text")>();
  return { ...actual, generateProductTranslations };
});

afterEach(() => {
  cleanup();
  setLanguage("es");
  vi.resetAllMocks();
});

function makeProducts(): Product[] {
  const base = seedStore().products[0];
  return [
    {
      ...base,
      id: "p-avail",
      farmId: "urki",
      name: "Tomates",
      description: "Recogidos esta mañana",
      priceCents: 350,
      unit: "kg",
      stock: 8,
      active: true,
      featured: true,
      availability: "available",
      photoPath: "owner/urki/p-avail/photo.webp",
      crop: [1, 2, 3, 4],
    },
    {
      ...base,
      id: "p-sold",
      farmId: "urki",
      name: "Acelgas",
      description: "",
      priceCents: 200,
      unit: "unidad",
      stock: 0,
      active: true,
      featured: false,
      availability: "sold_out",
    },
    {
      ...base,
      id: "p-upcoming",
      farmId: "urki",
      name: "Cerezas",
      description: "",
      priceCents: 500,
      unit: "kg",
      stock: 0,
      active: true,
      featured: false,
      availability: "upcoming",
      expectedAvailableOn: "2027-06-01",
    },
    {
      ...base,
      id: "p-withdrawn",
      farmId: "urki",
      name: "Calabazas",
      description: "De invierno",
      priceCents: 400,
      unit: "unidad",
      stock: 4,
      active: false,
      featured: false,
      availability: "available",
    },
  ];
}

function mountGestion(
  run = vi.fn().mockResolvedValue(true),
  products = makeProducts(),
) {
  const data = seedStore();
  data.products = products;
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  return render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "demo",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" />
    </AppContext.Provider>,
  );
}

test("filters products by available, sold out, upcoming, and withdrawn with real counts", () => {
  mountGestion();
  expect(screen.getByRole("button", { name: "Todos (4)" })).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Disponibles (1)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Agotados (1)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Próximamente (1)" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Retirados (1)" }),
  ).toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Disponibles (1)" }));
  expect(screen.getByText("Tomates")).toBeInTheDocument();
  expect(screen.queryByText("Acelgas")).toBeNull();
  expect(screen.queryByText("Cerezas")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Agotados (1)" }));
  expect(screen.getByText("Acelgas")).toBeInTheDocument();
  expect(screen.queryByText("Tomates")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Próximamente (1)" }));
  expect(screen.getByText("Cerezas")).toBeInTheDocument();
  expect(screen.queryByText("Acelgas")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Retirados (1)" }));
  expect(screen.getByText("Calabazas")).toBeInTheDocument();
  expect(screen.getByText("Retirado")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Volver a publicar" }),
  ).toBeInTheDocument();
});

test("editing price preserves unmodified product fields including photoPath, crop, description, featured, and active", async () => {
  const run = vi.fn().mockResolvedValue(true);
  mountGestion(run);

  fireEvent.click(screen.getByRole("button", { name: "Disponibles (1)" }));
  fireEvent.click(screen.getByRole("button", { name: "Editar" }));
  fireEvent.change(screen.getByLabelText("Precio (€)"), {
    target: { value: "4.25" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar producto" }));

  await waitFor(() => expect(run).toHaveBeenCalledOnce());
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "product",
    value: {
      id: "p-avail",
      name: "Tomates",
      description: "Recogidos esta mañana",
      priceCents: 425,
      unit: "kg",
      stock: 8,
      active: true,
      featured: true,
      photoPath: "owner/urki/p-avail/photo.webp",
      crop: [1, 2, 3, 4],
    },
  });
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Producto guardado.",
  );
});

test("prevents duplicate withdraw and republish submissions on rapid double clicks", async () => {
  let resolveRun: (value: boolean) => void = () => {};
  const run = vi.fn<(command: unknown) => Promise<boolean>>(
    () =>
      new Promise<boolean>((resolve) => {
        resolveRun = resolve;
      }),
  );
  mountGestion(run);

  // Withdraw double click
  fireEvent.click(screen.getByRole("button", { name: "Disponibles (1)" }));
  fireEvent.click(screen.getByRole("button", { name: "Retirar" }));
  const confirm = screen.getByRole("button", { name: "Retirar del catálogo" });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run).toHaveBeenCalledWith({
    type: "withdraw-product",
    id: "p-avail",
  });
  await act(async () => resolveRun(true));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Producto retirado del catálogo.",
  );

  // Republish double click
  run.mockClear();
  fireEvent.click(screen.getByRole("button", { name: "Retirados (1)" }));
  const republish = screen.getByRole("button", { name: "Volver a publicar" });
  fireEvent.click(republish);
  fireEvent.click(republish);
  expect(run).toHaveBeenCalledTimes(1);
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "product",
    value: {
      id: "p-withdrawn",
      active: true,
      priceCents: 400,
      stock: 4,
      description: "De invierno",
    },
  });
  await act(async () => resolveRun(true));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Producto vuelto a publicar.",
  );
});

test.each(["es", "fr", "eu", "en"])(
  "new producer panel and product management labels are translated in %s",
  (language) => {
    setLanguage(language as Language);
    const keys = [
      "Agotados",
      "Retirados",
      "Retirado",
      "Próximas recogidas",
      "Preparación de recogidas",
      "Recogida en curso",
      "Por franja",
      "Lista completa",
      "No hay recogidas pendientes.",
      "No hay productos en este estado.",
      "Filtrar productos",
      "Entrega confirmada.",
      "Reserva cancelada. Las existencias han sido devueltas.",
      "Volver a publicar",
      "Producto vuelto a publicar.",
      "Sí",
      "¿Producto ecológico / bio?",
      "Marcado automáticamente como ecológico según tu explotación.",
      "Puedes cambiarlo para este producto antes de publicarlo.",
      "En modo nube el estado ecológico por producto aún no se guarda; de momento se muestra el de tu explotación.",
    ];
    for (const key of keys) {
      const value = t(key);
      expect(value).toBeTruthy();
      if (language !== "es") expect(value).not.toBe(key);
    }
    const expectedNo: Record<Language, string> = {
      es: "No",
      fr: "Non",
      en: "No",
      eu: "Ez",
    };
    expect(t("No")).toBe(expectedNo[language as Language]);
  },
);

test("Mi tienda places Producción ecológica dropdown right below farm name and saves yes/no", async () => {
  const run = vi.fn().mockResolvedValue(true);
  const data = seedStore();
  data.farms[0].ecological = true;
  data.farms[0].sellerType = "professional";
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "demo",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="tienda" />
    </AppContext.Provider>,
  );

  const nameInput = screen.getByLabelText("Nombre de la explotación");
  const ecoSelect = screen.getByLabelText(
    "Producción ecológica",
  ) as HTMLSelectElement;
  const locationInput = screen.getByLabelText("Ubicación");
  expect(ecoSelect.tagName).toBe("SELECT");
  expect(ecoSelect).toHaveValue("yes");
  expect(
    Array.from(ecoSelect.options).map((option) => option.textContent),
  ).toEqual(["Sí", "No"]);

  const nameLabel = nameInput.closest("label")!;
  const ecoLabel = ecoSelect.closest("label")!;
  const locationLabel = locationInput.closest("label")!;
  expect(nameLabel.nextElementSibling).toBe(ecoLabel);
  expect(ecoLabel.nextElementSibling).toBe(locationLabel);

  fireEvent.change(ecoSelect, { target: { value: "no" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar tienda" }));
  await waitFor(() => expect(run).toHaveBeenCalledOnce());
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "farm",
    value: { id: "urki", ecological: false },
  });
});

test.each([
  { farmEco: true, expected: "yes", override: "no", savedEco: false },
  { farmEco: false, expected: "no", override: "yes", savedEco: true },
])(
  "Añadir producto shows bio banner below description and defaults from farm.ecological=$farmEco",
  async ({ farmEco, expected, override, savedEco }) => {
    const run = vi.fn().mockResolvedValue(true);
    const data = seedStore();
    data.farms[0].ecological = farmEco;
    data.producerAccess = { approved: true, admin: false, status: "approved" };
    render(
      <AppContext.Provider
        value={
          {
            data,
            managedFarmId: "urki",
            mode: "demo",
            busy: false,
            run,
            show: vi.fn(),
          } as unknown as AppContextValue
        }
      >
        <Gestion section="productos" create />
      </AppContext.Provider>,
    );

    const descriptionInput = await screen.findByLabelText(
      "Descripción del producto",
    );
    const banner = screen.getByRole("group", {
      name: "¿Producto ecológico / bio?",
    });
    expect(descriptionInput.closest("label")!.nextElementSibling).toBe(banner);

    const bioSelect = screen.getByLabelText("¿Producto ecológico / bio?", {
      selector: "select",
    }) as HTMLSelectElement;
    expect(bioSelect).toHaveValue(expected);
    if (farmEco) {
      expect(
        screen.getByText(
          "Marcado automáticamente como ecológico según tu explotación.",
        ),
      ).toBeInTheDocument();
    }

    fireEvent.change(bioSelect, { target: { value: override } });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Manzanas" },
    });
    fireEvent.change(screen.getByLabelText("Precio (€)"), {
      target: { value: "3.00" },
    });
    fireEvent.change(screen.getByLabelText("Existencias"), {
      target: { value: "5" },
    });
    fireEvent.change(screen.getByLabelText("Disponibilidad"), {
      target: { value: "available" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Publicar producto" }));

    await waitFor(() => expect(run).toHaveBeenCalledOnce());
    expect(run.mock.calls[0][0]).toMatchObject({
      type: "product",
      value: { name: "Manzanas", ecological: savedEco },
    });
  },
);

test("Añadir producto in cloud mode lets producer override bio status when productEcologicalReady is true", async () => {
  const run = vi.fn().mockResolvedValue(true);
  const data = seedStore();
  data.farms[0].ecological = true;
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "cloud",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" create />
    </AppContext.Provider>,
  );

  const bioSelect = await screen.findByLabelText("¿Producto ecológico / bio?", {
    selector: "select",
  });
  expect(bioSelect).toHaveValue("yes");
  expect(bioSelect).toBeEnabled();
  expect(
    screen.getByText(
      "Marcado automáticamente como ecológico según tu explotación.",
    ),
  ).toBeInTheDocument();

  fireEvent.change(bioSelect, { target: { value: "no" } });
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Tomates de invernadero" },
  });
  fireEvent.change(screen.getByLabelText("Precio (€)"), {
    target: { value: "2.80" },
  });
  fireEvent.change(screen.getByLabelText("Existencias"), {
    target: { value: "8" },
  });
  fireEvent.change(screen.getByLabelText("Disponibilidad"), {
    target: { value: "available" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Publicar producto" }));

  await waitFor(() => expect(run).toHaveBeenCalledOnce());
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "product",
    value: { name: "Tomates de invernadero", ecological: false },
  });
});

test("cloud product save triggers non-blocking translation generation only when active text changes or on republish", async () => {
  const products = makeProducts();
  const data = seedStore();
  data.products = products;
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  const run = vi.fn().mockResolvedValue(true);

  const { unmount } = render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "cloud",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" />
    </AppContext.Provider>,
  );

  // Edit active product price only -> must NOT trigger translation generation
  fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]);
  fireEvent.change(screen.getByLabelText("Precio (€)"), {
    target: { value: "4.00" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar producto" }));
  await waitFor(() => expect(run).toHaveBeenCalledTimes(1));
  expect(generateProductTranslations).not.toHaveBeenCalled();

  // Edit active product name -> MUST trigger translation generation even if provider fails later
  generateProductTranslations.mockResolvedValueOnce(undefined);
  fireEvent.click(screen.getAllByRole("button", { name: "Editar" })[0]);
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Tomates ecológicos" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar producto" }));
  await waitFor(() =>
    expect(generateProductTranslations).toHaveBeenCalledWith("p-avail"),
  );
  expect(screen.getByText("Producto guardado.")).toBeInTheDocument();
  unmount();

  // Republishing a withdrawn product triggers translation generation
  generateProductTranslations.mockClear();
  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "cloud",
          busy: false,
          run: vi.fn().mockResolvedValue(true),
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" />
    </AppContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Retirados (1)" }));
  fireEvent.click(screen.getByRole("button", { name: "Volver a publicar" }));
  await waitFor(() =>
    expect(generateProductTranslations).toHaveBeenCalledWith("p-withdrawn"),
  );
});

test("legacy hidden product warning does not appear while creating a new product and only appears on the legacy product itself", async () => {
  const data = seedStore();
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  const legacyProduct: Product = {
    id: "f35ed59b-b0e2-404b-a2b1-57b8f37ed24c",
    farmId: "urki",
    name: "Producto ejemplo heredado",
    priceCents: 200,
    unit: "kg",
    category: "Verduras",
    stock: 3,
    availability: "available",
    crop: [0, 0, 0, 0],
    featured: false,
    active: false,
    catalogVisible: false,
  };
  data.products = [legacyProduct];
  const run = vi.fn().mockResolvedValue(true);
  const warning =
    "El producto de prueba heredado está oculto del catálogo. Crea un producto real nuevo.";

  const { unmount } = render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "cloud",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" create />
    </AppContext.Provider>,
  );

  const dialog = await screen.findByRole("dialog");
  await screen.findByLabelText("Nombre");
  expect(dialog.textContent).not.toContain(warning);
  // Global header and live status regions must not emit the legacy warning while creating.
  for (const status of screen.queryAllByRole("status")) {
    expect(status.textContent).not.toContain(warning);
  }
  unmount();

  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "cloud",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" />
    </AppContext.Provider>,
  );

  const cardWarning = screen.getByText(warning);
  expect(cardWarning.closest("details")).not.toBeNull();
  expect(cardWarning.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(screen.getByRole("button", { name: "Retirados (1)" }));
  expect(screen.getByText(warning)).toBeVisible();

  // Republishing a hidden legacy example product must be blocked.
  fireEvent.click(screen.getByRole("button", { name: "Volver a publicar" }));
  expect(run).not.toHaveBeenCalled();

  // Opening the legacy product in the editor shows the warning inside the dialog.
  fireEvent.click(screen.getByRole("button", { name: "Editar" }));
  expect(screen.getAllByText(warning).length).toBeGreaterThanOrEqual(2);
});

test("Inicio bottom sell banner omits 3% and 5% in ES, FR, EN, and EU", async () => {
  const { sellCopy } = await import("../lib/sell-copy");
  for (const lang of ["es", "fr", "en", "eu"] as const) {
    const text = sellCopy[lang].homeCtaText;
    expect(text).not.toMatch(/\b[35]\s*%|%\s*[35]\b/);
    expect(text.trim().length).toBeGreaterThan(10);
  }
});

test("demo mode saves and re-edits both ecological and non-ecological products", async () => {
  const saved: Product[] = [];
  const data = seedStore();
  data.farms[0].ecological = false;
  data.producerAccess = { approved: true, admin: false, status: "approved" };
  const run = vi.fn().mockImplementation(async (cmd) => {
    if (cmd.type === "product") {
      const idx = saved.findIndex((p) => p.id === cmd.value.id);
      if (idx >= 0) saved[idx] = cmd.value;
      else saved.push(cmd.value);
    }
    return true;
  });

  for (const choice of [
    { name: "Pimiento eco", value: "yes", expectedEco: true },
    { name: "Calabaza normal", value: "no", expectedEco: false },
  ]) {
    const { unmount } = render(
      <AppContext.Provider
        value={
          {
            data,
            managedFarmId: "urki",
            mode: "demo",
            busy: false,
            run,
            show: vi.fn(),
          } as unknown as AppContextValue
        }
      >
        <Gestion section="productos" create />
      </AppContext.Provider>,
    );
    const bioSelect = await screen.findByLabelText("¿Producto ecológico / bio?", {
      selector: "select",
    });
    expect(bioSelect).not.toBeDisabled();
    fireEvent.change(bioSelect, { target: { value: choice.value } });
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: choice.name },
    });
    fireEvent.change(screen.getByLabelText("Precio (€)"), {
      target: { value: "2.50" },
    });
    fireEvent.change(screen.getByLabelText("Existencias"), {
      target: { value: "4" },
    });
    fireEvent.change(screen.getByLabelText("Disponibilidad"), {
      target: { value: "available" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Publicar producto" }));
    await waitFor(() =>
      expect(saved.some((p) => p.name === choice.name)).toBe(true),
    );
    expect(saved.find((p) => p.name === choice.name)?.ecological).toBe(
      choice.expectedEco,
    );
    unmount();
  }

  // Re-open both products in edit mode and confirm persisted ecological values.
  data.products = saved;
  render(
    <AppContext.Provider
      value={
        {
          data,
          managedFarmId: "urki",
          mode: "demo",
          busy: false,
          run,
          show: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <Gestion section="productos" />
    </AppContext.Provider>,
  );
  const editButtons = screen.getAllByRole("button", { name: "Editar" });
  fireEvent.click(editButtons[0]);
  expect(
    screen.getByLabelText("¿Producto ecológico / bio?", { selector: "select" }),
  ).toHaveValue("yes");
  fireEvent.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
  fireEvent.click(editButtons[1]);
  expect(
    screen.getByLabelText("¿Producto ecológico / bio?", { selector: "select" }),
  ).toHaveValue("no");
});

