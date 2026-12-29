import { useSyncExternalStore } from "react";

export const DEMO_ENABLED_KEY = "uzta.admin-demo-enabled.v1";
export const DEMO_STORAGE_KEY = "uzta.demo-sandbox.v1";

const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((fn) => fn());
}

export function isDemoEnabled(): boolean {
  try {
    return window.localStorage.getItem(DEMO_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(DEMO_ENABLED_KEY, enabled ? "1" : "0");
  } catch {
    // Ignore storage quota or private-mode errors.
  }
  notify();
}

export function useDemoEnabled(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      const onStorage = (event: StorageEvent) => {
        if (event.key === DEMO_ENABLED_KEY || event.key === null) {
          listener();
        }
      };
      window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(listener);
        window.removeEventListener("storage", onStorage);
      };
    },
    isDemoEnabled,
    () => false,
  );
}
