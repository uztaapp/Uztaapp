import { SkeletonLines } from "../components/route-loading";
import { usePageMeta } from "../lib/page-meta";
import { PickupProducer } from "../components/pickup-producer";
import { OrderReply } from "../components/order-reply";
import { ProductName } from "../components/product-text";
import {
  ReservationQr,
  ReservationScanner,
  readReservationQr,
} from "../components/reservation-qr";
import { reservationCode } from "../lib/checkout-receipt";
import {
  groupOrdersByPickupSlot,
  orderPickupStartMs,
} from "../lib/producer-activity";
import { canManageProducer } from "../lib/producer-approval";
import { sellerReviewCopy } from "../lib/seller-review-copy";
import cloudConfig from "../../config/uzta-cloud.public.json";
import { ReservationReview } from "../components/seller-reviews";
import "./pedidos.css";
import { t, t as translate, useLanguage } from "../lib/language";
import { pickupCalendarUrl } from "../lib/pickup-calendar";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Check, ChevronRight, ScanLine } from "lucide-react";
import { Photo, Modal, euro, useDemo } from "../design";
import { useScopedPath } from "../components/demo-base-path";
import { PickupLocation } from "../components/pickup-location";
import { pickupDate } from "../lib/pickup-date";
import { currentLanguage } from "../lib/language";
import { lineTotal, type Order, type Product } from "../lib/local-model";

type StatusFilter = "all" | "Pendiente" | "Completado" | "Cancelado";
type ProducerSort = "recent" | "pickup";

function orderFilterLabel(status: StatusFilter) {
  if (status === "all") return t("Todos");
  const lang = currentLanguage();
  const labels: Record<Exclude<StatusFilter, "all">, Record<string, string>> = {
    Pendiente: {
      es: "Pendientes",
      fr: "En attente",
      en: "Pending",
      eu: "Zain",
    },
    Completado: {
      es: "Completados",
      fr: "Terminées",
      en: "Completed",
      eu: "Osatuak",
    },
    Cancelado: {
      es: "Cancelados",
      fr: "Annulées",
      en: "Cancelled",
      eu: "Ezeztatuak",
    },
  };
  return labels[status][lang] ?? labels[status].es;
}

type ProducerView = "list" | "slots";

function formatCancellationDate(value: string) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  const lang = currentLanguage();
  return new Intl.DateTimeFormat(lang === "en" ? "en-GB" : lang, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Madrid",
  }).format(parsed);
}

function OrderLinesSummary({
  lines,
  products,
  demo,
}: {
  lines: Order["lines"];
  products: Product[];
  demo: boolean;
}) {
  return (
    <p className="order-lines-summary">
      {lines.map((line, index) => {
        const product = products.find((item) => item.id === line.productId);
        return (
          <ProductName
            key={`${line.productId}-${index}`}
            id={line.productId}
            name={line.name}
            description={product?.description}
            enabled={
              !demo &&
              product?.active === true &&
              product.catalogVisible !== false &&
              product.name === line.name
            }
          >
            {(displayName, lang) => (
              <>
                {index > 0 ? ", " : null}
                <span lang={lang}>
                  {line.quantity} {t(line.unit)} {displayName}
                </span>
              </>
            )}
          </ProductName>
        );
      })}
    </p>
  );
}

export function Pedidos() {
  useLanguage();
  usePageMeta({ title: t("Mis pedidos") });
  const scoped = useScopedPath();
  const search = useSearch({ strict: false }) as {
    pedido?: string;
    vista?: string;
  };
  const [pickupCode, setPickupCode] = useState({ orderId: "", value: "" });
  const [scanError, setScanError] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const scanInput = useRef<HTMLInputElement>(null);
  const completeLockRef = useRef(false);
  const cancelLockRef = useRef(false);
  const [cancelConfirm, setCancelConfirm] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [codeQuery, setCodeQuery] = useState("");
  const [producerSort, setProducerSort] = useState<ProducerSort>("recent");
  const [producerView, setProducerView] = useState<ProducerView>("list");
  const [actionNotice, setActionNotice] = useState("");
  const [requestedTab, setTab] = useState(
    search.vista === "productor" ? "Como productor" : "Compras",
  );
  useEffect(() => {
    setTab(search.vista === "productor" ? "Como productor" : "Compras");
  }, [search.vista]);
  const {
    data,
    run,
    mode,
    managedFarmId,
    userId,
    busy,
    refresh,
    storageError,
  } = useDemo();
  const producerAllowed =
    mode === "demo" ? !!managedFarmId : canManageProducer(data, managedFarmId);
  const suspendedSellerOrders =
    mode === "cloud" && data.producerAccess?.status === "suspended" && !!userId
      ? data.orders.filter(
          (o) =>
            o.status === "Pendiente" &&
            !o.example &&
            o.customerId !== userId,
        )
      : [];
  const suspendedProducerView =
    !producerAllowed &&
    mode === "cloud" &&
    data.producerAccess?.status === "suspended" &&
    (suspendedSellerOrders.length > 0 || search.vista === "productor");
  const showProducerTab = producerAllowed || suspendedProducerView;
  const tab = showProducerTab ? requestedTab : "Compras";
  const navigate = useNavigate();
  const visible =
    tab === "Compras"
      ? data.orders.filter((o) => mode === "demo" || o.customerId === userId)
      : producerAllowed
        ? data.orders.filter((o) => o.farmId === managedFarmId)
        : suspendedSellerOrders;
  const reviewCopy = sellerReviewCopy[currentLanguage()];
  const selected = visible.find((o) => o.id === search.pedido);
  const normalizedQuery = codeQuery.trim().replace(/^#/, "").toUpperCase();
  const filtered = visible
    .filter((o) => statusFilter === "all" || o.status === statusFilter)
    .filter(
      (o) =>
        !normalizedQuery ||
        reservationCode(o.id).includes(normalizedQuery),
    )
    .slice()
    .sort((a, b) => {
      if (tab === "Como productor" && producerSort === "pickup") {
        const diff = orderPickupStartMs(a) - orderPickupStartMs(b);
        if (diff !== 0) return diff;
        const endDiff = a.pickup.end.localeCompare(b.pickup.end);
        if (endDiff !== 0) return endDiff;
        return a.id.localeCompare(b.id);
      }
      return 0;
    });
  const pickupGroups =
    tab === "Como productor"
      ? groupOrdersByPickupSlot(
          visible.filter(
            (o) =>
              !normalizedQuery ||
              reservationCode(o.id).includes(normalizedQuery),
          ),
        )
      : [];
  const hasFilters = statusFilter !== "all" || normalizedQuery.length > 0;
  const selectedFarm = data.farms.find((f) => f.id === selected?.farmId);
  const selectedCalendar =
    selected &&
    tab === "Compras" &&
    !selected.example &&
    selected.status === "Pendiente"
      ? pickupCalendarUrl(selected, selectedFarm)
      : undefined;
  const isSuspendedSellerOrder = selected
    ? suspendedSellerOrders.some((o) => o.id === selected.id)
    : false;
  const buyerDeadlinePassed =
    selected &&
    selected.status === "Pendiente" &&
    !selected.example &&
    selected.farmId !== managedFarmId &&
    !isSuspendedSellerOrder
      ? orderPickupStartMs(selected) <= Date.now()
      : false;
  const cancellationDateText =
    selected?.status === "Cancelado" && selected.cancelledAt
      ? formatCancellationDate(selected.cancelledAt)
      : null;
  const cancelledByLabel =
    selected?.status === "Cancelado" && selected.cancelledBy
      ? selected.cancelledBy === selected.customerId
        ? userId && selected.customerId === userId
          ? t("Cancelada por ti")
          : t("Cancelada por el comprador")
        : managedFarmId &&
            selected.farmId === managedFarmId &&
            userId &&
            selected.cancelledBy === userId
          ? t("Cancelada por ti")
          : selected.customerId
            ? t("Cancelada por el vendedor")
            : t("Cancelación registrada")
      : null;
  const pendingReceived = data.orders.filter(
    (o) => o.farmId === managedFarmId && o.status === "Pendiente",
  ).length;
  async function scan(read: () => Promise<string | null>) {
    setScannerOpen(false);
    setScanBusy(true);
    setScanError("");
    try {
      const id = await read();
      if (!id) {
        setScanError(
          "No se ha podido leer el QR. Enfócalo entero o usa el código de reserva.",
        );
        return;
      }
      const matches = (candidate: (typeof data.orders)[number]) =>
        candidate.id === id &&
        candidate.farmId === managedFarmId &&
        !candidate.example;
      let order = visible.find(matches);
      if (mode === "cloud" && order?.status !== "Pendiente") {
        const updated = await refresh();
        if (!updated) {
          setScanError(
            "No se pudieron comprobar los pedidos. Inténtalo de nuevo.",
          );
          return;
        }
        order = updated.orders.find(matches);
      }
      if (!order || order.status !== "Pendiente") {
        setScanError(
          order
            ? "La reserva ya no está pendiente de recogida."
            : "Este QR no corresponde a una reserva de tu tienda.",
        );
        return;
      }
      setPickupCode({ orderId: order.id, value: reservationCode(order.id) });
      await navigate({
        to: scoped("/pedidos") as "/pedidos",
        search: { pedido: order.id, vista: "productor" },
      });
    } catch {
      setScanError(
        "No se ha podido leer el QR. Enfócalo entero o usa el código de reserva.",
      );
    } finally {
      setScanBusy(false);
    }
  }
  async function finishPickup() {
    if (
      completeLockRef.current ||
      busy ||
      !selected ||
      tab !== "Como productor" ||
      selected.example ||
      selected.status !== "Pendiente" ||
      selected.farmId !== managedFarmId ||
      pickupCode.orderId !== selected.id ||
      pickupCode.value.trim().toUpperCase() !== reservationCode(selected.id)
    )
      return;
    completeLockRef.current = true;
    setActionNotice("");
    try {
      if (await run({ type: "complete", id: selected.id })) {
        setPickupCode({ orderId: "", value: "" });
        setActionNotice("Entrega confirmada.");
      }
    } finally {
      completeLockRef.current = false;
    }
  }
  if (mode === "cloud" && !data.sessionActive)
    return (
      <div className="uzta-orders">
        <h1>{t("Mis pedidos")}</h1>
        {busy ? (
          <div className="info-panel">
            <SkeletonLines />
          </div>
        ) : (
          <>
            <p>{t("Regístrate o inicia sesión para continuar.")}</p>
            <Link
              className="primary action-link"
              to={scoped("/perfil") as "/perfil"}
            >
              {t("Regístrate o inicia sesión")}
            </Link>
          </>
        )}
      </div>
    );
  return (
    <div className="uzta-orders">
      <div className="page-title">
        <h1>{t("Mis pedidos")}</h1>
      </div>
      <div
        className="segmented"
        role="tablist"
        aria-label={t("Tipo de pedidos")}
      >
        {(showProducerTab ? ["Compras", "Como productor"] : ["Compras"]).map(
          (item) => (
            <button
              key={item}
              role="tab"
              aria-selected={tab === item}
              onClick={() => {
                setTab(item);
                setCancelConfirm(null);
                void navigate({
                  to: scoped("/pedidos") as "/pedidos",
                  search: {
                    vista: item === "Como productor" ? "productor" : undefined,
                  },
                });
              }}
            >
              {translate(item)}
            </button>
          ),
        )}
      </div>
      {tab === "Como productor" && suspendedProducerView && (
        <p className="pickup-notice" role="status">
          {reviewCopy.guards.suspendedOrdersNotice}
        </p>
      )}
      {tab === "Como productor" && producerAllowed && (
        <div className="pickup-scan">
          <button
            className="primary"
            type="button"
            disabled={scanBusy || busy}
            onClick={() => {
              setScanError("");
              setScannerOpen(true);
            }}
          >
            <ScanLine size={22} aria-hidden="true" />
            {t(scanBusy ? "Comprobando reserva…" : "Escanear QR de reserva")}
          </button>
          <input
            ref={scanInput}
            hidden
            type="file"
            accept="image/*"
            disabled={scanBusy || busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) void scan(() => readReservationQr(file));
            }}
          />
          {scanError && <p role="alert">{t(scanError)}</p>}
          {scannerOpen && (
            <ReservationScanner
              close={() => setScannerOpen(false)}
              onRead={(id) => void scan(async () => id)}
              onPhoto={() => {
                setScannerOpen(false);
                scanInput.current?.click();
              }}
            />
          )}
        </div>
      )}
      <p className="subtle">
        {mode === "demo"
          ? t("Reservas de demostración guardadas en este navegador.")
          : t("Tus reservas y su estado actual.")}
      </p>
      {mode === "cloud" ? (
        <button
          className="text-button"
          disabled={busy}
          onClick={() => void refresh()}
        >
          {t("Actualizar pedidos")}
        </button>
      ) : null}
      {tab === "Como productor" && pendingReceived > 0 && (
        <p className="pickup-notice" role="status">
          {t("Reservas pendientes de recogida:")}{" "}
          <strong>{pendingReceived}</strong>
        </p>
      )}
      {actionNotice && (
        <p className="order-action-notice" role="status">
          {t(actionNotice)}
        </p>
      )}
      {search.pedido && !selected && !busy && !storageError && (
        <p role="alert">
          {t(
            "Esta reserva no está disponible para tu cuenta. Actualiza los pedidos si acabas de reservar.",
          )}
        </p>
      )}
      {visible.length > 0 && (
        <div className="orders-filters">
          {tab === "Como productor" && (
            <div
              className="orders-status-filters"
              role="group"
              aria-label={t("Preparación de recogidas")}
            >
              <button
                type="button"
                aria-pressed={producerView === "list"}
                className={producerView === "list" ? "active" : undefined}
                onClick={() => setProducerView("list")}
              >
                {t("Lista completa")}
              </button>
              <button
                type="button"
                aria-pressed={producerView === "slots"}
                className={producerView === "slots" ? "active" : undefined}
                onClick={() => setProducerView("slots")}
              >
                {t("Por franja")}
              </button>
            </div>
          )}
          {!(tab === "Como productor" && producerView === "slots") && (
            <div
              className="orders-status-filters"
              role="group"
              aria-label={t("Filtrar por estado")}
            >
              {(["all", "Pendiente", "Completado", "Cancelado"] as const).map(
                (status) => (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={statusFilter === status}
                    className={statusFilter === status ? "active" : undefined}
                    onClick={() => setStatusFilter(status)}
                  >
                    {orderFilterLabel(status)}
                  </button>
                ),
              )}
            </div>
          )}
          <div className="orders-controls-row">
            <input
              type="search"
              className="orders-code-search"
              aria-label={t("Buscar por código de reserva")}
              placeholder={t("Buscar por código de reserva")}
              value={codeQuery}
              onChange={(event) => setCodeQuery(event.target.value)}
            />
            {tab === "Como productor" && producerView === "list" && (
              <label className="orders-sort">
                <span>{t("Ordenar por")}</span>
                <select
                  value={producerSort}
                  onChange={(event) =>
                    setProducerSort(event.target.value as ProducerSort)
                  }
                >
                  <option value="recent">{t("Más recientes")}</option>
                  <option value="pickup">
                    {t("Fecha y franja de recogida")}
                  </option>
                </select>
              </label>
            )}
          </div>
        </div>
      )}
      <div className="orders" role="tabpanel">
        {tab === "Como productor" && producerView === "slots" ? (
          pickupGroups.length > 0 ? (
            pickupGroups.map((group) => (
              <section
                key={group.key}
                className={`orders-slot-group${group.isDue ? " is-due" : ""}`}
                aria-label={`${pickupDate(group.date)} · ${group.start}–${group.end}`}
              >
                <div className="orders-slot-header">
                  <h2>
                    {pickupDate(group.date)} · {group.start} – {group.end}
                  </h2>
                  <span className="orders-slot-badge">
                    {group.isDue
                      ? t("Recogida en curso")
                      : t(
                          group.orders.length === 1
                            ? "{count} reserva"
                            : "{count} reservas",
                          { count: group.orders.length },
                        )}
                  </span>
                </div>
                {group.orders.map((o) => (
                  <button
                    className="order-card"
                    key={o.id}
                    onClick={() => {
                      setActionNotice("");
                      void navigate({
                        to: scoped("/pedidos") as "/pedidos",
                        search: { pedido: o.id, vista: "productor" },
                      });
                    }}
                  >
                    <div className="order-top">
                      <div>
                        <h2>#{reservationCode(o.id)}</h2>
                        <small>{euro(lineTotal(o.lines))}</small>
                      </div>
                      <span className="status pending">
                        {translate(o.status)}
                      </span>
                    </div>
                    <OrderLinesSummary
                      lines={o.lines}
                      products={data.products}
                      demo={mode === "demo"}
                    />
                    {o.message.trim() && (
                      <p className="received-order-reference" lang="" translate="no">
                        {o.message.trim()}
                      </p>
                    )}
                  </button>
                ))}
              </section>
            ))
          ) : (
            <div className="empty">
              <h2>
                {normalizedQuery
                  ? t("No hay pedidos que coincidan con los filtros.")
                  : t("No hay recogidas pendientes.")}
              </h2>
              {normalizedQuery && (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setCodeQuery("")}
                >
                  {t("Limpiar filtros")}
                </button>
              )}
            </div>
          )
        ) : (
          filtered.map((o) => (
          <button
            className="order-card"
            key={o.id}
            onClick={() => {
              setActionNotice("");
              void navigate({
                to: scoped("/pedidos") as "/pedidos",
                search: {
                  pedido: o.id,
                  vista: tab === "Como productor" ? "productor" : undefined,
                },
              });
            }}
          >
            <div className="order-top">
              <Photo
                className="avatar"
                crop={mode === "demo" ? [383, 184, 78, 82] : [0, 0, 0, 0]}
                label={
                  mode === "demo"
                    ? "Productor de ejemplo"
                    : `${t("Productor")}: ${o.farmName}`
                }
              />
              <div>
                {tab === "Como productor" ? (
                  <h2>#{reservationCode(o.id)}</h2>
                ) : (
                  <h2 lang="" translate="no">
                    {o.farmName}
                  </h2>
                )}
                <small>
                  {new Intl.DateTimeFormat(
                    currentLanguage() === "en" ? "en-GB" : currentLanguage(),
                    {
                      dateStyle: "medium",
                      timeZone: "Europe/Madrid",
                    },
                  ).format(new Date(o.createdAt))}
                </small>
              </div>
              <span
                className={`status ${o.status === "Pendiente" ? "pending" : o.status === "Completado" ? "completed" : o.status === "Cancelado" ? "cancelled" : "other"}`}
              >
                {translate(o.status)}
              </span>
            </div>
            <div className="order-photos">
              {o.lines.slice(0, 4).map((p) => {
                const product = data.products.find(
                  (item) => item.id === p.productId,
                );
                return (
                  <ProductName
                    key={p.productId}
                    id={p.productId}
                    name={p.name}
                    description={product?.description}
                    enabled={
                      mode !== "demo" &&
                      product?.active === true &&
                      product.catalogVisible !== false &&
                      product.name === p.name
                    }
                  >
                    {(displayName) => (
                      <Photo
                        src={
                          product?.photo === undefined
                            ? product?.photoUrl
                            : product.photo
                        }
                        crop={
                          mode === "demo" && product?.photo !== null
                            ? p.crop
                            : [0, 0, 0, 0]
                        }
                        label={displayName}
                      />
                    )}
                  </ProductName>
                );
              })}
              <ChevronRight />
            </div>
            <p className="order-amount">
              {o.lines.length}{" "}
              {o.lines.length === 1 ? t("producto") : t("productos")} ·{" "}
              {euro(lineTotal(o.lines))}
            </p>
            {tab === "Como productor" && (
              <OrderLinesSummary
                lines={o.lines}
                products={data.products}
                demo={mode === "demo"}
              />
            )}
            <p>
              {t("Recogida:")} {pickupDate(o.pickup.date)} · {o.pickup.start} –{" "}
              {o.pickup.end}
            </p>
            {tab === "Como productor" && o.message.trim() ? (
              <p className="received-order-reference" lang="" translate="no">
                {o.message.trim()}
              </p>
            ) : null}
            <small>
              {o.example
                ? t("Ejemplo de la maqueta")
                : mode === "cloud"
                  ? t("Reserva")
                  : t("Reserva local")}
            </small>
          </button>
          ))
        )}
        {!(tab === "Como productor" && producerView === "slots") &&
        visible.length > 0 &&
        !filtered.length &&
        !busy &&
        !storageError ? (
          <div className="empty">
            <h2>{t("No hay pedidos que coincidan con los filtros.")}</h2>
            {hasFilters && (
              <button
                type="button"
                className="text-button"
                onClick={() => {
                  setStatusFilter("all");
                  setCodeQuery("");
                }}
              >
                {t("Limpiar filtros")}
              </button>
            )}
          </div>
        ) : !visible.length && !busy && !storageError ? (
          <div className="empty">
            <h2>{t("No hay pedidos todavía")}</h2>
            <Link to={scoped("/") as "/"}>{t("Ver productos")}</Link>
          </div>
        ) : null}
      </div>
      {selected ? (
        <Modal
          title={
            selected.example
              ? t("Pedido de ejemplo")
              : mode === "cloud"
                ? t("Detalle de la reserva")
                : t("Detalle de la reserva local")
          }
          close={() =>
            void navigate({
              to: scoped("/pedidos") as "/pedidos",
              search: {
                vista: tab === "Como productor" ? "productor" : undefined,
              },
            })
          }
        >
          <section className="reservation-overview">
            <div className="reservation-overview-top">
              <PickupProducer
                farm={selectedFarm}
                name={selected.farmName}
                demo={mode === "demo"}
              />
              <span className="reservation-status">{t(selected.status)}</span>
            </div>
            <div className="reservation-reference">
              <span>{t("Número de reserva")}</span>
              <strong>{reservationCode(selected.id)}</strong>
            </div>
            <p className="reservation-pickup-time">
              <strong>{pickupDate(selected.pickup.date)}</strong>
              <span>
                {selected.pickup.start} – {selected.pickup.end}
              </span>
            </p>
            {tab === "Compras" && (
              <PickupLocation
                compact
                farm={selectedFarm}
                market={selected.pickup.marketPickup}
              />
            )}
          </section>
          <ul className="order-lines reservation-products">
            {selected.lines.map((line) => {
              const product = data.products.find(
                (item) => item.id === line.productId,
              );
              return (
                <ProductName
                  key={line.productId}
                  id={line.productId}
                  name={line.name}
                  description={product?.description}
                  enabled={
                    mode !== "demo" &&
                    product?.active === true &&
                    product.catalogVisible !== false &&
                    product.name === line.name
                  }
                >
                  {(displayName, lang) => (
                    <li>
                      <Photo
                        src={
                          product?.photo === undefined
                            ? product?.photoUrl
                            : product.photo
                        }
                        crop={mode === "demo" ? line.crop : [0, 0, 0, 0]}
                        label={displayName}
                      />
                      <span>
                        <strong lang={lang}>{displayName}</strong>
                        <small>
                          {line.quantity} {t(line.unit)} ×{" "}
                          {euro(line.priceCents)}
                        </small>
                      </span>
                      <strong>{euro(line.priceCents * line.quantity)}</strong>
                    </li>
                  )}
                </ProductName>
              );
            })}
          </ul>
          <div className="total">
            <strong>{t("Total")}</strong>
            <strong>{euro(lineTotal(selected.lines))}</strong>
          </div>
          {selected.paymentPreference && (
            <p className="reservation-payment">
              {t("Preferencia de pago")} ·{" "}
              {selected.paymentPreference === "EUSKO" ? "Eusko" : t("Euros")}
            </p>
          )}
          {selected.message.trim() && (
            <section className="order-thread">
              <p className="order-message order-message--buyer">
                <strong>{t("Mensaje del comprador")}</strong>
                <span lang="" translate="no">
                  {selected.message}
                </span>
              </p>
              {mode === "cloud" && !selected.example && (
                <OrderReply
                  key={selected.id}
                  orderId={selected.id}
                  userId={userId}
                  canReply={
                    tab === "Como productor" &&
                    selected.farmId === managedFarmId
                  }
                />
              )}
            </section>
          )}
          {selected.status === "Cancelado" &&
            (cancellationDateText || cancelledByLabel) && (
              <section className="reservation-cancellation">
                {cancelledByLabel && <p>{cancelledByLabel}</p>}
                {cancellationDateText && (
                  <p>
                    {t("Cancelada el")} {cancellationDateText}
                  </p>
                )}
              </section>
            )}
          {selected.example && (
            <p className="subtle">
              {t("Ejemplo ilustrativo, sin reserva real.")}
            </p>
          )}
          {tab === "Compras" &&
            !selected.example &&
            selected.status === "Pendiente" &&
            (mode === "demo" || selected.customerId === userId) && (
              <>
                <ReservationQr id={selected.id} />
                {selectedCalendar && (
                  <a
                    className="receipt-secondary"
                    href={selectedCalendar}
                    download="recogida-uzta.ics"
                  >
                    {t("Añadir al calendario")}
                  </a>
                )}
              </>
            )}
          {tab === "Como productor" &&
          !selected.example &&
          selected.status === "Pendiente" &&
          selected.farmId === managedFarmId ? (
            <div className="uzta-form">
              <label>
                {t("Código de reserva del comprador")}
                <input
                  autoComplete="off"
                  maxLength={8}
                  value={
                    pickupCode.orderId === selected.id ? pickupCode.value : ""
                  }
                  onChange={(event) =>
                    setPickupCode({
                      orderId: selected.id,
                      value: event.target.value,
                    })
                  }
                />
              </label>
              <button
                type="button"
                className="primary reservation-confirm-pickup"
                disabled={
                  busy ||
                  pickupCode.orderId !== selected.id ||
                  pickupCode.value.trim().toUpperCase() !==
                    reservationCode(selected.id)
                }
                onClick={() => void finishPickup()}
              >
                <Check size={18} aria-hidden="true" />
                {t("Confirmar entrega")}
              </button>
            </div>
          ) : null}
          {(mode === "demo" || cloudConfig.cancellationsReady) &&
            selected.status === "Pendiente" &&
            !selected.example &&
            (selected.farmId === managedFarmId ||
              selected.customerId === userId ||
              suspendedSellerOrders.some((o) => o.id === selected.id)) && (
              <div>
                {cancelConfirm === selected.id ? (
                  <>
                    <p>
                      {t(
                        "La cancelación devolverá las existencias al vendedor. No realiza ningún pago ni devolución de dinero.",
                      )}
                    </p>
                    <button
                      disabled={busy}
                      onClick={async () => {
                        if (cancelLockRef.current || busy) return;
                        cancelLockRef.current = true;
                        setActionNotice("");
                        try {
                          if (await run({ type: "cancel", id: selected.id })) {
                            setCancelConfirm(null);
                            setActionNotice(
                              "Reserva cancelada. Las existencias han sido devueltas.",
                            );
                          }
                        } finally {
                          cancelLockRef.current = false;
                        }
                      }}
                    >
                      {t("Confirmar cancelación")}
                    </button>
                    <button
                      disabled={busy}
                      onClick={() => setCancelConfirm(null)}
                    >
                      {t("Volver")}
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      disabled={busy || buyerDeadlinePassed}
                      onClick={() => setCancelConfirm(selected.id)}
                    >
                      {t("Cancelar reserva")}
                    </button>
                    {buyerDeadlinePassed && (
                      <p className="cancellation-deadline-note" role="note">
                        {t(
                          "El plazo para cancelar esta reserva ya ha pasado porque la franja de recogida ha comenzado.",
                        )}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
          {mode === "cloud" &&
          selected.status === "Completado" &&
          !selected.example &&
          userId &&
          selected.customerId === userId &&
          selected.farmId !== managedFarmId ? (
            <ReservationReview orderId={selected.id} userId={userId} />
          ) : null}
        </Modal>
      ) : null}
    </div>
  );
}
