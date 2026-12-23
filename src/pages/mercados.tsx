import {
  LoadFeedback,
  SkeletonLines,
  SkeletonMap,
  useLoadingAnnouncement,
} from "../components/route-loading";
import { usePageMeta } from "../lib/page-meta";
import {
  marketCatalogue,
  marketCatalogueData,
  marketHoursHints,
  marketVenueKey,
  withVerifiedMarketLocation,
  isCatalogueReview,
} from "../lib/market-catalogue";
import { Fragment, lazy, Suspense, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useMarkets } from "../components/market-data";
import { useUzta } from "../app-context";
import {
  marketOccurrences,
  marketPresence,
  filterMarkets,
  addDays,
  localDay,
  marketTypeLabels,
  pickupInstant,
  type Market,
  type MarketOccurrence,
} from "../lib/markets";
import { useBuyerLocation, locateBuyer } from "../lib/buyer-location";
import { categories, type Farm } from "../lib/local-model";
import { pickupDate } from "../lib/pickup-date";
import { t, useLanguage, currentLanguage } from "../lib/language";
import config from "../../config/uzta-cloud.public.json";
import "./mercados.css";
import "./explorar.css";
function marketLocation(market: Market) {
  const query =
    market.latitude !== null && market.longitude !== null
      ? `${market.latitude},${market.longitude}`
      : [market.address, market.locality].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
function producerInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join("");
}
const MarketMap = lazy(() => import("../components/producer-map"));
export function Mercados() {
  useLanguage();
  const title = t("Mercados");
  usePageMeta({ title });
  const { data: catalogue } = useUzta();
  const state = useMarkets();
  useLoadingAnnouncement(state.loading ? "Cargando mercados…" : "");
  const catalogueReview = isCatalogueReview(
    (import.meta.env.DEV && import.meta.env.MODE !== "test") ||
      import.meta.env.UZTA_MARKET_CATALOG_REVIEW === true,
    config.marketsReady,
    state.error,
  );
  const data = catalogueReview
    ? marketCatalogueData()
    : {
        ...state.data,
        markets: state.data.markets.map(withVerifiedMarketLocation),
      };
  const buyer = useBuyerLocation();
  const search = useSearch({ strict: false }) as { mercado?: string };
  const today = localDay();
  const currentMonth = today.slice(0, 7);
  const [selectedMonth, setMonth] = useState(currentMonth);
  const month = selectedMonth < currentMonth ? currentMonth : selectedMonth;
  const [selectedDay, setSelectedDay] = useState("");
  const [view, setView] = useState("Lista");
  const [showOther, setShowOther] = useState(false);
  const [query, setQuery] = useState("");
  const [locality, setLocality] = useState("");
  const [category, setCategory] = useState("");
  const [radius, setRadius] = useState(0);
  const [date, setDate] = useState("");
  const saturday = addDays(
    today,
    (6 - new Date(today + "T12:00:00Z").getUTCDay() + 7) % 7,
  );
  const quickDays = [
    ...new Set([today, addDays(today, 1), saturday, addDays(saturday, 1)]),
  ];
  const shortDate = new Intl.DateTimeFormat(currentLanguage(), {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  function filterByDate(day: string) {
    setDate(day);
    setSelectedDay(day);
    if (day) setMonth(day.slice(0, 7));
  }
  const first = month + "-01",
    nextMonth = new Date(Date.parse(first + "T12:00:00Z"));
  nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
  const last = addDays(nextMonth.toISOString().slice(0, 10), -1);
  const firstVisibleDay = first < today ? today : first;
  const isUpcoming = (o: MarketOccurrence) => {
    if (o.day > today || !o.closes) return true;
    try {
      return (
        Date.parse(pickupInstant(o.day, o.closes, o.market.timezone)) >
        Date.now()
      );
    } catch {
      return true;
    }
  };
  const all = marketOccurrences(data, today, addDays(today, 90)).filter(
    isUpcoming,
  );
  const filtered = filterMarkets(all, {
    query,
    locality,
    category,
    date,
    radius,
    position: buyer.point,
  });
  const calendar = filterMarkets(
    marketOccurrences(data, firstVisibleDay, last).filter(isUpcoming),
    {
      query,
      locality,
      category,
      date: "",
      radius,
      position: buyer.point,
    },
  );
  const publicFarms = new Map(
    catalogue.farms
      .filter((farm) => farm.catalogVisible !== false)
      .map((farm) => [farm.id, farm]),
  );
  const sellersByDay = new Map<string, Farm[]>();
  function sellersFor({ market, day }: MarketOccurrence) {
    const key = `${market.id}:${day}`;
    const cached = sellersByDay.get(key);
    if (cached) return cached;
    const sellers = data.participants.flatMap((participant) => {
      if (participant.market_id !== market.id) return [];
      const seller = publicFarms.get(participant.producer_id);
      return seller && marketPresence(data, participant, day, day).length
        ? [seller]
        : [];
    });
    sellersByDay.set(key, sellers);
    return sellers;
  }
  const sellerDays = new Set(
    calendar.filter((o) => sellersFor(o).length).map(({ day }) => day),
  );
  const detail = data.markets.find(
    (m) => m.id === search.mercado && m.status === "published",
  );
  const [mapSelection, setMapSelection] = useState<string[]>([]);
  function move(n: number) {
    const d = new Date(first + "T12:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 7));
    setSelectedDay("");
  }
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(currentLanguage(), {
      weekday: "short",
      timeZone: "UTC",
    }).format(new Date(Date.UTC(2026, 5, 1 + i))),
  );
  const offset = (new Date(firstVisibleDay + "T12:00:00Z").getUTCDay() + 6) % 7;
  const firstDayNumber = Number(firstVisibleDay.slice(-2));
  const total = Number(last.slice(-2)) - firstDayNumber + 1;
  const candidates =
    view === "Calendario"
      ? selectedDay >= today && selectedDay.startsWith(month)
        ? calendar.filter((o) => o.day === selectedDay)
        : calendar
      : filtered;
  // One upcoming occurrence per market; its detail retains all dates. Avoid
  // mounting thousands of identical cards when importing a regional catalogue.
  const seenMarkets = new Set<string>();
  const shown = candidates.filter((o) => {
    if (seenMarkets.has(o.market.id)) return false;
    seenMarkets.add(o.market.id);
    return true;
  });
  const withSellers = new Map<string, MarketOccurrence>();
  if (view === "Lista") {
    for (const occurrence of candidates) {
      if (
        !withSellers.has(occurrence.market.id) &&
        sellersFor(occurrence).length
      )
        withSellers.set(occurrence.market.id, occurrence);
    }
  }
  const otherMarkets = shown.filter(
    ({ market }) => !withSellers.has(market.id),
  );
  const venues = new Map<string, MarketOccurrence[]>();
  let hasUnmappedMarkets = false;
  if (view === "Mapa") {
    for (const occurrence of shown) {
      const key = marketVenueKey(occurrence.market);
      if (key === null) {
        hasUnmappedMarkets = true;
        continue;
      }
      const venue = venues.get(key) ?? [];
      venue.push(occurrence);
      venues.set(key, venue);
    }
  }
  const entries = Array.from(venues, ([key, occurrences]) => {
    const m = occurrences[0].market;
    return {
      farm: {
        id: key,
        name: occurrences.map(({ market }) => market.name).join(" · "),
        location: m.locality,
        description: m.description,
        distance: "",
        ecological: false,
        slots: [],
        cover: null,
        avatar: null,
        position: { lat: m.latitude!, lng: m.longitude! },
        sellerType: "professional",
      } satisfies Farm,
      products: [],
    };
  });
  const card = (market: Market, occurrence?: MarketOccurrence) => {
    const hint = marketHoursHints[market.source_key ?? ""];
    const sellers = occurrence ? sellersFor(occurrence) : [];
    const hours =
      occurrence?.opens && occurrence.closes
        ? `${occurrence.opens} – ${occurrence.closes}`
        : occurrence?.opens
          ? `${t("A partir de")} ${occurrence.opens}`
          : occurrence?.closes
            ? `${t("Hasta")} ${occurrence.closes}`
            : hint
              ? [t(hint.label), hint.range].filter(Boolean).join(" · ")
              : t("Horario pendiente de confirmar");
    const sellerList = (
      <ul
        className="market-seller-list"
        aria-label={t("Con vendedores de UZTA")}
      >
        {sellers.map((seller) => (
          <li key={seller.id}>
            <Link to="/productor" search={{ tienda: seller.id }}>
              <span className="market-seller-avatar" aria-hidden="true">
                {producerInitials(seller.name)}
              </span>
              <span lang={seller.nameLanguage ?? ""} translate="no">
                {seller.name}
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    );
    return (
      <article className="market-listing" key={market.id}>
        <a
          className="market-card"
          href={marketLocation(market)}
          target="_blank"
          rel="noreferrer"
        >
          <CalendarDays size={24} aria-hidden="true" />
          <span>
            <strong lang="" translate="no">
              {market.name}
            </strong>
            <small>
              <span lang="" translate="no">
                {market.locality}
              </span>{" "}
              · {t(marketTypeLabels[market.kind])}
            </small>
            {occurrence && (
              <span className="market-card-time">
                {pickupDate(occurrence.day)} · {hours}
              </span>
            )}
          </span>
          {sellers.length > 0 && (
            <span className="market-producer-count">
              {t(
                sellers.length === 1
                  ? "{count} productor"
                  : "{count} productores",
                {
                  count: sellers.length,
                },
              )}
            </span>
          )}
          <ChevronRight size={18} aria-hidden="true" />
        </a>
        {sellers.length > 0 &&
          (view === "Lista" && !search.mercado ? (
            <>
              <div className="market-seller-preview">
                {sellers.slice(0, 3).map((seller) => (
                  <span
                    key={seller.id}
                    className="market-seller-avatar"
                    aria-hidden="true"
                  >
                    {producerInitials(seller.name)}
                  </span>
                ))}
                <span>
                  {sellers.slice(0, 2).map((seller, index) => (
                    <Fragment key={seller.id}>
                      {index > 0 && ", "}
                      <span lang={seller.nameLanguage ?? ""} translate="no">
                        {seller.name}
                      </span>
                    </Fragment>
                  ))}
                  {sellers.length > 2 &&
                    ` ${t("y {count} más", { count: sellers.length - 2 })}`}
                </span>
              </div>
              <details className="market-seller-details">
                <summary>{t("Ver productores")}</summary>
                {sellerList}
              </details>
            </>
          ) : (
            sellerList
          ))}
      </article>
    );
  };
  return (
    <div className="markets-page market-public">
      <div className="market-heading">
        <h1>{title}</h1>
        {!search.mercado && <p>{t("Dónde encontrar a los productores")}</p>}
      </div>
      {!config.marketsReady && (
        <p className="market-notice" role="status">
          {t(
            "Sección preparada. La base de mercados está pendiente de revisión y activación.",
          )}
        </p>
      )}
      {catalogueReview && (
        <p className="market-notice" role="status">
          {t(
            "Catálogo real en revisión: consulta sin reservas. Todavía no importado a Supabase.",
          )}
        </p>
      )}
      <LoadFeedback
        loading={state.loading}
        error={state.error}
        retry={state.reload}
      />
      {search.mercado ? (
        detail ? (
          card(
            detail,
            all.find((occurrence) => occurrence.market.id === detail.id),
          )
        ) : (
          <p>{t("Mercado no disponible")}</p>
        )
      ) : (
        <>
          {view === "Lista" && (
            <div
              className="market-scope"
              role="group"
              aria-label={t("Filtrar por productores UZTA")}
            >
              <button
                type="button"
                aria-pressed={!showOther}
                onClick={() => setShowOther(false)}
              >
                {t("Con UZTA · {count}", { count: withSellers.size })}
              </button>
              <button
                type="button"
                aria-pressed={showOther}
                onClick={() => setShowOther(true)}
              >
                {t("Todos · {count}", { count: shown.length })}
              </button>
            </div>
          )}
          <div
            className="market-date-chips"
            role="group"
            aria-label={t("Fecha")}
          >
            {quickDays.map((day, index) => (
              <button
                type="button"
                key={day}
                aria-pressed={date === day}
                onClick={() => filterByDate(date === day ? "" : day)}
              >
                {index === 0
                  ? t("Hoy")
                  : index === 1
                    ? t("Mañana")
                    : shortDate.format(new Date(day + "T12:00:00Z"))}
              </button>
            ))}
          </div>
          <div
            className="market-views"
            role="tablist"
            aria-label={t("Vista de mercados")}
          >
            {["Calendario", "Lista", "Mapa"].map((v) => (
              <button
                key={v}
                role="tab"
                aria-selected={view === v}
                onClick={() => setView(v)}
              >
                {t(v)}
              </button>
            ))}
          </div>
          <details className="market-filters">
            <summary>{t("Más filtros")}</summary>
            <div className="uzta-form">
              <label>
                {t("Fecha")}
                <input
                  type="date"
                  min={today}
                  value={date}
                  onChange={(e) => {
                    if (!e.target.value || e.target.value >= today)
                      filterByDate(e.target.value);
                  }}
                />
              </label>
              <label>
                {t("Localidad")}
                <input
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                />
              </label>
              <label>
                {t("Nombre")}
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <label>
                {t("Categoría")}
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">{t("Todas")}</option>
                  {[...categories, "Artesanía"].map((c) => (
                    <option key={c}>{t(c)}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("Distancia")}
                <select
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                >
                  <option value={0}>{t("Todas")}</option>
                  {[5, 10, 25, 50, 100].map((r) => (
                    <option key={r} value={r}>
                      {r} km
                    </option>
                  ))}
                </select>
              </label>
              {!buyer.point && radius > 0 && (
                <p role="status">
                  {t("Activa tu ubicación para filtrar por distancia.")}
                </p>
              )}
              {!buyer.point && (
                <button type="button" onClick={() => void locateBuyer()}>
                  {t("Usar mi ubicación")}
                </button>
              )}
            </div>
          </details>
          {view === "Calendario" && (
            <>
              <div className="market-month">
                <button
                  aria-label={t("Mes anterior")}
                  disabled={month === currentMonth}
                  onClick={() => move(-1)}
                >
                  <ChevronLeft />
                </button>
                <input
                  aria-label={t("Mes")}
                  type="month"
                  min={currentMonth}
                  value={month}
                  onChange={(e) => {
                    if (e.target.value >= currentMonth)
                      setMonth(e.target.value);
                  }}
                />
                <button aria-label={t("Mes siguiente")} onClick={() => move(1)}>
                  <ChevronRight />
                </button>
              </div>
              <div className="market-calendar">
                {weekdays.map((d, i) => (
                  <small key={i}>{d}</small>
                ))}
                {Array.from({ length: offset }, (_, i) => (
                  <span key={"empty" + i} />
                ))}
                {Array.from({ length: total }, (_, i) => {
                  const d =
                      month + "-" + String(i + firstDayNumber).padStart(2, "0"),
                    has = calendar.some((o) => o.day === d);
                  return (
                    <button
                      className={
                        sellerDays.has(d)
                          ? "has-uzta-sellers"
                          : has
                            ? "has-market"
                            : ""
                      }
                      aria-label={`${pickupDate(d)}${has ? " · " + t("Con mercados") : ""}${sellerDays.has(d) ? " · " + t("Con vendedores de UZTA") : ""}`}
                      aria-pressed={selectedDay === d}
                      key={d}
                      onClick={() => setSelectedDay(selectedDay === d ? "" : d)}
                    >
                      {i + firstDayNumber}
                      {has && <span aria-hidden="true">•</span>}
                    </button>
                  );
                })}
              </div>
              <button
                className="text-button"
                onClick={() => {
                  setSelectedDay("");
                  setView("Lista");
                }}
              >
                {t("Ver próximos mercados")}
              </button>
            </>
          )}
          {view === "Mapa" ? (
            <>
              <div className="market-map">
                <Suspense fallback={<SkeletonMap />}>
                  <MarketMap
                    entries={entries}
                    center={buyer.point}
                    radius={radius}
                    kind="markets"
                    onSelect={(entry) => setMapSelection([entry.farm.id])}
                    onGroup={(group) =>
                      setMapSelection(group.map((entry) => entry.farm.id))
                    }
                  />
                </Suspense>
              </div>
              {mapSelection.flatMap((key) =>
                (venues.get(key) ?? []).map((occurrence) =>
                  card(occurrence.market, occurrence),
                ),
              )}
              {hasUnmappedMarkets && (
                <p>
                  {t(
                    "Los mercados sin punto confirmado se muestran en la lista.",
                  )}
                </p>
              )}
            </>
          ) : state.loading && !shown.length ? (
            <div className="market-card" aria-hidden="true">
              <span className="route-skeleton-icon photo-skeleton" />
              <SkeletonLines count={4} />
              <span className="route-skeleton-icon route-skeleton-icon--end photo-skeleton" />
            </div>
          ) : view === "Lista" ? (
            <>
              {shown.length > 0 && (
                <section aria-labelledby="markets-with-sellers">
                  <h2 className="sr-only" id="markets-with-sellers">
                    {t("Con productores UZTA · {count}", {
                      count: withSellers.size,
                    })}
                  </h2>
                  {Array.from(withSellers.values(), (occurrence) =>
                    card(occurrence.market, occurrence),
                  )}
                </section>
              )}
              {otherMarkets.length > 0 && (
                <div className="market-other">
                  <button
                    className="text-button"
                    type="button"
                    aria-expanded={showOther}
                    aria-controls="other-markets"
                    onClick={() => setShowOther(!showOther)}
                  >
                    <span>
                      {t("Otros mercados · {count}", {
                        count: otherMarkets.length,
                      })}
                      <small lang="" translate="no">
                        {[
                          ...new Set(
                            otherMarkets.map(({ market }) => market.locality),
                          ),
                        ]
                          .slice(0, 3)
                          .join(" · ")}
                      </small>
                    </span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </button>
                  <div id="other-markets" hidden={!showOther}>
                    {showOther &&
                      otherMarkets.map((occurrence) =>
                        card(occurrence.market, occurrence),
                      )}
                  </div>
                </div>
              )}
            </>
          ) : (
            shown.map((occurrence) => card(occurrence.market, occurrence))
          )}
          {!state.loading && !state.error && !shown.length && (
            <div className="empty">
              <h2>{t("No hay mercados para esta selección")}</h2>
              <p>
                {t(
                  "Prueba otra fecha o localidad. Los vendedores pueden proponer un mercado desde su panel.",
                )}
              </p>
            </div>
          )}
        </>
      )}
      {!search.mercado && (
        <p className="market-pickup-note">
          {t(
            "Los mercados son puntos de recogida. Consulta el catálogo en la ficha de cada productor.",
          )}
        </p>
      )}
      {catalogueReview && (
        <details>
          <summary>{t("Fuentes y registros pendientes de revisión")}</summary>
          {marketCatalogue
            .filter((m) => m.review_status !== "verified")
            .map((m) => (
              <p key={m.data.source_key}>
                <a href={m.data.source_url} target="_blank" rel="noreferrer">
                  {m.data.name} · {m.data.locality}
                </a>
                <small>{m.review_note}</small>
              </p>
            ))}
          <small>
            {t("Coordenadas OSM: © OpenStreetMap contributors · ODbL 1.0")}
          </small>
        </details>
      )}
    </div>
  );
}
