import { localizeMapControls } from "./map-language";
import { t, useLanguage } from "../lib/language";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { clusterEntries, type ExploreEntry } from "../lib/explore";
import type { Position } from "../lib/nearby";
import { sellerPosition } from "../lib/sellers";

const producerPadding: Pick<
  L.FitBoundsOptions,
  "paddingTopLeft" | "paddingBottomRight"
> = {
  paddingTopLeft: [35, 164],
  paddingBottomRight: [60, 36],
};

const marketIcon =
  '<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18m-13 4h2m4 0h2m-8 3h2m4 0h2"/></svg>';

export default function ProducerMap({
  kind = "producers",
  entries,
  center,
  radius,
  onSelect,
  onGroup,
}: {
  kind?: "producers" | "markets";
  entries: ExploreEntry[];
  center: Position | null;
  radius: number;
  onSelect: (entry: ExploreEntry) => void;
  onGroup: (entries: ExploreEntry[]) => void;
}) {
  const language = useLanguage();
  const el = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    fitted = useRef(false);
  const tiles = useRef<L.TileLayer | null>(null);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      zoomControl: true,
      preferCanvas: true,
    }).setView([43.49, -1.47], 11);
    map.current = m;
    fitted.current = false;
    tiles.current = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <span lang="en">contributors</span>',
      },
    )
      .on("loading", () => setTileError(false))
      .on("tileerror", () => setTileError(true))
      .addTo(m);
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(el.current);
    return () => {
      observer.disconnect();
      tiles.current = null;
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => localizeMapControls(el.current), [language]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (center && (radius || kind === "markets"))
      m.fitBounds(
        L.latLng(center.lat, center.lng).toBounds(Math.max(radius, 1) * 2000),
        {
          ...(kind === "markets"
            ? { padding: [30, 150] as L.PointTuple }
            : producerPadding),
          maxZoom: 14,
          animate: false,
        },
      );
  }, [center, radius, kind]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (center) {
      fitted.current = false;
      if (radius || kind === "markets") return;
    } else if (fitted.current) return;
    const points = entries
      .map((e) => sellerPosition(e.farm.position, e.farm.sellerType))
      .filter((p): p is Position => p !== null);
    if (center) points.push(center);
    if (!points.length) return;
    m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng])), {
      ...(kind === "markets"
        ? { padding: [45, 160] as L.PointTuple }
        : producerPadding),
      maxZoom: 12,
      animate: false,
    });
    fitted.current = !center;
  }, [center, radius, entries, kind]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const layer = L.layerGroup().addTo(m);
    const render = () => {
      layer.clearLayers();
      if (center) {
        L.circleMarker([center.lat, center.lng], {
          radius: 7,
          color: "#fff",
          weight: 2,
          fillColor: "#2b7de9",
          fillOpacity: 1,
        }).addTo(layer);
        if (radius)
          L.circle([center.lat, center.lng], {
            radius: radius * 1000,
            color: "#31552b",
            weight: 1,
            fillOpacity: 0.05,
          }).addTo(layer);
      }
      const visible = entries.filter((e) => {
        const p = sellerPosition(e.farm.position, e.farm.sellerType);
        return p && m.getBounds().pad(0.2).contains([p.lat, p.lng]);
      });
      for (const group of clusterEntries(visible, (p) =>
        m.latLngToContainerPoint([p.lat, p.lng]),
      )) {
        const expanded =
          kind !== "markets" && m.getZoom() >= 16 && group.entries.length <= 50;
        const pins = expanded ? group.entries.map((e) => [e]) : [group.entries];
        pins.forEach((list, index) => {
          const angle = (index * Math.PI * 2) / pins.length,
            ring = Math.max(55, pins.length * 9);
          const point =
            expanded && pins.length > 1
              ? m.containerPointToLatLng([
                  group.x + Math.cos(angle) * ring,
                  group.y + Math.sin(angle) * ring,
                ])
              : L.latLng(group.position.lat, group.position.lng);
          const count = list.length;
          const pin = document.createElement("div");
          pin.className = "uzta-map-pin";
          pin.setAttribute("aria-hidden", "true");
          if (kind === "markets") {
            pin.classList.add("uzta-market-pin");
            pin.innerHTML = marketIcon;
          } else if (count > 1) {
            pin.classList.add("uzta-map-group");
            pin.textContent = String(count);
          } else {
            const farm = list[0].farm;
            pin.classList.add("uzta-producer-pin");
            pin.textContent = farm.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => Array.from(word)[0])
              .join("")
              .toLocaleUpperCase();
            const colors = [
              "#31552b",
              "#89512f",
              "#535f84",
              "#76516d",
              "#536846",
            ];
            let color = 0;
            for (const char of farm.name)
              color = (color * 31 + char.charCodeAt(0)) >>> 0;
            pin.style.backgroundColor = colors[color % colors.length];
          }
          L.marker(point, {
            icon: L.divIcon({
              className: "uzta-map-marker",
              html: pin,
              iconSize: [48, 48],
              iconAnchor: [24, 24],
            }),
            title:
              count > 1
                ? `${count} ${t(kind === "markets" ? "mercados agrupados" : "productores agrupados")}`
                : list[0].farm.name,
            alt:
              count > 1
                ? `${count} ${t(kind === "markets" ? "mercados agrupados" : "productores agrupados")}`
                : list[0].farm.name,
            bubblingMouseEvents: false,
            autoPanOnFocus: false,
          })
            .on("click", () => {
              if (count === 1) onSelect(list[0]);
              else {
                onGroup(list);
                if (kind !== "markets")
                  m.setView(point, Math.min(m.getZoom() + 2, 16), {
                    animate: false,
                  });
              }
            })
            .addTo(layer);
        });
      }
    };
    render();
    m.on("moveend resize", render);
    return () => {
      m.off("moveend resize", render);
      layer.remove();
    };
  }, [entries, center, radius, onSelect, onGroup, kind, language]);
  return (
    <>
      <div
        ref={el}
        className="explore-canvas"
        aria-label={
          kind === "markets"
            ? t("Mapa de mercados")
            : t("Mapa interactivo de productores")
        }
      />
      {tileError ? (
        <div className="map-tile-error">
          <p role="status">
            {t("No se pudo cargar parte del mapa. Puedes usar la lista.")}
          </p>
          <button
            type="button"
            className="text-button"
            onClick={() => tiles.current?.redraw()}
          >
            {t("Reintentar")}
          </button>
        </div>
      ) : null}
    </>
  );
}
