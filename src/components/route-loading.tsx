import { createContext, useContext, useEffect, useState } from "react";
import { useUzta } from "../app-context";
import { messageText, t, useLanguage } from "../lib/language";

export const LoadingAnnouncement = createContext<(message: string) => void>(
  () => {},
);

export function useLoadingAnnouncement(message: string) {
  const announce = useContext(LoadingAnnouncement);
  useEffect(() => {
    announce(message);
    return () => announce("");
  }, [announce, message]);
}

export function LoadFeedback({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error?: string | null;
  retry?: () => void;
}) {
  useLanguage();
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setSlow(false);
    if (!loading) return;
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, [loading, attempt]);
  if (!error && !(loading && slow && retry)) return null;
  return (
    <div className="route-load-feedback">
      <p>
        {error
          ? messageText(
              error,
              "No se pudo completar la operación. Comprueba tu conexión y vuelve a intentarlo.",
            )
          : t("Esto está tardando más de lo normal")}
      </p>
      {retry && (
        <button
          type="button"
          onClick={() => {
            setAttempt((value) => value + 1);
            retry();
          }}
        >
          {t("Reintentar")}
        </button>
      )}
    </div>
  );
}

export function CloudLoadFeedback() {
  const { loadingData, storageError, retryLoad } = useUzta();
  return (
    <LoadFeedback
      loading={!!loadingData}
      error={storageError}
      retry={retryLoad}
    />
  );
}

export function SkeletonLines({ count = 3 }: { count?: number }) {
  return (
    <div className="route-skeleton-lines" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="photo-skeleton" />
      ))}
    </div>
  );
}

export function SkeletonMap() {
  return (
    <div className="route-skeleton-map photo-skeleton" aria-hidden="true" />
  );
}
