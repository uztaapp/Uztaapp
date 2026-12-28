import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowRight, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import {
  AdminRpcError,
  dashboardPeriods,
  fetchAdminDashboard,
  formatDateTime,
  formatEuroCents,
  formatShortId,
  type AdminDashboard,
  type DashboardActivityItem,
  type DashboardPeriodDays,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";
import {
  OrdersEvolutionChart,
  RevenueEvolutionChart,
  StatusDistributionBar,
} from "./admin-charts";

const activityLabels: Record<DashboardActivityItem["kind"], string> = {
  order_created: "Nuevo pedido pendiente",
  order_completed: "Pedido completado",
  order_cancelled: "Pedido cancelado",
  producer_joined: "Nuevo productor registrado",
  product_added: "Nuevo producto añadido",
  review_posted: "Nueva reseña recibida",
};

type AttentionRow = {
  key: string;
  severity: "urgent" | "warn" | "info";
  title: string;
  detail: string;
  linkTo?: "solicitudes" | "productores" | "productos" | "recogidas" | "resenas" | "incidencias";
  linkLabel?: string;
  pendingNote?: string;
  samples?: string[];
};

function buildAttentionRows(data: AdminDashboard): AttentionRow[] {
  const rows: AttentionRow[] = [];
  const { attention } = data;

  if (attention.pending_applications.count > 0) {
    rows.push({
      key: "pending_applications",
      severity: "urgent",
      title: `${attention.pending_applications.count} ${
        attention.pending_applications.count === 1
          ? t("solicitud de productor pendiente")
          : t("solicitudes de productores pendientes")
      }`,
      detail: attention.pending_applications.oldest_at
        ? `${t("Más antigua")}: ${formatDateTime(attention.pending_applications.oldest_at)}`
        : t("Pendiente de revisión manual."),
      linkTo: "solicitudes",
      linkLabel: t("Revisar solicitudes"),
    });
  }

  if (attention.overdue_pickups.count > 0) {
    rows.push({
      key: "overdue_pickups",
      severity: "urgent",
      title: `${attention.overdue_pickups.count} ${
        attention.overdue_pickups.count === 1
          ? t("pedido pendiente con recogida vencida")
          : t("pedidos pendientes con recogida vencida")
      }`,
      detail: t("Su ventana de recogida terminó y siguen sin marcarse como completados ni cancelados."),
      linkTo: "recogidas",
      linkLabel: t("Ver recogidas"),
      samples: attention.overdue_pickups.items.map(
        (item) =>
          `${formatShortId(item.id)} · ${item.producer_name} · ${formatEuroCents(item.total_cents)} · ${formatDateTime(item.pickup_ends_at)}`,
      ),
    });
  }

  if (attention.stock_overflow.count > 0) {
    rows.push({
      key: "stock_overflow",
      severity: "urgent",
      title: `${attention.stock_overflow.count} ${
        attention.stock_overflow.count === 1
          ? t("incidencia de reposición de stock")
          : t("incidencias de reposición de stock")
      }`,
      detail: `${attention.stock_overflow.units} ${t("unidades excedentes sin revisar tras cancelaciones.")}`,
      linkTo: "incidencias",
      linkLabel: t("Revisar incidencias"),
      samples: attention.stock_overflow.items.map(
        (item) =>
          `${item.product_name || formatShortId(item.product_id)} · +${item.overflow_units} u. · ${formatDateTime(item.created_at)}`,
      ),
    });
  }

  if (attention.paused_producers_with_pending.count > 0) {
    rows.push({
      key: "paused_producers_with_pending",
      severity: "warn",
      title: `${attention.paused_producers_with_pending.count} ${
        attention.paused_producers_with_pending.count === 1
          ? t("productor pausado con pedidos pendientes")
          : t("productores pausados con pedidos pendientes")
      }`,
      detail: t("No aparecen en la tienda, pero todavía tienen reservas abiertas por entregar."),
      linkTo: "productores",
      linkLabel: t("Ver productores"),
      samples: attention.paused_producers_with_pending.items.map(
        (item) => `${item.name} · ${item.pending_orders} ${t("pendientes")}`,
      ),
    });
  }

  if (attention.low_reviews.count > 0) {
    rows.push({
      key: "low_reviews",
      severity: "warn",
      title: `${attention.low_reviews.count} ${
        attention.low_reviews.count === 1
          ? t("reseña reciente de 1–2 estrellas")
          : t("reseñas recientes de 1–2 estrellas")
      }`,
      detail: `${t("En los últimos")} ${data.period_days} ${t("días")}.`,
      linkTo: "resenas",
      linkLabel: t("Ver reseñas"),
      samples: attention.low_reviews.items.map(
        (item) =>
          `${item.producer_name} · ${item.rating}/5${item.comment_excerpt ? ` · “${item.comment_excerpt}”` : ""}${item.comment_hidden ? ` (${t("Oculta")})` : ""}`,
      ),
    });
  }

  if (attention.active_producers_without_products.count > 0) {
    rows.push({
      key: "active_producers_without_products",
      severity: "info",
      title: `${attention.active_producers_without_products.count} ${
        attention.active_producers_without_products.count === 1
          ? t("productor activo sin productos publicados")
          : t("productores activos sin productos publicados")
      }`,
      detail: t("Están visibles en UZTA pero no tienen ningún producto activo en su escaparate."),
      linkTo: "productores",
      linkLabel: t("Ver productores"),
      samples: attention.active_producers_without_products.items.map(
        (item) => (item.location ? `${item.name} · ${item.location}` : item.name),
      ),
    });
  }

  if (attention.sold_out_active_products.count > 0) {
    rows.push({
      key: "sold_out_active_products",
      severity: "info",
      title: `${attention.sold_out_active_products.count} ${
        attention.sold_out_active_products.count === 1
          ? t("producto publicado agotado")
          : t("productos publicados agotados")
      }`,
      detail: t("Siguen activos en el catálogo con stock 0 (no próximos de temporada)."),
      linkTo: "productos",
      linkLabel: t("Ver productos"),
    });
  }

  return rows;
}

export function AdminOverviewPanel() {
  useLanguage();
  const [period, setPeriod] = useState<DashboardPeriodDays>(30);
  const [includeExamples, setIncludeExamples] = useState(false);
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminDashboard({ days: period, includeExamples })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setData(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudieron cargar los indicadores del centro de control.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, includeExamples, revision]);

  const attentionRows = data ? buildAttentionRows(data) : [];
  const hasDetectedExamples = Boolean(
    data &&
      (data.examples.detected_producers > 0 ||
        data.examples.detected_products > 0 ||
        data.examples.detected_orders > 0),
  );

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Centro de control")}</h1>
          <p>
            {data
              ? `${t("Actualizado")} ${formatDateTime(data.generated_at)} · ${data.period_start} — ${data.period_end} (UTC)`
              : t("Situación comercial y prioridades operativas de UZTA.")}
          </p>
        </div>
        <div className="admin-header-controls">
          <div
            className="admin-segmented"
            role="group"
            aria-label={t("Seleccionar periodo")}
          >
            {dashboardPeriods.map((days) => (
              <button
                key={days}
                type="button"
                className={
                  period === days
                    ? "admin-seg-btn active"
                    : "admin-seg-btn"
                }
                aria-pressed={period === days}
                onClick={() => setPeriod(days)}
              >
                {`${days} ${t("días")}`}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={
              includeExamples
                ? "admin-example-toggle active"
                : "admin-example-toggle"
            }
            aria-pressed={includeExamples}
            onClick={() => setIncludeExamples((prev) => !prev)}
          >
            {includeExamples ? t("Incluyendo ejemplos") : t("Sin datos de ejemplo")}
          </button>
          <button
            type="button"
            className="admin-refresh-btn"
            disabled={loading}
            onClick={() => setRevision((n) => n + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{t("Actualizar")}</span>
          </button>
        </div>
      </header>

      {hasDetectedExamples && data && (
        <div className="admin-examples-note" role="status">
          {includeExamples
            ? `${t("Mostrando también datos de ejemplo configurados")}: ${data.examples.detected_producers} ${t("productor")}, ${data.examples.detected_products} ${t("producto")}, ${data.examples.detected_orders} ${t("pedido")}.`
            : `${t("Excluidos de las métricas")}: ${data.examples.detected_producers} ${t("productor")}, ${data.examples.detected_products} ${t("producto")}, ${data.examples.detected_orders} ${t("pedido")} ${t("de ejemplo")}.`}
        </div>
      )}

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
          <section
            className="admin-kpi-strip"
            aria-label={t("Indicadores principales")}
          >
            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Volumen bruto")}</span>
              {data.revenue.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {formatEuroCents(data.revenue.gross_cents_period)}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${data.revenue.sales_count_period} ${t("ventas")} (${period} d.) · ${formatEuroCents(data.revenue.gross_cents_all)} ${t("acumulado")}`}
                  </span>
                </>
              ) : (
                <>
                  <strong className="admin-kpi-value unavailable">
                    {t("No disponible")}
                  </strong>
                  <span className="admin-kpi-meta">
                    {t("Tabla de ventas no aplicada.")}
                  </span>
                </>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Pedidos completados")}</span>
              {data.orders.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.orders.completed_period}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${t("En")} ${period} ${t("días")} · ${data.orders.completed_all} ${t("histórico")}`}
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Pedidos pendientes")}</span>
              {data.orders.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.orders.pending_all}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${t("Abiertos ahora")} · ${data.orders.pending_period} ${t("creados en")} ${period} ${t("días")}`}
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Cancelaciones")}</span>
              {data.orders.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.orders.cancelled_period}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${t("En")} ${period} ${t("días")} · ${data.orders.cancelled_all} ${t("histórico")}`}
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Recogidas previstas")}</span>
              {data.orders.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.orders.pickups_next_7d}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${t("Hoy")}: ${data.orders.pickups_today} · ${t("Próximos 7 días")}`}
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Productores")}</span>
              {data.producers.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.producers.active}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${t("Activos")} · ${data.producers.total} ${t("registrados")}`}
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Productos")}</span>
              {data.products.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.products.active}
                  </strong>
                  <span className="admin-kpi-meta">
                    {`${t("Publicados")} · ${data.products.available_in_stock} ${t("disponibles con stock")}`}
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>

            <article className="admin-kpi">
              <span className="admin-kpi-label">{t("Solicitudes pendientes")}</span>
              {data.applications.available ? (
                <>
                  <strong className="admin-kpi-value admin-tabular">
                    {data.applications.pending}
                  </strong>
                  <span className="admin-kpi-meta">
                    <Link
                      to="/admin"
                      search={{ seccion: "solicitudes" }}
                      className="admin-inline-link"
                    >
                      {t("Revisar altas de productores")}
                    </Link>
                  </span>
                </>
              ) : (
                <strong className="admin-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </article>
          </section>

          <section
            className="admin-panel"
            aria-labelledby="admin-attention-title"
          >
            <div className="admin-section-head">
              <div>
                <h2 id="admin-attention-title">{t("Necesita atención")}</h2>
                <p className="admin-chart-sub">
                  {t("Solo se muestran categorías con elementos pendientes reales.")}
                </p>
              </div>
              {attentionRows.length > 0 && (
                <span className="admin-section-count admin-tabular">
                  {attentionRows.length}{" "}
                  {attentionRows.length === 1 ? t("aviso") : t("avisos")}
                </span>
              )}
            </div>

            {attentionRows.length === 0 ? (
              <p className="admin-all-clear">
                {t(
                  "No hay solicitudes pendientes, recogidas vencidas, incidencias de stock ni reseñas bajas en este periodo.",
                )}
              </p>
            ) : (
              <ul className="admin-attention-list">
                {attentionRows.map((row) => (
                  <li key={row.key} className="admin-attention-item">
                    <div className="admin-attention-body">
                      <div className="admin-attention-title-row">
                        <span className={`admin-severity ${row.severity}`}>
                          {row.severity === "urgent"
                            ? t("Prioridad")
                            : row.severity === "warn"
                              ? t("Revisar")
                              : t("Aviso")}
                        </span>
                        <strong>{row.title}</strong>
                      </div>
                      <p className="admin-attention-detail">{row.detail}</p>
                      {row.samples && row.samples.length > 0 && (
                        <ul className="admin-attention-samples">
                          {row.samples.map((line) => (
                            <li key={line}>{line}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="admin-attention-action">
                      {row.linkTo ? (
                        <Link
                          to="/admin"
                          search={{ seccion: row.linkTo }}
                          className="admin-page-btn admin-action-link"
                        >
                          <span>{row.linkLabel}</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      ) : (
                        <span className="admin-pending-note">
                          {row.pendingNote}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section
            className="admin-charts-grid"
            aria-label={t("Evolución del negocio")}
          >
            <div className="admin-panel">
              <OrdersEvolutionChart series={data.series} periodDays={period} />
            </div>
            <div className="admin-panel">
              <RevenueEvolutionChart
                series={data.series}
                periodDays={period}
                available={data.revenue.available}
              />
            </div>
          </section>

          <section className="admin-lower-grid">
            <div className="admin-panel">
              <StatusDistributionBar
                pending={data.status_distribution.pending}
                completed={data.status_distribution.completed}
                cancelled={data.status_distribution.cancelled}
                total={data.status_distribution.total}
                periodDays={period}
              />
              {data.revenue.available && (
                <p className="admin-commission-note">
                  {data.revenue.rate_bps === 0
                    ? t(
                        "Comisión comercial real actualmente en 0 %. Sin cobros ni facturación activos.",
                      )
                    : `${t("Comisión configurada")}: ${((data.revenue.rate_bps ?? 0) / 100).toFixed(2)} %`}
                </p>
              )}
            </div>

            <div className="admin-panel" aria-labelledby="admin-business-activity">
              <div className="admin-section-head">
                <div>
                  <h2 id="admin-business-activity">
                    {t("Actividad reciente")}
                  </h2>
                  <p className="admin-chart-sub">
                    {t("Últimos movimientos comerciales de UZTA.")}
                  </p>
                </div>
              </div>

              {data.recent_activity.length === 0 ? (
                <p className="admin-chart-empty">
                  {t("Todavía no hay actividad comercial registrada.")}
                </p>
              ) : (
                <ul className="admin-activity-feed">
                  {data.recent_activity.map((item) => (
                    <li
                      key={`${item.kind}-${item.entity_id}`}
                      className="admin-activity-row"
                    >
                      <div className="admin-activity-main">
                        <span className="admin-activity-kind">
                          {t(activityLabels[item.kind])}
                        </span>
                        <strong>{item.title || formatShortId(item.entity_id)}</strong>
                        {(item.subtitle ||
                          item.amount_cents !== null ||
                          item.rating !== null) && (
                          <span className="admin-activity-meta">
                            {[
                              item.subtitle,
                              item.amount_cents !== null
                                ? formatEuroCents(item.amount_cents)
                                : "",
                              item.rating !== null
                                ? `${item.rating}/5`
                                : "",
                              item.status,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </div>
                      <time
                        dateTime={item.occurred_at}
                        className="admin-activity-time admin-tabular"
                      >
                        {formatDateTime(item.occurred_at)}
                      </time>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}
