import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  CalendarClock,
  Coins,
  History,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  Settings,
  ShoppingBasket,
  Store,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AdminSection } from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";

const primaryActive = [
  { key: "inicio", label: "Inicio", icon: LayoutDashboard },
  { key: "productores", label: "Productores", icon: Store },
  { key: "productos", label: "Productos", icon: Package },
  { key: "pedidos", label: "Pedidos", icon: ShoppingBasket },
  { key: "recogidas", label: "Recogidas", icon: CalendarClock },
  { key: "clientes", label: "Clientes", icon: Users },
  { key: "finanzas", label: "Finanzas", icon: Coins },
  { key: "resenas", label: "Reseñas e incidencias", icon: MessageSquareWarning },
] as const;

const secondaryLinks = [
  { key: "configuracion", label: "Configuración", icon: Settings },
  { key: "actividad", label: "Actividad administrativa", icon: History },
] as const;

function isPrimaryActive(
  key:
    | "inicio"
    | "productores"
    | "productos"
    | "pedidos"
    | "recogidas"
    | "clientes"
    | "finanzas"
    | "resenas",
  section: AdminSection,
) {
  if (key === "productores") {
    return section === "productores" || section === "solicitudes";
  }
  if (key === "resenas") {
    return section === "resenas" || section === "incidencias";
  }
  return section === key;
}

export function AdminShell({
  section,
  children,
}: {
  section: AdminSection;
  children: ReactNode;
}) {
  useLanguage();
  return (
    <div className="admin-shell">
      <aside
        className="admin-sidebar"
        aria-label={t("Navegación de administración")}
      >
        <div className="admin-brand">
          <span className="admin-brand-eyebrow">{t("Centro de control")}</span>
          <span className="admin-brand-title">UZTA Admin</span>
        </div>

        <nav className="admin-nav-group" aria-label={t("Gestión del negocio")}>
          <span className="admin-nav-heading">{t("Negocio")}</span>
          {primaryActive.map(({ key, label, icon: Icon }) => {
            const active = isPrimaryActive(key, section);
            return (
              <Link
                key={key}
                to="/admin"
                search={{ seccion: key }}
                className={active ? "admin-nav-link active" : "admin-nav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={18} aria-hidden="true" />
                <span>{t(label)}</span>
              </Link>
            );
          })}
        </nav>

        <nav
          className="admin-nav-group admin-nav-secondary"
          aria-label={t("Sistema y auditoría")}
        >
          <span className="admin-nav-heading">{t("Sistema")}</span>
          {secondaryLinks.map(({ key, label, icon: Icon }) => {
            const active = section === key;
            return (
              <Link
                key={key}
                to="/admin"
                search={{ seccion: key }}
                className={active ? "admin-nav-link active" : "admin-nav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{t(label)}</span>
              </Link>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <Link to="/perfil" className="admin-back-link">
            <ArrowLeft size={16} aria-hidden="true" />
            <span>{t("Volver a mi perfil")}</span>
          </Link>
        </div>
      </aside>

      <div className="admin-mobile-nav">
        <div className="admin-mobile-top">
          <span className="admin-brand-title admin-brand-title-sm">
            UZTA Admin
          </span>
          <Link to="/perfil" className="admin-back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            <span>{t("Perfil")}</span>
          </Link>
        </div>
        <nav
          className="admin-mobile-tabs"
          aria-label={t("Secciones de administración")}
        >
          {primaryActive.map(({ key, label, icon: Icon }) => {
            const active = isPrimaryActive(key, section);
            return (
              <Link
                key={key}
                to="/admin"
                search={{ seccion: key }}
                className={active ? "admin-nav-link active" : "admin-nav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{t(label)}</span>
              </Link>
            );
          })}
          {secondaryLinks.map(({ key, label, icon: Icon }) => {
            const active = section === key;
            return (
              <Link
                key={key}
                to="/admin"
                search={{ seccion: key }}
                className={active ? "admin-nav-link active" : "admin-nav-link"}
                aria-current={active ? "page" : undefined}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{t(key === "actividad" ? "Actividad" : label)}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <section className="admin-main">{children}</section>
    </div>
  );
}
