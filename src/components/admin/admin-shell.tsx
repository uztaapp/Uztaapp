import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ClipboardList,
  Coins,
  History,
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBasket,
  Store,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { ReactNode } from "react";
import type { AdminSection } from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";

const activeAreas = [
  { key: "resumen", label: "Resumen", icon: LayoutDashboard },
  { key: "productores", label: "Productores", icon: Store },
  { key: "solicitudes", label: "Solicitudes", icon: ClipboardList },
  { key: "actividad", label: "Actividad", icon: History },
] as const;

const futureAreas = [
  { label: "Productos", icon: Package, meta: "Fase C" },
  { label: "Pedidos y reservas", icon: ShoppingBasket, meta: "Fase C" },
  { label: "Recogidas e incidencias", icon: TriangleAlert, meta: "Fase C" },
  { label: "Compradores y usuarios", icon: Users, meta: "Fase D" },
  { label: "Comisiones y facturación", icon: Coins, meta: "Fase D" },
  { label: "Configuración", icon: Settings, meta: "Fase E" },
] as const;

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
          <span className="admin-brand-eyebrow">{t("Panel privado")}</span>
          <span className="admin-brand-title">UZTA Admin</span>
        </div>

        <nav className="admin-nav-group" aria-label={t("Secciones activas")}>
          <span className="admin-nav-heading">{t("Gestión")}</span>
          {activeAreas.map(({ key, label, icon: Icon }) => (
            <Link
              key={key}
              to="/admin"
              search={{ seccion: key }}
              className={
                section === key ? "admin-nav-link active" : "admin-nav-link"
              }
              aria-current={section === key ? "page" : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              <span>{t(label)}</span>
            </Link>
          ))}
        </nav>

        <div className="admin-nav-group" aria-label={t("Próximas áreas")}>
          <span className="admin-nav-heading">{t("Próximas fases")}</span>
          {futureAreas.map(({ label, icon: Icon, meta }) => (
            <span
              key={label}
              className="admin-nav-link disabled"
              aria-disabled="true"
            >
              <Icon size={16} aria-hidden="true" />
              <span>{t(label)}</span>
              <span className="admin-nav-meta">{meta}</span>
            </span>
          ))}
        </div>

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
          {activeAreas.map(({ key, label, icon: Icon }) => (
            <Link
              key={key}
              to="/admin"
              search={{ seccion: key }}
              className={
                section === key ? "admin-nav-link active" : "admin-nav-link"
              }
              aria-current={section === key ? "page" : undefined}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{t(label)}</span>
            </Link>
          ))}
        </nav>
      </div>

      <section className="admin-main">{children}</section>
    </div>
  );
}
