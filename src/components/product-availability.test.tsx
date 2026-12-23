import React from "react";
import { test, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import {
  AvailabilityLabel,
  AvailabilityFields,
  AvailabilitySelect,
} from "./product-availability";
import {
  availabilityOf,
  canReserve,
  matchesAvailability,
} from "../lib/availability";
import { seedStore, transition } from "../lib/local-model";
import { cartTransition } from "../lib/cloud-data";
import { exploreEntries } from "../lib/explore";
import { setLanguage, type Language, t } from "../lib/language";
afterEach(() => {
  cleanup();
  setLanguage("es");
});
const base = () => seedStore().products[0];
test("stock stays the source of truth and upcoming cannot reserve", () => {
  const p = base();
  expect(availabilityOf({ ...p, stock: 0 })).toBe("sold_out");
  expect(canReserve({ ...p, availability: "upcoming", stock: 10 })).toBe(false);
  expect(canReserve({ ...p, stock: 1 })).toBe(true);
  expect(
    matchesAvailability({ ...p, availability: "upcoming" }, "upcoming"),
  ).toBe(true);
  expect(
    matchesAvailability({ ...p, availability: "upcoming" }, "available"),
  ).toBe(false);
});
test("both local and real basket commands block future products", () => {
  const data = seedStore();
  data.quantities = {};
  data.products[0].availability = "upcoming";
  expect(() =>
    transition(data, { type: "quantity", id: data.products[0].id, delta: 1 }),
  ).toThrow();
  expect(() =>
    cartTransition(data, {
      type: "quantity",
      id: data.products[0].id,
      delta: 1,
    }),
  ).toThrow();
});
test("estimated date is displayed without a delivery promise", () => {
  render(
    <AvailabilityLabel
      product={{
        ...base(),
        availability: "upcoming",
        expectedAvailableOn: "2040-07-15",
      }}
    />,
  );
  expect(screen.getByText("Próximamente")).toBeInTheDocument();
  expect(screen.getByText(/Fecha orientativa/)).toHaveTextContent(
    "15 de julio de 2040",
  );
});
test("publication fields switch states and show optional date", () => {
  render(<AvailabilityFields product={base()} />);
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "upcoming" },
  });
  expect(screen.getByLabelText(/Fecha prevista/)).toHaveAttribute(
    "type",
    "date",
  );
  expect(
    screen.getByText("La fecha es orientativa, no garantiza la entrega."),
  ).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "available" },
  });
  expect(screen.queryByLabelText(/Fecha prevista/)).toBeNull();
});
test("map filters include seasonal products without changing entries or markers", () => {
  const data = seedStore();
  const p = { ...base(), availability: "upcoming" as const, stock: 5 };
  expect(
    exploreEntries(data.farms, [p], "", "", null, 0, "", false, "upcoming"),
  ).toHaveLength(1);
  expect(
    exploreEntries(data.farms, [p], "", "", null, 0, "", false, "available"),
  ).toHaveLength(0);
  expect(
    exploreEntries(data.farms, [p], "", "", null, 0, "", false, "all"),
  ).toHaveLength(1);
});
test("selector and all four languages reuse existing translations", () => {
  let selected = "";
  render(<AvailabilitySelect value="all" onChange={(v) => (selected = v)} />);
  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "upcoming" },
  });
  expect(selected).toBe("upcoming");
  for (const l of ["es", "fr", "eu", "en"] as Language[]) {
    setLanguage(l);
    if (l !== "es") expect(t("Próximamente")).not.toBe("Próximamente");
  }
});
