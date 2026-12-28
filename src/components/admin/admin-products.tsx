import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, ImageOff, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useDemo } from "../../design";
import {
  AdminRpcError,
  adminProductCategories,
  fetchAdminProducerOptions,
  fetchAdminProductDetail,
  fetchAdminProducts,
  formatDateTime,
  formatEuroCents,
  formatShortId,
  type AdminProducerOption,
  type AdminProductDetail,
  type AdminProductPage,
} from "../../lib/admin";
import { cloudClient } from "../../lib/cloud-client";
import { loadProductPhotos, PHOTO_BUCKET } from "../../lib/cloud-photos";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

type ProductQuickFilter =
  | "all"
  | "available"
  | "upcoming"
  | "sold_out"
  | "zero_stock"
  | "hidden";

const pageSizes = [25, 50, 100] as const;

const availabilityLabels: Record<string, string> = {
  available: "Disponible",
  upcoming: "Próximamente",
  sold_out: "Agotado",
};

const quickFilters: { key: ProductQuickFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "available", label: "Disponibles" },
  { key: "upcoming", label: "Próximamente" },
  { key: "sold_out", label: "Agotados" },
  { key: "zero_stock", label: "Sin stock" },
  { key: "hidden", label: "Ocultos" },
];

function quickFilterToRpc(filter: ProductQuickFilter) {
  switch (filter) {
    case "available":
      return { availability: "available" as const, zeroStock: null, active: null };
    case "upcoming":
      return { availability: "upcoming" as const, zeroStock: null, active: null };
    case "sold_out":
      return { availability: "sold_out" as const, zeroStock: null, active: null };
    case "zero_stock":
      return { availability: null, zeroStock: true, active: null };
    case "hidden":
      return { availability: null, zeroStock: null, active: false };
    default:
      return { availability: null, zeroStock: null, active: null };
  }
}

function useSignedProductPhotos(
  paths: string[],
  viewerKey: string,
): Map<string, string> {
  const [urls, setUrls] = useState<Map<string, string>>(() => new Map());
  const signature = paths.slice().sort().join("|");

  useEffect(() => {
    const clean = signature ? signature.split("|").filter(Boolean) : [];
    if (clean.length === 0) {
      setUrls(new Map());
      return;
    }
    let active = true;
    void loadProductPhotos(cloudClient(), clean, PHOTO_BUCKET, viewerKey)
      .then((map) => {
        if (active) setUrls(map);
      })
      .catch(() => {
        if (active) setUrls(new Map());
      });
    return () => {
      active = false;
    };
  }, [signature, viewerKey]);

  return urls;
}

function ProductThumb({
  src,
  alt,
  large = false,
}: {
  src?: string;
  alt: string;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <span
        className={large ? "admin-product-thumb large empty" : "admin-product-thumb empty"}
        aria-label={t("Sin fotografía disponible")}
      >
        <ImageOff size={large ? 24 : 16} aria-hidden="true" />
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={large ? "admin-product-thumb large" : "admin-product-thumb"}
      onError={() => setFailed(true)}
    />
  );
}

function AdminProductDetailView({
  productId,
  viewerKey,
  onBack,
}: {
  productId: string;
  viewerKey: string;
  onBack: () => void;
}) {
  useLanguage();
  const [detail, setDetail] = useState<AdminProductDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminProductDetail(productId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setDetail(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar la ficha del producto.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId]);

  const photoUrls = useSignedProductPhotos(
    detail?.photo_path ? [detail.photo_path] : [],
    viewerKey,
  );

  return (
    <div className="admin-profile-view">
      <div className="admin-profile-topbar">
        <button
          type="button"
          className="admin-page-btn admin-action-link"
          onClick={onBack}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t("Volver al catálogo")}</span>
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
          <header className="admin-panel admin-product-hero">
            <ProductThumb
              src={detail.photo_path ? photoUrls.get(detail.photo_path) : undefined}
              alt={detail.name}
              large
            />
            <div className="admin-profile-title-block">
              <div className="admin-profile-heading">
                <h1 lang="" translate="no">
                  {detail.name}
                </h1>
                <span
                  className={
                    detail.active ? "admin-status-text on" : "admin-status-text off"
                  }
                >
                  {detail.active ? t("Publicado") : t("Oculto")}
                </span>
              </div>
              <p className="admin-profile-meta">
                {[
                  detail.category,
                  `${formatEuroCents(detail.price_cents)} / ${detail.unit}`,
                  t(availabilityLabels[detail.availability] ?? detail.availability),
                  `${t("Stock")}: ${detail.stock_units}`,
                  `${t("Alta")}: ${formatDateTime(detail.created_at)}`,
                ].join(" · ")}
              </p>
              <div className="admin-filter-actions">
                <Link
                  to="/admin"
                  search={{ seccion: "productores", productor: detail.producer_id }}
                  className="admin-page-btn"
                >
                  {`${t("Productor")}: ${detail.producer_name}`}
                </Link>
                <Link
                  to="/admin"
                  search={{ seccion: "pedidos", productor: detail.producer_id }}
                  className="admin-page-btn"
                >
                  {t("Pedidos del productor")}
                </Link>
              </div>
            </div>
          </header>

          <div className="admin-alert info" role="note">
            <span>
              {t(
                "Modo solo consulta. No se permiten cambios de precio, stock, disponibilidad ni eliminaciones desde este bloque.",
              )}
            </span>
          </div>

          <section className="admin-panel">
            <h2>{t("Información del producto")}</h2>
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
                  {!detail.producer_active ? ` (${t("Pausado")})` : ""}
                </dd>
              </div>
              <div>
                <dt>{t("Localidad del productor")}</dt>
                <dd lang="" translate="no">
                  {detail.producer_location}
                </dd>
              </div>
              <div>
                <dt>{t("Categoría")}</dt>
                <dd>{detail.category}</dd>
              </div>
              <div>
                <dt>{t("Precio y unidad")}</dt>
                <dd className="admin-tabular">
                  {formatEuroCents(detail.price_cents)} / {detail.unit}
                </dd>
              </div>
              <div>
                <dt>{t("Stock actual")}</dt>
                <dd className="admin-tabular">{detail.stock_units}</dd>
              </div>
              <div>
                <dt>{t("Disponibilidad")}</dt>
                <dd>
                  {t(availabilityLabels[detail.availability] ?? detail.availability)}
                  {detail.expected_available_on
                    ? ` · ${detail.expected_available_on}`
                    : ""}
                </dd>
              </div>
              <div>
                <dt>{t("Estado ecológico (productor)")}</dt>
                <dd>
                  {detail.producer_ecological
                    ? t("Productor ecológico")
                    : t("Productor no ecológico")}
                  <div className="admin-card-detail">
                    {t("No existe campo ecológico por producto.")}
                  </div>
                </dd>
              </div>
              <div>
                <dt>{t("Destacado")}</dt>
                <dd>{detail.featured ? t("Sí") : t("No")}</dd>
              </div>
            </dl>
            {detail.description && (
              <p className="admin-profile-desc" lang="" translate="no">
                {detail.description}
              </p>
            )}
          </section>

          <section className="admin-panel">
            <div className="admin-section-head">
              <div>
                <h2>{t("Pedidos relacionados")}</h2>
                <p className="admin-chart-sub">
                  {`${detail.orders_summary.total_orders} ${t("pedidos")} · ${detail.orders_summary.pending_orders} ${t("pend.")} · ${detail.orders_summary.completed_orders} ${t("compl.")} · ${detail.orders_summary.cancelled_orders} ${t("canc.")} · ${detail.orders_summary.units_completed} ${t("uds. completadas")}`}
                </p>
              </div>
            </div>
            {detail.recent_orders.length === 0 ? (
              <p className="admin-chart-empty">
                {t("Este producto todavía no aparece en ningún pedido.")}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Ref. visual")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Unidades")}</th>
                      <th>{t("Precio histórico")}</th>
                      <th>{t("Importe línea")}</th>
                      <th>{t("Fecha")}</th>
                      <th>{t("Detalle")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.recent_orders.map((ord) => (
                      <tr key={ord.order_id}>
                        <td className="admin-mono" title={ord.order_id}>
                          {formatShortId(ord.order_id)}
                        </td>
                        <td>{ord.status}</td>
                        <td className="admin-tabular">{ord.quantity}</td>
                        <td className="admin-tabular">
                          {formatEuroCents(ord.unit_price_cents)}
                        </td>
                        <td className="admin-tabular">
                          {formatEuroCents(ord.line_cents)}
                        </td>
                        <td className="admin-tabular">
                          {formatDateTime(ord.created_at)}
                        </td>
                        <td>
                          <Link
                            to="/admin"
                            search={{ seccion: "pedidos", pedido: ord.order_id }}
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
            )}
          </section>
        </>
      )}
    </div>
  );
}

export function AdminProductsPanel({
  initialProducerId = null,
  initialProductId = null,
}: {
  initialProducerId?: string | null;
  initialProductId?: string | null;
}) {
  useLanguage();
  const { userId } = useDemo();
  const viewerKey = userId ?? "admin";

  const [query, setQuery] = useState("");
  const [producerId, setProducerId] = useState(initialProducerId ?? "");
  const [category, setCategory] = useState("");
  const [quickFilter, setQuickFilter] = useState<ProductQuickFilter>("all");
  const [includeExamples, setIncludeExamples] = useState(false);
  const [limit, setLimit] = useState<number>(25);

  const [applied, setApplied] = useState({
    query: "",
    producerId: initialProducerId ?? "",
    category: "",
    filter: "all" as ProductQuickFilter,
    includeExamples: false,
    limit: 25,
    offset: 0,
  });

  const [producerOptions, setProducerOptions] = useState<AdminProducerOption[]>(
    [],
  );
  const [revision, setRevision] = useState(0);
  const [page, setPage] = useState<AdminProductPage | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(initialProductId);

  useEffect(() => {
    setSelectedId(initialProductId);
  }, [initialProductId]);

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
    const mapped = quickFilterToRpc(applied.filter);
    void fetchAdminProducts({
      query: applied.query,
      producerId: applied.producerId || null,
      category: applied.category || null,
      availability: mapped.availability,
      zeroStock: mapped.zeroStock,
      active: mapped.active,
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
            : "No se pudieron cargar los productos.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, revision, selectedId]);

  const photoPaths = (page?.items ?? []).flatMap((item) =>
    item.photo_path ? [item.photo_path] : [],
  );
  const photoUrls = useSignedProductPhotos(photoPaths, viewerKey);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied((prev) => ({
      ...prev,
      query: query.trim(),
      producerId,
      category,
      limit,
      offset: 0,
    }));
  }

  function selectQuickFilter(next: ProductQuickFilter) {
    setQuickFilter(next);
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
    setProducerId("");
    setCategory("");
    setQuickFilter("all");
    setIncludeExamples(false);
    setLimit(25);
    setApplied({
      query: "",
      producerId: "",
      category: "",
      filter: "all",
      includeExamples: false,
      limit: 25,
      offset: 0,
    });
  }

  if (selectedId) {
    return (
      <AdminProductDetailView
        productId={selectedId}
        viewerKey={viewerKey}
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
          <h1>{t("Productos")}</h1>
          <p>
            {t(
              "Catálogo global en modo consulta. El indicador ecológico pertenece al productor, no al producto.",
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
              : t("Sin productos de ejemplo")}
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

      <section className="admin-panel" aria-label={t("Filtros de productos")}>
        <div
          className="admin-filter-chips"
          role="group"
          aria-label={t("Filtros rápidos de productos")}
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

        <form className="admin-block3-filters" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por producto o productor")}
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t("Ej. tomate, miel, Huerta…")}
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
                  {opt.is_example ? ` (${t("Ejemplo")})` : ""}
                </option>
              ))}
            </select>
          </label>
          <label className="admin-field">
            {t("Categoría")}
            <select
              value={category}
              onChange={(e) => {
                const next = e.target.value;
                setCategory(next);
                setApplied((prev) => ({ ...prev, category: next, offset: 0 }));
              }}
            >
              <option value="">{t("Todas las categorías")}</option>
              {adminProductCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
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

      {page && page.detected_examples > 0 && (
        <div className="admin-examples-note" role="status">
          {includeExamples
            ? `${t("Mostrando también productos de ejemplo")}: ${page.detected_examples}.`
            : `${t("Excluidos del catálogo")}: ${page.detected_examples} ${t("producto de ejemplo")}.`}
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
              <p>{t("No hay productos para los filtros seleccionados.")}</p>
            </div>
          ) : (
            <>
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-wide">
                  <thead>
                    <tr>
                      <th>{t("Producto")}</th>
                      <th>{t("Productor")}</th>
                      <th>{t("Categoría")}</th>
                      <th>{t("Precio")}</th>
                      <th>{t("Stock")}</th>
                      <th>{t("Disponibilidad")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Alta")}</th>
                      <th>{t("Ficha")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {page.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="admin-product-cell">
                            <ProductThumb
                              src={
                                item.photo_path
                                  ? photoUrls.get(item.photo_path)
                                  : undefined
                              }
                              alt={item.name}
                            />
                            <div className="admin-product-name-block">
                              <strong lang="" translate="no">
                                {item.name}
                              </strong>
                              {item.is_example && (
                                <span className="admin-card-detail">
                                  {t("Ejemplo")}
                                </span>
                              )}
                            </div>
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
                          <div className="admin-card-detail">
                            {item.producer_location}
                          </div>
                        </td>
                        <td>{item.category}</td>
                        <td className="admin-tabular">
                          {formatEuroCents(item.price_cents)} / {item.unit}
                        </td>
                        <td className="admin-tabular">{item.stock_units}</td>
                        <td>
                          {t(
                            availabilityLabels[item.availability] ??
                              item.availability,
                          )}
                        </td>
                        <td>
                          <span
                            className={
                              item.active
                                ? "admin-status-text on"
                                : "admin-status-text off"
                            }
                          >
                            {item.active ? t("Publicado") : t("Oculto")}
                          </span>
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
                    <div className="admin-product-cell">
                      <ProductThumb
                        src={
                          item.photo_path
                            ? photoUrls.get(item.photo_path)
                            : undefined
                        }
                        alt={item.name}
                      />
                      <div className="admin-product-name-block">
                        <strong lang="" translate="no">
                          {item.name}
                        </strong>
                        <span className="admin-card-detail">
                          {`${item.producer_name} · ${item.category}`}
                        </span>
                      </div>
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {[
                        `${formatEuroCents(item.price_cents)} / ${item.unit}`,
                        `${t("Stock")}: ${item.stock_units}`,
                        t(
                          availabilityLabels[item.availability] ??
                            item.availability,
                        ),
                        item.active ? t("Publicado") : t("Oculto"),
                      ].join(" · ")}
                    </div>
                    <div className="admin-card-detail admin-tabular">
                      {formatDateTime(item.created_at)}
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
