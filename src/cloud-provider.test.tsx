import React from "react";
import { beforeEach, afterEach, test, expect, vi } from "vitest";
import {
  render,
  screen,
  waitFor,
  fireEvent,
  cleanup,
  act,
} from "@testing-library/react";
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { CloudProvider } from "./cloud-provider";
import { routeTree } from "./router";
import { seedStore } from "./lib/local-model";
import { readCachedCatalogue } from "./lib/catalogue-cache";
import { useUzta } from "./app-context";
import { CloudLoadFeedback } from "./components/route-loading";
import { Access } from "./components/access";
import {
  emptyCloudData,
  cartKey,
  writeCloudCart,
  readCloudCart,
} from "./lib/cloud-data";
const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  load: vi.fn(),
  persist: vi.fn(),
  callback: null as null | ((event: string, session: any) => void),
}));
vi.mock("./lib/cloud-client", () => ({
  authReturnUrl: () => "https://uzta-nu.vercel.app/",
  cloudClient: () => ({
    auth: {
      getSession: mocks.getSession,
      getUser: mocks.getUser,
      resetPasswordForEmail: mocks.resetPasswordForEmail,
      updateUser: mocks.updateUser,
      signInWithPassword: mocks.signInWithPassword,
      signUp: mocks.signUp,
      signOut: mocks.signOut,
      onAuthStateChange: (callback: any) => {
        mocks.callback = callback;
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  }),
}));
vi.mock("./lib/cloud-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./lib/cloud-data")>();
  return {
    ...actual,
    loadCloudData: mocks.load,
    persistCloudCommand: mocks.persist,
  };
});
const account = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "usuario@example.test",
};
function Probe() {
  const value = useUzta();
  return (
    <>
      <CloudLoadFeedback />
      <div data-testid="identity">
        {value.data.sessionActive ? value.data.profile.name : "Visitante"}
      </div>
      <button onClick={() => void value.refresh()}>Actualizar datos</button>
      <button
        disabled={value.busy}
        onClick={() =>
          void value.run({
            type: "profile",
            value: {
              ...value.data.profile,
              name: "Nombre guardado",
              location: "Localidad de prueba",
            },
          })
        }
      >
        Guardar nombre
      </button>
      {!value.data.sessionActive ? (
        <Access />
      ) : (
        <button onClick={() => void value.signOut()}>Salir</button>
      )}
    </>
  );
}
beforeEach(() => {
  sessionStorage.setItem("uzta.welcome.v1", "seen");
  vi.clearAllMocks();
  localStorage.clear();
  mocks.callback = null;
  mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
  mocks.updateUser.mockResolvedValue({ error: null });
  mocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
  mocks.getUser.mockResolvedValue({ data: { user: account }, error: null });
  mocks.load.mockImplementation(async (user) => ({
    data: {
      ...emptyCloudData(),
      sessionActive: !!user,
      profile: {
        name: user ? "Persona real" : "",
        email: user?.email ?? "",
        location: "",
        language: "Español",
      },
    },
    managedFarmId: null,
  }));
  mocks.persist.mockResolvedValue(undefined);
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  mocks.signInWithPassword.mockResolvedValue({
    data: { session: null },
    error: null,
  });
  mocks.signOut.mockImplementation(async () => {
    mocks.callback?.("SIGNED_OUT", null);
    return { error: null };
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
test("a new signed-out visitor sees the welcome before login and can reopen it from access", async () => {
  vi.stubEnv("MODE", "production");
  sessionStorage.removeItem("uzta.welcome.v1");
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(
    await screen.findByRole("dialog", { name: "Lo local sabe mejor." }),
  ).toBeInTheDocument();
  expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Saltar la guía" }));
  await act(() => router.navigate({ to: "/perfil" }));
  expect(
    await screen.findByRole("button", { name: "Iniciar sesión" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Cómo funciona UZTA" }));
  expect(
    screen.getByRole("dialog", { name: "Lo local sabe mejor." }),
  ).toBeInTheDocument();
  expect(mocks.signInWithPassword).not.toHaveBeenCalled();
});

test("the public catalogue remains available offline and refreshes on reconnect", async () => {
  vi.stubEnv("MODE", "production");
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
  const seed = seedStore();
  const farm = { ...seed.farms[0], name: "Productor guardado" };
  const farms = [farm];
  const products = seed.products.filter(
    (product) => product.farmId === farm.id,
  );
  mocks.load.mockResolvedValueOnce({
    data: { ...emptyCloudData(), farms, products },
    publicCatalogue: {
      farms: [{ ...farm, coverUrl: "temporary-token" }],
      products,
    },
    managedFarmId: null,
  });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findByRole("heading", { name: farm.name });
  expect(readCachedCatalogue()?.farms[0]).not.toHaveProperty("coverUrl");

  online.mockReturnValue(false);
  act(() => window.dispatchEvent(new Event("offline")));
  expect(screen.getByText(/último catálogo guardado/i)).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: farm.name })).toBeInTheDocument();
  const offlineCalls = mocks.load.mock.calls.length;

  online.mockReturnValue(true);
  act(() => window.dispatchEvent(new Event("online")));
  await waitFor(() =>
    expect(mocks.load.mock.calls.length).toBeGreaterThan(offlineCalls),
  );
  await waitFor(() =>
    expect(
      screen.queryByText(/último catálogo guardado/i),
    ).not.toBeInTheDocument(),
  );
});
test("a catalogue error on the favorites route stays inline and can be retried", async () => {
  vi.stubEnv("MODE", "production");
  mocks.load.mockRejectedValueOnce(new Error("Network unavailable"));
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({
      initialEntries: ["/perfil?apartado=favoritos"],
    }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(
    await screen.findByText("No se pudieron cargar los favoritos."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
  await waitFor(() =>
    expect(
      screen.queryByText("No se pudieron cargar los favoritos."),
    ).not.toBeInTheDocument(),
  );
});
test("the router replaces the previous title while producer data is pending", async () => {
  vi.stubEnv("MODE", "production");
  const data = emptyCloudData();
  const farm = {
    ...seedStore().farms[0],
    id: account.id,
    nameLanguage: undefined,
    descriptionLanguage: undefined,
  };
  const result = { data: { ...data, farms: [farm] }, managedFarmId: null };
  let finishLoad!: () => void;
  mocks.load.mockReturnValueOnce(
    new Promise<typeof result>((resolve) => {
      finishLoad = () => resolve(result);
    }),
  );
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/perfil"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Entrar");
  expect(document.title).toBe("Entrar · UZTA");

  await act(async () => {
    await router.navigate({ to: "/productor", search: { tienda: farm.id } });
  });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    "Productor",
  );
  expect(document.title).toBe("Productor · UZTA");
  const selector = screen.getByRole("combobox", {
    name: "Idioma de la interfaz",
  });
  fireEvent.change(selector, { target: { value: "fr" } });
  expect(document.title).toBe("Producteur · UZTA");
  expect(document.querySelector("main > [aria-live=polite]")).toHaveTextContent(
    "Chargement du producteur",
  );
  fireEvent.change(selector, { target: { value: "es" } });

  await act(async () => {
    finishLoad();
  });
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
    farm.name,
  );
  expect(document.title).toBe(`${farm.name} · UZTA`);
  expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute("lang", "");

  await act(async () => {
    await router.navigate({ to: "/perfil" });
  });
  expect(
    screen
      .getByRole("combobox", { name: "Idioma de la interfaz" })
      .closest("header"),
  ).not.toBeNull();
  expect(document.querySelector(".access-panel select")).toBeNull();
  fireEvent.click(
    screen.getByRole("button", { name: "¿Has olvidado tu contraseña?" }),
  );
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Entrar");
  expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent(
    "Recuperar contraseña",
  );
  expect(document.title).toBe("Entrar · UZTA");
});
test("session transport failure stops loading and can be retried without reloading the page", async () => {
  mocks.getSession.mockRejectedValueOnce(Error("offline"));
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  expect(
    (await screen.findByRole("button", { name: "Reintentar" })).parentElement,
  ).toHaveTextContent("recuperar la sesión");
  expect(document.querySelector(".cloud-loading-status")).toBeNull();
  expect(mocks.load).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  await waitFor(() => expect(mocks.load).toHaveBeenCalledWith(null));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("a sign-out transport failure preserves the current identity and reports the failure", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: "fixture", user: account } },
    error: null,
  });
  mocks.signOut.mockRejectedValueOnce(Error("offline"));
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await screen.findByText("Persona real");
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  expect(await screen.findByRole("dialog")).toHaveTextContent(
    "No se pudo cerrar la sesión",
  );
  expect(screen.getByTestId("identity")).toHaveTextContent("Persona real");
  expect(document.querySelector(".cloud-loading-status")).toBeNull();
});

test("a late post-save read cannot overwrite data loaded after an auth refresh", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: "fixture", user: account } },
    error: null,
  });
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await screen.findByText("Persona real");
  let oldRead: (value: any) => void = () => {};
  // A background read has already captured old data, but its response arrives late.
  const original = mocks.load.getMockImplementation()!;
  const oldData = await original(account);
  mocks.load.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        oldRead = resolve;
      }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Guardar nombre" }));
  await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
  mocks.load.mockImplementationOnce(async () => ({
    ...oldData,
    data: {
      ...oldData.data,
      profile: { ...oldData.data.profile, name: "Nombre guardado" },
    },
  }));
  await act(async () => {
    mocks.callback?.("TOKEN_REFRESHED", {
      access_token: "new-fixture",
      user: account,
    });
  });
  await screen.findByText("Nombre guardado");
  await act(async () => {
    oldRead(oldData);
  });
  expect(screen.getByTestId("identity")).toHaveTextContent("Nombre guardado");
});

test("a failed private save keeps the current data and shows the failure", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: "fixture", user: account } },
    error: null,
  });
  mocks.persist.mockRejectedValueOnce(Error("No se pudo guardar el cambio."));
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await screen.findByText("Persona real");
  fireEvent.click(screen.getByRole("button", { name: "Guardar nombre" }));
  expect(await screen.findByRole("dialog")).toHaveTextContent(
    "No se pudo guardar el cambio",
  );
  expect(screen.getByTestId("identity")).toHaveTextContent("Persona real");
});
test("signed-out cloud view never starts with the demonstration identity", async () => {
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Iniciar sesión" }),
    ).not.toBeDisabled(),
  );
  expect(screen.getByTestId("identity")).toHaveTextContent("Visitante");
  expect(screen.queryByText("Ana García")).not.toBeInTheDocument();
  expect(mocks.load).toHaveBeenCalledWith(null);
});
test("an invalid restored session never loads private account data", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: "fixture", user: account } },
    error: null,
  });
  mocks.getUser.mockResolvedValue({
    data: { user: null },
    error: { message: "invalid" },
  });
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  expect(
    (await screen.findByRole("button", { name: "Reintentar" })).parentElement,
  ).toHaveTextContent("sesión no es válida");
  expect(mocks.load).not.toHaveBeenCalled();
  expect(screen.getByTestId("identity")).toHaveTextContent("Visitante");
});
test("a verified session shows its own profile and sign-out removes that identity", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { access_token: "fixture", user: account } },
    error: null,
  });
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  expect(await screen.findByText("Persona real")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  await waitFor(() =>
    expect(screen.getByTestId("identity")).toHaveTextContent("Visitante"),
  );
  expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
});
test("registration waits for confirmation and passes only the approved return URL", async () => {
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Iniciar sesión" }),
    ).not.toBeDisabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Crear una cuenta" }));
  fireEvent.change(screen.getByLabelText("Nombre"), {
    target: { value: "Persona de prueba" },
  });
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: "prueba@example.test" },
  });
  fireEvent.change(screen.getByLabelText("Contraseña"), {
    target: { value: "fixture-only-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Crear cuenta" }));
  expect(await screen.findByRole("status")).toHaveTextContent(
    "confirmar la cuenta",
  );
  expect(mocks.signUp.mock.calls[0][0].options.emailRedirectTo).toBe(
    "https://uzta-nu.vercel.app/",
  );
  expect(screen.getByTestId("identity")).toHaveTextContent("Visitante");
});

test("catalogue failure remains a Supabase error and never offers a demo fallback", async () => {
  mocks.load.mockRejectedValueOnce(new Error("No se pudo cargar el catálogo."));
  const switchMode = vi.fn();
  render(
    <CloudProvider switchMode={switchMode}>
      <Probe />
    </CloudProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Reintentar" }),
    ).toBeInTheDocument(),
  );
  expect(
    screen.getByRole("button", { name: "Reintentar" }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /demostración/i }),
  ).not.toBeInTheDocument();
  expect(switchMode).not.toHaveBeenCalled();
});

function FavoriteProbe() {
  const v = useUzta();
  return (
    <>
      <button
        disabled={v.busy}
        onClick={() => void v.run({ type: "favorite", id: "product" })}
      >
        Favorito prueba
      </button>
      <output>
        {v.data.favorites.includes("product") ? "Guardado" : "Sin guardar"}
      </output>
    </>
  );
}
test("favorites update immediately, rollback errors and avoid a catalogue reload", async () => {
  mocks.getSession.mockResolvedValue({
    data: { session: { user: account, access_token: "token" } },
    error: null,
  });
  let reject!: (e: Error) => void;
  mocks.persist.mockImplementation(
    () =>
      new Promise((_, r) => {
        reject = r;
      }),
  );
  render(
    <CloudProvider switchMode={() => {}}>
      <FavoriteProbe />
    </CloudProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Favorito prueba" }),
    ).toBeEnabled(),
  );
  const reads = mocks.load.mock.calls.length;
  fireEvent.click(screen.getByRole("button", { name: "Favorito prueba" }));
  expect(screen.getByText("Guardado")).toBeInTheDocument();
  await act(async () => reject(Error("offline")));
  expect(screen.getByText("Sin guardar")).toBeInTheDocument();
  expect(mocks.load.mock.calls.length).toBe(reads);
});

test("password reset uses the approved UZTA return URL and a neutral response", async () => {
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "¿Has olvidado tu contraseña?" }),
    ).toBeEnabled(),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "¿Has olvidado tu contraseña?" }),
  );
  fireEvent.change(screen.getByLabelText("Correo electrónico"), {
    target: { value: "unknown@example.test" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Enviar enlace de recuperación" }),
  );
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Si existe una cuenta",
  );
  expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith(
    "unknown@example.test",
    { redirectTo: "https://uzta-nu.vercel.app/" },
  );
});
test("a recovery event allows a password change only for the verified recovery account", async () => {
  const session = { user: account, access_token: "recovery" };
  mocks.getSession.mockResolvedValue({ data: { session }, error: null });
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await screen.findByText("Persona real");
  act(() => mocks.callback?.("PASSWORD_RECOVERY", session));
  await screen.findByRole("heading", { name: "Cambiar contraseña" });
  fireEvent.change(screen.getByLabelText("Nueva contraseña"), {
    target: { value: "isolated-new-password" },
  });
  fireEvent.change(screen.getByLabelText("Repetir contraseña"), {
    target: { value: "isolated-new-password" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Guardar contraseña" }));
  await waitFor(() =>
    expect(mocks.updateUser).toHaveBeenCalledWith({
      password: "isolated-new-password",
    }),
  );
  expect(
    await screen.findByText("Contraseña actualizada."),
  ).toBeInTheDocument();
});

test("visitors can add from Home and see their local basket without a reservation call", async () => {
  vi.stubEnv("MODE", "production");
  const fixtures = seedStore();
  const farm = { ...fixtures.farms[0], id: account.id };
  const id = "00000000-0000-4000-8000-000000000009";
  const product = { ...fixtures.products[0], id, farmId: farm.id };
  mocks.load.mockResolvedValueOnce({
    data: { ...emptyCloudData(), farms: [farm], products: [product] },
    managedFarmId: null,
  });
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Añadir Tomates a la cesta" }),
  );
  expect(readCloudCart(null).quantities).toEqual({ [id]: 1 });
  expect(readCloudCart(account.id).quantities).toEqual({});
  await act(async () => {
    await router.navigate({ to: "/cesta" });
  });
  expect(screen.getByRole("heading", { name: "Tomates" })).toBeInTheDocument();
  expect(screen.getByLabelText("Total de productos")).toHaveTextContent("2,80");
  expect(screen.queryByLabelText("Correo electrónico")).toBeNull();
  expect(mocks.persist).not.toHaveBeenCalled();
});

test("restored verified session retains the visitor basket while invalid sessions leave it untouched", async () => {
  const guest = {
    quantities: { ["00000000-0000-4000-8000-000000000020"]: 2 },
    message: "Visitante",
  };
  writeCloudCart(null, guest);
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { user: account, access_token: "restored" } },
    error: null,
  });
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await waitFor(() => expect(mocks.load).toHaveBeenCalledWith(account));
  expect(readCloudCart(account.id)).toEqual(guest);
  expect(localStorage.getItem(cartKey(null))).toBeNull();
  cleanup();
  localStorage.clear();
  mocks.load.mockClear();
  writeCloudCart(null, guest);
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { user: account, access_token: "invalid" } },
    error: null,
  });
  mocks.getUser.mockResolvedValueOnce({
    data: { user: null },
    error: { message: "expired" },
  });
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await screen.findByRole("button", { name: "Reintentar" });
  expect(mocks.load).not.toHaveBeenCalled();
  expect(readCloudCart(null)).toEqual(guest);
  expect(readCloudCart(account.id)).toEqual({ quantities: {}, message: "" });
});

test("a late identity check after logout cannot move the visitor basket to the old account", async () => {
  const guest = {
    quantities: { ["00000000-0000-4000-8000-000000000020"]: 1 },
    message: "Visitante",
  };
  writeCloudCart(null, guest);
  let finish!: (value: any) => void;
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { user: account, access_token: "old" } },
    error: null,
  });
  mocks.getUser.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  render(
    <CloudProvider switchMode={() => {}}>
      <Probe />
    </CloudProvider>,
  );
  await waitFor(() => expect(mocks.getUser).toHaveBeenCalled());
  act(() => mocks.callback?.("SIGNED_OUT", null));
  await waitFor(() => expect(mocks.load).toHaveBeenCalledWith(null));
  await act(async () => finish({ data: { user: account }, error: null }));
  expect(mocks.load).not.toHaveBeenCalledWith(account);
  expect(readCloudCart(null)).toEqual(guest);
  expect(localStorage.getItem(cartKey(account.id))).toBeNull();
});

test("a saved reservation returns true without a blocking modal when the post-save reload fails", async () => {
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { user: account, access_token: "token" } },
    error: null,
  });
  mocks.getUser.mockResolvedValueOnce({
    data: { user: account },
    error: null,
  });
  mocks.load
    .mockResolvedValueOnce({ data: emptyCloudData(), managedFarmId: null })
    .mockRejectedValueOnce(new Error("Reload failed"));
  mocks.persist.mockResolvedValueOnce(undefined);
  let result: boolean | undefined;
  function ReserveProbe() {
    const { run, busy } = useUzta();
    return (
      <button
        disabled={busy}
        onClick={async () => {
          result = await run({
            type: "reserve",
            id: "00000000-0000-4000-8000-000000000099",
            slotId: "00000000-0000-4000-8000-000000000088",
            now: "2039-01-01T00:00:00Z",
          });
        }}
      >
        Probar reserva
      </button>
    );
  }
  render(
    <CloudProvider switchMode={() => {}}>
      <ReserveProbe />
    </CloudProvider>,
  );
  const button = await screen.findByRole("button", { name: "Probar reserva" });
  await waitFor(() => expect(button).toBeEnabled());
  await act(async () => {
    fireEvent.click(button);
  });
  await waitFor(() => expect(result).toBe(true));
  expect(
    screen.queryByText(/no se pudo actualizar la pantalla/i),
  ).toBeNull();
});

const secondAccount = {
  id: "00000000-0000-4000-8000-000000000002",
  email: "otra@example.test",
};

function SessionStateProbe() {
  const value = useUzta();
  return (
    <>
      <div data-testid="user-id">{value.userId ?? "none"}</div>
      <div data-testid="farm-id">{value.managedFarmId ?? "none"}</div>
      <div data-testid="busy">{String(value.busy)}</div>
      <div data-testid="loading-data">{String(!!value.loadingData)}</div>
      <div data-testid="profile-name">
        {value.data.sessionActive ? value.data.profile.name : "Visitante"}
      </div>
      <div data-testid="error">{value.storageError}</div>
    </>
  );
}

test("silent token refresh for the same user keeps userId, managedFarmId, data, and non-blocking UI state", async () => {
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { access_token: "token-1", user: account } },
    error: null,
  });
  mocks.load.mockResolvedValueOnce({
    data: {
      ...emptyCloudData(),
      sessionActive: true,
      profile: {
        name: "Productor Activo",
        email: account.email,
        location: "",
        language: "Español",
      },
    },
    managedFarmId: "farm-urki",
  });
  let finishRefreshUser!: (value: any) => void;
  mocks.getUser
    .mockResolvedValueOnce({ data: { user: account }, error: null })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRefreshUser = resolve;
        }),
    );

  render(
    <CloudProvider switchMode={() => {}}>
      <SessionStateProbe />
    </CloudProvider>,
  );

  await waitFor(() =>
    expect(screen.getByTestId("user-id")).toHaveTextContent(account.id),
  );
  expect(screen.getByTestId("farm-id")).toHaveTextContent("farm-urki");
  expect(screen.getByTestId("busy")).toHaveTextContent("false");
  expect(screen.getByTestId("loading-data")).toHaveTextContent("false");
  expect(screen.getByTestId("profile-name")).toHaveTextContent(
    "Productor Activo",
  );

  mocks.load.mockResolvedValueOnce({
    data: {
      ...emptyCloudData(),
      sessionActive: true,
      profile: {
        name: "Productor Activo",
        email: account.email,
        location: "",
        language: "Español",
      },
    },
    managedFarmId: "farm-urki",
  });

  await act(async () => {
    mocks.callback?.("TOKEN_REFRESHED", {
      access_token: "token-2",
      user: account,
    });
  });

  // While silent refresh is still in flight, identity, farm, data, and UI stay intact and non-blocking.
  expect(screen.getByTestId("user-id")).toHaveTextContent(account.id);
  expect(screen.getByTestId("farm-id")).toHaveTextContent("farm-urki");
  expect(screen.getByTestId("busy")).toHaveTextContent("false");
  expect(screen.getByTestId("loading-data")).toHaveTextContent("false");
  expect(screen.getByTestId("profile-name")).toHaveTextContent(
    "Productor Activo",
  );

  await act(async () => {
    finishRefreshUser({ data: { user: account }, error: null });
  });

  await waitFor(() => expect(mocks.load).toHaveBeenCalledTimes(2));
  expect(screen.getByTestId("user-id")).toHaveTextContent(account.id);
  expect(screen.getByTestId("farm-id")).toHaveTextContent("farm-urki");
  expect(screen.getByTestId("busy")).toHaveTextContent("false");
  expect(screen.getByTestId("loading-data")).toHaveTextContent("false");
});

test("switching to a different user clears the previous identity and farm while loading the new account", async () => {
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { access_token: "token-a", user: account } },
    error: null,
  });
  mocks.load.mockResolvedValueOnce({
    data: {
      ...emptyCloudData(),
      sessionActive: true,
      profile: {
        name: "Cuenta A",
        email: account.email,
        location: "",
        language: "Español",
      },
    },
    managedFarmId: "farm-a",
  });
  let finishUserB!: (value: any) => void;
  mocks.getUser
    .mockResolvedValueOnce({ data: { user: account }, error: null })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishUserB = resolve;
        }),
    );

  render(
    <CloudProvider switchMode={() => {}}>
      <SessionStateProbe />
    </CloudProvider>,
  );

  await waitFor(() =>
    expect(screen.getByTestId("user-id")).toHaveTextContent(account.id),
  );
  expect(screen.getByTestId("farm-id")).toHaveTextContent("farm-a");

  mocks.load.mockResolvedValueOnce({
    data: {
      ...emptyCloudData(),
      sessionActive: true,
      profile: {
        name: "Cuenta B",
        email: secondAccount.email,
        location: "",
        language: "Español",
      },
    },
    managedFarmId: null,
  });

  await act(async () => {
    mocks.callback?.("SIGNED_IN", {
      access_token: "token-b",
      user: secondAccount,
    });
  });

  // Real identity change must immediately clear previous user/farm and show loading.
  expect(screen.getByTestId("user-id")).toHaveTextContent("none");
  expect(screen.getByTestId("farm-id")).toHaveTextContent("none");
  expect(screen.getByTestId("busy")).toHaveTextContent("true");
  expect(screen.getByTestId("loading-data")).toHaveTextContent("true");
  expect(screen.getByTestId("profile-name")).toHaveTextContent("Visitante");

  await act(async () => {
    finishUserB({ data: { user: secondAccount }, error: null });
  });

  await waitFor(() =>
    expect(screen.getByTestId("user-id")).toHaveTextContent(secondAccount.id),
  );
  expect(screen.getByTestId("farm-id")).toHaveTextContent("none");
  expect(screen.getByTestId("profile-name")).toHaveTextContent("Cuenta B");
  expect(screen.getByTestId("busy")).toHaveTextContent("false");
});

test("transient data error during silent token refresh preserves identity and farm, while rejected session clears them", async () => {
  mocks.getSession.mockResolvedValueOnce({
    data: { session: { access_token: "token-1", user: account } },
    error: null,
  });
  mocks.load
    .mockResolvedValueOnce({
      data: {
        ...emptyCloudData(),
        sessionActive: true,
        profile: {
          name: "Productor Activo",
          email: account.email,
          location: "",
          language: "Español",
        },
      },
      managedFarmId: "farm-urki",
    })
    .mockRejectedValueOnce(new Error("Network hiccup"));

  render(
    <CloudProvider switchMode={() => {}}>
      <SessionStateProbe />
    </CloudProvider>,
  );

  await waitFor(() =>
    expect(screen.getByTestId("user-id")).toHaveTextContent(account.id),
  );
  expect(screen.getByTestId("farm-id")).toHaveTextContent("farm-urki");

  // Transient error after verified getUser() keeps identity, farm, and data.
  await act(async () => {
    mocks.callback?.("TOKEN_REFRESHED", {
      access_token: "token-2",
      user: account,
    });
  });

  await waitFor(() =>
    expect(screen.getByTestId("error")).not.toHaveTextContent(/^$/),
  );
  expect(screen.getByTestId("user-id")).toHaveTextContent(account.id);
  expect(screen.getByTestId("farm-id")).toHaveTextContent("farm-urki");
  expect(screen.getByTestId("profile-name")).toHaveTextContent(
    "Productor Activo",
  );
  expect(screen.getByTestId("busy")).toHaveTextContent("false");

  // Explicitly rejected token MUST clear identity and farm for security.
  mocks.getUser.mockResolvedValueOnce({
    data: { user: null },
    error: { message: "invalid token" },
  });
  await act(async () => {
    mocks.callback?.("TOKEN_REFRESHED", {
      access_token: "token-invalid",
      user: account,
    });
  });

  await waitFor(() =>
    expect(screen.getByTestId("user-id")).toHaveTextContent("none"),
  );
  expect(screen.getByTestId("farm-id")).toHaveTextContent("none");
  expect(screen.getByTestId("profile-name")).toHaveTextContent("Visitante");
  expect(screen.getByTestId("error")).toHaveTextContent(/sesión no es válida/i);
  expect(screen.getByTestId("busy")).toHaveTextContent("false");
});
