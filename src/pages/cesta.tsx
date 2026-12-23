import { useOffline } from "../lib/connection";
import { Access } from "../components/access";
import { OriginalText } from "../components/original-text";
import {
  CloudLoadFeedback,
  LoadFeedback,
  SkeletonLines,
} from "../components/route-loading";
import { usePageMeta } from "../lib/page-meta";
import { PickupProducer } from "../components/pickup-producer";
import { ProductName } from "../components/product-text";
import { ReservationQr } from "../components/reservation-qr";
import { MarketPickupChoices } from "../components/market-pickup-choices";
import { PaymentChoice } from "../components/eusko";
import {
  acceptsEusko,
  paymentAllowed,
  type PaymentPreference,
} from "../lib/eusko";
import cloudConfig from "../../config/uzta-cloud.public.json";
import { AvailabilityLabel } from "../components/product-availability";
import { canReserve as productReservable } from "../lib/availability";
import "./cesta.css";
import { t, useLanguage } from "../lib/language";
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Trash2,
  Minus,
  Plus,
  CalendarDays,
  Check,
  ShoppingBasket,
  ChevronLeft,
} from "lucide-react";
import { Photo, euro, useDemo } from "../design";
import { pickupDate } from "../lib/pickup-date";
import { PickupLocation } from "../components/pickup-location";
import {
  pendingReservationId,
  reservationCode,
  pendingBatchKey,
  pendingBatchSchema,
} from "../lib/checkout-receipt";
import {
  futureSlot,
  isMarketPickupSlot,
  type ReservationSelection,
  type Slot,
} from "../lib/local-model";
import { pickupCalendarUrl } from "../lib/pickup-calendar";

export function Cesta() {
  useLanguage();
  usePageMeta({ title: t("Cesta") });
  const {
    data,
    run,
    mode,
    busy,
    userId,
    storageError,
    loadingData,
    retryLoad,
  } = useDemo();
  const offline = useOffline();
  const guest = mode === "cloud" && !data.sessionActive;
  const [access, setAccess] = useState<string | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [payment, setPayment] = useState<{
    farm: string;
    value: PaymentPreference;
  }>({ farm: "", value: "EUR" });
  const [date, setDate] = useState("");
  const [reviewed, setReviewed] = useState("");
  const [receipt, setReceipt] = useState("");
  const [batchReceipt, setBatchReceipt] = useState<ReservationSelection[]>([]);
  const [choices, setChoices] = useState<
    Record<string, { slot: string; payment: PaymentPreference }>
  >({});
  const [error, setError] = useState("");
  const finished = useRef(false);
  const [slot, setSlot] = useState("");
  const submitting = useRef(false);
  const requestId = useRef<string>(crypto.randomUUID());
  const items = data.products.filter((p) => (data.quantities[p.id] ?? 0) > 0);
  const farm = data.farms.find((f) => f.id === items[0]?.farmId);
  const preference = payment.farm === farm?.id ? payment.value : "EUR";
  const paymentEnabled = mode === "demo" || cloudConfig.euskoReady;
  const slots = farm?.slots.filter((s) => futureSlot(s)) ?? [];
  const directSlots = slots.filter((s) => !isMarketPickupSlot(s));
  const marketSlots = slots.filter(isMarketPickupSlot);
  const marketEnabled = cloudConfig.marketsReady && mode === "cloud";
  const total = items.reduce(
    (sum, p) => sum + p.priceCents * data.quantities[p.id],
    0,
  );
  const unavailable = items.some(
    (p) => !productReservable(p) || data.quantities[p.id] > p.stock,
  );
  const dates = [...new Set(directSlots.map((s) => s.date))].sort();
  const chosenSlot = slots.find((s) => s.id === slot && s.date === date);
  const validSlot = !!chosenSlot;
  const multipleSellers = new Set(items.map((p) => p.farmId)).size > 1;
  const groups = [...new Set(items.map((item) => item.farmId))].map((id) => ({
    id,
    seller: data.farms.find((producer) => producer.id === id),
    products: items.filter((item) => item.farmId === id),
  }));
  const sellers = data.farms.filter((seller) =>
    items.some((item) => item.farmId === seller.id),
  );
  const itemCount = items.reduce(
    (sum, product) => sum + data.quantities[product.id],
    0,
  );
  const checkout = items.length > 0 && (!!access || step > 1);
  const checkoutStage = step === 3 ? 2 : 1;
  const checkoutHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (checkout) {
      checkoutHeading.current
        ?.closest(".app")
        ?.scrollIntoView?.({ block: "start" });
      checkoutHeading.current?.focus({ preventScroll: true });
    }
  }, [checkout, step]);
  const suggestions =
    !items.length && !loadingData && !storageError
      ? data.products
          .filter(
            (product) =>
              productReservable(product) &&
              product.catalogVisible !== false &&
              data.farms.some(
                (seller) =>
                  seller.id === product.farmId &&
                  seller.catalogVisible !== false,
              ),
          )
          .slice(0, 2)
      : [];
  const canReserveBatch =
    multipleSellers &&
    !busy &&
    !unavailable &&
    !storageError &&
    !offline &&
    data.sessionActive &&
    sellers.length >= 2 &&
    sellers.length <= 20 &&
    sellers.every(
      (seller) =>
        seller.slots.some(
          (s) => s.id === choices[seller.id]?.slot && futureSlot(s),
        ) && paymentAllowed(seller, choices[seller.id]?.payment ?? "EUR"),
    );
  async function reserveBatch() {
    if (!canReserveBatch || submitting.current || finished.current) return;
    submitting.current = true;
    setError("");
    try {
      const raw =
        mode === "cloud" && userId
          ? localStorage.getItem(pendingBatchKey(userId))
          : null;
      const pending = raw
        ? pendingBatchSchema.parse(JSON.parse(raw)).orders
        : [];
      const orders = sellers.map((seller) => ({
        id:
          pending.find((order) => order.farmId === seller.id)?.id ??
          crypto.randomUUID(),
        farmId: seller.id,
        slotId: choices[seller.id].slot,
        paymentPreference: choices[seller.id].payment,
      }));
      if (
        await run({
          type: "reserve-many",
          orders,
          now: new Date().toISOString(),
        })
      ) {
        finished.current = true;
        setBatchReceipt(orders);
      }
    } catch {
      setError(
        "No se pudo comprobar la reserva pendiente. Actualiza tus pedidos antes de repetir.",
      );
    } finally {
      submitting.current = false;
    }
  }
  const reviewKey = JSON.stringify({
    items: items.map((p) => [
      p.id,
      data.quantities[p.id],
      p.priceCents,
      p.active,
      p.stock,
      p.availability,
      p.expectedAvailableOn,
    ]),
    preference,
    paymentMethods: [farm?.euskoNotes, farm?.euskoDigital],
    pickup: chosenSlot,
    message: data.message,
  });
  useEffect(() => {
    if (!access || guest) return;
    setAccess(null);
    if (access !== reviewKey) {
      setError(
        "La cesta ha cambiado al iniciar sesión. Revisa los productos antes de continuar.",
      );
      return;
    }
    if (items.length && !multipleSellers) setStep(2);
  }, [access, guest, items.length, multipleSellers, reviewKey]);
  const changed = step === 3 && reviewed !== reviewKey;
  const canReserve =
    !busy &&
    !offline &&
    !storageError &&
    !unavailable &&
    (!paymentEnabled || paymentAllowed(farm, preference)) &&
    !multipleSellers &&
    validSlot &&
    items.length > 0 &&
    data.sessionActive &&
    !changed;

  async function reserve() {
    if (submitting.current || finished.current || !canReserve) return;
    submitting.current = true;
    setError("");
    try {
      const reservationId =
        mode === "cloud" && userId
          ? (pendingReservationId(userId) ?? requestId.current)
          : requestId.current;
      const ok = await run({
        type: "reserve",
        id: reservationId,
        slotId: slot,
        now: new Date().toISOString(),
        ...(paymentEnabled ? { paymentPreference: preference } : {}),
      });
      if (ok) {
        finished.current = true;
        setReceipt(reservationId);
      }
    } catch {
      setError(
        "No se pudo comprobar la reserva pendiente. Actualiza tus pedidos antes de repetir.",
      );
    } finally {
      submitting.current = false;
    }
  }
  if (receipt || batchReceipt.length) {
    const receiptIds = receipt
      ? [receipt]
      : batchReceipt.map((order) => order.id);
    return (
      <div className="uzta-basket checkout-receipt">
        <h1 className="sr-only">{t("Tu cesta")}</h1>
        <div className="receipt-check" aria-hidden="true">
          <Check size={37} />
        </div>
        <h2>{t(receipt ? "Reserva registrada" : "Reservas registradas")}</h2>
        <p role="status">
          {t(
            receipt
              ? "Tu reserva se ha guardado. No vuelvas a confirmarla."
              : "Tus reservas se han guardado.",
          )}
        </p>
        <p className="payment-note">
          {t(
            "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
          )}
        </p>
        {receiptIds.map((id) => {
          const order = data.orders.find((entry) => entry.id === id);
          const seller = data.farms.find((entry) => entry.id === order?.farmId);
          const calendar = order && pickupCalendarUrl(order, seller);
          return (
            <section className="receipt-details" key={id}>
              {order && (
                <>
                  <h3>
                    <OriginalText
                      text={order.farmName}
                      language={seller?.nameLanguage}
                    />
                  </h3>
                  <p>
                    {pickupDate(order.pickup.date)} · {order.pickup.start}–
                    {order.pickup.end}
                  </p>
                  <PickupLocation
                    compact
                    farm={seller}
                    market={order.pickup.marketPickup}
                    marketLabel={order.pickup.marketLabel}
                  />
                </>
              )}
              <p>
                {t("Número de reserva")}{" "}
                <strong className="reservation-number">
                  {reservationCode(id)}
                </strong>
              </p>
              <ReservationQr id={id} />
              {calendar && (
                <a
                  className="receipt-secondary"
                  href={calendar}
                  download="recogida-uzta.ics"
                >
                  {t("Añadir al calendario")}
                </a>
              )}
              <Link className="primary" to="/pedidos" search={{ pedido: id }}>
                {t("Ver mi reserva")}
              </Link>
            </section>
          );
        })}
        <Link className="text-button" to="/">
          {t("Seguir comprando")}
        </Link>
      </div>
    );
  }
  const basketItems = (
    <div className="basket-items" aria-busy={!!loadingData && !items.length}>
      {groups.map(({ id, seller, products }, index) => {
        const pickup = multipleSellers
          ? seller?.slots.find(
              (s) => s.id === choices[id]?.slot && futureSlot(s),
            )
          : chosenSlot;
        return (
          <section
            key={id}
            className="basket-group"
            aria-labelledby={`basket-seller-${index}`}
          >
            <header className="basket-group-heading">
              <span className="basket-seller-initials" aria-hidden="true">
                {seller?.name
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((word) => word[0])
                  .join("")
                  .toUpperCase() || "?"}
              </span>
              <div>
                <h2 id={`basket-seller-${index}`}>
                  {seller ? (
                    <OriginalText
                      text={seller.name}
                      language={seller.nameLanguage}
                    />
                  ) : (
                    t("Productor no disponible.")
                  )}
                </h2>
                {seller && (
                  <div>
                    {pickup ? (
                      <>
                        <PickupLocation
                          compact
                          farm={seller}
                          market={pickup.marketPickup}
                          marketLabel={pickup.marketLabel}
                        />
                        <p>
                          {pickupDate(pickup.date)} · {pickup.start} –{" "}
                          {pickup.end}
                        </p>
                      </>
                    ) : (
                      <p>
                        {t("Recogida")} · {t("Por elegir")}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </header>
            {products.map((p) => (
              <ProductName
                key={p.id}
                {...p}
                enabled={
                  mode !== "demo" && p.active && p.catalogVisible !== false
                }
              >
                {(displayName, lang) => (
                  <article className="basket-item">
                    <Photo
                      src={p.photo === undefined ? p.photoUrl : p.photo}
                      crop={p.photo === null ? [0, 0, 0, 0] : p.crop}
                      label={displayName}
                    />
                    <div>
                      <h3 lang={lang}>{displayName}</h3>
                      <p>
                        {data.quantities[p.id]} {t(p.unit)} ×{" "}
                        {euro(p.priceCents)}
                      </p>
                      <div className="quantity">
                        <button
                          disabled={
                            offline || busy || checkout || !!storageError
                          }
                          aria-label={`${t("Reducir")} ${displayName}`}
                          onClick={() =>
                            run({ type: "quantity", id: p.id, delta: -1 })
                          }
                        >
                          <Minus size={15} />
                        </button>
                        <output
                          aria-label={`${t("Cantidad de")} ${displayName}`}
                        >
                          {data.quantities[p.id]}
                        </output>
                        <button
                          disabled={
                            offline ||
                            busy ||
                            checkout ||
                            !!storageError ||
                            !productReservable(p) ||
                            data.quantities[p.id] >= p.stock
                          }
                          aria-label={`${t("Aumentar")} ${displayName}`}
                          onClick={() =>
                            run({ type: "quantity", id: p.id, delta: 1 })
                          }
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                      <AvailabilityLabel product={p} />
                      {!productReservable(p) ||
                      data.quantities[p.id] > p.stock ? (
                        <small role="alert">
                          {t("Revisa el stock disponible (")}
                          {p.stock}).
                        </small>
                      ) : null}
                    </div>
                    <div className="item-end">
                      <button
                        disabled={offline || busy || checkout || !!storageError}
                        aria-label={`${t("Eliminar")} ${displayName}`}
                        onClick={() => run({ type: "remove", id: p.id })}
                      >
                        <Trash2 size={18} />
                      </button>
                      <strong>
                        {euro(p.priceCents * data.quantities[p.id])}
                      </strong>
                    </div>
                  </article>
                )}
              </ProductName>
            ))}
          </section>
        );
      })}
      {!items.length &&
        (loadingData ? (
          <div className="basket-item" aria-hidden="true">
            <div className="photo photo-skeleton" />
            <SkeletonLines />
          </div>
        ) : !storageError ? (
          <div className="basket-empty">
            <div className="empty-illustration" aria-hidden="true">
              <ShoppingBasket size={43} strokeWidth={1.35} />
            </div>
            <h2>{t("La cesta está vacía")}</h2>
            <p>{t("Descubre qué tienen los productores esta semana.")}</p>
            <Link className="primary" to="/">
              {t("Ver productos")}
            </Link>
            <Link className="text-button" to="/mercados">
              {t("Mercados de esta semana")}
            </Link>
          </div>
        ) : null)}
      {suggestions.length > 0 && (
        <section className="basket-suggestions">
          <h2>{t("Lo que tienen esta semana")}</h2>
          {suggestions.map((product) => {
            const seller = data.farms.find(
              (farm) => farm.id === product.farmId,
            );
            return (
              <ProductName
                key={product.id}
                {...product}
                enabled={mode === "cloud"}
              >
                {(name, lang) => (
                  <article className="basket-item">
                    <Photo
                      src={
                        product.photo === undefined
                          ? product.photoUrl
                          : product.photo
                      }
                      crop={
                        product.photo === null ? [0, 0, 0, 0] : product.crop
                      }
                      label={name}
                    />
                    <div>
                      <h3 lang={lang}>
                        <Link
                          to="/productor"
                          search={{
                            tienda: product.farmId,
                            producto: product.id,
                          }}
                        >
                          {name}
                        </Link>
                      </h3>
                      <p>
                        {seller && (
                          <>
                            <OriginalText
                              text={seller.name}
                              language={seller.nameLanguage}
                            />{" "}
                            ·{" "}
                          </>
                        )}
                        {euro(product.priceCents)} / {t(product.unit)}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="basket-suggestion-add"
                      aria-label={t("Añadir {name} a la cesta", { name })}
                      disabled={busy || offline}
                      onClick={() =>
                        void run({
                          type: "quantity",
                          id: product.id,
                          delta: 1,
                        })
                      }
                    >
                      <Plus size={21} aria-hidden="true" />
                    </button>
                  </article>
                )}
              </ProductName>
            );
          })}
        </section>
      )}
    </div>
  );
  return (
    <div className={`uzta-basket${checkout ? " basket-confirmation" : ""}`}>
      <header className="basket-heading">
        {checkout && (
          <button
            type="button"
            className="basket-stage-back"
            disabled={busy}
            aria-label={t(
              step === 3 ? "Cambiar recogida" : "Volver a la cesta",
            )}
            onClick={() =>
              access ? setAccess(null) : setStep(step === 3 ? 2 : 1)
            }
          >
            <ChevronLeft aria-hidden="true" size={23} />
          </button>
        )}
        <h1
          className="basket-title"
          tabIndex={checkout ? -1 : undefined}
          ref={checkoutHeading}
        >
          <span className={checkout ? "sr-only" : undefined}>
            {t("Tu cesta")}
          </span>
          {checkout && (
            <span aria-hidden="true">
              {t(
                access || step === 3 ? "Confirmar reserva" : "Elegir recogida",
              )}
            </span>
          )}
        </h1>
        <span>
          {checkout
            ? t("{step} de {total}", {
                step: checkoutStage,
                total: 2,
              })
            : groups.length > 1
              ? t("{count} productores", { count: groups.length })
              : t(itemCount === 1 ? "1 artículo" : "{count} artículos", {
                  count: itemCount,
                })}
        </span>
      </header>
      {checkout && (
        <ol className="checkout-steps" aria-label={t("Pasos de la reserva")}>
          {[
            access ? "Entra para confirmar" : "Elegir recogida",
            "Confirmar reserva",
          ].map((label, i) => (
            <li
              key={label}
              aria-current={checkoutStage === i + 1 ? "step" : undefined}
              className={
                checkoutStage >= i + 1 ? "checkout-step-reached" : undefined
              }
            >
              <span className="sr-only">{t(label)}</span>
            </li>
          ))}
        </ol>
      )}
      <div className="basket-layout">
        {!checkout && basketItems}
        <aside className="basket-summary">
          <div className="basket-load-feedback">
            <CloudLoadFeedback />
          </div>
          {offline && items.length > 0 && (
            <p className="basket-offline-note" role="status">
              {t("Vuelve a conectarte para actualizar los precios y reservar.")}
            </p>
          )}
          <div className="basket-breakdown" hidden={!items.length}>
            {items.length > 0 && (
              <dl className="basket-totals">
                <div>
                  <dt>{t("Subtotal")}</dt>
                  <dd>{euro(total)}</dd>
                </div>
                <div>
                  <dt>{t("Recogida")}</dt>
                  <dd>
                    {chosenSlot
                      ? `${pickupDate(chosenSlot.date)} · ${chosenSlot.start} – ${chosenSlot.end}`
                      : multipleSellers
                        ? t("Por productor")
                        : t("Por elegir")}
                  </dd>
                </div>
                <div>
                  <dt>{t("Forma de pago")}</dt>
                  <dd>{preference === "EUSKO" ? "Eusko" : t("Al recoger")}</dd>
                </div>
              </dl>
            )}
            <div className="total">
              <strong>{t("Total")}</strong>
              <strong aria-label={t("Total de productos")}>
                {euro(total)}
              </strong>
            </div>
          </div>
          {error && (
            <div role="alert">
              <LoadFeedback
                loading={false}
                error={error}
                retry={
                  retryLoad &&
                  (() => {
                    setError("");
                    retryLoad();
                  })
                }
              />
            </div>
          )}
          {!items.length ? null : guest ? (
            items.length > 0 &&
            (access ? (
              <section
                className="checkout"
                aria-label={t("Entra para confirmar")}
              >
                <Access checkout />
              </section>
            ) : (
              <button
                type="button"
                className="primary basket-action"
                disabled={offline || busy || unavailable || !!storageError}
                onClick={() => {
                  setError("");
                  setAccess(reviewKey);
                }}
              >
                {t("Reservar")} <span aria-hidden="true">· {euro(total)}</span>
              </button>
            ))
          ) : multipleSellers ? (
            <section className="checkout">
              <h2>{t("Recogida por productor")}</h2>
              {sellers.map((seller) => {
                const upcoming = seller.slots.filter((s) => futureSlot(s));
                const direct = upcoming.filter((s) => !isMarketPickupSlot(s));
                const market = upcoming.filter(isMarketPickupSlot);
                const selected = choices[seller.id]?.slot ?? "";
                const select = (slot: string) =>
                  setChoices((previous) => ({
                    ...previous,
                    [seller.id]: {
                      slot,
                      payment: previous[seller.id]?.payment ?? "EUR",
                    },
                  }));
                return (
                  <fieldset key={seller.id} disabled={busy}>
                    <legend>
                      <PickupProducer
                        farm={seller}
                        name={seller.name}
                        demo={mode === "demo"}
                      />
                    </legend>
                    <p>
                      {t("Subtotal")} ·{" "}
                      {euro(
                        items
                          .filter((p) => p.farmId === seller.id)
                          .reduce(
                            (sum, p) =>
                              sum + p.priceCents * data.quantities[p.id],
                            0,
                          ),
                      )}
                    </p>
                    <p>
                      <strong>{t("Recogida con el productor")}</strong>
                    </p>
                    {direct.length ? (
                      <label>
                        {t("Franja horaria")}
                        <select
                          value={
                            direct.some((s) => s.id === selected)
                              ? selected
                              : ""
                          }
                          onChange={(event) => select(event.target.value)}
                        >
                          <option value="">{t("Selecciona una franja")}</option>
                          {direct.map((s) => (
                            <option key={s.id} value={s.id}>
                              {pickupDate(s.date)} · {s.start} – {s.end}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : (
                      <p>
                        {t(
                          "El productor aún no ha publicado horarios de recogida directa.",
                        )}
                      </p>
                    )}
                    <SecondaryPickup
                      producer={seller.id}
                      enabled={marketEnabled}
                      slots={market}
                      selected={selected}
                      onSelect={select}
                      busy={busy || offline}
                      hasDirect={direct.length > 0}
                    />
                    {paymentEnabled &&
                      (acceptsEusko(seller) ||
                        choices[seller.id]?.payment === "EUSKO") && (
                        <PaymentChoice
                          compact
                          farm={seller}
                          value={choices[seller.id]?.payment ?? "EUR"}
                          onChange={(payment) =>
                            setChoices((previous) => ({
                              ...previous,
                              [seller.id]: {
                                payment,
                                slot: previous[seller.id]?.slot ?? "",
                              },
                            }))
                          }
                        />
                      )}
                  </fieldset>
                );
              })}
              <button
                type="button"
                className="primary basket-action"
                disabled={!canReserveBatch}
                onClick={() => void reserveBatch()}
              >
                {t("Confirmar reservas")}{" "}
                <span aria-hidden="true">· {euro(total)}</span>
              </button>
            </section>
          ) : step === 1 ? (
            <>
              <button
                className="primary basket-action"
                disabled={
                  offline ||
                  busy ||
                  unavailable ||
                  multipleSellers ||
                  !items.length ||
                  !!storageError
                }
                onClick={() => setStep(2)}
              >
                {t("Elegir recogida")}{" "}
                <span aria-hidden="true">· {euro(total)}</span>
              </button>
              <p className="pickup-note">
                <CalendarDays size={23} />
                {t(
                  "Seleccionar fecha y hora de recogida en el siguiente paso.",
                )}
              </p>
            </>
          ) : (
            <section className="checkout">
              <h2>{t(step === 2 ? "Elegir recogida" : "Tu recogida")}</h2>
              {farm && (
                <PickupProducer
                  farm={farm}
                  name={farm.name}
                  demo={mode === "demo"}
                />
              )}
              {step === 2 ? (
                <>
                  <h3>{t("Recogida con el productor")}</h3>
                  {directSlots.length ? (
                    <div className="pickup-time-fields">
                      <label>
                        {t("Fecha de recogida")}
                        <select
                          value={
                            chosenSlot && isMarketPickupSlot(chosenSlot)
                              ? ""
                              : date
                          }
                          onChange={(e) => {
                            setDate(e.target.value);
                            setSlot("");
                          }}
                          disabled={busy}
                        >
                          <option value="">{t("Selecciona una fecha")}</option>
                          {dates.map((d) => (
                            <option key={d} value={d}>
                              {pickupDate(d)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t("Franja horaria")}
                        <select
                          value={
                            chosenSlot && isMarketPickupSlot(chosenSlot)
                              ? ""
                              : slot
                          }
                          onChange={(e) => setSlot(e.target.value)}
                          disabled={
                            busy ||
                            !date ||
                            (chosenSlot && isMarketPickupSlot(chosenSlot))
                          }
                        >
                          <option value="">{t("Selecciona una franja")}</option>
                          {directSlots
                            .filter((s) => s.date === date)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.start} – {s.end}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                  ) : (
                    <p>
                      {t(
                        "El productor aún no ha publicado horarios de recogida directa.",
                      )}
                    </p>
                  )}
                  {farm && (
                    <SecondaryPickup
                      producer={farm.id}
                      enabled={marketEnabled}
                      slots={marketSlots}
                      selected={slot}
                      onSelect={(id, day) => {
                        setSlot(id);
                        setDate(day);
                      }}
                      busy={busy || offline}
                      hasDirect={directSlots.length > 0}
                    />
                  )}
                  <details className="pickup-message">
                    <summary>
                      {t("Añadir un mensaje al vendedor (opcional)")}
                    </summary>
                    <label className="message">
                      <textarea
                        aria-label={t(
                          "Añadir un mensaje al vendedor (opcional)",
                        )}
                        disabled={busy}
                        maxLength={1000}
                        value={data.message}
                        onChange={(e) =>
                          run({ type: "message", value: e.target.value })
                        }
                        placeholder={t(
                          "Por ejemplo, una indicación para tu recogida.",
                        )}
                      />
                    </label>
                  </details>
                </>
              ) : (
                <>
                  {chosenSlot && (
                    <div className="basket-pickup-card">
                      <p>
                        {pickupDate(chosenSlot.date)} · {chosenSlot.start} –{" "}
                        {chosenSlot.end}
                      </p>
                      <PickupLocation
                        compact
                        farm={farm}
                        market={chosenSlot.marketPickup}
                        marketLabel={chosenSlot.marketLabel}
                      />
                    </div>
                  )}
                  {data.message && (
                    <p>
                      <strong>{t("Mensaje:")}</strong>{" "}
                      <OriginalText text={data.message} />
                    </p>
                  )}
                  {changed && (
                    <p role="alert">
                      {t(
                        "La cesta o la recogida han cambiado. Revisa la reserva de nuevo.",
                      )}
                    </p>
                  )}
                </>
              )}
              {step === 2 &&
                paymentEnabled &&
                (acceptsEusko(farm) || preference === "EUSKO") && (
                  <PaymentChoice
                    compact
                    farm={farm}
                    value={preference}
                    onChange={(value) =>
                      setPayment({ farm: farm?.id ?? "", value })
                    }
                    disabled={step !== 2 || busy}
                  />
                )}
              {step === 3 && preference === "EUSKO" && (
                <p>{t("Preferencia de pago")} · Eusko</p>
              )}
              {step === 3 && (
                <p className="payment-note">
                  {t(
                    "Paga directamente al vendedor durante la recogida. UZTA no cobra online.",
                  )}
                </p>
              )}
              {!data.sessionActive && (
                <p>
                  {t("Inicia sesión para reservar:")}{" "}
                  <Link to="/perfil">{t("Mi perfil")}</Link>
                </p>
              )}
              {step === 2 ? (
                <button
                  className="primary basket-action"
                  disabled={
                    busy ||
                    unavailable ||
                    multipleSellers ||
                    !validSlot ||
                    !items.length
                  }
                  onClick={() => {
                    setReviewed(reviewKey);
                    setStep(3);
                  }}
                >
                  {t("Revisar reserva")}{" "}
                  <span aria-hidden="true">· {euro(total)}</span>
                </button>
              ) : (
                <button
                  className="primary basket-action"
                  disabled={!canReserve}
                  onClick={reserve}
                >
                  {t("Confirmar reserva")}{" "}
                  <span aria-hidden="true">· {euro(total)}</span>
                </button>
              )}
            </section>
          )}
          {items.length > 0 && (
            <p className="subtle">
              {mode === "cloud"
                ? t(
                    "La reserva se confirmará con el stock y la franja disponibles del productor.",
                  )
                : t(
                    "Solo en este navegador · Sin reservas ni mensajes enviados al exterior",
                  )}
            </p>
          )}
        </aside>
        {checkout && basketItems}
      </div>
    </div>
  );
}

function SecondaryPickup({
  producer,
  enabled,
  slots,
  selected,
  onSelect,
  busy,
  hasDirect,
}: {
  producer: string;
  enabled: boolean;
  slots: Slot[];
  selected: string;
  onSelect: (id: string, day: string) => void;
  busy: boolean;
  hasDirect: boolean;
}) {
  if (!enabled && !slots.length) return null;
  return (
    <details
      className="pickup-message checkout-market-pickup"
      open={!hasDirect || slots.some((slot) => slot.id === selected)}
    >
      <summary>{t("Recogida en mercado")}</summary>
      {slots.length > 0 && (
        <label>
          {t("Franja de mercado")}
          <select
            value={slots.some((slot) => slot.id === selected) ? selected : ""}
            disabled={busy}
            onChange={(event) => {
              const slot = slots.find(
                (entry) => entry.id === event.target.value,
              );
              onSelect(slot?.id ?? "", slot?.date ?? "");
            }}
          >
            <option value="">{t("Selecciona una franja")}</option>
            {slots.map((slot) => (
              <option key={slot.id} value={slot.id}>
                {slot.marketPickup?.name ??
                  slot.marketLabel ??
                  t("Recogida en mercado")}{" "}
                · {pickupDate(slot.date)} · {slot.start} – {slot.end}
              </option>
            ))}
          </select>
        </label>
      )}
      {enabled && (
        <MarketPickupChoices
          producer={producer}
          onSelect={onSelect}
          disabled={busy}
          hasExistingSlots={slots.length > 0}
        />
      )}
    </details>
  );
}
