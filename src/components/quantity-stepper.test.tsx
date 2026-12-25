import { afterEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QuantityStepper } from "./quantity-stepper";
import { setLanguage, t, type Language } from "../lib/language";

afterEach(() => {
  cleanup();
  setLanguage("es");
});

test("renders shared frameless stepper with unit and disabled states for producers", () => {
  const onReduce = vi.fn();
  const onIncrease = vi.fn();
  render(
    <QuantityStepper
      name="Tomates"
      unit="kg"
      quantity={0}
      labelOutput
      canReduce={false}
      canIncrease
      onReduce={onReduce}
      onIncrease={onIncrease}
    />,
  );
  const group = screen.getByRole("group", { name: "Cantidad de Tomates" });
  expect(group).toHaveClass("quantity-stepper");
  expect(group).not.toHaveClass("product-quantity");
  const reduce = screen.getByRole("button", { name: "Reducir Tomates" });
  const increase = screen.getByRole("button", { name: "Aumentar Tomates" });
  expect(reduce).toHaveClass("quantity-stepper-button");
  expect(increase).toHaveClass("quantity-stepper-button");
  expect(reduce).toBeDisabled();
  expect(
    screen.getByLabelText("Cantidad de Tomates", { selector: "output" }),
  ).toHaveTextContent("0 kg");
  fireEvent.click(increase);
  expect(onIncrease).toHaveBeenCalledTimes(1);
});

test("collapses reduce button and output when zero in home mode", () => {
  const onReduce = vi.fn();
  const onIncrease = vi.fn();
  const { rerender } = render(
    <QuantityStepper
      name="Tomates"
      quantity={0}
      collapseWhenZero
      className="home-quantity"
      increaseLabel="Añadir Tomates a la cesta"
      canReduce
      canIncrease
      onReduce={onReduce}
      onIncrease={onIncrease}
    />,
  );
  expect(screen.queryByRole("button", { name: "Reducir Tomates" })).toBeNull();
  expect(screen.queryByRole("status")).toBeNull();
  const add = screen.getByRole("button", {
    name: "Añadir Tomates a la cesta",
  });
  expect(add).toHaveClass("quantity-stepper-button");
  fireEvent.click(add);
  expect(onIncrease).toHaveBeenCalledTimes(1);

  rerender(
    <QuantityStepper
      name="Tomates"
      quantity={2}
      collapseWhenZero
      className="home-quantity"
      increaseLabel="Añadir Tomates a la cesta"
      canReduce
      canIncrease
      onReduce={onReduce}
      onIncrease={onIncrease}
    />,
  );
  expect(screen.getByRole("status")).toHaveTextContent("2");
  fireEvent.click(screen.getByRole("button", { name: "Reducir Tomates" }));
  expect(onReduce).toHaveBeenCalledTimes(1);
});

test.each(["es", "fr", "en", "eu"] as Language[])(
  "stepper accessibility labels are translated in %s",
  (language) => {
    setLanguage(language);
    render(
      <QuantityStepper
        name="Tomates"
        unit="kg"
        quantity={1}
        labelOutput
        canReduce
        canIncrease
        onReduce={vi.fn()}
        onIncrease={vi.fn()}
      />,
    );
    expect(
      screen.getByRole("group", { name: `${t("Cantidad de")} Tomates` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `${t("Reducir")} Tomates` }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: `${t("Aumentar")} Tomates` }),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(`1 ${t("kg")}`);
  },
);
