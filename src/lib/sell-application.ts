import { z } from "zod";
import type { SellerType } from "./sellers";

export const SELLER_TERMS_VERSION = "draft-2026-12-26";

export const PLANNED_COMMISSION_PERCENT: Record<SellerType, number> = {
  professional: 3,
  private: 5,
};

export function isSafeHttpUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const acceptanceKeys = [
  "truthful",
  "meetsRequirements",
  "productResponsibility",
  "legalCompliance",
  "understandsPlatform",
  "acceptsCommission",
  "understandsHandling",
] as const;

export type AcceptanceKey = (typeof acceptanceKeys)[number];

export type SellAcceptanceState = Record<AcceptanceKey, boolean>;

export function emptyAcceptances(): SellAcceptanceState {
  return {
    truthful: false,
    meetsRequirements: false,
    productResponsibility: false,
    legalCompliance: false,
    understandsPlatform: false,
    acceptsCommission: false,
    understandsHandling: false,
  };
}

const acceptTrue = z.literal(true);

export const sellApplicationSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    farmName: z.string().trim().max(100),
    email: z.string().trim().email().max(200),
    phone: z
      .string()
      .trim()
      .min(6)
      .max(30)
      .regex(/^[+0-9()\s.-]+$/),
    municipality: z.string().trim().min(2).max(200),
    mode: z.enum(["professional", "private"]),
    activity: z.string().trim().min(2).max(100),
    products: z.string().trim().min(2).max(400),
    description: z.string().trim().min(10).max(1200),
    surplusJustification: z.string().trim().max(600),
    website: z.string().trim().max(250).refine(isSafeHttpUrl),
    documentation: z.string().trim().min(5).max(500),
    acceptances: z.object({
      truthful: acceptTrue,
      meetsRequirements: acceptTrue,
      productResponsibility: acceptTrue,
      legalCompliance: acceptTrue,
      understandsPlatform: acceptTrue,
      acceptsCommission: acceptTrue,
      understandsHandling: acceptTrue,
    }),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "professional" && data.farmName.length < 2) {
      ctx.addIssue({
        code: "custom",
        path: ["farmName"],
        message: "farmName",
      });
    }
    if (data.mode === "private" && data.surplusJustification.length < 10) {
      ctx.addIssue({
        code: "custom",
        path: ["surplusJustification"],
        message: "surplusJustification",
      });
    }
  });

export type SellApplicationInput = z.infer<typeof sellApplicationSchema>;

/**
 * Formats a validated application into the 4 text arguments accepted by the
 * existing `public.uzta_request_producer` RPC without altering Supabase.
 * Phone and email are intentionally omitted from free-text `description` until
 * dedicated restricted columns are approved in a future migration.
 */
export function buildLegacyProducerPayload(
  input: SellApplicationInput,
  acceptedAtIso: string,
  version: string = SELLER_TERMS_VERSION,
) {
  const modeLabel =
    input.mode === "professional" ? "Profesional" : "Particular";
  const rate = PLANNED_COMMISSION_PERCENT[input.mode];
  const activity = (
    input.mode === "professional" ? input.farmName : input.fullName
  )
    .trim()
    .slice(0, 100);
  const locality = input.municipality.trim().slice(0, 200);
  const production = `${modeLabel} · ${input.activity.trim()}`.slice(0, 100);

  const stamp = `Aceptación: ${version} · ${acceptedAtIso} · ${rate} % previsto`;
  const lines = [
    `Solicitante: ${input.fullName}`,
    `Modalidad: ${modeLabel} (${rate} % previsto)`,
    `Productos: ${input.products}`,
    `Descripción: ${input.description}`,
  ];
  if (input.mode === "private" && input.surplusJustification) {
    lines.push(`Excedente propio: ${input.surplusJustification}`);
  }
  lines.push(`Documentación indicada: ${input.documentation}`);
  if (input.website) {
    lines.push(`Web/redes: ${input.website}`);
  }
  const budget = 2000 - stamp.length - 2;
  const body = lines.join("\n").slice(0, Math.max(0, budget)).trimEnd();
  const description = `${body}\n\n${stamp}`.slice(0, 2000);

  return { activity, locality, production, description };
}
