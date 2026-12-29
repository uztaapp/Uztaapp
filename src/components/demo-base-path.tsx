import { createContext, useContext } from "react";

export type AppBasePath = "" | "/demo";

export const BasePathContext = createContext<AppBasePath>("");

export function useBasePath(): AppBasePath {
  return useContext(BasePathContext);
}

const BUYER_ROUTES = new Set([
  "/",
  "/explorar",
  "/productor",
  "/cesta",
  "/pedidos",
  "/perfil",
]);

/**
 * Prefixes buyer routes with the active base path ("/demo" inside the sandbox,
 * "" in the real app). Leaves admin, legal and external paths untouched.
 */
export function withBasePath(path: string, basePath: AppBasePath): string {
  if (!basePath) return path;
  if (path === "/") return basePath;
  if (BUYER_ROUTES.has(path)) return `${basePath}${path}`;
  return path;
}

/**
 * Strips the "/demo" prefix so active navigation and header rules can reuse
 * the same canonical route names as the real app.
 */
export function stripBasePath(pathname: string): string {
  if (pathname === "/demo") return "/";
  if (pathname.startsWith("/demo/")) return pathname.slice("/demo".length);
  return pathname;
}

export function useScopedPath() {
  const basePath = useBasePath();
  return (path: string) => withBasePath(path, basePath);
}
