import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "./router";
import { categories } from "./lib/local-model";
import { setLanguage, type Language } from "./lib/language";

vi.mock("./components/producer-map", () => ({ default: () => null }));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  setLanguage("es");
});

afterEach(() => {
  cleanup();
  setLanguage("es");
});

test("Inicio toggles between Lista and Categorías, preserves canonical order without empty sections, and remembers view in sessionStorage", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  const switcher = within(
    await screen.findByRole("group", { name: "Vista de productos" }),
  );
  expect(switcher.getByRole("button", { name: "Lista" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  expect(document.querySelectorAll(".home-result").length).toBeGreaterThan(0);

  fireEvent.click(switcher.getByRole("button", { name: "Categorías" }));
  expect(window.sessionStorage.getItem("uzta.home-view.v1")).toBe("categories");
  expect(document.querySelectorAll(".home-result")).toHaveLength(0);

  const sections = Array.from(document.querySelectorAll(".home-cat-section"));
  expect(sections.length).toBeGreaterThan(0);
  // Canonical order preserved, empty categories omitted
  const renderedTitles = sections.map(
    (section) => section.querySelector("h3")?.textContent ?? "",
  );
  const canonicalIndices = renderedTitles.map((label) =>
    (categories as readonly string[]).indexOf(label),
  );
  expect(canonicalIndices.every((index) => index >= 0)).toBe(true);
  expect([...canonicalIndices].sort((a, b) => a - b)).toEqual(canonicalIndices);
  expect(renderedTitles).not.toContain("Vino");

  // Search filters category carousels and hides unmatched categories
  fireEvent.change(
    screen.getByRole("searchbox", {
      name: "Buscar productos, productores o localidades",
    }),
    { target: { value: "miel" } },
  );
  expect(document.querySelectorAll(".home-cat-section")).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 3, name: "Miel" })).toBeInTheDocument();

  // Ver todos navigates to Explorar with categoria selected in list view
  const viewAll = screen.getByRole("link", { name: "Ver todos" });
  expect(viewAll).toHaveAttribute("href", "/explorar?categoria=Miel");
  fireEvent.click(viewAll);
  await screen.findByRole("heading", { level: 1, name: "Productores" });
  const exploreBar = within(screen.getByRole("group", { name: "Categorías" }));
  expect(exploreBar.getByRole("button", { name: "Miel" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  // Navigating back to Inicio remembers Categorías preference
  await act(async () => {
    await router.navigate({ to: "/" });
  });
  const switcherAgain = within(
    await screen.findByRole("group", { name: "Vista de productos" }),
  );
  expect(switcherAgain.getByRole("button", { name: "Categorías" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test.each([
  ["fr", "Vue des produits", "Liste", "Catégories", "Tout voir"],
  ["en", "Product view", "List", "Categories", "View all"],
  ["eu", "Produktuen ikuspegia", "Zerrenda", "Kategoriak", "Ikusi guztiak"],
])(
  "Inicio view selector and Ver todos use %s translations",
  async (lang, groupName, listLabel, catLabel, moreLabel) => {
    setLanguage(lang as Language);
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await router.load();
    render(<RouterProvider router={router} />);

    const switcher = within(
      await screen.findByRole("group", { name: groupName }),
    );
    expect(switcher.getByRole("button", { name: listLabel })).toBeInTheDocument();
    fireEvent.click(switcher.getByRole("button", { name: catLabel }));
    expect(screen.getAllByRole("link", { name: moreLabel }).length).toBeGreaterThan(
      0,
    );
  },
);

test("Inicio shows Bio badges only on organic products and filters both views with the Bio toggle", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);

  const totalListCards = (await screen.findAllByRole("article")).length;
  const bioToggle = screen.getByRole("button", {
    name: "Filtrar solo productos ecológicos / bio",
  });
  expect(bioToggle).toHaveAttribute("aria-pressed", "false");

  const listBioTags = document.querySelectorAll(".home-result .home-bio-tag");
  expect(listBioTags.length).toBeGreaterThan(0);

  fireEvent.click(bioToggle);
  expect(bioToggle).toHaveAttribute("aria-pressed", "true");
  const filteredListCards = document.querySelectorAll(".home-result");
  expect(filteredListCards.length).toBe(listBioTags.length);
  expect(filteredListCards.length).toBeLessThan(totalListCards);

  const switcher = within(
    screen.getByRole("group", { name: "Vista de productos" }),
  );
  fireEvent.click(switcher.getByRole("button", { name: "Categorías" }));
  const catCards = document.querySelectorAll(".home-cat-card");
  const catBioBadges = document.querySelectorAll(".home-cat-card .home-cat-bio");
  expect(catCards.length).toBeGreaterThan(0);
  expect(catBioBadges.length).toBe(catCards.length);
});
