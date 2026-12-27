import { AlertCircle, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminAuditLog,
  formatDateTime,
  formatShortId,
  type AdminAuditPage,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;

function StateBlock({
  label,
  value,
}: {
  label: string;
  value: Record<string, unknown> | null;
}) {
  if (!value || Object.keys(value).length === 0) return null;
  return (
    <div>
      <small>{label}</small>
      <pre>{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

export function AdminAuditPanel() {
  useLanguage();
  const [action, setAction] = useState("");
  const [targetTable, setTargetTable] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [limit, setLimit] = useState<number>(25);
  const [offset, setOffset] = useState<number>(0);
  const [applied, setApplied] = useState({
    action: "",
    targetTable: "",
    from: "",
    to: "",
    limit: 25,
    offset: 0,
  });
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminAuditPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminAuditLog(applied)
      .then((result) => {
        if (active) setPage(result);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPage(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar el registro de actividad.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, revision]);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOffset(0);
    setApplied({
      action: action.trim(),
      targetTable: targetTable.trim(),
      from,
      to,
      limit,
      offset: 0,
    });
  }

  function resetFilters() {
    setAction("");
    setTargetTable("");
    setFrom("");
    setTo("");
    setLimit(25);
    setOffset(0);
    setApplied({
      action: "",
      targetTable: "",
      from: "",
      to: "",
      limit: 25,
      offset: 0,
    });
  }

  function goToOffset(nextOffset: number) {
    setOffset(nextOffset);
    setApplied((prev) => ({ ...prev, offset: nextOffset }));
  }

  const currentPageNumber = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page ? Math.max(1, Math.ceil(page.total / applied.limit)) : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Actividad administrativa")}</h1>
          <p>
            {t(
              "Registro append-only guardado en PostgreSQL. Solo lectura; máximo 100 registros por petición.",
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

      <section className="admin-panel" aria-label={t("Filtros de auditoría")}>
        <form className="admin-filter-form" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Acción")}
            <input
              type="text"
              value={action}
              maxLength={80}
              placeholder="Ej. producer.deactivate"
              onChange={(e) => setAction(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Tabla objetivo")}
            <input
              type="text"
              value={targetTable}
              maxLength={100}
              placeholder="Ej. public.uzta_producers"
              onChange={(e) => setTargetTable(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Desde")}
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="admin-field">
            {t("Hasta")}
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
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
              <p>{t("No hay registros de actividad administrativa para estos filtros.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Fecha")}</th>
                      <th>{t("Actor")}</th>
                      <th>{t("Acción")}</th>
                      <th>{t("Objetivo")}</th>
                      <th>{t("Motivo")}</th>
                      <th>{t("Cambios")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((item) => (
                      <tr key={item.id}>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {formatDateTime(item.created_at)}
                        </td>
                        <td className="admin-mono" title={item.actor_id}>
                          {formatShortId(item.actor_id)}
                        </td>
                        <td className="admin-mono">{item.action}</td>
                        <td>
                          <div className="admin-mono">{item.target_table}</div>
                          <small className="admin-mono" title={item.target_id}>
                            {formatShortId(item.target_id)}
                          </small>
                        </td>
                        <td>{item.reason || "—"}</td>
                        <td>
                          <div className="admin-state-diff">
                            <StateBlock label={t("Antes")} value={item.before_state} />
                            <StateBlock label={t("Después")} value={item.after_state} />
                            {!item.before_state && !item.after_state && "—"}
                          </div>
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
                      <strong className="admin-mono">{item.action}</strong>
                      <small>{formatDateTime(item.created_at)}</small>
                    </div>
                    <div>
                      <small>{t("Objetivo")}: </small>
                      <span className="admin-mono">
                        {item.target_table} · {formatShortId(item.target_id)}
                      </span>
                    </div>
                    <div>
                      <small>{t("Actor")}: </small>
                      <span className="admin-mono">
                        {formatShortId(item.actor_id)}
                      </span>
                    </div>
                    {item.reason && (
                      <div>
                        <small>{t("Motivo")}: </small>
                        <span>{item.reason}</span>
                      </div>
                    )}
                    <div className="admin-state-diff">
                      <StateBlock label={t("Antes")} value={item.before_state} />
                      <StateBlock label={t("Después")} value={item.after_state} />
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
                onClick={() => goToOffset(Math.max(0, applied.offset - applied.limit))}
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
