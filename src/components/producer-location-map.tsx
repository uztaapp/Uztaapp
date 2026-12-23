import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { Position } from "../lib/nearby";
import { localizeMapControls } from "./map-language";
import { t, useLanguage } from "../lib/language";

export default function ProducerLocationMap({
  position,
  name,
  approximate,
}: {
  position: Position;
  name: string;
  approximate: boolean;
}) {
  const language = useLanguage();
  const canvas = useRef<HTMLDivElement>(null);
  const tiles = useRef<L.TileLayer | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!canvas.current) return;
    const map = L.map(canvas.current, { scrollWheelZoom: false }).setView(
      [position.lat, position.lng],
      approximate ? 13 : 17,
    );
    tiles.current = L.tileLayer(
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
      {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <span lang="en">contributors</span>',
      },
    )
      .on("loading", () => setError(false))
      .on("tileerror", () => setError(true))
      .addTo(map);
    L.marker([position.lat, position.lng], {
      title: name,
      alt: name,
      icon: L.divIcon({
        className: "producer-location-pin",
        html: '<span aria-hidden="true">📍</span>',
        iconSize: [36, 40],
        iconAnchor: [18, 36],
      }),
    }).addTo(map);
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(canvas.current);
    localizeMapControls(canvas.current);
    return () => {
      observer.disconnect();
      tiles.current = null;
      map.remove();
    };
  }, [position.lat, position.lng, approximate, name]);
  useEffect(() => localizeMapControls(canvas.current), [language]);

  return (
    <div className="producer-location">
      <div
        className="producer-location-map"
        ref={canvas}
        aria-label={t("Ubicación de la tienda")}
      />
      {approximate && (
        <p className="subtle">
          {t(
            "Se muestra una zona aproximada para proteger el domicilio del vendedor.",
          )}
        </p>
      )}
      {error && (
        <div role="alert">
          <p>
            {t(
              "No se pudo cargar el mapa. Puedes abrir la ubicación en Google Maps.",
            )}
          </p>
          <button
            type="button"
            className="text-button"
            onClick={() => tiles.current?.redraw()}
          >
            {t("Reintentar")}
          </button>
        </div>
      )}
    </div>
  );
}
