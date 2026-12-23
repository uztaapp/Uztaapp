import { useEffect, useState } from "react";
import {
  identifyProduct,
  type ProductSuggestion,
} from "../lib/product-identification";
import { recognitionPhoto } from "../lib/recognition-photo";
import { t, useLanguage } from "../lib/language";

export function ProductSuggestions({
  photo,
  farmId,
  onApply,
}: {
  photo: File | null;
  farmId: string;
  onApply: (value: ProductSuggestion) => void;
}) {
  const language = useLanguage();
  const [status, setStatus] = useState("");
  useEffect(() => {
    setStatus("");
    if (!photo) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => {
      controller.abort();
      setStatus(
        "No se pudo analizar la foto. Puedes completar el producto manualmente.",
      );
    }, 18_000);
    setStatus("Analizando fotografía…");
    void recognitionPhoto(photo)
      .then((image) => {
        controller.signal.throwIfAborted();
        return identifyProduct(image, farmId, controller.signal);
      })
      .then((value) => {
        if (controller.signal.aborted) return;
        onApply(value);
        setStatus("");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setStatus(
            "No se pudo analizar la foto. Puedes completar el producto manualmente.",
          );
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [photo, farmId, language, onApply]);

  return (
    <section aria-label={t("Sugerencias de Google IA")}>
      {status && <p role="status">{t(status)}</p>}
    </section>
  );
}
