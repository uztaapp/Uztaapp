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
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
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
import { useScopedPath } from "../components/demo-base-path";
import { categories, futureSlot, isMarketPickupSlot } from "../lib/local-model";
import {
  clearBuyerLocation,
  locateBuyer,
  localityMatches,
  selectBuyerLocality,
  useBuyerLocation,
} from "../lib/buyer-location";
import {
  exploreEntries,
  sortExploreEntries,
  type ExploreEntry,
  type ExploreSort,
} from "../lib/explore";
import {
  distanceLabel,
  publicPosition,
  publicMapUrl,
} from "../lib/nearby";
import "./explorar.css";
import { t, useLanguage } from "../lib/language";
import { sellerPosition, type SellerType } from "../lib/sellers";
const ProducerMap = lazy(() => import("../components/producer-map"));
const ALL_CATEGORY_ICON = "/brand/icons/basket.png";
const CATEGORY_ICONS: Record<(typeof categories)[number], string> = {
  Verduras: "/brand/icons/vegetables.png",
  Frutas: "/brand/icons/fruit.png",
  Huevos: "/brand/icons/eggs.png",
  Lácteos: "/brand/icons/dairy.png",
  Pan: "/brand/icons/bread.png",
  Carne: "/brand/icons/meat.png",
  Aves: "/brand/icons/poultry.png",
  Miel: "/brand/icons/honey.png",
  Aceite: "/brand/icons/oil.png",
  Vino: "/brand/icons/wine.png",
  Conservas: "/brand/icons/preserves.png",
  Plantas: "/brand/icons/plants.png",
  Flores: "/brand/icons/flowers.png",
  Otros: "/brand/icons/other.png",
};

function CategoryBar({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startScroll: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startScroll: 0,
    moved: false,
  });

  const handleWheel = (event: ReactWheelEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
      el.scrollLeft += event.deltaY;
      event.preventDefault();
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const el = scrollerRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startScroll: el.scrollLeft,
      moved: false,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    const el = scrollerRef.current;
    if (!state.active || !el || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    if (!state.moved && Math.abs(dx) > 5) {
      state.moved = true;
      el.classList.add("is-dragging");
    }
    if (state.moved) {
      el.scrollLeft = state.startScroll - dx;
    }
  };

  const endDrag = () => {
    const el = scrollerRef.current;
    if (dragRef.current.active) {
      dragRef.current.active = false;
      el?.classList.remove("is-dragging");
      if (dragRef.current.moved) {
        window.setTimeout(() => {
          dragRef.current.moved = false;
        }, 0);
      }
    }
  };

  const selectCategory = (
    next: string,
    event: ReactMouseEvent<HTMLButtonElement>,
  ) => {
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      event.preventDefault();
      return;
    }
    onChange(next);
    event.currentTarget.scrollIntoView?.({
      behavior: "smooth",
      inline: "center",
      block: "nearest",
    });
  };

  const items: Array<{ id: string; label: string; icon: string }> = [
    { id: "", label: t("Todas"), icon: ALL_CATEGORY_ICON },
    ...categories.map((cat) => ({
      id: cat,
      label: t(cat),
      icon: CATEGORY_ICONS[cat],
    })),
  ];

  return (
    <div
      ref={scrollerRef}
      className="explore-categories"
      role="group"
      aria-label={t("Categorías")}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={endDrag}
    >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id || "__all__"}
            type="button"
            className={`explore-category${active ? " active" : ""}`}
            aria-pressed={active}
            onClick={(event) => selectCategory(item.id, event)}
          >
            <span className="explore-category-icon" aria-hidden="true">
              <img
                src={item.icon}
                alt=""
                width={26}
                height={26}
                loading="eager"
                decoding="async"
                draggable={false}
              />
            </span>
            <span className="explore-category-label">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
export function Explorar() {
  useLanguage();
  const title = t("Productores");
  usePageMeta({ title });
  const [euskoOnly, setEuskoOnly] = useState(false);
  const [sellerType, setSellerType] = useState<SellerType | "">("");
  const [availability, setAvailability] = useState<AvailabilityFilter>("all");
  const { data, mode, busy, storageError } = useDemo();
  const scoped = useScopedPath();
  const reviews = useReviewSummaries(data.farms.map((f) => f.id));
  const { q, categoria } = useSearch({ strict: false }) as {
    q?: string;
    categoria?: string;
  };
  const validCategoria =
    categoria && (categories as readonly string[]).includes(categoria)
      ? categoria
      : "";
  const [query, setQuery] = useState(q ?? ""),
    [category, setCategory] = useState(validCategoria),
    [radius, setRadius] = useState(0),
    [sort, setSort] = useState<ExploreSort>("nearest"),
    [localityInput, setLocalityInput] = useState("");
  const buyerLocation = useBuyerLocation(!busy);
  const center = buyerLocation.point;
  const manualLocality =
    buyerLocation.source === "manual" ? buyerLocation.locality : "";
  const locating = buyerLocation.status === "pending";
  const [filters, setFilters] = useState(false),
    [preferredList, setList] = useState<boolean | null>(
      validCategoria ? true : null,
    ),
    [selected, setSelected] = useState<string | null>(null),
    [manualLocateAttempt, setManualLocateAttempt] = useState(false),
    [dismissedGeoError, setDismissedGeoError] = useState(false);
  const geoError =
    manualLocateAttempt &&
    !dismissedGeoError &&
    buyerLocation.status === "unavailable"
      ? "No se pudo obtener tu ubicación. Puedes buscar por localidad."
      : "";
  const localities = useMemo(
    () =>
      data.farms
        .filter((farm) => farm.catalogVisible !== false)
        .map((farm) => ({
          location: farm.location,
          position: sellerPosition(farm.position, farm.sellerType),
        })),
    [data.farms],
  );
  const entries = useMemo(() => {
    const filtered = exploreEntries(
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
    ).filter(
      ({ farm }) =>
        !manualLocality ||
        center ||
        localityMatches(farm.location, manualLocality),
    );
    return sortExploreEntries(filtered, center, sort);
  }, [
    data.farms,
    data.products,
    query,
    category,
    center,
    radius,
    sellerType,
    availability,
    euskoOnly,
    manualLocality,
    sort,
  ]);
  const list = preferredList ?? entries.length > 5;
  useEffect(() => setQuery(q ?? ""), [q]);
  useEffect(() => {
    if (validCategoria) {
      setCategory(validCategoria);
      setList(true);
    }
  }, [validCategoria]);
  useEffect(() => {
    if (filters) setLocalityInput(manualLocality);
  }, [filters, manualLocality]);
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
    setSort("nearest");
    setLocalityInput("");
    clearBuyerLocation();
    setSellerType("");
    setAvailability("all");
    setEuskoOnly(false);
  }
  function changeLocality(value: string) {
    setLocalityInput(value);
    const match = localities.find(
      ({ location, position }) =>
        position &&
        localityMatches(location, value) &&
        localityMatches(value, location),
    );
    if (!value.trim()) clearBuyerLocation();
    else selectBuyerLocality(value, match?.position);
  }
  const noResults = (
    <>
      <p>
        {t("No hay productores con productos disponibles en esta selección.")}
      </p>
      <button type="button" className="text-button" onClick={resetSearch}>
        {t("Quitar filtros")}
      </button>{" "}
      <Link to={scoped("/") as "/"}>{t("Volver al inicio")}</Link>
    </>
  );
  function locate() {
    setManualLocateAttempt(true);
    setDismissedGeoError(false);
    void locateBuyer();
  }
  function resultRow({ farm, products }: ExploreEntry) {
    const demoCover =
      mode === "demo" &&
      (farm.id === "urki" || farm.id.startsWith("demo-farm-"));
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
        to={scoped("/productor") as "/productor"}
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
            mode === "demo" &&
            (farm.id === "urki" || farm.id.startsWith("demo-farm-"))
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
          <Link
            to={scoped("/productor") as "/productor"}
            search={{ tienda: farm.id }}
          >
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
        {list && (
          <CategoryBar
            value={category}
            onChange={(next) => {
              setCategory(next);
              setList(true);
            }}
          />
        )}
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
              {t("Ordenar por")}
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as ExploreSort)}
              >
                <option value="nearest">{t("Más cercanos")}</option>
                <option value="name">{t("Nombre (A–Z)")}</option>
              </select>
            </label>
            <label>
              {t("Localidad")}
              <input
                name="locality"
                maxLength={200}
                value={localityInput}
                onChange={(e) => changeLocality(e.target.value)}
                list="explore-localities"
              />
            </label>
            <datalist id="explore-localities">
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
            {center || manualLocality ? (
              <button
                className="explore-button"
                onClick={() => {
                  setLocalityInput("");
                  clearBuyerLocation();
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
            onClick={() => setDismissedGeoError(true)}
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
