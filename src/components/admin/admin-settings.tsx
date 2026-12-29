import { Link } from "@tanstack/react-router";
import { AlertCircle, Play, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import config from "../../../config/uzta-cloud.public.json";
import legalConfig from "../../../config/uzta-legal.public.json";
import { setDemoEnabled, useDemoEnabled } from "../../demo/demo-access";
import {
  AdminRpcError,
  fetchAdminOverview,
  formatDateTime,
  type AdminOverview,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const featureLabels: Record<string, string> = {
  identify_product: "Identificación de productos",
  translate_product: "Traducción de productos",
};

export function AdminSettingsPanel() {
  useLanguage();
  const demoEnabled = useDemoEnabled();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminOverview()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setData(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar el estado técnico del sistema.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [revision]);

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Configuración y sistema")}</h1>
          <p>
            {data
              ? `${t("Consulta de solo lectura")} · ${formatDateTime(data.generated_at)}`
              : t("Estado de módulos, cuotas de Gemini y textos legales.")}
          </p>
        </div>
        <button
          type="button"
          className="admin-refresh-btn"
          disabled={loading}
          onClick={() => setRevision((n) => n + 1)}
        >
          <RefreshCw size={16} aria-hidden="true" />
          <span>{t("Actualizar")}</span>
        </button>
      </header>

      <section className="admin-panel" aria-labelledby="admin-state-title">
        <h2 id="admin-state-title">{t("Estado de configuración actual")}</h2>
        <div className="admin-flags-grid">
          <div className="admin-flag-item">
            <span>{t("Mercados")}</span>
            <span
              className={
                config.marketsReady ? "admin-flag-state on" : "admin-flag-state"
              }
            >
              {config.marketsReady ? t("Activo") : t("Desactivado")}
            </span>
          </div>
          <div className="admin-flag-item">
            <span>{t("Solicitudes V2")}</span>
            <span
              className={
                config.sellerApplicationsV2Ready
                  ? "admin-flag-state on"
                  : "admin-flag-state"
              }
            >
              {config.sellerApplicationsV2Ready ? t("Activo") : t("Desactivado")}
            </span>
          </div>
          <div className="admin-flag-item">
            <span>{t("Privacidad aprobada")}</span>
            <span
              className={
                legalConfig.privacyApproved
                  ? "admin-flag-state on"
                  : "admin-flag-state"
              }
            >
              {legalConfig.privacyApproved ? t("Sí") : t("Borrador")}
            </span>
          </div>
          <div className="admin-flag-item">
            <span>{t("Condiciones aprobadas")}</span>
            <span
              className={
                legalConfig.termsApproved
                  ? "admin-flag-state on"
                  : "admin-flag-state"
              }
            >
              {legalConfig.termsApproved ? t("Sí") : t("Borrador")}
            </span>
          </div>
        </div>
        <p className="admin-card-detail">
          {`${t("Datos de ejemplo configurados")}: ${config.knownExampleProducerIds.length} ${t("productor")} · ${config.knownExampleProductIds.length} ${t("producto")}. ${t("Estos registros no se borran; se excluyen por defecto de las métricas comerciales.")}`}
        </p>
      </section>

      <section className="admin-panel" aria-labelledby="admin-demo-title">
        <h2 id="admin-demo-title">{t("Entorno de demostración")}</h2>
        <p className="admin-card-detail">
          {t(
            "Muestra UZTA a productores locales con 12 explotaciones, 60 productos, 20 valoraciones y 24 pedidos ficticios totalmente aislados de Supabase.",
          )}
        </p>
        <div className="admin-flags-grid">
          <div className="admin-flag-item">
            <span>{t("Acceso al entorno de demostración")}</span>
            <span
              className={
                demoEnabled ? "admin-flag-state on" : "admin-flag-state"
              }
            >
              {demoEnabled ? t("Activo") : t("Desactivado")}
            </span>
          </div>
        </div>
        <div className="admin-filter-actions">
          <button
            type="button"
            className="admin-page-btn"
            aria-pressed={demoEnabled}
            onClick={() => setDemoEnabled(!demoEnabled)}
          >
            {demoEnabled
              ? t("Desactivar demostración")
              : t("Activar demostración")}
          </button>
          {demoEnabled && (
            <Link to="/demo" className="primary">
              <Play size={15} aria-hidden="true" />
              <span>{t("Ver demostración")}</span>
            </Link>
          )}
        </div>
        <p className="admin-card-detail">
          {t(
            "Este interruptor se guarda únicamente en este navegador (localStorage) y no modifica Supabase, permisos ni comisiones.",
          )}
        </p>
      </section>

      {loading && (
        <div className="admin-panel" role="status">
          <SkeletonLines />
        </div>
      )}

      {!loading && error && (
        <div className="admin-alert error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{t(error)}</span>
        </div>
      )}

      {!loading && data && (
        <>
          <section className="admin-panel" aria-labelledby="admin-ai-title">
            <h2 id="admin-ai-title">{t("Consumo diario de Gemini")}</h2>
            {data.ai_usage.available ? (
              <>
                <p className="admin-card-detail">
                  {`${t("Día UTC")}: ${data.ai_usage.usage_day}`}
                </p>
                <div className="admin-ai-list">
                  {data.ai_usage.features.map((item) => {
                    const pct = Math.min(
                      100,
                      Math.round((item.used / item.daily_limit) * 100),
                    );
                    return (
                      <div className="admin-ai-row" key={item.feature}>
                        <div className="admin-ai-row-head">
                          <span>
                            {t(featureLabels[item.feature] ?? item.feature)}
                          </span>
                          <span className="admin-tabular">
                            {item.used} / {item.daily_limit}
                          </span>
                        </div>
                        <div
                          className="admin-meter"
                          role="progressbar"
                          aria-valuenow={item.used}
                          aria-valuemin={0}
                          aria-valuemax={item.daily_limit}
                        >
                          <div
                            className="admin-meter-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="admin-alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>
                  {t(
                    "Las tablas de cuotas diarias de Gemini aún no están aplicadas en esta base de datos.",
                  )}
                </span>
              </div>
            )}
          </section>

          <section className="admin-panel">
            <h2>{t("Auditoría y compatibilidad")}</h2>
            <p className="admin-card-detail">
              {`${t("Eventos registrados en la auditoría administrativa")}: `}
              <strong className="admin-tabular">{data.audit_total}</strong>
            </p>
            <div className="admin-filter-actions">
              <Link
                to="/admin"
                search={{ seccion: "actividad" }}
                className="admin-page-btn"
              >
                {t("Abrir actividad administrativa")}
              </Link>
              <Link
                to="/perfil"
                search={{ apartado: "comisiones" }}
                className="admin-page-btn"
              >
                {t("Comisiones en Mi perfil")}
              </Link>
            </div>
          </section>
        </>
      )}
    </>
  );
}
