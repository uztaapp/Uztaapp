import React from "react";
import { test, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Condiciones } from "./condiciones";
import { setLanguage, type Language } from "../lib/language";
import legal from "../../config/uzta-legal.public.json";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: any) => <a href={to}>{children}</a>,
}));

afterEach(() => {
  cleanup();
  setLanguage("es");
});

test("terms draft renders clearly as unapproved in all four languages", () => {
  expect(legal.termsApproved).toBe(false);
  for (const lang of ["es", "fr", "eu", "en"] as Language[]) {
    setLanguage(lang);
    const view = render(<Condiciones />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(11);
    expect(screen.getByText(/Google Gemini/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: legal.contactEmail }),
    ).toHaveAttribute("href", "mailto:" + legal.contactEmail);
    expect(screen.getByRole("link", { name: /privacidad|confidentialité|privacy|pribatutasun/i })).toHaveAttribute("href", "/privacidad");
    view.unmount();
  }
});
