import { Link } from "@tanstack/react-router";
import { AlertCircle, RefreshCw } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import {
  AdminRpcError,
  fetchAdminFinanceEntries,
  fetchAdminFinanceOverview,
  fetchAdminProducerOptions,
  formatBpsPercent,
  formatDateTime,
  formatEuroCents,
  formatMonthKey,
  formatShortId,
  type AdminFinanceEntriesPage,
  type AdminFinanceMonthPoint,
  type AdminFinanceOverview,
  type AdminFinanceRecordStatus,
  type AdminFinanceStatusFilter,
  type AdminProducerOption,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

const pageSizes = [25, 50, 100] as const;
const monthOptions: (3 | 6 | 12)[] = [3, 6, 12];

const statusOptions: { key: AdminFinanceStatusFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "active", label: "Activos" },
  { key: "voided", label: "Anuladas" },
  { key: "with_commission", label: "Con comisión > 0" },
  { key: "pending_collection", label: "Pendiente de cobro" },
  { key: "collected", label: "Registrados/cobrados" },
];

function recordStatusInfo(status: AdminFinanceRecordStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "voided":
      return { label: "Anulada", className: "admin-status-text off" };
    case "zero_rate":
      return { label: "Sin comisión (0 %)", className: "admin-tag legacy" };
    case "collected":
      return { label: "Registrado", className: "admin-status-text on" };
    case "partial_collection":
      return { label: "Cobro parcial", className: "admin-severity warn" };
    case "pending_collection":
      return { label: "Pendiente de cobro", className: "admin-severity warn" };
  }
}

function MonthlyVolumeChart({ series }: { series: AdminFinanceMonthPoint[] }) {
  useLanguage();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const maxGross = Math.max(...series.map((p) => p.gross_cents), 0);

  if (maxGross === 0) {
    return (
      <div className="admin-chart-block">
        <div className="admin-chart-head">
          <div>
            <h3>{t("Evolución mensual de ventas")}</h3>
            <p className="admin-chart-sub">
              {t("Volumen bruto de productores (ventas no anuladas).")}
            </p>
          </div>
        </div>
        <p className="admin-chart-empty">
          {t("No hay ventas completadas registradas en los meses seleccionados.")}
        </p>
      </div>
    );
  }

  const width = 520;
  const height = 190;
  const padLeft = 56;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const step = innerW / Math.max(1, series.length);
  const barW = Math.min(40, Math.max(10, step * 0.62));
  const yMid = Math.round(maxGross / 2);
  const tickIndices = Array.from(
    new Set([0, Math.floor((series.length - 1) / 2), series.length - 1]),
  );
  const activePoint = activeIndex !== null ? series[activeIndex] : null;

  return (
    <div className="admin-chart-block">
      <div className="admin-chart-head">
        <div>
          <h3>{t("Evolución mensual de ventas")}</h3>
          <p className="admin-chart-sub">
            {t("Volumen bruto de productores (ventas no anuladas).")}
          </p>
        </div>
      </div>
      <div className="admin-svg-wrap">
        <svg
          className="admin-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("Gráfico de evolución mensual de ventas de productores")}
        >
          {[0, yMid, maxGross].map((val) => {
            const y = padTop + innerH - (val / maxGross) * innerH;
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e7e1d5"
                  strokeDasharray={val === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="admin-axis-text"
                >
                  {formatEuroCents(val)}
                </text>
              </g>
            );
          })}

          {series.map((point, idx) => {
            const x = padLeft + idx * step + (step - barW) / 2;
            const barH = (point.gross_cents / maxGross) * innerH;
            const y = padTop + innerH - barH;
            const isSelected = activeIndex === idx;
            return (
              <g
                key={point.month}
                className="admin-bar-group"
                tabIndex={0}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
                onFocus={() => setActiveIndex(idx)}
                onBlur={() => setActiveIndex(null)}
                aria-label={`${formatMonthKey(point.month)}: ${formatEuroCents(point.gross_cents)}, ${point.sales_count} ventas`}
              >
                <rect
                  x={padLeft + idx * step}
                  y={padTop}
                  width={step}
                  height={innerH}
                  fill={isSelected ? "rgba(61, 88, 45, 0.08)" : "transparent"}
                />
                {point.gross_cents > 0 && (
                  <rect
                    x={x}
                    y={y}
                    width={barW}
                    height={Math.max(2, barH)}
                    rx={3}
                    fill="#1e3b2a"
                  />
                )}
              </g>
            );
          })}

          {tickIndices.map((idx) => (
            <text
              key={series[idx].month}
              x={padLeft + idx * step + step / 2}
              y={height - 8}
              textAnchor="middle"
              className="admin-axis-text"
            >
              {formatMonthKey(series[idx].month)}
            </text>
          ))}
        </svg>
      </div>
      <div className="admin-chart-readout" aria-live="polite">
        {activePoint ? (
          <span>
            <strong>{formatMonthKey(activePoint.month)}</strong>
            {` · ${formatEuroCents(activePoint.gross_cents)} · ${activePoint.sales_count} ${t("ventas")}`}
          </span>
        ) : (
          <span>
            {t("Pasa el cursor o enfoca un mes para ver el importe exacto.")}
          </span>
        )}
      </div>
    </div>
  );
}

function MonthlyCommissionsChart({
  series,
}: {
  series: AdminFinanceMonthPoint[];
}) {
  useLanguage();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const maxVal = Math.max(
    ...series.map((p) =>
      Math.max(
        0,
        p.commission_effective_cents,
        p.commission_collected_cents,
      ),
    ),
    0,
  );

  if (maxVal === 0) {
    return (
      <div className="admin-chart-block">
        <div className="admin-chart-head">
          <div>
            <h3>{t("Comisiones registradas por mes")}</h3>
            <p className="admin-chart-sub">
              {t("Solo importes reales de uzta_sales y uzta_commission_events.")}
            </p>
          </div>
        </div>
        <p className="admin-chart-empty">
          {t(
            "No hay comisiones registradas (0 €). Con la configuración actual al 0 %, UZTA no genera ingresos por comisión.",
          )}
        </p>
      </div>
    );
  }

  const width = 520;
  const height = 190;
  const padLeft = 56;
  const padRight = 14;
  const padTop = 14;
  const padBottom = 30;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const step = innerW / Math.max(1, series.length);
  const pairW = Math.min(38, Math.max(12, step * 0.68));
  const barW = Math.max(5, (pairW - 2) / 2);
  const yMid = Math.round(maxVal / 2);
  const tickIndices = Array.from(
    new Set([0, Math.floor((series.length - 1) / 2), series.length - 1]),
  );
  const activePoint = activeIndex !== null ? series[activeIndex] : null;

  return (
    <div className="admin-chart-block">
      <div className="admin-chart-head">
        <div>
          <h3>{t("Comisiones registradas por mes")}</h3>
          <p className="admin-chart-sub">
            {t("Efectiva (calculada + ajustes) frente a eventos manuales de cobro.")}
          </p>
        </div>
        <div className="admin-chart-legend">
          <span className="admin-legend-item">
            <span className="admin-legend-swatch effective" aria-hidden="true" />
            {t("Efectiva")}
          </span>
          <span className="admin-legend-item">
            <span className="admin-legend-swatch collected" aria-hidden="true" />
            {t("Eventos cobro")}
          </span>
        </div>
      </div>
      <div className="admin-svg-wrap">
        <svg
          className="admin-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={t("Gráfico mensual de comisiones registradas de UZTA")}
        >
          {[0, yMid, maxVal].map((val) => {
            const y = padTop + innerH - (val / maxVal) * innerH;
            return (
              <g key={val}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#e7e1d5"
                  strokeDasharray={val === 0 ? undefined : "3 3"}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="admin-axis-text"
                >
                  {formatEuroCents(val)}
                </text>
              </g>
            );
          })}

          {series.map((point, idx) => {
            const startX = padLeft + idx * step + (step - pairW) / 2;
            const effVal = Math.max(0, point.commission_effective_cents);
            const colVal = Math.max(0, point.commission_collected_cents);
            const effH = (effVal / maxVal) * innerH;
            const colH = (colVal / maxVal) * innerH;
            const isSelected = activeIndex === idx;
            return (
              <g
                key={point.month}
                className="admin-bar-group"
                tabIndex={0}
                onMouseEnter={() => setActiveIndex(idx)}
                onMouseLeave={() => setActiveIndex(null)}
                onFocus={() => setActiveIndex(idx)}
                onBlur={() => setActiveIndex(null)}
                aria-label={`${formatMonthKey(point.month)}: efectiva ${formatEuroCents(point.commission_effective_cents)}, cobrada ${formatEuroCents(point.commission_collected_cents)}`}
              >
                <rect
                  x={padLeft + idx * step}
                  y={padTop}
                  width={step}
                  height={innerH}
                  fill={isSelected ? "rgba(61, 88, 45, 0.08)" : "transparent"}
                />
                {effVal > 0 && (
                  <rect
                    x={startX}
                    y={padTop + innerH - effH}
                    width={barW}
                    height={Math.max(2, effH)}
                    rx={2}
                    fill="#3d582d"
                  />
                )}
                {colVal > 0 && (
                  <rect
                    x={startX + barW + 2}
                    y={padTop + innerH - colH}
                    width={barW}
                    height={Math.max(2, colH)}
                    rx={2}
                    fill="#8ba56f"
                  />
                )}
              </g>
            );
          })}

          {tickIndices.map((idx) => (
            <text
              key={series[idx].month}
              x={padLeft + idx * step + step / 2}
              y={height - 8}
              textAnchor="middle"
              className="admin-axis-text"
            >
              {formatMonthKey(series[idx].month)}
            </text>
          ))}
        </svg>
      </div>
      <div className="admin-chart-readout" aria-live="polite">
        {activePoint ? (
          <span>
            <strong>{formatMonthKey(activePoint.month)}</strong>
            {` · ${t("Efectiva")}: ${formatEuroCents(activePoint.commission_effective_cents)} · ${t("Eventos cobro")}: ${formatEuroCents(activePoint.commission_collected_cents)}`}
          </span>
        ) : (
          <span>
            {t("Pasa el cursor o enfoca un mes para ver el desglose exacto.")}
          </span>
        )}
      </div>
    </div>
  );
}

export function AdminFinancePanel() {
  useLanguage();
  const [months, setMonths] = useState<3 | 6 | 12>(6);
  const [includeExamples, setIncludeExamples] = useState(false);
  const [revision, setRevision] = useState(0);

  const [overview, setOverview] = useState<AdminFinanceOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState("");

  const [producerOptions, setProducerOptions] = useState<AdminProducerOption[]>(
    [],
  );
  const [query, setQuery] = useState("");
  const [producerId, setProducerId] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<AdminFinanceStatusFilter>("all");
  const [limit, setLimit] = useState<number>(25);
  const [applied, setApplied] = useState({
    query: "",
    producerId: "",
    status: "all" as AdminFinanceStatusFilter,
    limit: 25,
    offset: 0,
  });

  const [entriesPage, setEntriesPage] =
    useState<AdminFinanceEntriesPage | null>(null);
  const [entriesLoading, setEntriesLoading] = useState(true);
  const [entriesError, setEntriesError] = useState("");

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
    setOverviewLoading(true);
    setOverviewError("");
    void fetchAdminFinanceOverview({ months, includeExamples })
      .then((res) => {
        if (active) setOverview(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setOverview(null);
        setOverviewError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar el resumen financiero.",
        );
      })
      .finally(() => {
        if (active) setOverviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [months, includeExamples, revision]);

  useEffect(() => {
    let active = true;
    setEntriesLoading(true);
    setEntriesError("");
    void fetchAdminFinanceEntries({
      query: applied.query,
      producerId: applied.producerId || null,
      status: applied.status,
      includeExamples,
      limit: applied.limit,
      offset: applied.offset,
    })
      .then((res) => {
        if (active) setEntriesPage(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setEntriesPage(null);
        setEntriesError(
          err instanceof AdminRpcError
            ? err.message
            : "No se pudo cargar el historial financiero.",
        );
      })
      .finally(() => {
        if (active) setEntriesLoading(false);
      });
    return () => {
      active = false;
    };
  }, [applied, includeExamples, revision]);

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setApplied((prev) => ({
      ...prev,
      query: query.trim(),
      producerId,
      status: statusFilter,
      limit,
      offset: 0,
    }));
  }

  function resetFilters() {
    setQuery("");
    setProducerId("");
    setStatusFilter("all");
    setLimit(25);
    setApplied({
      query: "",
      producerId: "",
      status: "all",
      limit: 25,
      offset: 0,
    });
  }

  const currentPage = Math.floor(applied.offset / applied.limit) + 1;
  const totalPages = entriesPage
    ? Math.max(1, Math.ceil(entriesPage.total / applied.limit))
    : 1;

  return (
    <>
      <header className="admin-header">
        <div>
          <h1>{t("Finanzas")}</h1>
          <p>
            {t(
              "Vista de solo consulta que separa el volumen comercial de los productores de los ingresos registrados por UZTA.",
            )}
          </p>
        </div>
        <div className="admin-header-controls">
          <div
            className="admin-segmented"
            role="group"
            aria-label={t("Ventana mensual")}
          >
            {monthOptions.map((m) => (
              <button
                key={m}
                type="button"
                className={
                  months === m ? "admin-seg-btn active" : "admin-seg-btn"
                }
                aria-pressed={months === m}
                onClick={() => setMonths(m)}
              >
                {`${m} ${t("meses")}`}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={
              includeExamples
                ? "admin-example-toggle active"
                : "admin-example-toggle"
            }
            aria-pressed={includeExamples}
            onClick={() => {
              setIncludeExamples((prev) => !prev);
              setApplied((curr) => ({ ...curr, offset: 0 }));
            }}
          >
            {includeExamples
              ? t("Incluyendo ejemplos")
              : t("Sin datos de ejemplo")}
          </button>
          <button
            type="button"
            className="admin-refresh-btn"
            disabled={overviewLoading || entriesLoading}
            onClick={() => setRevision((n) => n + 1)}
          >
            <RefreshCw size={15} aria-hidden="true" />
            <span>{t("Actualizar")}</span>
          </button>
        </div>
      </header>

      <div className="admin-alert" role="note">
        <AlertCircle size={18} aria-hidden="true" />
        <span>
          {t(
            "Alcance real de la base de datos: no existen tablas de facturas, ni de transferencias bancarias/pagos a productores, ni pasarela de pago automática. Esta pantalla muestra únicamente actividad comercial (uzta_sales) y eventos de comisión registrados manualmente (uzta_commission_events).",
          )}
        </span>
      </div>

      {overviewLoading && (
        <div className="admin-panel" role="status">
          <SkeletonLines />
        </div>
      )}

      {!overviewLoading && overviewError && (
        <div className="admin-alert error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>{t(overviewError)}</span>
        </div>
      )}

      {!overviewLoading && overview && (
        <>
          {overview.examples.detected_sales > 0 && (
            <div className="admin-examples-note" role="status">
              {includeExamples
                ? `${t("Incluyendo ventas de ejemplo en los totales")}: ${overview.examples.detected_sales}.`
                : `${t("Excluidas de los totales")}: ${overview.examples.detected_sales} ${t("venta(s) de ejemplo")}.`}
            </div>
          )}

          {!overview.sales_available ? (
            <div className="admin-panel">
              <h2>{t("Ventas de productores")}</h2>
              <p className="admin-chart-empty">
                {t(
                  "No disponible: la tabla public.uzta_sales no existe en este esquema.",
                )}
              </p>
            </div>
          ) : (
            <>
              <section
                className="admin-finance-section"
                aria-label={t("Ventas de productores")}
              >
                <div className="admin-finance-section-head">
                  <h2>{t("1. Ventas de productores")}</h2>
                  <p>
                    {t(
                      "Importes comerciales de pedidos completados (excluye ventas anuladas). No son ingresos de UZTA.",
                    )}
                  </p>
                </div>
                <div className="admin-kpi-strip">
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {t("Volumen bruto histórico")}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {formatEuroCents(overview.producer_sales.gross_cents_all)}
                    </span>
                    <span className="admin-kpi-meta admin-tabular">
                      {`${overview.producer_sales.completed_sales_all} ${t("ventas no anuladas")}`}
                    </span>
                  </div>
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {t("Neto de productores")}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {formatEuroCents(
                        overview.producer_sales.seller_net_cents_all,
                      )}
                    </span>
                    <span className="admin-kpi-meta">
                      {t("Bruto menos comisión base")}
                    </span>
                  </div>
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {`${t("Volumen últimos")} ${overview.months} ${t("meses")}`}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {formatEuroCents(
                        overview.producer_sales.gross_cents_period,
                      )}
                    </span>
                    <span className="admin-kpi-meta admin-tabular">
                      {`${overview.producer_sales.completed_sales_period} ${t("ventas en el periodo")}`}
                    </span>
                  </div>
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {t("Ventas anuladas")}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {overview.producer_sales.voided_sales_count}
                    </span>
                    <span className="admin-kpi-meta">
                      {t("Excluidas del bruto y del neto")}
                    </span>
                  </div>
                </div>
              </section>

              <section
                className="admin-finance-section"
                aria-label={t("Ingresos de UZTA")}
              >
                <div className="admin-finance-section-head">
                  <h2>{t("2. Ingresos de UZTA (comisiones registradas)")}</h2>
                  <p>
                    {t(
                      "Calculados exclusivamente a partir de uzta_sales y eventos manuales en uzta_commission_events.",
                    )}
                  </p>
                </div>
                <div className="admin-kpi-strip-3">
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {t("Comisión efectiva acumulada")}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {formatEuroCents(
                        overview.platform_revenue.effective_cents_all,
                      )}
                    </span>
                    <span className="admin-kpi-meta admin-tabular">
                      {[
                        `${t("Base")}: ${formatEuroCents(overview.platform_revenue.base_calculated_cents_all)}`,
                        `${t("Ajustes")}: ${formatEuroCents(overview.platform_revenue.adjusted_cents_all)} (${overview.platform_revenue.adjust_events_count})`,
                      ].join(" · ")}
                    </span>
                  </div>
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {t("Eventos de cobro registrados")}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {formatEuroCents(
                        overview.platform_revenue.collected_events_cents_all,
                      )}
                    </span>
                    <span className="admin-kpi-meta admin-tabular">
                      {`${overview.platform_revenue.collect_events_count} ${t("apunte(s) manual(es) · sin pasarela bancaria")}`}
                    </span>
                  </div>
                  <div className="admin-kpi">
                    <span className="admin-kpi-label">
                      {t("Pendiente de cobro registrado")}
                    </span>
                    <span className="admin-kpi-value admin-tabular">
                      {formatEuroCents(
                        overview.platform_revenue.pending_cents_all,
                      )}
                    </span>
                    <span className="admin-kpi-meta">
                      {t("Sobre ventas no anuladas")}
                    </span>
                  </div>
                </div>
              </section>

              <section className="admin-charts-grid">
                <div className="admin-panel">
                  <MonthlyVolumeChart series={overview.monthly_series} />
                </div>
                <div className="admin-panel">
                  <MonthlyCommissionsChart series={overview.monthly_series} />
                </div>
              </section>
            </>
          )}

          <section
            className="admin-panel"
            aria-label={t("Configuración comercial en solo lectura")}
          >
            <div className="admin-section-head">
              <h2>{t("Configuración comercial actual (solo consulta)")}</h2>
              <span className="admin-tag legacy">{t("Solo lectura")}</span>
            </div>
            {!overview.config_available ? (
              <p className="admin-chart-empty">
                {t(
                  "No disponible: uzta_private.commission_config no existe en este esquema.",
                )}
              </p>
            ) : (
              <>
                <dl className="admin-finance-config-grid">
                  <div>
                    <dt>{t("Comisión global (rate_bps)")}</dt>
                    <dd className="admin-tabular">
                      <strong>{formatBpsPercent(overview.config.rate_bps)}</strong>
                      {overview.config.rate_bps !== null && (
                        <div className="admin-card-detail">
                          {`${overview.config.rate_bps} bps`}
                        </div>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Revisión comercial")}</dt>
                    <dd>
                      {overview.config.commercial_reviewed
                        ? t("Revisada")
                        : t("Pendiente (false)")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Tasas por modalidad")}</dt>
                    <dd className="admin-tabular">
                      {overview.config.rate_bps_professional !== null ||
                      overview.config.rate_bps_private !== null
                        ? [
                            `${t("Prof.")}: ${formatBpsPercent(overview.config.rate_bps_professional)}`,
                            `${t("Part.")}: ${formatBpsPercent(overview.config.rate_bps_private)}`,
                          ].join(" · ")
                        : t("No configuradas (heredan global)")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Último cambio de tasa")}</dt>
                    <dd className="admin-tabular">
                      {overview.config.last_rate_change_at
                        ? formatDateTime(overview.config.last_rate_change_at)
                        : t("Sin cambios registrados")}
                    </dd>
                  </div>
                </dl>

                {overview.config.rate_bps === 0 && (
                  <p className="admin-commission-note">
                    {t(
                      "Actualmente la configuración comercial está al 0 % y pendiente de revisión. UZTA no está registrando una comisión comercial activa. Esta pantalla no permite modificar tipos ni activar comisiones.",
                    )}
                  </p>
                )}

                <p className="admin-commission-note">
                  {t(
                    "3. Simulaciones: no se incluyen proyecciones ni comisiones hipotéticas en esta vista para evitar mezclar estimaciones con los totales reales registrados.",
                  )}
                </p>
              </>
            )}
          </section>
        </>
      )}

      <section
        className="admin-panel"
        aria-label={t("Historial financiero de ventas")}
      >
        <div className="admin-section-head">
          <div>
            <h2>{t("Historial financiero")}</h2>
            <p className="admin-chart-sub">
              {t(
                "Una fila por venta registrada en uzta_sales con sus eventos agregados de comisión.",
              )}
            </p>
          </div>
        </div>

        <form className="admin-block4-filters finance" onSubmit={submitFilters}>
          <label className="admin-field">
            {t("Buscar por pedido, venta o productor")}
            <input
              type="search"
              value={query}
              maxLength={100}
              placeholder={t("Ej. prefijo UUID o nombre…")}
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
                setApplied((prev) => ({
                  ...prev,
                  producerId: next,
                  offset: 0,
                }));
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
            {t("Estado del registro")}
            <select
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value as AdminFinanceStatusFilter;
                setStatusFilter(next);
                setApplied((prev) => ({ ...prev, status: next, offset: 0 }));
              }}
            >
              {statusOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {t(opt.label)}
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
            <button type="submit" className="primary" disabled={entriesLoading}>
              {t("Buscar")}
            </button>
            <button
              type="button"
              className="admin-page-btn"
              disabled={entriesLoading}
              onClick={resetFilters}
            >
              {t("Limpiar")}
            </button>
          </div>
        </form>

        {entriesLoading && (
          <div role="status">
            <SkeletonLines />
          </div>
        )}

        {!entriesLoading && entriesError && (
          <div className="admin-alert error" role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{t(entriesError)}</span>
          </div>
        )}

        {!entriesLoading && entriesPage && (
          <>
            {!entriesPage.sales_available ? (
              <p className="admin-chart-empty">
                {t("No disponible: la tabla uzta_sales no existe.")}
              </p>
            ) : entriesPage.items.length === 0 ? (
              <p className="admin-chart-empty">
                {t("No hay registros financieros para los filtros seleccionados.")}
              </p>
            ) : (
              <>
                <div className="admin-table-wrap">
                  <table className="admin-table admin-table-wide">
                    <thead>
                      <tr>
                        <th>{t("Fecha")}</th>
                        <th>{t("Pedido / Venta")}</th>
                        <th>{t("Productor")}</th>
                        <th>{t("Base (bruto)")}</th>
                        <th>{t("Comisión registrada")}</th>
                        <th>{t("Cobro manual")}</th>
                        <th>{t("Estado del registro")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entriesPage.items.map((row) => {
                        const info = recordStatusInfo(row.record_status);
                        return (
                          <tr key={row.sale_id}>
                            <td
                              className="admin-tabular"
                              style={{ whiteSpace: "nowrap" }}
                            >
                              {formatDateTime(row.completed_at)}
                            </td>
                            <td className="admin-mono">
                              <Link
                                to="/admin"
                                search={{
                                  seccion: "pedidos",
                                  pedido: row.order_id,
                                }}
                                className="admin-inline-link"
                              >
                                {formatShortId(row.order_id)}
                              </Link>
                              <div className="admin-card-detail">
                                {`${t("Venta")}: ${formatShortId(row.sale_id)}`}
                                {row.is_example ? ` · ${t("Ejemplo")}` : ""}
                              </div>
                            </td>
                            <td>
                              <Link
                                to="/admin"
                                search={{
                                  seccion: "productores",
                                  productor: row.producer_id,
                                }}
                                className="admin-inline-link"
                              >
                                {row.producer_name}
                              </Link>
                            </td>
                            <td className="admin-tabular">
                              {formatEuroCents(row.gross_cents)}
                              <div className="admin-card-detail">
                                {`${t("Neto")}: ${formatEuroCents(row.seller_net_cents)}`}
                              </div>
                            </td>
                            <td className="admin-tabular">
                              {formatEuroCents(row.effective_commission_cents)}
                              <div className="admin-card-detail">
                                {formatBpsPercent(row.rate_bps)}
                                {row.adjusted_cents !== 0
                                  ? ` · ${t("Aj.")}: ${formatEuroCents(row.adjusted_cents)}`
                                  : ""}
                              </div>
                            </td>
                            <td className="admin-tabular">
                              {formatEuroCents(row.collected_cents)}
                              {row.pending_cents > 0 && (
                                <div className="admin-card-detail">
                                  {`${t("Pend.")}: ${formatEuroCents(row.pending_cents)}`}
                                </div>
                              )}
                            </td>
                            <td>
                              <span className={info.className}>
                                {t(info.label)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="admin-audit-cards">
                  {entriesPage.items.map((row) => {
                    const info = recordStatusInfo(row.record_status);
                    return (
                      <article className="admin-audit-card" key={row.sale_id}>
                        <div className="admin-audit-card-head">
                          <Link
                            to="/admin"
                            search={{
                              seccion: "pedidos",
                              pedido: row.order_id,
                            }}
                            className="admin-inline-link admin-mono"
                          >
                            {formatShortId(row.order_id)}
                          </Link>
                          <span className={info.className}>
                            {t(info.label)}
                          </span>
                        </div>
                        <div className="admin-card-detail">
                          {`${row.producer_name} · ${formatDateTime(row.completed_at)}`}
                        </div>
                        <div className="admin-card-detail admin-tabular">
                          {[
                            `${t("Base")}: ${formatEuroCents(row.gross_cents)}`,
                            `${t("Com.")}: ${formatEuroCents(row.effective_commission_cents)} (${formatBpsPercent(row.rate_bps)})`,
                            `${t("Cobro")}: ${formatEuroCents(row.collected_cents)}`,
                          ].join(" · ")}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </>
            )}

            <div className="admin-pagination">
              <span className="admin-tabular">
                {`${t("Total")}: ${entriesPage.total} · ${t("Página")} ${currentPage} / ${totalPages}`}
              </span>
              <div className="admin-pagination-controls">
                <button
                  type="button"
                  className="admin-page-btn"
                  disabled={entriesLoading || applied.offset === 0}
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
                  disabled={entriesLoading || !entriesPage.has_more}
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
      </section>
    </>
  );
}
