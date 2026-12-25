import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { ProductStockControl } from "./product-stock-control";
import { seedStore, type Product } from "../lib/local-model";

afterEach(cleanup);

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    ...seedStore().products[0],
    id: "tomates-test",
    name: "Tomates",
    stock: 5,
    availability: "available",
    active: true,
    ...overrides,
  };
}

test("increments and decrements stock and displays saved confirmation", async () => {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <ProductStockControl
      product={makeProduct({ stock: 5 })}
      busy={false}
      onSave={onSave}
    />,
  );
  expect(screen.getByText("Disponible")).toBeInTheDocument();
  expect(
    screen.getByRole("spinbutton", { name: "Existencias de Tomates" }),
  ).toHaveValue(5);

  fireEvent.click(
    screen.getByRole("button", { name: "Aumentar existencias de Tomates" }),
  );
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledWith("tomates-test", 6, 5),
  );
  expect(await screen.findByRole("status")).toHaveTextContent("Stock guardado");

  fireEvent.click(
    screen.getByRole("button", { name: "Reducir existencias de Tomates" }),
  );
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(2));
  expect(onSave).toHaveBeenLastCalledWith("tomates-test", 4, 5);
});

test("shows sold-out badge clearly and blocks decrement below zero", () => {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <ProductStockControl
      product={makeProduct({ stock: 0, availability: "sold_out" })}
      busy={false}
      onSave={onSave}
    />,
  );
  expect(screen.getByText("Agotado")).toBeInTheDocument();
  const dec = screen.getByRole("button", {
    name: "Reducir existencias de Tomates",
  });
  expect(dec).toBeDisabled();
  fireEvent.click(dec);
  expect(onSave).not.toHaveBeenCalled();
});

test("preserves upcoming badge even when stock is zero", () => {
  render(
    <ProductStockControl
      product={makeProduct({ stock: 0, availability: "upcoming" })}
      busy={false}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByText("Próximamente")).toBeInTheDocument();
  expect(screen.queryByText("Agotado")).not.toBeInTheDocument();
});

test("supports valid manual stock input including zero and rejects invalid values", async () => {
  const onSave = vi.fn().mockResolvedValue(true);
  render(
    <ProductStockControl
      product={makeProduct({ stock: 5 })}
      busy={false}
      onSave={onSave}
    />,
  );
  const input = screen.getByRole("spinbutton", {
    name: "Existencias de Tomates",
  });

  for (const invalid of ["-1", "3.5", "", "100001"]) {
    fireEvent.change(input, { target: { value: invalid } });
    fireEvent.submit(input.closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /0 y 100000/,
    );
  }
  expect(onSave).not.toHaveBeenCalled();

  fireEvent.change(input, { target: { value: "0" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar existencias de Tomates" }),
  );
  await waitFor(() =>
    expect(onSave).toHaveBeenCalledExactlyOnceWith("tomates-test", 0, 5),
  );
});

test("prevents duplicate requests on rapid taps while save is pending", async () => {
  let resolveSave: (value: boolean) => void = () => {};
  const onSave = vi.fn(
    () =>
      new Promise<boolean>((resolve) => {
        resolveSave = resolve;
      }),
  );
  render(
    <ProductStockControl
      product={makeProduct({ stock: 5 })}
      busy={false}
      onSave={onSave}
    />,
  );
  const inc = screen.getByRole("button", {
    name: "Aumentar existencias de Tomates",
  });
  fireEvent.click(inc);
  fireEvent.click(inc);
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(inc).toBeDisabled();

  await act(async () => resolveSave(true));
  expect(await screen.findByRole("status")).toHaveTextContent("Stock guardado");
});

test("shows error and restores previous stock when save fails or conflicts", async () => {
  const onSave = vi.fn().mockResolvedValue(false);
  render(
    <ProductStockControl
      product={makeProduct({ stock: 7 })}
      busy={false}
      onSave={onSave}
    />,
  );
  const input = screen.getByRole("spinbutton", {
    name: "Existencias de Tomates",
  });
  fireEvent.change(input, { target: { value: "12" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar existencias de Tomates" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /No se pudieron actualizar/,
  );
  expect(input).toHaveValue(7);
});
