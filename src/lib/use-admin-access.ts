import { useEffect, useState } from "react";
import { verifyAdminAccess } from "./admin";

/**
 * Reuses the existing PostgreSQL-backed verifyAdminAccess() RPC check.
 * Only used to show/hide UI entry links; real authorization always happens in Supabase.
 */
export function useVerifiedAdminAccess(
  mode: string,
  sessionActive: boolean,
  userId: string | null | undefined,
): boolean {
  const [verifiedAdminFor, setVerifiedAdminFor] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (mode !== "cloud" || !sessionActive || !userId) {
      setVerifiedAdminFor(null);
      return;
    }
    void verifyAdminAccess()
      .then((allowed) => {
        if (active) setVerifiedAdminFor(allowed ? userId : null);
      })
      .catch(() => {
        if (active) setVerifiedAdminFor(null);
      });
    return () => {
      active = false;
    };
  }, [mode, sessionActive, userId]);

  return mode === "cloud" && sessionActive && !!userId && verifiedAdminFor === userId;
}
