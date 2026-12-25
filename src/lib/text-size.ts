import { useSyncExternalStore } from "react";

export const textSizes = [
  { code: "s", label: "S", percent: 100, scale: 1 },
  { code: "m", label: "M", percent: 110, scale: 1.1 },
  { code: "xl", label: "XL", percent: 120, scale: 1.2 },
] as const;

export type TextSize = (typeof textSizes)[number]["code"];

export const TEXT_SIZE_KEY = "uzta.textSize.v1";

let current: TextSize = "s";
const listeners = new Set<() => void>();

function isTextSize(value: string | null): value is TextSize {
  return value === "s" || value === "m" || value === "xl";
}

function apply(size: TextSize) {
  if (typeof document !== "undefined") {
    document.documentElement.dataset.textSize = size;
  }
}

function emit() {
  apply(current);
  listeners.forEach((listener) => listener());
}

export function currentTextSize(): TextSize {
  return current;
}

export function setTextSize(value: string) {
  if (!isTextSize(value)) return;
  current = value;
  try {
    localStorage.setItem(TEXT_SIZE_KEY, value);
  } catch {}
  emit();
}

export function initializeTextSize() {
  try {
    const saved = localStorage.getItem(TEXT_SIZE_KEY);
    current = isTextSize(saved) ? saved : "s";
  } catch {
    current = "s";
  }
  emit();
  const sync = (event: StorageEvent) => {
    if (event.key === TEXT_SIZE_KEY || event.key === null) {
      current = isTextSize(event.newValue) ? event.newValue : "s";
      emit();
    }
  };
  window.addEventListener("storage", sync);
  return () => {
    window.removeEventListener("storage", sync);
  };
}

export function useTextSize(): TextSize {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    currentTextSize,
    () => "s" as TextSize,
  );
}
