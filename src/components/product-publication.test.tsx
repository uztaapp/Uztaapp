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
import { seedStore } from "../lib/local-model";
import { Gestion } from "../pages/gestion";
vi.mock("../lib/recognition-photo", () => ({
  recognitionPhoto: async () => "jpeg",
}));
const identify = vi.hoisted(() => vi.fn());
vi.mock("../lib/product-identification", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../lib/product-identification")>();
  return { ...actual, identifyProduct: identify };
});
vi.mock("../lib/image-optimize", () => ({
  optimizeImage: async () => ({
    full: new Blob(["pixels"], { type: "image/webp" }),
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
}));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("the redesigned editor keeps all categories and can be dismissed without publishing", async () => {
  const data = seedStore();
  const run = vi.fn();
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
  const dialog = await screen.findByRole("dialog", { name: "Añadir producto" });
  expect(
    screen.getByRole("heading", { name: "Añadir producto" }),
  ).toHaveFocus();
  expect(screen.getByText("Que entre por los ojos")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Hacer una foto" }),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Elegir una imagen" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Frutas" }));
  expect(screen.getByLabelText("Categoría")).toHaveValue("Frutas");
  fireEvent.change(screen.getByLabelText("Categoría"), {
    target: { value: "Miel" },
  });
  expect(screen.getByLabelText("Categoría")).toHaveValue("Miel");
  expect(
    screen.getByLabelText("Categoría").querySelectorAll("option"),
  ).toHaveLength(14);
  fireEvent(dialog, new Event("cancel", { cancelable: true }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe("hidden");
  expect(run).not.toHaveBeenCalled();
});
test.each(["suggest", "manual", "offline"])(
  "publication with recognition outcome %s",
  async (outcome) => {
    const data = seedStore();
    data.producerAccess = { approved: true, admin: false, status: "approved" };
    const run = vi.fn().mockResolvedValue(true);
    let finish: () => void = () => {};
    identify.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          finish = () =>
            outcome === "offline"
              ? reject(Error("offline"))
              : resolve({
                  name: "Tomates",
                  category: "Verduras",
                  confidence: 0.9,
                });
        }),
    );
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
    expect(await screen.findByLabelText("Precio (€)")).toHaveValue(null);
    expect(screen.getByLabelText("Existencias")).toHaveValue(null);
    fireEvent.change(screen.getByLabelText("Precio (€)"), {
      target: { value: "8.20" },
    });
    fireEvent.change(screen.getByLabelText("Existencias"), {
      target: { value: "9" },
    });
    fireEvent.change(screen.getByLabelText("Disponibilidad"), {
      target: { value: "available" },
    });
    const camera = screen.getByLabelText("Hacer foto", { selector: "input" });
    const gallery = screen.getByLabelText("Elegir fotografía", {
      selector: "input",
    });
    const cameraClick = vi.spyOn(camera, "click");
    const galleryClick = vi.spyOn(gallery, "click");
    fireEvent.click(screen.getByRole("button", { name: "Hacer una foto" }));
    fireEvent.click(screen.getByRole("button", { name: "Elegir una imagen" }));
    expect(cameraClick).toHaveBeenCalledOnce();
    expect(galleryClick).toHaveBeenCalledOnce();
    expect(camera).toHaveAttribute("capture", "environment");
    expect(gallery).not.toHaveAttribute("capture");
    fireEvent.change(camera, {
      target: {
        files: [new File(["camera"], "camera.jpg", { type: "image/jpeg" })],
      },
    });
    await waitFor(() => expect(identify).toHaveBeenCalledOnce());
    if (outcome !== "suggest") {
      fireEvent.change(screen.getByLabelText("Nombre"), {
        target: { value: "Nombre revisado" },
      });
      fireEvent.change(screen.getByLabelText("Categoría"), {
        target: { value: "Frutas" },
      });
    }
    await act(async () => finish());
    if (outcome === "suggest") {
      fireEvent.click(
        await screen.findByRole("button", { name: "Usar estas sugerencias" }),
      );
    }
    if (outcome === "offline") {
      await screen.findByText(/No se pudo analizar la foto/);
      expect(
        screen.getByRole("button", { name: "Reintentar análisis" }),
      ).toBeInTheDocument();
    }
    expect(screen.getByLabelText("Nombre")).toHaveValue(
      outcome === "suggest" ? "Tomates" : "Nombre revisado",
    );
    expect(screen.getByLabelText("Categoría")).toHaveValue(
      outcome === "suggest" ? "Verduras" : "Frutas",
    );
    expect(screen.getByLabelText("Precio (€)")).toHaveValue(8.2);
    expect(screen.getByLabelText("Existencias")).toHaveValue(9);
    fireEvent.change(screen.getByLabelText("Nombre"), {
      target: { value: "Nombre revisado" },
    });
    fireEvent.change(screen.getByLabelText("Descripción del producto"), {
      target: { value: "Descripción revisada" },
    });
    fireEvent.change(screen.getByLabelText("Categoría"), {
      target: { value: "Otros" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Publicar producto" }));
    await waitFor(() => expect(run).toHaveBeenCalledOnce());
    expect(run.mock.calls[0][0]).toMatchObject({
      type: "product",
      value: {
        name: "Nombre revisado",
        description: "Descripción revisada",
        category: "Otros",
        priceCents: 820,
        stock: 9,
      },
    });
  },
);

test("shared pickup hours can be set and adjusted while publishing a product", async () => {
  const data = seedStore();
  data.farms[0].openingHours = [];
  const run = vi.fn().mockResolvedValue(true);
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
  expect(
    await screen.findByText("Este horario es común para todos tus productos."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Lunes a viernes" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Editar horario de Viernes" }),
  );
  fireEvent.change(screen.getByLabelText("Cierre de Viernes"), {
    target: { value: "18:00" },
  });
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Tomates nuevos" },
  });
  fireEvent.change(screen.getByLabelText("Precio (€)"), {
    target: { value: "3.50" },
  });
  fireEvent.change(screen.getByLabelText("Existencias"), {
    target: { value: "4" },
  });
  fireEvent.change(screen.getByLabelText("Disponibilidad"), {
    target: { value: "available" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Publicar producto" }));
  await waitFor(() => expect(run).toHaveBeenCalledOnce());
  expect(run.mock.calls[0][0]).toMatchObject({
    type: "product",
    value: { name: "Tomates nuevos" },
    openingHours: [
      ...[1, 2, 3, 4].map((day) => ({ day, start: "10:00", end: "15:00" })),
      { day: 5, start: "10:00", end: "18:00" },
    ],
  });
});
