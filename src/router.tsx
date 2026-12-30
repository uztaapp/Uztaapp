import { useOffline } from "./lib/connection";
import { usePageMeta } from "./lib/page-meta";
import {
  NavigationOrigin,
  useNavigationOrigin,
  type NavigationSection,
} from "./components/navigation-origin";
import {
  ArrowRight,
  House,
  Search,
  ShoppingBag,
  UserRound,
} from "lucide-react";
import { Privacidad } from "./pages/privacidad";
import { Condiciones } from "./pages/condiciones";
import { Vender } from "./pages/vender";
import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  Link,
  useRouterState,
  useLinkProps,
  useNavigate,
} from "@tanstack/react-router";
import { DemoProvider, ModeBanner, useDemo } from "./design";
import { lazy, Suspense, useState } from "react";
import { parseAdminSection } from "./lib/admin";
import { categories } from "./lib/local-model";
import { SkeletonLines } from "./components/route-loading";
import { Explorar } from "./pages/explorar";
import {
  CloudLoadFeedback,
  LoadingAnnouncement,
} from "./components/route-loading";
import { HeaderFrame, HeaderLayout } from "./components/app-header";
import { Inicio } from "./pages/inicio";
import { Productor } from "./pages/productor";
import { Cesta } from "./pages/cesta";
import { Pedidos } from "./pages/pedidos";
import { Perfil } from "./pages/perfil";
import { AppRecovery, RootRecovery } from "./components/app-recovery";
import { t, useLanguage } from "./lib/language";
import { WelcomeGuide } from "./components/welcome-guide";
const destinations = [
  ["/", "Inicio", House],
  ["/explorar", "Productores", Search],
  ["/cesta", "Cesta", ShoppingBag],
  ["/perfil", "Perfil", UserRound],
] as const;
function RootShell() {
  return <Outlet />;
}
function UztaLayout() {
  return (
    <DemoProvider>
      <ModeBanner />
      <Outlet />
    </DemoProvider>
  );
}
function AdminLayout() {
  useLanguage();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  return (
    <>
      <a className="skip" href="#contenido-admin">
        {t("Saltar al contenido")}
      </a>
      <div id="contenido-admin">
        <AppRecovery key={pathname}>
          <Outlet />
        </AppRecovery>
      </div>
    </>
  );
}
function AppLayout() {
  useLanguage();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  return (
    <>
      <div className="app">
        <a className="skip" href="#contenido">
          {t("Saltar al contenido")}
        </a>
        <NavigationOrigin>
          <HeaderLayout>
            <main id="contenido">
              <RouteContent pathname={pathname} />
            </main>
            <BottomNavigation />
          </HeaderLayout>
        </NavigationOrigin>
      </div>
      <WelcomeGuide />
    </>
  );
}
export function Shell() {
  return <RootShell />;
}
const loadingLabels: Record<string, string> = {
  "/": "Cargando productos…",
  "/explorar": "Cargando productores…",
  "/cesta": "Cargando tu cesta…",
  "/pedidos": "Comprobando sesión…",
  "/perfil": "Comprobando sesión…",
  "/productor": "Cargando productor…",
  "/admin": "Comprobando sesión…",
};

function RouteContent({ pathname }: { pathname: string }) {
  const { loadingData, usingCachedCatalogue } = useDemo();
  const offline = useOffline();
  const profileSection = useRouterState({
    select: (state) =>
      (state.location.search as { apartado?: string }).apartado,
  });
  const inlineCatalogue =
    ["/", "/explorar", "/cesta"].includes(pathname) ||
    (pathname === "/perfil" && profileSection === "favoritos");
  const [sectionMessage, setSectionMessage] = useState("");
  const label = sectionMessage || (loadingData ? loadingLabels[pathname] : "");
  return (
    <LoadingAnnouncement.Provider value={setSectionMessage}>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {label ? t(label) : ""}
      </div>
      {pathname === "/" && loadingData && (
        <p className="catalogue-loading-pill" aria-hidden="true">
          {t(loadingLabels["/"])}
        </p>
      )}
      {(offline || usingCachedCatalogue) && (
        <p className="offline-banner" role="status">
          {t(
            offline
              ? usingCachedCatalogue
                ? "Sin conexión · Mostramos el último catálogo guardado."
                : "Sin conexión."
              : "Mostramos el último catálogo guardado.",
          )}
        </p>
      )}
      {!inlineCatalogue && <CloudLoadFeedback />}
      <AppRecovery
        key={pathname}
        header={pathname === "/" ? <HeaderFrame commonActions /> : undefined}
      >
        <Outlet />
      </AppRecovery>
    </LoadingAnnouncement.Provider>
  );
}

function NavigationItem({
  to,
  label,
  children,
}: {
  to: NavigationSection;
  label: string;
  children: React.ReactNode;
}) {
  const section = useNavigationOrigin();
  const props = useLinkProps({ to });
  const active = section === to;
  return (
    <a
      {...props}
      aria-label={t(label)}
      className={active ? "active" : undefined}
      aria-current={active ? "page" : undefined}
      data-status={active ? "active" : undefined}
    >
      {children}
    </a>
  );
}
function BottomNavigation() {
  useLanguage();
  const { data } = useDemo();
  const count = Object.values(data.quantities).filter((q) => q > 0).length;
  return (
    <nav className="bottom-navigation" aria-label={t("Navegación principal")}>
      {destinations.map(([to, name, Icon]) => (
        <NavigationItem key={to} to={to} label={name}>
          <span className="nav-icon">
            <Icon size={22} aria-hidden="true" />
            {to === "/cesta" && count > 0 ? (
              <span className="nav-count">{count}</span>
            ) : null}
          </span>
          <span>{t(name)}</span>
        </NavigationItem>
      ))}
    </nav>
  );
}
function NotFound() {
  useLanguage();
  const title = t("Página no encontrada");
  usePageMeta({ title, noindex: true });
  const navigate = useNavigate();
  return (
    <section className="not-found">
      <div className="empty-illustration" aria-hidden="true">
        <ShoppingBag size={42} strokeWidth={1.35} />
      </div>
      <h1>{title}</h1>
      <p>{t("Comprueba el enlace o busca algo en el catálogo.")}</p>
      <form
        className="not-found-search"
        onSubmit={(event) => {
          event.preventDefault();
          const q = String(
            new FormData(event.currentTarget).get("q") ?? "",
          ).trim();
          void navigate({ to: "/explorar", search: { q: q || undefined } });
        }}
      >
        <label className="sr-only" htmlFor="missing-page-search">
          {t("Buscar productos, productores o localidades")}
        </label>
        <input
          id="missing-page-search"
          type="search"
          name="q"
          maxLength={100}
          placeholder={t("Buscar productos, productores o localidades")}
        />
        <button type="submit" aria-label={t("Buscar")}>
          <Search size={20} aria-hidden="true" />
        </button>
      </form>
      <h2>{t("Quizá buscabas")}</h2>
      <ul>
        <li>
          <Link to="/explorar">
            {t("Productores")}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </li>
      </ul>
      <Link className="primary" to="/">
        {t("Volver al inicio")}
      </Link>
    </section>
  );
}
const root = createRootRoute({
  errorComponent: RootRecovery,
  component: Shell,
  notFoundComponent: NotFound,
});
const uztaLayout = createRoute({
  getParentRoute: () => root,
  id: "uzta-app",
  component: UztaLayout,
});
const adminLayout = createRoute({
  getParentRoute: () => uztaLayout,
  id: "uzta-admin",
  component: AdminLayout,
});
const appLayout = createRoute({
  getParentRoute: () => uztaLayout,
  id: "uzta-main",
  component: AppLayout,
});
const home = createRoute({
  getParentRoute: () => appLayout,
  path: "/",
  component: Inicio,
});
function parseOptionalCategory(value: unknown): string | undefined {
  return typeof value === "string" &&
    (categories as readonly string[]).includes(value)
    ? value
    : undefined;
}
const explore = createRoute({
  getParentRoute: () => appLayout,
  path: "/explorar",
  validateSearch: (
    s: Record<string, unknown>,
  ): { q?: string; categoria?: string } => ({
    q: typeof s.q === "string" ? s.q.slice(0, 100) : undefined,
    categoria: parseOptionalCategory(s.categoria),
  }),
  component: Explorar,
});
const producer = createRoute({
  getParentRoute: () => appLayout,
  path: "/productor",
  validateSearch: (
    s: Record<string, unknown>,
  ): { tienda?: string; producto?: string } => ({
    tienda: typeof s.tienda === "string" ? s.tienda : undefined,
    producto: typeof s.producto === "string" ? s.producto : undefined,
  }),
  component: Productor,
});
const basket = createRoute({
  getParentRoute: () => appLayout,
  path: "/cesta",
  component: Cesta,
});
const orders = createRoute({
  getParentRoute: () => appLayout,
  path: "/pedidos",
  validateSearch: (
    s: Record<string, unknown>,
  ): { pedido?: string; vista?: string } => ({
    pedido: typeof s.pedido === "string" ? s.pedido : undefined,
    vista: typeof s.vista === "string" ? s.vista : undefined,
  }),
  component: Pedidos,
});
const profile = createRoute({
  getParentRoute: () => appLayout,
  path: "/perfil",
  validateSearch: (s: Record<string, unknown>): { apartado?: string } => ({
    apartado: typeof s.apartado === "string" ? s.apartado : undefined,
  }),
  component: Perfil,
});
const privacy = createRoute({
  getParentRoute: () => appLayout,
  path: "/privacidad",
  component: Privacidad,
});
const terms = createRoute({
  getParentRoute: () => appLayout,
  path: "/condiciones",
  component: Condiciones,
});
const sell = createRoute({
  getParentRoute: () => appLayout,
  path: "/vender",
  component: Vender,
});
const notFoundRoute = createRoute({
  getParentRoute: () => appLayout,
  path: "$",
  component: NotFound,
});
const LazyAdmin = lazy(() =>
  import("./pages/admin").then((mod) => ({ default: mod.Admin })),
);
function AdminRouteComponent() {
  return (
    <Suspense
      fallback={
        <div className="info-panel" role="status">
          <SkeletonLines />
        </div>
      }
    >
      <LazyAdmin />
    </Suspense>
  );
}
const adminUuidRe =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parseOptionalUuid(value: unknown): string | undefined {
  return typeof value === "string" && adminUuidRe.test(value) ? value : undefined;
}
const admin = createRoute({
  getParentRoute: () => adminLayout,
  path: "/admin",
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    seccion?: string;
    productor?: string;
    producto?: string;
    pedido?: string;
    cliente?: string;
  } => ({
    seccion:
      typeof s.seccion === "string" ? parseAdminSection(s.seccion) : undefined,
    productor: parseOptionalUuid(s.productor),
    producto: parseOptionalUuid(s.producto),
    pedido: parseOptionalUuid(s.pedido),
    cliente: parseOptionalUuid(s.cliente),
  }),
  component: AdminRouteComponent,
});
function AdminReportsRouteComponent() {
  return (
    <Suspense
      fallback={
        <div className="info-panel" role="status">
          <SkeletonLines />
        </div>
      }
    >
      <LazyAdmin defaultSection="informes" />
    </Suspense>
  );
}
const adminReports = createRoute({
  getParentRoute: () => adminLayout,
  path: "/admin/reports",
  component: AdminReportsRouteComponent,
});
const LazyDemoShell = lazy(() =>
  import("./demo/demo-shell").then((mod) => ({ default: mod.DemoShell })),
);
function DemoShellRouteComponent() {
  return (
    <Suspense
      fallback={
        <div className="info-panel" role="status">
          <SkeletonLines />
        </div>
      }
    >
      <LazyDemoShell />
    </Suspense>
  );
}
const demoLayout = createRoute({
  getParentRoute: () => root,
  path: "/demo",
  component: DemoShellRouteComponent,
});
const demoHome = createRoute({
  getParentRoute: () => demoLayout,
  path: "/",
  component: Inicio,
});
const demoExplore = createRoute({
  getParentRoute: () => demoLayout,
  path: "/explorar",
  validateSearch: (
    s: Record<string, unknown>,
  ): { q?: string; categoria?: string } => ({
    q: typeof s.q === "string" ? s.q.slice(0, 100) : undefined,
    categoria: parseOptionalCategory(s.categoria),
  }),
  component: Explorar,
});
const demoProducer = createRoute({
  getParentRoute: () => demoLayout,
  path: "/productor",
  validateSearch: (
    s: Record<string, unknown>,
  ): { tienda?: string; producto?: string } => ({
    tienda: typeof s.tienda === "string" ? s.tienda : undefined,
    producto: typeof s.producto === "string" ? s.producto : undefined,
  }),
  component: Productor,
});
const demoBasket = createRoute({
  getParentRoute: () => demoLayout,
  path: "/cesta",
  component: Cesta,
});
const demoOrders = createRoute({
  getParentRoute: () => demoLayout,
  path: "/pedidos",
  validateSearch: (
    s: Record<string, unknown>,
  ): { pedido?: string; vista?: string } => ({
    pedido: typeof s.pedido === "string" ? s.pedido : undefined,
    vista: typeof s.vista === "string" ? s.vista : undefined,
  }),
  component: Pedidos,
});
const demoProfile = createRoute({
  getParentRoute: () => demoLayout,
  path: "/perfil",
  validateSearch: (s: Record<string, unknown>): { apartado?: string } => ({
    apartado: typeof s.apartado === "string" ? s.apartado : undefined,
  }),
  component: Perfil,
});
export const routeTree = root.addChildren([
  demoLayout.addChildren([
    demoHome,
    demoExplore,
    demoProducer,
    demoBasket,
    demoOrders,
    demoProfile,
  ]),
  uztaLayout.addChildren([
    adminLayout.addChildren([admin, adminReports]),
    appLayout.addChildren([
      privacy,
      terms,
      sell,
      home,
      explore,
      producer,
      basket,
      orders,
      profile,
      notFoundRoute,
    ]),
  ]),
]);
export const router = createRouter({ routeTree });
declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
