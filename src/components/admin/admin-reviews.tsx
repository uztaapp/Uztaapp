import { Link } from "@tanstack/react-router";
import { AlertCircle, Eye, EyeOff, RefreshCw, Star } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminProducerOptions,
  fetchAdminReviews,
  formatDateTime,
  formatShortId,
  setAdminReviewCommentHidden,
  type AdminProducerOption,
  type AdminReviewItem,
  type AdminReviewPage,
  type AdminReviewSort,
  type AdminReviewVisibilityFilter,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;

const visibilityOptions: {
  key: AdminReviewVisibilityFilter;
  label: string;
}[] = [
  { key: "all", label: "Todas" },
  { key: "visible", label: "Visible" },
  { key: "hidden", label: "Oculto" },
];

const ratingOptions = [1, 2, 3, 4, 5] as const;

function ReviewModerationBox({
  item,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  item: AdminReviewItem;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  useLanguage();
  const [reason, setReason] = useState("");
  const targetHide = !item.comment_hidden;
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
      aria-label={
        targetHide
          ? t("Confirmar ocultación del comentario")
          : t("Confirmar publicación del comentario")
      }
    >
      <p className="admin-profile-meta">
        {targetHide
          ? t(
              "Solo se ocultará el texto del comentario en la tienda pública. La valoración, la reseña original y la media del productor no se modifican ni se eliminan.",
            )
          : t(
              "El comentario volverá a mostrarse en la tienda pública. La valoración, la reseña original y la media del productor no se modifican.",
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
          placeholder={t("Describe brevemente el motivo de moderación")}
          disabled={busy}
        />
      </label>
      <div className="admin-card-detail admin-tabular">
        {`${trimmed.length}/500`}
      </div>
      {error && (
        <div className="admin-alert error" role="alert">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{t(error)}</span>
        </div>
      )}
      <div className="admin-filter-actions">
        <button
          type="submit"
          className="primary"
          disabled={busy || !valid}
        >
          {busy
            ? t("Guardando...")
            : targetHide
              ? t("Confirmar ocultación")
              : t("Confirmar publicación")}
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

export function AdminReviewsPanel({
  initialProducerId = null,
}: {
  initialProducerId?: string | null;
}) {
  useLanguage();
  const [query, setQuery] = useState("");
  const [producerId, setProducerId] = useState(initialProducerId ?? "");
  const [rating, setRating] = useState<string>("all");
  const [visibility, setVisibility] =
    useState<AdminReviewVisibilityFilter>("all");
  const [sort, setSort] = useState<AdminReviewSort>("recent");
  const [limit, setLimit] = useState<number>(25);
  const [includeExamples, setIncludeExamples] = useState(false);

  const [applied, setApplied] = useState({
    query: "",
    producerId: initialProducerId ?? "",
    rating: null as number | null,
    visibility: "all" as AdminReviewVisibilityFilter,
    sort: "recent" as AdminReviewSort,
    limit: 25,
    offset: 0,
    includeExamples: false,
  });

  const [producers, setProducers] = useState<AdminProducerOption[]>([]);
  const [page, setPage] = useState<AdminReviewPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const [moderatingId, setModeratingId] = useState<string | null>(null);
  const [moderationBusy, setModerationBusy] = useState(false);
  const [moderationError, setModerationError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setProducerId(initialProducerId ?? "");
    setApplied((prev) => ({
      ...prev,
      producerId: initialProducerId ?? "",
      offset: 0,
    }));
  }, [initialProducerId]);

  useEffect(() => {
    let active = true;
    void fetchAdminProducerOptions(includeExamples)
      .then((items) => {
        if (active) setProducers(items);
      })
      .catch(() => {
        if (active) setProducers([]);
      });
    return () => {
      active = false;
    };
  }, [includeExamples]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminReviews({
      query: applied.query,
      producerId: applied.producerId || null,
      rating: applied.rating,
      visibility: applied.visibility,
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
            : "No se pudieron cargar las reseñas.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, revision]);

  const submitFilters = (event: FormEvent) => {
    event.preventDefault();
    const parsedRating = rating === "all" ? null : Number(rating);
    setApplied({
      query: query.trim(),
      producerId,
      rating:
        parsedRating && parsedRating >= 1 && parsedRating <= 5
          ? parsedRating
          : null,
      visibility,
      sort,
      limit,
      offset: 0,
      includeExamples,
    });
  };

  const resetFilters = () => {
    setQuery("");
    setProducerId("");
    setRating("all");
    setVisibility("all");
    setSort("recent");
    setLimit(25);
    setApplied({
      query: "",
      producerId: "",
      rating: null,
      visibility: "all",
      sort: "recent",
      limit: 25,
      offset: 0,
      includeExamples,
    });
  };

  const handleConfirmModeration = async (
    item: AdminReviewItem,
    reason: string,
  ) => {
    setModerationBusy(true);
    setModerationError("");
    setNotice("");
    const targetHide = !item.comment_hidden;
    try {
      const result = await setAdminReviewCommentHidden(
        item.id,
        targetHide,
        reason,
      );
      setModeratingId(null);
      setNotice(
        result.comment_hidden
          ? t(
              "Comentario ocultado y registrado en auditoría. La valoración y la media del productor no se modificaron.",
            )
          : t(
              "Comentario publicado de nuevo y registrado en auditoría. La valoración y la media del productor no se modificaron.",
            ),
      );
      setRevision((n) => n + 1);
    } catch (err: unknown) {
      setModerationError(
        err instanceof AdminRpcError
          ? err.message
          : "No se pudo actualizar la visibilidad del comentario.",
      );
    } finally {
      setModerationBusy(false);
    }
  };

  const currentPage = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = page ? Math.max(1, Math.ceil(page.total / applied.limit)) : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Reseñas")}</h1>
          <p>
            {t(
              "Listado global de reseñas verificadas con autoría anonimizada y moderación auditada de la visibilidad del comentario.",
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
            "La moderación solo cambia la visibilidad del comentario (comment_hidden). Nunca elimina reseñas ni altera la valoración ni la media del productor. Tampoco se muestran identificadores completos ni correos de compradores.",
          )}
        </span>
      </div>

      {notice && (
        <div className="admin-alert" role="status">
          <span>{notice}</span>
        </div>
      )}

      <section className="admin-panel" aria-label={t("Filtros de reseñas")}>
        <div
          className="admin-filter-chips"
          role="group"
          aria-label={t("Visibilidad del comentario")}
        >
          {visibilityOptions.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={
                visibility === key
                  ? "admin-seg-btn active"
                  : "admin-seg-btn admin-chip-idle"
              }
              aria-pressed={visibility === key}
              onClick={() => {
                setVisibility(key);
                setApplied((prev) => ({ ...prev, visibility: key, offset: 0 }));
              }}
            >
              {t(label)}
            </button>
          ))}
        </div>

        <form className="admin-block5-filters" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por productor o comentario")}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={100}
              placeholder={t("Nombre de productor o texto")}
            />
          </label>
          <label className="admin-field">
            {t("Productor")}
            <select
              value={producerId}
              onChange={(e) => setProducerId(e.target.value)}
            >
              <option value="">{t("Todos")}</option>
              {producers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            {t("Valoración")}
            <select
              value={rating}
              onChange={(e) => setRating(e.target.value)}
            >
              <option value="all">{t("Todas")}</option>
              {ratingOptions.map((stars) => (
                <option key={stars} value={String(stars)}>
                  {`${stars} / 5`}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            {t("Orden")}
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as AdminReviewSort)}
            >
              <option value="recent">{t("Más recientes")}</option>
              <option value="oldest">{t("Más antiguas")}</option>
              <option value="rating_asc">{t("Menor valoración")}</option>
              <option value="rating_desc">{t("Mayor valoración")}</option>
            </select>
          </label>
          <label className="admin-field">
            {t("Por página")}
            <select
              value={String(limit)}
              onChange={(e) => setLimit(Number(e.target.value))}
            >
              {pageSizes.map((size) => (
                <option key={size} value={String(size)}>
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
            ? `${t("Incluyendo reseñas de ejemplo")}: ${page.detected_examples}.`
            : `${t("Excluidas del listado")}: ${page.detected_examples} ${t("reseña(s) de ejemplo")}.`}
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

      {!loading && page && !page.reviews_available && (
        <div className="admin-panel">
          <p>{t("La tabla de reseñas no está disponible en esta base de datos.")}</p>
        </div>
      )}

      {!loading && page && page.reviews_available && (
        <>
          {page.items.length === 0 ? (
            <div className="admin-panel">
              <p>{t("No hay reseñas para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-wide">
                  <thead>
                    <tr>
                      <th>{t("Fecha")}</th>
                      <th>{t("Productor")}</th>
                      <th>{t("Pedido")}</th>
                      <th>{t("Valoración")}</th>
                      <th>{t("Comentario")}</th>
                      <th>{t("Visibilidad")}</th>
                      <th>{t("Autor (ref.)")}</th>
                      <th>{t("Moderación")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((item) => (
                      <tr key={item.id}>
                        <td
                          className="admin-tabular"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          {formatDateTime(item.created_at)}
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
                          {item.is_example && (
                            <div className="admin-card-detail">
                              {t("Ejemplo")}
                            </div>
                          )}
                        </td>
                        <td className="admin-mono">
                          <Link
                            to="/admin"
                            search={{
                              seccion: "pedidos",
                              pedido: item.order_id,
                            }}
                            className="admin-inline-link"
                          >
                            {formatShortId(item.order_id)}
                          </Link>
                        </td>
                        <td className="admin-tabular">
                          <span className="admin-incident-badges">
                            <Star size={14} aria-hidden="true" />
                            <strong>{`${item.rating}/5`}</strong>
                          </span>
                        </td>
                        <td>
                          {item.comment ? (
                            <p className="admin-review-comment">
                              {item.comment}
                            </p>
                          ) : (
                            <span className="admin-card-detail">
                              {t("Sin comentario")}
                            </span>
                          )}
                          {item.last_moderation && (
                            <div className="admin-card-detail">
                              {`${t("Última moderación")}: ${item.last_moderation.actor_ref} · ${formatDateTime(item.last_moderation.created_at)} · ${item.last_moderation.reason}`}
                            </div>
                          )}
                          {moderatingId === item.id && (
                            <ReviewModerationBox
                              item={item}
                              busy={moderationBusy}
                              error={moderationError}
                              onCancel={() => {
                                setModeratingId(null);
                                setModerationError("");
                              }}
                              onConfirm={(reason) =>
                                void handleConfirmModeration(item, reason)
                              }
                            />
                          )}
                        </td>
                        <td>
                          <span
                            className={
                              item.comment_hidden
                                ? "admin-tag inactive"
                                : "admin-tag active"
                            }
                          >
                            {item.comment_hidden ? t("Oculto") : t("Visible")}
                          </span>
                        </td>
                        <td className="admin-mono">{item.author_ref}</td>
                        <td>
                          {moderatingId === item.id ? (
                            <span className="admin-card-detail">
                              {t("En revisión")}
                            </span>
                          ) : (
                            <button
                              type="button"
                              className="admin-page-btn admin-action-link"
                              onClick={() => {
                                setModeratingId(item.id);
                                setModerationError("");
                                setNotice("");
                              }}
                            >
                              {item.comment_hidden ? (
                                <>
                                  <Eye size={14} aria-hidden="true" />
                                  <span>{t("Mostrar comentario")}</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff size={14} aria-hidden="true" />
                                  <span>{t("Ocultar comentario")}</span>
                                </>
                              )}
                            </button>
                          )}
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
                      <Link
                        to="/admin"
                        search={{
                          seccion: "productores",
                          productor: item.producer_id,
                        }}
                        className="admin-inline-link"
                      >
                        <strong>{item.producer_name}</strong>
                      </Link>
                      <span
                        className={
                          item.comment_hidden
                            ? "admin-tag inactive"
                            : "admin-tag active"
                        }
                      >
                        {item.comment_hidden ? t("Oculto") : t("Visible")}
                      </span>
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {`${item.rating}/5 · ${formatDateTime(item.created_at)} · ${item.author_ref}`}
                    </div>
                    <div className="admin-card-detail">
                      {`${t("Pedido")}: `}
                      <Link
                        to="/admin"
                        search={{
                          seccion: "pedidos",
                          pedido: item.order_id,
                        }}
                        className="admin-inline-link admin-mono"
                      >
                        {formatShortId(item.order_id)}
                      </Link>
                    </div>
                    {item.comment ? (
                      <p className="admin-review-comment">{item.comment}</p>
                    ) : (
                      <div className="admin-card-detail">
                        {t("Sin comentario")}
                      </div>
                    )}
                    {item.last_moderation && (
                      <div className="admin-card-detail">
                        {`${t("Última moderación")}: ${item.last_moderation.actor_ref} · ${item.last_moderation.reason}`}
                      </div>
                    )}
                    {moderatingId === item.id ? (
                      <ReviewModerationBox
                        item={item}
                        busy={moderationBusy}
                        error={moderationError}
                        onCancel={() => {
                          setModeratingId(null);
                          setModerationError("");
                        }}
                        onConfirm={(reason) =>
                          void handleConfirmModeration(item, reason)
                        }
                      />
                    ) : (
                      <div>
                        <button
                          type="button"
                          className="admin-page-btn admin-action-link"
                          onClick={() => {
                            setModeratingId(item.id);
                            setModerationError("");
                            setNotice("");
                          }}
                        >
                          {item.comment_hidden ? (
                            <>
                              <Eye size={14} aria-hidden="true" />
                              <span>{t("Mostrar comentario")}</span>
                            </>
                          ) : (
                            <>
                              <EyeOff size={14} aria-hidden="true" />
                              <span>{t("Ocultar comentario")}</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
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
