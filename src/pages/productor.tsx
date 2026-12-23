import { useOffline } from "../lib/connection";
import { OpeningHoursSummary } from "../components/opening-hours";
import "../components/opening-hours.css";
import { PickupLocation } from "../components/pickup-location";
import { useMarkets } from "../components/market-data";
import { availableMarketPickups } from "../lib/markets";
import { pickupDate } from "../lib/pickup-date";
import { LoadFeedback, SkeletonLines } from "../components/route-loading";
import { OriginalText } from "../components/original-text";
import { usePageMeta } from "../lib/page-meta";
import { distanceLabel, publicMapUrl } from "../lib/nearby";
import { useBuyerLocation } from "../lib/buyer-location";
import { ProductName, ProductText } from "../components/product-text";
import { HeaderActions } from "../components/app-header";
import { LanguageSelector } from "../components/language-selector";
import { StoreCover } from "../components/store-cover";
import {
  SellerReviews,
  RatingSummary,
  useReviewSummaries,
} from "../components/seller-reviews";
import { EuskoBadge } from "../components/eusko";
import { AvailabilityLabel } from "../components/product-availability";
import { canReserve } from "../lib/availability";
import { FavoriteButton } from "../components/favorites";
import "./productor.css";
import { t, useLanguage } from "../lib/language";
import { lazy, Suspense, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  MapPin,
  Star,
  ShoppingBasket,
  Info,
  Clock,
  Plus,
  Minus,
  Banknote,
  UserRound,
  Leaf,
} from "lucide-react";
import { Modal, Photo, euro, useDemo } from "../design";
import {
  futureSlot,
  isMarketPickupSlot,
  type Farm,
  type Product,
} from "../lib/local-model";
import { ShareStore } from "../components/share-store";
import { sellerPosition } from "../lib/sellers";
import type { MarketPickup } from "../lib/market-pickup";
const ProducerLocationMap = lazy(
  () => import("../components/producer-location-map"),
);
export function Productor() {
  useLanguage();
  const { data, mode, busy, storageError } = useDemo();
  const search = useSearch({ strict: false }) as {
    tienda?: string;
    producto?: string;
  };
  const farm = data.farms.find(
    (f) =>
      f.catalogVisible !== false &&
      f.id ===
        (search.tienda ??
          (mode === "demo"
            ? "urki"
            : data.farms.find((f) => f.catalogVisible !== false)?.id)),
  );
  const title =
    farm?.name ??
    t(
      busy || storageError
        ? "Productor"
        : search.tienda
          ? "Productor no encontrado"
          : "Aún no hay productores publicados",
    );
  usePageMeta({
    title,
    language: farm ? (farm.nameLanguage ?? "") : undefined,
  });
  if (!farm && (busy || storageError)) {
    return (
      <div className="uzta-producer">
        <h1 className="sr-only">{title}</h1>
        {busy && (
          <div className="producer-hero" aria-hidden="true">
            <div className="photo photo-skeleton" />
            <SkeletonLines />
          </div>
        )}
      </div>
    );
  }
  if (!farm)
    return (
      <div className="empty">
        <h1>{title}</h1>
      </div>
    );
  return (
    <ProducerProfile key={farm.id} farm={farm} productId={search.producto} />
  );
}

function ProducerProfile({
  farm,
  productId,
}: {
  farm: Farm;
  productId?: string;
}) {
  const [tab, setTab] = useState("Productos");
  const navigate = useNavigate();
  const { data, run, mode, busy, storageError } = useDemo();
  const offline = useOffline();
  const buyerLocation = useBuyerLocation();
  const markets = useMarkets();
  const { direct, market } = nextPickups(farm, markets.data);
  const nextPickup = direct ?? market;
  const directSchedule =
    tab === "Horarios"
      ? farm.slots
          .filter(
            (slot) =>
              futureSlot(slot) && !isMarketPickupSlot(slot) && !slot.recurring,
          )
          .sort(comparePickups)
      : [];
  const reviews = useReviewSummaries([farm.id]);
  const products = data.products.filter(
    (product) =>
      product.farmId === farm.id &&
      product.active &&
      product.catalogVisible !== false,
  );
  const sheetProduct = products.find((product) => product.id === productId);
  const controlsDisabled = offline || !!storageError || busy;
  const total = data.products.reduce(
    (sum, product) =>
      sum + product.priceCents * (data.quantities[product.id] ?? 0),
    0,
  );
  const itemCount = data.products.filter(
    (product) => (data.quantities[product.id] ?? 0) > 0,
  ).length;
  const avatar =
    farm.avatar === null ? undefined : (farm.avatar ?? farm.avatarUrl);
  const initials = farm.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase();
  function closeSheet() {
    void navigate({
      to: "/productor",
      search: { tienda: farm.id },
      replace: true,
    });
  }
  const position = sellerPosition(farm.position, farm.sellerType);
  const mapsUrl = publicMapUrl(position);
  const distance =
    buyerLocation.point && position
      ? distanceLabel(buyerLocation.point, position)
      : farm.distance;
  const location = (
    <>
      <MapPin size={17} aria-hidden="true" />
      <span>
        <OriginalText text={farm.location} /> {distance ? `· ${distance}` : ""}
      </span>
    </>
  );
  const tabs = [
    ["Productos", ShoppingBasket],
    ["Información", Info],
    ["Horarios", Clock],
    ["Opiniones", Star],
  ] as const;
  return (
    <div className="uzta-producer">
      <HeaderActions>
        <FavoriteButton
          id={farm.id}
          name={farm.name}
          target="seller"
          className="producer-favorite"
        />
        <ShareStore id={farm.id} name={farm.name} demo={mode === "demo"} />
      </HeaderActions>
      <div className="producer-hero">
        <StoreCover
          farm={farm}
          crop={mode === "demo" ? [480, 105, 170, 110] : [0, 0, 0, 0]}
          label={`${t(mode === "demo" ? "Explotación de ejemplo" : "Explotación")}: ${farm.name}`}
        />
      </div>
      <div className="producer-intro">
        {avatar || mode === "demo" ? (
          <Photo
            className="avatar farm-avatar"
            src={avatar}
            crop={mode === "demo" ? [383, 184, 78, 82] : [0, 0, 0, 0]}
            label={
              mode === "demo"
                ? t("Productor de ejemplo")
                : t("Avatar de {producer}", { producer: farm.name })
            }
          />
        ) : (
          <span className="farm-avatar farm-initials" aria-hidden="true">
            {initials}
          </span>
        )}
        <h1 lang={farm.nameLanguage ?? ""} translate="no">
          {farm.name}
        </h1>
        <p className="producer-location-summary">
          <OriginalText text={farm.location} />
          {distance ? <> · {distance}</> : null}
          {" · "}
          {t(products.length === 1 ? "{count} producto" : "{count} productos", {
            count: products.length,
          })}
        </p>
        {farm.description && (
          <p className="producer-description-summary">
            <OriginalText
              text={farm.description}
              language={farm.descriptionLanguage}
            />
          </p>
        )}
        <div className="farm-meta">
          <EuskoBadge farm={farm} />
          {farm.ecological ? (
            <span className="eco">
              <Leaf size={13} aria-hidden="true" />
              {t("Ecológico")}
            </span>
          ) : null}
          {nextPickup && (
            <span className="producer-pickup-pill">
              {t("Recogida:")} {pickupDate(nextPickup.date)}
            </span>
          )}
          <RatingSummary value={reviews.rows[0]} />
        </div>
      </div>
      <ProducerPickup
        farm={farm}
        direct={direct}
        market={market}
        markets={markets}
      />
      <div
        className="producer-tabs"
        role="tablist"
        aria-label={t("Ficha del productor")}
      >
        {tabs.map(([label, Icon]) => (
          <button
            key={label}
            id={`tab-${label}`}
            role="tab"
            aria-controls="producer-panel"
            aria-selected={tab === label}
            onClick={() => setTab(label)}
          >
            <Icon size={16} aria-hidden="true" />
            {t(label)}
          </button>
        ))}
      </div>
      <section
        id="producer-panel"
        role="tabpanel"
        aria-labelledby={`tab-${tab}`}
      >
        {tab === "Productos" ? (
          <>
            <div className="producer-product-heading">
              <h2>{t("Productos disponibles")}</h2>
              <span>
                {t("{count} disponibles", {
                  count: products.filter(canReserve).length,
                })}
              </span>
            </div>
            <div className="producer-products">
              {products.map((product) => (
                <ProductName
                  key={product.id}
                  {...product}
                  enabled={mode !== "demo"}
                >
                  {(name, lang) => {
                    const quantity = data.quantities[product.id] ?? 0;
                    return (
                      <article>
                        <Link
                          className="producer-product-open"
                          to="/productor"
                          search={{ tienda: farm.id, producto: product.id }}
                          aria-label={t("Ver ficha de {name}", { name })}
                        >
                          <ProductPhoto product={product} name={name} />
                          <div className="producer-product-copy">
                            <h3 lang={lang}>{name}</h3>
                            <p className="producer-product-price">
                              {euro(product.priceCents)}/{t(product.unit)} ·{" "}
                              <span>{stockLabel(product)}</span>
                            </p>
                            {!canReserve(product) && (
                              <AvailabilityLabel product={product} />
                            )}
                          </div>
                        </Link>
                        <div className="product-actions">
                          <ProductStepper
                            name={name}
                            unit={product.unit}
                            quantity={quantity}
                            reduce={() =>
                              void run({
                                type: "quantity",
                                id: product.id,
                                delta: -1,
                              })
                            }
                            increase={() =>
                              void run({
                                type: "quantity",
                                id: product.id,
                                delta: 1,
                              })
                            }
                            canReduce={!controlsDisabled && quantity > 0}
                            canIncrease={
                              !controlsDisabled &&
                              canReserve(product) &&
                              quantity < product.stock
                            }
                          />
                        </div>
                      </article>
                    );
                  }}
                </ProductName>
              ))}
            </div>
          </>
        ) : null}
        {tab === "Información" ? (
          <div className="info-panel">
            <h2>{t("Información del productor")}</h2>
            <p>
              {farm.description ? (
                <OriginalText
                  text={farm.description}
                  language={farm.descriptionLanguage}
                />
              ) : (
                t("Sin descripción añadida.")
              )}
            </p>
            {mapsUrl ? (
              <a
                className="location"
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {location}
                <small>{t("Abrir en Google Maps")}</small>
              </a>
            ) : (
              <p className="location">{location}</p>
            )}
            {position ? (
              <Suspense fallback={<SkeletonLines count={3} />}>
                <ProducerLocationMap
                  position={position}
                  name={farm.name}
                  approximate={farm.sellerType === "private"}
                />
              </Suspense>
            ) : (
              <p className="subtle">
                {t("El vendedor todavía no ha publicado un punto en el mapa.")}
              </p>
            )}
            {farm.ecological ? (
              <p className="producer-characteristic">
                <Leaf size={16} />
                {t("Ecológico")}
              </p>
            ) : null}
          </div>
        ) : null}
        {tab === "Horarios" ? (
          <div className="info-panel">
            <OpeningHoursSummary farm={farm} />
            <h2>{t("Recogida con el productor")}</h2>
            {directSchedule.length ? (
              directSchedule.map((s) => (
                <p key={s.id}>
                  <PickupTime pickup={s} />
                </p>
              ))
            ) : !farm.openingHours?.length ? (
              <p>
                {t(
                  "El productor aún no ha publicado horarios de recogida directa.",
                )}
              </p>
            ) : null}
          </div>
        ) : null}
        {tab === "Opiniones" ? (
          <div className="info-panel">
            <h2>{t("Opiniones")}</h2>
            <SellerReviews producerId={farm.id} summaries={reviews} />
          </div>
        ) : null}
      </section>
      <div className="producer-basket-bar">
        <div className="producer-basket-summary">
          <span>
            {t(itemCount === 1 ? "{count} producto" : "{count} productos", {
              count: itemCount,
            })}{" "}
            · {euro(total)}
          </span>
          <span>{t("Pago al recoger")}</span>
        </div>
        <Link
          className="primary action-link"
          to="/cesta"
          aria-label={t("Ver cesta")}
        >
          {t("Ver cesta")} · {euro(total)}
        </Link>
      </div>
      {sheetProduct && (
        <ProductSheet
          key={sheetProduct.id}
          product={sheetProduct}
          farm={farm}
          next={nextPickup}
          productCount={products.length}
          close={closeSheet}
        />
      )}
    </div>
  );
}

type PickupOption = {
  date: string;
  start: string;
  end: string;
  marketPickup?: MarketPickup;
  marketLabel?: string;
  marketParticipationId?: string;
};

function nextPickups(
  farm: Farm,
  marketData: ReturnType<typeof useMarkets>["data"],
) {
  const slots = farm.slots
    .filter((slot) => futureSlot(slot))
    .sort(comparePickups);
  const direct = slots.find((slot) => !isMarketPickupSlot(slot));
  const marketOptions = [
    ...slots.filter(isMarketPickupSlot).map((slot) => ({
      ...slot,
      marketLabel: slot.marketLabel ?? t("Recogida en mercado"),
    })),
    ...availableMarketPickups(marketData, farm.id).flatMap(
      ({ day, opens, closes, market }) =>
        opens && closes
          ? [
              {
                date: day,
                start: opens,
                end: closes,
                marketPickup: {
                  id: market.id,
                  name: market.name,
                  address: market.address,
                  locality: market.locality,
                  lat: market.latitude,
                  lng: market.longitude,
                  date: day,
                  timezone: market.timezone,
                },
              },
            ]
          : [],
    ),
  ].sort(comparePickups);
  return { direct, market: marketOptions[0] };
}

function comparePickups(a: PickupOption, b: PickupOption) {
  return (a.date + a.start).localeCompare(b.date + b.start);
}

function ProducerPickup({
  farm,
  direct,
  market,
  markets,
}: {
  farm: Farm;
  direct?: PickupOption;
  market?: PickupOption;
  markets: ReturnType<typeof useMarkets>;
}) {
  return (
    <section
      className="producer-pickup"
      aria-labelledby="producer-pickup-title"
    >
      <MapPin size={18} aria-hidden="true" />
      <div>
        <h2 id="producer-pickup-title">{t("Recogida y pago")}</h2>
        <p>
          <strong>{t("Recogida con el productor")}</strong>
        </p>
        {direct ? (
          <>
            <p>
              <PickupTime pickup={direct} />
            </p>
            <PickupLocation compact farm={farm} />
          </>
        ) : (
          <p>
            {t(
              "El productor aún no ha publicado horarios de recogida directa.",
            )}
          </p>
        )}
        {(market || markets.loading || markets.error) && (
          <details
            className="producer-market-pickup"
            open={!direct && !!market}
          >
            <summary>{t("Recogida en mercado")}</summary>
            <LoadFeedback
              loading={markets.loading}
              error={markets.error}
              retry={markets.reload}
            />
            {market && (
              <>
                <p>
                  <PickupTime pickup={market} />
                </p>
                <PickupLocation
                  compact
                  farm={farm}
                  market={market.marketPickup}
                  marketLabel={market.marketLabel}
                />
              </>
            )}
          </details>
        )}
        <p>
          {t(
            "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
          )}
        </p>
      </div>
    </section>
  );
}

function PickupTime({ pickup }: { pickup: PickupOption }) {
  return (
    <>
      {pickupDate(pickup.date)} · {pickup.start} – {pickup.end}
    </>
  );
}

function ProductPhoto({ product, name }: { product: Product; name: string }) {
  return (
    <Photo
      src={product.photo === undefined ? product.photoUrl : product.photo}
      crop={product.photo === null ? [0, 0, 0, 0] : product.crop}
      label={name}
    />
  );
}

function stockLabel(product: Product) {
  return t("Quedan {stock} {unit}", {
    stock: product.stock,
    unit: t(product.unit),
  });
}

function ProductStepper({
  name,
  unit,
  quantity,
  canReduce,
  canIncrease,
  reduce,
  increase,
}: {
  name: string;
  unit: Product["unit"];
  quantity: number;
  canReduce: boolean;
  canIncrease: boolean;
  reduce: () => void;
  increase: () => void;
}) {
  const label = t("Cantidad de") + " " + name;
  return (
    <div className="product-quantity" role="group" aria-label={label}>
      <button
        type="button"
        disabled={!canReduce}
        aria-label={t("Reducir") + " " + name}
        onClick={reduce}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <output aria-live="polite" aria-label={label}>
        {quantity} {t(unit)}
      </output>
      <button
        type="button"
        disabled={!canIncrease}
        aria-label={t("Aumentar") + " " + name}
        onClick={increase}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

function ProductSheet({
  product,
  farm,
  next,
  productCount,
  close,
}: {
  product: Product;
  farm: Farm;
  next?: PickupOption;
  productCount: number;
  close: () => void;
}) {
  const [requested, setRequested] = useState(1);
  const [adding, setAdding] = useState(false);
  const submitting = useRef(false);
  const offline = useOffline();
  const { data, run, mode, busy, storageError } = useDemo();
  const available = canReserve(product)
    ? Math.max(0, product.stock - (data.quantities[product.id] ?? 0))
    : 0;
  const quantity = Math.min(requested, available);
  const total = euro(quantity * product.priceCents);
  const disabled = offline || !!storageError || busy || adding;
  async function add() {
    if (disabled || submitting.current || !quantity) return;
    submitting.current = true;
    setAdding(true);
    try {
      if (await run({ type: "quantity", id: product.id, delta: quantity }))
        close();
    } finally {
      submitting.current = false;
      setAdding(false);
    }
  }
  return (
    <ProductText {...product} enabled={mode !== "demo"}>
      {(name, details) => (
        <Modal title={t("Ficha del producto")} close={close}>
          <div className="producer-product-sheet">
            <div className="producer-sheet-language">
              <LanguageSelector />
            </div>
            <div className="producer-sheet-scroll">
              <div className="producer-sheet-hero">
                <ProductPhoto product={product} name={name} />
              </div>
              <div className="producer-sheet-content">
                <div className="producer-sheet-badges">
                  {farm.ecological && (
                    <span className="producer-sheet-bio">{t("Ecológico")}</span>
                  )}
                  <span>
                    <OriginalText
                      text={farm.name}
                      language={farm.nameLanguage}
                    />
                  </span>
                  <FavoriteButton id={product.id} name={name} />
                </div>
                {details}
                <div className="producer-sheet-price">
                  <span>
                    <strong>{euro(product.priceCents)}</strong> /{" "}
                    {t(product.unit)}
                  </span>
                  <span>{stockLabel(product)}</span>
                </div>
                {!canReserve(product) && (
                  <AvailabilityLabel product={product} />
                )}
                <div className="producer-sheet-quantity">
                  <strong>{t("Cantidad")}</strong>
                  <ProductStepper
                    name={name}
                    unit={product.unit}
                    quantity={quantity}
                    canReduce={!disabled && quantity > 1}
                    canIncrease={!disabled && quantity < available}
                    reduce={() => setRequested(quantity - 1)}
                    increase={() => setRequested(quantity + 1)}
                  />
                </div>
                <div className="producer-sheet-context">
                  <div>
                    <MapPin size={18} aria-hidden="true" />
                    <div>
                      <strong>
                        {t(
                          next && isMarketPickupSlot(next)
                            ? "Recogida en mercado"
                            : "Recogida con el productor",
                        )}
                      </strong>
                      <p>
                        {next ? (
                          <PickupTime pickup={next} />
                        ) : (
                          t(
                            "El productor aún no ha publicado horarios de recogida directa.",
                          )
                        )}
                      </p>
                      {next && (
                        <PickupLocation
                          compact
                          farm={farm}
                          market={next.marketPickup}
                          marketLabel={next.marketLabel}
                        />
                      )}
                    </div>
                  </div>
                  <div>
                    <UserRound size={18} aria-hidden="true" />
                    <div>
                      <strong>
                        <OriginalText
                          text={farm.name}
                          language={farm.nameLanguage}
                        />
                      </strong>
                      <p>
                        <OriginalText text={farm.location} /> ·{" "}
                        {t(
                          productCount === 1
                            ? "{count} producto"
                            : "{count} productos",
                          { count: productCount },
                        )}
                      </p>
                    </div>
                  </div>
                  <div>
                    <Banknote size={18} aria-hidden="true" />
                    <div>
                      <strong>{t("Pago al recoger")}</strong>
                      <p>
                        {t(
                          "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
                        )}
                      </p>
                      <EuskoBadge farm={farm} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="producer-sheet-footer">
              <span>
                {quantity} {t(product.unit)} · {total}
              </span>
              <button
                type="button"
                className="primary"
                disabled={disabled || !quantity}
                onClick={() => void add()}
              >
                {t("Añadir a la cesta")} · {total}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </ProductText>
  );
}
