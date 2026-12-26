import React from "react";
import { test, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Privacidad } from "./privacidad";
import { setLanguage, type Language } from "../lib/language";
import legal from "../../config/uzta-legal.public.json";
vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to }: any) => <a href={to}>{children}</a>,
}));
const approved = legal.privacyApproved;
beforeEach(() => {
  legal.privacyApproved = false;
});
afterEach(() => {
  legal.privacyApproved = approved;
  cleanup();
  setLanguage("es");
});
test("unapproved text is not presented as a public approved policy", () => {
  render(<Privacidad />);
  expect(screen.getByText(/pendiente de revisión y aprobación/)).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Datos personales que recogemos" }),
  ).toBeNull();
});
test("review draft includes controller, actual providers and rights in four languages", () => {
  for (const lang of ["es", "fr", "eu", "en"] as Language[]) {
    setLanguage(lang);
    const view = render(<Privacidad preview />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByText(/Cristian Martinez/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Supabase" })).toHaveAttribute(
      "href",
      "https://supabase.com/legal/customer-resources/data-processing-addendum",
    );
    expect(screen.getByRole("link", { name: "Cloudflare" })).toHaveAttribute(
      "href",
      "https://www.cloudflare.com/cloudflare-customer-dpa/",
    );
    expect(screen.getByRole("link", { name: "Vercel" })).toHaveAttribute(
      "href",
      "https://vercel.com/legal/dpa",
    );
    expect(screen.getByRole("link", { name: "CNIL" })).toBeInTheDocument();
    expect(screen.getByText(/Cloudflare Workers/)).toBeInTheDocument();
    expect(screen.getByText(/translate-product|traducción automática|traduction automatique|automatic translation|automatikoki itzultzea/i)).toBeInTheDocument();
    expect(screen.getByText(/localStorage/, { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText(/sessionStorage/, { selector: "p" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(11);
    expect(
      screen.getByRole("link", { name: legal.contactEmail }),
    ).toHaveAttribute("href", "mailto:" + legal.contactEmail);
    view.unmount();
  }
});

test("approved policy is publicly readable without a draft notice", () => {
  legal.privacyApproved = true;
  render(<Privacidad />);
  expect(
    screen.getByRole("heading", { name: "Datos personales que recogemos" }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("status")).toBeNull();
});
