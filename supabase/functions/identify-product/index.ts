import { createIdentification } from "../_shared/product-identification.ts";

// Read only the named Gemini secret inside the runtime. Never return or log it.
const handle = (() => {
  let publishableKey = "";
  try {
    publishableKey =
      JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}").default ??
      "";
  } catch {
    /* Legacy public key remains supported by Supabase. */
  }
  publishableKey ||= Deno.env.get("SUPABASE_ANON_KEY") ?? "";
  return createIdentification({
    config: { url: Deno.env.get("SUPABASE_URL") ?? "", publishableKey },
    env: {
      GEMINI_API_KEY: Deno.env.get("GEMINI_API_KEY"),
      GEMINI_MODEL: Deno.env.get("GEMINI_MODEL"),
    },
  });
})();
Deno.serve(handle);
