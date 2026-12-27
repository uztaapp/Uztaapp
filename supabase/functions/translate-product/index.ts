import { createTranslation } from "../_shared/product-translation.ts";

// Read only named runtime secrets/config; never return or log keys, tokens, or private data.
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
  return createTranslation({
    config: { url: Deno.env.get("SUPABASE_URL") ?? "", publishableKey },
    env: {
      GEMINI_API_KEY: Deno.env.get("GEMINI_API_KEY"),
      GEMINI_TRANSLATION_MODEL: Deno.env.get("GEMINI_TRANSLATION_MODEL"),
      GEMINI_MODEL: Deno.env.get("GEMINI_MODEL"),
    },
  });
})();

Deno.serve(handle);
