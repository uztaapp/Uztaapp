import { useEffect, useRef, useState, type FormEvent } from "react";
import { Minus, Plus } from "lucide-react";
import { MAX_PRODUCT_STOCK, type Product } from "../lib/local-model";
import { availabilityForStock, availabilityLabel } from "../lib/availability";
import { t, useLanguage } from "../lib/language";
import "./product-stock-control.css";

function parseStockInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_PRODUCT_STOCK
  )
    return null;
  return value;
}

export function ProductStockControl({
  product,
  busy,
  onSave,
}: {
  product: Product;
  busy: boolean;
  onSave: (
    productId: string,
    nextStock: number,
    expectedStock: number,
  ) => Promise<boolean>;
}) {
  useLanguage();
  const [draft, setDraft] = useState(String(product.stock));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const inFlightRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastStockRef = useRef(product.stock);

  useEffect(() => {
    if (lastStockRef.current !== product.stock) {
      lastStockRef.current = product.stock;
      setDraft(String(product.stock));
    }
  }, [product.stock]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const parsedDraft = parseStockInput(draft);
  const isDirty = draft.trim() !== String(product.stock);
  const availability = availabilityForStock(
    product.availability,
    product.stock,
  );
  const isSoldOut = availability === "sold_out";
  const controlsDisabled = busy || saving;

  function showSaved() {
    setFeedback("Stock guardado");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setFeedback("");
    }, 3000);
  }

  async function commitStock(nextStock: number) {
    if (inFlightRef.current || busy) return;
    if (nextStock < 0 || nextStock > MAX_PRODUCT_STOCK) {
      setError("Introduce un número entero entre 0 y 100000.");
      return;
    }
    const expectedStock = product.stock;
    if (nextStock === expectedStock) {
      setDraft(String(expectedStock));
      setError("");
      return;
    }
    inFlightRef.current = true;
    setSaving(true);
    setError("");
    setFeedback("");
    try {
      const ok = await onSave(product.id, nextStock, expectedStock);
      if (ok) {
        setDraft(String(nextStock));
        showSaved();
      } else {
        setDraft(String(lastStockRef.current));
        setError("No se pudieron actualizar las existencias.");
      }
    } catch {
      setDraft(String(lastStockRef.current));
      setError("No se pudieron actualizar las existencias.");
    } finally {
      inFlightRef.current = false;
      setSaving(false);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (parsedDraft === null) {
      setError("Introduce un número entero entre 0 y 100000.");
      return;
    }
    void commitStock(parsedDraft);
  }

  return (
    <form
      className="product-stock-control"
      onSubmit={handleSubmit}
      noValidate
      aria-label={t("Existencias de {product}", { product: product.name })}
    >
      <div className="product-stock-row">
        <span className="product-stock-caption">{t("Stock actual")}</span>
        <span
          className={`product-stock-badge${isSoldOut ? " is-sold-out" : ""}`}
        >
          {t(availabilityLabel(availability))}
        </span>
      </div>
      <div className="product-stock-stepper">
        <button
          type="button"
          className="product-stock-step"
          aria-label={t("Reducir existencias de {product}", {
            product: product.name,
          })}
          disabled={controlsDisabled || product.stock <= 0}
          onClick={() => void commitStock(Math.max(0, product.stock - 1))}
        >
          <Minus size={17} aria-hidden="true" />
        </button>
        <input
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_PRODUCT_STOCK}
          step={1}
          aria-label={t("Existencias de {product}", { product: product.name })}
          value={draft}
          disabled={controlsDisabled}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error) setError("");
            if (feedback) setFeedback("");
          }}
        />
        <button
          type="button"
          className="product-stock-step"
          aria-label={t("Aumentar existencias de {product}", {
            product: product.name,
          })}
          disabled={controlsDisabled || product.stock >= MAX_PRODUCT_STOCK}
          onClick={() =>
            void commitStock(Math.min(MAX_PRODUCT_STOCK, product.stock + 1))
          }
        >
          <Plus size={17} aria-hidden="true" />
        </button>
        {isDirty && (
          <button
            type="submit"
            className="product-stock-save"
            aria-label={t("Guardar existencias de {product}", {
              product: product.name,
            })}
            disabled={controlsDisabled}
          >
            {saving ? t("Guardando…") : t("Guardar")}
          </button>
        )}
      </div>
      {feedback && (
        <small className="product-stock-feedback" role="status">
          {t(feedback)}
        </small>
      )}
      {error && (
        <small className="product-stock-error" role="alert">
          {t(error)}
        </small>
      )}
    </form>
  );
}
