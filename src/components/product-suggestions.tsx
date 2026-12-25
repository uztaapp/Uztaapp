import { useEffect, useRef, useState } from "react";
import {
  IDENTIFICATION_MESSAGES,
  identifyProduct,
  ProductIdentificationError,
  type ProductSuggestion,
} from "../lib/product-identification";
import { recognitionPhoto } from "../lib/recognition-photo";
import { t, useLanguage } from "../lib/language";

type AnalysisPhase = "idle" | "analyzing" | "suggested" | "applied" | "error";

const ANALYSIS_TIMEOUT_MS = 18_000;

export function ProductSuggestions({
  photo,
  farmId,
  onApply,
}: {
  photo: File | null;
  farmId: string;
  onApply: (value: ProductSuggestion) => void;
}) {
  useLanguage();
  const [phase, setPhase] = useState<AnalysisPhase>("idle");
  const [suggestion, setSuggestion] = useState<ProductSuggestion | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [attempt, setAttempt] = useState(0);
  const inFlightRef = useRef(false);
  const requestIdRef = useRef(0);

  useEffect(() => {
    const requestId = ++requestIdRef.current;
    setSuggestion(null);
    setErrorMessage("");

    if (!photo) {
      inFlightRef.current = false;
      setPhase("idle");
      return;
    }

    const controller = new AbortController();
    let timedOut = false;
    inFlightRef.current = true;
    setPhase("analyzing");

    const timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
      if (requestIdRef.current !== requestId) return;
      inFlightRef.current = false;
      setErrorMessage(IDENTIFICATION_MESSAGES.timeout);
      setPhase("error");
    }, ANALYSIS_TIMEOUT_MS);

    void recognitionPhoto(photo)
      .then((image) => {
        if (controller.signal.aborted || requestIdRef.current !== requestId)
          return null;
        return identifyProduct(image, farmId, controller.signal);
      })
      .then((value) => {
        if (
          !value ||
          controller.signal.aborted ||
          requestIdRef.current !== requestId
        )
          return;
        inFlightRef.current = false;
        setSuggestion(value);
        setPhase("suggested");
      })
      .catch((caught) => {
        if (requestIdRef.current !== requestId) return;
        inFlightRef.current = false;
        if (timedOut) {
          setErrorMessage(IDENTIFICATION_MESSAGES.timeout);
          setPhase("error");
          return;
        }
        if (controller.signal.aborted) return;
        setErrorMessage(
          caught instanceof ProductIdentificationError
            ? caught.message
            : IDENTIFICATION_MESSAGES.fallback,
        );
        setPhase("error");
      })
      .finally(() => {
        clearTimeout(timeout);
        if (requestIdRef.current === requestId) inFlightRef.current = false;
      });

    return () => {
      controller.abort();
      clearTimeout(timeout);
      if (requestIdRef.current === requestId) inFlightRef.current = false;
    };
  }, [photo, farmId, attempt]);

  function retryAnalysis() {
    if (!photo || inFlightRef.current || phase === "analyzing") return;
    setAttempt((current) => current + 1);
  }

  function confirmSuggestion() {
    if (!suggestion) return;
    onApply(suggestion);
    setSuggestion(null);
    setPhase("applied");
  }

  function dismissSuggestion() {
    setSuggestion(null);
    setPhase("idle");
  }

  return (
    <section
      className="product-suggestions"
      aria-label={t("Sugerencias de Google IA")}
    >
      {phase === "analyzing" && (
        <div className="product-suggestions-status" role="status">
          <p>{t("Analizando fotografía…")}</p>
          <small>
            {t(
              "Al analizar, envías esta foto a Google. Revisa las sugerencias: el precio y las existencias los introduces tú.",
            )}
          </small>
        </div>
      )}

      {phase === "suggested" && suggestion && (
        <div className="product-suggestions-card" aria-live="polite">
          <div className="product-suggestions-header">
            <strong>{t("Sugerencias de Google IA")}</strong>
            <span className="product-suggestions-confidence">
              {t("Confianza aproximada")}:{" "}
              {Math.round(suggestion.confidence * 100)}%
            </span>
          </div>
          <dl className="product-suggestions-fields">
            <div>
              <dt>{t("Nombre")}</dt>
              <dd>{suggestion.name}</dd>
            </div>
            <div>
              <dt>{t("Categoría")}</dt>
              <dd>{t(suggestion.category)}</dd>
            </div>
            {suggestion.description && (
              <div className="product-suggestions-field-wide">
                <dt>{t("Descripción")}</dt>
                <dd>{suggestion.description}</dd>
              </div>
            )}
            {suggestion.unit !== undefined && (
              <div className="product-suggestions-field-wide">
                <dt>{t("Unidad")}</dt>
                <dd>
                  {suggestion.unit
                    ? t(suggestion.unit)
                    : t("Sin sugerencia (elige manualmente)")}
                </dd>
              </div>
            )}
          </dl>
          <p className="product-suggestions-note">
            {t(
              "Revisa las sugerencias antes de usarlas. El precio y las existencias los completas tú; puedes editar todos los campos antes de guardar.",
            )}
          </p>
          <div className="product-suggestions-actions">
            <button
              type="button"
              className="product-suggestions-apply"
              onClick={confirmSuggestion}
            >
              {t("Usar estas sugerencias")}
            </button>
            <button
              type="button"
              className="product-suggestions-dismiss"
              onClick={dismissSuggestion}
            >
              {t("Descartar sugerencias")}
            </button>
          </div>
        </div>
      )}

      {phase === "applied" && (
        <p className="product-suggestions-applied" role="status">
          {t(
            "Sugerencias aplicadas. Puedes corregir cualquier campo antes de guardar.",
          )}
        </p>
      )}

      {phase === "error" && errorMessage && (
        <div className="product-suggestions-error" role="alert">
          <p>{t(errorMessage)}</p>
          {photo && (
            <button
              type="button"
              className="product-suggestions-retry"
              onClick={retryAnalysis}
              disabled={inFlightRef.current}
            >
              {t("Reintentar análisis")}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
