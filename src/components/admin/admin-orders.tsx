import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminOrderDetail,
  fetchAdminOrders,
  fetchAdminProducerOptions,
  formatDateOnly,
  formatDateTime,
  formatEuroCents,
  formatShortId,
  formatTimeRange,
  type AdminOrderDetail,
  type AdminOrderPage,
  type AdminProducerOption,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;

type OrderStatusFilter = "all" | "Pendiente" | "Completado" | "Cancelado";
type PaymentFilter = "all" | "EUR" | "EUSKO" | "NONE";
type PeriodFilter = "all" | "7" | "30" | "90";

const statusFilters: { key: OrderStatusFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "Pendiente", label: "Pendientes" },
  { key: "Completado", label: "Completados" },
  { key: "Cancelado", label: "Cancelados" },
];

const cancelledByLabels: Record<string, string> = {
  buyer: "Comprador",
  producer: "Productor",
  other: "Sistema / otro",
};

function paymentLabel(pref: string | null): string {
  if (pref === "EUSKO") return "Eusko";
  if (pref === "EUR") return "EUR";
  return t("Sin especificar");
}

function AdminOrderDetailView({
  orderId,
  onBack,
}: {
  orderId: string;
  onBack: () => void;
}) {
  useLanguage();
  const [detail, setDetail] = useState<AdminOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminOrderDetail(orderId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setDetail(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar el detalle del pedido.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  return (
    <div className="admin-profile-view">
      <div className="admin-profile-topbar">
        <button
          type="button"
          className="admin-page-btn admin-action-link"
          onClick={onBack}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t("Volver a pedidos")}</span>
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
                <h1>{`${t("Pedido")} ${formatShortId(detail.id)}`}</h1>
                <span
                  className={
                    detail.status === "Completado"
                      ? "admin-status-text on"
                      : detail.status === "Cancelado"
                        ? "admin-status-text off"
                        : "admin-severity warn"
                  }
                >
                  {detail.status}
                  {detail.pickup_overdue
                    ? ` · ${t("Pendiente de seguimiento (horario vencido)")}`
                    : ""}
                </span>
              </div>
              <p className="admin-profile-meta admin-tabular">
                {[
                  `${t("Referencia visual del UUID")}: ${detail.id}`,
                  `${t("Creado")}: ${formatDateTime(detail.created_at)}`,
                  formatEuroCents(detail.total_cents),
                ].join(" · ")}
              </p>
            </div>
            <div className="admin-header-controls">
              <Link
                to="/admin"
                search={{ seccion: "productores", productor: detail.producer_id }}
                className="admin-page-btn"
              >
                {t("Ver productor")}
              </Link>
              <Link
                to="/admin"
                search={{ seccion: "recogidas", productor: detail.producer_id }}
                className="admin-page-btn"
              >
                {t("Recogidas del productor")}
              </Link>
            </div>
          </header>

          <div className="admin-alert info" role="note">
            <span>
              {t(
                "Ficha de solo lectura. No se modifican estados, cancelaciones, importes ni líneas históricas.",
              )}
            </span>
          </div>

          <section className="admin-panel">
            <h2>{t("Datos del pedido")}</h2>
            <dl className="admin-detail-grid admin-profile-dl">
              <div>
                <dt>{t("Productor")}</dt>
                <dd lang="" translate="no">
                  <Link
                    to="/admin"
                    search={{ seccion: "productores", productor: detail.producer_id }}
                    className="admin-inline-link"
                  >
                    {detail.producer_name}
                  </Link>
                </dd>
              </div>
              <div>
                <dt>{t("Comprador (sin correo)")}</dt>
                <dd>
                  {detail.buyer_name || t("Comprador")}
                  <div className="admin-card-detail admin-mono">
                    {detail.buyer_ref}
                  </div>
                </dd>
              </div>
              <div>
                <dt>{t("Fecha y ventana de recogida")}</dt>
                <dd className="admin-tabular">
                  {formatDateOnly(detail.pickup_starts_at)} ·{" "}
                  {formatTimeRange(detail.pickup_starts_at, detail.pickup_ends_at)}
                </dd>
              </div>
              <div>
                <dt>{t("Lugar de recogida")}</dt>
                <dd lang="" translate="no">
                  {detail.pickup_place}
                </dd>
              </div>
              <div>
                <dt>{t("Preferencia de pago")}</dt>
                <dd>
                  {paymentLabel(detail.payment_preference)}
                  {(detail.eusko_notes_accepted || detail.eusko_digital_accepted) && (
                    <div className="admin-card-detail">
                      {[
                        detail.eusko_notes_accepted ? t("Billetes Eusko") : "",
                        detail.eusko_digital_accepted ? t("Eusko digital") : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("Importe total")}</dt>
                <dd className="admin-tabular">
                  <strong>{formatEuroCents(detail.total_cents)}</strong>
                </dd>
              </div>
              {detail.status === "Cancelado" && (
                <>
                  <div>
                    <dt>{t("Fecha de cancelación")}</dt>
                    <dd className="admin-tabular">
                      {detail.cancelled_at
                        ? formatDateTime(detail.cancelled_at)
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Cancelado por")}</dt>
                    <dd>
                      {detail.cancelled_by_role
                        ? t(
                            cancelledByLabels[detail.cancelled_by_role] ??
                              detail.cancelled_by_role,
                          )
                        : "—"}
                    </dd>
                  </div>
                </>
              )}
            </dl>
          </section>

          <section className="admin-panel">
            <h2>{t("Líneas históricas del pedido")}</h2>
            <p className="admin-chart-sub">
              {t(
                "Precios y unidades capturados al realizar la reserva (uzta_order_items).",
              )}
            </p>
            {detail.items.length === 0 ? (
              <p className="admin-chart-empty">
                {t("No hay líneas registradas para este pedido.")}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Producto")}</th>
                      <th>{t("Cantidad")}</th>
                      <th>{t("Precio histórico")}</th>
                      <th>{t("Subtotal")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.items.map((line) => (
                      <tr key={line.product_id}>
                        <td>
                          <Link
                            to="/admin"
                            search={{ seccion: "productos", producto: line.product_id }}
                            className="admin-inline-link"
                          >
                            {line.product_name}
                          </Link>
                          <div className="admin-card-detail">{line.unit}</div>
                        </td>
                        <td className="admin-tabular">{line.quantity}</td>
                        <td className="admin-tabular">
                          {formatEuroCents(line.unit_price_cents)} / {line.unit}
                        </td>
                        <td className="admin-tabular">
                          <strong>{formatEuroCents(line.line_cents)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="admin-lower-grid">
            <section className="admin-panel">
              <h2>{t("Mensaje del comprador")}</h2>
              {detail.message ? (
                <p className="admin-profile-desc" style={{ borderTop: 0, paddingTop: 0 }}>
                  {detail.message}
                </p>
              ) : (
                <p className="admin-chart-empty">
                  {t("El comprador no dejó mensaje.")}
                </p>
              )}
            </section>
            <section className="admin-panel">
              <h2>{t("Respuesta del productor")}</h2>
              {detail.producer_reply ? (
                <p className="admin-profile-desc" style={{ borderTop: 0, paddingTop: 0 }}>
                  {detail.producer_reply}
                </p>
              ) : (
                <p className="admin-chart-empty">
                  {t("Sin respuesta registrada del productor.")}
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminOrdersPanel({
  initialProducerId = null,
  initialOrderId = null,
}: {
  initialProducerId?: string | null;
  initialOrderId?: string | null;
}) {
  useLanguage();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatusFilter>("all");
  const [producerId, setProducerId] = useState(initialProducerId ?? "");
  const [paymentPref, setPaymentPref] = useState<PaymentFilter>("all");
  const [period, setPeriod] = useState<PeriodFilter>("all");
  const [includeExamples, setIncludeExamples] = useState(false);
  const [limit, setLimit] = useState<number>(25);

  const [applied, setApplied] = useState({
    query: "",
    status: "all" as OrderStatusFilter,
    producerId: initialProducerId ?? "",
    paymentPref: "all" as PaymentFilter,
    period: "all" as PeriodFilter,
    includeExamples: false,
    limit: 25,
    offset: 0,
  });

  const [producerOptions, setProducerOptions] = useState<AdminProducerOption[]>(
    [],
  );
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminOrderPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(initialOrderId);

  useEffect(() => {
    setSelectedId(initialOrderId);
  }, [initialOrderId]);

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
    if (selectedId) return;
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminOrders({
      query: applied.query,
      status: applied.status === "all" ? null : applied.status,
      producerId: applied.producerId || null,
      paymentPreference:
        applied.paymentPref === "all" ? null : applied.paymentPref,
      periodDays:
        applied.period === "all"
          ? null
          : (Number(applied.period) as 7 | 30 | 90),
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
            : "No se pudieron cargar los pedidos.",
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
      producerId,
      paymentPref,
      period,
      limit,
      offset: 0,
    }));
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setProducerId("");
    setPaymentPref("all");
    setPeriod("all");
    setIncludeExamples(false);
    setLimit(25);
    setApplied({
      query: "",
      status: "all",
      producerId: "",
      paymentPref: "all",
      period: "all",
      includeExamples: false,
      limit: 25,
      offset: 0,
    });
  }

  if (selectedId) {
    return (
      <AdminOrderDetailView
        orderId={selectedId}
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
          <h1>{t("Pedidos")}</h1>
          <p>
            {t(
              "Listado global en modo consulta. La referencia corta corresponde a una vista visual del UUID.",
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

      <section className="admin-panel" aria-label={t("Filtros de pedidos")}>
        <div
          className="admin-filter-chips"
          role="group"
          aria-label={t("Estado del pedido")}
        >
          {statusFilters.map(({ key, label }) => (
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

        <form className="admin-block3-filters orders" onSubmit={submitFilters}>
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
            {t("Preferencia")}
            <select
              value={paymentPref}
              onChange={(e) => {
                const next = e.target.value as PaymentFilter;
                setPaymentPref(next);
                setApplied((prev) => ({ ...prev, paymentPref: next, offset: 0 }));
              }}
            >
              <option value="all">{t("Todas")}</option>
              <option value="EUR">EUR</option>
              <option value="EUSKO">Eusko</option>
              <option value="NONE">{t("Sin especificar")}</option>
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

      {page && page.detected_examples > 0 && (
        <div className="admin-examples-note" role="status">
          {includeExamples
            ? `${t("Mostrando también pedidos de ejemplo")}: ${page.detected_examples}.`
            : `${t("Excluidos del listado")}: ${page.detected_examples} ${t("pedido de ejemplo")}.`}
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
              <p>{t("No hay pedidos para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-wide">
                  <thead>
                    <tr>
                      <th>{t("Ref. visual")}</th>
                      <th>{t("Fecha")}</th>
                      <th>{t("Comprador")}</th>
                      <th>{t("Productor")}</th>
                      <th>{t("Productos")}</th>
                      <th>{t("Importe")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Recogida")}</th>
                      <th>{t("Pago")}</th>
                      <th>{t("Detalle")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((item) => (
                      <tr key={item.id}>
                        <td className="admin-mono" title={item.id}>
                          {formatShortId(item.id)}
                          {item.is_example && (
                            <div className="admin-card-detail">{t("Ejemplo")}</div>
                          )}
                        </td>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateTime(item.created_at)}
                        </td>
                        <td>
                          {item.buyer_name || t("Comprador")}
                          <div className="admin-card-detail admin-mono">
                            {item.buyer_ref}
                          </div>
                        </td>
                        <td>
                          <Link
                            to="/admin"
                            search={{
                              seccion: "productores",
                              productor: item.producer_id,
                            }}
                            className="admin-inline-link"
                          >
                            {item.producer_name}
                          </Link>
                        </td>
                        <td className="admin-tabular">{item.items_count}</td>
                        <td className="admin-tabular">
                          {formatEuroCents(item.total_cents)}
                        </td>
                        <td>
                          <span
                            className={
                              item.status === "Completado"
                                ? "admin-status-text on"
                                : item.status === "Cancelado"
                                  ? "admin-status-text off"
                                  : "admin-severity warn"
                            }
                          >
                            {item.status}
                          </span>
                          {item.pickup_overdue && (
                            <div className="admin-card-detail">
                              {t("Pendiente de seguimiento")}
                            </div>
                          )}
                        </td>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateOnly(item.pickup_starts_at)}
                          <div className="admin-card-detail">
                            {formatTimeRange(
                              item.pickup_starts_at,
                              item.pickup_ends_at,
                            )}
                          </div>
                        </td>
                        <td>{paymentLabel(item.payment_preference)}</td>
                        <td>
                          <button
                            type="button"
                            className="admin-page-btn"
                            onClick={() => setSelectedId(item.id)}
                          >
                            {t("Ver pedido")}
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
                      <span className="admin-mono" title={item.id}>
                        {formatShortId(item.id)}
                      </span>
                      <span
                        className={
                          item.status === "Completado"
                            ? "admin-status-text on"
                            : item.status === "Cancelado"
                              ? "admin-status-text off"
                              : "admin-severity warn"
                        }
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="admin-card-detail">
                      {`${item.producer_name} · ${item.buyer_name || t("Comprador")} (${item.buyer_ref})`}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {[
                        `${item.items_count} ${t("prod.")}`,
                        formatEuroCents(item.total_cents),
                        paymentLabel(item.payment_preference),
                      ].join(" · ")}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {`${t("Recogida")}: ${formatDateOnly(item.pickup_starts_at)} ${formatTimeRange(item.pickup_starts_at, item.pickup_ends_at)}`}
                      {item.pickup_overdue
                        ? ` · ${t("Pendiente de seguimiento")}`
                        : ""}
                    </div>
                    <div>
                      <button
                        type="button"
                        className="admin-page-btn"
                        onClick={() => setSelectedId(item.id)}
                      >
                        {t("Ver pedido")}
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
