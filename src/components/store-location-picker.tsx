import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { type Position } from "../lib/nearby";
import { sellerPosition } from "../lib/sellers";
import "./store-location-picker.css";
import { localizeMapControls } from "./map-language";
import { t, useLanguage } from "../lib/language";
export default function StoreLocationPicker({
  context = "store",
  initialPosition,
  approximate = false,
  disabled = false,
}: {
  context?: "store" | "market";
  initialPosition?: Position | null;
  approximate?: boolean;
  disabled?: boolean;
}) {
  const language = useLanguage();
  const normalize = (value: unknown) =>
    sellerPosition(value, approximation.current ? "private" : "professional");
  const [point, setPoint] = useState(() =>
    sellerPosition(initialPosition, approximate ? "private" : "professional"),
  );
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const locationRequest = useRef(0);
  function cancelLocation() {
    locationRequest.current++;
    setLocating(false);
    setLocationMessage("");
  }
  function locate() {
    if (!navigator.geolocation) {
      setLocationMessage(
        "Este dispositivo no ofrece ubicación. Coloca el punto en el mapa.",
      );
      return;
    }
    const request = ++locationRequest.current;
    setLocating(true);
    setLocationMessage("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        if (locked.current) return;
        const next = normalize({
          lat: coords.latitude,
          lng: coords.longitude,
        });
        if (!next) {
          setLocationMessage(
            "No se ha obtenido una ubicación válida. Coloca el punto en el mapa.",
          );
          return;
        }
        setPoint(next);
        map.current?.setView([next.lat, next.lng], 18);
        setLocationMessage(
          `Ubicación obtenida${Number.isFinite(coords.accuracy) ? ` (precisión estimada: ${Math.ceil(coords.accuracy)} m)` : ""}. Revisa el punto y ajústalo a la entrada antes de guardar.`,
        );
      },
      (error) => {
        if (request !== locationRequest.current) return;
        setLocating(false);
        if (locked.current) return;
        setLocationMessage(
          error.code === 1
            ? t(
                "Permiso de ubicación denegado. Puedes permitirlo en el navegador o colocar el punto en el mapa.",
              )
            : t(
                "No se pudo obtener tu ubicación. Comprueba el GPS y vuelve a intentarlo, o coloca el punto en el mapa.",
              ),
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  }
  const canvas = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null),
    marker = useRef<L.Marker | null>(null);
  useEffect(() => {
    setPoint((p) =>
      sellerPosition(p, approximate ? "private" : "professional"),
    );
  }, [approximate]);
  const approximation = useRef(approximate);
  approximation.current = approximate;
  const locked = useRef(disabled);
  locked.current = disabled;
  useEffect(() => {
    if (disabled) cancelLocation();
  }, [disabled]);
  useEffect(() => {
    if (!canvas.current) return;
    const start = normalize(initialPosition);
    const m = L.map(canvas.current, { scrollWheelZoom: false }).setView(
      start ? [start.lat, start.lng] : [43.49, -1.47],
      start ? 18 : 11,
    );
    map.current = m;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> <span lang="en">contributors</span>',
    }).addTo(m);
    m.on("click", (event: L.LeafletMouseEvent) => {
      if (!locked.current) {
        cancelLocation();
        setPoint(normalize({ lat: event.latlng.lat, lng: event.latlng.lng }));
      }
    });
    const observer = new ResizeObserver(() => m.invalidateSize());
    observer.observe(canvas.current);
    return () => {
      locationRequest.current++;
      observer.disconnect();
      m.remove();
      map.current = null;
      marker.current = null;
    };
    // Initial viewport only. Choosing or dragging a point must not reset navigation.
  }, []);
  useEffect(() => localizeMapControls(canvas.current), [language]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (!point) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      marker.current = L.marker([point.lat, point.lng], {
        draggable: !disabled,
        autoPan: true,
        title: t("Punto público de tu tienda"),
        alt: t("Punto público de tu tienda"),
        icon: L.divIcon({
          className: "store-location-pin",
          html: '<span aria-hidden="true">📍</span>',
          iconSize: [40, 40],
          iconAnchor: [20, 35],
        }),
      })
        .on("dragend", () => {
          if (locked.current) return;
          cancelLocation();
          const pos = marker.current?.getLatLng();
          if (pos) setPoint(normalize({ lat: pos.lat, lng: pos.lng }));
        })
        .addTo(m);
    } else marker.current.setLatLng([point.lat, point.lng]);
    const pin = marker.current.getElement?.();
    pin?.setAttribute("title", t("Punto público de tu tienda"));
    pin?.setAttribute("aria-label", t("Punto público de tu tienda"));
    if (disabled) marker.current.dragging?.disable();
    else marker.current.dragging?.enable();
  }, [point, disabled, language]);
  return (
    <div className="store-location-picker">
      <p>
        {t(
          context === "market"
            ? "Coloca en el mapa el punto público del mercado."
            : "Pulsa en el mapa para colocar el punto de tu tienda. Después puedes arrastrarlo o desplazar el mapa y usar el centro.",
        )}
      </p>
      <div
        ref={canvas}
        className="store-location-map"
        aria-label={
          context === "market"
            ? t("Elegir ubicación del mercado")
            : t("Elegir ubicación pública de la tienda")
        }
        aria-disabled={disabled}
      />
      <input type="hidden" name="publicLatitude" value={point?.lat ?? ""} />
      <input type="hidden" name="publicLongitude" value={point?.lng ?? ""} />
      <div className="store-location-actions">
        <button type="button" disabled={disabled || locating} onClick={locate}>
          {locating ? t("Buscando ubicación…") : t("Usar mi ubicación")}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            cancelLocation();
            const center = map.current?.getCenter();
            if (center)
              setPoint(normalize({ lat: center.lat, lng: center.lng }));
          }}
        >
          {t("Usar el centro del mapa")}
        </button>
        <button
          type="button"
          disabled={disabled || !point}
          onClick={() => {
            cancelLocation();
            setPoint(null);
          }}
        >
          {t("Quitar punto")}
        </button>
      </div>
      {locationMessage && <p role="status">{t(locationMessage)}</p>}
      <p role="status">
        {point
          ? t(
              context === "market"
                ? "Punto seleccionado. Se guardará con el mercado."
                : "Punto seleccionado. Se guardará al pulsar Guardar tienda.",
            )
          : t("Sin punto público seleccionado.")}
      </p>
      <small>
        {approximate
          ? t(
              "Se publicará solo una zona aproximada, no el punto exacto de tu domicilio.",
            )
          : t(
              context === "market"
                ? "Se publicará el punto del mercado."
                : "Se publicará el punto exacto que elijas para encontrar tu tienda.",
            )}
        {t(
          context === "market"
            ? "Usa tu ubicación solo si estás en el mercado."
            : "Usa tu ubicación solo si estás allí. El punto se guarda al pulsar Guardar tienda.",
        )}
      </small>
    </div>
  );
}
