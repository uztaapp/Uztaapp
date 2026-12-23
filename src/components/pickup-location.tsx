import type { MarketPickup } from "../lib/market-pickup";
import { t } from "../lib/language";
import type { Farm } from "../lib/local-model";
import { sellerPosition } from "../lib/sellers";
import { publicMapUrl } from "../lib/nearby";
export function PickupLocation({
  farm,
  market,
  marketLabel,
  compact = false,
}: {
  compact?: boolean;
  farm?: Farm;
  market?: MarketPickup;
  marketLabel?: string;
}) {
  if (market) {
    const url =
      market.lat !== null && market.lng !== null
        ? publicMapUrl({ lat: market.lat, lng: market.lng })
        : null;
    return (
      <section className="pickup-location">
        {!compact && <h3>{t("Recogida en mercado")}</h3>}
        <strong lang="" translate="no">
          {market.name}
        </strong>
        <p lang="" translate="no">
          {[market.address, market.locality].filter(Boolean).join(" · ")}
        </p>
        {url && (
          <a
            className="text-button"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            {t("Abrir ubicación de recogida")}
          </a>
        )}
      </section>
    );
  }
  if (marketLabel)
    return (
      <section
        className="pickup-location"
        aria-label={t("Recogida en mercado")}
      >
        <strong lang="" translate="no">
          {marketLabel}
        </strong>
      </section>
    );
  const url = publicMapUrl(sellerPosition(farm?.position, farm?.sellerType));
  return (
    <section className="pickup-location" aria-label={t("Lugar de recogida")}>
      {!compact && <h3>{t("Lugar de recogida")}</h3>}
      {farm ? (
        <p lang="" translate="no">
          {farm.location}
        </p>
      ) : (
        <p>
          {t("El lugar de recogida no está disponible. Consulta al vendedor.")}
        </p>
      )}
      {!compact && farm?.sellerType === "private" && (
        <p className="subtle">
          {t(
            "Se muestra una zona aproximada para proteger el domicilio del vendedor.",
          )}
        </p>
      )}
      {url && (
        <a
          className="text-button"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t(
            farm?.sellerType === "private"
              ? "Abrir zona de recogida"
              : "Abrir ubicación de recogida",
          )}
        </a>
      )}
      {!compact && farm && !url && (
        <p className="subtle">
          {t("El vendedor todavía no ha publicado un punto en el mapa.")}
        </p>
      )}
    </section>
  );
}
