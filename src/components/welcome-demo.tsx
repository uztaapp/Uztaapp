import { useContext, useEffect, useState } from "react";
import {
  Check,
  Heart,
  MapPin,
  Minus,
  Plus,
  CalendarDays,
  ArrowUpRight,
  Store,
  HandCoins,
  ShoppingBag,
} from "lucide-react";
import { AppContext } from "../app-context";
import { euro, futureSlot, type Farm, type Product } from "../lib/local-model";
import { pickupDate } from "../lib/pickup-date";
import { welcomeExampleDate } from "../lib/welcome-date";
import { t, useLanguage } from "../lib/language";
import { Photo } from "./presentation";
import { StoreCover } from "./store-cover";
import "./welcome-demo.css";

// A self-contained example is available even before the public catalogue loads.
const exampleFarm: Farm = {
  id: "welcome-example",
  name: "Baserri",
  nameLanguage: "eu",
  location: "Ustaritz",
  distance: "",
  description: "",
  ecological: false,
  cover: undefined,
  avatar: undefined,
  slots: [],
};
const exampleProduct: Product = {
  id: "welcome-example",
  farmId: exampleFarm.id,
  name: "Tomates",
  priceCents: 350,
  unit: "kg",
  stock: 12,
  category: "Verduras",
  crop: [0, 0, 0, 0],
  featured: false,
  active: true,
  photo: undefined,
};

function chooseExample(
  data: { farms: Farm[]; products: Product[] } | undefined,
) {
  const products =
    data?.products.filter(
      (p) =>
        p.active &&
        p.catalogVisible !== false &&
        p.stock > 0 &&
        (!p.availability || p.availability === "available"),
    ) ?? [];
  const farms = (data?.farms ?? []).filter(
    (f) =>
      f.catalogVisible !== false && products.some((p) => p.farmId === f.id),
  );
  const farm =
    farms.find(
      (f) =>
        (f.cover || f.coverUrl) &&
        f.slots.some((s) => !s.marketLabel && futureSlot(s)),
    ) ??
    farms.find((f) => f.cover || f.coverUrl) ??
    farms[0];
  if (!farm) return { farm: exampleFarm, product: exampleProduct, live: false };
  const owned = products.filter((p) => p.farmId === farm.id);
  return {
    farm,
    product: owned.find((p) => p.photo || p.photoUrl) ?? owned[0]!,
    live: true,
  };
}

export function WelcomeDemo({ step }: { step: number }) {
  useLanguage();
  const context = useContext(AppContext);
  // Freeze the catalogue snapshot for this walkthrough. None of these controls
  // call app commands, update the real basket, or submit a reservation.
  const [snapshot, setSnapshot] = useState<ReturnType<
    typeof chooseExample
  > | null>(null);
  const sample = snapshot ?? chooseExample(context?.data);
  const { farm, product, live } = sample;
  const [quantity, setQuantity] = useState(1);
  const [favorite, setFavorite] = useState(false);
  const [time, setTime] = useState(0);
  const [reserved, setReserved] = useState(false);
  const [exampleDate, setExampleDate] = useState(welcomeExampleDate);
  useEffect(() => {
    const refresh = () => setExampleDate(welcomeExampleDate());
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const freeze = () => {
    if (!snapshot) setSnapshot(sample);
  };
  const times = ["10:00 – 11:00", "11:00 – 12:00", "12:00 – 13:00"];
  const unit = t(product.unit);
  const units = (count: number) =>
    product.unit === "kg"
      ? "kg"
      : t(
          count === 1
            ? product.unit
            : product.unit === "unidad"
              ? "unidades"
              : "docenas",
        );
  const productName = live ? product.name : t("Tomates");
  const cover = (
    <StoreCover farm={farm} crop={[0, 0, 0, 0]} label={farm.name} />
  );
  const productPhoto = live ? (
    <Photo
      src={
        product.photo === null ? undefined : (product.photo ?? product.photoUrl)
      }
      crop={product.crop}
      label={productName}
      priority
    />
  ) : (
    <img src="/brand/icons/vegetables.png" alt={productName} />
  );
  const name = (
    <span lang={live ? (farm.nameLanguage ?? "") : "eu"} translate="no">
      {farm.name}
    </span>
  );
  const total = euro(product.priceCents * quantity);
  return (
    <div className={`welcome-demo welcome-demo--${step}`}>
      {step === 0 ? (
        <>
          <div className="welcome-scene">
            {live ? (
              cover
            ) : (
              <img
                className="welcome-scene-art"
                src="/brand/welcome.png"
                alt=""
              />
            )}
            <div className="welcome-scene-shade" />
            <div className="welcome-scene-caption">
              <span>{t("Del campo a tu cesta")}</span>
              <strong>{live ? name : t("Lo local sabe mejor.")}</strong>
              <span>
                <MapPin size={13} />
                {farm.location}
              </span>
            </div>
            <div className="welcome-floating-product">
              {productPhoto}
              <div>
                <strong
                  lang={live ? "" : undefined}
                  translate={live ? "no" : undefined}
                >
                  {productName}
                </strong>
                <span>{t("Directo del productor")}</span>
              </div>
            </div>
          </div>
          <div className="welcome-benefits">
            <div>
              <Store size={19} />
              <strong>{t("Trato directo")}</strong>
              <span>{t("Elige quién lo produce")}</span>
            </div>
            <div>
              <CalendarDays size={19} />
              <strong>{t("A tu ritmo")}</strong>
              <span>{t("Tú eliges la franja")}</span>
            </div>
            <div>
              <HandCoins size={19} />
              <strong>{t("Pagas al recoger")}</strong>
              <span>{t("Al propio productor")}</span>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="welcome-simulation-label">
            <span className="welcome-live-dot" />
            {t("Prueba UZTA sin hacer un pedido")}
          </div>
          {step === 1 ? (
            <>
              <div className="welcome-producer-preview">
                <div className="welcome-producer-cover">
                  {live ? cover : <img src="/brand/welcome.png" alt="" />}
                  <span className="welcome-cover-tag">
                    <MapPin size={13} />
                    {farm.location}
                  </span>
                </div>
                <div className="welcome-producer-details">
                  <div>
                    <strong>{name}</strong>
                    <span>{t("Su granja. Sus productos. Tu elección.")}</span>
                  </div>
                  <button
                    type="button"
                    className={`welcome-heart${favorite ? " is-saved" : ""}`}
                    aria-label={t("Probar favoritos")}
                    aria-pressed={favorite}
                    onClick={() => {
                      freeze();
                      setFavorite(!favorite);
                    }}
                  >
                    <Heart
                      size={22}
                      fill={favorite ? "currentColor" : "none"}
                    />
                  </button>
                </div>
                <div className="welcome-preview-product">
                  {productPhoto}
                  <div>
                    <strong
                      lang={live ? "" : undefined}
                      translate={live ? "no" : undefined}
                    >
                      {productName}
                    </strong>
                    <span>
                      {euro(product.priceCents)} / {unit}
                    </span>
                  </div>
                  <ArrowUpRight size={19} />
                </div>
              </div>
              <p className="welcome-interaction-hint" role="status">
                {favorite ? <Check size={16} /> : <Heart size={16} />}{" "}
                {t(
                  favorite
                    ? "Así guardas una granja para volver a ella."
                    : "Toca el corazón: tus granjas favoritas, siempre a mano.",
                )}
              </p>
              <div className="welcome-feature-note">
                <MapPin size={18} />
                <p>
                  {t(
                    "Encuéntralos en el mapa o en la lista. Mira qué tienen antes de acercarte.",
                  )}
                </p>
              </div>
            </>
          ) : step === 2 ? (
            <>
              <div className="welcome-shopping-preview">
                <div className="welcome-shopping-heading">
                  <ShoppingBag size={18} />
                  <strong>{t("Tu cesta")}</strong>
                  <span>{name}</span>
                </div>
                <div className="welcome-large-product">{productPhoto}</div>
                <div className="welcome-shopping-product">
                  <strong
                    lang={live ? "" : undefined}
                    translate={live ? "no" : undefined}
                  >
                    {productName}
                  </strong>
                  <span>
                    {euro(product.priceCents)} / {unit}
                  </span>
                </div>
                <div className="welcome-quantity-row">
                  <span>
                    {t("Cantidad")}
                    <small>
                      {t("Hasta {n} {unit} en este ejemplo", {
                        n: Math.min(product.stock, 5),
                        unit: units(Math.min(product.stock, 5)),
                      })}
                    </small>
                  </span>
                  <div className="welcome-stepper">
                    <button
                      type="button"
                      aria-label={t("Quitar una unidad de prueba")}
                      disabled={quantity <= 1}
                      onClick={() => {
                        freeze();
                        setQuantity(quantity - 1);
                      }}
                    >
                      <Minus size={17} />
                    </button>
                    <output aria-label={t("Cantidad de prueba")}>
                      {quantity}
                    </output>
                    <button
                      type="button"
                      aria-label={t("Añadir una unidad de prueba")}
                      disabled={quantity >= Math.min(product.stock, 5)}
                      onClick={() => {
                        freeze();
                        setQuantity(quantity + 1);
                      }}
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                </div>
                <div className="welcome-demo-total">
                  <span>{t("Total del ejemplo")}</span>
                  <strong aria-live="polite">{total}</strong>
                </div>
              </div>
              <p className="welcome-interaction-hint">
                <Plus size={16} />
                {t("Prueba el + y mira cómo cambia el total.")}
              </p>
              <div className="welcome-feature-note">
                <ShoppingBag size={18} />
                <p>
                  {t(
                    "Puedes comprar a varias granjas. La cesta organiza cada recogida por productor.",
                  )}
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="welcome-booking-preview">
                <div className="welcome-booking-farm">
                  <Store size={21} />
                  <div>
                    <strong>{t("Recogida con el productor")}</strong>
                    <span>
                      {name} · {farm.location}
                    </span>
                  </div>
                </div>
                {reserved ? (
                  <div className="welcome-simulation-success" role="status">
                    <span>
                      <Check size={25} />
                    </span>
                    <strong>{t("¡Ya sabes reservar en UZTA!")}</strong>
                    <p>
                      {t(
                        "Esta era una prueba. No hemos enviado ningún pedido.",
                      )}
                    </p>
                    <p className="welcome-chosen-time">
                      <CalendarDays size={15} />
                      {pickupDate(exampleDate)} ·{times[time]}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="welcome-example-date">
                      <CalendarDays size={17} />
                      {pickupDate(exampleDate)}
                      <small>{t("Horario de ejemplo")}</small>
                    </div>
                    <fieldset className="welcome-slot-choices">
                      <legend>{t("Elige tu franja")}</legend>
                      {times.map((slot, index) => (
                        <label
                          key={slot}
                          className={time === index ? "selected" : ""}
                        >
                          <input
                            type="radio"
                            name="welcome-time"
                            checked={time === index}
                            onChange={() => {
                              freeze();
                              setTime(index);
                            }}
                          />
                          <span>{slot}</span>
                          {time === index && <Check size={15} />}
                        </label>
                      ))}
                    </fieldset>
                  </>
                )}
                <div className="welcome-order-summary">
                  <span
                    lang={live ? "" : undefined}
                    translate={live ? "no" : undefined}
                  >
                    {quantity} {units(quantity)} · {productName}
                  </span>
                  <strong>{total}</strong>
                </div>
                <div className="welcome-payment-line">
                  <HandCoins size={17} />
                  <span>
                    {t("Pagas al recoger, directamente al productor.")}
                  </span>
                </div>
                {!reserved && (
                  <button
                    type="button"
                    className="welcome-try-order"
                    onClick={() => {
                      freeze();
                      setReserved(true);
                    }}
                  >
                    {t("Probar esta reserva")}
                    <ArrowUpRight size={16} />
                  </button>
                )}
              </div>
              <div className="welcome-feature-note">
                <CalendarDays size={18} />
                <p>
                  {t(
                    "El productor sabe cuándo vas. Si ofrece recogida en mercado, también puedes elegirla.",
                  )}
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
