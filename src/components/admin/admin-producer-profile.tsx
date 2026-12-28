import { Link } from "@tanstack/react-router";
import { AlertCircle, ArrowLeft, ShieldAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Modal } from "../../design";
import {
  AdminRpcError,
  fetchAdminProducerProfile,
  formatDateTime,
  formatEuroCents,
  formatShortDay,
  formatShortId,
  setAdminProducerActive,
  type AdminProducerProfile,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

export type ProducerProfileTab =
  | "resumen"
  | "productos"
  | "pedidos"
  | "recogidas"
  | "resenas";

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

const availabilityLabels: Record<string, string> = {
  available: "Disponible",
  upcoming: "Próximamente",
  sold_out: "Agotado",
};

const activityLabels: Record<
  AdminProducerProfile["recent_activity"][number]["kind"],
  string
> = {
  order_created: "Pedido recibido",
  order_completed: "Pedido completado",
  order_cancelled: "Pedido cancelado",
  product_added: "Producto añadido",
  review_posted: "Reseña recibida",
};

function MiniSalesChart({
  series,
  periodDays,
}: {
  series: { day: string; gross_cents: number; sales_count: number }[];
  periodDays: 30 | 90;
}) {
  useLanguage();
  const [selected, setSelected] = useState<number | null>(null);
  const total = series.reduce((sum, p) => sum + p.gross_cents, 0);
  if (total === 0) {
    return (
      <p className="admin-chart-empty">
        {t("No hay ventas completadas suficientes en los últimos")} {periodDays}{" "}
        {t("días para dibujar evolución.")}
      </p>
    );
  }
  const maxVal = Math.max(100, ...series.map((p) => p.gross_cents));
  const width = 560;
  const height = 140;
  const padL = 44;
  const padR = 10;
  const padT = 10;
  const padB = 22;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const step = plotW / Math.max(1, series.length);
  const barW = Math.max(2, Math.min(14, step * 0.72));
  const active = selected !== null ? series[selected] ?? null : null;
  const ticks = Array.from(
    new Set([0, Math.floor((series.length - 1) / 2), series.length - 1]),
  );

  return (
    <div className="admin-chart-block">
      <div className="admin-svg-wrap">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("Evolución de ventas completadas del productor")}
          className="admin-svg"
        >
          {[0, Math.round(maxVal / 2), maxVal].map((tick) => {
            const y = padT + plotH - (tick / maxVal) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#ece5d8"
                  strokeWidth="1"
                />
                <text
                  x={padL - 6}
                  y={y + 4}
                  textAnchor="end"
                  className="admin-axis-text"
                >
                  {formatEuroCents(tick)}
                </text>
              </g>
            );
          })}
          {series.map((pt, i) => {
            const h = (pt.gross_cents / maxVal) * plotH;
            const x = padL + i * step + (step - barW) / 2;
            const y = padT + plotH - h;
            return (
              <g
                key={pt.day}
                className="admin-bar-group"
                tabIndex={0}
                role="button"
                aria-label={`${formatShortDay(pt.day)}: ${formatEuroCents(pt.gross_cents)}`}
                onMouseEnter={() => setSelected(i)}
                onMouseLeave={() => setSelected(null)}
                onFocus={() => setSelected(i)}
                onBlur={() => setSelected(null)}
                onClick={() => setSelected((prev) => (prev === i ? null : i))}
              >
                <rect
                  x={padL + i * step}
                  y={padT}
                  width={step}
                  height={plotH}
                  fill={selected === i ? "rgba(61, 88, 45, 0.08)" : "transparent"}
                />
                {h > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={h}
                    rx={1.5}
                    fill="#3d582d"
                  />
                )}
              </g>
            );
          })}
          {ticks.map((idx) => {
            const pt = series[idx];
            if (!pt) return null;
            return (
              <text
                key={pt.day}
                x={padL + idx * step + step / 2}
                y={height - 5}
                textAnchor="middle"
                className="admin-axis-text"
              >
                {formatShortDay(pt.day)}
              </text>
            );
          })}
        </svg>
      </div>
      <div className="admin-chart-readout" aria-live="polite">
        {active ? (
          <span>
            <strong>{formatShortDay(active.day)}</strong>
            {` · ${formatEuroCents(active.gross_cents)} · ${active.sales_count} ${active.sales_count === 1 ? t("venta") : t("ventas")}`}
          </span>
        ) : (
          <span>
            {`${t("Últimos")} ${periodDays} ${t("días")} · ${formatEuroCents(total)}`}
          </span>
        )}
      </div>
    </div>
  );
}

function StarDistribution({
  distribution,
  total,
}: {
  distribution: { s1: number; s2: number; s3: number; s4: number; s5: number };
  total: number;
}) {
  const rows = [
    { stars: 5, count: distribution.s5 },
    { stars: 4, count: distribution.s4 },
    { stars: 3, count: distribution.s3 },
    { stars: 2, count: distribution.s2 },
    { stars: 1, count: distribution.s1 },
  ];
  return (
    <div className="admin-stars-list">
      {rows.map((r) => {
        const pct = total > 0 ? Math.round((r.count / total) * 100) : 0;
        return (
          <div className="admin-stars-row" key={r.stars}>
            <span className="admin-stars-label admin-tabular">{r.stars} ★</span>
            <div className="admin-meter" aria-hidden="true">
              <div className="admin-meter-fill" style={{ width: `${pct}%` }} />
            </div>
            <span className="admin-stars-count admin-tabular">
              {r.count} ({pct}%)
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function AdminProducerProfileView({
  producerId,
  onBack,
  onStatusChanged,
}: {
  producerId: string;
  onBack: () => void;
  onStatusChanged: (message: string) => void;
}) {
  useLanguage();
  const [tab, setTab] = useState<ProducerProfileTab>("resumen");
  const [profile, setProfile] = useState<AdminProducerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);

  const [toggleOpen, setToggleOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [toggleError, setToggleError] = useState("");
  const lock = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchAdminProducerProfile(producerId, 90)
      .then((res) => {
        if (active) setProfile(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setProfile(null);
        setError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar la ficha del productor.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [producerId, revision]);

  async function applyToggle() {
    if (!profile || lock.current) return;
    const cleanReason = reason.trim();
    if (!cleanReason) {
      setToggleError("Debes indicar un motivo de entre 1 y 500 caracteres.");
      return;
    }
    lock.current = true;
    setSaving(true);
    setToggleError("");
    try {
      const result = await setAdminProducerActive(
        profile.id,
        !profile.active,
        cleanReason,
      );
      const message = result.active
        ? "Productor activado y evento registrado en auditoría."
        : `Productor pausado y auditado. Reservas pendientes conservadas sin cambios: ${result.pending_orders_untouched}.`;
      setToggleOpen(false);
      setReason("");
      setRevision((n) => n + 1);
      onStatusChanged(message);
    } catch (err: unknown) {
      setToggleError(
        err instanceof AdminRpcError
          ? err.message
          : "No se pudo actualizar el estado del productor.",
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  return (
    <div className="admin-profile-view">
      <div className="admin-profile-topbar">
        <button
          type="button"
          className="admin-page-btn admin-action-link"
          onClick={onBack}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>{t("Volver al listado")}</span>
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

      {!loading && profile && (
        <>
          <header className="admin-panel admin-profile-header">
            <div className="admin-profile-title-block">
              <div className="admin-profile-heading">
                <h1 lang="" translate="no">
                  {profile.name}
                </h1>
                <span
                  className={
                    profile.active ? "admin-status-text on" : "admin-status-text off"
                  }
                >
                  {profile.active ? t("Activo") : t("Pausado")}
                </span>
              </div>
              <p className="admin-profile-meta" lang="" translate="no">
                {[
                  profile.location,
                  profile.seller_type
                    ? t(sellerTypeLabels[profile.seller_type] ?? profile.seller_type)
                    : t("Sin modalidad"),
                  profile.application
                    ? `${t("Aprobación")}: ${t(appStatusLabels[profile.application.status] ?? profile.application.status)}`
                    : t("Sin solicitud vinculada"),
                  profile.ecological ? t("Ecológico") : t("No ecológico"),
                  `${t("Alta")}: ${formatDateTime(profile.created_at)}`,
                ].join(" · ")}
              </p>
            </div>
            <div className="admin-header-controls">
              <button
                type="button"
                className={profile.active ? "admin-page-btn" : "primary"}
                onClick={() => {
                  setToggleError("");
                  setReason("");
                  setToggleOpen(true);
                }}
              >
                {profile.active
                  ? t("Pausar visibilidad")
                  : t("Activar visibilidad")}
              </button>
              <Link
                to="/admin"
                search={{ seccion: "solicitudes" }}
                className="admin-page-btn"
              >
                {t("Aprobación / Revocación")}
              </Link>
            </div>
          </header>

          <div className="admin-alert" role="note">
            <ShieldAlert size={18} aria-hidden="true" />
            <span>
              {t(
                "Pausar un productor mediante active = false no equivale a revocar su autorización comercial. El propietario puede reactivar su visibilidad si conserva su aprobación.",
              )}
            </span>
          </div>

          <div
            className="admin-subnav"
            role="tablist"
            aria-label={t("Secciones de la ficha del productor")}
          >
            {(
              [
                ["resumen", t("Resumen")],
                ["productos", `${t("Productos")} (${profile.products.total})`],
                ["pedidos", `${t("Pedidos")} (${profile.orders.total})`],
                [
                  "recogidas",
                  `${t("Recogidas")} (${profile.pickups.items.length})`,
                ],
                [
                  "resenas",
                  profile.reviews.available
                    ? `${t("Reseñas")} (${profile.reviews.total})`
                    : t("Reseñas"),
                ],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={
                  tab === key ? "admin-subnav-link active" : "admin-subnav-link"
                }
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === "resumen" && (
            <div className="admin-profile-stack">
              <section className="admin-panel">
                <h2>{t("Información general")}</h2>
                <dl className="admin-detail-grid admin-profile-dl">
                  <div>
                    <dt>{t("Localidad")}</dt>
                    <dd lang="" translate="no">
                      {profile.location}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Tipo de productor")}</dt>
                    <dd>
                      {profile.seller_type
                        ? t(sellerTypeLabels[profile.seller_type] ?? profile.seller_type)
                        : t("Sin especificar")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Estado de actividad")}</dt>
                    <dd>
                      {profile.active
                        ? t("Activo en tienda")
                        : t("Pausado (oculto en tienda)")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Fecha de registro")}</dt>
                    <dd className="admin-tabular">
                      {formatDateTime(profile.created_at)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Información ecológica")}</dt>
                    <dd>
                      {profile.ecological
                        ? t("Declarado como ecológico")
                        : t("No declarado como ecológico")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Información Eusko")}</dt>
                    <dd>
                      {profile.eusko_notes || profile.eusko_digital
                        ? [
                            profile.eusko_notes ? t("Billetes") : "",
                            profile.eusko_digital ? t("Digital") : "",
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : t("No acepta / no declarado")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Propietario (ID)")}</dt>
                    <dd className="admin-mono" title={profile.owner_id}>
                      {formatShortId(profile.owner_id)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Aprobación comercial")}</dt>
                    <dd>
                      {profile.application
                        ? `${t(appStatusLabels[profile.application.status] ?? profile.application.status)}${profile.application.legacy ? " · Legacy" : ""}`
                        : t("Sin solicitud registrada")}
                    </dd>
                  </div>
                </dl>
                {profile.description && (
                  <p className="admin-profile-desc" lang="" translate="no">
                    {profile.description}
                  </p>
                )}
              </section>

              <section className="admin-panel">
                <h2>{t("Actividad comercial")}</h2>
                <div className="admin-profile-metrics">
                  <div>
                    <span className="admin-kpi-label">{t("Volumen completado")}</span>
                    <strong className="admin-profile-metric-val admin-tabular">
                      {profile.revenue.available
                        ? formatEuroCents(profile.revenue.gross_cents_all)
                        : t("No disponible")}
                    </strong>
                    <span className="admin-kpi-meta">
                      {profile.revenue.available
                        ? `${profile.revenue.sales_count_all} ${t("ventas válidas")}`
                        : ""}
                    </span>
                  </div>
                  <div>
                    <span className="admin-kpi-label">{t("Productos")}</span>
                    <strong className="admin-profile-metric-val admin-tabular">
                      {profile.products.active}
                    </strong>
                    <span className="admin-kpi-meta">
                      {`${profile.products.available_in_stock} ${t("disp.")} · ${profile.products.sold_out_active} ${t("agot.")} · ${profile.products.hidden} ${t("ocultos")}`}
                    </span>
                  </div>
                  <div>
                    <span className="admin-kpi-label">{t("Pedidos")}</span>
                    <strong className="admin-profile-metric-val admin-tabular">
                      {profile.orders.total}
                    </strong>
                    <span className="admin-kpi-meta">
                      {`${profile.orders.pending} ${t("pend.")} · ${profile.orders.completed} ${t("compl.")} · ${profile.orders.cancelled} ${t("canc.")}`}
                    </span>
                  </div>
                  <div>
                    <span className="admin-kpi-label">{t("Valoración")}</span>
                    <strong className="admin-profile-metric-val admin-tabular">
                      {profile.reviews.available && profile.reviews.average !== null
                        ? `${profile.reviews.average.toFixed(1)} / 5`
                        : "—"}
                    </strong>
                    <span className="admin-kpi-meta">
                      {profile.reviews.available
                        ? `${profile.reviews.total} ${profile.reviews.total === 1 ? t("reseña") : t("reseñas")}`
                        : t("No disponible")}
                    </span>
                  </div>
                </div>

                {profile.revenue.available && (
                  <div className="admin-profile-divider">
                    <h3>{t("Evolución de ventas (90 días)")}</h3>
                    <MiniSalesChart
                      series={profile.revenue.series}
                      periodDays={profile.period_days}
                    />
                  </div>
                )}
              </section>

              <div className="admin-lower-grid">
                <section className="admin-panel">
                  <div className="admin-section-head">
                    <h2>{t("Valoraciones")}</h2>
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setTab("resenas")}
                    >
                      {t("Ver todas")}
                    </button>
                  </div>
                  {!profile.reviews.available ? (
                    <p className="admin-chart-empty">
                      {t("Tabla de reseñas no disponible en este esquema.")}
                    </p>
                  ) : profile.reviews.total === 0 ? (
                    <p className="admin-chart-empty">
                      {t("Este productor todavía no tiene reseñas.")}
                    </p>
                  ) : (
                    <StarDistribution
                      distribution={profile.reviews.distribution}
                      total={profile.reviews.total}
                    />
                  )}
                </section>

                <section className="admin-panel">
                  <h2>{t("Actividad reciente")}</h2>
                  {profile.recent_activity.length === 0 ? (
                    <p className="admin-chart-empty">
                      {t("Sin actividad comercial registrada para este productor.")}
                    </p>
                  ) : (
                    <ul className="admin-activity-feed">
                      {profile.recent_activity.map((ev) => (
                        <li
                          key={`${ev.kind}-${ev.entity_id}`}
                          className="admin-activity-row"
                        >
                          <div className="admin-activity-main">
                            <span className="admin-activity-kind">
                              {t(activityLabels[ev.kind])}
                            </span>
                            <strong>
                              {ev.title || formatShortId(ev.entity_id)}
                            </strong>
                            {(ev.amount_cents !== null || ev.rating !== null) && (
                              <span className="admin-activity-meta">
                                {[
                                  ev.amount_cents !== null
                                    ? formatEuroCents(ev.amount_cents)
                                    : "",
                                  ev.rating !== null ? `${ev.rating}/5` : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            )}
                          </div>
                          <time
                            dateTime={ev.occurred_at}
                            className="admin-activity-time admin-tabular"
                          >
                            {formatDateTime(ev.occurred_at)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </div>
            </div>
          )}

          {tab === "productos" && (
            <section className="admin-panel">
              <div className="admin-section-head">
                <div>
                  <h2>{t("Productos del productor")}</h2>
                  <p className="admin-chart-sub">
                    {`${profile.products.active} ${t("publicados")} · ${profile.products.available_in_stock} ${t("disponibles")} · ${profile.products.sold_out_active} ${t("agotados")} · ${profile.products.hidden} ${t("ocultos")}`}
                  </p>
                </div>
                <Link
                  to="/admin"
                  search={{ seccion: "productos", productor: profile.id }}
                  className="admin-page-btn"
                >
                  {t("Ver todos en Productos")}
                </Link>
              </div>
              {profile.products.items.length === 0 ? (
                <p className="admin-chart-empty">
                  {t("Este productor todavía no ha añadido productos.")}
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{t("Producto")}</th>
                        <th>{t("Categoría")}</th>
                        <th>{t("Precio")}</th>
                        <th>{t("Stock")}</th>
                        <th>{t("Disponibilidad")}</th>
                        <th>{t("Estado")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.products.items.map((pr) => (
                        <tr key={pr.id}>
                          <td lang="" translate="no">
                            <Link
                              to="/admin"
                              search={{
                                seccion: "productos",
                                productor: profile.id,
                                producto: pr.id,
                              }}
                              className="admin-inline-link"
                            >
                              {pr.name}
                            </Link>
                          </td>
                          <td>{pr.category}</td>
                          <td className="admin-tabular">
                            {formatEuroCents(pr.price_cents)} / {pr.unit}
                          </td>
                          <td className="admin-tabular">{pr.stock_units}</td>
                          <td>
                            {t(availabilityLabels[pr.availability] ?? pr.availability)}
                          </td>
                          <td>{pr.active ? t("Publicado") : t("Oculto")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {profile.products.total > profile.products.items.length && (
                <p className="admin-card-detail">
                  {`${t("Mostrando los primeros")} ${profile.products.items.length} ${t("de")} ${profile.products.total}.`}
                </p>
              )}
            </section>
          )}

          {tab === "pedidos" && (
            <section className="admin-panel">
              <div className="admin-section-head">
                <div>
                  <h2>{t("Pedidos recientes")}</h2>
                  <p className="admin-chart-sub">
                    {`${profile.orders.pending} ${t("pendientes")} · ${profile.orders.completed} ${t("completados")} · ${profile.orders.cancelled} ${t("cancelados")}`}
                  </p>
                </div>
                <Link
                  to="/admin"
                  search={{ seccion: "pedidos", productor: profile.id }}
                  className="admin-page-btn"
                >
                  {t("Ver todos en Pedidos")}
                </Link>
              </div>
              {profile.orders.items.length === 0 ? (
                <p className="admin-chart-empty">
                  {t("Este productor todavía no ha recibido pedidos.")}
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{t("Ref.")}</th>
                        <th>{t("Estado")}</th>
                        <th>{t("Importe")}</th>
                        <th>{t("Preferencia")}</th>
                        <th>{t("Creado")}</th>
                        <th>{t("Recogida")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {profile.orders.items.map((o) => (
                        <tr key={o.id}>
                          <td className="admin-mono" title={o.id}>
                            <Link
                              to="/admin"
                              search={{
                                seccion: "pedidos",
                                productor: profile.id,
                                pedido: o.id,
                              }}
                              className="admin-inline-link"
                            >
                              {formatShortId(o.id)}
                            </Link>
                          </td>
                          <td>{o.status}</td>
                          <td className="admin-tabular">
                            {formatEuroCents(o.total_cents)}
                          </td>
                          <td>{o.payment_preference ?? "EUR"}</td>
                          <td className="admin-tabular">
                            {formatDateTime(o.created_at)}
                          </td>
                          <td className="admin-tabular">
                            {formatDateTime(o.pickup_starts_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {tab === "recogidas" && (
            <section className="admin-panel">
              <div className="admin-section-head">
                <div>
                  <h2>{t("Recogidas y franjas")}</h2>
                  <p className="admin-chart-sub">
                    {profile.pickups.generated_slots_supported
                      ? `${profile.pickups.active_manual_upcoming} ${t("franjas manuales futuras")} · ${profile.pickups.active_generated_upcoming} ${t("franjas automáticas futuras")}`
                      : `${profile.pickups.active_manual_upcoming} ${t("franjas futuras activas")}`}
                  </p>
                </div>
                <Link
                  to="/admin"
                  search={{ seccion: "recogidas", productor: profile.id }}
                  className="admin-page-btn"
                >
                  {t("Abrir agenda de recogidas")}
                </Link>
              </div>
              {profile.pickups.items.length === 0 ? (
                <p className="admin-chart-empty">
                  {t("No hay recogidas pendientes para este productor.")}
                </p>
              ) : (
                <ul className="admin-activity-feed">
                  {profile.pickups.items.map((pk) => (
                    <li className="admin-activity-row" key={pk.id}>
                      <div className="admin-activity-main">
                        <span
                          className={
                            pk.overdue
                              ? "admin-severity urgent"
                              : "admin-activity-kind"
                          }
                        >
                          {pk.overdue ? t("Vencida") : t("Prevista")}
                        </span>
                        <Link
                          to="/admin"
                          search={{
                            seccion: "pedidos",
                            productor: profile.id,
                            pedido: pk.id,
                          }}
                          className="admin-mono admin-inline-link"
                          title={pk.id}
                        >
                          {formatShortId(pk.id)}
                        </Link>
                        <span className="admin-activity-meta">
                          {`${formatEuroCents(pk.total_cents)} · ${formatDateTime(pk.pickup_starts_at)} — ${formatDateTime(pk.pickup_ends_at)}`}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {tab === "resenas" && (
            <section className="admin-panel">
              <div className="admin-section-head">
                <div>
                  <h2>{t("Reseñas del productor")}</h2>
                  <p className="admin-chart-sub">
                    {profile.reviews.available && profile.reviews.total > 0
                      ? `${profile.reviews.average?.toFixed(2) ?? "—"} / 5 · ${profile.reviews.total} ${profile.reviews.total === 1 ? t("reseña") : t("reseñas")}`
                      : t("Valoraciones vinculadas a pedidos completados.")}
                  </p>
                </div>
                <span className="admin-pending-note">
                  {t("Moderación en Bloque 5")}
                </span>
              </div>
              {!profile.reviews.available ? (
                <p className="admin-chart-empty">
                  {t("Tabla de reseñas no disponible en este esquema.")}
                </p>
              ) : profile.reviews.total === 0 ? (
                <p className="admin-chart-empty">
                  {t("Este productor todavía no tiene reseñas.")}
                </p>
              ) : (
                <>
                  <StarDistribution
                    distribution={profile.reviews.distribution}
                    total={profile.reviews.total}
                  />
                  <ul className="admin-activity-feed">
                    {profile.reviews.items.map((rv) => (
                      <li className="admin-activity-row" key={rv.id}>
                        <div className="admin-activity-main">
                          <span className="admin-activity-kind admin-tabular">
                            {`${rv.rating} / 5`}
                            {rv.comment_hidden ? ` · ${t("Comentario oculto")}` : ""}
                          </span>
                          <span className="admin-activity-meta">
                            {rv.comment || t("Sin comentario")}
                          </span>
                        </div>
                        <time
                          dateTime={rv.created_at}
                          className="admin-activity-time admin-tabular"
                        >
                          {formatDateTime(rv.created_at)}
                        </time>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}
        </>
      )}

      {toggleOpen && profile && (
        <Modal
          title={
            profile.active
              ? t("Pausar visibilidad del productor")
              : t("Activar visibilidad del productor")
          }
          close={() => {
            if (!saving) setToggleOpen(false);
          }}
        >
          <div className="admin-detail-stack">
            <div className="admin-alert">
              <ShieldAlert size={18} aria-hidden="true" />
              <span>
                {profile.active
                  ? t(
                      "Pausar mediante active = false oculta la tienda y pausa sus franjas automáticas, pero no revoca su autorización comercial ni altera pedidos, ventas, productos o stock.",
                    )
                  : t(
                      "Activar vuelve a mostrar la tienda y regenera sus franjas automáticas. No modifica pedidos ni aprobaciones.",
                    )}
              </span>
            </div>
            {toggleError && (
              <div className="admin-alert error" role="alert">
                <AlertCircle size={18} aria-hidden="true" />
                <span>{toggleError}</span>
              </div>
            )}
            <label className="admin-field" htmlFor="producer-profile-reason">
              {t("Motivo obligatorio (1–500 caracteres)")}
              <textarea
                id="producer-profile-reason"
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
                {profile.active
                  ? t("Confirmar pausa")
                  : t("Confirmar activación")}
              </button>
              <button
                type="button"
                className="text-button"
                disabled={saving}
                onClick={() => setToggleOpen(false)}
              >
                {t("Cancelar")}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
