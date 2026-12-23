import config from "../config/uzta-cloud.public.json" with { type: "json" };
import { createIdentification as createHandler } from "../supabase/functions/_shared/product-identification.ts";
// Compatibility for isolated Node tests and the unreleased local/API route.
export function createIdentification(options = {}) {
  return createHandler({ ...options, config, env: options.env ?? process.env });
}
