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
import { QuantityStepper } from "../components/quantity-stepper";
import "./inicio.css";
import { t, currentLanguage, useLanguage } from "../lib/language";
import { sellCopy } from "../lib/sell-copy";
import { useState, type WheelEvent as ReactWheelEvent } from "react";
import { Link } from "@tanstack/react-router";
import {
  MapPin,
  ChevronDown,
  ChevronRight,
  Search,
  Store,
  ArrowRight,
  List,
  LayoutGrid,
  Leaf,
} from "lucide-react";
import { Photo, euro, useDemo } from "../design";
import { useBasePath, useScopedPath } from "../components/demo-base-path";
import { categories } from "../lib/local-model";
import { distanceLabel } from "../lib/nearby";
function searchable(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

type HomeProductView = "list" | "categories";

function homeViewStorageKey(basePath: string) {
  return basePath === "/demo" ? "uzta.demo-home-view.v1" : "uzta.home-view.v1";
}

function readHomeView(basePath: string): HomeProductView {
  try {
    const raw = window.sessionStorage.getItem(homeViewStorageKey(basePath));
    return raw === "categories" ? "categories" : "list";
  } catch {
    return "list";
  }
}

function saveHomeView(basePath: string, view: HomeProductView) {
  try {
    window.sessionStorage.setItem(homeViewStorageKey(basePath), view);
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

function handleCarouselWheel(event: ReactWheelEvent<HTMLDivElement>) {
  const el = event.currentTarget;
  if (el.scrollWidth <= el.clientWidth) return;
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    el.scrollLeft += event.deltaY;
    event.preventDefault();
  }
}

export function Inicio() {
  useLanguage();
  usePageMeta({ title: t("Inicio") });
  const basePath = useBasePath();
  const [locationOpen, setLocationOpen] = useState(false);
  const [localityInput, setLocalityInput] = useState("");
  const [radius, setRadius] = useState(0);
  const [query, setQuery] = useState("");
  const [bioOnly, setBioOnly] = useState(false);
  const [productView, setProductView] = useState<HomeProductView>(() =>
    readHomeView(basePath),
  );
  const terms = searchable(query).split(" ").filter(Boolean);
  const offline = useOffline();
  const { data, run, mode, busy, storageError } = useDemo();
  const scoped = useScopedPath();
  const buyerLocation = useBuyerLocation(!busy);
  const changeProductView = (next: HomeProductView) => {
    setProductView(next);
    saveHomeView(basePath, next);
  };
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
  const isBioProduct = (
    product: (typeof data.products)[number],
    farm: (typeof data.farms)[number],
  ) => (product.ecological ?? farm.ecological) === true;
  const visible = entries
    .flatMap(({ farm, products }) => {
      const distance = entryDistanceKm(farm, center);
      return products
        .filter((product) => !bioOnly || isBioProduct(product, farm))
        .map((product) => ({
          product,
          farm,
          bio: isBioProduct(product, farm),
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
  const categoryGroups =
    productView === "categories"
      ? categories
          .map((category) => ({
            category,
            items: visible.filter(({ product, farm, bio, available }) => {
              if (!available || product.category !== category) return false;
              if (!terms.length) return true;
              const index = searchable(
                [
                  product.name,
                  farm.name,
                  farm.location,
                  product.category,
                  t(product.category),
                  bio ? "bio ecologico ecologique organic ekologiko" : "",
                ].join(" "),
              );
              return terms.every((term) => index.includes(term));
            }),
          }))
          .filter((group) => group.items.length > 0)
      : [];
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
                    <Link
                      to={scoped("/productor") as "/productor"}
                      search={{ tienda: farm.id }}
                    >
                      <div className="home-producer-image">
                        {farm.cover ||
                        farm.coverUrl ||
                        (mode === "demo" &&
                          (farm.id === "urki" ||
                            farm.id.startsWith("demo-farm-"))) ? (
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
        <div className="home-products-header">
          <h2 id="home-products-title">{t("Busca en sus granjas")}</h2>
          <div
            className="home-view-switch"
            role="group"
            aria-label={t("Vista de productos")}
          >
            <button
              type="button"
              aria-pressed={productView === "list"}
              onClick={() => changeProductView("list")}
            >
              <List size={15} aria-hidden="true" />
              <span>{t("Lista")}</span>
            </button>
            <button
              type="button"
              aria-pressed={productView === "categories"}
              onClick={() => changeProductView("categories")}
            >
              <LayoutGrid size={15} aria-hidden="true" />
              <span>{t("Categorías")}</span>
            </button>
          </div>
        </div>
        <div className="home-search-row">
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
          <button
            type="button"
            className={`home-bio-filter${bioOnly ? " is-active" : ""}`}
            aria-pressed={bioOnly}
            aria-label={t("Filtrar solo productos ecológicos / bio")}
            onClick={() => setBioOnly((prev) => !prev)}
          >
            <Leaf size={15} aria-hidden="true" />
            <span>{t("Bio")}</span>
          </button>
        </div>
        {productView === "categories" && !loadingProducts ? (
          <div className="home-cat-sections">
            {categoryGroups.map(({ category, items }) => (
              <section
                className="home-cat-section"
                key={category}
                aria-labelledby={`home-cat-${category}`}
              >
                <div className="home-cat-heading">
                  <h3 id={`home-cat-${category}`}>{t(category)}</h3>
                  <Link
                    className="home-cat-more"
                    to={scoped("/explorar") as "/explorar"}
                    search={{ categoria: category }}
                  >
                    <span>{t("Ver todos")}</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </Link>
                </div>
                <div
                  className="home-cat-row"
                  onWheel={handleCarouselWheel}
                  aria-label={t(category)}
                >
                  {items.map(({ product, farm, bio }, photoIndex) => (
                    <ProductName
                      key={product.id}
                      {...product}
                      enabled={mode !== "demo" && !offline}
                    >
                      {(name, lang) => (
                        <article className="home-cat-card">
                          <div className="home-cat-media">
                            <Link
                              className="home-cat-photo"
                              to={scoped("/productor") as "/productor"}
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
                            {bio && (
                              <span
                                className="home-cat-bio"
                                aria-label={t("Ecológico")}
                              >
                                <Leaf size={10} aria-hidden="true" />
                                <span>{t("Bio")}</span>
                              </span>
                            )}
                            <FavoriteButton
                              id={product.id}
                              name={name}
                              className="home-cat-favorite"
                            />
                          </div>
                          <div className="home-cat-body">
                            <h4>
                              <Link
                                to={scoped("/productor") as "/productor"}
                                search={{ tienda: farm.id, producto: product.id }}
                                lang={lang}
                              >
                                {name}
                              </Link>
                            </h4>
                            <Link
                              className="home-cat-producer"
                              to={scoped("/productor") as "/productor"}
                              search={{ tienda: farm.id }}
                            >
                              <OriginalText
                                text={farm.name}
                                language={farm.nameLanguage}
                              />
                            </Link>
                            <p className="home-cat-price">
                              {euro(product.priceCents)}{" "}
                              <span>/ {t(product.unit)}</span>
                            </p>
                          </div>
                        </article>
                      )}
                    </ProductName>
                  ))}
                </div>
              </section>
            ))}
            {categoryGroups.length === 0 && !storageError && visible.length > 0 && (
              <p className="home-no-matches" role="status">
                {t("No hay productos que coincidan con tu búsqueda.")}
              </p>
            )}
          </div>
        ) : (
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
            : visible.map(({ product, farm, bio }, photoIndex) => (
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
                        bio ? "bio ecologico ecologique organic ekologiko" : "",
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
                          to={scoped("/productor") as "/productor"}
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
                              to={scoped("/productor") as "/productor"}
                              search={{ tienda: farm.id, producto: product.id }}
                              lang={lang}
                            >
                              {name}
                            </Link>
                            {bio && (
                              <span
                                className="home-bio-tag"
                                aria-label={t("Ecológico")}
                              >
                                <Leaf size={10} aria-hidden="true" />
                                <span>{t("Bio")}</span>
                              </span>
                            )}
                          </h3>
                          <Link
                            to={scoped("/productor") as "/productor"}
                            search={{ tienda: farm.id }}
                          >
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
                            <QuantityStepper
                              name={name}
                              quantity={quantity}
                              collapseWhenZero
                              className="home-quantity"
                              reduceClassName="home-add home-reduce"
                              increaseClassName="home-add home-increase"
                              increaseLabel={t("Añadir {product} a la cesta", {
                                product: name,
                              })}
                              canReduce={!quantityDisabled}
                              canIncrease={
                                !quantityDisabled &&
                                reservable &&
                                quantity < product.stock
                              }
                              onReduce={() =>
                                void run({
                                  type: "quantity",
                                  id: product.id,
                                  delta: -1,
                                })
                              }
                              onIncrease={() =>
                                void run({
                                  type: "quantity",
                                  id: product.id,
                                  delta: 1,
                                })
                              }
                            />
                          )}
                        </div>
                      </article>
                    );
                  }}
                </ProductName>
              ))}
        </div>
        )}
        {productView === "list" &&
          terms.length > 0 &&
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
              {bioOnly
                ? t("No hay productos ecológicos que coincidan con tu búsqueda.")
                : data.products.some((p) => p.active && p.catalogVisible !== false)
                  ? t("No hay productos que coincidan con tu búsqueda.")
                  : t("Todavía no hay productos publicados.")}
            </p>
            {!busy && (
              <>
                <Link
                  className="text-button"
                  to={scoped("/explorar") as "/explorar"}
                >
                  {t("Explorar productores")}
                </Link>
                <Link
                  className="text-button"
                  to={scoped("/perfil") as "/perfil"}
                  search={{ apartado: "productos" }}
                >
                  {t("Publicar productos")}
                </Link>
              </>
            )}
          </div>
        ) : null}
      </section>
      <div className="home-sell-card">
        <div className="home-sell-copy">
          <Store size={20} aria-hidden="true" />
          <div>
            <h2>{sellCopy[currentLanguage()].homeCtaTitle}</h2>
            <p>{sellCopy[currentLanguage()].homeCtaText}</p>
          </div>
        </div>
        <Link
          className="home-sell-link"
          to="/vender"
          state={{ sellReturnTo: "/" }}
        >
          <span>{sellCopy[currentLanguage()].homeCtaButton}</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
