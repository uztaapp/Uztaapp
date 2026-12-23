import React from "react";
import { test, expect, beforeEach, afterEach, vi } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  act,
} from "@testing-library/react";
import {
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import {
  detectLanguage,
  setLanguage,
  currentLanguage,
  LANGUAGE_KEY,
  t,
  initializeLanguage,
  translatedLabels,
} from "./language";
import { RootRecovery } from "../components/app-recovery";
import { LoadFeedback } from "../components/route-loading";
import { routeTree } from "../router";
import { seedStore, STORAGE_KEY } from "./local-model";
beforeEach(() => sessionStorage.setItem("uzta.welcome.v1", "seen"));
afterEach(() => {
  cleanup();
  setLanguage("es");
  localStorage.clear();
  vi.restoreAllMocks();
});
test("automatic language follows ordered browser preferences and normalizes regional tags", () => {
  expect(detectLanguage(["pt-PT", "en_GB", "es-ES"])).toBe("en");
  expect(detectLanguage([" fr_CA "])).toBe("fr");
  expect(detectLanguage(["eu-ES"])).toBe("eu");
  expect(detectLanguage(["ja-JP"])).toBe("es");
  localStorage.removeItem(LANGUAGE_KEY);
  vi.spyOn(navigator, "languages", "get").mockReturnValue([
    "ja-JP",
    "fr-CA",
    "es",
  ]);
  const stop = initializeLanguage();
  expect(document.documentElement.lang).toBe("fr");
  stop();
});
test("manual preference survives initialization and changes only UZTA language storage", () => {
  localStorage.setItem("uzta.auth.example", "retained");
  setLanguage("eu");
  const stop = initializeLanguage();
  expect(currentLanguage()).toBe("eu");
  expect(document.documentElement.lang).toBe("eu");
  expect(localStorage.getItem("uzta.auth.example")).toBe("retained");
  expect(localStorage.getItem(LANGUAGE_KEY)).toBe("eu");
  stop();
});
test("storage failure does not prevent the UI language from changing", () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("blocked");
  });
  setLanguage("fr");
  expect(t("Mi perfil")).toBe("Mon profil");
});
test("every common label has a nonempty translation in all four languages", () => {
  for (const language of ["es", "fr", "en", "eu"] as const) {
    setLanguage(language);
    for (const key of translatedLabels())
      expect(t(key).trim().length).toBeGreaterThan(0);
  }
});
test("header selector updates navigation while leaving product names and saved data untouched", async () => {
  const raw = JSON.stringify(seedStore());
  localStorage.setItem(STORAGE_KEY, raw);
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ["/perfil?apartado=cuenta"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.change(
    screen.getByRole("combobox", { name: "Idioma de la interfaz" }),
    { target: { value: "en" } },
  );
  expect(
    screen.getByRole("heading", { name: "My profile" }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Basket" })).toBeInTheDocument();
  expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
});
test("the header stays available across routes and switches the 404 and producer metadata", async () => {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.change(
    screen.getByRole("combobox", { name: "Idioma de la interfaz" }),
    { target: { value: "eu" } },
  );
  expect(document.documentElement.lang).toBe("eu");

  for (const href of [
    "/explorar",
    "/cesta",
    "/mercados",
    "/perfil",
    "/privacidad",
    "/404-inexistente",
    "/productor?tienda=urki",
  ]) {
    await act(async () => {
      await router.navigate({ href });
    });
    const selector = screen.getByRole("combobox", {
      name: "Interfazearen hizkuntza",
    });
    expect(selector.closest("header")).not.toBeNull();
    expect(selector.closest("form")).toBeNull();
    expect(selector).toHaveValue("eu");
    if (href === "/404-inexistente") {
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        "Orria ez da aurkitu",
      );
      expect(document.title).toBe("Orria ez da aurkitu · UZTA");
      fireEvent.change(selector, { target: { value: "fr" } });
      expect(document.title).toBe("Page introuvable · UZTA");
      fireEvent.change(selector, { target: { value: "eu" } });
    }
  }

  const heading = screen.getByRole("heading", {
    level: 1,
    name: "Ferme de l’Urki",
  });
  expect(heading).toHaveAttribute("lang", "fr");
  expect(document.querySelector("title")).toHaveAttribute("lang", "fr");
  expect(screen.getByText(/Hortalizas de temporada/)).toHaveAttribute(
    "lang",
    "es",
  );
  fireEvent.change(
    screen.getByRole("combobox", { name: "Interfazearen hizkuntza" }),
    { target: { value: "fr" } },
  );
  expect(document.documentElement.lang).toBe("fr");
  expect(heading).toHaveAttribute("lang", "fr");
  expect(localStorage.getItem(LANGUAGE_KEY)).toBe("fr");
});

test("an open loading error and root recovery update in the active language", () => {
  const view = render(
    <>
      <RootRecovery />
      <LoadFeedback loading={false} error="NetworkError" retry={() => {}} />
    </>,
  );
  fireEvent.change(
    screen.getByRole("combobox", { name: "Idioma de la interfaz" }),
    { target: { value: "eu" } },
  );
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Ezin izan da UZTA ireki",
  );
  expect(
    screen.getByRole("button", { name: "Kargatu berriz aplikazioa" }),
  ).toBeInTheDocument();
  expect(screen.getByText(/Ezin izan da ekintza burutu/)).toBeInTheDocument();
  expect(view.queryByText("NetworkError")).toBeNull();
  fireEvent.change(
    screen.getByRole("combobox", { name: "Interfazearen hizkuntza" }),
    { target: { value: "fr" } },
  );
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Impossible d’ouvrir UZTA",
  );
  expect(screen.getByText(/L’opération a échoué/)).toBeInTheDocument();
});

test("translated order tabs preserve their business identifiers and the complete purchase list", async () => {
  setLanguage("fr");
  const data = seedStore();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/pedidos"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(screen.getByRole("tab", { name: "Achats" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(
    screen.getByRole("heading", { name: "Les Poules Heureuses" }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "Comme producteur" }));
  expect(
    screen.queryByRole("heading", { name: "Les Poules Heureuses" }),
  ).not.toBeInTheDocument();
  expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).orders[0].status).toBe(
    "Pendiente",
  );
});
