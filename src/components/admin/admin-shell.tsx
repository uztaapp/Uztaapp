import { Link } from "@tanstack/react-router";
import {
  Activity,
  ArrowLeft,
  CalendarClock,
  Coins,
  ExternalLink,
  FileBarChart2,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquareWarning,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  ScrollText,
  Settings,
  ShoppingBasket,
  Store,
  UserCircle2,
  Users,
  X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useDemoEnabled } from "../../demo/demo-access";
import type { AdminSection } from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";

type NavKey =
  | "inicio"
  | "actividad"
  | "productores"
  | "productos"
  | "pedidos"
  | "recogidas"
  | "clientes"
  | "finanzas"
  | "informes"
  | "resenas"
  | "configuracion"
  | "auditoria";

type NavItem = {
  key: NavKey;
  label: string;
  icon: typeof LayoutDashboard;
};

type NavGroup = {
  id: string;
  heading: string;
  items: readonly NavItem[];
};

const navGroups: readonly NavGroup[] = [
  {
    id: "general",
    heading: "General",
    items: [
      { key: "inicio", label: "Inicio", icon: LayoutDashboard },
      { key: "actividad", label: "Actividad", icon: Activity },
    ],
  },
  {
    id: "gestion",
    heading: "Gestión",
    items: [
      { key: "productores", label: "Productores", icon: Store },
      { key: "productos", label: "Productos", icon: Package },
      { key: "pedidos", label: "Pedidos", icon: ShoppingBasket },
      { key: "recogidas", label: "Recogidas", icon: CalendarClock },
      { key: "clientes", label: "Clientes", icon: Users },
    ],
  },
  {
    id: "negocio",
    heading: "Negocio",
    items: [
      { key: "finanzas", label: "Finanzas", icon: Coins },
      { key: "informes", label: "Informes", icon: FileBarChart2 },
      {
        key: "resenas",
        label: "Reseñas e incidencias",
        icon: MessageSquareWarning,
      },
    ],
  },
  {
    id: "sistema",
    heading: "Sistema",
    items: [
      { key: "configuracion", label: "Configuración", icon: Settings },
      { key: "auditoria", label: "Auditoría", icon: ScrollText },
    ],
  },
];

const sectionLabels: Record<AdminSection, string> = {
  inicio: "Inicio",
  actividad: "Actividad",
  productores: "Productores",
  solicitudes: "Solicitudes",
  productos: "Productos",
  pedidos: "Pedidos",
  recogidas: "Recogidas",
  clientes: "Clientes",
  finanzas: "Finanzas",
  informes: "Informes",
  resenas: "Reseñas",
  incidencias: "Incidencias",
  configuracion: "Configuración",
  auditoria: "Auditoría",
};

const sectionGroupLabels: Record<AdminSection, string> = {
  inicio: "General",
  actividad: "General",
  productores: "Gestión",
  solicitudes: "Gestión",
  productos: "Gestión",
  pedidos: "Gestión",
  recogidas: "Gestión",
  clientes: "Gestión",
  finanzas: "Negocio",
  informes: "Negocio",
  resenas: "Negocio",
  incidencias: "Negocio",
  configuracion: "Sistema",
  auditoria: "Sistema",
};

function isNavItemActive(key: NavKey, section: AdminSection): boolean {
  if (key === "productores") {
    return section === "productores" || section === "solicitudes";
  }
  if (key === "resenas") {
    return section === "resenas" || section === "incidencias";
  }
  return section === key;
}

const collapseStorageKey = "uzta_admin_sidebar_collapsed";

function readCollapsedPreference(): boolean {
  try {
    return window.localStorage.getItem(collapseStorageKey) === "1";
  } catch {
    return false;
  }
}

export function AdminShell({
  section,
  onSignOut,
  children,
}: {
  section: AdminSection;
  onSignOut?: () => void | Promise<void>;
  children: ReactNode;
}) {
  useLanguage();
  const demoEnabled = useDemoEnabled();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setCollapsed(readCollapsedPreference());
  }, []);

  // Close mobile/tablet drawer whenever section changes.
  useEffect(() => {
    setDrawerOpen(false);
  }, [section]);

  // Close drawer automatically if viewport rotates/resizes back to desktop layout.
  useEffect(() => {
    if (!drawerOpen || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 961px)");
    const closeOnDesktop = () => {
      if (mq.matches) setDrawerOpen(false);
    };
    closeOnDesktop();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", closeOnDesktop);
      return () => mq.removeEventListener("change", closeOnDesktop);
    }
    mq.addListener(closeOnDesktop);
    return () => mq.removeListener(closeOnDesktop);
  }, [drawerOpen]);

  // Allow Escape key to close drawer and lock body scroll while open.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerOpen]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(collapseStorageKey, next ? "1" : "0");
      } catch {
        // Ignore storage errors (private mode, sandboxed frames).
      }
      return next;
    });
  };

  const currentLabel = t(sectionLabels[section]);
  const currentGroup = t(sectionGroupLabels[section]);

  const renderNavGroups = (options: {
    compact?: boolean;
    onNavigate?: () => void;
  }) => (
    <div className="adm-nav-stack">
      {navGroups.map((group) => (
        <nav
          key={group.id}
          className="adm-nav-group"
          aria-label={t(group.heading)}
        >
          {!options.compact && (
            <span className="adm-nav-heading">{t(group.heading)}</span>
          )}
          <div className="adm-nav-list">
            {group.items.map(({ key, label, icon: Icon }) => {
              const active = isNavItemActive(key, section);
              const translatedLabel = t(label);
              return (
                <Link
                  key={key}
                  to={key === "informes" ? "/admin/reports" : "/admin"}
                  search={key === "informes" ? undefined : { seccion: key }}
                  className={active ? "adm-nav-link active" : "adm-nav-link"}
                  aria-current={active ? "page" : undefined}
                  title={options.compact ? translatedLabel : undefined}
                  onClick={options.onNavigate}
                >
                  <Icon
                    size={17}
                    strokeWidth={active ? 2.1 : 1.75}
                    aria-hidden="true"
                  />
                  {!options.compact && (
                    <span className="adm-nav-label">{translatedLabel}</span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      ))}
    </div>
  );

  const handleSignOut = () => {
    setDrawerOpen(false);
    if (onSignOut) void onSignOut();
  };

  return (
    <div
      className={
        collapsed ? "admin-workspace adm-collapsed" : "admin-workspace"
      }
    >
      <div className="admin-shell">
        <aside
          className="adm-sidebar"
          aria-label={t("Navegación de administración")}
        >
          <div className="adm-sidebar-brand">
            <Link
              to="/admin"
              search={{ seccion: "inicio" }}
              className="adm-brand-link"
              aria-label={t("UZTA Centro de Administración")}
            >
              <img
                src={collapsed ? "/brand/favicon-48.png" : "/brand/logo-wordmark.png"}
                alt="UZTA"
                width={collapsed ? 28 : 82}
                height={26}
                className={
                  collapsed ? "adm-brand-logo compact" : "adm-brand-logo"
                }
              />
              {!collapsed && (
                <span className="adm-brand-stack">
                  <span className="adm-brand-kicker">{t("Administración")}</span>
                  <span className="adm-brand-private">
                    <Lock size={10} aria-hidden="true" />
                    <span>{t("Entorno privado")}</span>
                  </span>
                </span>
              )}
            </Link>
          </div>

          <div className="adm-sidebar-scroll">
            {renderNavGroups({ compact: collapsed })}
          </div>

          <div className="adm-sidebar-footer">
            {demoEnabled && (
              <Link
                to="/demo"
                className="adm-footer-link"
                title={collapsed ? t("Ver demostración") : undefined}
              >
                <Play size={16} aria-hidden="true" />
                {!collapsed && <span>{t("Ver demostración")}</span>}
              </Link>
            )}
            <Link
              to="/"
              className="adm-footer-link"
              title={collapsed ? t("Ir a la tienda") : undefined}
            >
              <ExternalLink size={16} aria-hidden="true" />
              {!collapsed && <span>{t("Ir a la tienda")}</span>}
            </Link>
            <Link
              to="/perfil"
              search={{ apartado: "cuenta" }}
              className="adm-footer-link"
              title={collapsed ? t("Mi perfil") : undefined}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              {!collapsed && <span>{t("Mi perfil")}</span>}
            </Link>
            {onSignOut && (
              <button
                type="button"
                className="adm-footer-link adm-footer-btn"
                title={collapsed ? t("Cerrar sesión") : undefined}
                onClick={handleSignOut}
              >
                <LogOut size={16} aria-hidden="true" />
                {!collapsed && <span>{t("Cerrar sesión")}</span>}
              </button>
            )}
          </div>
        </aside>

        {drawerOpen && (
          <div
            className="adm-drawer-layer"
            role="dialog"
            aria-modal="true"
            aria-label={t("Menú de administración")}
          >
            <div
              className="adm-drawer-backdrop"
              aria-hidden="true"
              onClick={() => setDrawerOpen(false)}
            />
            <div className="adm-drawer">
              <div className="adm-drawer-head">
                <div className="adm-brand-link">
                  <img
                    src="/brand/logo-wordmark.png"
                    alt="UZTA"
                    width={80}
                    height={25}
                    className="adm-brand-logo"
                  />
                  <span className="adm-brand-stack">
                    <span className="adm-brand-kicker">
                      {t("Centro de Administración")}
                    </span>
                    <span className="adm-brand-private">
                      <Lock size={10} aria-hidden="true" />
                      <span>{t("Entorno privado")}</span>
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  className="adm-icon-btn"
                  aria-label={t("Cerrar menú")}
                  onClick={() => setDrawerOpen(false)}
                >
                  <X size={20} aria-hidden="true" />
                </button>
              </div>

              <div className="adm-sidebar-scroll">
                {renderNavGroups({ onNavigate: () => setDrawerOpen(false) })}
              </div>

              <div className="adm-sidebar-footer">
                {demoEnabled && (
                  <Link
                    to="/demo"
                    className="adm-footer-link"
                    onClick={() => setDrawerOpen(false)}
                  >
                    <Play size={16} aria-hidden="true" />
                    <span>{t("Ver demostración")}</span>
                  </Link>
                )}
                <Link
                  to="/"
                  className="adm-footer-link"
                  onClick={() => setDrawerOpen(false)}
                >
                  <ExternalLink size={16} aria-hidden="true" />
                  <span>{t("Ir a la tienda")}</span>
                </Link>
                <Link
                  to="/perfil"
                  search={{ apartado: "cuenta" }}
                  className="adm-footer-link"
                  onClick={() => setDrawerOpen(false)}
                >
                  <ArrowLeft size={16} aria-hidden="true" />
                  <span>{t("Mi perfil")}</span>
                </Link>
                {onSignOut && (
                  <button
                    type="button"
                    className="adm-footer-link adm-footer-btn"
                    onClick={handleSignOut}
                  >
                    <LogOut size={16} aria-hidden="true" />
                    <span>{t("Cerrar sesión")}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="adm-content-col">
          <header
            className="adm-topbar"
            aria-label={t("Barra superior de administración")}
          >
            <div className="adm-topbar-left">
              <button
                type="button"
                className="adm-icon-btn adm-mobile-menu-btn"
                aria-label={t("Abrir menú de administración")}
                aria-expanded={drawerOpen}
                onClick={() => setDrawerOpen(true)}
              >
                <Menu size={20} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="adm-icon-btn adm-collapse-btn"
                aria-label={
                  collapsed
                    ? t("Expandir barra lateral")
                    : t("Contraer barra lateral")
                }
                aria-pressed={collapsed}
                onClick={toggleCollapsed}
              >
                {collapsed ? (
                  <PanelLeftOpen size={18} aria-hidden="true" />
                ) : (
                  <PanelLeftClose size={18} aria-hidden="true" />
                )}
              </button>

              <div className="adm-topbar-identity">
                <img
                  src="/brand/logo-wordmark.png"
                  alt="UZTA"
                  width={68}
                  height={21}
                  className="adm-topbar-logo"
                />
                <span className="adm-topbar-title">
                  {t("CENTRO DE ADMINISTRACIÓN")}
                </span>
                <span className="adm-private-badge">
                  <Lock size={11} aria-hidden="true" />
                  <span>{t("Entorno privado")}</span>
                </span>
              </div>

              <span className="adm-topbar-divider" aria-hidden="true" />

              <div className="adm-breadcrumb" aria-label={t("Ubicación actual")}>
                <span className="adm-crumb-group">{currentGroup}</span>
                <span className="adm-crumb-sep adm-crumb-group" aria-hidden="true">
                  /
                </span>
                <span className="adm-crumb-current">{currentLabel}</span>
              </div>
            </div>

            <div className="adm-topbar-right">
              <Link
                to="/perfil"
                search={{ apartado: "cuenta" }}
                className="adm-topbar-link"
                aria-label={t("Mi perfil")}
                title={t("Mi perfil")}
              >
                <UserCircle2 size={15} aria-hidden="true" />
                <span>{t("Mi perfil")}</span>
              </Link>
              {onSignOut && (
                <button
                  type="button"
                  className="adm-topbar-link adm-topbar-signout"
                  aria-label={t("Cerrar sesión")}
                  title={t("Cerrar sesión")}
                  onClick={handleSignOut}
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>{t("Cerrar sesión")}</span>
                </button>
              )}
            </div>
          </header>

          <main className="admin-main">{children}</main>
        </div>
      </div>
    </div>
  );
}
