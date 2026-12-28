import { useState } from "react";
import {
  formatEuroCents,
  formatShortDay,
  type DashboardSeriesPoint,
} from "../../lib/admin";
import { t, useLanguage } from "../../lib/language";

function pickAxisIndices(length: number): number[] {
  if (length <= 0) return [];
  if (length <= 7) return Array.from({ length }, (_, i) => i);
  const last = length - 1;
  const mid = Math.floor(last / 2);
  if (length <= 31) {
    return [0, Math.floor(last / 3), Math.floor((last * 2) / 3), last];
  }
  return [0, Math.floor(last / 4), mid, Math.floor((last * 3) / 4), last];
}

export function OrdersEvolutionChart({
  series,
  periodDays,
}: {
  series: DashboardSeriesPoint[];
  periodDays: 7 | 30 | 90;
}) {
  useLanguage();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const maxTotal = Math.max(
    1,
    ...series.map((p) => p.orders_total),
  );
  const totalInPeriod = series.reduce((sum, p) => sum + p.orders_total, 0);
  const activePoint =
    selectedIndex !== null ? series[selectedIndex] ?? null : null;

  const width = 640;
  const height = 180;
  const padTop = 14;
  const padRight = 10;
  const padBottom = 26;
  const padLeft = 30;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const step = series.length > 0 ? plotW / series.length : plotW;
  const barW = Math.max(3, Math.min(28, step * 0.68));
  const axisTicks = pickAxisIndices(series.length);

  const yTicks = maxTotal === 1 ? [0, 1] : [0, Math.ceil(maxTotal / 2), maxTotal];

  return (
    <div className="admin-chart-block">
      <div className="admin-chart-head">
        <div>
          <h3>{t("Evolución de pedidos")}</h3>
          <p className="admin-chart-sub">
            {`${t("Últimos")} ${periodDays} ${t("días")} · ${totalInPeriod} ${totalInPeriod === 1 ? t("pedido") : t("pedidos")}`}
          </p>
        </div>
        <div className="admin-chart-legend" aria-hidden="true">
          <span className="admin-legend-item">
            <i className="admin-legend-swatch completed" />
            {t("Completado")}
          </span>
          <span className="admin-legend-item">
            <i className="admin-legend-swatch pending" />
            {t("Pendiente")}
          </span>
          <span className="admin-legend-item">
            <i className="admin-legend-swatch cancelled" />
            {t("Cancelado")}
          </span>
        </div>
      </div>

      {totalInPeriod === 0 ? (
        <p className="admin-chart-empty">
          {t("No se registraron pedidos en este periodo.")}
        </p>
      ) : (
        <>
          <div className="admin-svg-wrap">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={t("Gráfico de evolución diaria de pedidos")}
              className="admin-svg"
            >
              {yTicks.map((tick) => {
                const y = padTop + plotH - (tick / maxTotal) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#ece5d8"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 4}
                      textAnchor="end"
                      className="admin-axis-text"
                    >
                      {tick}
                    </text>
                  </g>
                );
              })}

              {series.map((point, index) => {
                const x = padLeft + index * step + (step - barW) / 2;
                const hCompleted = (point.orders_completed / maxTotal) * plotH;
                const hPending = (point.orders_pending / maxTotal) * plotH;
                const hCancelled = (point.orders_cancelled / maxTotal) * plotH;
                const yCompleted = padTop + plotH - hCompleted;
                const yPending = yCompleted - hPending;
                const yCancelled = yPending - hCancelled;
                const isSelected = selectedIndex === index;

                return (
                  <g
                    key={point.day}
                    className="admin-bar-group"
                    tabIndex={0}
                    role="button"
                    aria-label={`${formatShortDay(point.day)}: ${point.orders_total} ${t("pedidos")}, ${point.orders_completed} ${t("Completado")}, ${point.orders_pending} ${t("Pendiente")}, ${point.orders_cancelled} ${t("Cancelado")}`}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onMouseLeave={() => setSelectedIndex(null)}
                    onFocus={() => setSelectedIndex(index)}
                    onBlur={() => setSelectedIndex(null)}
                    onClick={() =>
                      setSelectedIndex((prev) => (prev === index ? null : index))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedIndex((prev) =>
                          prev === index ? null : index,
                        );
                      }
                    }}
                  >
                    <rect
                      x={padLeft + index * step}
                      y={padTop}
                      width={step}
                      height={plotH}
                      fill={isSelected ? "rgba(61, 88, 45, 0.08)" : "transparent"}
                    />
                    {hCompleted > 0 && (
                      <rect
                        x={x}
                        y={yCompleted}
                        width={barW}
                        height={hCompleted}
                        rx={1.5}
                        fill="#1e3b2a"
                      />
                    )}
                    {hPending > 0 && (
                      <rect
                        x={x}
                        y={yPending}
                        width={barW}
                        height={hPending}
                        rx={1.5}
                        fill="#7f9660"
                      />
                    )}
                    {hCancelled > 0 && (
                      <rect
                        x={x}
                        y={yCancelled}
                        width={barW}
                        height={hCancelled}
                        rx={1.5}
                        fill="#b85d4b"
                      />
                    )}
                  </g>
                );
              })}

              {axisTicks.map((idx) => {
                const pt = series[idx];
                if (!pt) return null;
                const x = padLeft + idx * step + step / 2;
                return (
                  <text
                    key={pt.day}
                    x={x}
                    y={height - 6}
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
            {activePoint ? (
              <span>
                <strong>{formatShortDay(activePoint.day)}</strong>
                {` · ${activePoint.orders_total} ${t("total")} · ${t("Completado")}: ${activePoint.orders_completed} · ${t("Pendiente")}: ${activePoint.orders_pending} · ${t("Cancelado")}: ${activePoint.orders_cancelled}`}
              </span>
            ) : (
              <span>
                {t("Pasa el cursor o pulsa en un día para ver el desglose exacto.")}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function RevenueEvolutionChart({
  series,
  periodDays,
  available,
}: {
  series: DashboardSeriesPoint[];
  periodDays: 7 | 30 | 90;
  available: boolean;
}) {
  useLanguage();
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const totalGross = series.reduce((sum, p) => sum + p.gross_cents, 0);
  const maxGross = Math.max(100, ...series.map((p) => p.gross_cents));
  const activePoint =
    selectedIndex !== null ? series[selectedIndex] ?? null : null;

  const width = 640;
  const height = 180;
  const padTop = 14;
  const padRight = 12;
  const padBottom = 26;
  const padLeft = 48;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const step = series.length > 0 ? plotW / series.length : plotW;
  const axisTicks = pickAxisIndices(series.length);

  const coords = series.map((pt, i) => ({
    x: padLeft + i * step + step / 2,
    y: padTop + plotH - (pt.gross_cents / maxGross) * plotH,
    pt,
    i,
  }));

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    coords.length > 0
      ? `${linePath} L${coords[coords.length - 1].x.toFixed(1)},${(padTop + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padTop + plotH).toFixed(1)} Z`
      : "";

  const yTicks = [0, Math.round(maxGross / 2), maxGross];

  return (
    <div className="admin-chart-block">
      <div className="admin-chart-head">
        <div>
          <h3>{t("Volumen bruto completado")}</h3>
          <p className="admin-chart-sub">
            {available
              ? `${t("Últimos")} ${periodDays} ${t("días")} · ${formatEuroCents(totalGross)}`
              : t("Tabla de ventas no aplicada en este esquema.")}
          </p>
        </div>
      </div>

      {!available ? (
        <p className="admin-chart-empty">
          {t("No se pudo leer el histórico de ventas en esta base de datos.")}
        </p>
      ) : totalGross === 0 ? (
        <p className="admin-chart-empty">
          {t("No hay ventas completadas en este periodo.")}
        </p>
      ) : (
        <>
          <div className="admin-svg-wrap">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              role="img"
              aria-label={t("Gráfico de evolución diaria del volumen bruto completado")}
              className="admin-svg"
            >
              {yTicks.map((tick) => {
                const y = padTop + plotH - (tick / maxGross) * plotH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={width - padRight}
                      y2={y}
                      stroke="#ece5d8"
                      strokeWidth="1"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 4}
                      textAnchor="end"
                      className="admin-axis-text"
                    >
                      {formatEuroCents(tick)}
                    </text>
                  </g>
                );
              })}

              {areaPath && (
                <path d={areaPath} fill="rgba(61, 88, 45, 0.12)" />
              )}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#3d582d"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}

              {coords.map(({ x, y, pt, i }) => {
                const isSelected = selectedIndex === i;
                return (
                  <g
                    key={pt.day}
                    className="admin-bar-group"
                    tabIndex={0}
                    role="button"
                    aria-label={`${formatShortDay(pt.day)}: ${formatEuroCents(pt.gross_cents)}`}
                    onMouseEnter={() => setSelectedIndex(i)}
                    onMouseLeave={() => setSelectedIndex(null)}
                    onFocus={() => setSelectedIndex(i)}
                    onBlur={() => setSelectedIndex(null)}
                    onClick={() =>
                      setSelectedIndex((prev) => (prev === i ? null : i))
                    }
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedIndex((prev) => (prev === i ? null : i));
                      }
                    }}
                  >
                    <rect
                      x={padLeft + i * step}
                      y={padTop}
                      width={step}
                      height={plotH}
                      fill={isSelected ? "rgba(61, 88, 45, 0.08)" : "transparent"}
                    />
                    {(pt.gross_cents > 0 || isSelected) && (
                      <circle
                        cx={x}
                        cy={y}
                        r={isSelected ? 4.5 : 3}
                        fill="#1e3b2a"
                      />
                    )}
                  </g>
                );
              })}

              {axisTicks.map((idx) => {
                const pt = series[idx];
                if (!pt) return null;
                const x = padLeft + idx * step + step / 2;
                return (
                  <text
                    key={pt.day}
                    x={x}
                    y={height - 6}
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
            {activePoint ? (
              <span>
                <strong>{formatShortDay(activePoint.day)}</strong>
                {` · ${formatEuroCents(activePoint.gross_cents)} ${t("completados")}`}
              </span>
            ) : (
              <span>
                {t("Importes brutos de ventas completadas sin anulaciones (uzta_sales).")}
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function StatusDistributionBar({
  pending,
  completed,
  cancelled,
  total,
  periodDays,
}: {
  pending: number;
  completed: number;
  cancelled: number;
  total: number;
  periodDays: 7 | 30 | 90;
}) {
  useLanguage();
  const rows = [
    { key: "completed", label: "Completado", value: completed, color: "#1e3b2a" },
    { key: "pending", label: "Pendiente", value: pending, color: "#7f9660" },
    { key: "cancelled", label: "Cancelado", value: cancelled, color: "#b85d4b" },
  ];

  return (
    <div className="admin-chart-block">
      <div className="admin-chart-head">
        <div>
          <h3>{t("Distribución por estado")}</h3>
          <p className="admin-chart-sub">
            {`${t("Últimos")} ${periodDays} ${t("días")} · ${total} ${total === 1 ? t("pedido") : t("pedidos")}`}
          </p>
        </div>
      </div>

      {total === 0 ? (
        <p className="admin-chart-empty">
          {t("No hay pedidos para distribuir en este periodo.")}
        </p>
      ) : (
        <>
          <div
            className="admin-dist-track"
            role="img"
            aria-label={rows
              .map(
                (r) =>
                  `${t(r.label)}: ${r.value} (${Math.round((r.value / total) * 100)}%)`,
              )
              .join(", ")}
          >
            {rows.map((r) => {
              const pct = (r.value / total) * 100;
              if (pct <= 0) return null;
              return (
                <div
                  key={r.key}
                  className="admin-dist-seg"
                  style={{ width: `${pct}%`, backgroundColor: r.color }}
                  title={`${t(r.label)}: ${r.value} (${Math.round(pct)}%)`}
                />
              );
            })}
          </div>
          <div className="admin-dist-rows">
            {rows.map((r) => {
              const pct = total > 0 ? Math.round((r.value / total) * 100) : 0;
              return (
                <div className="admin-dist-row" key={r.key}>
                  <span className="admin-legend-item">
                    <i
                      className="admin-legend-swatch"
                      style={{ backgroundColor: r.color }}
                      aria-hidden="true"
                    />
                    {t(r.label)}
                  </span>
                  <span className="admin-dist-num">
                    <strong>{r.value}</strong>
                    <span className="admin-dist-pct">{pct}%</span>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
