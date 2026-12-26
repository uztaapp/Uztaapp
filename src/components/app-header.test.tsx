import React from "react";
import { test, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
  act,
} from "@testing-library/react";
import {
  createRouter,
  createMemoryHistory,
  RouterProvider,
} from "@tanstack/react-router";
import { routeTree } from "../router";
import { selectBuyerLocality } from "../lib/buyer-location";
vi.mock("./producer-map", () => ({ default: () => null }));
vi.mock("./notification-bell", () => ({
  NotificationBell: () => <button aria-label="Notificaciones">Avisos</button>,
}));
// Existing navigation flows start after the first-visit guide.
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem("uzta.welcome.v1", "seen");
  selectBuyerLocality("");
});
afterEach(cleanup);
async function open(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}
test("home and seller keep shared controls while seller actions occupy their own row", async () => {
  const router = await open("/");
  expect(screen.getByRole("img", { name: "UZTA" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Notificaciones" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Abrir cesta" })).toBeNull();
  await act(async () => {
    await router.navigate({ to: "/productor", search: { tienda: "urki" } });
  });
  expect(screen.getByRole("img", { name: "UZTA" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: "Notificaciones" }),
  ).toBeInTheDocument();
  expect(
    document.querySelector(".app-header-navigation .app-header-actions"),
  ).toBeNull();
  expect(
    screen.getAllByRole("link", { name: "Volver al inicio" }),
  ).toHaveLength(1);
  expect(
    screen
      .getByRole("button", { name: "Compartir tienda" })
      .closest(".app-header-actions"),
  ).not.toBeNull();
  expect(
    screen
      .getByRole("button", { name: /Guardar en favoritos: Ferme/ })
      .closest(".app-header-actions"),
  ).not.toBeNull();
});
test("profile settings stay functional in the header and nested back links return to their parent", async () => {
  const router = await open("/perfil?apartado=cuenta");
  const settings = screen.getByRole("button", {
    name: "Editar perfil",
  });
  expect(settings.closest(".app-header-actions")).not.toBeNull();
  fireEvent.click(settings);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cerrar diálogo" }));
  await act(async () => {
    await router.navigate({ to: "/perfil", search: { apartado: "favoritos" } });
  });
  expect(
    screen.getByRole("link", { name: "Volver al perfil" }),
  ).toHaveAttribute("href", "/perfil?apartado=cuenta");
  expect(screen.queryByRole("button", { name: "Notificaciones" })).toBeNull();
});
test("the Productores tab still opens category filters from Inicio", async () => {
  await open("/");
  expect(screen.queryByLabelText("Categorías")).toBeNull();
  fireEvent.click(
    within(
      screen.getByRole("navigation", { name: "Navegación principal" }),
    ).getByRole("link", { name: "Productores" }),
  );
  expect(
    await screen.findByRole("textbox", {
      name: "Buscar productos, productores o localidades",
    }),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
  const category = screen.getByRole("combobox", { name: "Categoría" });
  fireEvent.change(category, { target: { value: "Frutas" } });
  expect(category).toHaveValue("Frutas");
});
test("Explore fills the viewport without the common header and retains map controls", async () => {
  await open("/explorar");
  await screen.findByRole("heading", { name: "Productores" });
  expect(document.querySelectorAll(".app-header")).toHaveLength(0);
  expect(screen.queryByRole("img", { name: "UZTA" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Notificaciones" })).toBeNull();
  expect(
    screen.getAllByRole("combobox", { name: "Idioma de la interfaz" }),
  ).toHaveLength(1);
});

test.each([
  "/",
  "/cesta",
  "/perfil",
  "/perfil?apartado=cuenta",
  "/productor?tienda=urki",
  "/privacidad",
  "/vender",
  "/no-existe",
])(
  "shared controls retain their order and one language selector on %s",
  async (path) => {
    await open(path);
    const header = screen.getByRole("banner", { name: "Cabecera de UZTA" });
    const controls = within(header);
    expect(controls.getByRole("img", { name: "UZTA" })).toBeInTheDocument();
    const favorites = controls.getByRole("link", { name: "Mis favoritos" });
    const notifications = controls.getByRole("link", {
      name: "Notificaciones",
    });
    const language = controls.getByRole("combobox", {
      name: "Idioma de la interfaz",
    });
    expect(
      favorites.compareDocumentPosition(notifications) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      notifications.compareDocumentPosition(language) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      controls.getAllByRole("combobox", { name: "Idioma de la interfaz" }),
    ).toHaveLength(1);
  },
);

function activeSection() {
  const nav = screen.getByRole("navigation", { name: "Navegación principal" });
  return within(nav)
    .queryAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.getAttribute("aria-label"));
}
test("seller preserves Home through reload, and Explore through back/forward history", async () => {
  let router = await open("/");
  expect(activeSection()).toEqual(["Inicio"]);
  await act(async () => {
    await router.navigate({ to: "/productor", search: { tienda: "urki" } });
  });
  expect(activeSection()).toEqual(["Inicio"]);
  // Remount all app state while retaining the browser history entry, as a reload does.
  cleanup();
  render(<RouterProvider router={router} />);
  expect(activeSection()).toEqual(["Inicio"]);
  await act(async () => {
    await router.navigate({ to: "/explorar" });
  });
  expect(activeSection()).toEqual(["Productores"]);
  await act(async () => {
    await router.navigate({ to: "/productor", search: { tienda: "urki" } });
  });
  expect(activeSection()).toEqual(["Productores"]);
  expect(screen.getByRole("link", { name: "Volver" })).toHaveAttribute("href");
  await act(async () => {
    router.history.back();
  });
  expect(activeSection()).toEqual(["Productores"]);
  await act(async () => {
    router.history.forward();
  });
  expect(activeSection()).toEqual(["Productores"]);
});
test("profile submenus highlight Profile even when opened from Home", async () => {
  const router = await open("/");
  fireEvent.click(screen.getByRole("link", { name: "Mis favoritos" }));
  await screen.findByRole("heading", { name: "Mis favoritos" });
  expect(activeSection()).toEqual(["Perfil"]);
  await act(async () => {
    await router.navigate({ to: "/perfil", search: { apartado: "cuenta" } });
  });
  expect(activeSection()).toEqual(["Perfil"]);
});
test("a direct seller link uses the home catalogue when no navigation origin exists", async () => {
  await open("/productor?tienda=urki");
  expect(activeSection()).toEqual(["Inicio"]);
});

test("direct nested menus always identify their owning section", async () => {
  const router = await open("/perfil?apartado=productos");
  expect(activeSection()).toEqual(["Perfil"]);
  for (const apartado of [
    "nuevo",
    "horarios",
    "tienda",
    "estadisticas",
    "favoritos",
    "comisiones",
  ]) {
    await act(async () => {
      await router.navigate({ to: "/perfil", search: { apartado } });
    });
    expect(activeSection()).toEqual(["Perfil"]);
  }
  await act(async () => {
    await router.navigate({
      to: "/pedidos",
      search: { pedido: "pedido-inexistente" },
    });
  });
  expect(activeSection()).toEqual([]);
  await act(async () => {
    await router.navigate({ to: "/privacidad" });
  });
  expect(activeSection()).toEqual(["Perfil"]);
  await act(async () => {
    await router.navigate({ to: "/condiciones" });
  });
  expect(activeSection()).toEqual(["Perfil"]);
  await act(async () => {
    await router.navigate({ to: "/vender" });
  });
  expect(activeSection()).toEqual(["Perfil"]);
});

test("favorites back remembers Home after remount and falls back to Profile on direct access", async () => {
  const router = await open("/");
  fireEvent.click(screen.getByRole("link", { name: "Mis favoritos" }));
  await screen.findByRole("heading", { name: "Mis favoritos" });
  expect(
    screen.getByRole("link", { name: "Volver al inicio" }),
  ).toHaveAttribute("href", "/");
  cleanup();
  render(<RouterProvider router={router} />);
  expect(
    screen.getByRole("link", { name: "Volver al inicio" }),
  ).toHaveAttribute("href", "/");
  fireEvent.click(screen.getByRole("link", { name: "Volver al inicio" }));
  await screen.findByRole("heading", {
    name: "Productores cerca",
  });
  await act(async () => {
    await router.navigate({
      to: "/perfil",
      search: { apartado: "favoritos" },
      state: {},
    });
  });
  expect(
    screen.getByRole("link", { name: "Volver al perfil" }),
  ).toHaveAttribute("href", "/perfil?apartado=cuenta");
});
