import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  ShoppingBasket,
  Store,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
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

type ActivityFilter = "all" | DashboardActivityItem["kind"];

const kindMeta: Record<
  DashboardActivityItem["kind"],
  {
    label: string;
    tone: "forest" | "neutral" | "warn" | "danger";
    icon: typeof Activity;
    target: "pedidos" | "productores" | "productos" | "resenas";
    targetLabel: string;
  }
> = {
  order_created: {
    label: "Nuevo pedido pendiente",
    tone: "neutral",
    icon: ShoppingBasket,
    target: "pedidos",
    targetLabel: "Ver pedidos",
  },
  order_completed: {
    label: "Pedido completado",
    tone: "forest",
    icon: CheckCircle2,
    target: "pedidos",
    targetLabel: "Ver pedidos",
  },
  order_cancelled: {
    label: "Pedido cancelado",
    tone: "danger",
    icon: XCircle,
    target: "pedidos",
    targetLabel: "Ver pedidos",
  },
  producer_joined: {
    label: "Nuevo productor registrado",
    tone: "forest",
    icon: Store,
    target: "productores",
    targetLabel: "Ver productores",
  },
  product_added: {
    label: "Nuevo producto añadido",
    tone: "neutral",
    icon: Package,
    target: "productos",
    targetLabel: "Ver productos",
  },
  review_posted: {
    label: "Nueva reseña recibida",
    tone: "warn",
    icon: MessageSquare,
    target: "resenas",
    targetLabel: "Ver reseñas",
  },
};

const filterOptions: { key: ActivityFilter; label: string }[] = [
  { key: "all", label: "Toda" },
  { key: "order_created", label: "Pedidos nuevos" },
  { key: "order_completed", label: "Completados" },
  { key: "order_cancelled", label: "Cancelados" },
  { key: "producer_joined", label: "Productores" },
  { key: "product_added", label: "Productos" },
  { key: "review_posted", label: "Reseñas" },
];

export function AdminActivityPanel() {
  useLanguage();
  const [period, setPeriod] = useState<DashboardPeriodDays>(30);
  const [includeExamples, setIncludeExamples] = useState(false);
  const [kindFilter, setKindFilter] = useState<ActivityFilter>("all");
  const [searchTerm, setSearchTerm] = useState("");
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
            : "No se pudo cargar la actividad reciente de UZTA.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, includeExamples, revision]);

  const countsByKind = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of data?.recent_activity ?? []) {
      counts[item.kind] = (counts[item.kind] ?? 0) + 1;
    }
    return counts;
  }, [data]);

  const filteredItems = useMemo(() => {
    const items = data?.recent_activity ?? [];
    const needle = searchTerm.trim().toLowerCase();
    return items.filter((item) => {
      if (kindFilter !== "all" && item.kind !== kindFilter) return false;
      if (!needle) return true;
      const meta = kindMeta[item.kind];
      return (
        item.title.toLowerCase().includes(needle) ||
        item.subtitle.toLowerCase().includes(needle) ||
        item.status.toLowerCase().includes(needle) ||
        item.entity_id.toLowerCase().includes(needle) ||
        t(meta.label).toLowerCase().includes(needle)
      );
    });
  }, [data, kindFilter, searchTerm]);

  return (
    <div className="adm-page-stack">
      <header className="admin-header adm-page-header">
        <div className="adm-page-title-block">
          <span className="adm-eyebrow">{t("General")}</span>
          <h1>{t("Actividad comercial")}</h1>
          <p>
            {data
              ? `${t("Últimos movimientos reales registrados en UZTA")} · ${t("Actualizado")} ${formatDateTime(data.generated_at)}`
              : t(
                  "Seguimiento cronológico de pedidos, productores, productos y reseñas recientes.",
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

      <div className="admin-alert info">
        <Activity size={17} aria-hidden="true" />
        <div className="adm-alert-body">
          <span>
            {t(
              "Esta vista muestra la actividad comercial reciente disponible en el resumen operativo (uzta_admin_dashboard). Para consultar el registro técnico append-only de acciones administrativas, abre Auditoría.",
            )}
          </span>
          <Link
            to="/admin"
            search={{ seccion: "auditoria" }}
            className="admin-inline-link"
          >
            {t("Ir a Auditoría")}
          </Link>
        </div>
      </div>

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
            className="adm-mini-stats"
            aria-label={t("Resumen del periodo")}
          >
            <div className="adm-mini-stat">
              <span>{t("Movimientos mostrados")}</span>
              <strong className="admin-tabular">
                {data.recent_activity.length}
              </strong>
            </div>
            <div className="adm-mini-stat">
              <span>{t("Pedidos del periodo")}</span>
              <strong className="admin-tabular">
                {data.orders.available ? data.orders.total_period : "—"}
              </strong>
            </div>
            <div className="adm-mini-stat">
              <span>{t("Completados")}</span>
              <strong className="admin-tabular">
                {data.orders.available ? data.orders.completed_period : "—"}
              </strong>
            </div>
            <div className="adm-mini-stat">
              <span>{t("Cancelaciones")}</span>
              <strong className="admin-tabular">
                {data.orders.available ? data.orders.cancelled_period : "—"}
              </strong>
            </div>
          </section>

          <section className="admin-panel" aria-label={t("Filtros de actividad")}>
            <div className="adm-activity-toolbar">
              <div
                className="admin-filter-chips"
                role="group"
                aria-label={t("Filtrar por tipo de evento")}
              >
                {filterOptions.map((opt) => {
                  const count =
                    opt.key === "all"
                      ? data.recent_activity.length
                      : countsByKind[opt.key] ?? 0;
                  const active = kindFilter === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      className={
                        active
                          ? "admin-seg-btn active"
                          : "admin-seg-btn admin-chip-idle"
                      }
                      aria-pressed={active}
                      onClick={() => setKindFilter(opt.key)}
                    >
                      {`${t(opt.label)} (${count})`}
                    </button>
                  );
                })}
              </div>

              <label className="adm-search-inline">
                <Search size={15} aria-hidden="true" />
                <input
                  type="search"
                  value={searchTerm}
                  placeholder={t("Buscar productor, producto o referencia…")}
                  aria-label={t("Buscar en actividad")}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </label>
            </div>

            {filteredItems.length === 0 ? (
              <p className="admin-chart-empty">
                {data.recent_activity.length === 0
                  ? t("Todavía no hay actividad comercial registrada.")
                  : t("Ningún evento coincide con el filtro actual.")}
              </p>
            ) : (
              <ul className="adm-timeline">
                {filteredItems.map((item) => {
                  const meta = kindMeta[item.kind];
                  const Icon = meta.icon;
                  return (
                    <li
                      key={`${item.kind}-${item.entity_id}-${item.occurred_at}`}
                      className="adm-timeline-item"
                    >
                      <span
                        className={`adm-timeline-icon ${meta.tone}`}
                        aria-hidden="true"
                      >
                        <Icon size={16} strokeWidth={1.9} />
                      </span>
                      <div className="adm-timeline-body">
                        <div className="adm-timeline-head">
                          <span className={`adm-timeline-kind ${meta.tone}`}>
                            {t(meta.label)}
                          </span>
                          <time
                            dateTime={item.occurred_at}
                            className="adm-timeline-time admin-tabular"
                          >
                            {formatDateTime(item.occurred_at)}
                          </time>
                        </div>
                        <strong className="adm-timeline-title">
                          {item.title || formatShortId(item.entity_id)}
                        </strong>
                        <div className="adm-timeline-meta admin-tabular">
                          {[
                            item.subtitle,
                            item.amount_cents !== null
                              ? formatEuroCents(item.amount_cents)
                              : "",
                            item.rating !== null ? `${item.rating}/5` : "",
                            item.status,
                            formatShortId(item.entity_id),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>
                      <Link
                        to="/admin"
                        search={{ seccion: meta.target }}
                        className="admin-page-btn adm-timeline-action"
                      >
                        <span>{t(meta.targetLabel)}</span>
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}
