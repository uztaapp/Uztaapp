import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ProductSuggestions } from "./product-suggestions";
import {
  IDENTIFICATION_MESSAGES,
  ProductIdentificationError,
} from "../lib/product-identification";

const identify = vi.hoisted(() => vi.fn());
vi.mock("../lib/product-identification", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../lib/product-identification")>();
  return { ...actual, identifyProduct: identify };
});
vi.mock("../lib/recognition-photo", () => ({
  recognitionPhoto: async (file: File) => file.name,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
});

test("requires explicit confirmation before applying, allows dismiss, and ignores stale responses", async () => {
  let stale: (value: unknown) => void = () => {};
  identify.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        stale = resolve;
      }),
  );
  identify.mockResolvedValueOnce({
    name: "Poires",
    category: "Frutas",
    confidence: 0.95,
  });
  const apply = vi.fn();
  const view = (name: string) => (
    <ProductSuggestions
      photo={new File(["pixels"], name)}
      farmId="farm"
      onApply={apply}
    />
  );
  const { rerender } = render(view("old"));
  await waitFor(() => expect(identify).toHaveBeenCalledTimes(1));
  rerender(view("new"));

  await screen.findByText("Poires");
  expect(screen.getByText(/95%/)).toBeInTheDocument();
  expect(apply).not.toHaveBeenCalled();

  await act(async () =>
    stale({ name: "Old", category: "Otros", confidence: 1 }),
  );
  expect(screen.getByText("Poires")).toBeInTheDocument();
  expect(screen.queryByText("Old")).not.toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", { name: "Usar estas sugerencias" }),
  );
  expect(apply).toHaveBeenCalledExactlyOnceWith({
    name: "Poires",
    category: "Frutas",
    confidence: 0.95,
  });
  expect(
    screen.getByText(/Puedes corregir cualquier campo antes de guardar/),
  ).toBeInTheDocument();

  identify.mockResolvedValueOnce({
    name: "Manzanas",
    category: "Frutas",
    confidence: 0.88,
  });
  rerender(view("dismiss-me"));
  await screen.findByText("Manzanas");
  fireEvent.click(
    screen.getByRole("button", { name: "Descartar sugerencias" }),
  );
  expect(apply).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Manzanas")).not.toBeInTheDocument();
});

test("shows differentiated error, allows retry, and prevents duplicate requests while analyzing", async () => {
  identify.mockRejectedValueOnce(
    new ProductIdentificationError("network", IDENTIFICATION_MESSAGES.network),
  );
  let resolveRetry: (value: unknown) => void = () => {};
  identify.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveRetry = resolve;
      }),
  );

  const photo = new File(["pixels"], "retry.jpg");
  const apply = vi.fn();
  render(<ProductSuggestions photo={photo} farmId="farm" onApply={apply} />);

  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(/Sin conexión con el servicio de IA/);

  const retry = screen.getByRole("button", { name: "Reintentar análisis" });
  fireEvent.click(retry);
  fireEvent.click(retry);
  await waitFor(() => expect(identify).toHaveBeenCalledTimes(2));
  expect(screen.getByText("Analizando fotografía…")).toBeInTheDocument();

  await act(async () =>
    resolveRetry({
      name: "Queso",
      category: "Lácteos",
      confidence: 0.82,
    }),
  );
  await screen.findByText("Queso");
  expect(apply).not.toHaveBeenCalled();
});

test("does not leak unknown provider errors and shows manual fallback message", async () => {
  identify.mockRejectedValueOnce(Error("secret internal stack trace"));
  render(
    <ProductSuggestions
      photo={new File(["pixels"], "fail.jpg")}
      farmId="farm"
      onApply={vi.fn()}
    />,
  );
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent(/No se pudo analizar la foto/);
  expect(alert).not.toHaveTextContent(/secret internal/);
});

test("aborts with timeout error message after 18 seconds", async () => {
  vi.useFakeTimers();
  identify.mockImplementationOnce(() => new Promise(() => {}));
  render(
    <ProductSuggestions
      photo={new File(["pixels"], "slow.jpg")}
      farmId="farm"
      onApply={vi.fn()}
    />,
  );
  await act(async () => {
    await Promise.resolve();
    vi.advanceTimersByTime(18_000);
  });
  expect(screen.getByRole("alert")).toHaveTextContent(/tardó demasiado/);
  expect(
    screen.getByRole("button", { name: "Reintentar análisis" }),
  ).toBeInTheDocument();
});

test("renders optional description and unit, and marks null unit as manual selection", async () => {
  const apply = vi.fn();
  identify.mockResolvedValueOnce({
    name: "Huevos",
    category: "Huevos",
    description: "Docena de huevos en estuche.",
    unit: "docena",
    confidence: 0.91,
  });
  const { rerender } = render(
    <ProductSuggestions
      photo={new File(["pixels"], "eggs.jpg")}
      farmId="farm"
      onApply={apply}
    />,
  );
  await screen.findByText("Docena de huevos en estuche.");
  expect(screen.getByText("docena")).toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: "Usar estas sugerencias" }),
  );
  expect(apply).toHaveBeenCalledWith({
    name: "Huevos",
    category: "Huevos",
    description: "Docena de huevos en estuche.",
    unit: "docena",
    confidence: 0.91,
  });

  identify.mockResolvedValueOnce({
    name: "Manzanas",
    category: "Frutas",
    description: null,
    unit: null,
    confidence: 0.85,
  });
  rerender(
    <ProductSuggestions
      photo={new File(["pixels"], "apples.jpg")}
      farmId="farm"
      onApply={apply}
    />,
  );
  await screen.findByText("Manzanas");
  expect(
    screen.getByText("Sin sugerencia (elige manualmente)"),
  ).toBeInTheDocument();
  expect(screen.queryByText("Descripción")).not.toBeInTheDocument();
});

