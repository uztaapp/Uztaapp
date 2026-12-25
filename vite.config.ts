import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { Readable } from "node:stream";
import { createIdentification } from "./server/product-identification.mjs";
export default defineConfig({
  plugins: [
    {
      name: "uzta-text-scale-css",
      enforce: "pre",
      transform(code, id) {
        const cleanId = id.split("?")[0].replaceAll("\\", "/");
        if (
          !cleanId.includes("/src/") ||
          !cleanId.endsWith(".css") ||
          cleanId.endsWith("/src/fonts.css")
        ) {
          return null;
        }
        const transformed = code.replace(
          /(\/\*[\s\S]*?\*\/)|((?:^|[;{\s])(font-size|font)\s*:\s*([^;{}]+))/g,
          (match, comment, decl, prop, value) => {
            if (comment || !decl || value.includes("--uzta-text-scale")) {
              return match;
            }
            const scaled = value.replace(
              /(?<![\w-])(\d+(?:\.\d+)?)px\b/g,
              (px: string, num: string) =>
                Number(num) === 0
                  ? px
                  : `calc(${px} * var(--uzta-text-scale, 1))`,
            );
            if (scaled === value) return match;
            return decl.slice(0, decl.length - value.length) + scaled;
          },
        );
        return transformed === code ? null : { code: transformed, map: null };
      },
    },
    react(),
    tailwindcss(),
    {
      name: "uzta-product-identification",
      configureServer(server) {
        const identify = createIdentification();
        server.middlewares.use(async (req, res, next) => {
          if (req.url?.split("?")[0] !== "/api/identify-product") return next();
          try {
            const headers = new Headers();
            for (const [key, value] of Object.entries(req.headers)) {
              if (value !== undefined)
                headers.set(
                  key,
                  Array.isArray(value) ? value.join(", ") : value,
                );
            }
            const response = await identify(
              new Request("http://127.0.0.1:5178/api/identify-product", {
                method: req.method,
                headers,
                ...(req.method !== "GET" && req.method !== "HEAD"
                  ? {
                      body: Readable.toWeb(req) as ReadableStream<Uint8Array>,
                      duplex: "half",
                    }
                  : {}),
              }),
            );
            res.statusCode = response.status;
            response.headers.forEach((value, key) => res.setHeader(key, value));
            res.end(Buffer.from(await response.arrayBuffer()));
          } catch {
            res.statusCode = 502;
            res.setHeader("Cache-Control", "no-store");
            res.end('{"error":"provider"}');
          }
        });
      },
    },
  ],
  define: {
    "import.meta.env.UZTA_MARKET_CATALOG_REVIEW": JSON.stringify(
      process.env.VERCEL_ENV === "preview",
    ),
  },
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  server: {
    host: "0.0.0.0",
    port: 3000,
    hmr: process.env.DISABLE_HMR !== "true",
    watch: process.env.DISABLE_HMR === "true" ? null : {},
  },
  envDir: "./config/offline",
});
