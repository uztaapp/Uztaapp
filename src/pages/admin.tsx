import { Link, useSearch } from "@tanstack/react-router";
import { AlertCircle, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import config from "../../config/uzta-cloud.public.json";
import { AdminAuditPanel } from "../components/admin/admin-audit";
import { AdminOverviewPanel } from "../components/admin/admin-overview";
import { AdminProducersPanel } from "../components/admin/admin-producers";
import { AdminShell } from "../components/admin/admin-shell";
import { ProducerRequestsAdmin } from "../components/producer-application";
import { SkeletonLines } from "../components/route-loading";
import { useDemo } from "../design";
import { parseAdminSection, verifyAdminAccess } from "../lib/admin";
import { t, useLanguage } from "../lib/language";
import { usePageMeta } from "../lib/page-meta";
import "./admin.css";

type AccessState = "checking" | "allowed" | "denied";

export function Admin() {
  useLanguage();
  usePageMeta({ title: t("Administración"), noindex: true });
  const { mode, data, busy, userId } = useDemo();
  const search = useSearch({ strict: false }) as { seccion?: string };
  const section = parseAdminSection(search.seccion);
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
      <div className="admin-guard-panel" role="status">
        <h1>{t("Administración")}</h1>
        <SkeletonLines />
      </div>
    );
  }

  if (mode !== "cloud" || !data.sessionActive || access !== "allowed") {
    return (
      <section className="admin-guard-panel" role="alert">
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
    );
  }

  return (
    <AdminShell section={section}>
      {section === "productores" ? (
        <AdminProducersPanel />
      ) : section === "solicitudes" ? (
        <>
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
      ) : section === "actividad" ? (
        <AdminAuditPanel />
      ) : (
        <AdminOverviewPanel />
      )}
    </AdminShell>
  );
}
