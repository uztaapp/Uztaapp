import { HomeHeader } from "../components/app-header";
import { StoreCover } from "../components/store-cover";
import { CloudLoadFeedback } from "../components/route-loading";
import { useOffline } from "../lib/connection";
import { OriginalText } from "../components/original-text";
import { usePageMeta } from "../lib/page-meta";
import { ProductName } from "../components/product-text";
import {
  useBuyerLocation,
  locateBuyer,
  nearbyLocality,
  selectBuyerLocality,
  clearBuyerLocation,
  localityMatches,
} from "../lib/buyer-location";
import { AvailabilityLabel } from "../components/product-availability";
import { canReserve } from "../lib/availability";
import {
  entryDistanceKm,
  exploreEntries,
  sortExploreEntries,
} from "../lib/explore";
import { sellerPosition } from "../lib/sellers";
import { FavoriteButton } from "../components/favorites";
import "./inicio.css";
import { t, useLanguage } from "../lib/language";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { MapPin, ChevronDown, Minus, Plus, Search } from "lucide-react";
import { Photo, euro, useDemo } from "../design";
import { distanceLabel } from "../lib/nearby";
function searchable(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function Inicio() {
  useLanguage();
  usePageMeta({ title: t("Inicio") });
  const [locationOpen, setLocationOpen] = useState(false);
  const [localityInput, setLocalityInput] = useState("");
  const [radius, setRadius] = useState(0);
  const [query, setQuery] = useState("");
  const terms = searchable(query).split(" ").filter(Boolean);
  const offline = useOffline();
  const { data, run, mode, busy, storageError } = useDemo();
  const buyerLocation = useBuyerLocation(!busy);
  const center = buyerLocation.point;
  const manualLocality =
    buyerLocation.source === "manual" ? buyerLocation.locality : "";
  const publicFarms = data.farms.filter(
    (farm) => farm.catalogVisible !== false,
  );
  const localities = publicFarms.map((farm) => ({
    location: farm.location,
    position: sellerPosition(farm.position, farm.sellerType),
  }));
  const nearbyTown =
    buyerLocation.source === "automatic"
      ? nearbyLocality(center, localities, 2)
      : "";
  const locationLabel =
    manualLocality ||
    (buyerLocation.status === "pending"
      ? t("Obteniendo ubicación…")
      : nearbyTown || (center ? t("Ubicación actual") : t("Elegir zona")));
  const filteredEntries = exploreEntries(
    publicFarms,
    data.products,
    "",
    "",
    center,
    radius,
    "",
    false,
  ).filter(
    ({ farm }) =>
      !manualLocality ||
      center ||
      localityMatches(farm.location, manualLocality),
  );
  const entries = sortExploreEntries(filteredEntries, center, "nearest");
  const visible = entries
    .flatMap(({ farm, products }) => {
      const distance = entryDistanceKm(farm, center);
      return products.map((product) => ({
        product,
        farm,
        available: canReserve(product),
        distance,
      }));
    })
    .sort((a, b) => {
      const availabilityDiff = Number(b.available) - Number(a.available);
      if (availabilityDiff !== 0) return availabilityDiff;
      if (a.distance !== b.distance) return a.distance - b.distance;
      return (
        a.farm.name.localeCompare(b.farm.name, undefined, {
          sensitivity: "base",
        }) ||
        a.product.name.localeCompare(b.product.name, undefined, {
          sensitivity: "base",
        }) ||
        a.product.id.localeCompare(b.product.id)
      );
    });

  function changeLocality(value: string) {
    setLocalityInput(value);
    if (!value.trim()) {
      clearBuyerLocation();
      return;
    }
    const match = localities.find(
      ({ location, position }) =>
        position &&
        localityMatches(location, value) &&
        localityMatches(value, location),
    );
    selectBuyerLocality(value, match?.position);
  }

  const loadingProducts =
    mode !== "demo" && !storageError && busy && !data.products.length;
  return (
    <div className="uzta-home">
      <HomeHeader
        location={
          <button
            type="button"
            className="home-location"
            aria-expanded={locationOpen}
            aria-controls="home-zone"
            onClick={() => {
              if (!locationOpen) setLocalityInput(manualLocality);
              setLocationOpen(!locationOpen);
            }}
          >
            <MapPin size={16} aria-hidden="true" />
            <span>
              {manualLocality || nearbyTown ? (
                <OriginalText text={locationLabel} />
              ) : (
                locationLabel
              )}
              {center && radius > 0 ? ` · ${radius} km` : ""}
            </span>
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        }
      />
      <div id="home-zone" className="home-zone" hidden={!locationOpen}>
        <div className="uzta-form">
          <label>
            {t("Localidad")}
            <input
              name="locality"
              maxLength={200}
              value={localityInput}
              onChange={(event) => changeLocality(event.target.value)}
              list="home-localities"
            />
          </label>
          <datalist id="home-localities">
            {[
              ...new Set(
                localities.map(({ location }) => location).filter(Boolean),
              ),
            ]
              .sort()
              .map((label) => (
                <option key={label} value={label} />
              ))}
          </datalist>
          <label>
            {t("Radio de búsqueda")}
            <select
              value={radius}
              onChange={(event) => setRadius(Number(event.target.value))}
              disabled={!center}
            >
              <option value={0}>{t("Sin límite de distancia")}</option>
              {[5, 10, 25, 50].map((km) => (
                <option key={km} value={km}>
                  {km} km
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          className="text-button"
          disabled={buyerLocation.status === "pending"}
          onClick={() => void locateBuyer()}
        >
          {t(
            buyerLocation.status === "pending"
              ? "Obteniendo ubicación…"
              : "Usar mi ubicación",
          )}
        </button>
        {buyerLocation.status === "unavailable" && (
          <p role="status">
            {t("Selecciona una localidad para buscar cerca de ti.")}
          </p>
        )}
        {(center || manualLocality) && (
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setLocalityInput("");
              clearBuyerLocation();
              setRadius(0);
              setLocationOpen(false);
            }}
          >
            {t("Quitar filtro de zona")}
          </button>
        )}
      </div>
      <section
        className="home-directory"
        aria-labelledby="home-producers-title"
        aria-busy={loadingProducts}
      >
        <h1 id="home-producers-title">{t("Productores cerca")}</h1>
        <p className="home-intro">
          {t("Reserva y recoge con quien lo produce.")}
        </p>
        <CloudLoadFeedback />
        <div
          className="home-producer-grid"
          tabIndex={0}
          aria-label={t("Productores cerca")}
        >
          {loadingProducts
            ? [0, 1].map((index) => (
                <article
                  className="home-producer-card"
                  aria-hidden="true"
                  key={index}
                >
                  <div className="home-producer-image photo-skeleton" />
                  <div className="home-producer-copy">
                    <span className="home-producer-placeholder photo-skeleton" />
                    <span className="home-producer-placeholder photo-skeleton" />
                    <span className="home-producer-placeholder photo-skeleton" />
                  </div>
                </article>
              ))
            : entries.map(({ farm, products }, index) => {
                const distance = center
                  ? distanceLabel(center, farm.position)
                  : farm.distance;
                return (
                  <article className="home-producer-card" key={farm.id}>
                    <Link to="/productor" search={{ tienda: farm.id }}>
                      <div className="home-producer-image">
                        {farm.cover ||
                        farm.coverUrl ||
                        (mode === "demo" && farm.id === "urki") ? (
                          <StoreCover
                            priority={index < 2}
                            farm={farm}
                            crop={
                              mode === "demo"
                                ? [469, 103, 176, 103]
                                : [0, 0, 0, 0]
                            }
                            label={farm.name}
                          />
                        ) : (
                          <Photo
                            priority={index < 2}
                            src={
                              farm.avatar === null
                                ? undefined
                                : (farm.avatar ?? farm.avatarUrl)
                            }
                            crop={[0, 0, 0, 0]}
                            label={t("Avatar de {producer}", {
                              producer: farm.name,
                            })}
                          />
                        )}
                      </div>
                      <div className="home-producer-copy">
                        <h2 lang={farm.nameLanguage ?? ""} translate="no">
                          {farm.name}
                        </h2>
                        <p>
                          {products.slice(0, 2).map((product, index) => (
                            <span key={product.id}>
                              {index > 0 && " · "}
                              <ProductName
                                {...product}
                                enabled={mode !== "demo"}
                              />
                            </span>
                          ))}
                        </p>
                        <small>
                          <OriginalText text={farm.location} />
                          {distance ? ` · ${distance}` : ""}
                        </small>
                      </div>
                    </Link>
                  </article>
                );
              })}
        </div>
      </section>

      <section className="home-search" aria-labelledby="home-products-title">
        <h2 id="home-products-title">{t("Busca en sus granjas")}</h2>
        <label className="home-search-field">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            aria-label={t("Buscar productos, productores o localidades")}
            placeholder={t("Tomates, huevos…")}
            value={query}
            maxLength={100}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className="home-results" aria-busy={loadingProducts}>
          {loadingProducts
            ? [0, 1, 2].map((index) => (
                <div
                  className="home-result home-result-skeleton"
                  key={index}
                  aria-hidden="true"
                >
                  <span className="photo-skeleton" />
                  <span className="photo-skeleton" />
                </div>
              ))
            : visible.map(({ product, farm }, photoIndex) => (
                <ProductName
                  key={product.id}
                  {...product}
                  enabled={mode !== "demo" && !offline}
                >
                  {(name, lang) => {
                    const index = searchable(
                      [
                        name,
                        product.name,
                        farm.name,
                        farm.location,
                        product.category,
                        t(product.category),
                      ].join(" "),
                    );
                    if (terms.some((term) => !index.includes(term)))
                      return null;
                    const quantity = data.quantities[product.id] ?? 0;
                    const reservable = canReserve(product);
                    const quantityDisabled = offline || !!storageError || busy;
                    return (
                      <article className="home-result">
                        <Link
                          className="home-result-photo"
                          to="/productor"
                          search={{ tienda: farm.id, producto: product.id }}
                          aria-label={t("Ver {product} de {producer}", {
                            product: name,
                            producer: farm.name,
                          })}
                        >
                          <Photo
                            priority={photoIndex < 3}
                            src={
                              product.photo === undefined
                                ? product.photoUrl
                                : product.photo
                            }
                            crop={
                              product.photo === null
                                ? [0, 0, 0, 0]
                                : product.crop
                            }
                            label={name}
                          />
                        </Link>
                        <div className="home-result-copy">
                          <h3>
                            <Link
                              to="/productor"
                              search={{ tienda: farm.id, producto: product.id }}
                              lang={lang}
                            >
                              {name}
                            </Link>
                          </h3>
                          <Link to="/productor" search={{ tienda: farm.id }}>
                            <OriginalText
                              text={farm.name}
                              language={farm.nameLanguage}
                            />
                          </Link>
                          <small className="home-result-location">
                            <OriginalText text={farm.location} />
                            {center && distanceLabel(center, farm.position)
                              ? ` · ${distanceLabel(center, farm.position)}`
                              : !center && farm.distance
                                ? ` · ${farm.distance}`
                                : ""}
                          </small>
                          {!reservable && (
                            <AvailabilityLabel product={product} />
                          )}
                        </div>
                        <div className="home-result-actions">
                          <p className="home-price">
                            {euro(product.priceCents)}{" "}
                            <span>/ {t(product.unit)}</span>
                          </p>
                          <FavoriteButton
                            id={product.id}
                            name={name}
                            className="home-result-favorite"
                          />
                          {(reservable || quantity > 0) && (
                            <div
                              className="home-quantity"
                              role="group"
                              aria-label={t("Cantidad de") + " " + name}
                            >
                              {quantity > 0 && (
                                <>
                                  <button
                                    type="button"
                                    className="home-add home-reduce"
                                    aria-label={t("Reducir") + " " + name}
                                    disabled={quantityDisabled}
                                    onClick={() =>
                                      void run({
                                        type: "quantity",
                                        id: product.id,
                                        delta: -1,
                                      })
                                    }
                                  >
                                    <Minus size={17} aria-hidden="true" />
                                  </button>
                                  <output>{quantity}</output>
                                </>
                              )}
                              <button
                                type="button"
                                className="home-add home-increase"
                                aria-label={t("Añadir {product} a la cesta", {
                                  product: name,
                                })}
                                disabled={
                                  quantityDisabled ||
                                  !reservable ||
                                  quantity >= product.stock
                                }
                                onClick={() =>
                                  void run({
                                    type: "quantity",
                                    id: product.id,
                                    delta: 1,
                                  })
                                }
                              >
                                <Plus size={17} aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  }}
                </ProductName>
              ))}
        </div>
        {terms.length > 0 &&
          visible.length > 0 &&
          !loadingProducts &&
          !storageError && (
            <p className="home-no-matches" role="status">
              {t("No hay productos que coincidan con tu búsqueda.")}
            </p>
          )}
        {!visible.length && !storageError && !loadingProducts ? (
          <div className="empty">
            <p>
              {data.products.some((p) => p.active && p.catalogVisible !== false)
                ? t("No hay productos que coincidan con tu búsqueda.")
                : t("Todavía no hay productos publicados.")}
            </p>
            {!busy && (
              <>
                <Link className="text-button" to="/explorar">
                  {t("Explorar productores")}
                </Link>
                <Link
                  className="text-button"
                  to="/perfil"
                  search={{ apartado: "productos" }}
                >
                  {t("Publicar productos")}
                </Link>
              </>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
