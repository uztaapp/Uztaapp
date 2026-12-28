import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminCustomerDetail,
  fetchAdminCustomers,
  formatDateOnly,
  formatDateTime,
  formatEuroCents,
  formatShortId,
  formatTimeRange,
  type AdminCustomerActivityFilter,
  type AdminCustomerDetail,
  type AdminCustomerPage,
  type AdminCustomerSort,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;

type PeriodFilter = "all" | "7" | "30" | "90";

const activityFilters: { key: AdminCustomerActivityFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "with_pending", label: "Con pendientes" },
  { key: "completed", label: "Con completados" },
  { key: "cancelled", label: "Con cancelados" },
];

function paymentLabel(pref: string | null): string {
  if (pref === "EUSKO") return "Eusko";
  if (pref === "EUR") return "EUR";
  return t("Sin especificar");
}

function AdminCustomerDetailView({
  customerId,
  includeExamples,
  onBack,
}: {
  customerId: string;
  includeExamples: boolean;
  onBack: () => void;
}) {
  useLanguage();
  const [detail, setDetail] = useState<AdminCustomerDetail | null>(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const limit = 25;

  useEffect(() => {
    setOffset(0);
  }, [customerId, includeExamples]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminCustomerDetail(customerId, {
      includeExamples,
      limit,
      offset,
    })
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setDetail(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar la ficha del cliente.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [customerId, includeExamples, offset]);

  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = detail ? Math.max(1, Math.ceil(detail.total / limit)) : 1;

  return (
    <div className="admin-profile-view">
      <div className="admin-profile-topbar">
        <button
          type="button"
          className="admin-page-btn admin-action-link"
          onClick={onBack}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t("Volver a clientes")}</span>
        </button>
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

      {!loading && detail && (
        <>
          <header className="admin-panel admin-profile-header">
            <div className="admin-profile-title-block">
              <div className="admin-profile-heading">
                <h1>{detail.buyer_name || t("Comprador")}</h1>
                <span className="admin-tag legacy admin-mono">
                  {detail.buyer_ref}
                </span>
              </div>
              <p className="admin-profile-meta admin-tabular">
                {detail.summary.first_order_at && detail.summary.last_order_at
                  ? [
                      `${t("Primera compra")}: ${formatDateOnly(detail.summary.first_order_at)}`,
                      `${t("Última actividad")}: ${formatDateTime(detail.summary.last_order_at)}`,
                    ].join(" · ")
                  : t("Sin pedidos registrados para el filtro actual.")}
              </p>
            </div>
          </header>

          <div className="admin-alert info" role="note">
            <span>
              {t(
                "Ficha de solo lectura y privacidad minimizada. No se muestran correos, direcciones, contraseñas ni tokens, ni existen acciones de edición, bloqueo o borrado.",
              )}
            </span>
          </div>

          <section
            className="admin-kpi-strip"
            aria-label={t("Resumen de actividad del cliente")}
          >
            <div className="admin-kpi">
              <span className="admin-kpi-label">{t("Pedidos totales")}</span>
              <span className="admin-kpi-value admin-tabular">
                {detail.summary.orders_total}
              </span>
              <span className="admin-kpi-meta admin-tabular">
                {[
                  `${detail.summary.orders_pending} ${t("pendientes")}`,
                  `${detail.summary.orders_completed} ${t("completados")}`,
                  `${detail.summary.orders_cancelled} ${t("cancelados")}`,
                ].join(" · ")}
              </span>
            </div>
            <div className="admin-kpi">
              <span className="admin-kpi-label">
                {t("Importe histórico completado")}
              </span>
              <span className="admin-kpi-value admin-tabular">
                {formatEuroCents(detail.summary.completed_gross_cents)}
              </span>
              <span className="admin-kpi-meta">
                {t("Excluye ventas anuladas")}
              </span>
            </div>
            <div className="admin-kpi">
              <span className="admin-kpi-label">
                {t("Preferencia EUR / Eusko")}
              </span>
              <span className="admin-kpi-value admin-tabular">
                {`${detail.summary.preferred_eur} / ${detail.summary.preferred_eusko}`}
              </span>
              <span className="admin-kpi-meta admin-tabular">
                {`${detail.summary.preferred_none} ${t("sin especificar")}`}
              </span>
            </div>
            <div className="admin-kpi">
              <span className="admin-kpi-label">{t("Perfil público")}</span>
              <span
                className={
                  detail.profile_available
                    ? "admin-kpi-value"
                    : "admin-kpi-value unavailable"
                }
              >
                {detail.profile_available ? t("Disponible") : t("No disponible")}
              </span>
              <span className="admin-kpi-meta admin-tabular">
                {detail.profile_created_at
                  ? `${t("Alta")}: ${formatDateOnly(detail.profile_created_at)}`
                  : t("Sin fila en uzta_profiles")}
              </span>
            </div>
          </section>

          <section className="admin-panel">
            <h2>{t("Historial de pedidos")}</h2>
            {detail.orders.length === 0 ? (
              <p className="admin-chart-empty">
                {t("No hay pedidos para este cliente con el filtro actual.")}
              </p>
            ) : (
              <>
                <div className="admin-table-wrap">
                  <table className="admin-table admin-table-wide">
                    <thead>
                      <tr>
                        <th>{t("Ref. pedido")}</th>
                        <th>{t("Fecha")}</th>
                        <th>{t("Productor")}</th>
                        <th>{t("Líneas")}</th>
                        <th>{t("Importe")}</th>
                        <th>{t("Estado")}</th>
                        <th>{t("Recogida")}</th>
                        <th>{t("Pago")}</th>
                        <th>{t("Detalle")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.orders.map((ord) => (
                        <tr key={ord.id}>
                          <td className="admin-mono">
                            {formatShortId(ord.id)}
                            {ord.is_example && (
                              <div className="admin-card-detail">
                                {t("Ejemplo")}
                              </div>
                            )}
                          </td>
                          <td
                            className="admin-tabular"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {formatDateTime(ord.created_at)}
                          </td>
                          <td>
                            <Link
                              to="/admin"
                              search={{
                                seccion: "productores",
                                productor: ord.producer_id,
                              }}
                              className="admin-inline-link"
                            >
                              {ord.producer_name}
                            </Link>
                          </td>
                          <td className="admin-tabular">{ord.items_count}</td>
                          <td className="admin-tabular">
                            {formatEuroCents(ord.total_cents)}
                          </td>
                          <td>
                            <span
                              className={
                                ord.status === "Completado"
                                  ? "admin-status-text on"
                                  : ord.status === "Cancelado"
                                    ? "admin-status-text off"
                                    : "admin-severity warn"
                              }
                            >
                              {ord.status}
                            </span>
                            {ord.pickup_overdue && (
                              <div className="admin-card-detail">
                                {t("Pendiente de seguimiento")}
                              </div>
                            )}
                          </td>
                          <td
                            className="admin-tabular"
                            style={{ whiteSpace: "nowrap" }}
                          >
                            {formatDateOnly(ord.pickup_starts_at)}
                            <div className="admin-card-detail">
                              {formatTimeRange(
                                ord.pickup_starts_at,
                                ord.pickup_ends_at,
                              )}
                            </div>
                          </td>
                          <td>{paymentLabel(ord.payment_preference)}</td>
                          <td>
                            <Link
                              to="/admin"
                              search={{ seccion: "pedidos", pedido: ord.id }}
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
                  {detail.orders.map((ord) => (
                    <article className="admin-audit-card" key={ord.id}>
                      <div className="admin-audit-card-head">
                        <span className="admin-mono">
                          {formatShortId(ord.id)}
                        </span>
                        <span
                          className={
                            ord.status === "Completado"
                              ? "admin-status-text on"
                              : ord.status === "Cancelado"
                                ? "admin-status-text off"
                                : "admin-severity warn"
                          }
                        >
                          {ord.status}
                        </span>
                      </div>
                      <div className="admin-card-detail">
                        {`${ord.producer_name} · ${formatDateTime(ord.created_at)}`}
                      </div>
                      <div className="admin-card-detail admin-tabular">
                        {[
                          formatEuroCents(ord.total_cents),
                          `${ord.items_count} ${t("lín.")}`,
                          paymentLabel(ord.payment_preference),
                        ].join(" · ")}
                      </div>
                      <div>
                        <Link
                          to="/admin"
                          search={{ seccion: "pedidos", pedido: ord.id }}
                          className="admin-page-btn"
                        >
                          {t("Ver pedido")}
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="admin-pagination">
                  <span className="admin-tabular">
                    {`${t("Total")}: ${detail.total} · ${t("Página")} ${currentPage} / ${totalPages}`}
                  </span>
                  <div className="admin-pagination-controls">
                    <button
                      type="button"
                      className="admin-page-btn"
                      disabled={loading || offset === 0}
                      onClick={() => setOffset((v) => Math.max(0, v - limit))}
                    >
                      {t("Anterior")}
                    </button>
                    <button
                      type="button"
                      className="admin-page-btn"
                      disabled={loading || !detail.has_more}
                      onClick={() => setOffset((v) => v + limit)}
                    >
                      {t("Siguiente")}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  );
}

export function AdminCustomersPanel({
  initialCustomerId = null,
}: {
  initialCustomerId?: string | null;
}) {
  useLanguage();
  const [query, setQuery] = useState("");
  const [activity, setActivity] = useState<AdminCustomerActivityFilter>("all");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [sort, setSort] = useState<AdminCustomerSort>("recent");
  const [includeExamples, setIncludeExamples] = useState(false);
  const [limit, setLimit] = useState<number>(25);

  const [applied, setApplied] = useState({
    query: "",
    activity: "all" as AdminCustomerActivityFilter,
    period: "all" as PeriodFilter,
    sort: "recent" as AdminCustomerSort,
    includeExamples: false,
    limit: 25,
    offset: 0,
  });

  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminCustomerPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(initialCustomerId);

  useEffect(() => {
    setSelectedId(initialCustomerId);
  }, [initialCustomerId]);

  useEffect(() => {
    if (selectedId) return;
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminCustomers({
      query: applied.query,
      activity: applied.activity === "all" ? null : applied.activity,
      periodDays:
        applied.period === "all"
          ? null
          : (Number(applied.period) as 7 | 30 | 90),
      sort: applied.sort,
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
            : "No se pudieron cargar los clientes.",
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
    setApplied((prev) => ({
      ...prev,
      query: query.trim(),
      period,
      sort,
      limit,
      offset: 0,
    }));
  }

  function resetFilters() {
    setQuery("");
    setActivity("all");
    setPeriod("all");
    setSort("recent");
    setIncludeExamples(false);
    setLimit(25);
    setApplied({
      query: "",
      activity: "all",
      period: "all",
      sort: "recent",
      includeExamples: false,
      limit: 25,
      offset: 0,
    });
  }

  if (selectedId) {
    return (
      <AdminCustomerDetailView
        customerId={selectedId}
        includeExamples={includeExamples}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  const currentPage = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page ? Math.max(1, Math.ceil(page.total / applied.limit)) : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Clientes")}</h1>
          <p>
            {t(
              "Directorio de compradores en modo consulta basado en pedidos reales y perfiles públicos. Sin correos ni datos privados.",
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

      <section className="admin-panel" aria-label={t("Filtros de clientes")}>
        <div
          className="admin-filter-chips"
          role="group"
          aria-label={t("Actividad del cliente")}
        >
          {activityFilters.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={
                activity === key
                  ? "admin-seg-btn active"
                  : "admin-seg-btn admin-chip-idle"
              }
              aria-pressed={activity === key}
              onClick={() => {
                setActivity(key);
                setApplied((prev) => ({ ...prev, activity: key, offset: 0 }));
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>

        <form className="admin-block4-filters" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por nombre o referencia")}
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t("Ej. nombre visible o referencia…")}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Periodo")}
            <select
              value={period}
              onChange={(e) => {
                const next = e.target.value as PeriodFilter;
                setPeriod(next);
                setApplied((prev) => ({ ...prev, period: next, offset: 0 }));
              }}
            >
              <option value="all">{t("Todo el historial")}</option>
              <option value="7">{t("Últimos 7 días")}</option>
              <option value="30">{t("Últimos 30 días")}</option>
              <option value="90">{t("Últimos 90 días")}</option>
            </select>
          </label>
          <label className="admin-field">
            {t("Ordenar por")}
            <select
              value={sort}
              onChange={(e) => {
                const next = e.target.value as AdminCustomerSort;
                setSort(next);
                setApplied((prev) => ({ ...prev, sort: next, offset: 0 }));
              }}
            >
              <option value="recent">{t("Última actividad")}</option>
              <option value="orders">{t("Más pedidos")}</option>
              <option value="amount">{t("Mayor importe")}</option>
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

      {page && page.detected_example_orders > 0 && (
        <div className="admin-examples-note" role="status">
          {includeExamples
            ? `${t("Incluyendo pedidos de ejemplo en el agregado")}: ${page.detected_example_orders}.`
            : `${t("Excluidos del agregado")}: ${page.detected_example_orders} ${t("pedido(s) de ejemplo")}.`}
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
              <p>{t("No hay clientes para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-wide">
                  <thead>
                    <tr>
                      <th>{t("Comprador")}</th>
                      <th>{t("Pedidos")}</th>
                      <th>{t("Pendientes")}</th>
                      <th>{t("Completados")}</th>
                      <th>{t("Cancelados")}</th>
                      <th>{t("Importe completado")}</th>
                      <th>{t("Primer pedido")}</th>
                      <th>{t("Último pedido")}</th>
                      <th>{t("Detalle")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.buyer_name || t("Comprador")}</strong>
                          <div className="admin-card-detail admin-mono">
                            {item.buyer_ref}
                          </div>
                        </td>
                        <td className="admin-tabular">{item.orders_total}</td>
                        <td className="admin-tabular">{item.orders_pending}</td>
                        <td className="admin-tabular">
                          {item.orders_completed}
                        </td>
                        <td className="admin-tabular">
                          {item.orders_cancelled}
                        </td>
                        <td className="admin-tabular">
                          {formatEuroCents(item.completed_gross_cents)}
                        </td>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateOnly(item.first_order_at)}
                        </td>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateTime(item.last_order_at)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="admin-page-btn"
                            onClick={() => setSelectedId(item.id)}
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
                      <strong>{item.buyer_name || t("Comprador")}</strong>
                      <span className="admin-tabular">
                        {formatEuroCents(item.completed_gross_cents)}
                      </span>
                    </div>
                    <div className="admin-card-detail admin-mono">
                      {item.buyer_ref}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {[
                        `${item.orders_total} ${t("ped.")}`,
                        `${item.orders_pending} ${t("pend.")}`,
                        `${item.orders_completed} ${t("comp.")}`,
                        `${item.orders_cancelled} ${t("canc.")}`,
                      ].join(" · ")}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {`${t("Último")}: ${formatDateTime(item.last_order_at)}`}
                    </div>
                    <div>
                      <button
                        type="button"
                        className="admin-page-btn"
                        onClick={() => setSelectedId(item.id)}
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
