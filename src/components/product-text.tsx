import { capitalizeProductName } from "../lib/product-name";
import { useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { UZTA_ORIGIN } from "../lib/cloud-client";
import config from "../../config/uzta-cloud.public.json";
import { t, useLanguage } from "../lib/language";

const responseSchema = z.object({
  name: z.string(),
  description: z.string(),
  sourceName: z.string(),
  sourceDescription: z.string(),
});
type Translation = z.infer<typeof responseSchema>;
type ReadResult = { ok: true; value: Translation | null } | { ok: false };

const cache = new Map<string, Promise<ReadResult>>();
let active = 0;
const waiting: (() => void)[] = [];

async function requestTranslation(
  id: string,
  language: string,
): Promise<ReadResult> {
  if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
  else active++;
  try {
    // Public catalogue reads only fetch persisted, hash-matched translations; never triggers Gemini.
    const response = await fetch(
      `${UZTA_ORIGIN}/functions/v1/translate-product`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          Authorization: `Bearer ${config.publishableKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, language, action: "read" }),
        signal: AbortSignal.timeout(8_000),
        redirect: "error",
      },
    );
    if (!response.ok) return { ok: false };
    const payload: unknown = await response.json();
    if (payload === null) return { ok: true, value: null };
    const parsed = responseSchema.safeParse(payload);
    return parsed.success
      ? { ok: true, value: parsed.data }
      : { ok: true, value: null };
  } catch {
    return { ok: false };
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

export async function requestProductTranslationGeneration(
  id: string,
  language: "es" | "fr" | "en" | "eu",
): Promise<
  | { status: "ready"; translation: Translation }
  | { status: "in_progress" }
  | { status: "rate_limited"; retryAfterSeconds?: number }
  | { status: "error"; code: number }
> {
  if (!z.uuid().safeParse(id).success) return { status: "error", code: 400 };
  const { cloudClient } = await import("../lib/cloud-client");
  const { data, error } = await cloudClient().auth.getSession();
  if (error || !data.session?.access_token)
    return { status: "error", code: 401 };
  try {
    const response = await fetch(
      `${UZTA_ORIGIN}/functions/v1/translate-product`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          Authorization: `Bearer ${data.session.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, language, action: "generate" }),
        signal: AbortSignal.timeout(17_000),
        redirect: "error",
      },
    );
    if (response.status === 202) return { status: "in_progress" };
    if (response.status === 429) {
      const retry = Number(response.headers.get("Retry-After") ?? "60");
      return {
        status: "rate_limited",
        retryAfterSeconds:
          Number.isFinite(retry) && retry > 0 ? retry : undefined,
      };
    }
    if (!response.ok) return { status: "error", code: response.status };
    const parsed = responseSchema.safeParse(await response.json());
    if (!parsed.success) return { status: "error", code: 422 };
    const cacheKey = JSON.stringify([
      id,
      language,
      parsed.data.sourceName,
      parsed.data.sourceDescription,
    ]);
    cache.set(cacheKey, Promise.resolve({ ok: true, value: parsed.data }));
    return { status: "ready", translation: parsed.data };
  } catch {
    return { status: "error", code: 0 };
  }
}

export const PRODUCT_TRANSLATION_LANGUAGES = ["es", "fr", "en", "eu"] as const;

export async function generateProductTranslations(
  id: string,
  targetLanguages: readonly (typeof PRODUCT_TRANSLATION_LANGUAGES)[number][] = PRODUCT_TRANSLATION_LANGUAGES,
): Promise<void> {
  if (!z.uuid().safeParse(id).success) return;
  for (const language of targetLanguages) {
    try {
      const result = await requestProductTranslationGeneration(id, language);
      if (
        result.status === "rate_limited" ||
        (result.status === "error" &&
          (result.code === 401 ||
            result.code === 403 ||
            result.code === 404 ||
            result.code === 503))
      ) {
        return;
      }
    } catch {
      return;
    }
  }
}

type ProductTextProps = {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
};

function useProductTranslation({
  id,
  name,
  description = "",
  enabled,
}: ProductTextProps) {
  const language = useLanguage();
  const key = JSON.stringify([id, language, name, description]);
  const [translated, setTranslated] = useState<{
    key: string;
    value: Translation;
  } | null>(null);
  useEffect(() => {
    if (!enabled || !z.uuid().safeParse(id).success) return;
    let current = true;
    let pending = cache.get(key);
    if (!pending) {
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      pending = requestTranslation(id, language);
      cache.set(key, pending);
      void pending.then((result) => {
        if (!result.ok && cache.get(key) === pending) cache.delete(key);
      });
    }
    void pending.then((result) => {
      if (
        current &&
        result.ok &&
        result.value?.sourceName === name &&
        result.value.sourceDescription === description
      )
        setTranslated({ key, value: result.value });
    });
    return () => {
      current = false;
    };
  }, [enabled, key, id, language, name, description]);
  return {
    key,
    language,
    value: enabled && translated?.key === key ? translated.value : null,
  };
}

export function ProductName(
  props: ProductTextProps & {
    children?: (name: string, lang: string) => ReactNode;
  },
) {
  const { value, language } = useProductTranslation(props);
  const name = capitalizeProductName(value?.name ?? props.name, language);
  const lang = value ? language : "";
  return props.children ? (
    props.children(name, lang)
  ) : (
    <span lang={lang}>{name}</span>
  );
}

export function ProductText(
  props: ProductTextProps & {
    children?: (name: string, details: ReactNode) => ReactNode;
  },
) {
  const { name, description = "" } = props;
  const { key, value, language } = useProductTranslation(props);
  const [originalKey, setOriginalKey] = useState("");
  const changed =
    value && (value.name !== name || value.description !== description);
  const showTranslation = changed && originalKey !== key;
  const text = showTranslation ? value.description : description;
  const displayName = capitalizeProductName(
    showTranslation ? value.name : name,
    language,
  );
  const details = (
    <>
      <h3 lang={showTranslation ? language : ""}>{displayName}</h3>
      {text && <p lang={showTranslation ? language : ""}>{text}</p>}
      {changed && (
        <button
          type="button"
          className="text-button"
          onClick={() => setOriginalKey(showTranslation ? key : "")}
        >
          {t(showTranslation ? "Ver original" : "Ver traducción")}
        </button>
      )}
    </>
  );
  return props.children ? props.children(displayName, details) : details;
}
