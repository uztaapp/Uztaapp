import React from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  TEXT_SIZE_KEY,
  currentTextSize,
  initializeTextSize,
  setTextSize,
} from "./text-size";
import { setLanguage, t, type Language } from "./language";
import { Perfil } from "../pages/perfil";
import { AppContext, type AppContextValue } from "../app-context";
import { seedStore } from "./local-model";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...rest }: any) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}));

vi.mock("../components/notification-bell", () => ({
  NotificationBell: () => null,
}));

vi.mock("../components/sales-panel", () => ({
  SalesLinks: () => null,
  SalesPanel: () => null,
}));

vi.mock("../components/producer-application", () => ({
  ProducerApplication: () => null,
  ProducerRequestsAdmin: () => null,
}));

beforeEach(() => {
  localStorage.clear();
  setLanguage("es");
  initializeTextSize();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  setLanguage("es");
  setTextSize("s");
});

test("defaults to S (100%) and ignores corrupted stored values", () => {
  expect(currentTextSize()).toBe("s");
  expect(document.documentElement.dataset.textSize).toBe("s");

  localStorage.setItem(TEXT_SIZE_KEY, "huge");
  const stop = initializeTextSize();
  expect(currentTextSize()).toBe("s");
  expect(document.documentElement.dataset.textSize).toBe("s");
  stop();
});

test("persists M and XL across re-initialization and storage events", () => {
  setTextSize("m");
  expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("m");
  expect(document.documentElement.dataset.textSize).toBe("m");

  setTextSize("xl");
  expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("xl");
  expect(document.documentElement.dataset.textSize).toBe("xl");

  const stop = initializeTextSize();
  expect(currentTextSize()).toBe("xl");
  expect(document.documentElement.dataset.textSize).toBe("xl");

  window.dispatchEvent(
    new StorageEvent("storage", { key: TEXT_SIZE_KEY, newValue: "m" }),
  );
  expect(currentTextSize()).toBe("m");
  expect(document.documentElement.dataset.textSize).toBe("m");
  stop();
});

test.each(["demo", "cloud"] as const)(
  "Profile renders Tamaño del texto selector in %s mode and updates root size immediately",
  (mode) => {
    const data = seedStore();
    data.sessionActive = true;
    render(
      <AppContext.Provider
        value={
          {
            data,
            mode,
            busy: false,
            storageError: "",
            managedFarmId: null,
            userId: mode === "cloud" ? "buyer-1" : null,
            run: vi.fn().mockResolvedValue(true),
            show: vi.fn(),
            signOut: vi.fn(),
          } as unknown as AppContextValue
        }
      >
        <Perfil />
      </AppContext.Provider>,
    );
    const group = screen.getByRole("group", { name: "Tamaño del texto" });
    const s = within(group).getByRole("button", { name: /S \(100 %\)/ });
    const m = within(group).getByRole("button", { name: /M \(110 %\)/ });
    const xl = within(group).getByRole("button", { name: /XL \(120 %\)/ });

    expect(s).toHaveAttribute("aria-pressed", "true");
    expect(m).toHaveAttribute("aria-pressed", "false");
    expect(xl).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(m);
    expect(m).toHaveAttribute("aria-pressed", "true");
    expect(s).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.dataset.textSize).toBe("m");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("m");

    fireEvent.click(xl);
    expect(xl).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.textSize).toBe("xl");
    expect(localStorage.getItem(TEXT_SIZE_KEY)).toBe("xl");
  },
);

test.each(["es", "fr", "en", "eu"] as Language[])(
  "text-size selector labels are translated in %s",
  (language) => {
    setLanguage(language);
    const heading = t("Tamaño del texto");
    const option = t("Tamaño de texto {size} ({percent} %)", {
      size: "XL",
      percent: 120,
    });
    expect(heading).toBeTruthy();
    expect(option).toContain("XL");
    expect(option).toContain("120");
    if (language !== "es") {
      expect(heading).not.toBe("Tamaño del texto");
      expect(option).not.toContain("Tamaño de texto");
    }
  },
);
