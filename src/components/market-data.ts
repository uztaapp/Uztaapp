import { useEffect, useState } from "react";
import { useUzta } from "../app-context";
import { emptyMarkets } from "../lib/markets";
import { loadMarkets } from "../lib/market-api";
export function useMarkets() {
  const { userId, mode } = useUzta();
  const [data, setData] = useState(emptyMarkets);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let alive = true;
    setData(emptyMarkets());
    if (mode === "demo") {
      setLoading(false);
      setError("");
      return;
    }
    setLoading(true);
    setError("");
    void loadMarkets()
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive)
          setError(
            e instanceof Error
              ? e.message
              : "No se pudieron cargar los mercados. Inténtalo de nuevo.",
          );
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [revision, userId, mode]);
  return { data, error, loading, reload: () => setRevision((n) => n + 1) };
}
