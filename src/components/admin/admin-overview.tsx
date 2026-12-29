import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Coins,
  Euro,
  MessageSquare,
  MessageSquareWarning,
  Package,
  RefreshCw,
  ShoppingBasket,
  Store,
  XCircle,
} from "lucide-react";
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

const activityMeta: Record<
  DashboardActivityItem["kind"],
  {
    label: string;
    tone: "forest" | "neutral" | "warn" | "danger";
    icon: typeof CheckCircle2;
  }
> = {
  order_created: {
    label: "Nuevo pedido pendiente",
    tone: "neutral",
    icon: ShoppingBasket,
  },
  order_completed: {
    label: "Pedido completado",
    tone: "forest",
    icon: CheckCircle2,
  },
  order_cancelled: {
    label: "Pedido cancelado",
    tone: "danger",
    icon: XCircle,
  },
  producer_joined: {
    label: "Nuevo productor registrado",
    tone: "forest",
    icon: Store,
  },
  product_added: {
    label: "Nuevo producto añadido",
    tone: "neutral",
    icon: Package,
  },
  review_posted: {
    label: "Nueva reseña recibida",
    tone: "warn",
    icon: MessageSquare,
  },
};

type AttentionRow = {
  key: string;
  severity: "urgent" | "warn" | "info";
  title: string;
  detail: string;
  linkTo:
    | "solicitudes"
    | "productores"
    | "productos"
    | "recogidas"
    | "resenas"
    | "incidencias";
  linkLabel: string;
  samples?: string[];
};

function formatCurrentLongDate(): string {
  try {
    return new Intl.DateTimeFormat("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

function buildPendingTaskRows(data: AdminDashboard): AttentionRow[] {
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
      detail: t(
        "Su ventana de recogida terminó y siguen sin marcarse como completados ni cancelados.",
      ),
      linkTo: "recogidas",
      linkLabel: t("Ver recogidas"),
      samples: attention.overdue_pickups.items.map(
        (item) =>
          `${formatShortId(item.id)} · ${item.producer_name} · ${formatEuroCents(item.total_cents)} · ${formatDateTime(item.pickup_ends_at)}`,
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
      detail: t(
        "Están visibles en UZTA pero no tienen ningún producto activo en su escaparate.",
      ),
      linkTo: "productores",
      linkLabel: t("Ver productores"),
      samples: attention.active_producers_without_products.items.map((item) =>
        item.location ? `${item.name} · ${item.location}` : item.name,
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
      detail: t(
        "Siguen activos en el catálogo con stock 0 (no próximos de temporada).",
      ),
      linkTo: "productos",
      linkLabel: t("Ver productos"),
    });
  }

  return rows;
}

function buildIncidentRows(data: AdminDashboard): AttentionRow[] {
  const rows: AttentionRow[] = [];
  const { attention } = data;

  if (attention.stock_overflow.count > 0) {
    rows.push({
      key: "stock_overflow",
      severity: "urgent",
      title: `${attention.stock_overflow.count} ${
        attention.stock_overflow.count === 1
          ? t("desbordamiento de stock sin resolver")
          : t("desbordamientos de stock sin resolver")
      }`,
      detail: `${attention.stock_overflow.units} ${t("unidades excedentes tras cancelaciones.")}`,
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
      detail: t(
        "No aparecen en la tienda, pero todavía tienen reservas abiertas por entregar.",
      ),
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
          ? t("reseña de 1–2 estrellas para revisar")
          : t("reseñas de 1–2 estrellas para revisar")
      }`,
      detail: `${t("En los últimos")} ${data.period_days} ${t("días")}.`,
      linkTo: "resenas",
      linkLabel: t("Revisar reseñas"),
      samples: attention.low_reviews.items.map(
        (item) =>
          `${item.producer_name} · ${item.rating}/5${item.comment_excerpt ? ` · “${item.comment_excerpt}”` : ""}${item.comment_hidden ? ` (${t("Oculta")})` : ""}`,
      ),
    });
  }

  return rows;
}

const quickLinks = [
  {
    key: "productores",
    seccion: "productores",
    title: "Consultar productores",
    description: "Directorio, estado y solicitudes",
    icon: Store,
  },
  {
    key: "productos",
    seccion: "productos",
    title: "Buscar productos",
    description: "Catálogo, disponibilidad y stock",
    icon: Package,
  },
  {
    key: "pedidos",
    seccion: "pedidos",
    title: "Buscar pedidos",
    description: "Historial, detalle y estados",
    icon: ShoppingBasket,
  },
  {
    key: "incidencias",
    seccion: "incidencias",
    title: "Revisar incidencias",
    description: "Stock, recogidas y reseñas",
    icon: MessageSquareWarning,
  },
] as const;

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

  const taskRows = data ? buildPendingTaskRows(data) : [];
  const incidentRows = data ? buildIncidentRows(data) : [];
  const hasDetectedExamples = Boolean(
    data &&
      (data.examples.detected_producers > 0 ||
        data.examples.detected_products > 0 ||
        data.examples.detected_orders > 0),
  );

  const currentDate = formatCurrentLongDate();
  const greeting = getGreeting();

  return (
    <div className="adm-home">
      <header className="adm-home-hero">
        <div className="adm-home-title-block">
          <span className="adm-eyebrow">
            {`${t(greeting)} · ${currentDate}`}
          </span>
          <h1>{t("Resumen de UZTA")}</h1>
          <p className="adm-home-subtitle">
            {data
              ? `${t("Indicadores operativos y comerciales")} · ${t("Actualizado")} ${formatDateTime(data.generated_at)}`
              : t(
                  "Visión ejecutiva de productores, pedidos, ventas e incidencias activas.",
                )}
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
                  period === days ? "admin-seg-btn active" : "admin-seg-btn"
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
            {includeExamples
              ? t("Incluyendo ejemplos")
              : t("Sin datos de ejemplo")}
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
          {/* 4 Primary Executive KPIs */}
          <section
            className="adm-kpi-grid adm-kpi-grid-4"
            aria-label={t("Indicadores principales")}
          >
            <Link
              to="/admin"
              search={{ seccion: "finanzas" }}
              className="adm-kpi-card adm-kpi-featured"
            >
              <div className="adm-kpi-top">
                <span className="adm-kpi-label">
                  {t("Ventas completadas de productores")}
                </span>
                <span className="adm-kpi-icon featured" aria-hidden="true">
                  <Euro size={17} strokeWidth={1.9} />
                </span>
              </div>
              {data.revenue.available ? (
                <>
                  <strong className="adm-kpi-value admin-tabular">
                    {formatEuroCents(data.revenue.gross_cents_period)}
                  </strong>
                  <span className="adm-kpi-meta admin-tabular">
                    {`${data.revenue.sales_count_period} ${t("ventas")} (${period} d.) · ${t("Histórico")}: ${formatEuroCents(data.revenue.gross_cents_all)}`}
                  </span>
                </>
              ) : (
                <strong className="adm-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </Link>

            <Link
              to="/admin"
              search={{ seccion: "pedidos" }}
              className="adm-kpi-card"
            >
              <div className="adm-kpi-top">
                <span className="adm-kpi-label">
                  {t("Pedidos completados")}
                </span>
                <span className="adm-kpi-icon" aria-hidden="true">
                  <ShoppingBasket size={17} strokeWidth={1.85} />
                </span>
              </div>
              {data.orders.available ? (
                <>
                  <strong className="adm-kpi-value admin-tabular">
                    {data.orders.completed_period}
                  </strong>
                  <span className="adm-kpi-meta admin-tabular">
                    {`${t("Pendientes ahora")}: ${data.orders.pending_all} · ${t("Hoy")}: ${data.orders.pickups_today}`}
                  </span>
                </>
              ) : (
                <strong className="adm-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </Link>

            <Link
              to="/admin"
              search={{ seccion: "productores" }}
              className="adm-kpi-card"
            >
              <div className="adm-kpi-top">
                <span className="adm-kpi-label">
                  {t("Productores activos")}
                </span>
                <span className="adm-kpi-icon" aria-hidden="true">
                  <Store size={17} strokeWidth={1.85} />
                </span>
              </div>
              {data.producers.available ? (
                <>
                  <strong className="adm-kpi-value admin-tabular">
                    {data.producers.active}
                  </strong>
                  <span className="adm-kpi-meta admin-tabular">
                    {`${t("de")} ${data.producers.total} ${t("registrados")} · ${data.producers.inactive} ${t("pausados")}`}
                  </span>
                </>
              ) : (
                <strong className="adm-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </Link>

            <Link
              to="/admin"
              search={{ seccion: "productos" }}
              className="adm-kpi-card"
            >
              <div className="adm-kpi-top">
                <span className="adm-kpi-label">
                  {t("Productos publicados")}
                </span>
                <span className="adm-kpi-icon" aria-hidden="true">
                  <Package size={17} strokeWidth={1.85} />
                </span>
              </div>
              {data.products.available ? (
                <>
                  <strong className="adm-kpi-value admin-tabular">
                    {data.products.active}
                  </strong>
                  <span className="adm-kpi-meta admin-tabular">
                    {`${data.products.available_in_stock} ${t("disponibles con stock")} · ${data.products.sold_out_active} ${t("agotados")}`}
                  </span>
                </>
              ) : (
                <strong className="adm-kpi-value unavailable">
                  {t("No disponible")}
                </strong>
              )}
            </Link>
          </section>

          {/* Explicit separation: Producer gross sales vs UZTA commission revenue */}
          {data.revenue.available && (
            <section
              className="adm-revenue-separation"
              aria-label={t("Separación entre ventas de productores e ingresos UZTA")}
            >
              <div className="adm-sep-block">
                <span className="adm-sep-icon" aria-hidden="true">
                  <Coins size={16} />
                </span>
                <div className="adm-sep-copy">
                  <strong>
                    {`${t("Ingresos propios de UZTA (comisiones)")}: ${formatEuroCents(data.revenue.commission_cents_period)}`}
                  </strong>
                  <span>
                    {data.revenue.rate_bps === 0 || !data.revenue.commercial_reviewed
                      ? t(
                          "Las ventas de productores pertenecen íntegramente a cada vendedor. La comisión comercial real permanece en 0 % (commercial_reviewed = false).",
                        )
                      : `${t("Comisión configurada")}: ${((data.revenue.rate_bps ?? 0) / 100).toFixed(2)} %`}
                  </span>
                </div>
              </div>
              <Link
                to="/admin"
                search={{ seccion: "finanzas" }}
                className="admin-page-btn adm-sep-link"
              >
                <span>{t("Ver conciliación")}</span>
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </section>
          )}

          {/* Charts: Sales Evolution + Order Status Distribution */}
          <section
            className="adm-analytics-split"
            aria-label={t("Evolución del negocio")}
          >
            <div className="admin-panel adm-panel-chart">
              <RevenueEvolutionChart
                series={data.series}
                periodDays={period}
                available={data.revenue.available}
              />
            </div>
            <div className="admin-panel adm-panel-chart">
              <StatusDistributionBar
                pending={data.status_distribution.pending}
                completed={data.status_distribution.completed}
                cancelled={data.status_distribution.cancelled}
                total={data.status_distribution.total}
                periodDays={period}
              />
              {data.orders.available && (
                <div className="adm-dist-footer admin-tabular">
                  <span>{`${t("Recogidas hoy")}: ${data.orders.pickups_today}`}</span>
                  <span>{`${t("Próx. 7 días")}: ${data.orders.pickups_next_7d}`}</span>
                  <span>{`${t("Vencidas")}: ${data.orders.overdue_pending}`}</span>
                </div>
              )}
            </div>
          </section>

          {/* Daily orders stacked chart */}
          <section className="admin-panel">
            <OrdersEvolutionChart series={data.series} periodDays={period} />
          </section>

          {/* Split Action Center: Tareas pendientes vs Incidencias */}
          <section className="adm-action-grid">
            <div
              className="admin-panel"
              aria-labelledby="adm-tasks-title"
            >
              <div className="admin-section-head">
                <div className="adm-section-title-icon">
                  <span className="adm-head-badge neutral" aria-hidden="true">
                    <ClipboardList size={16} />
                  </span>
                  <div>
                    <h2 id="adm-tasks-title">{t("Tareas pendientes")}</h2>
                    <p className="admin-chart-sub">
                      {t("Seguimiento operativo habitual del equipo UZTA.")}
                    </p>
                  </div>
                </div>
                {taskRows.length > 0 && (
                  <span className="admin-section-count admin-tabular">
                    {`${taskRows.length} ${
                      taskRows.length === 1 ? t("pendiente") : t("pendientes")
                    }`}
                  </span>
                )}
              </div>

              {taskRows.length === 0 ? (
                <p className="admin-all-clear">
                  {t(
                    "No hay solicitudes pendientes ni recogidas vencidas que requieran acción ahora mismo.",
                  )}
                </p>
              ) : (
                <ul className="admin-attention-list">
                  {taskRows.map((row) => (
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
                          <span aria-hidden="true" className="adm-meta-sep">
                            ·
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
                        <Link
                          to="/admin"
                          search={{ seccion: row.linkTo }}
                          className="admin-page-btn admin-action-link"
                        >
                          <span>{row.linkLabel}</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div
              className="admin-panel"
              aria-labelledby="adm-incidents-title"
            >
              <div className="admin-section-head">
                <div className="adm-section-title-icon">
                  <span
                    className={
                      incidentRows.length > 0
                        ? "adm-head-badge warn"
                        : "adm-head-badge forest"
                    }
                    aria-hidden="true"
                  >
                    <AlertTriangle size={16} />
                  </span>
                  <div>
                    <h2 id="adm-incidents-title">
                      {t("Incidencias que requieren atención")}
                    </h2>
                    <p className="admin-chart-sub">
                      {t("Stock excedente, productores pausados y reseñas bajas.")}
                    </p>
                  </div>
                </div>
                {incidentRows.length > 0 && (
                  <span className="admin-section-count admin-tabular">
                    {`${incidentRows.length} ${
                      incidentRows.length === 1 ? t("aviso") : t("avisos")
                    }`}
                  </span>
                )}
              </div>

              {incidentRows.length === 0 ? (
                <p className="admin-all-clear">
                  {t(
                    "No hay incidencias de stock ni reseñas bajas sin atender en este periodo.",
                  )}
                </p>
              ) : (
                <ul className="admin-attention-list">
                  {incidentRows.map((row) => (
                    <li key={row.key} className="admin-attention-item">
                      <div className="admin-attention-body">
                        <div className="admin-attention-title-row">
                          <span className={`admin-severity ${row.severity}`}>
                            {row.severity === "urgent"
                              ? t("Prioridad")
                              : t("Revisar")}
                          </span>
                          <span aria-hidden="true" className="adm-meta-sep">
                            ·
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
                        <Link
                          to="/admin"
                          search={{ seccion: row.linkTo }}
                          className="admin-page-btn admin-action-link"
                        >
                          <span>{row.linkLabel}</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          {/* Recent commercial activity + Quick links */}
          <section className="adm-lower-exec-grid">
            <div
              className="admin-panel"
              aria-labelledby="admin-business-activity"
            >
              <div className="admin-section-head">
                <div>
                  <h2 id="admin-business-activity">
                    {t("Actividad comercial reciente")}
                  </h2>
                  <p className="admin-chart-sub">
                    {t("Últimos movimientos comerciales reales de UZTA.")}
                  </p>
                </div>
                <Link
                  to="/admin"
                  search={{ seccion: "actividad" }}
                  className="admin-inline-link adm-small-link"
                >
                  {t("Ver toda la actividad")}
                </Link>
              </div>

              {data.recent_activity.length === 0 ? (
                <p className="admin-chart-empty">
                  {t("Todavía no hay actividad comercial registrada.")}
                </p>
              ) : (
                <ul className="admin-activity-feed">
                  {data.recent_activity.map((item) => {
                    const meta = activityMeta[item.kind];
                    const Icon = meta.icon;
                    return (
                      <li
                        key={`${item.kind}-${item.entity_id}`}
                        className="admin-activity-row"
                      >
                        <span
                          className={`adm-timeline-icon sm ${meta.tone}`}
                          aria-hidden="true"
                        >
                          <Icon size={14} strokeWidth={1.9} />
                        </span>
                        <div className="admin-activity-main">
                          <span className="admin-activity-kind">
                            {t(meta.label)}
                          </span>
                          <strong>
                            {item.title || formatShortId(item.entity_id)}
                          </strong>
                          {(item.subtitle ||
                            item.amount_cents !== null ||
                            item.rating !== null) && (
                            <span className="admin-activity-meta">
                              {[
                                item.subtitle,
                                item.amount_cents !== null
                                  ? formatEuroCents(item.amount_cents)
                                  : "",
                                item.rating !== null ? `${item.rating}/5` : "",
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
                    );
                  })}
                </ul>
              )}
            </div>

            <div
              className="adm-quick-section"
              aria-labelledby="adm-quick-title"
            >
              <h2 id="adm-quick-title" className="adm-quick-heading">
                {t("Accesos rápidos")}
              </h2>
              <div className="adm-quick-grid adm-quick-stack">
                {quickLinks.map(
                  ({ key, seccion, title, description, icon: Icon }) => (
                    <Link
                      key={key}
                      to="/admin"
                      search={{ seccion }}
                      className="adm-quick-card"
                    >
                      <span className="adm-quick-icon" aria-hidden="true">
                        <Icon size={18} strokeWidth={1.8} />
                      </span>
                      <span className="adm-quick-body">
                        <strong>{t(title)}</strong>
                        <span>{t(description)}</span>
                      </span>
                      <ArrowRight
                        size={16}
                        className="adm-quick-arrow"
                        aria-hidden="true"
                      />
                    </Link>
                  ),
                )}
              </div>
            </div>
          </section>

          <p className="adm-footnote admin-tabular">
            {`${t("Periodo UTC")}: ${data.period_start} — ${data.period_end} · ${t("Actualizado")} ${formatDateTime(data.generated_at)}`}
          </p>
        </>
      )}
    </div>
  );
}
