import { Link } from "@tanstack/react-router";
import { AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminPickups,
  fetchAdminProducerOptions,
  formatDateOnly,
  formatEuroCents,
  formatShortId,
  formatTimeRange,
  type AdminPickupGroup,
  type AdminPickupPage,
  type AdminProducerOption,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;

const groupTabs: { key: AdminPickupGroup; label: string }[] = [
  { key: "today", label: "Hoy" },
  { key: "next_7d", label: "Próximos 7 días" },
  { key: "overdue", label: "Pendientes vencidas" },
  { key: "completed", label: "Completadas" },
  { key: "cancelled", label: "Canceladas" },
];

export function AdminPickupsPanel({
  initialProducerId = null,
}: {
  initialProducerId?: string | null;
}) {
  useLanguage();
  const [group, setGroup] = useState<AdminPickupGroup>("today");
  const [query, setQuery] = useState("");
  const [producerId, setProducerId] = useState(initialProducerId ?? "");
  const [includeExamples, setIncludeExamples] = useState(false);
  const [limit, setLimit] = useState<number>(25);

  const [applied, setApplied] = useState({
    group: "today" as AdminPickupGroup,
    query: "",
    producerId: initialProducerId ?? "",
    includeExamples: false,
    limit: 25,
    offset: 0,
  });

  const [producerOptions, setProducerOptions] = useState<AdminProducerOption[]>(
    [],
  );
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminPickupPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const nextProducer = initialProducerId ?? "";
    setProducerId(nextProducer);
    setApplied((prev) => ({ ...prev, producerId: nextProducer, offset: 0 }));
  }, [initialProducerId]);

  useEffect(() => {
    let active = true;
    void fetchAdminProducerOptions(includeExamples)
      .then((opts) => {
        if (active) setProducerOptions(opts);
      })
      .catch(() => {
        if (active) setProducerOptions([]);
      });
    return () => {
      active = false;
    };
  }, [includeExamples]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminPickups({
      group: applied.group,
      producerId: applied.producerId || null,
      query: applied.query,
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
            : "No se pudieron cargar las recogidas.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, revision]);

  function selectGroup(next: AdminPickupGroup) {
    setGroup(next);
    setApplied((prev) => ({ ...prev, group: next, offset: 0 }));
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied((prev) => ({
      ...prev,
      query: query.trim(),
      producerId,
      limit,
      offset: 0,
    }));
  }

  function resetFilters() {
    setQuery("");
    setProducerId("");
    setIncludeExamples(false);
    setLimit(25);
    setApplied({
      group,
      query: "",
      producerId: "",
      includeExamples: false,
      limit: 25,
      offset: 0,
    });
  }

  const currentPage = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page ? Math.max(1, Math.ceil(page.total / applied.limit)) : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Recogidas")}</h1>
          <p>
            {t(
              "Agenda operativa en horario Europe/Madrid basada únicamente en los estados reales de los pedidos.",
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

      <div
        className="admin-subnav"
        role="tablist"
        aria-label={t("Agrupación de recogidas")}
      >
        {groupTabs.map(({ key, label }) => {
          const count = page?.counts[key];
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={group === key}
              className={
                group === key ? "admin-subnav-link active" : "admin-subnav-link"
              }
              onClick={() => selectGroup(key)}
            >
              <span>{t(label)}</span>
              {typeof count === "number" && (
                <span className="admin-tab-count admin-tabular"> ({count})</span>
              )}
            </button>
          );
        })}
      </div>

      {group === "overdue" && (
        <div className="admin-alert" role="note">
          <ShieldAlert size={18} aria-hidden="true" />
          <span>
            {t(
              "Los pedidos con horario vencido permanecen en estado Pendiente para seguimiento manual. UZTA no los marca como completados ni cancelados automáticamente.",
            )}
          </span>
        </div>
      )}

      <section className="admin-panel" aria-label={t("Filtros de recogidas")}>
        <form className="admin-block3-filters pickups" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por referencia o productor")}
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t("Ej. prefijo UUID o Huerta…")}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Productor")}
            <select
              value={producerId}
              onChange={(e) => {
                const next = e.target.value;
                setProducerId(next);
                setApplied((prev) => ({ ...prev, producerId: next, offset: 0 }));
              }}
            >
              <option value="">{t("Todos los productores")}</option>
              {producerOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>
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
              <p>{t("No hay recogidas en esta agrupación para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-wide">
                  <thead>
                    <tr>
                      <th>{t("Fecha")}</th>
                      <th>{t("Horario")}</th>
                      <th>{t("Productor")}</th>
                      <th>{t("Comprador")}</th>
                      <th>{t("Pedido (ref. visual)")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Lugar")}</th>
                      <th>{t("Detalle")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((pk) => (
                      <tr key={pk.order_id}>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateOnly(pk.pickup_starts_at, page.timezone)}
                        </td>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatTimeRange(
                            pk.pickup_starts_at,
                            pk.pickup_ends_at,
                            page.timezone,
                          )}
                        </td>
                        <td>
                          <Link
                            to="/admin"
                            search={{
                              seccion: "productores",
                              productor: pk.producer_id,
                            }}
                            className="admin-inline-link"
                          >
                            {pk.producer_name}
                          </Link>
                        </td>
                        <td>
                          {pk.buyer_name || t("Comprador")}
                          <div className="admin-card-detail admin-mono">
                            {pk.buyer_ref}
                          </div>
                        </td>
                        <td className="admin-mono" title={pk.order_id}>
                          {formatShortId(pk.order_id)}
                          <div className="admin-card-detail admin-tabular">
                            {formatEuroCents(pk.total_cents)}
                          </div>
                        </td>
                        <td>
                          <span
                            className={
                              pk.status === "Completado"
                                ? "admin-status-text on"
                                : pk.status === "Cancelado"
                                  ? "admin-status-text off"
                                  : "admin-severity warn"
                            }
                          >
                            {pk.status}
                          </span>
                          {pk.pickup_overdue && (
                            <div className="admin-card-detail">
                              {t("Pendiente de seguimiento")}
                            </div>
                          )}
                        </td>
                        <td lang="" translate="no">
                          {pk.pickup_place}
                        </td>
                        <td>
                          <Link
                            to="/admin"
                            search={{ seccion: "pedidos", pedido: pk.order_id }}
                            className="admin-page-btn"
                          >
                            {t("Ver pedido")}
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-audit-cards">
                {page.items.map((pk) => (
                  <article className="admin-audit-card" key={pk.order_id}>
                    <div className="admin-audit-card-head">
                      <strong className="admin-tabular">
                        {`${formatDateOnly(pk.pickup_starts_at, page.timezone)} · ${formatTimeRange(pk.pickup_starts_at, pk.pickup_ends_at, page.timezone)}`}
                      </strong>
                      <span
                        className={
                          pk.status === "Completado"
                            ? "admin-status-text on"
                            : pk.status === "Cancelado"
                              ? "admin-status-text off"
                              : "admin-severity warn"
                        }
                      >
                        {pk.status}
                      </span>
                    </div>
                    <div className="admin-card-detail">
                      {`${pk.producer_name} · ${pk.buyer_name || t("Comprador")} (${pk.buyer_ref})`}
                    </div>
                    <div className="admin-card-detail">
                      {`${pk.pickup_place} · ${formatShortId(pk.order_id)} · ${formatEuroCents(pk.total_cents)}`}
                    </div>
                    {pk.pickup_overdue && (
                      <div className="admin-card-detail">
                        {t("Pendiente de seguimiento (horario vencido)")}
                      </div>
                    )}
                    <div>
                      <Link
                        to="/admin"
                        search={{ seccion: "pedidos", pedido: pk.order_id }}
                        className="admin-page-btn"
                      >
                        {t("Ver pedido")}
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </>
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
