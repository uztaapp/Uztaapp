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
const cache = new Map<string, Promise<Translation | null>>();
let active = 0;
const waiting: (() => void)[] = [];

async function requestTranslation(id: string, language: string) {
  if (active >= 3) await new Promise<void>((resolve) => waiting.push(resolve));
  else active++;
  try {
    // This endpoint translates the public catalogue, including for signed-in visitors.
    const response = await fetch(
      `${UZTA_ORIGIN}/functions/v1/translate-product`,
      {
        method: "POST",
        headers: {
          apikey: config.publishableKey,
          Authorization: `Bearer ${config.publishableKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ id, language }),
        signal: AbortSignal.timeout(17_000),
        redirect: "error",
      },
    );
    if (!response.ok) return null;
    const parsed = responseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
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
      void pending.then((value) => {
        if (!value && cache.get(key) === pending) cache.delete(key);
      });
    }
    void pending.then((value) => {
      if (
        current &&
        value?.sourceName === name &&
        value.sourceDescription === description
      )
        setTranslated({ key, value });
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
