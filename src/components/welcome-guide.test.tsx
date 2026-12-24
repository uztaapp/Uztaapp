import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WelcomeGuide } from "./welcome-guide";
import { setLanguage, t, type Language } from "../lib/language";
import { openWelcomeGuide, WELCOME_KEY } from "../lib/welcome";
import { AppContext, type AppContextValue } from "../app-context";
import { seedStore, STORAGE_KEY } from "../lib/local-model";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setLanguage("es");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  setLanguage("es");
});

test("welcomes a first visitor, supports going back and remembers completion", () => {
  const view = render(<WelcomeGuide />);
  expect(screen.getByRole("dialog")).toHaveAccessibleName(
    "Lo local sabe mejor.",
  );
  expect(localStorage.getItem(WELCOME_KEY)).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Vamos a probar" }));
  expect(
    screen.getByRole("heading", { name: "Ponle cara a tu compra." }),
  ).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Anterior" }));
  fireEvent.click(screen.getByRole("button", { name: "Vamos a probar" }));
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(screen.getByText("Tomates")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  expect(screen.getByText(/El productor sabe cuándo vas\./)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Empezar a explorar" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(localStorage.getItem(WELCOME_KEY)).toBe("seen");
  view.unmount();
  render(<WelcomeGuide />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("skip and native Escape dismiss and remember the guide; help can reopen it", () => {
  render(<WelcomeGuide />);
  fireEvent.click(screen.getByRole("button", { name: "Saltar la guía" }));
  expect(localStorage.getItem(WELCOME_KEY)).toBe("seen");
  act(() => openWelcomeGuide());
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent(
    screen.getByRole("dialog"),
    new Event("cancel", { cancelable: true }),
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe("hidden");
});

test("the interactive reservation keeps favorites, quantities and bookings out of the real store", () => {
  const data = seedStore();
  const original = JSON.stringify(data);
  localStorage.setItem(STORAGE_KEY, original);
  const run = vi.fn();
  render(
    <AppContext.Provider value={{ data, run } as unknown as AppContextValue}>
      <WelcomeGuide />
    </AppContext.Provider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Vamos a probar" }));
  const heart = screen.getByRole("button", { name: "Probar favoritos" });
  fireEvent.click(heart);
  expect(heart).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  const initial = screen.getByLabelText("Cantidad de prueba").textContent;
  fireEvent.click(
    screen.getByRole("button", { name: "Añadir una unidad de prueba" }),
  );
  expect(screen.getByLabelText("Cantidad de prueba")).toHaveTextContent(
    String(Number(initial) + 1),
  );
  fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
  const choices = screen.getAllByRole("radio");
  fireEvent.click(choices.at(-1)!);
  expect(choices.at(-1)).toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Probar esta reserva" }));
  expect(
    screen.getByText("Esta era una prueba. No hemos enviado ningún pedido."),
  ).toBeInTheDocument();
  expect(run).not.toHaveBeenCalled();
  expect(JSON.stringify(data)).toBe(original);
  expect(localStorage.getItem(STORAGE_KEY)).toBe(original);
});

test("falls back to session storage when persistent storage is blocked", () => {
  const original = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (this === localStorage) throw new Error("blocked");
    original.call(this, key, value);
  });
  const view = render(<WelcomeGuide />);
  fireEvent.click(screen.getByRole("button", { name: "Saltar la guía" }));
  expect(sessionStorage.getItem(WELCOME_KEY)).toBe("seen");
  view.unmount();
  render(<WelcomeGuide />);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test.each(["es", "fr", "en", "eu"] as Language[])(
  "guide follows the active language %s",
  (language) => {
    setLanguage(language);
    render(<WelcomeGuide />);
    expect(screen.getByRole("dialog")).toHaveAccessibleName(
      t("Lo local sabe mejor."),
    );
    expect(
      screen.getByRole("button", { name: t("Saltar la guía") }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: t("Vamos a probar") }));
    expect(
      screen.getByRole("heading", {
        name: t("Ponle cara a tu compra."),
      }),
    ).toBeInTheDocument();
  },
);
