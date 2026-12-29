import { LoadFeedback } from "./route-loading";
import { ProductName } from "./product-text";
import { useEffect, useRef, useState } from "react";
import { Heart } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { useUzta } from "../app-context";
import { Modal, Photo } from "./presentation";
import { euro } from "../lib/local-model";
import { availabilityLabel, availabilityOf } from "../lib/availability";
import { Access } from "./access";
import { t, useLanguage } from "../lib/language";
import { useOffline } from "../lib/connection";
import config from "../../config/uzta-cloud.public.json";
import { useScopedPath } from "./demo-base-path";
import "./favorites.css";
export function FavoriteButton({
  id,
  name,
  target = "product",
  className = "favorite-button",
}: {
  id: string;
  name: string;
  target?: "product" | "seller";
  className?: string;
}) {
  useLanguage();
  const { data, run, busy, mode, show, storageError } = useUzta();
  const offline = useOffline();
  const [access, setAccess] = useState(false);
  const [pending, setPending] = useState(false);
  const lockRef = useRef(false);
  useEffect(() => {
    if (data.sessionActive) setAccess(false);
  }, [data.sessionActive]);
  const saved = (
    target === "product" ? data.favorites : (data.sellerFavorites ?? [])
  ).includes(id);
  return (
    <>
      <button
        type="button"
        className={className}
        disabled={
          busy || pending || (mode === "cloud" && (offline || !!storageError))
        }
        aria-label={`${saved ? t("Quitar de favoritos") : t("Guardar en favoritos")}: ${name}`}
        aria-pressed={saved}
        onClick={async () => {
          if (lockRef.current || busy) return;
          if (!data.sessionActive) {
            setAccess(true);
            return;
          }
          if (
            target === "seller" &&
            mode === "cloud" &&
            !config.sellerFavoritesReady
          ) {
            show("Favoritos de vendedores pendientes de activación.");
            return;
          }
          lockRef.current = true;
          setPending(true);
          try {
            await run({
              type: target === "product" ? "favorite" : "sellerFavorite",
              id,
            });
          } finally {
            lockRef.current = false;
            setPending(false);
          }
        }}
      >
        <Heart size={22} fill={saved ? "currentColor" : "none"} />
      </button>
      {access && (
        <Modal
          title={t("Inicia sesión para guardar favoritos")}
          close={() => setAccess(false)}
        >
          <Access />
        </Modal>
      )}
    </>
  );
}
export function MyFavorites() {
  useLanguage();
  const scoped = useScopedPath();
  const { data, mode, busy, storageError, retryLoad } = useUzta();
  const offline = useOffline();
  const [tab, setTab] = useState("products");
  const productIds = [...new Set(data.favorites)];
  const sellerIds = [...new Set(data.sellerFavorites ?? [])];
  const ids = tab === "products" ? productIds : sellerIds;
  return (
    <section className="my-favorites">
      <div className="segmented" role="tablist" aria-label={t("Mis favoritos")}>
        <button
          role="tab"
          aria-selected={tab === "products"}
          onClick={() => setTab("products")}
        >
          {t("Productos")}
          {productIds.length > 0 ? ` (${productIds.length})` : ""}
        </button>
        <button
          role="tab"
          aria-selected={tab === "sellers"}
          onClick={() => setTab("sellers")}
        >
          {t("Productores y particulares")}
          {sellerIds.length > 0 ? ` (${sellerIds.length})` : ""}
        </button>
      </div>
      <div role="tabpanel">
        {mode === "cloud" && offline ? (
          <div className="empty">
            <p>{t("No se pudieron cargar los favoritos.")}</p>
            <Link className="text-button" to={scoped("/explorar") as "/explorar"}>
              {t("Explorar productores")}
            </Link>
          </div>
        ) : storageError ? (
          <div role="alert">
            <LoadFeedback
              loading={false}
              error="No se pudieron cargar los favoritos."
              retry={retryLoad}
            />
          </div>
        ) : busy && !ids.length ? (
          <p role="status">{t("Cargando favoritos…")}</p>
        ) : !ids.length ? (
          <div className="empty">
            <p>{t("Todavía no tienes favoritos.")}</p>
            {tab === "products" ? (
              <Link className="text-button" to={scoped("/") as "/"}>
                {t("Ver productos")}
              </Link>
            ) : (
              <Link className="text-button" to={scoped("/explorar") as "/explorar"}>
                {t("Explorar productores")}
              </Link>
            )}
          </div>
        ) : null}
        {ids.map((id) => {
          const product =
            tab === "products"
              ? data.products.find(
                  (p) => p.id === id && p.active && p.catalogVisible !== false,
                )
              : undefined;
          const farm =
            tab === "sellers"
              ? data.farms.find(
                  (f) => f.id === id && f.catalogVisible !== false,
                )
              : data.farms.find((f) => f.id === product?.farmId);
          const available = !!farm && (tab === "sellers" || !!product);
          const productStatus = product ? availabilityOf(product) : undefined;
          const row = (name: string, lang = farm?.nameLanguage ?? "") => (
            <article className="favorite-row" key={id}>
              {product && (
                <Photo
                  src={
                    product.photo === undefined
                      ? product.photoUrl
                      : product.photo
                  }
                  crop={mode === "demo" ? product.crop : [0, 0, 0, 0]}
                  label={name}
                />
              )}
              <div>
                {available ? (
                  <Link
                    to={scoped("/productor") as "/productor"}
                    search={{ tienda: farm!.id }}
                    lang={lang}
                  >
                    {name}
                  </Link>
                ) : (
                  <span lang={lang}>{name}</span>
                )}
                {product && (
                  <small>
                    {euro(product.priceCents)} / {t(product.unit)}
                  </small>
                )}
                {productStatus && productStatus !== "available" && (
                  <small className={`favorite-status is-${productStatus}`}>
                    {t(availabilityLabel(productStatus))}
                  </small>
                )}
                {farm && <small>{farm.location}</small>}
              </div>
              <FavoriteButton
                id={id}
                name={name}
                target={tab === "products" ? "product" : "seller"}
              />
            </article>
          );
          return product ? (
            <ProductName key={id} {...product} enabled={mode !== "demo"}>
              {row}
            </ProductName>
          ) : (
            row(available ? farm!.name : t("Favorito no disponible"))
          );
        })}
      </div>
    </section>
  );
}
