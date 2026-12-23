import React from "react";
import { afterEach, expect, test, vi } from "vitest";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { AppContext, type AppContextValue } from "../app-context";
import { seedStore, storeSchema, transition } from "../lib/local-model";
import { OpeningHoursEditor, OpeningHoursSummary } from "./opening-hours";
import { openingHoursSchema, openingPickupSlots } from "../lib/opening-hours";
import { setLanguage } from "../lib/language";

afterEach(() => {
  cleanup();
  setLanguage("es");
});

test("weekly opening hours survive serialization and keep dated pickup slots", async () => {
  setLanguage("es");
  let data = seedStore();
  const farm = data.farms[0];
  const slots = farm.slots;
  const run = vi.fn(async (command) => {
    data = transition(data, command);
    return true;
  });
  const { unmount } = render(
    <AppContext.Provider
      value={
        { data, mode: "demo", busy: false, run } as unknown as AppContextValue
      }
    >
      <OpeningHoursEditor farm={farm} />
    </AppContext.Provider>,
  );
  for (const day of ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes"]) {
    fireEvent.click(screen.getByRole("checkbox", { name: day }));
  }
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar horario comercial" }),
  );
  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Horario comercial guardado.",
    ),
  );
  const saved = storeSchema.parse(JSON.parse(JSON.stringify(data))).farms[0];
  expect(saved.openingHours).toEqual(
    [1, 2, 3, 4, 5].map((day) => ({ day, start: "10:00", end: "15:00" })),
  );
  expect(saved.slots.filter((slot) => !slot.recurring)).toEqual(slots);
  expect(
    saved.slots.some(
      (slot) =>
        slot.recurring && slot.start === "10:00" && slot.end === "11:00",
    ),
  ).toBe(true);
  unmount();
  render(<OpeningHoursSummary farm={saved} />);
  expect(screen.getAllByText("10:00 – 15:00")).toHaveLength(5);
  expect(screen.getAllByText("Cerrado")).toHaveLength(2);
});

test("weekly pickups renew, keep their identities, and avoid manual overlaps", () => {
  const hours = [1, 2, 3, 4, 5].map((day) => ({
    day,
    start: "10:00",
    end: "15:00",
  }));
  const now = new Date("2026-11-13T08:00:00Z");
  const slots = openingPickupSlots(hours, [], now);
  expect(slots).toHaveLength(100);
  expect(
    slots.every(
      (slot) =>
        ![0, 6].includes(new Date(slot.date + "T12:00:00Z").getUTCDay()),
    ),
  ).toBe(true);
  expect(openingPickupSlots(hours, slots, now)).toEqual(slots);
  const manual = {
    id: "manual",
    date: "2026-11-13",
    start: "11:00",
    end: "12:00",
  };
  const mixed = openingPickupSlots(hours, [...slots, manual], now);
  expect(
    mixed.filter((slot) => slot.date === manual.date && slot.start === "11:00"),
  ).toEqual([manual]);
  expect(mixed.filter((slot) => slot.date === manual.date)).toHaveLength(5);
  expect(openingPickupSlots([], mixed, now)).toEqual([manual]);
  const renewed = openingPickupSlots(
    hours,
    slots,
    new Date("2026-12-14T08:00:00Z"),
  );
  expect(renewed[0].date).toBe("2026-12-14");
});

test("different weekday hours survive saving and can be edited independently", async () => {
  const data = seedStore();
  const farm = {
    ...data.farms[0],
    openingHours: [
      { day: 1, start: "09:00", end: "12:00" },
      { day: 5, start: "14:00", end: "18:00" },
    ],
  };
  const run = vi.fn().mockResolvedValue(true);
  render(
    <AppContext.Provider
      value={
        { data, mode: "demo", busy: false, run } as unknown as AppContextValue
      }
    >
      <OpeningHoursEditor farm={farm} />
    </AppContext.Provider>,
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar horario comercial" }),
  );
  await waitFor(() => expect(run).toHaveBeenCalledOnce());
  expect(run.mock.calls[0][0].value.openingHours).toEqual(farm.openingHours);
  fireEvent.click(
    screen.getByRole("button", { name: "Editar horario de Viernes" }),
  );
  fireEvent.change(screen.getByLabelText("Cierre de Viernes"), {
    target: { value: "19:00" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar horario comercial" }),
  );
  await waitFor(() => expect(run).toHaveBeenCalledTimes(2));
  expect(run.mock.calls[1][0].value.openingHours).toEqual([
    { day: 1, start: "09:00", end: "12:00" },
    { day: 5, start: "14:00", end: "19:00" },
  ]);
});

test("opening hours reject repeated weekdays and invalid time ranges", () => {
  expect(
    openingHoursSchema.safeParse([{ day: 1, start: "15:00", end: "10:00" }])
      .success,
  ).toBe(false);
  expect(
    openingHoursSchema.safeParse([
      { day: 1, start: "10:00", end: "15:00" },
      { day: 1, start: "11:00", end: "14:00" },
    ]).success,
  ).toBe(false);
  expect(openingHoursSchema.parse([])).toEqual([]);
});

test("an account without the database upgrade cannot report a successful save", () => {
  setLanguage("es");
  const data = seedStore();
  render(
    <AppContext.Provider
      value={
        {
          data,
          mode: "cloud",
          busy: false,
          run: vi.fn(),
        } as unknown as AppContextValue
      }
    >
      <OpeningHoursEditor farm={data.farms[0]} />
    </AppContext.Provider>,
  );
  expect(
    screen.getByRole("button", { name: "Guardar horario comercial" }),
  ).toBeDisabled();
  expect(screen.getByRole("status")).toHaveTextContent(
    "pendiente de activación",
  );
});
