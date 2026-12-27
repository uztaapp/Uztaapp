import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ClipboardList,
  History,
  Package,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
  Store,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useState } from "react";
import config from "../../../config/uzta-cloud.public.json";
import legalConfig from "../../../config/uzta-legal.public.json";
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

export function AdminOverviewPanel() {
  useLanguage();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [error, setError] = useState<string>("");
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
            : "No se pudo cargar el resumen de administración.",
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
          <h1>{t("Resumen de la plataforma")}</h1>
          <p>
            {data
              ? `${t("Datos reales consultados en PostgreSQL")} · ${formatDateTime(data.generated_at)}`
              : t("Métricas agregadas en tiempo real desde la base de datos.")}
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
          <div className="admin-kpi-grid">
            <article className="admin-card">
              <div className="admin-card-head">
                <span>{t("Solicitudes pendientes")}</span>
                <ClipboardList size={18} aria-hidden="true" />
              </div>
              {data.applications.available ? (
                <>
                  <strong className="admin-card-value">
                    {data.applications.pending}
                  </strong>
                  <p className="admin-card-detail">
                    {config.sellerApplicationsV2Ready &&
                    data.applications.schema_v2_present
                      ? `${t("Esperando información")}: ${data.applications.needs_info}`
                      : t("Flujo V2 desactivado por configuración.")}
                  </p>
                </>
              ) : (
                <>
                  <strong className="admin-card-value unavailable">
                    {t("No disponible")}
                  </strong>
                  <p className="admin-card-detail">
                    {t("Tabla de solicitudes no aplicada en este esquema.")}
                  </p>
                </>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card-head">
                <span>{t("Productores")}</span>
                <Store size={18} aria-hidden="true" />
              </div>
              {data.producers.available ? (
                <>
                  <strong className="admin-card-value">
                    {data.producers.active}
                  </strong>
                  <p className="admin-card-detail">
                    {`${t("Activos")}: ${data.producers.active} · ${t("Inactivos")}: ${data.producers.inactive}`}
                  </p>
                </>
              ) : (
                <>
                  <strong className="admin-card-value unavailable">
                    {t("No disponible")}
                  </strong>
                  <p className="admin-card-detail">
                    {t("Tabla de productores no encontrada.")}
                  </p>
                </>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card-head">
                <span>{t("Productos")}</span>
                <Package size={18} aria-hidden="true" />
              </div>
              {data.products.available ? (
                <>
                  <strong className="admin-card-value">
                    {data.products.active}
                  </strong>
                  <p className="admin-card-detail">
                    {`${t("Activos")}: ${data.products.active} · ${t("Inactivos")}: ${data.products.inactive}`}
                  </p>
                </>
              ) : (
                <>
                  <strong className="admin-card-value unavailable">
                    {t("No disponible")}
                  </strong>
                  <p className="admin-card-detail">
                    {t("Tabla de productos no encontrada.")}
                  </p>
                </>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card-head">
                <span>{t("Reservas")}</span>
                <ShoppingBasket size={18} aria-hidden="true" />
              </div>
              {data.orders.available ? (
                <>
                  <strong className="admin-card-value">
                    {data.orders.pending}
                  </strong>
                  <p className="admin-card-detail">
                    {`${t("Pendientes")}: ${data.orders.pending} · ${t("Completadas")}: ${data.orders.completed} · ${t("Canceladas")}: ${data.orders.cancelled}`}
                  </p>
                </>
              ) : (
                <>
                  <strong className="admin-card-value unavailable">
                    {t("No disponible")}
                  </strong>
                  <p className="admin-card-detail">
                    {t("Tabla de reservas no encontrada.")}
                  </p>
                </>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card-head">
                <span>{t("Incidencias de stock")}</span>
                <TriangleAlert size={18} aria-hidden="true" />
              </div>
              {data.stock_overflow.available ? (
                <>
                  <strong className="admin-card-value">
                    {data.stock_overflow.unresolved}
                  </strong>
                  <p className="admin-card-detail">
                    {`${t("Sin resolver")}: ${data.stock_overflow.unresolved} · ${t("Total histórico")}: ${data.stock_overflow.total}`}
                  </p>
                </>
              ) : (
                <>
                  <strong className="admin-card-value unavailable">
                    {t("Migración pendiente")}
                  </strong>
                  <p className="admin-card-detail">
                    {t(
                      "La tabla de excedentes de stock aún no existe en este esquema.",
                    )}
                  </p>
                </>
              )}
            </article>

            <article className="admin-card">
              <div className="admin-card-head">
                <span>{t("Eventos de auditoría")}</span>
                <History size={18} aria-hidden="true" />
              </div>
              <strong className="admin-card-value">{data.audit_total}</strong>
              <p className="admin-card-detail">
                <Link
                  to="/admin"
                  search={{ seccion: "actividad" }}
                  style={{
                    color: "var(--color-primary)",
                    fontWeight: 600,
                    textDecoration: "underline",
                  }}
                >
                  {t("Ver registro de actividad")}
                </Link>
              </p>
            </article>
          </div>

          <section className="admin-panel" aria-labelledby="admin-ai-title">
            <div className="admin-card-head">
              <h2 id="admin-ai-title">{t("Consumo diario de Gemini")}</h2>
              <Sparkles size={18} aria-hidden="true" />
            </div>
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
                          <span>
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

          <section className="admin-panel" aria-labelledby="admin-state-title">
            <h2 id="admin-state-title">{t("Estado de configuración actual")}</h2>
            <div className="admin-flags-grid">
              <div className="admin-flag-item">
                <span>{t("Mercados")}</span>
                <span
                  className={
                    config.marketsReady
                      ? "admin-flag-state on"
                      : "admin-flag-state"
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
                  {config.sellerApplicationsV2Ready
                    ? t("Activo")
                    : t("Desactivado")}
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
            <div className="admin-alert info">
              <span>
                {t(
                  "Transición de Fase A: los flujos existentes de solicitudes y comisiones siguen disponibles desde Mi perfil sin alteraciones.",
                )}
              </span>
            </div>
          </section>
        </>
      )}
    </>
  );
}
