import { Camera, Image as ImageIcon } from "lucide-react";
import { messageText, t, useLanguage } from "../lib/language";
import { useRef, useState, useEffect } from "react";
import { optimizeImage } from "../lib/image-optimize";
import { photoDataUrl } from "../lib/product-photo";
import { Photo } from "./presentation";
import type { Product } from "../lib/local-model";
export function ProductPhotoEditor({
  product,
  onChange,
  onPending,
  onSelect,
  cover = false,
  publication = false,
  label,
}: {
  product: Pick<Product, "name" | "photo" | "photoUrl" | "crop">;
  cover?: boolean;
  publication?: boolean;
  label?: string;
  onChange: (src: string | null) => void;
  onSelect?: (file: File | null) => void;
  onPending: (pending: boolean) => void;
}) {
  useLanguage();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const sequence = useRef(0);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      sequence.current++;
      onPending(false);
    };
  }, [onPending]);
  const receivePhoto = useRef<(file: File) => void>(() => {});
  function choose(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (file) receivePhoto.current(file);
  }
  receivePhoto.current = async (file) => {
    onSelect?.(file);
    const current = ++sequence.current;
    setPending(true);
    onPending(true);
    setError("");
    try {
      const result = await optimizeImage(file);
      const src = await photoDataUrl(result.full);
      if (alive.current && current === sequence.current) onChange(src);
    } catch (e) {
      if (alive.current && current === sequence.current)
        setError(
          e instanceof Error ? e.message : "No se pudo preparar la foto.",
        );
    } finally {
      if (alive.current && current === sequence.current) {
        setPending(false);
        onPending(false);
      }
    }
  };
  const hasPhoto =
    Boolean(
      product.photo === null ? false : (product.photo ?? product.photoUrl),
    ) ||
    (product.photo !== null && product.crop[2] > 0 && product.crop[3] > 0);
  return (
    <section
      className={`photo-editor${publication ? " photo-editor--publication" : ""}`}
      aria-label={t(
        label ?? (cover ? "Portada de la tienda" : "Fotografía del producto"),
      )}
    >
      {(cover || label) && <h3>{t(label ?? "Portada de la tienda")}</h3>}
      {publication && !hasPhoto ? (
        <div className="product-photo-empty">
          <Camera size={32} aria-hidden="true" />
          <strong>{t("Que entre por los ojos")}</strong>
          <span>{t("Una foto con luz natural es suficiente.")}</span>
        </div>
      ) : (
        <Photo
          src={product.photo === undefined ? product.photoUrl : product.photo}
          crop={product.photo === null ? [0, 0, 0, 0] : product.crop}
          label={product.name || t("Producto")}
        />
      )}
      <input
        ref={cameraInput}
        hidden
        aria-label={t("Hacer foto")}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        disabled={pending}
        onChange={(e) => void choose(e.currentTarget)}
      />
      <input
        ref={galleryInput}
        hidden
        aria-label={t(
          label ?? (cover ? "Elegir portada" : "Elegir fotografía"),
        )}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={pending}
        onChange={(e) => void choose(e.currentTarget)}
      />
      <div className="photo-picker-actions">
        <button
          type="button"
          className="photo-picker-camera"
          aria-label={t(publication ? "Hacer una foto" : "Hacer foto")}
          disabled={pending}
          onClick={() => cameraInput.current?.click()}
        >
          {publication ? (
            <>
              <span className="photo-action-icon">
                <Camera size={24} aria-hidden="true" />
              </span>
              <span className="photo-action-copy">
                <strong>{t("Hacer una foto")}</strong>
                <small>{t("Captura tu producto")}</small>
              </span>
            </>
          ) : (
            <Camera size={32} aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          className="photo-picker-gallery"
          aria-label={publication ? t("Elegir una imagen") : undefined}
          disabled={pending}
          onClick={() => galleryInput.current?.click()}
        >
          {publication ? (
            <>
              <span className="photo-action-icon">
                <ImageIcon size={24} aria-hidden="true" />
              </span>
              <span className="photo-action-copy">
                <strong>{t("Elegir una imagen")}</strong>
                <small>{t("Desde tu galería")}</small>
              </span>
            </>
          ) : (
            <>
              <ImageIcon size={20} aria-hidden="true" />
              {t("Galería")}
            </>
          )}
        </button>
      </div>
      {publication && (
        <p className="product-photo-help">
          {t("La misma foto se verá en tu tienda y en el catálogo.")}
        </p>
      )}
      {pending ? <p role="status">{t("Preparando fotografía…")}</p> : null}
      {error ? (
        <p role="alert">{messageText(error, "No se pudo preparar la foto.")}</p>
      ) : null}
      {product.photo !== null && (!publication || hasPhoto) ? (
        <button
          type="button"
          className="text-button"
          disabled={pending}
          onClick={() => {
            setError("");
            onSelect?.(null);
            onChange(null);
          }}
        >
          {t("Retirar fotografía")}
        </button>
      ) : null}
      {!publication && (
        <p className="subtle">
          {t(
            label
              ? "La foto se guarda al guardar la tienda."
              : cover
                ? "La portada se guarda al pulsar Guardar tienda. Se eliminan los metadatos de ubicación."
                : "JPG, PNG o WebP. Se reduce el tamaño y se eliminan los metadatos de ubicación. La foto se guarda al pulsar Guardar producto.",
          )}
        </p>
      )}
    </section>
  );
}
