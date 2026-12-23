import { LanguageSelector } from "../components/language-selector";
import { BackLink } from "../components/back-link";
import {
  CloudLoadFeedback,
  SkeletonLines,
  SkeletonMap,
} from "../components/route-loading";
import { OriginalText } from "../components/original-text";
import { usePageMeta } from "../lib/page-meta";
import { ProductName } from "../components/product-text";
import {
  RatingSummary,
  useReviewSummaries,
} from "../components/seller-reviews";
import { AvailabilitySelect } from "../components/product-availability";
import type { AvailabilityFilter } from "../lib/availability";
import { FavoriteButton } from "../components/favorites";
import { StoreCover } from "../components/store-cover";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useSearch } from "@tanstack/react-router";
import {
  Search,
  SlidersHorizontal,
  LocateFixed,
  List,
  Map,
  X,
  ChevronRight,
  Star,
} from "lucide-react";
import { useDemo } from "../design";
import { categories, futureSlot, isMarketPickupSlot } from "../lib/local-model";
import { exploreEntries, type ExploreEntry } from "../lib/explore";
import {
  distanceLabel,
  publicPosition,
  publicMapUrl,
  validPosition,
  type Position,
} from "../lib/nearby";
import "./explorar.css";
import { t, useLanguage } from "../lib/language";
import { sellerPosition, type SellerType } from "../lib/sellers";
const ProducerMap = lazy(() => import("../components/producer-map"));
export function Explorar() {
  useLanguage();
  const title = t("Productores");
  usePageMeta({ title });
  const [euskoOnly, setEuskoOnly] = useState(false);
  const [sellerType, setSellerType] = useState<SellerType | "">("");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const { data, mode, busy, storageError } = useDemo();
  const reviews = useReviewSummaries(data.farms.map((f) => f.id));
  const { q } = useSearch({ from: "/explorar" });
  const [query, setQuery] = useState(q ?? ""),
    [category, setCategory] = useState(""),
    [radius, setRadius] = useState(0);
  const [center, setCenter] = useState<Position | null>(null),
    [filters, setFilters] = useState(false),
    [preferredList, setList] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<string | null>(null),
    [locating, setLocating] = useState(false),
    [geoError, setGeoError] = useState("");
  const alive = useRef(true),
    request = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      request.current++;
    };
  }, []);
  const entries = useMemo(
    () =>
      exploreEntries(
        data.farms,
        data.products,
        query,
        category,
        center,
        radius,
        sellerType,
        false,
        availability,
        euskoOnly,
      ),
    [
      data.farms,
      data.products,
      query,
      category,
      center,
      radius,
      sellerType,
      availability,
      euskoOnly,
    ],
  );
  const list = preferredList ?? entries.length > 5;
  useEffect(() => setQuery(q ?? ""), [q]);
  const onSelect = useCallback((entry: ExploreEntry) => {
    setSelected(entry.farm.id);
    setFilters(false);
  }, []);
  const onGroup = useCallback(() => {
    setSelected(null);
    setFilters(false);
  }, []);
  const preview = entries.find((e) => e.farm.id === selected);
  const onMap = entries.filter((e) => publicPosition(e.farm.position));
  const producerCount = `${entries.length} ${t(entries.length === 1 ? "productor" : "productores")}`;
  function resetSearch() {
    setQuery("");
    setCategory("");
    setRadius(0);
    setSellerType("");
    setAvailability("all");
    setEuskoOnly(false);
  }
  const noResults = (
    <>
      <p>
        {t("No hay productores con productos disponibles en esta selección.")}
      </p>
      <button type="button" className="text-button" onClick={resetSearch}>
        {t("Quitar filtros")}
      </button>{" "}
      <Link to="/">{t("Volver al inicio")}</Link>
    </>
  );
  function locate() {
    if (!navigator.geolocation) {
      setGeoError(
        "No se pudo obtener tu ubicación. Puedes buscar por localidad.",
      );
      return;
    }
    const id = ++request.current;
    setLocating(true);
    setGeoError("");
    try {
      navigator.geolocation.getCurrentPosition(
        (result) => {
          if (!alive.current || request.current !== id) return;
          const p = {
            lat: result.coords.latitude,
            lng: result.coords.longitude,
          };
          if (validPosition(p)) setCenter(p);
          else setGeoError("Ubicación no válida.");
          setLocating(false);
        },
        () => {
          if (alive.current && request.current === id) {
            setGeoError(
              "No se pudo obtener tu ubicación. Puedes buscar por localidad.",
            );
            setLocating(false);
          }
        },
        { enableHighAccuracy: false, maximumAge: 120000, timeout: 10000 },
      );
    } catch {
      setLocating(false);
      setGeoError(
        "No se pudo obtener tu ubicación. Puedes buscar por localidad.",
      );
    }
  }
  function resultRow({ farm, products }: ExploreEntry) {
    const demoCover = mode === "demo" && farm.id === "urki";
    const cover = farm.cover === undefined ? farm.coverUrl : farm.cover;
    const initials = farm.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => Array.from(word)[0])
      .join("")
      .toLocaleUpperCase();
    const distance = center
      ? distanceLabel(center, farm.position)
      : farm.distance;
    const directPickup =
      list &&
      farm.slots.some((slot) => !isMarketPickupSlot(slot) && futureSlot(slot));

    const content = (
      <Link
        key={farm.id}
        to="/productor"
        search={{ tienda: farm.id }}
        className="explore-result-row"
      >
        <div className="explore-result-cover" aria-hidden="true">
          {cover || demoCover ? (
            <StoreCover
              farm={farm}
              crop={demoCover ? [469, 103, 176, 103] : [0, 0, 0, 0]}
              label={farm.name}
            />
          ) : (
            initials
          )}
        </div>
        <span className="explore-result-name">
          <strong>
            <OriginalText text={farm.name} language={farm.nameLanguage} />
          </strong>
          <small>
            <OriginalText text={farm.location} />
            {distance ? ` · ${distance}` : ""}
          </small>
          {list && (
            <small className="explore-result-products">
              {products.slice(0, 2).map((product, index) => (
                <span key={product.id}>
                  {index > 0 && " · "}
                  <ProductName {...product} enabled={mode !== "demo"} />
                </span>
              ))}
            </small>
          )}
          {directPickup && (
            <small className="explore-result-pickup">
              {t("Recogida en la granja")}
            </small>
          )}
        </span>
        {!list && (
          <small className="explore-result-count">
            {products.length}{" "}
            {t(products.length === 1 ? "producto" : "productos")}
          </small>
        )}
      </Link>
    );
    if (!list) return content;

    const rating = reviews.rows.find((row) => row.producer_id === farm.id);
    return (
      <article className="explore-list-card" key={farm.id}>
        {content}
        <div className="explore-list-actions">
          <FavoriteButton target="seller" id={farm.id} name={farm.name} />
          {reviews.error ? (
            <button
              type="button"
              className="explore-rating-retry"
              title={t("No se pudieron cargar las valoraciones.")}
              onClick={reviews.retry}
            >
              {t("Reintentar")}
            </button>
          ) : rating ? (
            <RatingSummary value={rating} compact />
          ) : (
            <span
              className="explore-empty-rating"
              role="img"
              aria-label={t(
                reviews.loading
                  ? "Cargando valoraciones…"
                  : "Sin valoraciones todavía",
              )}
              title={t(
                reviews.loading
                  ? "Cargando valoraciones…"
                  : "Sin valoraciones todavía",
              )}
            >
              {[0, 1, 2, 3, 4].map((star) => (
                <Star key={star} size={12} aria-hidden="true" />
              ))}
            </span>
          )}
        </div>
      </article>
    );
  }

  function card(entry: ExploreEntry) {
    const farm = entry.farm;
    const distance = center
      ? distanceLabel(center, farm.position)
      : farm.distance;
    const mapsUrl = publicMapUrl(
      sellerPosition(farm.position, farm.sellerType),
    );
    return (
      <div className="explore-preview-content">
        <StoreCover
          farm={farm}
          crop={
            mode === "demo" && farm.id === "urki"
              ? [469, 103, 176, 103]
              : [0, 0, 0, 0]
          }
          label={farm.name}
        />
        <div>
          <h2 lang={farm.nameLanguage ?? ""} translate="no">
            {farm.name}
          </h2>
          <p>
            <OriginalText text={farm.location} />
            {distance ? ` · ${distance}` : ""}
          </p>
          <p>
            {entry.products.length}{" "}
            {entry.products.length === 1 ? t("producto") : t("productos")}
          </p>
        </div>
        <div className="explore-preview-actions">
          <Link to="/productor" search={{ tienda: farm.id }}>
            {t("Ver productos")} <ChevronRight size={14} aria-hidden="true" />
          </Link>
          {mapsUrl && (
            <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
              {t("Cómo llegar")}
            </a>
          )}
        </div>
      </div>
    );
  }
  return (
    <section
      className={list ? "uzta-explore explore-layout--list" : "uzta-explore"}
      aria-label={t("Explorar productores")}
    >
      <div className="explore-map-wrap" inert={list} aria-hidden={list}>
        <Suspense fallback={<SkeletonMap />}>
          <ProducerMap
            entries={entries}
            center={center}
            radius={radius}
            onSelect={onSelect}
            onGroup={onGroup}
          />
        </Suspense>
      </div>
      <div className="explore-top">
        <CloudLoadFeedback />
        <header className="explore-heading">
          <BackLink compact />
          <h1>{title}</h1>
          <LanguageSelector />
          <button
            className="explore-button"
            aria-expanded={filters}
            aria-controls="explore-filters"
            onClick={() => setFilters(!filters)}
          >
            <SlidersHorizontal size={17} />
            {t("Filtros")}
          </button>
        </header>
        <div className="explore-search-row">
          <label className="explore-search">
            <Search size={19} />
            <input
              aria-label={t("Buscar productos, productores o localidades")}
              placeholder={t("Productos, productores o localidades")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <button
            className="explore-button explore-locate"
            aria-label={t("Centrar en mi ubicación")}
            disabled={locating}
            onClick={locate}
          >
            <LocateFixed size={22} />
          </button>
        </div>
        <div className="explore-types" aria-label={t("Tipo de vendedor")}>
          {(
            [
              ["", "Todos"],
              ["professional", "Agricultores"],
              ["private", "Particulares"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              className={`explore-type${sellerType === value ? " active" : ""}`}
              aria-pressed={sellerType === value}
              onClick={() => setSellerType(value)}
            >
              {t(label)}
            </button>
          ))}
        </div>
        {filters ? (
          <div id="explore-filters" className="explore-filters">
            <div className="explore-filter-title">
              <h2>{t("Filtros")}</h2>
              <button
                aria-label={t("Cerrar filtros")}
                onClick={() => setFilters(false)}
              >
                <X size={20} />
              </button>
            </div>
            <label>
              {t("Categoría")}
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">{t("Todas las categorías")}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {t(c)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("Distancia")}
              <select
                value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
              >
                <option value="0">{t("Todas las distancias")}</option>
                {[1, 5, 10, 25, 50].map((n) => (
                  <option key={n} value={n} disabled={!center}>
                    {n} km
                  </option>
                ))}
              </select>
            </label>
            <button
              className="explore-button"
              onClick={locate}
              disabled={locating}
            >
              <LocateFixed size={16} />
              {locating ? t("Localizando…") : t("Usar mi ubicación")}
            </button>
            {center ? (
              <button
                className="explore-button"
                onClick={() => {
                  request.current++;
                  setLocating(false);
                  setCenter(null);
                  setRadius(0);
                }}
              >
                {t("Quitar zona")}
              </button>
            ) : null}
            <p>
              {t(
                "Tu zona no se guarda. Los particulares muestran solo una ubicación aproximada.",
              )}
            </p>

            <label className="check-label">
              <input
                type="checkbox"
                checked={euskoOnly}
                onChange={(e) => setEuskoOnly(e.target.checked)}
              />
              {t("Acepta Eusko")}
            </label>
            <AvailabilitySelect
              value={availability}
              onChange={setAvailability}
            />
            <p>
              {t(
                "El tipo de vendedor es declarado; no acredita actividad profesional ni producción ecológica.",
              )}
            </p>
            <button
              className="explore-primary"
              onClick={() => setFilters(false)}
            >
              {t("Mostrar resultados")}
            </button>
          </div>
        ) : null}
      </div>
      {geoError ? (
        <p className="explore-notice" role="alert">
          {t(geoError)}
          <button type="button" className="text-button" onClick={locate}>
            {t("Reintentar")}
          </button>
          <button
            aria-label={t("Cerrar aviso")}
            onClick={() => setGeoError("")}
          >
            <X size={16} />
          </button>
        </p>
      ) : null}
      <div className="explore-sheet">
        <div className="explore-sheet-heading">
          <div>
            {busy && !entries.length ? (
              <span
                className="route-skeleton-count photo-skeleton"
                aria-hidden="true"
              />
            ) : (
              <>
                <h2>{producerCount}</h2>
                {query.trim() && (
                  <small>
                    <OriginalText text={query.trim()} />
                  </small>
                )}
              </>
            )}
          </div>
          <div
            className="explore-views"
            role="group"
            aria-label={t("Vista de productores")}
          >
            {(
              [
                ["Mapa", false, Map],
                ["Lista", true, List],
              ] as const
            ).map(([label, next, Icon]) => (
              <button
                key={label}
                type="button"
                className="explore-button"
                aria-pressed={list === next}
                onClick={() => {
                  setList(next);
                  setFilters(false);
                }}
              >
                <Icon size={16} aria-hidden="true" />
                {t(label)}
              </button>
            ))}
          </div>
        </div>
        <div className="explore-sheet-results">
          {list ? (
            <section
              className="explore-list"
              aria-label={t("Lista de productores")}
            >
              {busy && !entries.length && (
                <div className="explore-result-row" aria-hidden="true">
                  <div className="explore-result-cover photo-skeleton" />
                  <SkeletonLines count={3} />
                </div>
              )}
              {entries.map(resultRow)}
              {!entries.length && !busy && !storageError ? noResults : null}
            </section>
          ) : (
            <>
              {busy && !entries.length && (
                <div className="explore-result-row" aria-hidden="true">
                  <div className="explore-result-cover photo-skeleton" />
                  <SkeletonLines count={2} />
                </div>
              )}
              {!filters && !busy && !storageError && !onMap.length && (
                <div className="explore-empty">
                  {entries.length ? (
                    <>
                      <p>
                        {t(
                          "Estos productores todavía no tienen coordenadas públicas disponibles. Puedes ver sus productos en la lista.",
                        )}
                      </p>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => setList(true)}
                      >
                        {t("Ver todos en lista")}
                      </button>
                    </>
                  ) : (
                    noResults
                  )}
                </div>
              )}
              {entries.map(resultRow)}
            </>
          )}
        </div>
      </div>
      {!list && !filters && preview ? (
        <aside
          className="explore-preview"
          aria-label={t("Productores seleccionados")}
        >
          <button
            className="explore-preview-close"
            aria-label={t("Cerrar tarjeta")}
            onClick={() => {
              setSelected(null);
            }}
          >
            <X size={20} />
          </button>
          {card(preview)}
        </aside>
      ) : null}
    </section>
  );
}
