import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { seedStore, STORAGE_KEY } from "../lib/local-model";
import { routeTree } from "../router";
vi.mock("../components/producer-location-map", () => ({
  default: () => <div aria-label="Mapa de ubicación del productor" />,
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem("uzta.welcome.v1", "seen");
});
afterEach(cleanup);

test("the product sheet applies a provisional quantity only on add, without exceeding stock", async () => {
  const seed = seedStore();
  seed.products.find((product) => product.id === "tomates")!.stock = 3;
  seed.quantities = { tomates: 1 };
  seed.farms.find((farm) => farm.id === "urki")!.slots = [
    {
      id: "market",
      date: "2040-01-01",
      start: "08:00",
      end: "12:00",
      marketLabel: "Mercado de prueba",
    },
    { id: "direct", date: "2040-01-02", start: "17:00", end: "18:00" },
  ];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));

  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ["/productor?tienda=urki"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  const pickup = within(
    screen.getByRole("region", { name: "Recogida y pago" }),
  );
  expect(pickup.getByText("Recogida con el productor")).toBeVisible();
  expect(pickup.getByText(/17:00/)).toBeVisible();
  expect(pickup.getByText("Mercado de prueba")).not.toBeVisible();

  const description = screen.getByText(seed.farms[0].description);
  for (const name of ["Información", "Horarios", "Opiniones", "Productos"]) {
    fireEvent.click(screen.getByRole("tab", { name }));
    expect(description).toBeVisible();
    expect(description.closest(".producer-intro")).not.toBeNull();
    expect(screen.getByRole("tabpanel")).toHaveAttribute(
      "aria-labelledby",
      `tab-${name}`,
    );
  }

  fireEvent.click(screen.getByRole("link", { name: "Ver ficha de Tomates" }));
  const sheet = within(
    await screen.findByRole("dialog", { name: "Ficha del producto" }),
  );
  expect(sheet.getByRole("heading", { name: "Tomates" })).toBeInTheDocument();
  expect(sheet.getByText("Recogida con el productor")).toBeInTheDocument();
  expect(sheet.getByText(/17:00/)).toBeInTheDocument();
  expect(sheet.getByText("Quedan 3 kg")).toBeInTheDocument();
  const increase = sheet.getByRole("button", { name: "Aumentar Tomates" });
  fireEvent.click(increase);
  expect(increase).toBeDisabled();
  expect(sheet.getByRole("status")).toHaveTextContent("2 kg");
  expect(localStorage.getItem(STORAGE_KEY)).toBe(JSON.stringify(seed));

  fireEvent.click(
    sheet.getByRole("button", { name: /Añadir a la cesta.*5,60/ }),
  );
  await waitFor(() =>
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
  );
  expect(router.state.location.search).toEqual({ tienda: "urki" });
  expect(
    screen.getByLabelText("Cantidad de Tomates", { selector: "output" }),
  ).toHaveTextContent("3 kg");
});
