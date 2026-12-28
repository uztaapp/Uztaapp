import { AlertCircle, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminProducersV2,
  formatDateTime,
  formatEuroCents,
  type AdminProducerQuickFilter,
  type AdminProducerV2Page,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";
import { AdminProducerProfileView } from "./admin-producer-profile";

const pageSizes = [25, 50, 100] as const;

const sellerTypeLabels: Record<string, string> = {
  professional: "Profesional",
  private: "Particular",
};

const appStatusLabels: Record<string, string> = {
  pending: "Pendiente",
  needs_info: "Esperando info",
  approved: "Aprobado",
  rejected: "Rechazado",
  suspended: "Suspendido",
  revoked: "Revocado",
};

const quickFilters: { key: AdminProducerQuickFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "active", label: "Activos" },
  { key: "inactive", label: "Pausados" },
  { key: "professional", label: "Profesionales" },
  { key: "private", label: "Particulares" },
  { key: "ecological", label: "Ecológicos" },
  { key: "with_products", label: "Con productos" },
  { key: "without_products", label: "Sin productos" },
];

function quickFilterToRpc(filter: AdminProducerQuickFilter) {
  switch (filter) {
    case "active":
      return { active: true, sellerType: null, ecological: null, hasProducts: null };
    case "inactive":
      return { active: false, sellerType: null, ecological: null, hasProducts: null };
    case "professional":
      return {
        active: null,
        sellerType: "professional" as const,
        ecological: null,
        hasProducts: null,
      };
    case "private":
      return {
        active: null,
        sellerType: "private" as const,
        ecological: null,
        hasProducts: null,
      };
    case "ecological":
      return { active: null, sellerType: null, ecological: true, hasProducts: null };
    case "with_products":
      return { active: null, sellerType: null, ecological: null, hasProducts: true };
    case "without_products":
      return { active: null, sellerType: null, ecological: null, hasProducts: false };
    default:
      return { active: null, sellerType: null, ecological: null, hasProducts: null };
  }
}

export function AdminProducersPanel({
  initialProducerId = null,
}: {
  initialProducerId?: string | null;
}) {
  useLanguage();
  const [query, setQuery] = useState("");
  const [quickFilter, setQuickFilter] =
    useState<AdminProducerQuickFilter>("all");
  const [includeExamples, setIncludeExamples] = useState(false);
  const [limit, setLimit] = useState<number>(25);
  const [applied, setApplied] = useState({
    query: "",
    filter: "all" as AdminProducerQuickFilter,
    includeExamples: false,
    limit: 25,
    offset: 0,
  });
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminProducerV2Page | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(initialProducerId);

  useEffect(() => {
    setSelectedId(initialProducerId);
  }, [initialProducerId]);

  useEffect(() => {
    if (selectedId) return;
    let active = true;
    setLoading(true);
    setError("");
    const mapped = quickFilterToRpc(applied.filter);
    void fetchAdminProducersV2({
      query: applied.query,
      active: mapped.active,
      sellerType: mapped.sellerType,
      ecological: mapped.ecological,
      hasProducts: mapped.hasProducts,
      includeExamples: applied.includeExamples,
      limit: applied.limit,
      offset: applied.offset,
    })
      .then((result) => {
        if (active) setPage(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPage(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudieron cargar los productores.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, revision, selectedId]);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setApplied((prev) => ({
      ...prev,
      query: query.trim(),
      limit,
      offset: 0,
    }));
  }

  function selectQuickFilter(next: AdminProducerQuickFilter) {
    setQuickFilter(next);
    setNotice("");
    setApplied((prev) => ({ ...prev, filter: next, offset: 0 }));
  }

  function toggleExamples() {
    setIncludeExamples((prev) => {
      const next = !prev;
      setApplied((curr) => ({ ...curr, includeExamples: next, offset: 0 }));
      return next;
    });
  }

  function resetFilters() {
    setQuery("");
    setQuickFilter("all");
    setIncludeExamples(false);
    setLimit(25);
    setNotice("");
    setApplied({
      query: "",
      filter: "all",
      includeExamples: false,
      limit: 25,
      offset: 0,
    });
  }

  function goToOffset(nextOffset: number) {
    setApplied((prev) => ({ ...prev, offset: nextOffset }));
  }

  if (selectedId) {
    return (
      <>
        {notice && (
          <div className="admin-alert info" role="status">
            <span>{notice}</span>
          </div>
        )}
        <AdminProducerProfileView
          producerId={selectedId}
          onBack={() => setSelectedId(null)}
          onStatusChanged={(msg) => {
            setNotice(msg);
            setRevision((n) => n + 1);
          }}
        />
      </>
    );
  }

  const currentPageNumber = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page
    ? Math.max(1, Math.ceil(page.total / applied.limit))
    : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Productores")}</h1>
          <p>
            {t(
              "Directorio paginado con actividad comercial, ventas completadas y valoraciones reales.",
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
            onClick={toggleExamples}
          >
            {includeExamples
              ? t("Incluyendo ejemplos")
              : t("Sin productores de ejemplo")}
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

      <section className="admin-panel" aria-label={t("Filtros de productores")}>
        <div
          className="admin-filter-chips"
          role="group"
          aria-label={t("Filtros rápidos de productores")}
        >
          {quickFilters.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={
                quickFilter === key
                  ? "admin-seg-btn active"
                  : "admin-seg-btn admin-chip-idle"
              }
              aria-pressed={quickFilter === key}
              onClick={() => selectQuickFilter(key)}
            >
              {t(label)}
            </button>
          ))}
        </div>

        <form className="admin-producers-search" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por nombre o localidad")}
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t("Ej. Huerta, Donostia, Irun…")}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Por página")}
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            >
              {pageSizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
          <div className="admin-filter-actions">
            <button type="submit" className="primary" disabled={loading}>
              {t("Buscar")}
            </button>
            <button
              type="button"
              className="admin-page-btn"
              disabled={loading}
              onClick={resetFilters}
            >
              {t("Limpiar")}
            </button>
          </div>
        </form>
      </section>

      {page && page.detected_examples > 0 && (
        <div className="admin-examples-note" role="status">
          {includeExamples
            ? `${t("Mostrando también productores de ejemplo")}: ${page.detected_examples}.`
            : `${t("Excluidos del listado y métricas")}: ${page.detected_examples} ${t("productor de ejemplo")}.`}
        </div>
      )}

      {notice && (
        <div className="admin-alert info" role="status">
          <span>{notice}</span>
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

      {!loading && page && (
        <>
          {page.items.length === 0 ? (
            <div className="admin-panel">
              <p>{t("No hay productores para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-producers">
                  <thead>
                    <tr>
                      <th>{t("Productor")}</th>
                      <th>{t("Tipo")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Productos")}</th>
                      <th>{t("Pedidos")}</th>
                      <th>{t("Ventas")}</th>
                      <th>{t("Valoración")}</th>
                      <th>{t("Registro")}</th>
                      <th>{t("Ficha")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong lang="" translate="no">
                            {item.name}
                          </strong>
                          <div className="admin-card-detail" lang="" translate="no">
                            {[
                              item.location,
                              item.ecological ? t("Ecológico") : "",
                              item.is_example ? t("Ejemplo") : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </div>
                        </td>
                        <td>
                          {item.seller_type
                            ? t(
                                sellerTypeLabels[item.seller_type] ??
                                  item.seller_type,
                              )
                            : t("Sin especificar")}
                        </td>
                        <td>
                          <span
                            className={
                              item.active
                                ? "admin-status-text on"
                                : "admin-status-text off"
                            }
                          >
                            {item.active ? t("Activo") : t("Pausado")}
                          </span>
                          {item.application_status && (
                            <div className="admin-card-detail">
                              {t(
                                appStatusLabels[item.application_status] ??
                                  item.application_status,
                              )}
                            </div>
                          )}
                        </td>
                        <td className="admin-tabular">
                          {item.products_active} / {item.products_total}
                        </td>
                        <td className="admin-tabular">
                          {item.orders_total}
                          {item.orders_pending > 0 && (
                            <div className="admin-card-detail">
                              {`${item.orders_pending} ${t("pend.")}`}
                            </div>
                          )}
                        </td>
                        <td className="admin-tabular">
                          {item.gross_cents !== null
                            ? formatEuroCents(item.gross_cents)
                            : "—"}
                        </td>
                        <td className="admin-tabular">
                          {item.rating_avg !== null && item.rating_count > 0
                            ? `${item.rating_avg.toFixed(1)} (${item.rating_count})`
                            : "—"}
                        </td>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateTime(item.created_at)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="admin-page-btn"
                            onClick={() => {
                              setNotice("");
                              setSelectedId(item.id);
                            }}
                          >
                            {t("Ver ficha")}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-audit-cards">
                {page.items.map((item) => (
                  <article className="admin-audit-card" key={item.id}>
                    <div className="admin-audit-card-head">
                      <strong lang="" translate="no">
                        {item.name}
                      </strong>
                      <span
                        className={
                          item.active
                            ? "admin-status-text on"
                            : "admin-status-text off"
                        }
                      >
                        {item.active ? t("Activo") : t("Pausado")}
                      </span>
                    </div>
                    <div className="admin-card-detail" lang="" translate="no">
                      {[
                        item.location,
                        item.seller_type
                          ? t(
                              sellerTypeLabels[item.seller_type] ??
                                item.seller_type,
                            )
                          : t("Sin especificar"),
                        item.application_status
                          ? t(
                              appStatusLabels[item.application_status] ??
                                item.application_status,
                            )
                          : "",
                        item.ecological ? t("Ecológico") : "",
                        item.is_example ? t("Ejemplo") : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {[
                        `${t("Productos")}: ${item.products_active}/${item.products_total}`,
                        `${t("Pedidos")}: ${item.orders_total}`,
                        item.gross_cents !== null
                          ? formatEuroCents(item.gross_cents)
                          : "",
                        item.rating_avg !== null && item.rating_count > 0
                          ? `${item.rating_avg.toFixed(1)}★ (${item.rating_count})`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {formatDateTime(item.created_at)}
                    </div>
                    <div>
                      <button
                        type="button"
                        className="admin-page-btn"
                        onClick={() => {
                          setNotice("");
                          setSelectedId(item.id);
                        }}
                      >
                        {t("Ver ficha")}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}

          <div className="admin-pagination">
            <span className="admin-tabular">
              {`${t("Total")}: ${page.total} · ${t("Página")} ${currentPageNumber} / ${totalPages}`}
            </span>
            <div className="admin-pagination-controls">
              <button
                type="button"
                className="admin-page-btn"
                disabled={loading || applied.offset === 0}
                onClick={() =>
                  goToOffset(Math.max(0, applied.offset - applied.limit))
                }
              >
                {t("Anterior")}
              </button>
              <button
                type="button"
                className="admin-page-btn"
                disabled={loading || !page.has_more}
                onClick={() => goToOffset(applied.offset + applied.limit)}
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
