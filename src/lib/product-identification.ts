import { capitalizeProductName } from "./product-name";
import { z } from "zod";
import { categories } from "./local-model";
import { cloudClient } from "./cloud-client";
import { currentLanguage } from "./language";

export const suggestionSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  category: z.enum(categories),
  description: z
    .string()
    .trim()
    .max(160)
    .refine((text) => !/[\p{Cc}]/u.test(text))
    .nullable()
    .optional(),
  unit: z.enum(["kg", "docena", "unidad"]).nullable().optional(),
  confidence: z.number().min(0.65).max(1),
});

export type ProductSuggestion = z.infer<typeof suggestionSchema>;

export type ProductIdentificationErrorKind =
  | "auth"
  | "unconfigured"
  | "uncertain"
  | "empty"
  | "invalid"
  | "network"
  | "timeout"
  | "rate_limit"
  | "service";

export class ProductIdentificationError extends Error {
  readonly kind: ProductIdentificationErrorKind;
  readonly status?: number;

  constructor(
    kind: ProductIdentificationErrorKind,
    message: string,
    status?: number,
  ) {
    super(message);
    this.name = "ProductIdentificationError";
    this.kind = kind;
    this.status = status;
  }
}

export const IDENTIFICATION_MESSAGES = {
  auth: "Inicia sesión como productor para usar la IA.",
  unconfigured:
    "La IA de Google todavía no está configurada. Puedes completar el producto manualmente.",
  uncertain:
    "No se reconoce un único producto con suficiente claridad. Prueba otra foto o completa los datos manualmente.",
  empty:
    "La IA no devolvió sugerencias para esta foto. Puedes reintentar o completar el producto manualmente.",
  invalid:
    "La respuesta de la IA llegó incompleta o no válida. Puedes reintentar o completar el producto manualmente.",
  network:
    "Sin conexión con el servicio de IA. Revisa tu red, reintenta o completa el producto manualmente.",
  timeout:
    "El análisis tardó demasiado. Puedes reintentar o completar el producto manualmente.",
  rate_limit:
    "Se hicieron demasiados análisis seguidos. Espera un minuto y reintenta o completa el producto manualmente.",
  service:
    "El servicio de análisis no respondió correctamente. Puedes reintentar o completar el producto manualmente.",
  fallback:
    "No se pudo analizar la foto. Puedes reintentar o completar el producto manualmente.",
} as const;

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  return name === "AbortError" || name === "TimeoutError";
}

function isNetworkError(error: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false)
    return true;
  if (!error || typeof error !== "object") return false;
  const name = "name" in error ? String(error.name) : "";
  if (name === "FunctionsFetchError" || name === "TypeError") return true;
  const message = "message" in error ? String(error.message).toLowerCase() : "";
  return (
    message.includes("failed to fetch") ||
    message.includes("networkerror") ||
    message.includes("network request failed") ||
    message.includes("fetch failed")
  );
}

function isEmptyPayload(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim().length === 0;
  if (
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).length === 0
  )
    return true;
  return false;
}

function responseStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object" || !("context" in error))
    return undefined;
  return error.context instanceof Response ? error.context.status : undefined;
}

export async function identifyProduct(
  photo: string,
  farmId: string,
  signal: AbortSignal,
): Promise<ProductSuggestion> {
  if (signal.aborted) {
    throw new ProductIdentificationError(
      "timeout",
      IDENTIFICATION_MESSAGES.timeout,
    );
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new ProductIdentificationError(
      "network",
      IDENTIFICATION_MESSAGES.network,
    );
  }

  const { data, error } = await cloudClient().auth.getSession();
  if (error || !data.session) {
    throw new ProductIdentificationError("auth", IDENTIFICATION_MESSAGES.auth);
  }

  let result: unknown;
  let invocationError: unknown;
  try {
    const response = await cloudClient().functions.invoke("identify-product", {
      signal,
      headers: {
        Authorization: `Bearer ${data.session.access_token}`,
      },
      body: { photo, farmId, language: currentLanguage() },
    });
    result = response.data;
    invocationError = response.error;
  } catch (thrown) {
    if (signal.aborted || isAbortError(thrown)) {
      throw new ProductIdentificationError(
        "timeout",
        IDENTIFICATION_MESSAGES.timeout,
      );
    }
    if (isNetworkError(thrown)) {
      throw new ProductIdentificationError(
        "network",
        IDENTIFICATION_MESSAGES.network,
      );
    }
    throw new ProductIdentificationError(
      "service",
      IDENTIFICATION_MESSAGES.service,
    );
  }

  if (invocationError) {
    const status = responseStatus(invocationError);
    if (signal.aborted || isAbortError(invocationError)) {
      throw new ProductIdentificationError(
        "timeout",
        IDENTIFICATION_MESSAGES.timeout,
        status,
      );
    }
    if (status === 401) {
      throw new ProductIdentificationError(
        "auth",
        IDENTIFICATION_MESSAGES.auth,
        status,
      );
    }
    if (status === 408 || status === 504) {
      throw new ProductIdentificationError(
        "timeout",
        IDENTIFICATION_MESSAGES.timeout,
        status,
      );
    }
    if (status === 429) {
      throw new ProductIdentificationError(
        "rate_limit",
        IDENTIFICATION_MESSAGES.rate_limit,
        status,
      );
    }
    if (status === 503) {
      throw new ProductIdentificationError(
        "unconfigured",
        IDENTIFICATION_MESSAGES.unconfigured,
        status,
      );
    }
    if (status === 422) {
      throw new ProductIdentificationError(
        "uncertain",
        IDENTIFICATION_MESSAGES.uncertain,
        status,
      );
    }
    if (status === undefined && isNetworkError(invocationError)) {
      throw new ProductIdentificationError(
        "network",
        IDENTIFICATION_MESSAGES.network,
      );
    }
    throw new ProductIdentificationError(
      "service",
      IDENTIFICATION_MESSAGES.service,
      status,
    );
  }

  if (isEmptyPayload(result)) {
    throw new ProductIdentificationError(
      "empty",
      IDENTIFICATION_MESSAGES.empty,
    );
  }

  const parsed = suggestionSchema.safeParse(result);
  if (!parsed.success) {
    throw new ProductIdentificationError(
      "invalid",
      IDENTIFICATION_MESSAGES.invalid,
    );
  }

  return {
    ...parsed.data,
    ...(parsed.data.description !== undefined
      ? {
          description: parsed.data.description
            ? parsed.data.description
            : null,
        }
      : {}),
    name: capitalizeProductName(parsed.data.name, currentLanguage()),
  };
}
