import { AlertCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "../../design";
import {
  AdminRpcError,
  fetchAdminProducerDetail,
  fetchAdminProducers,
  formatDateTime,
  formatShortId,
  setAdminProducerActive,
  type AdminProducerDetail,
  type AdminProducerPage,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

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

export function AdminProducersPanel() {
  useLanguage();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all",
  );
  const [limit, setLimit] = useState<number>(25);
  const [offset, setOffset] = useState<number>(0);
  const [applied, setApplied] = useState<{
    query: string;
    active: boolean | null;
    limit: number;
    offset: number;
  }>({
    query: "",
    active: null,
    limit: 25,
    offset: 0,
  });
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminProducerPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminProducerDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminProducers(applied)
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
  }, [applied, revision]);

  useEffect(() => {
    if (!detailId) {
      setDetail(null);
      setDetailError("");
      return;
    }
    let active = true;
    setDetailLoading(true);
    setDetailError("");
    void fetchAdminProducerDetail(detailId)
      .then((result) => {
        if (active) setDetail(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setDetail(null);
        setDetailError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar la ficha del productor.",
        );
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [detailId, revision]);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setOffset(0);
    setApplied({
      query: query.trim(),
      active:
        statusFilter === "active"
          ? true
          : statusFilter === "inactive"
            ? false
            : null,
      limit,
      offset: 0,
    });
  }

  function resetFilters() {
    setQuery("");
    setStatusFilter("all");
    setLimit(25);
    setOffset(0);
    setNotice("");
    setApplied({ query: "", active: null, limit: 25, offset: 0 });
  }

  function goToOffset(nextOffset: number) {
    setOffset(nextOffset);
    setApplied((prev) => ({ ...prev, offset: nextOffset }));
  }

  function openProducer(id: string) {
    setDetailId(id);
    setConfirming(false);
    setReason("");
    setDetailError("");
  }

  function closeModal() {
    if (saving) return;
    setDetailId(null);
    setConfirming(false);
    setReason("");
    setDetailError("");
  }

  async function applyToggle() {
    if (!detail || lock.current) return;
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setDetailError("Debes indicar un motivo de entre 1 y 500 caracteres.");
      return;
    }
    lock.current = true;
    setSaving(true);
    setDetailError("");
    const targetActive = !detail.active;
    try {
      const result = await setAdminProducerActive(
        detail.id,
        targetActive,
        cleanReason,
      );
      setNotice(
        result.active
          ? "Productor activado y evento registrado en auditoría."
          : `Productor desactivado y auditado. Reservas pendientes conservadas sin cambios: ${result.pending_orders_untouched}.`,
      );
      setConfirming(false);
      setReason("");
      setDetailId(null);
      setRevision((n) => n + 1);
    } catch (err: unknown) {
      setDetailError(
        err instanceof AdminRpcError
          ? err.message
          : "No se pudo actualizar el estado del productor.",
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const currentPageNumber = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page ? Math.max(1, Math.ceil(page.total / applied.limit)) : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Productores")}</h1>
          <p>
            {t(
              "Listado real paginado desde PostgreSQL. El cambio de estado solo afecta a la visibilidad de la tienda y a nuevas reservas.",
            )}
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

      <section className="admin-panel" aria-label={t("Filtros de productores")}>
        <form className="admin-filter-form" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por nombre")}
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t("Nombre de la tienda")}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Visibilidad")}
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "active" | "inactive")
              }
            >
              <option value="all">{t("Todos")}</option>
              <option value="active">{t("Activos")}</option>
              <option value="inactive">{t("Inactivos")}</option>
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
              {t("Filtrar")}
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
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Productor")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Modalidad")}</th>
                      <th>{t("Productos")}</th>
                      <th>{t("Reservas")}</th>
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
                            {item.location}
                          </div>
                          {item.is_legacy && (
                            <span className="admin-tag legacy">Legacy</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={
                              item.active
                                ? "admin-tag active"
                                : "admin-tag inactive"
                            }
                          >
                            {item.active ? t("Activo") : t("Inactivo")}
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
                        <td>
                          {item.seller_type
                            ? t(
                                sellerTypeLabels[item.seller_type] ??
                                  item.seller_type,
                              )
                            : t("Sin especificar")}
                        </td>
                        <td>
                          {item.products_active} / {item.products_total}
                        </td>
                        <td>
                          {item.orders_total}
                          {item.orders_pending > 0 && (
                            <div className="admin-card-detail">
                              {`${t("Pendientes")}: ${item.orders_pending}`}
                            </div>
                          )}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {formatDateTime(item.created_at)}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="admin-page-btn"
                            onClick={() => openProducer(item.id)}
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
                            ? "admin-tag active"
                            : "admin-tag inactive"
                        }
                      >
                        {item.active ? t("Activo") : t("Inactivo")}
                      </span>
                    </div>
                    <div className="admin-card-detail" lang="" translate="no">
                      {item.location} ·{" "}
                      {item.seller_type
                        ? t(
                            sellerTypeLabels[item.seller_type] ??
                              item.seller_type,
                          )
                        : t("Sin especificar")}
                      {item.is_legacy ? " · Legacy" : ""}
                    </div>
                    <div className="admin-card-detail">
                      {`${t("Productos")}: ${item.products_active}/${item.products_total} · ${t("Reservas")}: ${item.orders_total}`}
                    </div>
                    <div className="admin-card-detail">
                      {formatDateTime(item.created_at)}
                    </div>
                    <div>
                      <button
                        type="button"
                        className="admin-page-btn"
                        onClick={() => openProducer(item.id)}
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
            <span>
              {`${t("Total")}: ${page.total} · ${t("Página")} ${currentPageNumber} / ${totalPages}`}
            </span>
            <div className="admin-pagination-controls">
              <button
                type="button"
                className="admin-page-btn"
                disabled={loading || offset === 0}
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

      {detailId && (
        <Modal
          title={detail?.name ?? t("Ficha del productor")}
          close={closeModal}
        >
          {detailLoading && <SkeletonLines />}
          {!detailLoading && detailError && (
            <div className="admin-alert error" role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{detailError}</span>
            </div>
          )}
          {!detailLoading && detail && (
            <div className="admin-detail-stack">
              <div className="admin-detail-badges">
                <span
                  className={
                    detail.active ? "admin-tag active" : "admin-tag inactive"
                  }
                >
                  {detail.active ? t("Activo") : t("Inactivo")}
                </span>
                {detail.application?.legacy && (
                  <span className="admin-tag legacy">Legacy</span>
                )}
                {detail.ecological && (
                  <span className="admin-tag">{t("Ecológico")}</span>
                )}
              </div>

              <dl className="admin-detail-grid">
                <div>
                  <dt>{t("Localidad")}</dt>
                  <dd lang="" translate="no">
                    {detail.location}
                  </dd>
                </div>
                <div>
                  <dt>{t("Modalidad")}</dt>
                  <dd>
                    {detail.seller_type
                      ? t(
                          sellerTypeLabels[detail.seller_type] ??
                            detail.seller_type,
                        )
                      : t("Sin especificar")}
                  </dd>
                </div>
                <div>
                  <dt>{t("Registro")}</dt>
                  <dd>{formatDateTime(detail.created_at)}</dd>
                </div>
                <div>
                  <dt>{t("Propietario (ID)")}</dt>
                  <dd className="admin-mono" title={detail.owner_id}>
                    {formatShortId(detail.owner_id)}
                  </dd>
                </div>
                <div>
                  <dt>{t("Productos")}</dt>
                  <dd>{`${detail.products.active} ${t("activos")} / ${detail.products.inactive} ${t("inactivos")}`}</dd>
                </div>
                <div>
                  <dt>{t("Reservas")}</dt>
                  <dd>{`${detail.orders.pending} ${t("pendientes")} · ${detail.orders.completed} ${t("completadas")} · ${detail.orders.cancelled} ${t("canceladas")}`}</dd>
                </div>
                <div>
                  <dt>{t("Franjas futuras activas")}</dt>
                  <dd>
                    {detail.slots.generated_slots_supported
                      ? `${detail.slots.active_manual_upcoming} ${t("manuales")} · ${detail.slots.active_generated_upcoming} ${t("automáticas")}`
                      : `${detail.slots.active_manual_upcoming}`}
                  </dd>
                </div>
                <div>
                  <dt>{t("Eusko")}</dt>
                  <dd>
                    {detail.eusko_notes || detail.eusko_digital
                      ? [
                          detail.eusko_notes ? t("Billetes") : "",
                          detail.eusko_digital ? t("Digital") : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : t("No declarado")}
                  </dd>
                </div>
              </dl>

              {detail.description && (
                <p className="admin-card-detail" lang="" translate="no">
                  {detail.description}
                </p>
              )}

              <div className="admin-alert">
                <ShieldAlert size={18} aria-hidden="true" />
                <span>
                  {detail.active
                    ? t(
                        "Desactivar solo oculta la tienda y bloquea nuevas reservas. No cancela pedidos existentes, no modifica stock y no revoca la aprobación. Las franjas automáticas generadas por horario se pausan; el propietario aún podría reactivar su tienda si conserva su aprobación.",
                      )
                    : t(
                        "Activar vuelve a mostrar la tienda y regenera sus franjas automáticas según el horario configurado. No modifica pedidos ni aprobaciones.",
                      )}
                </span>
              </div>

              {!confirming ? (
                <div className="admin-filter-actions">
                  <button
                    type="button"
                    className={detail.active ? "admin-page-btn" : "primary"}
                    onClick={() => {
                      setConfirming(true);
                      setDetailError("");
                    }}
                  >
                    {detail.active
                      ? t("Desactivar visibilidad")
                      : t("Activar visibilidad")}
                  </button>
                  <button
                    type="button"
                    className="text-button"
                    onClick={closeModal}
                  >
                    {t("Cerrar")}
                  </button>
                </div>
              ) : (
                <div className="uzta-form">
                  <label className="admin-field" htmlFor="producer-toggle-reason">
                    {t("Motivo obligatorio (1–500 caracteres)")}
                    <textarea
                      id="producer-toggle-reason"
                      value={reason}
                      maxLength={500}
                      required
                      disabled={saving}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <div className="admin-filter-actions">
                    <button
                      type="button"
                      className="primary"
                      disabled={saving || reason.trim().length === 0}
                      onClick={() => void applyToggle()}
                    >
                      {detail.active
                        ? t("Confirmar desactivación")
                        : t("Confirmar activación")}
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      disabled={saving}
                      onClick={() => {
                        setConfirming(false);
                        setReason("");
                        setDetailError("");
                      }}
                    >
                      {t("Cancelar")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
