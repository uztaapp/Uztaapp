import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}
export const isOffline = () => navigator.onLine === false;
export function useOffline() {
  return useSyncExternalStore(subscribe, isOffline);
}
