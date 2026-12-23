import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";

// Reproducible single-file artifact for Supabase's browser editor; no secret reads.
const packages = JSON.parse(
  await readFile(new URL("../package.json", import.meta.url), "utf8"),
);
const shared = await readFile(
  new URL(
    "../supabase/functions/_shared/product-identification.ts",
    import.meta.url,
  ),
  "utf8",
);
const entry = await readFile(
  new URL("../supabase/functions/identify-product/index.ts", import.meta.url),
  "utf8",
);
const source =
  shared
    .replace(
      'from "@google/genai"',
      `from "npm:@google/genai@${packages.dependencies["@google/genai"]}"`,
    )
    .replace('from "zod"', `from "npm:zod@${packages.dependencies.zod}"`) +
  "\n" +
  entry.replace(
    'import { createIdentification } from "../_shared/product-identification.ts";',
    "",
  );
const target = resolve(process.argv[2] ?? ".local/edge-review");
await mkdir(target, { recursive: true });
await writeFile(join(target, "index.ts"), source);
console.log(
  JSON.stringify({
    file: join(target, "index.ts"),
    sha256: createHash("sha256").update(source).digest("hex"),
  }),
);
