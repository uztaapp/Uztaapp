import { Link } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminIncidents,
  formatDateTime,
  formatShortId,
  resolveAdminStockOverflow,
  type AdminIncidentItem,
  type AdminIncidentPage,
  type AdminIncidentStatusFilter,
  type AdminIncidentType,
  type AdminIncidentTypeFilter,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;

const incidentTypeLabels: Record<AdminIncidentType, string> = {
  stock_overflow: "Desbordamiento de stock",
  overdue_pickup: "Recogida vencida",
  paused_producer_pending: "Productor pausado con pedidos",
  pending_application: "Solicitud pendiente",
  low_review: "Reseña baja (1–2)",
  active_producer_no_products: "Productor activo sin productos",
  sold_out_product: "Producto sin stock",
};

const statusOptions: { key: AdminIncidentStatusFilter; label: string }[] = [
  { key: "open", label: "Abiertas" },
  { key: "resolved", label: "Resueltas" },
  { key: "all", label: "Todas" },
];

function ResolveOverflowBox({
  item,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  item: AdminIncidentItem;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  useLanguage();
  const [reason, setReason] = useState("");
  const trimmed = reason.trim();
  const valid = trimmed.length >= 1 && trimmed.length <= 500;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    onConfirm(trimmed);
  };

  return (
    <form
      className="admin-confirm-box"
      onSubmit={submit}
      aria-label={t("Confirmar resolución del desbordamiento de stock")}
    >
      <p className="admin-profile-meta">
        {t(
          "Esta acción solo marca el registro como resuelto (resolved_at) y deja constancia en auditoría. No modifica el stock del producto, no altera pedidos ni reservas y no elimina el registro original.",
        )}
      </p>
      <label className="admin-field">
        {t("Motivo obligatorio (1–500 caracteres)")}
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          rows={2}
          required
          placeholder={t("Explica la comprobación manual realizada")}
          disabled={busy}
        />
      </label>
      <div className="admin-card-detail admin-tabular">
        {`${trimmed.length}/500`}
        {item.overflow_units ? ` · +${item.overflow_units} u.` : ""}
      </div>
      {error && (
        <div className="admin-alert error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{t(error)}</span>
        </div>
      )}
      <div className="admin-filter-actions">
        <button type="submit" className="primary" disabled={busy || !valid}>
          {busy ? t("Guardando...") : t("Confirmar resolución")}
        </button>
        <button
          type="button"
          className="admin-page-btn"
          disabled={busy}
          onClick={onCancel}
        >
          {t("Cancelar")}
        </button>
      </div>
    </form>
  );
}

export function AdminIncidentsPanel() {
  useLanguage();
  const [typeFilter, setTypeFilter] =
    useState<AdminIncidentTypeFilter>("all");
  const [statusFilter, setStatusFilter] =
    useState<AdminIncidentStatusFilter>("open");
  const [limit, setLimit] = useState<number>(25);
  const [includeExamples, setIncludeExamples] = useState(false);

  const [applied, setApplied] = useState({
    type: "all" as AdminIncidentTypeFilter,
    status: "open" as AdminIncidentStatusFilter,
    limit: 25,
    offset: 0,
    includeExamples: false,
  });

  const [page, setPage] = useState<AdminIncidentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [resolveBusy, setResolveBusy] = useState(false);
  const [resolveError, setResolveError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminIncidents({
      type: applied.type,
      status: applied.status,
      includeExamples: applied.includeExamples,
      limit: applied.limit,
      offset: applied.offset,
    })
      .then((res) => {
        if (active) setPage(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPage(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudieron cargar las incidencias.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, revision]);

  const handleResolve = async (item: AdminIncidentItem, reason: string) => {
    if (!item.overflow_id) return;
    setResolveBusy(true);
    setResolveError("");
    setNotice("");
    try {
      await resolveAdminStockOverflow(item.overflow_id, reason);
      setResolvingId(null);
      setNotice(
        t(
          "Desbordamiento marcado como resuelto y registrado en auditoría. El stock y los pedidos no se modificaron automáticamente.",
        ),
      );
      setRevision((n) => n + 1);
    } catch (err: unknown) {
      setResolveError(
        err instanceof AdminRpcError
          ? err.message
          : "No se pudo marcar la incidencia como resuelta.",
      );
    } finally {
      setResolveBusy(false);
    }
  };

  const currentPage = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page ? Math.max(1, Math.ceil(page.total / applied.limit)) : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Incidencias")}</h1>
          <p>
            {t(
              "Bandeja operativa construida directamente a partir de tablas reales de UZTA. No utiliza una tabla genérica de incidencias.",
            )}
          </p>
        </div>
        <div className="admin-header-controls">
          <button
            type="button"
            className={
              includeExamples
                ? "admin-example-toggle active"
                : "admin-example-toggle"
            }
            aria-pressed={includeExamples}
            onClick={() =>
              setIncludeExamples((prev) => {
                const next = !prev;
                setApplied((curr) => ({
                  ...curr,
                  includeExamples: next,
                  offset: 0,
                }));
                return next;
              })
            }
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

      <div className="admin-alert info" role="note">
        <span>
          {t(
            "Los desbordamientos de stock solo admiten los estados pendiente y resuelta (sin estado intermedio «revisada» en el esquema actual) y nunca restauran stock automáticamente. Las recogidas vencidas permanecen como pendientes hasta que cambie el estado del pedido.",
          )}
        </span>
      </div>

      {notice && (
        <div className="admin-alert" role="status">
          <CheckCircle2 size={16} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {page && (
        <section
          className="admin-kpi-strip"
          aria-label={t("Resumen de incidencias reales")}
        >
          <div className="admin-kpi">
            <span className="admin-kpi-label">{t("Abiertas totales")}</span>
            <span className="admin-kpi-value admin-tabular">
              {page.counts.total_open}
            </span>
            <span className="admin-kpi-meta admin-tabular">
              {`${t("Resueltas (stock)")}: ${page.counts.stock_overflow_resolved}`}
            </span>
          </div>
          <div className="admin-kpi">
            <span className="admin-kpi-label">
              {t("Desbordamientos abiertos")}
            </span>
            <span className="admin-kpi-value admin-tabular">
              {page.counts.stock_overflow_open}
            </span>
            <span className="admin-kpi-meta admin-tabular">
              {`${t("Recogidas vencidas")}: ${page.counts.overdue_pickup}`}
            </span>
          </div>
          <div className="admin-kpi">
            <span className="admin-kpi-label">
              {t("Productores y solicitudes")}
            </span>
            <span className="admin-kpi-value admin-tabular">
              {page.counts.paused_producer_pending +
                page.counts.pending_application}
            </span>
            <span className="admin-kpi-meta admin-tabular">
              {`${t("Pausados con ped.")}: ${page.counts.paused_producer_pending} · ${t("Solicitudes")}: ${page.counts.pending_application}`}
            </span>
          </div>
          <div className="admin-kpi">
            <span className="admin-kpi-label">
              {t("Reseñas y catálogo")}
            </span>
            <span className="admin-kpi-value admin-tabular">
              {page.counts.low_review +
                page.counts.active_producer_no_products +
                page.counts.sold_out_product}
            </span>
            <span className="admin-kpi-meta admin-tabular">
              {`${t("Bajas")}: ${page.counts.low_review} · ${t("Sin prod.")}: ${page.counts.active_producer_no_products} · ${t("Agot.")}: ${page.counts.sold_out_product}`}
            </span>
          </div>
        </section>
      )}

      <section className="admin-panel" aria-label={t("Filtros de incidencias")}>
        <div
          className="admin-filter-chips"
          role="group"
          aria-label={t("Estado de la incidencia")}
        >
          {statusOptions.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={
                statusFilter === key
                  ? "admin-seg-btn active"
                  : "admin-seg-btn admin-chip-idle"
              }
              aria-pressed={statusFilter === key}
              onClick={() => {
                setStatusFilter(key);
                setApplied((prev) => ({ ...prev, status: key, offset: 0 }));
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>

        <div className="admin-block5-filters">
          <label className="admin-field">
            {t("Tipo de incidencia")}
            <select
              value={typeFilter}
              onChange={(e) => {
                const next = e.target.value as AdminIncidentTypeFilter;
                setTypeFilter(next);
                setApplied((prev) => ({ ...prev, type: next, offset: 0 }));
              }}
            >
              <option value="all">{t("Todos los tipos")}</option>
              {(Object.keys(incidentTypeLabels) as AdminIncidentType[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {t(incidentTypeLabels[key])}
                  </option>
                ),
              )}
            </select>
          </label>
          <label className="admin-field">
            {t("Por página")}
            <select
              value={String(limit)}
              onChange={(e) => {
                const next = Number(e.target.value);
                setLimit(next);
                setApplied((prev) => ({ ...prev, limit: next, offset: 0 }));
              }}
            >
              {pageSizes.map((size) => (
                <option key={size} value={String(size)}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        </div>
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

      {!loading && page && (
        <>
          {page.items.length === 0 ? (
            <div className="admin-panel">
              <p>{t("No hay incidencias para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <div className="admin-incident-list">
              {page.items.map((item) => {
                const canResolve =
                  item.incident_type === "stock_overflow" &&
                  item.status === "pending" &&
                  item.overflow_id !== null &&
                  page.capabilities.stock_overflow_mark_resolved;
                const cardClass =
                  item.status === "resolved"
                    ? "admin-incident-card resolved"
                    : `admin-incident-card ${item.severity}`;

                return (
                  <article className={cardClass} key={item.incident_key}>
                    <div className="admin-incident-head">
                      <div className="admin-incident-badges">
                        <span className="admin-tag legacy">
                          {t(incidentTypeLabels[item.incident_type])}
                        </span>
                        <span
                          className={
                            item.status === "resolved"
                              ? "admin-tag active"
                              : "admin-tag inactive"
                          }
                        >
                          {item.status === "resolved"
                            ? t("Resuelta")
                            : t("Pendiente")}
                        </span>
                        {item.is_example && (
                          <span className="admin-tag legacy">
                            {t("Ejemplo")}
                          </span>
                        )}
                      </div>
                      <span className="admin-card-detail admin-tabular">
                        {formatDateTime(item.occurred_at)}
                      </span>
                    </div>

                    <div>
                      <strong>{item.title}</strong>
                      <p className="admin-profile-meta">{item.description}</p>
                    </div>

                    {item.resolved_at && (
                      <div className="admin-card-detail">
                        {`${t("Resuelta el")}: ${formatDateTime(item.resolved_at)}`}
                        {item.resolution_audit
                          ? ` · ${item.resolution_audit.actor_ref} · ${item.resolution_audit.reason}`
                          : ""}
                      </div>
                    )}

                    <div className="admin-incident-links">
                      {item.producer_id && (
                        <Link
                          to="/admin"
                          search={{
                            seccion: "productores",
                            productor: item.producer_id,
                          }}
                          className="admin-page-btn admin-action-link"
                        >
                          {`${t("Productor")}: ${item.producer_name ?? formatShortId(item.producer_id)}`}
                        </Link>
                      )}
                      {item.order_id && (
                        <Link
                          to="/admin"
                          search={{
                            seccion: "pedidos",
                            pedido: item.order_id,
                          }}
                          className="admin-page-btn admin-action-link admin-mono"
                        >
                          {`${t("Pedido")}: ${formatShortId(item.order_id)}`}
                        </Link>
                      )}
                      {item.product_id && (
                        <Link
                          to="/admin"
                          search={{
                            seccion: "productos",
                            producto: item.product_id,
                          }}
                          className="admin-page-btn admin-action-link"
                        >
                          {`${t("Producto")}: ${item.product_name ?? formatShortId(item.product_id)}`}
                        </Link>
                      )}
                      {item.incident_type === "pending_application" && (
                        <Link
                          to="/admin"
                          search={{ seccion: "solicitudes" }}
                          className="admin-page-btn admin-action-link"
                        >
                          {t("Ir a solicitudes")}
                        </Link>
                      )}
                      {item.incident_type === "low_review" &&
                        item.producer_id && (
                          <Link
                            to="/admin"
                            search={{
                              seccion: "resenas",
                              productor: item.producer_id,
                            }}
                            className="admin-page-btn admin-action-link"
                          >
                            {t("Ver en reseñas")}
                          </Link>
                        )}
                      {canResolve && resolvingId !== item.overflow_id && (
                        <button
                          type="button"
                          className="primary"
                          onClick={() => {
                            setResolvingId(item.overflow_id);
                            setResolveError("");
                            setNotice("");
                          }}
                        >
                          {t("Marcar como resuelta")}
                        </button>
                      )}
                    </div>

                    {canResolve && resolvingId === item.overflow_id && (
                      <ResolveOverflowBox
                        item={item}
                        busy={resolveBusy}
                        error={resolveError}
                        onCancel={() => {
                          setResolvingId(null);
                          setResolveError("");
                        }}
                        onConfirm={(reason) =>
                          void handleResolve(item, reason)
                        }
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <div className="admin-pagination">
            <span className="admin-tabular">
              {`${t("Total")}: ${page.total} · ${t("Página")} ${currentPage} / ${totalPages}`}
            </span>
            <div className="admin-pagination-controls">
              <button
                type="button"
                className="admin-page-btn"
                disabled={loading || applied.offset === 0}
                onClick={() =>
                  setApplied((prev) => ({
                    ...prev,
                    offset: Math.max(0, prev.offset - prev.limit),
                  }))
                }
              >
                {t("Anterior")}
              </button>
              <button
                type="button"
                className="admin-page-btn"
                disabled={loading || !page.has_more}
                onClick={() =>
                  setApplied((prev) => ({
                    ...prev,
                    offset: prev.offset + prev.limit,
                  }))
                }
              >
                {t("Siguiente")}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
