import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("Cloudflare security headers and production configuration", () => {
  const headersRaw = read("public/_headers");
  const headerMap = Object.fromEntries(
    headersRaw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.includes(":") && !line.startsWith("#"))
      .map((line) => {
        const index = line.indexOf(":");
        return [
          line.slice(0, index).trim().toLowerCase(),
          line.slice(index + 1).trim(),
        ];
      }),
  );

  it("defines all required HTTP security headers for Cloudflare Static Assets", () => {
    expect(headersRaw.startsWith("/*")).toBe(true);
    expect(headerMap["strict-transport-security"]).toBe(
      "max-age=31536000; includeSubDomains",
    );
    expect(headerMap["x-content-type-options"]).toBe("nosniff");
    expect(headerMap["x-frame-options"]).toBe("DENY");
    expect(headerMap["referrer-policy"]).toBe(
      "strict-origin-when-cross-origin",
    );
    expect(headerMap["permissions-policy"]).toContain("camera=(self)");
    expect(headerMap["permissions-policy"]).toContain("geolocation=(self)");
    expect(headerMap["permissions-policy"]).toContain("microphone=()");
    expect(headerMap["permissions-policy"]).toContain("payment=()");
    expect(headerMap["permissions-policy"]).toContain("usb=()");
    expect(headerMap["permissions-policy"]).toContain("browsing-topics=()");
  });

  it("configures a strict production CSP matching real UZTA resources", () => {
    const csp = headerMap["content-security-policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self';");
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp).toContain(
      "img-src 'self' data: blob: https://tile.openstreetmap.org https://abgysktjctrxfkcejjwu.supabase.co",
    );
    expect(csp).toContain("font-src 'self'");
    expect(csp).toContain(
      "connect-src 'self' https://abgysktjctrxfkcejjwu.supabase.co",
    );
    expect(csp).not.toContain("ws://127.0.0.1:5178");
    expect(csp).not.toContain("vercel");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("aligns index.html meta CSP img-src with blob: previews", () => {
    const html = read("index.html");
    expect(html).toContain(
      "img-src 'self' data: blob: https://tile.openstreetmap.org https://abgysktjctrxfkcejjwu.supabase.co",
    );
  });

  it("targets the expected Supabase project and Cloudflare origin without Vercel runtime dependency", () => {
    const wrangler = JSON.parse(read("wrangler.jsonc"));
    expect(wrangler.name).toBe("uzta");
    expect(wrangler.assets.directory).toBe("./dist");
    expect(wrangler.assets.not_found_handling).toBe(
      "single-page-application",
    );

    const cloud = JSON.parse(read("config/uzta-cloud.public.json"));
    expect(cloud.projectRef).toBe("abgysktjctrxfkcejjwu");
    expect(cloud.url).toBe("https://abgysktjctrxfkcejjwu.supabase.co");
    expect(cloud.siteUrl).toBe("https://uzta.uzta-app.workers.dev");
    expect(cloud.marketsReady).toBe(false);
  });

  it("keeps Gemini Edge Functions protected with persistent PostgreSQL limits, read-only anon translation, and non-storage flags", () => {
    const translateEntry = read("supabase/functions/translate-product/index.ts");
    const translate = read("supabase/functions/_shared/product-translation.ts");
    expect(translateEntry).toContain("createTranslation");
    expect(translate).toContain("if (bytes > 512)");
    expect(translate).toContain("uzta_get_product_translation");
    expect(translate).toContain("uzta_acquire_translation_slot");
    expect(translate).toContain("uzta_complete_translation_slot");
    expect(translate).toContain("uzta_release_translation_slot");
    expect(translate).toContain("Array.isArray(candidate.steps)");
    expect(translate).toContain("system_instruction");
    expect(translate).toContain("<untrusted_product_data>");
    expect(translate).toContain("store: false");
    expect(translate).toContain("https://uzta.uzta-app.workers.dev");

    const identify = read("supabase/functions/_shared/product-identification.ts");
    expect(identify).toContain("uzta_consume_identification_quota");
    expect(identify).toContain('privateCategories = ["Verduras", "Frutas"]');
    expect(identify).not.toContain("const attempts = new Map");
    expect(identify).toContain("store: false");
    expect(identify).toContain("https://uzta.uzta-app.workers.dev");
  });
});
