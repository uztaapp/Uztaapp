import { z } from "zod";
import config from "../../config/uzta-cloud.public.json";
import { cloudClient } from "./cloud-client";
import type { LocalStore } from "./local-model";
import type { SellerType } from "./sellers";
import type { SellApplicationInput } from "./sell-application";

export const producerStatusSchema = z.enum([
  "pending",
  "needs_info",
  "approved",
  "rejected",
  "suspended",
  "revoked",
]);

export type ProducerStatus = z.infer<typeof producerStatusSchema>;

export const accessSchema = z.object({
  approved: z.boolean(),
  admin: z.boolean(),
  status: producerStatusSchema.nullable(),
  seller_mode: z.enum(["professional", "private"]).nullable().optional(),
  application_id: z.string().nullable().optional(),
  reason: z.string().nullable().optional(),
  legacy: z.boolean().optional(),
  terms_version: z.string().nullable().optional(),
  accepted_at: z.string().nullable().optional(),
  shown_commission_bps: z.number().int().nullable().optional(),
  applicant_reply: z.string().nullable().optional(),
  applicant_replied_at: z.string().nullable().optional(),
});

export function canManageProducer(data: LocalStore, owned: string | null) {
  return config.producerApprovalsReady
    ? data.producerAccess?.approved === true
    : !!owned;
}

/**
 * Returns the server-enforced seller modality for an approved non-legacy account,
 * or null for legacy/unclassified accounts so existing stores are never forced to switch.
 */
export function lockedSellerMode(data: LocalStore): SellerType | null {
  const access = data.producerAccess;
  if (!access?.approved || access.legacy) return null;
  return access.seller_mode ?? null;
}

export const privateChecklistKeys = [
  "own_production",
  "genuine_surplus",
  "no_resale",
  "allowed_categories",
  "info_reviewed",
] as const;

export const professionalChecklistKeys = [
  "activity_verified",
  "own_or_declared_origin",
  "categories_coherent",
  "info_reviewed",
] as const;

export const legacyChecklistKeys = ["info_reviewed"] as const;

export function checklistKeysForMode(
  mode?: SellerType | null,
): readonly string[] {
  if (mode === "private") return privateChecklistKeys;
  if (mode === "professional") return professionalChecklistKeys;
  return legacyChecklistKeys;
}

export function isChecklistComplete(
  mode: SellerType | null | undefined,
  checks: Record<string, boolean>,
): boolean {
  return checklistKeysForMode(mode).every((key) => checks[key] === true);
}

export function emptyChecklist(
  mode?: SellerType | null,
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  for (const key of checklistKeysForMode(mode)) out[key] = false;
  return out;
}

export const applicationSchema = z.object({
  activity: z.string().trim().min(1).max(100),
  locality: z.string().trim().min(1).max(200),
  production: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(2000),
});

export const requestRow = z.object({
  id: z.uuid(),
  user_id: z.uuid(),
  applicant_name: z.string(),
  activity_name: z.string(),
  locality: z.string(),
  production_type: z.string(),
  description: z.string(),
  status: producerStatusSchema,
  created_at: z.string(),
  decided_at: z.string().nullable().optional(),
  reason: z.string(),
  legacy: z.boolean(),
  seller_mode: z.enum(["professional", "private"]).nullable().optional(),
  farm_name: z.string().nullable().optional(),
  contact_email: z.string().nullable().optional(),
  contact_phone: z.string().nullable().optional(),
  products_summary: z.string().nullable().optional(),
  surplus_justification: z.string().nullable().optional(),
  documentation_notes: z.string().nullable().optional(),
  website_url: z.string().nullable().optional(),
  terms_version: z.string().nullable().optional(),
  accepted_at: z.string().nullable().optional(),
  shown_commission_bps: z.number().int().nullable().optional(),
  accepted_declarations: z.record(z.string(), z.boolean()).nullable().optional(),
  applicant_reply: z.string().optional(),
  applicant_replied_at: z.string().nullable().optional(),
});
export type ProducerRequest = z.infer<typeof requestRow>;

export const applicationEventRow = z.object({
  id: z.string(),
  event_type: z.string(),
  from_status: z.string().nullable(),
  to_status: z.string(),
  actor_id: z.string().nullable().optional(),
  reason: z.string(),
  internal_note: z.string().optional(),
  checks: z.record(z.string(), z.boolean()).nullable().optional(),
  created_at: z.string(),
});
export type ApplicationEvent = z.infer<typeof applicationEventRow>;

export const myApplicationRow = z.object({
  id: z.uuid(),
  status: producerStatusSchema,
  seller_mode: z.enum(["professional", "private"]).nullable(),
  applicant_name: z.string(),
  farm_name: z.string().nullable().optional(),
  contact_email: z.string().nullable().optional(),
  contact_phone: z.string().nullable().optional(),
  locality: z.string(),
  activity_name: z.string(),
  production_type: z.string(),
  products_summary: z.string().nullable().optional(),
  description: z.string(),
  surplus_justification: z.string().nullable().optional(),
  documentation_notes: z.string().nullable().optional(),
  website_url: z.string().nullable().optional(),
  terms_version: z.string().nullable().optional(),
  accepted_at: z.string().nullable().optional(),
  shown_commission_bps: z.number().int().nullable().optional(),
  reason: z.string(),
  applicant_reply: z.string().optional(),
  applicant_replied_at: z.string().nullable().optional(),
  legacy: z.boolean(),
  created_at: z.string(),
  decided_at: z.string().nullable().optional(),
  events: z.array(applicationEventRow).default([]),
});
export type MySellerApplication = z.infer<typeof myApplicationRow>;

/**
 * Legacy transition fallback kept only until M1-M3 migrations are applied remotely.
 * Always called from the unified /vender form after modality & 7-declaration validation.
 */
export async function sendProducerRequest(
  value: z.infer<typeof applicationSchema>,
) {
  const v = applicationSchema.parse(value);
  const r = await cloudClient().rpc("uzta_request_producer", {
    p_activity: v.activity,
    p_locality: v.locality,
    p_type: v.production,
    p_description: v.description,
  });
  if (r.error) throw Error("No se pudo enviar la solicitud.");
}

export async function submitSellerApplicationV2(
  input: SellApplicationInput,
  termsVersion: string,
) {
  const r = await cloudClient().rpc("uzta_submit_seller_application", {
    p_mode: input.mode,
    p_full_name: input.fullName,
    p_farm_name: input.farmName,
    p_email: input.email,
    p_phone: input.phone,
    p_locality: input.municipality,
    p_activity: input.activity,
    p_products: input.products,
    p_description: input.description,
    p_surplus_justification: input.surplusJustification,
    p_documentation_notes: input.documentation,
    p_website_url: input.website,
    p_terms_version: termsVersion,
    p_accepted_declarations: input.acceptances,
  });
  if (r.error) throw Error("No se pudo enviar la solicitud.");
}

export type SellerReplyUpdates = {
  locality?: string;
  products_summary?: string;
  description?: string;
  surplus_justification?: string;
  documentation_notes?: string;
  website_url?: string;
  contact_email?: string;
  contact_phone?: string;
};

export async function replySellerApplication(
  id: string,
  reply: string,
  updates: SellerReplyUpdates = {},
) {
  z.uuid().parse(id);
  const cleanReply = reply.trim();
  if (!cleanReply) throw Error("Escribe una respuesta antes de enviarla.");
  const r = await cloudClient().rpc("uzta_reply_seller_application", {
    p_id: id,
    p_reply: cleanReply.slice(0, 1000),
    p_updates: updates,
  });
  if (r.error) throw Error("No se pudo enviar la respuesta.");
}

export async function loadMySellerApplication(): Promise<MySellerApplication | null> {
  if (!config.sellerApplicationsV2Ready) return null;
  const r = await cloudClient().rpc("uzta_get_my_seller_application");
  if (r.error) throw Error("No se pudo cargar tu solicitud.");
  if (!r.data) return null;
  return myApplicationRow.parse(r.data);
}

export async function loadProducerRequests() {
  const r = await cloudClient()
    .from("uzta_producer_applications")
    .select("*")
    .order("created_at", { ascending: false });
  if (r.error) throw Error("No se pudieron cargar las solicitudes.");
  return z.array(requestRow).parse(r.data);
}

export async function loadApplicationEvents(id: string) {
  z.uuid().parse(id);
  if (!config.sellerApplicationsV2Ready) return [];
  const r = await cloudClient().rpc("uzta_admin_application_events", {
    p_id: id,
  });
  if (r.error) throw Error("No se pudo cargar el historial.");
  return z.array(applicationEventRow).parse(r.data ?? []);
}

export async function countPendingProducerRequests() {
  const { count, error } = await cloudClient()
    .from("uzta_producer_applications")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error || count === null)
    throw Error("No se pudieron cargar las solicitudes.");
  return count;
}

export type ReviewAction =
  | "needs_info"
  | "approved"
  | "rejected"
  | "suspended"
  | "revoked";

export async function reviewProducerRequest(
  id: string,
  action: ReviewAction,
  reason: string,
  checks?: Record<string, boolean> | null,
  internalNote?: string,
) {
  z.uuid().parse(id);
  if (
    !config.sellerApplicationsV2Ready &&
    (action === "needs_info" || action === "suspended")
  ) {
    throw Error("Esta acción no está disponible todavía.");
  }
  const trimmedReason = reason.trim().slice(0, 500);
  if (
    ["needs_info", "rejected", "suspended", "revoked"].includes(action) &&
    !trimmedReason
  ) {
    throw Error("Debes indicar un motivo para esta acción.");
  }
  const params = config.sellerApplicationsV2Ready
    ? {
        p_id: id,
        p_action: action,
        p_reason: trimmedReason,
        p_checks: action === "approved" ? (checks ?? null) : null,
        p_internal_note: (internalNote ?? "").trim().slice(0, 2000),
      }
    : {
        p_id: id,
        p_action: action,
        p_reason: trimmedReason.slice(0, 300),
      };
  const r = await cloudClient().rpc("uzta_review_producer", params);
  if (r.error) throw Error("No se pudo actualizar la solicitud.");
}
