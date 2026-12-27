import { z } from "zod";
import { cloudClient } from "./cloud-client";

export const adminSections = [
  "resumen",
  "productores",
  "solicitudes",
  "actividad",
] as const;
export type AdminSection = (typeof adminSections)[number];

export function parseAdminSection(value: unknown): AdminSection {
  if (
    value === "productores" ||
    value === "solicitudes" ||
    value === "actividad"
  ) {
    return value;
  }
  return "resumen";
}

const unavailableSchema = z.object({
  available: z.literal(false),
  reason: z.string(),
});

const applicationsSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    pending: z.coerce.number().int().nonnegative(),
    needs_info: z.coerce.number().int().nonnegative(),
    schema_v2_present: z.boolean(),
  }),
  unavailableSchema,
]);

const activeCountsSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    active: z.coerce.number().int().nonnegative(),
    inactive: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const ordersSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    pending: z.coerce.number().int().nonnegative(),
    completed: z.coerce.number().int().nonnegative(),
    cancelled: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const stockOverflowSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    unresolved: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const aiFeatureSchema = z.object({
  feature: z.string(),
  used: z.coerce.number().int().nonnegative(),
  daily_limit: z.coerce.number().int().positive(),
});

const aiUsageSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    usage_day: z.string(),
    features: z.array(aiFeatureSchema),
  }),
  unavailableSchema,
]);

export const adminOverviewSchema = z.object({
  generated_at: z.string(),
  applications: applicationsSchema,
  producers: activeCountsSchema,
  products: activeCountsSchema,
  orders: ordersSchema,
  stock_overflow: stockOverflowSchema,
  ai_usage: aiUsageSchema,
  markets: unavailableSchema,
  audit_total: z.coerce.number().int().nonnegative(),
});

export type AdminOverview = z.infer<typeof adminOverviewSchema>;

export const adminAuditItemSchema = z.object({
  id: z.string().uuid(),
  actor_id: z.string().uuid(),
  action: z.string(),
  target_table: z.string(),
  target_id: z.string(),
  before_state: z.record(z.string(), z.unknown()).nullable(),
  after_state: z.record(z.string(), z.unknown()).nullable(),
  reason: z.string(),
  created_at: z.string(),
});

export type AdminAuditItem = z.infer<typeof adminAuditItemSchema>;

export const adminAuditPageSchema = z.object({
  items: z.array(adminAuditItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
});

export type AdminAuditPage = z.infer<typeof adminAuditPageSchema>;

export type AdminAuditFilters = {
  action?: string;
  targetTable?: string;
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
};

export const adminProducerItemSchema = z.object({
  id: z.string().uuid(),
  owner_id: z.string().uuid(),
  name: z.string(),
  location: z.string(),
  ecological: z.boolean(),
  active: z.boolean(),
  seller_type: z.enum(["professional", "private"]).nullable(),
  created_at: z.string(),
  has_application: z.boolean(),
  application_status: z.string().nullable(),
  is_legacy: z.boolean(),
  products_active: z.coerce.number().int().nonnegative(),
  products_total: z.coerce.number().int().nonnegative(),
  orders_pending: z.coerce.number().int().nonnegative(),
  orders_total: z.coerce.number().int().nonnegative(),
});

export type AdminProducerItem = z.infer<typeof adminProducerItemSchema>;

export const adminProducerPageSchema = z.object({
  items: z.array(adminProducerItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
});

export type AdminProducerPage = z.infer<typeof adminProducerPageSchema>;

export const adminProducerDetailSchema = z.object({
  id: z.string().uuid(),
  owner_id: z.string().uuid(),
  name: z.string(),
  location: z.string(),
  description: z.string(),
  ecological: z.boolean(),
  active: z.boolean(),
  seller_type: z.enum(["professional", "private"]).nullable(),
  eusko_notes: z.boolean(),
  eusko_digital: z.boolean(),
  created_at: z.string(),
  application: z
    .object({
      id: z.string().uuid(),
      status: z.string(),
      legacy: z.boolean(),
      decided_at: z.string().nullable(),
      reason: z.string(),
    })
    .nullable(),
  products: z.object({
    active: z.coerce.number().int().nonnegative(),
    inactive: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  orders: z.object({
    pending: z.coerce.number().int().nonnegative(),
    completed: z.coerce.number().int().nonnegative(),
    cancelled: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  slots: z.object({
    active_manual_upcoming: z.coerce.number().int().nonnegative(),
    active_generated_upcoming: z.coerce.number().int().nonnegative(),
    generated_slots_supported: z.boolean(),
  }),
});

export type AdminProducerDetail = z.infer<typeof adminProducerDetailSchema>;

export const adminSetProducerActiveResultSchema = z.object({
  id: z.string().uuid(),
  previous_active: z.boolean(),
  active: z.boolean(),
  audit_id: z.string().uuid(),
  pending_orders_untouched: z.coerce.number().int().nonnegative(),
});

export type AdminSetProducerActiveResult = z.infer<
  typeof adminSetProducerActiveResultSchema
>;

export type AdminProducerFilters = {
  query?: string;
  active?: boolean | null;
  limit?: number;
  offset?: number;
};

export type AdminRpcErrorKind =
  | "denied"
  | "missing_rpc"
  | "invalid_filter"
  | "not_found"
  | "network";

export class AdminRpcError extends Error {
  readonly kind: AdminRpcErrorKind;
  constructor(kind: AdminRpcErrorKind, message: string) {
    super(message);
    this.name = "AdminRpcError";
    this.kind = kind;
  }
}

function classifyError(error: { code?: string; message?: string } | null) {
  const code = error?.code ?? "";
  const msg = (error?.message ?? "").toLowerCase();
  if (code === "42501" || msg.includes("admin required")) {
    return new AdminRpcError("denied", "No tienes permisos de administración.");
  }
  if (code === "P0002" || msg.includes("not found")) {
    return new AdminRpcError("not_found", "El registro solicitado no existe.");
  }
  if (
    code === "PGRST202" ||
    code === "42883" ||
    msg.includes("could not find the function") ||
    msg.includes("does not exist")
  ) {
    return new AdminRpcError(
      "missing_rpc",
      "La migración del panel de administración aún no está aplicada en esta base de datos.",
    );
  }
  if (code === "22023") {
    return new AdminRpcError(
      "invalid_filter",
      "Revisa los datos, filtros o la paginación indicados.",
    );
  }
  return new AdminRpcError(
    "network",
    "No se pudieron cargar los datos de administración.",
  );
}

/**
 * Verifies admin membership directly against PostgreSQL.
 * Never relies on cached client flags alone.
 */
export async function verifyAdminAccess(): Promise<boolean> {
  const { data, error } = await cloudClient().rpc("uzta_commission_access");
  if (error || typeof data !== "boolean") return false;
  return data;
}

export async function fetchAdminOverview(): Promise<AdminOverview> {
  const { data, error } = await cloudClient().rpc("uzta_admin_overview");
  if (error) throw classifyError(error);
  return adminOverviewSchema.parse(data);
}

export async function fetchAdminAuditLog(
  filters: AdminAuditFilters = {},
): Promise<AdminAuditPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const fromIso = filters.from ? `${filters.from}T00:00:00Z` : null;
  const toIso = filters.to
    ? new Date(Date.parse(`${filters.to}T00:00:00Z`) + 86_400_000).toISOString()
    : null;

  if (fromIso && toIso && fromIso >= toIso) {
    throw new AdminRpcError(
      "invalid_filter",
      "La fecha inicial no puede ser posterior a la final.",
    );
  }

  const { data, error } = await cloudClient().rpc("uzta_admin_list_audit_log", {
    p_action: filters.action?.trim() || null,
    p_target_table: filters.targetTable?.trim() || null,
    p_from: fromIso,
    p_to: toIso,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminAuditPageSchema.parse(data);
}

export async function fetchAdminProducers(
  filters: AdminProducerFilters = {},
): Promise<AdminProducerPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_producers", {
    p_query: filters.query?.trim() || null,
    p_active:
      filters.active === true
        ? true
        : filters.active === false
          ? false
          : null,
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminProducerPageSchema.parse(data);
}

export async function fetchAdminProducerDetail(
  producerId: string,
): Promise<AdminProducerDetail> {
  z.string().uuid().parse(producerId);
  const { data, error } = await cloudClient().rpc("uzta_admin_get_producer", {
    p_producer_id: producerId,
  });
  if (error) throw classifyError(error);
  return adminProducerDetailSchema.parse(data);
}

export async function setAdminProducerActive(
  producerId: string,
  active: boolean,
  reason: string,
): Promise<AdminSetProducerActiveResult> {
  z.string().uuid().parse(producerId);
  const cleanReason = reason.trim();
  if (cleanReason.length < 1 || cleanReason.length > 500) {
    throw new AdminRpcError(
      "invalid_filter",
      "Indica un motivo de entre 1 y 500 caracteres.",
    );
  }
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_set_producer_active",
    {
      p_producer_id: producerId,
      p_active: active,
      p_reason: cleanReason,
    },
  );
  if (error) throw classifyError(error);
  return adminSetProducerActiveResultSchema.parse(data);
}

export function formatShortId(id: string): string {
  return id.length > 13 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id;
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
