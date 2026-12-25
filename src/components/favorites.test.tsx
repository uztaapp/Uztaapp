import React, { useState } from "react";
import { test, expect, afterEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  waitFor,
} from "@testing-library/react";
import { FavoriteButton, MyFavorites } from "./favorites";
import { AppContext, type AppContextValue } from "../app-context";
import { seedStore, transition } from "../lib/local-model";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, search, ...rest }: any) => (
    <a href={to + "?" + new URLSearchParams(search)} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("./access", () => ({ Access: () => <p>Acceso existente</p> }));
afterEach(cleanup);
function Harness({ guest = false }: { guest?: boolean }) {
  const [data, setData] = useState(() => ({
    ...seedStore(),
    sessionActive: !guest,
  }));
  return (
    <AppContext.Provider
      value={
        {
          data,
          mode: "demo",
          busy: false,
          run: async (command) => {
            setData((previous) => transition(previous, command));
            return true;
          },
        } as AppContextValue
      }
    >
      <FavoriteButton id="tomates" name="Tomates" />
      <FavoriteButton id="tomates" name="Ficha" />
      <FavoriteButton target="seller" id="urki" name="Urki" />
      <MyFavorites />
    </AppContext.Provider>
  );
}
test("product hearts synchronize and can remove from profile", async () => {
  render(<Harness />);
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar en favoritos: Tomates" }),
  );
  expect(
    screen.getByRole("button", { name: "Quitar de favoritos: Ficha" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("link", { name: "Tomates" })).toBeInTheDocument();
  fireEvent.click(
    screen
      .getAllByRole("button", { name: "Quitar de favoritos: Tomates" })
      .at(-1)!,
  );
  expect(
    screen.getByRole("button", { name: "Guardar en favoritos: Ficha" }),
  ).toHaveAttribute("aria-pressed", "false");
});
test("sellers share profile list and removal", () => {
  render(<Harness />);
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar en favoritos: Urki" }),
  );
  fireEvent.click(
    screen.getByRole("tab", { name: "Productores y particulares (1)" }),
  );
  expect(screen.getByRole("link")).toBeInTheDocument();
  fireEvent.click(
    screen.getAllByRole("button", { name: /Quitar de favoritos/ }).at(-1)!,
  );
  expect(screen.getByText("Todavía no tienes favoritos.")).toBeInTheDocument();
});
test("guest keeps current page and receives existing login form", () => {
  render(<Harness guest />);
  fireEvent.click(
    screen.getByRole("button", { name: "Guardar en favoritos: Tomates" }),
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.getByText("Acceso existente")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Guardar en favoritos: Ficha" }),
  ).toHaveAttribute("aria-pressed", "false");
});

test("deduplicates product and seller favorites, shows tab counts and availability status", () => {
  const data = seedStore();
  data.sessionActive = true;
  data.products = [
    { ...data.products[0], id: "tomates", name: "Tomates", stock: 0, availability: "sold_out", active: true },
  ];
  data.favorites = ["tomates", "tomates"];
  data.sellerFavorites = ["urki", "urki"];
  render(
    <AppContext.Provider
      value={
        {
          data,
          mode: "demo",
          busy: false,
          run: vi.fn().mockResolvedValue(true),
        } as unknown as AppContextValue
      }
    >
      <MyFavorites />
    </AppContext.Provider>,
  );
  expect(screen.getByRole("tab", { name: "Productos (1)" })).toBeInTheDocument();
  expect(
    screen.getByRole("tab", { name: "Productores y particulares (1)" }),
  ).toBeInTheDocument();
  expect(screen.getAllByRole("article")).toHaveLength(1);
  expect(screen.getByText("Agotado")).toBeInTheDocument();
});

test("prevents duplicate favorite toggles on rapid double clicks", async () => {
  let resolveRun: (v: boolean) => void = () => {};
  const run = vi.fn<() => Promise<boolean>>(
    () =>
      new Promise((resolve) => {
        resolveRun = resolve;
      }),
  );
  const data = seedStore();
  data.sessionActive = true;
  render(
    <AppContext.Provider
      value={
        {
          data,
          mode: "demo",
          busy: false,
          run,
        } as unknown as AppContextValue
      }
    >
      <FavoriteButton id="tomates" name="Tomates" />
    </AppContext.Provider>,
  );
  const btn = screen.getByRole("button", {
    name: "Guardar en favoritos: Tomates",
  });
  fireEvent.click(btn);
  fireEvent.click(btn);
  expect(run).toHaveBeenCalledTimes(1);
  resolveRun(true);
  await waitFor(() => expect(btn).toBeEnabled());
});
