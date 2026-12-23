import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { productPhotoSchema } from "./product-photo";
export const PHOTO_BUCKET = "uzta-product-photos";
export const COVER_BUCKET = "uzta-producer-covers";
type PhotoBucket = typeof PHOTO_BUCKET | typeof COVER_BUCKET;
const ORIGIN = "https://abgysktjctrxfkcejjwu.supabase.co";
const CACHE_PREFIX = "uzta-photo-links-v1:";
const CACHE_LIFETIME = 840_000; // Renew before the signed link's 900-second expiry.
const cachedLink = z.object({
  path: z.string(),
  url: z.string(),
  expires: z.number(),
});
type CachedLink = z.infer<typeof cachedLink>;
function readPhotoLinks(key: string, bucket: PhotoBucket): CachedLink[] {
  try {
    const now = Date.now();
    return z
      .array(cachedLink)
      .parse(JSON.parse(sessionStorage.getItem(key) ?? "[]"))
      .filter((entry) => {
        try {
          return (
            entry.expires > now &&
            entry.expires <= now + CACHE_LIFETIME &&
            new URL(signedPhotoUrl(entry.url, bucket)).pathname ===
              `/storage/v1/object/sign/${bucket}/${photoPath(entry.path)}`
          );
        } catch {
          return false;
        }
      })
      .slice(-200);
  } catch {
    return [];
  }
}
function savePhotoLinks(key: string, entries: CachedLink[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(entries.slice(-200)));
  } catch {
    /* Storage may be disabled; loading photos still works. */
  }
}
const uuid = z.uuid();
const pathSchema = z
  .string()
  .regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/i);
export function photoPath(path: string) {
  pathSchema.parse(path);
  const pieces = path.split("/");
  pieces.forEach((p, i) => uuid.parse(i === 3 ? p.slice(0, -5) : p));
  return path;
}
export function signedPhotoUrl(
  value: string,
  bucket: PhotoBucket = PHOTO_BUCKET,
) {
  const url = new URL(value);
  if (
    url.origin !== ORIGIN ||
    !url.pathname.startsWith(`/storage/v1/object/sign/${bucket}/`) ||
    url.username ||
    url.password ||
    url.hash ||
    !url.searchParams.get("token")
  )
    throw Error("La fotografía no pertenece al almacenamiento de UZTA.");
  photoPath(
    decodeURIComponent(
      url.pathname.slice(`/storage/v1/object/sign/${bucket}/`.length),
    ),
  );
  return url.href;
}
export async function uploadProductPhoto(
  api: SupabaseClient,
  userId: string,
  farmId: string,
  productId: string,
  dataUrl: string,
  bucket: PhotoBucket = PHOTO_BUCKET,
) {
  uuid.parse(userId);
  uuid.parse(farmId);
  uuid.parse(productId);
  const source = productPhotoSchema.parse(dataUrl);
  if (!source) throw Error("No se ha seleccionado una fotografía.");
  const bytes = Uint8Array.from(atob(source.split(",")[1]), (c) =>
    c.charCodeAt(0),
  );
  if (
    bytes.length > 500000 ||
    bytes.length < 12 ||
    String.fromCharCode(...bytes.slice(0, 4)) !== "RIFF" ||
    String.fromCharCode(...bytes.slice(8, 12)) !== "WEBP"
  )
    throw Error("La fotografía procesada no es un WebP válido.");
  const path = photoPath(
    `${userId}/${farmId}/${productId}/${crypto.randomUUID()}.webp`,
  );
  const result = await api.storage
    .from(bucket)
    .upload(path, new Blob([bytes], { type: "image/webp" }), {
      contentType: "image/webp",
      upsert: false,
      cacheControl: "3600",
    });
  if (result.error)
    throw Error(
      bucket === COVER_BUCKET
        ? "No se pudo subir la portada. La tienda todavía no se ha guardado."
        : "No se pudo subir la fotografía. El producto todavía no se ha guardado.",
    );
  return path;
}
export async function loadProductPhotos(
  api: SupabaseClient,
  paths: string[],
  bucket: PhotoBucket = PHOTO_BUCKET,
  cacheScope?: string,
) {
  const unique = [...new Set(paths)].filter((path) => {
    try {
      photoPath(path);
      return true;
    } catch {
      return false;
    }
  });
  const result = new Map<string, string>();
  if (!unique.length) return result;
  // Short-lived, viewer-scoped session reuse keeps browser image-cache URLs stable.
  // No signed links are persisted in the database, localStorage or shared links.
  const key = cacheScope ? `${CACHE_PREFIX}${bucket}:${cacheScope}` : undefined;
  const cached = key ? readPhotoLinks(key, bucket) : [];
  for (const entry of cached)
    if (unique.includes(entry.path)) result.set(entry.path, entry.url);
  const missing = unique.filter((path) => !result.has(path));
  if (!missing.length) return result;
  const expires = Date.now() + CACHE_LIFETIME;
  try {
    const response = await api.storage
      .from(bucket)
      .createSignedUrls(missing, 900);
    if (response.error) return result;
    for (const row of response.data ?? []) {
      if (
        row.error ||
        !row.path ||
        !row.signedUrl ||
        !missing.includes(row.path)
      )
        continue;
      try {
        const url = signedPhotoUrl(row.signedUrl, bucket);
        if (
          new URL(url).pathname !==
          `/storage/v1/object/sign/${bucket}/${row.path}`
        )
          continue;
        result.set(row.path, url);
      } catch {
        /* Keep a neutral placeholder for an invalid response. */
      }
    }
    if (key)
      savePhotoLinks(key, [
        ...cached.filter((entry) => !missing.includes(entry.path)),
        ...missing.flatMap((path) => {
          const url = result.get(path);
          return url ? [{ path, url, expires }] : [];
        }),
      ]);
    return result;
  } catch {
    return result;
  }
}

export async function renewSignedPhoto(source: string) {
  let timer: number | undefined;
  try {
    const bucket = new URL(source).pathname.startsWith(
      `/storage/v1/object/sign/${COVER_BUCKET}/`,
    )
      ? COVER_BUCKET
      : PHOTO_BUCKET;
    const validated = new URL(signedPhotoUrl(source, bucket));
    try {
      for (const key of Object.keys(sessionStorage)) {
        if (!key.startsWith(CACHE_PREFIX)) continue;
        const entries = z
          .array(cachedLink)
          .parse(JSON.parse(sessionStorage.getItem(key) ?? "[]"));
        savePhotoLinks(
          key,
          entries.filter((entry) => entry.url !== source),
        );
      }
    } catch {
      /* Renewal works even when session storage is unavailable. */
    }
    const path = decodeURIComponent(
      validated.pathname.slice(`/storage/v1/object/sign/${bucket}/`.length),
    );
    const refresh = async () => {
      const { cloudClient } = await import("./cloud-client");
      const signed = (
        await loadProductPhotos(cloudClient(), [path], bucket)
      ).get(path);
      return signed &&
        new URL(signed).pathname === validated.pathname &&
        signed !== validated.href
        ? signed
        : undefined;
    };
    return await Promise.race([
      refresh(),
      new Promise<undefined>((resolve) => {
        timer = window.setTimeout(resolve, 5000);
      }),
    ]);
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timer);
  }
}
