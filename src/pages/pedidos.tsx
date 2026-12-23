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
import { madridToUtc } from "../lib/cloud-data";
import { canManageProducer } from "../lib/producer-approval";
import cloudConfig from "../../config/uzta-cloud.public.json";
import { ReservationReview } from "../components/seller-reviews";
import "./pedidos.css";
import { t, t as translate, useLanguage } from "../lib/language";
import { useRef, useState } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { Check, ChevronRight, ScanLine } from "lucide-react";
import { Photo, Modal, euro, useDemo } from "../design";
import { PickupLocation } from "../components/pickup-location";
import { pickupDate } from "../lib/pickup-date";
import { currentLanguage } from "../lib/language";
import { lineTotal } from "../lib/local-model";
export function Pedidos() {
  useLanguage();
  usePageMeta({ title: t("Mis pedidos") });
  const search = useSearch({ strict: false }) as {
    pedido?: string;
    vista?: string;
  };
  const [pickupCode, setPickupCode] = useState({ orderId: "", value: "" });
  const [scanError, setScanError] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const scanInput = useRef<HTMLInputElement>(null);
  const [cancelConfirm, setCancelConfirm] = useState<string | null>(null);
  const [requestedTab, setTab] = useState(
    search.vista === "productor" ? "Como productor" : "Compras",
  );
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
  const tab = producerAllowed ? requestedTab : "Compras";
  const navigate = useNavigate();
  const selected = data.orders.find((o) => o.id === search.pedido);
  const visible =
    tab === "Compras"
      ? data.orders.filter((o) => mode === "demo" || o.customerId === userId)
      : data.orders.filter((o) => o.farmId === managedFarmId);
  const selectedFarm = data.farms.find((f) => f.id === selected?.farmId);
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
        to: "/pedidos",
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
    if (await run({ type: "complete", id: selected.id }))
      setPickupCode({ orderId: "", value: "" });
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
            <Link className="primary action-link" to="/perfil">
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
        {(producerAllowed ? ["Compras", "Como productor"] : ["Compras"]).map(
          (t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
            >
              {translate(t)}
            </button>
          ),
        )}
      </div>
      {tab === "Como productor" && (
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
      {search.pedido && !selected && !busy && !storageError && (
        <p role="alert">
          {t(
            "Esta reserva no está disponible para tu cuenta. Actualiza los pedidos si acabas de reservar.",
          )}
        </p>
      )}
      <div className="orders" role="tabpanel">
        {visible.map((o) => (
          <button
            className="order-card"
            key={o.id}
            onClick={() =>
              void navigate({
                to: "/pedidos",
                search: {
                  pedido: o.id,
                  vista: tab === "Como productor" ? "productor" : undefined,
                },
              })
            }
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
                <h2 lang="" translate="no">
                  {o.farmName}
                </h2>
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
            <p>
              {t("Recogida:")} {pickupDate(o.pickup.date)} · {o.pickup.start} –{" "}
              {o.pickup.end}
            </p>
            {tab === "Como productor" ? (
              <p className="received-order-reference">
                {t("Número de reserva")} #{reservationCode(o.id)}
                {o.message && (
                  <>
                    {" "}
                    ·{" "}
                    <span lang="" translate="no">
                      {o.message}
                    </span>
                  </>
                )}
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
        ))}
        {!visible.length && !busy && !storageError ? (
          <div className="empty">
            <h2>{t("No hay pedidos todavía")}</h2>
            <Link to="/">{t("Ver productos")}</Link>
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
              to: "/pedidos",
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
                          {line.quantity} {t(line.unit)}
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
            <section>
              <p className="order-message">
                <strong>{t("Mensaje del comprador")}</strong>
                <span lang="" translate="no">
                  {selected.message}
                </span>
              </p>
              {mode === "cloud" && !selected.example && (
                <OrderReply
                  key={selected.id}
                  orderId={selected.id}
                  canReply={
                    tab === "Como productor" &&
                    selected.farmId === managedFarmId
                  }
                />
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
              <ReservationQr id={selected.id} />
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
              selected.customerId === userId) && (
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
                        if (await run({ type: "cancel", id: selected.id }))
                          setCancelConfirm(null);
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
                  <button
                    disabled={
                      busy ||
                      (selected.farmId !== managedFarmId &&
                        Date.parse(
                          selected.pickup.startsAt ??
                            madridToUtc(
                              selected.pickup.date,
                              selected.pickup.start,
                            ),
                        ) <= Date.now())
                    }
                    onClick={() => setCancelConfirm(selected.id)}
                  >
                    {t("Cancelar reserva")}
                  </button>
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
