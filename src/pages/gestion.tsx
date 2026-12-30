import { capitalizeProductName } from "../lib/product-name";
import { OpeningHoursEditor } from "../components/opening-hours";
import { ProductPickupHours } from "../components/product-pickup-hours";
import { openingHoursSchema, type OpeningHours } from "../lib/opening-hours";
import "../components/opening-hours.css";
import { ProducerApplication } from "../components/producer-application";
import { canManageProducer, lockedSellerMode } from "../lib/producer-approval";
import { sellerReviewCopy } from "../lib/seller-review-copy";
import { ProductStockControl } from "../components/product-stock-control";
import { EuskoFields } from "../components/eusko";
import {
  AvailabilityFields,
  AvailabilityLabel,
} from "../components/product-availability";
import { availabilityLabel, availabilityOf } from "../lib/availability";
import { currentLanguage, t, useLanguage } from "../lib/language";
import {
  lazy,
  Suspense,
  useState,
  useCallback,
  useEffect,
  useRef,
  type FormEvent,
} from "react";
import { Link } from "@tanstack/react-router";
import { Modal, Photo, euro, useDemo } from "../design";
import { useScopedPath } from "../components/demo-base-path";
import {
  categories,
  lineTotal,
  localDate,
  futureSlot,
  type Product,
} from "../lib/local-model";
import { CreateStore } from "../components/create-store";
import { ProductPhotoEditor } from "../components/product-photo-editor";
import { ProductEditorDialog } from "../components/product-editor-dialog";
import { Leaf, Plus } from "lucide-react";
import type { ProductSuggestion } from "../lib/product-identification";
import { ProductSuggestions } from "../components/product-suggestions";
import { generateProductTranslations } from "../components/product-text";
import cloudConfig from "../../config/uzta-cloud.public.json";
import { publicPosition, validPosition } from "../lib/nearby";
import { SellerFields } from "../components/seller-fields";
import {
  isCategoryAllowedForSeller,
  sellerPosition,
  type SellerType,
} from "../lib/sellers";
const StoreLocationPicker = lazy(
  () => import("../components/store-location-picker"),
);
export function Gestion({
  section,
  create = false,
}: {
  section: string;
  create?: boolean;
}) {
  useLanguage();
  const reviewCopy = sellerReviewCopy[currentLanguage()];
  const { data, run, show, mode, busy, managedFarmId } = useDemo();
  const scoped = useScopedPath();
  const farm = data.farms.find((f) => f.id === managedFarmId)!;
  const sellerTypesEnabled = mode === "demo" || cloudConfig.sellerTypesReady;
  const lockedMode = mode === "cloud" ? lockedSellerMode(data) : null;
  const isLegacySeller = mode === "cloud" && data.producerAccess?.legacy === true;
  const [sellerType, setSellerType] = useState<SellerType | "">(
    lockedMode ?? farm?.sellerType ?? "",
  );
  useEffect(
    () => setSellerType(lockedMode ?? farm?.sellerType ?? ""),
    [farm?.id, farm?.sellerType, lockedMode],
  );
  const effectiveSellerType = lockedMode ?? sellerType;
  const effectiveProductMode =
    mode === "cloud" && !isLegacySeller
      ? (lockedMode ?? (farm?.sellerType || null))
      : null;
  const availableCategories = categories.filter((cat) =>
    isCategoryAllowedForSeller(cat, effectiveProductMode, isLegacySeller),
  );
  const [edit, setEdit] = useState<Product | null>(null);
  const [pickupHours, setPickupHours] = useState<OpeningHours | null>(null);
  const [withdraw, setWithdraw] = useState<Product | null>(null);
  const [productFilter, setProductFilter] = useState<
    "all" | "available" | "sold_out" | "upcoming" | "withdrawn"
  >("all");
  const saveLockRef = useRef(false);
  const withdrawLockRef = useRef(false);
  const republishLockRef = useRef(false);
  const [republishingId, setRepublishingId] = useState<string | null>(null);
  useEffect(() => {
    if (create && farm)
      setEdit({
        id: crypto.randomUUID(),
        farmId: farm.id,
        name: "",
        priceCents: 100,
        unit: "kg",
        stock: 0,
        category: "Verduras",
        crop: [0, 0, 0, 0],
        featured: true,
        active: true,
        ecological: farm.ecological,
      });
  }, [create, farm?.id]);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [avatar, setAvatar] = useState<string | null | undefined>(undefined);
  const [avatarPending, setAvatarPending] = useState(false);
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  const [coverPending, setCoverPending] = useState(false);
  const [photoPending, setPhotoPending] = useState(false);
  const [recognitionFile, setRecognitionFile] = useState<File | null>(null);
  const editId = edit?.id;
  useEffect(() => {
    setRecognitionFile(null);
    setPickupHours(null);
  }, [editId]);
  const applyRecognition = useCallback(
    (value: ProductSuggestion) => {
      setEdit((current) =>
        current?.id === editId && current
          ? {
              ...current,
              name: value.name,
              category: value.category,
              ...(sellerTypesEnabled && value.description
                ? { description: value.description }
                : {}),
              ...(value.unit ? { unit: value.unit } : {}),
            }
          : current,
      );
    },
    [editId, sellerTypesEnabled],
  );
  const updateStock = useCallback(
    (id: string, stock: number, expectedStock: number) =>
      run({ type: "product-stock", id, stock, expectedStock }),
    [run],
  );

  async function saveFarm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (coverPending || avatarPending) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    let position = farm.position;
    if (mode === "demo" || cloudConfig.producerLocationsReady) {
      const lat = String(form.get("publicLatitude") ?? "").trim(),
        lng = String(form.get("publicLongitude") ?? "").trim();
      if (!lat && !lng) position = null;
      else {
        const p = { lat: Number(lat), lng: Number(lng) };
        if (!lat || !lng || !validPosition(p)) {
          setError("Coordenadas no válidas.");
          return;
        }
        position = publicPosition(p);
      }
    }
    const name = String(form.get("name")).trim();
    const description = String(form.get("description")).trim();
    const euskoEnabled = mode === "demo" || cloudConfig.euskoReady;
    const notes = form.get("euskoNotes") === "on",
      digital = form.get("euskoDigital") === "on";
    if (
      euskoEnabled &&
      form.get("acceptsEusko") === "on" &&
      !notes &&
      !digital
    ) {
      setError("Selecciona al menos un medio de pago Eusko.");
      return;
    }
    if (
      await run({
        type: "farm",
        value: {
          ...farm,
          ...(avatar !== undefined ? { avatar } : {}),
          ...(cover !== undefined ? { cover } : {}),
          ...(sellerTypesEnabled
            ? { sellerType: effectiveSellerType || null }
            : {}),
          position: sellerPosition(
            position,
            effectiveSellerType || farm.sellerType,
          ),
          name,
          nameLanguage: name === farm.name ? farm.nameLanguage : undefined,
          location: String(form.get("location")).trim(),
          description,
          descriptionLanguage:
            description === farm.description
              ? farm.descriptionLanguage
              : undefined,
          ecological: form.get("ecological") === "yes",
          ...(euskoEnabled ? { euskoNotes: notes, euskoDigital: digital } : {}),
        },
      })
    ) {
      setCover(undefined);
      setAvatar(undefined);
      setSaved("Tienda guardada.");
    }
  }
  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit || photoPending || saveLockRef.current || busy) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const price = Number(String(form.get("price")).replace(",", "."));
    const stock = Number(form.get("stock"));
    if (
      !String(form.get("price") ?? "").trim() ||
      !String(form.get("stock") ?? "").trim() ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isInteger(stock) ||
      stock < 0
    ) {
      setError("Revisa el precio y las existencias.");
      return;
    }
    const availabilityEnabled =
      mode === "demo" || cloudConfig.availabilityReady;
    if (
      pickupHours !== null &&
      !openingHoursSchema.safeParse(pickupHours).success
    ) {
      setError("La hora de cierre debe ser posterior a la de apertura.");
      return;
    }
    const availability = String(
      form.get("availability"),
    ) as Product["availability"];
    if (
      availabilityEnabled &&
      ((availability === "available" && stock === 0) ||
        (availability === "sold_out" && stock > 0))
    ) {
      setError("Revisa la disponibilidad y las existencias.");
      return;
    }
    const selectedCategory = String(form.get("category")) as Product["category"];
    if (
      !isCategoryAllowedForSeller(
        selectedCategory,
        effectiveProductMode,
        isLegacySeller,
      )
    ) {
      setError(reviewCopy.guards.privateCategoryError);
      return;
    }
    const latest = data.products.find((item) => item.id === edit.id);
    const base = latest ? { ...latest, ...edit } : edit;
    const nextName = capitalizeProductName(String(form.get("name")));
    const nextDescription = sellerTypesEnabled
      ? String(form.get("productDescription") ?? base.description ?? "").trim()
      : (latest?.description ?? "");
    const nextActive = form.get("active") === "on";
    const textChanged =
      !latest ||
      latest.name.trim() !== nextName.trim() ||
      (latest.description ?? "").trim() !== nextDescription.trim();
    const activated = Boolean(latest && !latest.active && nextActive);
    saveLockRef.current = true;
    try {
      if (
        await run({
          type: "product",
          ...(pickupHours !== null ? { openingHours: pickupHours } : {}),
          value: {
            ...base,
            ...(sellerTypesEnabled
              ? {
                  description: nextDescription,
                }
              : latest?.description !== undefined
                ? { description: latest.description }
                : {}),
            name: nextName,
            priceCents: Math.round(price * 100),
            unit: String(form.get("unit")) as Product["unit"],
            category: String(form.get("category")) as Product["category"],
            stock,
            ...(availabilityEnabled
              ? {
                  availability,
                  expectedAvailableOn:
                    availability === "upcoming"
                      ? String(form.get("expectedAvailableOn") ?? "") || null
                      : null,
                }
              : latest?.availability !== undefined
                ? {
                    availability: latest.availability,
                    expectedAvailableOn: latest.expectedAvailableOn ?? null,
                  }
                : {}),
            active: nextActive,
            featured: form.get("featured") === "on",
            ...(mode === "demo" || cloudConfig.productEcologicalReady
              ? { ecological: form.get("ecological") === "yes" }
              : base.ecological !== undefined
                ? { ecological: base.ecological }
                : {}),
          },
        })
      ) {
        if (mode === "cloud" && nextActive && (textChanged || activated)) {
          void generateProductTranslations(base.id);
        }
        setError("");
        setEdit(null);
        setSaved("Producto guardado.");
      }
    } finally {
      saveLockRef.current = false;
    }
  }
  async function addSlot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const next = {
      id: crypto.randomUUID(),
      date: String(form.get("date")),
      start: String(form.get("start")),
      end: String(form.get("end")),
    };
    if (next.start >= next.end || !futureSlot(next)) {
      setError(
        "Selecciona una franja futura con la hora final posterior a la inicial.",
      );
      return;
    }
    if (
      farm.slots.some(
        (s) =>
          !s.marketParticipationId &&
          s.date === next.date &&
          next.start < s.end &&
          next.end > s.start,
      )
    ) {
      setError("La franja se solapa con otra de ese día.");
      return;
    }
    if (
      await run({
        type: "farm",
        value: {
          ...farm,
          slots: [
            ...farm.slots.filter(
              (s) => futureSlot(s) && !s.marketParticipationId,
            ),
            next,
          ],
        },
      })
    ) {
      formElement.reset();
      setError("");
      setSaved("Franja de recogida añadida.");
    }
  }
  if (mode === "cloud" && !canManageProducer(data, managedFarmId))
    return <ProducerApplication />;
  if (!farm) return <CreateStore />;
  const ownOrders = data.orders.filter(
    (o) => o.farmId === farm.id && !o.example,
  );
  const pending = ownOrders.filter((o) => o.status === "Pendiente");
  const completed = ownOrders.filter((o) => o.status === "Completado");
  const activeOrders = ownOrders.filter((o) => o.status !== "Cancelado");
  const ownProducts = data.products.filter((p) => p.farmId === farm.id);
  const activeProducts = ownProducts.filter((p) => p.active);
  const hiddenProducts = ownProducts.filter((p) => !p.active);
  const availableCount = activeProducts.filter(
    (p) => availabilityOf(p) === "available",
  ).length;
  const soldOutCount = activeProducts.filter(
    (p) => availabilityOf(p) === "sold_out",
  ).length;
  const upcomingCount = activeProducts.filter(
    (p) => availabilityOf(p) === "upcoming",
  ).length;
  const filteredActiveProducts =
    productFilter === "all"
      ? activeProducts
      : productFilter === "withdrawn"
        ? []
        : activeProducts.filter((p) => availabilityOf(p) === productFilter);
  async function republishProduct(product: Product) {
    if (republishLockRef.current || busy) return;
    republishLockRef.current = true;
    setRepublishingId(product.id);
    setError("");
    try {
      const latest =
        data.products.find((item) => item.id === product.id) ?? product;
      if (latest.catalogVisible === false) {
        setError(
          "El producto de prueba heredado está oculto del catálogo. Crea un producto real nuevo.",
        );
        return;
      }
      if (await run({ type: "product", value: { ...latest, active: true } })) {
        if (mode === "cloud") {
          void generateProductTranslations(latest.id);
        }
        setSaved("Producto vuelto a publicar.");
      }
    } finally {
      republishLockRef.current = false;
      setRepublishingId(null);
    }
  }
  const productCard = (p: Product) => {
    const status = p.active ? availabilityOf(p) : "withdrawn";
    return (
      <article key={p.id}>
        <Photo
          src={p.photo === undefined ? p.photoUrl : p.photo}
          crop={p.photo === null ? [0, 0, 0, 0] : p.crop}
          label={p.name}
        />
        <div>
          <h3 lang="" translate="no">
            {p.name}
          </h3>
          <p>
            {euro(p.priceCents)} / {t(p.unit)}
          </p>
          <div className="management-product-meta">
            <span className={`product-status-badge is-${status}`}>
              {t(p.active ? availabilityLabel(status as "available" | "upcoming" | "sold_out") : "Retirado")}
            </span>
            {p.active && p.availability === "upcoming" && (
              <AvailabilityLabel product={p} />
            )}
          </div>
          {p.description?.trim() && (
            <p className="management-product-description" lang="" translate="no">
              {p.description.trim()}
            </p>
          )}
          {p.catalogVisible === false && (
            <small className="subtle">
              {t(
                "El producto de prueba heredado está oculto del catálogo. Crea un producto real nuevo.",
              )}
            </small>
          )}
        </div>
        <div className="management-product-actions">
          <button
            type="button"
            className="edit-button"
            disabled={busy}
            onClick={() => {
              setError("");
              setEdit(p);
            }}
          >
            {t("Editar")}
          </button>
          {p.active ? (
            <button
              type="button"
              className="text-button"
              disabled={busy}
              onClick={() => {
                setError("");
                setWithdraw(p);
              }}
            >
              {t("Retirar")}
            </button>
          ) : (
            <button
              type="button"
              className="text-button"
              disabled={busy || republishingId === p.id}
              onClick={() => void republishProduct(p)}
            >
              {t(
                republishingId === p.id
                  ? "Volviendo a publicar…"
                  : "Volver a publicar",
              )}
            </button>
          )}
        </div>
        <ProductStockControl product={p} busy={busy} onSave={updateStock} />
      </article>
    );
  };
  return (
    <section className="management">
      <p className="subtle">
        {mode === "demo" ? t("Gestión de demostración") : t("Tu tienda")} ·{" "}
        <span lang={farm.nameLanguage ?? ""} translate="no">
          {farm.name}
        </span>
      </p>
      {saved ? (
        <p role="status" className="success">
          {t(saved)}
        </p>
      ) : null}
      {section === "tienda" ? (
        <form className="uzta-form" onSubmit={saveFarm}>
          <fieldset disabled={busy || coverPending || avatarPending}>
            <h2>{t("Mi tienda")}</h2>
            {(mode === "demo" || cloudConfig.producerAvatarsReady) && (
              <ProductPhotoEditor
                cover
                label={t("Foto del productor")}
                product={{
                  name: farm.name,
                  photo: avatar,
                  photoUrl: farm.avatarUrl,
                  crop: [0, 0, 0, 0],
                }}
                onChange={setAvatar}
                onPending={setAvatarPending}
              />
            )}
            {mode === "demo" || cloudConfig.producerCoversReady ? (
              <ProductPhotoEditor
                cover
                product={{
                  name: farm.name,
                  photo: cover,
                  photoUrl: farm.coverUrl,
                  crop: [0, 0, 0, 0],
                }}
                onChange={setCover}
                onPending={setCoverPending}
              />
            ) : (
              <p className="subtle">
                {t("Las portadas aún no están disponibles.")}
              </p>
            )}
            <SellerFields
              value={effectiveSellerType}
              onChange={setSellerType}
              enabled={sellerTypesEnabled}
              locked={lockedMode !== null}
              lockedReason={reviewCopy.guards.modeLockedNote}
            />
            <label>
              {t(
                sellerType === "private"
                  ? "Nombre público"
                  : "Nombre de la explotación",
              )}
              <input
                name="name"
                required
                maxLength={100}
                defaultValue={farm.name}
                lang={farm.nameLanguage ?? ""}
              />
            </label>
            <label>
              {t("Producción ecológica")}
              <select
                name="ecological"
                key={`eco-${farm.id}-${farm.ecological}`}
                defaultValue={farm.ecological ? "yes" : "no"}
              >
                <option value="yes">{t("Sí")}</option>
                <option value="no">{t("No")}</option>
              </select>
            </label>
            <label>
              {t("Ubicación")}
              <input
                name="location"
                required
                maxLength={100}
                defaultValue={farm.location}
              />
            </label>
            <label>
              {t("Descripción")}
              <textarea
                name="description"
                maxLength={2000}
                defaultValue={farm.description}
                lang={farm.descriptionLanguage ?? ""}
              />
            </label>
            {(mode === "demo" || cloudConfig.euskoReady) && (
              <EuskoFields farm={farm} />
            )}
            {mode === "demo" || cloudConfig.producerLocationsReady ? (
              <section className="public-location-fields">
                <h3>{t("Ubicación de la tienda")}</h3>
                <Suspense
                  fallback={
                    <>
                      <p>{t("Cargando mapa de ubicación…")}</p>
                      <input
                        type="hidden"
                        name="publicLatitude"
                        value={
                          sellerPosition(
                            farm.position,
                            sellerType || farm.sellerType,
                          )?.lat ?? ""
                        }
                      />
                      <input
                        type="hidden"
                        name="publicLongitude"
                        value={
                          sellerPosition(
                            farm.position,
                            sellerType || farm.sellerType,
                          )?.lng ?? ""
                        }
                      />
                    </>
                  }
                >
                  <StoreLocationPicker
                    key={farm.id}
                    initialPosition={farm.position}
                    approximate={sellerType === "private"}
                    disabled={busy}
                  />
                </Suspense>
              </section>
            ) : null}
            <button className="primary">{t("Guardar tienda")}</button>
            <Link
              to={scoped("/productor") as "/productor"}
              search={{ tienda: farm.id }}
            >
              {t("Ver la tienda")}
            </Link>
          </fieldset>
        </form>
      ) : null}
      {section === "productos" ? (
        <>
          <div className="section-heading">
            <h2>{t("Productos")}</h2>
          </div>
          {ownProducts.length > 0 && (
            <div
              className="management-product-filters"
              role="group"
              aria-label={t("Filtrar productos")}
            >
              {(
                [
                  ["all", t("Todos"), ownProducts.length],
                  ["available", t("Disponibles"), availableCount],
                  ["sold_out", t("Agotados"), soldOutCount],
                  ["upcoming", t("Próximamente"), upcomingCount],
                  ["withdrawn", t("Retirados"), hiddenProducts.length],
                ] as const
              ).map(([key, label, count]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={productFilter === key}
                  onClick={() => setProductFilter(key)}
                >
                  {label} ({count})
                </button>
              ))}
            </div>
          )}
          {productFilter !== "withdrawn" && (
            <div className="producer-products">
              {filteredActiveProducts.map(productCard)}
            </div>
          )}
          {productFilter === "withdrawn" && (
            <div className="producer-products">
              {hiddenProducts.map(productCard)}
            </div>
          )}
          {ownProducts.length > 0 &&
            (productFilter === "withdrawn"
              ? hiddenProducts.length === 0
              : filteredActiveProducts.length === 0 &&
                (productFilter !== "all" || hiddenProducts.length === 0)) && (
              <p className="subtle">{t("No hay productos en este estado.")}</p>
            )}
          {productFilter === "all" && !!hiddenProducts.length && (
            <details className="info-panel">
              <summary>
                {t("Productos ocultos")} ({hiddenProducts.length})
              </summary>
              <div className="producer-products">
                {hiddenProducts.map(productCard)}
              </div>
            </details>
          )}
        </>
      ) : null}
      {withdraw && (
        <Modal
          title={t("Retirar producto")}
          close={() => !busy && setWithdraw(null)}
        >
          <p>
            <strong>{withdraw.name}</strong>
          </p>
          <p>
            {t(
              "El producto dejará de verse en el catálogo. Las reservas existentes se conservan y puedes volver a publicarlo desde Editar.",
            )}
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={async () => {
              if (withdrawLockRef.current || busy) return;
              withdrawLockRef.current = true;
              try {
                if (await run({ type: "withdraw-product", id: withdraw.id })) {
                  setWithdraw(null);
                  setError("");
                  setSaved("Producto retirado del catálogo.");
                  show("Producto retirado del catálogo.");
                }
              } finally {
                withdrawLockRef.current = false;
              }
            }}
          >
            {t("Retirar del catálogo")}
          </button>
        </Modal>
      )}
      {section === "horarios" ? (
        <>
          <h2>{t("Horarios y entregas")}</h2>
          <OpeningHoursEditor farm={farm} key={farm.id} />
          <p className="subtle">
            {t(
              "Publica fechas y franjas de recogida. No se presuponen horarios ni reparto a domicilio.",
            )}
          </p>
          <ul className="slot-list">
            {farm.slots
              .filter(
                (s) =>
                  futureSlot(s) && !s.marketParticipationId && !s.recurring,
              )
              .map((s) => (
                <li key={s.id}>
                  <span>
                    {s.date} · {s.start} – {s.end}
                  </span>
                  <button
                    aria-label={t("Retirar franja {date} {time}", {
                      date: s.date,
                      time: s.start,
                    })}
                    onClick={async () => {
                      if (
                        await run({
                          type: "farm",
                          value: {
                            ...farm,
                            slots: farm.slots.filter(
                              (x) => x.id !== s.id && futureSlot(x),
                            ),
                          },
                        })
                      )
                        setSaved(
                          "Franja retirada. Las reservas existentes conservan su fecha.",
                        );
                    }}
                  >
                    {t("Retirar")}
                  </button>
                </li>
              ))}
          </ul>
          {!farm.slots.filter(
            (s) => futureSlot(s) && !s.marketParticipationId && !s.recurring,
          ).length ? (
            <p>{t("No hay franjas publicadas.")}</p>
          ) : null}
          <form className="uzta-form" onSubmit={addSlot}>
            <fieldset disabled={busy}>
              <h3>{t("Añadir franja de recogida")}</h3>
              <label>
                {t("Fecha")}
                <input type="date" name="date" min={localDate()} required />
              </label>
              <div className="form-columns">
                <label>
                  {t("Desde")}
                  <input type="time" name="start" required />
                </label>
                <label>
                  {t("Hasta")}
                  <input type="time" name="end" required />
                </label>
              </div>
              {error ? <p role="alert">{t(error)}</p> : null}
              <button className="primary">{t("Añadir franja")}</button>
            </fieldset>
          </form>
        </>
      ) : null}
      {section === "estadisticas" ? (
        <>
          <h2>{t("Estadísticas")}</h2>
          <p className="subtle">
            {mode === "demo"
              ? t("Solo reservas locales; los ejemplos no cuentan.")
              : t("Reservas de tu tienda guardadas en UZTA.")}
          </p>
          <dl className="stats">
            <div>
              <dt>{mode === "demo" ? t("Reservas locales") : t("Reservas")}</dt>
              <dd>{ownOrders.length}</dd>
            </div>
            <div>
              <dt>{t("Pendientes")}</dt>
              <dd>{pending.length}</dd>
            </div>
            <div>
              <dt>{t("Recogidas")}</dt>
              <dd>{completed.length}</dd>
            </div>
            <div>
              <dt>{t("Importe reservado")}</dt>
              <dd>
                {euro(
                  activeOrders.reduce((sum, o) => sum + lineTotal(o.lines), 0),
                )}
              </dd>
            </div>
          </dl>
          <p>{t("No representa cobros ni facturación.")}</p>
          <Link
            to={scoped("/pedidos") as "/pedidos"}
            search={{ vista: "productor" }}
          >
            {t("Ver pedidos recibidos")}
          </Link>
        </>
      ) : null}
      {edit ? (
        <ProductEditorDialog
          title={
            data.products.some((product) => product.id === edit.id)
              ? "Editar producto"
              : "Añadir producto"
          }
          farm={farm}
          close={() => setEdit(null)}
        >
          <form
            className="uzta-form product-editor-form"
            onSubmit={saveProduct}
          >
            <fieldset disabled={busy}>
              {edit.catalogVisible === false && (
                <p role="status">
                  {t(
                    "El producto de prueba heredado está oculto del catálogo. Crea un producto real nuevo.",
                  )}
                </p>
              )}
              <div className="product-editor-fields">
                {mode === "demo" || cloudConfig.productPhotosReady ? (
                  <ProductPhotoEditor
                    key={`photo-${edit.id}`}
                    publication
                    product={edit}
                    onPending={setPhotoPending}
                    onSelect={setRecognitionFile}
                    onChange={(photo) =>
                      setEdit((current) =>
                        current ? { ...current, photo } : current,
                      )
                    }
                  />
                ) : (
                  <p className="subtle">
                    {t(
                      "La carga de fotografías para cuentas reales necesita activar el almacenamiento de UZTA. Puedes continuar editando el producto.",
                    )}
                  </p>
                )}
                {sellerTypesEnabled && mode !== "demo" ? (
                  <ProductSuggestions
                    key={edit.id}
                    photo={recognitionFile}
                    farmId={edit.farmId}
                    onApply={applyRecognition}
                  />
                ) : null}
                <section className="product-editor-section">
                  <header className="product-editor-section-heading">
                    <span>1</span>
                    <h3>{t("Lo que vas a vender")}</h3>
                  </header>
                  <label>
                    {t("Nombre")}
                    <input
                      name="name"
                      required
                      maxLength={100}
                      value={edit.name}
                      onChange={(e) => {
                        setEdit({ ...edit, name: e.target.value });
                      }}
                    />
                  </label>
                  <label>
                    {t("Descripción del producto")}
                    <textarea
                      name="productDescription"
                      maxLength={2000}
                      value={edit.description ?? ""}
                      onChange={(e) =>
                        setEdit({ ...edit, description: e.target.value })
                      }
                      disabled={!sellerTypesEnabled}
                    />
                  </label>
                  <div
                    role="group"
                    aria-labelledby={`product-bio-label-${edit.id}`}
                    className={`product-bio-banner${(edit.ecological ?? farm.ecological) ? " is-bio" : ""}`}
                  >
                    <div className="product-bio-banner-head">
                      <Leaf size={18} aria-hidden="true" />
                      <label
                        id={`product-bio-label-${edit.id}`}
                        htmlFor={`product-bio-${edit.id}`}
                      >
                        {t("¿Producto ecológico / bio?")}
                      </label>
                      <select
                        id={`product-bio-${edit.id}`}
                        name="ecological"
                        disabled={
                          mode !== "demo" && !cloudConfig.productEcologicalReady
                        }
                        value={
                          (edit.ecological ?? farm.ecological) ? "yes" : "no"
                        }
                        onChange={(event) =>
                          setEdit({
                            ...edit,
                            ecological: event.target.value === "yes",
                          })
                        }
                      >
                        <option value="yes">{t("Sí")}</option>
                        <option value="no">{t("No")}</option>
                      </select>
                    </div>
                    <p className="product-bio-banner-note">
                      {mode !== "demo" && !cloudConfig.productEcologicalReady
                        ? t(
                            "En modo nube el estado ecológico por producto aún no se guarda; de momento se muestra el de tu explotación.",
                          )
                        : !data.products.some((p) => p.id === edit.id) &&
                            farm.ecological
                          ? t(
                              "Marcado automáticamente como ecológico según tu explotación.",
                            )
                          : t(
                              "Puedes cambiarlo para este producto antes de publicarlo.",
                            )}
                    </p>
                  </div>
                  <fieldset className="product-category-field">
                    <legend>{t("Categoría")}</legend>
                    <div className="product-category-choices">
                      {(["Verduras", "Frutas", "Huevos"] as const)
                        .filter((category) =>
                          isCategoryAllowedForSeller(
                            category,
                            effectiveProductMode,
                            isLegacySeller,
                          ),
                        )
                        .map((category) => (
                          <button
                            key={category}
                            type="button"
                            aria-pressed={edit.category === category}
                            onClick={() => {
                              setEdit({ ...edit, category });
                            }}
                          >
                            {t(category)}
                          </button>
                        ))}
                      <select
                        aria-label={t("Categoría")}
                        name="category"
                        value={edit.category}
                        onChange={(event) => {
                          setEdit({
                            ...edit,
                            category: event.target.value as Product["category"],
                          });
                        }}
                      >
                        {availableCategories.map((category) => (
                          <option key={category} value={category}>
                            {(
                              ["Verduras", "Frutas", "Huevos"] as string[]
                            ).includes(edit.category) &&
                            category === edit.category
                              ? t("Otras categorías")
                              : t(category)}
                          </option>
                        ))}
                      </select>
                    </div>
                    {effectiveProductMode === "private" && !isLegacySeller && (
                      <p role="note">
                        {reviewCopy.guards.privateCategoriesNote}
                      </p>
                    )}
                  </fieldset>
                </section>
                <section className="product-editor-section">
                  <header className="product-editor-section-heading">
                    <span>2</span>
                    <h3>{t("Precio y disponibilidad")}</h3>
                  </header>
                  <div className="form-columns">
                    <label>
                      {t("Precio (€)")}
                      <input
                        name="price"
                        type="number"
                        min="0.01"
                        max="10000"
                        step="0.01"
                        required
                        defaultValue={
                          data.products.some((p) => p.id === edit.id)
                            ? edit.priceCents / 100
                            : ""
                        }
                      />
                    </label>
                    <label>
                      {t("Unidad")}
                      <select
                        name="unit"
                        value={edit.unit}
                        onChange={(event) =>
                          setEdit({
                            ...edit,
                            unit: event.target.value as Product["unit"],
                          })
                        }
                      >
                        <option value="kg">kg</option>
                        <option value="docena">{t("docena")}</option>
                        <option value="unidad">{t("unidad")}</option>
                      </select>
                    </label>
                  </div>
                  <label>
                    {t("Existencias")}
                    <input
                      name="stock"
                      type="number"
                      min="0"
                      max="100000"
                      step="1"
                      required
                      defaultValue={
                        data.products.some((p) => p.id === edit.id)
                          ? edit.stock
                          : ""
                      }
                    />
                  </label>
                  {(mode === "demo" || cloudConfig.availabilityReady) && (
                    <AvailabilityFields
                      key={`availability-${edit.id}`}
                      product={edit}
                    />
                  )}
                  <details className="product-editor-visibility">
                    <summary>{t("Visibilidad del producto")}</summary>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        name="active"
                        defaultChecked={edit.active}
                      />{" "}
                      {t("Publicado")}
                    </label>
                    <label className="check-label">
                      <input
                        type="checkbox"
                        name="featured"
                        defaultChecked={edit.featured}
                      />{" "}
                      {t("Mostrar en inicio")}
                    </label>
                  </details>
                </section>
                <ProductPickupHours
                  key={`pickup-${edit.id}`}
                  value={pickupHours ?? farm.openingHours ?? []}
                  onChange={(hours) => {
                    setPickupHours(hours);
                    setError("");
                  }}
                  disabled={
                    mode !== "demo" &&
                    (!cloudConfig.productScheduleReady ||
                      farm.openingHours === undefined)
                  }
                />
              </div>
              <footer className="product-editor-footer">
                {error ? <p role="alert">{t(error)}</p> : null}
                <button className="primary" disabled={photoPending}>
                  <Plus size={20} aria-hidden="true" />
                  {t(
                    data.products.some((product) => product.id === edit.id)
                      ? "Guardar producto"
                      : "Publicar producto",
                  )}
                </button>
                <p>{t("Podrás editarlo o retirarlo cuando quieras.")}</p>
              </footer>
            </fieldset>
          </form>
        </ProductEditorDialog>
      ) : null}
    </section>
  );
}
