import React from "react";
import { test, expect, afterEach, beforeEach, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  act,
  within,
  fireEvent,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "./router";
vi.mock("./components/producer-map", () => ({ default: () => null }));
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
test("client navigation updates the page title, primary heading and robots metadata", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  const nav = screen.getByRole("navigation", { name: "Navegación principal" });
  const live = document.querySelector("main > [aria-live=polite]");
  expect(live).toBeInTheDocument();
  for (const [href, title, heading] of [
    ["/", "Inicio", "Productores cerca"],
    ["/explorar", "Productores", "Productores"],
    ["/cesta", "Cesta", "Tu cesta"],
    ["/perfil", "Mi perfil", "Mi perfil"],
    ["/productor?tienda=urki", "Ferme de l’Urki", "Ferme de l’Urki"],
    ["/privacidad", "Privacidad", "Privacidad"],
    ["/condiciones", "Condiciones de uso", "Condiciones de uso"],
    [
      "/vender",
      "Vender en UZTA",
      "Vende tu producto local directamente en tu zona",
    ],
    ["/pedidos", "Mis pedidos", "Mis pedidos"],
    ["/pagina-inexistente", "Página no encontrada", "Página no encontrada"],
  ]) {
    await act(async () => {
      await router.navigate({ href });
    });
    expect(
      await screen.findByRole("heading", { level: 1, name: heading }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(document.title).toBe(`${title} · UZTA`);
    expect(document.querySelector("main > [aria-live=polite]")).toBe(live);
    expect(
      screen.getByRole("navigation", { name: "Navegación principal" }),
    ).toBe(nav);
  }
  expect(document.querySelector('meta[name="robots"]')).toHaveAttribute(
    "content",
    "noindex",
  );
  await act(async () => {
    await router.navigate({ to: "/" });
  });
  expect(document.querySelector('meta[name="robots"]')).toBeNull();
});
test("direct routes render offline, without any backend request", async () => {
  const network = vi.fn(() => {
    throw new Error("Unexpected network request");
  });
  vi.stubGlobal("fetch", network);
  for (const [path, title] of [
    ["/", "Productores cerca"],
    ["/productor", "Ferme de l’Urki"],
    ["/cesta", "Tu cesta"],
    ["/pedidos", "Mis pedidos"],
    ["/perfil", "Mi perfil"],
  ]) {
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: [path] }),
    });
    await router.load();
    render(<RouterProvider router={router} />);
    expect(
      await screen.findByRole("heading", { level: 1, name: title }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("navigation", { name: "Navegación principal" }),
    ).toBeInTheDocument();
    if (path !== "/productor" && path !== "/pedidos")
      expect(
        screen
          .getAllByRole("link", {
            name:
              (
                {
                  "Tu cesta": "Cesta",
                  "Mi perfil": "Perfil",
                  "Productores cerca": "Inicio",
                } as Record<string, string>
              )[title] ?? title,
          })
          .some((x) => x.getAttribute("aria-current") === "page"),
      ).toBe(true);
    else
      expect(
        within(screen.getByRole("navigation")).getByRole("link", {
          name: "Productores",
        }),
      ).toHaveAttribute("href", "/explorar");
    cleanup();
  }
  expect(network).not.toHaveBeenCalled();
});
test("navigation reaches basket and browser back restores home", async () => {
  const history = createMemoryHistory({ initialEntries: ["/"] });
  const router = createRouter({ routeTree, history });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.click(await screen.findByRole("link", { name: "Cesta" }));
  expect(
    await screen.findByRole("heading", { level: 1, name: "Tu cesta" }),
  ).toBeInTheDocument();
  history.back();
  await waitFor(() =>
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Productores cerca",
      }),
    ).toBeInTheDocument(),
  );
});

test("basket quantities update the total locally", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/cesta"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(await screen.findByLabelText("Total de productos")).toHaveTextContent(
    "14,30",
  );
  fireEvent.click(screen.getByRole("button", { name: "Aumentar Tomates" }));
  expect(screen.getByLabelText("Total de productos")).toHaveTextContent(
    "17,10",
  );
  fireEvent.click(screen.getByRole("button", { name: "Eliminar Tomates" }));
  expect(screen.getByLabelText("Total de productos")).toHaveTextContent("8,70");
});

test("404 keeps navigation, and its search opens the Productores results", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/no-existe"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  const nav = screen.getByRole("navigation");
  expect(
    within(nav).getByRole("link", { name: "Productores" }),
  ).not.toHaveAttribute("aria-current");
  const search = screen.getByRole("searchbox");
  fireEvent.change(search, { target: { value: "tomates" } });
  fireEvent.submit(search.closest("form")!);
  await screen.findByRole("heading", { name: "Productores", level: 1 });
  expect(
    screen.getByRole("textbox", {
      name: "Buscar productos, productores o localidades",
    }),
  ).toHaveValue("tomates");
  expect(
    within(nav).getByRole("link", { name: "Productores" }),
  ).toHaveAttribute("aria-current", "page");
});

test("/mercados is temporarily unavailable and renders NotFound without market links", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/mercados"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(
    await screen.findByRole("heading", {
      level: 1,
      name: "Página no encontrada",
    }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: /Mercados/i }),
  ).not.toBeInTheDocument();
});
