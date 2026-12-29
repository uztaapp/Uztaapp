import { Link, useSearch } from "@tanstack/react-router";
import { AlertCircle, Lock, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import config from "../../config/uzta-cloud.public.json";
import { AdminActivityPanel } from "../components/admin/admin-activity";
import { AdminAuditPanel } from "../components/admin/admin-audit";
import { AdminCustomersPanel } from "../components/admin/admin-customers";
import { AdminFinancePanel } from "../components/admin/admin-finance";
import { AdminIncidentsPanel } from "../components/admin/admin-incidents";
import { AdminOrdersPanel } from "../components/admin/admin-orders";
import { AdminOverviewPanel } from "../components/admin/admin-overview";
import { AdminPickupsPanel } from "../components/admin/admin-pickups";
import { AdminProducersPanel } from "../components/admin/admin-producers";
import { AdminProductsPanel } from "../components/admin/admin-products";
import { AdminReportsPanel } from "../components/admin/admin-reports";
import { AdminReviewsPanel } from "../components/admin/admin-reviews";
import { AdminSettingsPanel } from "../components/admin/admin-settings";
import { AdminShell } from "../components/admin/admin-shell";
import { ProducerRequestsAdmin } from "../components/producer-application";
import { SkeletonLines } from "../components/route-loading";
import { useDemo } from "../design";
import { parseAdminSection, verifyAdminAccess, type AdminSection } from "../lib/admin";
import { t, useLanguage } from "../lib/language";
import { usePageMeta } from "../lib/page-meta";
import "./admin.css";

type AccessState = "checking" | "allowed" | "denied";

function ProducersSubnav({ active }: { active: "productores" | "solicitudes" }) {
  useLanguage();
  return (
    <div
      className="admin-subnav"
      role="navigation"
      aria-label={t("Vistas de productores")}
    >
      <Link
        to="/admin"
        search={{ seccion: "productores" }}
        className={
          active === "productores" ? "admin-subnav-link active" : "admin-subnav-link"
        }
        aria-current={active === "productores" ? "page" : undefined}
      >
        {t("Directorio de productores")}
      </Link>
      <Link
        to="/admin"
        search={{ seccion: "solicitudes" }}
        className={
          active === "solicitudes" ? "admin-subnav-link active" : "admin-subnav-link"
        }
        aria-current={active === "solicitudes" ? "page" : undefined}
      >
        {t("Solicitudes pendientes")}
      </Link>
    </div>
  );
}

function ReviewsSubnav({ active }: { active: "resenas" | "incidencias" }) {
  useLanguage();
  return (
    <div
      className="admin-subnav"
      role="navigation"
      aria-label={t("Vistas de reseñas e incidencias")}
    >
      <Link
        to="/admin"
        search={{ seccion: "resenas" }}
        className={
          active === "resenas" ? "admin-subnav-link active" : "admin-subnav-link"
        }
        aria-current={active === "resenas" ? "page" : undefined}
      >
        {t("Reseñas")}
      </Link>
      <Link
        to="/admin"
        search={{ seccion: "incidencias" }}
        className={
          active === "incidencias" ? "admin-subnav-link active" : "admin-subnav-link"
        }
        aria-current={active === "incidencias" ? "page" : undefined}
      >
        {t("Incidencias")}
      </Link>
    </div>
  );
}

function SettingsSubnav({ active }: { active: "configuracion" | "auditoria" }) {
  useLanguage();
  return (
    <div
      className="admin-subnav"
      role="navigation"
      aria-label={t("Vistas de sistema")}
    >
      <Link
        to="/admin"
        search={{ seccion: "configuracion" }}
        className={
          active === "configuracion"
            ? "admin-subnav-link active"
            : "admin-subnav-link"
        }
        aria-current={active === "configuracion" ? "page" : undefined}
      >
        {t("Configuración")}
      </Link>
      <Link
        to="/admin"
        search={{ seccion: "auditoria" }}
        className={
          active === "auditoria"
            ? "admin-subnav-link active"
            : "admin-subnav-link"
        }
        aria-current={active === "auditoria" ? "page" : undefined}
      >
        {t("Auditoría")}
      </Link>
    </div>
  );
}

export function Admin({ defaultSection }: { defaultSection?: AdminSection } = {}) {
  useLanguage();
  usePageMeta({ title: t("Administración"), noindex: true });
  const { mode, data, busy, userId, signOut } = useDemo();
  const search = useSearch({ strict: false }) as {
    seccion?: string;
    productor?: string;
    producto?: string;
    pedido?: string;
    cliente?: string;
  };
  const section = search.seccion
    ? parseAdminSection(search.seccion)
    : defaultSection ?? "inicio";
  const [access, setAccess] = useState<AccessState>("checking");

  useEffect(() => {
    let active = true;
    if (mode !== "cloud" || !data.sessionActive || !userId) {
      setAccess("denied");
      return;
    }
    setAccess("checking");
    // Always re-verify membership directly against PostgreSQL.
    void verifyAdminAccess()
      .then((allowed) => {
        if (active) setAccess(allowed ? "allowed" : "denied");
      })
      .catch(() => {
        if (active) setAccess("denied");
      });
    return () => {
      active = false;
    };
  }, [mode, data.sessionActive, userId]);

  if (busy || (mode === "cloud" && data.sessionActive && access === "checking")) {
    return (
      <div className="admin-workspace admin-guard-screen">
        <div className="admin-guard-panel" role="status">
          <div className="adm-guard-brand">
            <img
              src="/brand/logo-wordmark.png"
              alt="UZTA"
              width={88}
              height={28}
              className="adm-brand-logo"
            />
            <span className="adm-private-badge">
              <Lock size={11} aria-hidden="true" />
              <span>{t("Entorno privado")}</span>
            </span>
          </div>
          <h1>{t("CENTRO DE ADMINISTRACIÓN")}</h1>
          <SkeletonLines />
        </div>
      </div>
    );
  }

  if (mode !== "cloud" || !data.sessionActive || access !== "allowed") {
    return (
      <div className="admin-workspace admin-guard-screen">
        <section className="admin-guard-panel" role="alert">
          <div className="adm-guard-brand">
            <img
              src="/brand/logo-wordmark.png"
              alt="UZTA"
              width={88}
              height={28}
              className="adm-brand-logo"
            />
            <span className="adm-private-badge">
              <Lock size={11} aria-hidden="true" />
              <span>{t("Entorno privado")}</span>
            </span>
          </div>
          <div className="admin-guard-title">
            <ShieldAlert size={22} aria-hidden="true" />
            <h1>{t("Acceso restringido")}</h1>
          </div>
          <p>
            {t(
              "Este panel requiere una sesión autenticada con permisos de administración verificados en la base de datos.",
            )}
          </p>
          <div className="admin-filter-actions">
            <Link className="primary" to="/perfil">
              {t("Ir a mi perfil")}
            </Link>
            <Link className="admin-page-btn" to="/">
              {t("Volver al inicio")}
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return (
    <AdminShell section={section} onSignOut={() => void signOut()}>
      {section === "actividad" ? (
        <AdminActivityPanel />
      ) : section === "productores" ? (
        <>
          <ProducersSubnav active="productores" />
          <AdminProducersPanel initialProducerId={search.productor ?? null} />
        </>
      ) : section === "solicitudes" ? (
        <>
          <ProducersSubnav active="solicitudes" />
          <header className="admin-header">
            <div>
              <h1>{t("Solicitudes de productores")}</h1>
              <p>
                {t(
                  "Reutiliza el flujo oficial de revisión y aprobación. Compatible con el acceso actual en Mi perfil.",
                )}
              </p>
            </div>
          </header>
          {!config.sellerApplicationsV2Ready && (
            <div className="admin-alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>
                {t(
                  "Solicitudes V2 está desactivado por configuración. Solo están disponibles las revisiones V1 (aprobar, rechazar o revocar).",
                )}
              </span>
            </div>
          )}
          <ProducerRequestsAdmin verifiedAdmin embedded />
        </>
      ) : section === "productos" ? (
        <AdminProductsPanel
          initialProducerId={search.productor ?? null}
          initialProductId={search.producto ?? null}
        />
      ) : section === "pedidos" ? (
        <AdminOrdersPanel
          initialProducerId={search.productor ?? null}
          initialOrderId={search.pedido ?? null}
        />
      ) : section === "recogidas" ? (
        <AdminPickupsPanel initialProducerId={search.productor ?? null} />
      ) : section === "clientes" ? (
        <AdminCustomersPanel initialCustomerId={search.cliente ?? null} />
      ) : section === "finanzas" ? (
        <AdminFinancePanel />
      ) : section === "informes" ? (
        <AdminReportsPanel />
      ) : section === "resenas" ? (
        <>
          <ReviewsSubnav active="resenas" />
          <AdminReviewsPanel initialProducerId={search.productor ?? null} />
        </>
      ) : section === "incidencias" ? (
        <>
          <ReviewsSubnav active="incidencias" />
          <AdminIncidentsPanel />
        </>
      ) : section === "configuracion" ? (
        <>
          <SettingsSubnav active="configuracion" />
          <AdminSettingsPanel />
        </>
      ) : section === "auditoria" ? (
        <>
          <SettingsSubnav active="auditoria" />
          <AdminAuditPanel />
        </>
      ) : (
        <AdminOverviewPanel />
      )}
    </AdminShell>
  );
}
