import { z } from "zod";
import config from "../../config/uzta-cloud.public.json";
import { cloudClient } from "./cloud-client";

export const adminSections = [
  "inicio",
  "productores",
  "solicitudes",
  "productos",
  "pedidos",
  "recogidas",
  "clientes",
  "finanzas",
  "informes",
  "resenas",
  "incidencias",
  "configuracion",
  "actividad",
  "auditoria",
] as const;
export type AdminSection = (typeof adminSections)[number];

export function parseAdminSection(value: unknown): AdminSection {
  if (
    value === "productores" ||
    value === "solicitudes" ||
    value === "productos" ||
    value === "pedidos" ||
    value === "recogidas" ||
    value === "clientes" ||
    value === "finanzas" ||
    value === "informes" ||
    value === "resenas" ||
    value === "incidencias" ||
    value === "configuracion" ||
    value === "actividad" ||
    value === "auditoria"
  ) {
    return value;
  }
  if (value === "reports") {
    return "informes";
  }
  if (value === "resumen" || value === "inicio") {
    return "inicio";
  }
  return "inicio";
}

export const dashboardPeriods = [7, 30, 90] as const;
export type DashboardPeriodDays = (typeof dashboardPeriods)[number];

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

const dashboardProducersSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    active: z.coerce.number().int().nonnegative(),
    inactive: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const dashboardApplicationsSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    pending: z.coerce.number().int().nonnegative(),
    needs_info: z.coerce.number().int().nonnegative(),
    oldest_pending_at: z.string().nullable(),
    schema_v2_present: z.boolean(),
  }),
  unavailableSchema,
]);

const dashboardProductsSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    active: z.coerce.number().int().nonnegative(),
    inactive: z.coerce.number().int().nonnegative(),
    available_in_stock: z.coerce.number().int().nonnegative(),
    upcoming: z.coerce.number().int().nonnegative(),
    sold_out: z.coerce.number().int().nonnegative(),
    sold_out_active: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const dashboardOrdersSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    pending_all: z.coerce.number().int().nonnegative(),
    completed_all: z.coerce.number().int().nonnegative(),
    cancelled_all: z.coerce.number().int().nonnegative(),
    total_all: z.coerce.number().int().nonnegative(),
    pending_period: z.coerce.number().int().nonnegative(),
    completed_period: z.coerce.number().int().nonnegative(),
    cancelled_period: z.coerce.number().int().nonnegative(),
    total_period: z.coerce.number().int().nonnegative(),
    pickups_today: z.coerce.number().int().nonnegative(),
    pickups_next_7d: z.coerce.number().int().nonnegative(),
    overdue_pending: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const dashboardRevenueSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    source: z.string(),
    gross_cents_period: z.coerce.number().int().nonnegative(),
    gross_cents_all: z.coerce.number().int().nonnegative(),
    commission_cents_period: z.coerce.number().int().nonnegative(),
    commission_cents_all: z.coerce.number().int().nonnegative(),
    sales_count_period: z.coerce.number().int().nonnegative(),
    sales_count_all: z.coerce.number().int().nonnegative(),
    voided_count_period: z.coerce.number().int().nonnegative(),
    rate_bps: z.coerce.number().int().nonnegative().nullable(),
    commercial_reviewed: z.boolean(),
  }),
  unavailableSchema,
]);

const dashboardReviewsSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    low_recent_count: z.coerce.number().int().nonnegative(),
    avg_rating_period: z.coerce.number().nullable(),
    total_all: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const dashboardOverflowSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    unresolved: z.coerce.number().int().nonnegative(),
    unresolved_units: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  unavailableSchema,
]);

const dashboardSeriesPointSchema = z.object({
  day: z.string(),
  orders_pending: z.coerce.number().int().nonnegative(),
  orders_completed: z.coerce.number().int().nonnegative(),
  orders_cancelled: z.coerce.number().int().nonnegative(),
  orders_total: z.coerce.number().int().nonnegative(),
  gross_cents: z.coerce.number().int().nonnegative(),
});

export type DashboardSeriesPoint = z.infer<typeof dashboardSeriesPointSchema>;

const dashboardActivitySchema = z.object({
  kind: z.enum([
    "order_created",
    "order_completed",
    "order_cancelled",
    "producer_joined",
    "product_added",
    "review_posted",
  ]),
  entity_id: z.string(),
  title: z.string(),
  subtitle: z.string(),
  amount_cents: z.coerce.number().int().nonnegative().nullable(),
  rating: z.coerce.number().int().min(1).max(5).nullable(),
  status: z.string(),
  occurred_at: z.string(),
});

export type DashboardActivityItem = z.infer<typeof dashboardActivitySchema>;

export const adminDashboardSchema = z.object({
  generated_at: z.string(),
  period_days: z.union([z.literal(7), z.literal(30), z.literal(90)]),
  period_start: z.string(),
  period_end: z.string(),
  examples: z.object({
    included: z.boolean(),
    detected_producers: z.coerce.number().int().nonnegative(),
    detected_products: z.coerce.number().int().nonnegative(),
    detected_orders: z.coerce.number().int().nonnegative(),
  }),
  producers: dashboardProducersSchema,
  applications: dashboardApplicationsSchema,
  products: dashboardProductsSchema,
  orders: dashboardOrdersSchema,
  revenue: dashboardRevenueSchema,
  reviews: dashboardReviewsSchema,
  stock_overflow: dashboardOverflowSchema,
  attention: z.object({
    pending_applications: z.object({
      count: z.coerce.number().int().nonnegative(),
      oldest_at: z.string().nullable(),
    }),
    overdue_pickups: z.object({
      count: z.coerce.number().int().nonnegative(),
      items: z.array(
        z.object({
          id: z.string(),
          producer_id: z.string(),
          producer_name: z.string(),
          pickup_ends_at: z.string(),
          total_cents: z.coerce.number().int().nonnegative(),
        }),
      ),
    }),
    stock_overflow: z.object({
      count: z.coerce.number().int().nonnegative(),
      units: z.coerce.number().int().nonnegative(),
      items: z.array(
        z.object({
          id: z.string(),
          order_id: z.string(),
          product_id: z.string(),
          product_name: z.string(),
          overflow_units: z.coerce.number().int().nonnegative(),
          created_at: z.string(),
        }),
      ),
    }),
    low_reviews: z.object({
      count: z.coerce.number().int().nonnegative(),
      items: z.array(
        z.object({
          id: z.string(),
          order_id: z.string(),
          producer_id: z.string(),
          producer_name: z.string(),
          rating: z.coerce.number().int().min(1).max(5),
          comment_excerpt: z.string(),
          comment_hidden: z.boolean(),
          created_at: z.string(),
        }),
      ),
    }),
    paused_producers_with_pending: z.object({
      count: z.coerce.number().int().nonnegative(),
      items: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          pending_orders: z.coerce.number().int().nonnegative(),
        }),
      ),
    }),
    active_producers_without_products: z.object({
      count: z.coerce.number().int().nonnegative(),
      items: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          location: z.string(),
        }),
      ),
    }),
    sold_out_active_products: z.object({
      count: z.coerce.number().int().nonnegative(),
    }),
  }),
  series: z.array(dashboardSeriesPointSchema),
  status_distribution: z.object({
    pending: z.coerce.number().int().nonnegative(),
    completed: z.coerce.number().int().nonnegative(),
    cancelled: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
  }),
  recent_activity: z.array(dashboardActivitySchema),
});

export type AdminDashboard = z.infer<typeof adminDashboardSchema>;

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

export type AdminProducerQuickFilter =
  | "all"
  | "active"
  | "inactive"
  | "professional"
  | "private"
  | "ecological"
  | "with_products"
  | "without_products";

export const adminProducerV2ItemSchema = z.object({
  id: z.string().uuid(),
  owner_id: z.string().uuid(),
  name: z.string(),
  location: z.string(),
  ecological: z.boolean(),
  active: z.boolean(),
  seller_type: z.enum(["professional", "private"]).nullable(),
  created_at: z.string(),
  is_example: z.boolean(),
  has_application: z.boolean(),
  application_status: z.string().nullable(),
  is_legacy: z.boolean(),
  products_active: z.coerce.number().int().nonnegative(),
  products_total: z.coerce.number().int().nonnegative(),
  orders_pending: z.coerce.number().int().nonnegative(),
  orders_completed: z.coerce.number().int().nonnegative(),
  orders_cancelled: z.coerce.number().int().nonnegative(),
  orders_total: z.coerce.number().int().nonnegative(),
  gross_cents: z.coerce.number().int().nonnegative().nullable(),
  rating_avg: z.coerce.number().nullable(),
  rating_count: z.coerce.number().int().nonnegative(),
});

export type AdminProducerV2Item = z.infer<typeof adminProducerV2ItemSchema>;

export const adminProducerV2PageSchema = z.object({
  items: z.array(adminProducerV2ItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
  detected_examples: z.coerce.number().int().nonnegative(),
  sales_available: z.boolean(),
  reviews_available: z.boolean(),
});

export type AdminProducerV2Page = z.infer<typeof adminProducerV2PageSchema>;

export type AdminProducerV2Filters = {
  query?: string;
  active?: boolean | null;
  sellerType?: "professional" | "private" | null;
  ecological?: boolean | null;
  hasProducts?: boolean | null;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export const producerSalesPointSchema = z.object({
  day: z.string(),
  gross_cents: z.coerce.number().int().nonnegative(),
  sales_count: z.coerce.number().int().nonnegative(),
});

export const producerProfileReviewSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string(),
  comment_hidden: z.boolean(),
  created_at: z.string(),
});

export const producerProfileActivitySchema = z.object({
  kind: z.enum([
    "order_created",
    "order_completed",
    "order_cancelled",
    "product_added",
    "review_posted",
  ]),
  entity_id: z.string(),
  title: z.string(),
  amount_cents: z.coerce.number().int().nonnegative().nullable(),
  rating: z.coerce.number().int().min(1).max(5).nullable(),
  occurred_at: z.string(),
});

export const adminProducerProfileSchema = z.object({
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
  opening_hours: z.unknown().nullable(),
  created_at: z.string(),
  period_days: z.union([z.literal(30), z.literal(90)]),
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
    available_in_stock: z.coerce.number().int().nonnegative(),
    upcoming: z.coerce.number().int().nonnegative(),
    sold_out_active: z.coerce.number().int().nonnegative(),
    hidden: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
    items: z.array(
      z.object({
        id: z.string().uuid(),
        name: z.string(),
        category: z.string(),
        price_cents: z.coerce.number().int().nonnegative(),
        unit: z.string(),
        stock_units: z.coerce.number().int().nonnegative(),
        availability: z.string(),
        active: z.boolean(),
        created_at: z.string(),
      }),
    ),
  }),
  orders: z.object({
    pending: z.coerce.number().int().nonnegative(),
    completed: z.coerce.number().int().nonnegative(),
    cancelled: z.coerce.number().int().nonnegative(),
    overdue_pending: z.coerce.number().int().nonnegative(),
    upcoming_pending: z.coerce.number().int().nonnegative(),
    total: z.coerce.number().int().nonnegative(),
    items: z.array(
      z.object({
        id: z.string().uuid(),
        status: z.string(),
        total_cents: z.coerce.number().int().nonnegative(),
        pickup_starts_at: z.string(),
        pickup_ends_at: z.string(),
        payment_preference: z.string().nullable(),
        created_at: z.string(),
        cancelled_at: z.string().nullable(),
      }),
    ),
  }),
  pickups: z.object({
    active_manual_upcoming: z.coerce.number().int().nonnegative(),
    active_generated_upcoming: z.coerce.number().int().nonnegative(),
    generated_slots_supported: z.boolean(),
    items: z.array(
      z.object({
        id: z.string().uuid(),
        total_cents: z.coerce.number().int().nonnegative(),
        pickup_starts_at: z.string(),
        pickup_ends_at: z.string(),
        overdue: z.boolean(),
      }),
    ),
  }),
  revenue: z.discriminatedUnion("available", [
    z.object({
      available: z.literal(true),
      gross_cents_all: z.coerce.number().int().nonnegative(),
      sales_count_all: z.coerce.number().int().nonnegative(),
      voided_count_all: z.coerce.number().int().nonnegative(),
      series: z.array(producerSalesPointSchema),
    }),
    unavailableSchema,
  ]),
  reviews: z.discriminatedUnion("available", [
    z.object({
      available: z.literal(true),
      average: z.coerce.number().nullable(),
      total: z.coerce.number().int().nonnegative(),
      distribution: z.object({
        s1: z.coerce.number().int().nonnegative(),
        s2: z.coerce.number().int().nonnegative(),
        s3: z.coerce.number().int().nonnegative(),
        s4: z.coerce.number().int().nonnegative(),
        s5: z.coerce.number().int().nonnegative(),
      }),
      items: z.array(producerProfileReviewSchema),
    }),
    unavailableSchema,
  ]),
  recent_activity: z.array(producerProfileActivitySchema),
});

export type AdminProducerProfile = z.infer<typeof adminProducerProfileSchema>;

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

export async function fetchAdminDashboard(options: {
  days?: DashboardPeriodDays;
  includeExamples?: boolean;
} = {}): Promise<AdminDashboard> {
  const days = options.days ?? 30;
  const includeExamples = options.includeExamples === true;
  const { data, error } = await cloudClient().rpc("uzta_admin_dashboard", {
    p_days: days,
    p_include_examples: includeExamples,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
  });
  if (error) throw classifyError(error);
  return adminDashboardSchema.parse(data);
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

export async function fetchAdminProducersV2(
  filters: AdminProducerV2Filters = {},
): Promise<AdminProducerV2Page> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_producers_v2", {
    p_query: filters.query?.trim() || null,
    p_active:
      filters.active === true
        ? true
        : filters.active === false
          ? false
          : null,
    p_seller_type: filters.sellerType ?? null,
    p_ecological: filters.ecological === true ? true : null,
    p_has_products:
      filters.hasProducts === true
        ? true
        : filters.hasProducts === false
          ? false
          : null,
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminProducerV2PageSchema.parse(data);
}

export async function fetchAdminProducerProfile(
  producerId: string,
  days: 30 | 90 = 90,
): Promise<AdminProducerProfile> {
  z.string().uuid().parse(producerId);
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_get_producer_profile",
    {
      p_producer_id: producerId,
      p_days: days,
    },
  );
  if (error) throw classifyError(error);
  return adminProducerProfileSchema.parse(data);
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

export function formatShortDay(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return dayKey;
  return new Intl.DateTimeFormat("es-ES", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

export function formatEuroCents(cents: number): string {
  return new Intl.NumberFormat("es-ES", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

// ---------------------------------------------------------------------------
// Block 3: Products, Orders, and Pickups (strictly read-only)
// ---------------------------------------------------------------------------

export const adminProductCategories = [
  "Verduras",
  "Frutas",
  "Huevos",
  "Lácteos",
  "Pan",
  "Carne",
  "Aves",
  "Miel",
  "Aceite",
  "Vino",
  "Conservas",
  "Plantas",
  "Flores",
  "Otros",
] as const;

export const adminProducerOptionSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  location: z.string(),
  active: z.boolean(),
  is_example: z.boolean(),
});
export type AdminProducerOption = z.infer<typeof adminProducerOptionSchema>;

export const adminProductItemSchema = z.object({
  id: z.string().uuid(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  producer_location: z.string(),
  producer_active: z.boolean(),
  producer_ecological: z.boolean(),
  name: z.string(),
  category: z.string(),
  price_cents: z.coerce.number().int().nonnegative(),
  unit: z.string(),
  stock_units: z.coerce.number().int().nonnegative(),
  availability: z.string(),
  expected_available_on: z.string().nullable(),
  active: z.boolean(),
  photo_path: z.string().nullable(),
  created_at: z.string(),
  is_example: z.boolean(),
});
export type AdminProductItem = z.infer<typeof adminProductItemSchema>;

export const adminProductPageSchema = z.object({
  items: z.array(adminProductItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
  detected_examples: z.coerce.number().int().nonnegative(),
});
export type AdminProductPage = z.infer<typeof adminProductPageSchema>;

export const adminProductDetailSchema = z.object({
  id: z.string().uuid(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  producer_location: z.string(),
  producer_active: z.boolean(),
  producer_ecological: z.boolean(),
  name: z.string(),
  description: z.string(),
  category: z.string(),
  price_cents: z.coerce.number().int().nonnegative(),
  unit: z.string(),
  stock_units: z.coerce.number().int().nonnegative(),
  availability: z.string(),
  expected_available_on: z.string().nullable(),
  active: z.boolean(),
  featured: z.boolean(),
  photo_path: z.string().nullable(),
  created_at: z.string(),
  orders_summary: z.object({
    total_orders: z.coerce.number().int().nonnegative(),
    pending_orders: z.coerce.number().int().nonnegative(),
    completed_orders: z.coerce.number().int().nonnegative(),
    cancelled_orders: z.coerce.number().int().nonnegative(),
    units_completed: z.coerce.number().int().nonnegative(),
    units_pending: z.coerce.number().int().nonnegative(),
  }),
  recent_orders: z.array(
    z.object({
      order_id: z.string().uuid(),
      status: z.string(),
      quantity: z.coerce.number().int().nonnegative(),
      unit_price_cents: z.coerce.number().int().nonnegative(),
      line_cents: z.coerce.number().int().nonnegative(),
      created_at: z.string(),
      pickup_starts_at: z.string(),
      pickup_ends_at: z.string(),
      payment_preference: z.string().nullable(),
    }),
  ),
});
export type AdminProductDetail = z.infer<typeof adminProductDetailSchema>;

export type AdminProductFilters = {
  query?: string;
  producerId?: string | null;
  category?: string | null;
  availability?: "available" | "upcoming" | "sold_out" | null;
  zeroStock?: boolean | null;
  active?: boolean | null;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export const adminOrderItemRowSchema = z.object({
  id: z.string().uuid(),
  created_at: z.string(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  buyer_name: z.string().nullable(),
  buyer_ref: z.string(),
  items_count: z.coerce.number().int().nonnegative(),
  units_count: z.coerce.number().int().nonnegative(),
  total_cents: z.coerce.number().int().nonnegative(),
  status: z.enum(["Pendiente", "Completado", "Cancelado"]),
  pickup_starts_at: z.string(),
  pickup_ends_at: z.string(),
  pickup_overdue: z.boolean(),
  pickup_place: z.string(),
  payment_preference: z.string().nullable(),
  is_example: z.boolean(),
});
export type AdminOrderItemRow = z.infer<typeof adminOrderItemRowSchema>;

export const adminOrderPageSchema = z.object({
  items: z.array(adminOrderItemRowSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
  detected_examples: z.coerce.number().int().nonnegative(),
});
export type AdminOrderPage = z.infer<typeof adminOrderPageSchema>;

export const adminOrderDetailSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["Pendiente", "Completado", "Cancelado"]),
  created_at: z.string(),
  total_cents: z.coerce.number().int().nonnegative(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  producer_location: z.string(),
  producer_active: z.boolean(),
  buyer_name: z.string().nullable(),
  buyer_ref: z.string(),
  pickup_starts_at: z.string(),
  pickup_ends_at: z.string(),
  pickup_overdue: z.boolean(),
  pickup_place: z.string(),
  pickup_market: z.record(z.string(), z.unknown()).nullable(),
  message: z.string(),
  producer_reply: z.string().nullable(),
  payment_preference: z.string().nullable(),
  eusko_notes_accepted: z.boolean(),
  eusko_digital_accepted: z.boolean(),
  cancelled_at: z.string().nullable(),
  cancelled_by_role: z.enum(["buyer", "producer", "other"]).nullable(),
  items: z.array(
    z.object({
      product_id: z.string().uuid(),
      product_name: z.string(),
      unit: z.string(),
      unit_price_cents: z.coerce.number().int().nonnegative(),
      quantity: z.coerce.number().int().positive(),
      line_cents: z.coerce.number().int().nonnegative(),
    }),
  ),
});
export type AdminOrderDetail = z.infer<typeof adminOrderDetailSchema>;

export type AdminOrderFilters = {
  query?: string;
  status?: "Pendiente" | "Completado" | "Cancelado" | null;
  producerId?: string | null;
  paymentPreference?: "EUR" | "EUSKO" | "NONE" | null;
  periodDays?: 7 | 30 | 90 | null;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export type AdminPickupGroup =
  | "today"
  | "next_7d"
  | "overdue"
  | "completed"
  | "cancelled";

export const adminPickupItemSchema = z.object({
  order_id: z.string().uuid(),
  status: z.enum(["Pendiente", "Completado", "Cancelado"]),
  pickup_starts_at: z.string(),
  pickup_ends_at: z.string(),
  pickup_overdue: z.boolean(),
  pickup_place: z.string(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  buyer_name: z.string().nullable(),
  buyer_ref: z.string(),
  total_cents: z.coerce.number().int().nonnegative(),
  items_count: z.coerce.number().int().nonnegative(),
  payment_preference: z.string().nullable(),
  cancelled_at: z.string().nullable(),
});
export type AdminPickupItem = z.infer<typeof adminPickupItemSchema>;

export const adminPickupPageSchema = z.object({
  group: z.enum(["today", "next_7d", "overdue", "completed", "cancelled"]),
  timezone: z.string(),
  counts: z.object({
    today: z.coerce.number().int().nonnegative(),
    next_7d: z.coerce.number().int().nonnegative(),
    overdue: z.coerce.number().int().nonnegative(),
    completed: z.coerce.number().int().nonnegative(),
    cancelled: z.coerce.number().int().nonnegative(),
  }),
  items: z.array(adminPickupItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
});
export type AdminPickupPage = z.infer<typeof adminPickupPageSchema>;

export type AdminPickupFilters = {
  group: AdminPickupGroup;
  producerId?: string | null;
  query?: string;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export async function fetchAdminProducerOptions(
  includeExamples = false,
): Promise<AdminProducerOption[]> {
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_list_producer_options",
    {
      p_include_examples: includeExamples,
      p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    },
  );
  if (error) throw classifyError(error);
  const parsed = z.object({ items: z.array(adminProducerOptionSchema) }).parse(data);
  return parsed.items;
}

export async function fetchAdminProducts(
  filters: AdminProductFilters = {},
): Promise<AdminProductPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_products", {
    p_query: filters.query?.trim() || null,
    p_producer_id: filters.producerId || null,
    p_category: filters.category || null,
    p_availability: filters.availability || null,
    p_zero_stock:
      filters.zeroStock === true
        ? true
        : filters.zeroStock === false
          ? false
          : null,
    p_active:
      filters.active === true
        ? true
        : filters.active === false
          ? false
          : null,
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminProductPageSchema.parse(data);
}

export async function fetchAdminProductDetail(
  productId: string,
): Promise<AdminProductDetail> {
  z.string().uuid().parse(productId);
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_get_product_detail",
    { p_product_id: productId },
  );
  if (error) throw classifyError(error);
  return adminProductDetailSchema.parse(data);
}

export async function fetchAdminOrders(
  filters: AdminOrderFilters = {},
): Promise<AdminOrderPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_orders", {
    p_query: filters.query?.trim() || null,
    p_status: filters.status ?? null,
    p_producer_id: filters.producerId || null,
    p_payment_preference: filters.paymentPreference ?? null,
    p_period_days: filters.periodDays ?? null,
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminOrderPageSchema.parse(data);
}

export async function fetchAdminOrderDetail(
  orderId: string,
): Promise<AdminOrderDetail> {
  z.string().uuid().parse(orderId);
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_get_order_detail",
    { p_order_id: orderId },
  );
  if (error) throw classifyError(error);
  return adminOrderDetailSchema.parse(data);
}

export async function fetchAdminPickups(
  filters: AdminPickupFilters,
): Promise<AdminPickupPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_pickups", {
    p_group: filters.group,
    p_producer_id: filters.producerId || null,
    p_query: filters.query?.trim() || null,
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminPickupPageSchema.parse(data);
}

export function formatDateOnly(iso: string, timeZone = "Europe/Madrid"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-ES", {
    dateStyle: "medium",
    timeZone,
  }).format(date);
}

export function formatTimeRange(
  startsIso: string,
  endsIso: string,
  timeZone = "Europe/Madrid",
): string {
  const start = new Date(startsIso);
  const end = new Date(endsIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startsIso} — ${endsIso}`;
  }
  const fmt = new Intl.DateTimeFormat("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
  return `${fmt.format(start)}–${fmt.format(end)}`;
}

// ---------------------------------------------------------------------------
// Block 4: Customers (Clientes) and Finance (Finanzas) — strictly read-only
// ---------------------------------------------------------------------------

export type AdminCustomerActivityFilter =
  | "all"
  | "active"
  | "with_pending"
  | "completed"
  | "cancelled";

export type AdminCustomerSort = "recent" | "orders" | "amount";

export const adminCustomerRowSchema = z.object({
  id: z.string().uuid(),
  buyer_name: z.string().nullable(),
  buyer_ref: z.string(),
  orders_total: z.coerce.number().int().nonnegative(),
  orders_pending: z.coerce.number().int().nonnegative(),
  orders_completed: z.coerce.number().int().nonnegative(),
  orders_cancelled: z.coerce.number().int().nonnegative(),
  completed_gross_cents: z.coerce.number().int().nonnegative(),
  first_order_at: z.string(),
  last_order_at: z.string(),
});
export type AdminCustomerRow = z.infer<typeof adminCustomerRowSchema>;

export const adminCustomerPageSchema = z.object({
  items: z.array(adminCustomerRowSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
  detected_example_orders: z.coerce.number().int().nonnegative(),
});
export type AdminCustomerPage = z.infer<typeof adminCustomerPageSchema>;

export const adminCustomerOrderSchema = z.object({
  id: z.string().uuid(),
  created_at: z.string(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  total_cents: z.coerce.number().int().nonnegative(),
  status: z.enum(["Pendiente", "Completado", "Cancelado"]),
  payment_preference: z.string().nullable(),
  pickup_starts_at: z.string(),
  pickup_ends_at: z.string(),
  pickup_overdue: z.boolean(),
  items_count: z.coerce.number().int().nonnegative(),
  is_example: z.boolean(),
});
export type AdminCustomerOrder = z.infer<typeof adminCustomerOrderSchema>;

export const adminCustomerDetailSchema = z.object({
  id: z.string().uuid(),
  buyer_name: z.string().nullable(),
  buyer_ref: z.string(),
  profile_available: z.boolean(),
  profile_created_at: z.string().nullable(),
  summary: z.object({
    orders_total: z.coerce.number().int().nonnegative(),
    orders_pending: z.coerce.number().int().nonnegative(),
    orders_completed: z.coerce.number().int().nonnegative(),
    orders_cancelled: z.coerce.number().int().nonnegative(),
    completed_gross_cents: z.coerce.number().int().nonnegative(),
    first_order_at: z.string().nullable(),
    last_order_at: z.string().nullable(),
    preferred_eur: z.coerce.number().int().nonnegative(),
    preferred_eusko: z.coerce.number().int().nonnegative(),
    preferred_none: z.coerce.number().int().nonnegative(),
  }),
  orders: z.array(adminCustomerOrderSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
});
export type AdminCustomerDetail = z.infer<typeof adminCustomerDetailSchema>;

export type AdminCustomerFilters = {
  query?: string;
  activity?: Exclude<AdminCustomerActivityFilter, "all"> | null;
  periodDays?: 7 | 30 | 90 | null;
  sort?: AdminCustomerSort;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export const adminFinanceMonthPointSchema = z.object({
  month: z.string(),
  gross_cents: z.coerce.number().int().nonnegative(),
  sales_count: z.coerce.number().int().nonnegative(),
  commission_effective_cents: z.coerce.number().int(),
  commission_collected_cents: z.coerce.number().int(),
});
export type AdminFinanceMonthPoint = z.infer<typeof adminFinanceMonthPointSchema>;

export const adminFinanceOverviewSchema = z.object({
  generated_at: z.string(),
  months: z.union([z.literal(3), z.literal(6), z.literal(12)]),
  examples: z.object({
    included: z.boolean(),
    detected_sales: z.coerce.number().int().nonnegative(),
  }),
  sales_available: z.boolean(),
  events_available: z.boolean(),
  config_available: z.boolean(),
  capabilities: z.object({
    invoices: z.boolean(),
    payouts: z.boolean(),
    payment_processor: z.boolean(),
    manual_commission_events: z.boolean(),
  }),
  config: z.object({
    rate_bps: z.coerce.number().int().nonnegative().nullable(),
    commercial_reviewed: z.boolean(),
    rate_bps_professional: z.coerce.number().int().nonnegative().nullable(),
    rate_bps_private: z.coerce.number().int().nonnegative().nullable(),
    last_rate_change_at: z.string().nullable(),
  }),
  producer_sales: z.object({
    completed_sales_all: z.coerce.number().int().nonnegative(),
    gross_cents_all: z.coerce.number().int().nonnegative(),
    seller_net_cents_all: z.coerce.number().int().nonnegative(),
    voided_sales_count: z.coerce.number().int().nonnegative(),
    gross_cents_period: z.coerce.number().int().nonnegative(),
    completed_sales_period: z.coerce.number().int().nonnegative(),
  }),
  platform_revenue: z.object({
    base_calculated_cents_all: z.coerce.number().int(),
    adjusted_cents_all: z.coerce.number().int(),
    effective_cents_all: z.coerce.number().int(),
    collected_events_cents_all: z.coerce.number().int(),
    pending_cents_all: z.coerce.number().int().nonnegative(),
    collect_events_count: z.coerce.number().int().nonnegative(),
    adjust_events_count: z.coerce.number().int().nonnegative(),
    effective_cents_period: z.coerce.number().int(),
    collected_events_cents_period: z.coerce.number().int(),
  }),
  monthly_series: z.array(adminFinanceMonthPointSchema),
});
export type AdminFinanceOverview = z.infer<typeof adminFinanceOverviewSchema>;

export type AdminFinanceStatusFilter =
  | "all"
  | "active"
  | "voided"
  | "with_commission"
  | "pending_collection"
  | "collected";

export const adminFinanceRecordStatusSchema = z.enum([
  "voided",
  "zero_rate",
  "collected",
  "partial_collection",
  "pending_collection",
]);
export type AdminFinanceRecordStatus = z.infer<
  typeof adminFinanceRecordStatusSchema
>;

export const adminFinanceEntrySchema = z.object({
  sale_id: z.string().uuid(),
  order_id: z.string().uuid(),
  completed_at: z.string(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  seller_type: z.enum(["professional", "private"]).nullable(),
  gross_cents: z.coerce.number().int().nonnegative(),
  rate_bps: z.coerce.number().int().nonnegative(),
  base_commission_cents: z.coerce.number().int(),
  adjusted_cents: z.coerce.number().int(),
  effective_commission_cents: z.coerce.number().int(),
  collected_cents: z.coerce.number().int(),
  pending_cents: z.coerce.number().int().nonnegative(),
  seller_net_cents: z.coerce.number().int(),
  voided: z.boolean(),
  declared_at: z.string().nullable(),
  is_example: z.boolean(),
  record_status: adminFinanceRecordStatusSchema,
});
export type AdminFinanceEntry = z.infer<typeof adminFinanceEntrySchema>;

export const adminFinanceEntriesPageSchema = z.object({
  sales_available: z.boolean(),
  items: z.array(adminFinanceEntrySchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
});
export type AdminFinanceEntriesPage = z.infer<
  typeof adminFinanceEntriesPageSchema
>;

export type AdminFinanceEntryFilters = {
  query?: string;
  producerId?: string | null;
  status?: AdminFinanceStatusFilter;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export async function fetchAdminCustomers(
  filters: AdminCustomerFilters = {},
): Promise<AdminCustomerPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_customers", {
    p_query: filters.query?.trim() || null,
    p_activity: filters.activity ?? null,
    p_period_days: filters.periodDays ?? null,
    p_sort: filters.sort ?? "recent",
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminCustomerPageSchema.parse(data);
}

export async function fetchAdminCustomerDetail(
  customerId: string,
  options: {
    includeExamples?: boolean;
    limit?: number;
    offset?: number;
  } = {},
): Promise<AdminCustomerDetail> {
  z.string().uuid().parse(customerId);
  const limit = Math.min(100, Math.max(1, Math.trunc(options.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(options.offset ?? 0));
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_get_customer_detail",
    {
      p_customer_id: customerId,
      p_include_examples: options.includeExamples === true,
      p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
      p_exclude_product_ids: config.knownExampleProductIds ?? [],
      p_limit: limit,
      p_offset: offset,
    },
  );
  if (error) throw classifyError(error);
  return adminCustomerDetailSchema.parse(data);
}

export async function fetchAdminFinanceOverview(
  options: {
    months?: 3 | 6 | 12;
    includeExamples?: boolean;
  } = {},
): Promise<AdminFinanceOverview> {
  const months = options.months ?? 6;
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_finance_overview",
    {
      p_months: months,
      p_include_examples: options.includeExamples === true,
      p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
      p_exclude_product_ids: config.knownExampleProductIds ?? [],
    },
  );
  if (error) throw classifyError(error);
  return adminFinanceOverviewSchema.parse(data);
}

export async function fetchAdminFinanceEntries(
  filters: AdminFinanceEntryFilters = {},
): Promise<AdminFinanceEntriesPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_list_finance_entries",
    {
      p_query: filters.query?.trim() || null,
      p_producer_id: filters.producerId || null,
      p_status: filters.status ?? "all",
      p_include_examples: filters.includeExamples === true,
      p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
      p_exclude_product_ids: config.knownExampleProductIds ?? [],
      p_limit: limit,
      p_offset: offset,
    },
  );
  if (error) throw classifyError(error);
  return adminFinanceEntriesPageSchema.parse(data);
}

export function formatBpsPercent(bps: number | null): string {
  if (bps === null) return "No disponible";
  const pct = bps / 100;
  return `${new Intl.NumberFormat("es-ES", {
    minimumFractionDigits: bps % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(pct)} %`;
}

export function formatMonthKey(monthKey: string): string {
  const date = new Date(`${monthKey}-01T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return monthKey;
  return new Intl.DateTimeFormat("es-ES", {
    month: "short",
    year: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

// ---------------------------------------------------------------------------
// Block 5: Reviews (Reseñas) & Operational Incidents (Incidencias)
// ---------------------------------------------------------------------------

export type AdminReviewVisibilityFilter = "all" | "visible" | "hidden";
export type AdminReviewSort = "recent" | "oldest" | "rating_asc" | "rating_desc";

export const adminReviewModerationSchema = z.object({
  action: z.string(),
  reason: z.string(),
  actor_ref: z.string(),
  created_at: z.string(),
});

export const adminReviewItemSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  producer_id: z.string().uuid(),
  producer_name: z.string(),
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string(),
  comment_hidden: z.boolean(),
  created_at: z.string(),
  author_ref: z.string(),
  is_example: z.boolean(),
  last_moderation: adminReviewModerationSchema.nullable(),
});
export type AdminReviewItem = z.infer<typeof adminReviewItemSchema>;

export const adminReviewPageSchema = z.object({
  reviews_available: z.boolean(),
  moderation_available: z.boolean(),
  items: z.array(adminReviewItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
  detected_examples: z.coerce.number().int().nonnegative(),
});
export type AdminReviewPage = z.infer<typeof adminReviewPageSchema>;

export const adminSetReviewVisibilityResultSchema = z.object({
  id: z.string().uuid(),
  previous_comment_hidden: z.boolean(),
  comment_hidden: z.boolean(),
  rating_unchanged: z.coerce.number().int().min(1).max(5),
  audit_id: z.string().uuid(),
});
export type AdminSetReviewVisibilityResult = z.infer<
  typeof adminSetReviewVisibilityResultSchema
>;

export type AdminReviewFilters = {
  query?: string;
  producerId?: string | null;
  rating?: number | null;
  visibility?: AdminReviewVisibilityFilter;
  sort?: AdminReviewSort;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export const adminIncidentTypeSchema = z.enum([
  "stock_overflow",
  "overdue_pickup",
  "paused_producer_pending",
  "pending_application",
  "low_review",
  "active_producer_no_products",
  "sold_out_product",
]);
export type AdminIncidentType = z.infer<typeof adminIncidentTypeSchema>;
export type AdminIncidentTypeFilter = "all" | AdminIncidentType;
export type AdminIncidentStatusFilter = "open" | "resolved" | "all";

export const adminIncidentItemSchema = z.object({
  incident_key: z.string(),
  incident_type: adminIncidentTypeSchema,
  status: z.enum(["pending", "resolved"]),
  severity: z.enum(["urgent", "warn", "info"]),
  occurred_at: z.string(),
  title: z.string(),
  description: z.string(),
  producer_id: z.string().uuid().nullable(),
  producer_name: z.string().nullable(),
  order_id: z.string().uuid().nullable(),
  product_id: z.string().uuid().nullable(),
  product_name: z.string().nullable(),
  review_id: z.string().uuid().nullable(),
  overflow_id: z.string().uuid().nullable(),
  overflow_units: z.coerce.number().int().positive().nullable(),
  pending_orders_count: z.coerce.number().int().nonnegative().nullable(),
  rating: z.coerce.number().int().min(1).max(5).nullable(),
  comment_hidden: z.boolean().nullable(),
  resolved_at: z.string().nullable(),
  resolution_audit: z
    .object({
      actor_ref: z.string(),
      reason: z.string(),
      created_at: z.string(),
    })
    .nullable(),
  is_example: z.boolean(),
});
export type AdminIncidentItem = z.infer<typeof adminIncidentItemSchema>;

export const adminIncidentPageSchema = z.object({
  generated_at: z.string(),
  capabilities: z.object({
    stock_overflow_available: z.boolean(),
    stock_overflow_mark_resolved: z.boolean(),
    stock_overflow_reviewed_state: z.boolean(),
    auto_stock_restore: z.boolean(),
    generic_incidents_table: z.boolean(),
  }),
  counts: z.object({
    stock_overflow_open: z.coerce.number().int().nonnegative(),
    stock_overflow_resolved: z.coerce.number().int().nonnegative(),
    overdue_pickup: z.coerce.number().int().nonnegative(),
    paused_producer_pending: z.coerce.number().int().nonnegative(),
    pending_application: z.coerce.number().int().nonnegative(),
    low_review: z.coerce.number().int().nonnegative(),
    active_producer_no_products: z.coerce.number().int().nonnegative(),
    sold_out_product: z.coerce.number().int().nonnegative(),
    total_open: z.coerce.number().int().nonnegative(),
  }),
  items: z.array(adminIncidentItemSchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().min(1).max(100),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
  examples_included: z.boolean(),
});
export type AdminIncidentPage = z.infer<typeof adminIncidentPageSchema>;

export const adminResolveOverflowResultSchema = z.object({
  id: z.string().uuid(),
  order_id: z.string().uuid(),
  product_id: z.string().uuid(),
  overflow_units: z.coerce.number().int().positive(),
  resolved_at: z.string(),
  audit_id: z.string().uuid(),
  stock_modified: z.boolean(),
});
export type AdminResolveOverflowResult = z.infer<
  typeof adminResolveOverflowResultSchema
>;

export type AdminIncidentFilters = {
  type?: AdminIncidentTypeFilter;
  status?: AdminIncidentStatusFilter;
  includeExamples?: boolean;
  limit?: number;
  offset?: number;
};

export async function fetchAdminReviews(
  filters: AdminReviewFilters = {},
): Promise<AdminReviewPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_reviews", {
    p_query: filters.query?.trim() || null,
    p_producer_id: filters.producerId || null,
    p_rating: filters.rating ?? null,
    p_visibility: filters.visibility ?? "all",
    p_sort: filters.sort ?? "recent",
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminReviewPageSchema.parse(data);
}

export async function setAdminReviewCommentHidden(
  reviewId: string,
  commentHidden: boolean,
  reason: string,
): Promise<AdminSetReviewVisibilityResult> {
  z.string().uuid().parse(reviewId);
  const cleanReason = reason.trim();
  if (cleanReason.length < 1 || cleanReason.length > 500) {
    throw new AdminRpcError(
      "invalid_filter",
      "Indica un motivo de entre 1 y 500 caracteres.",
    );
  }
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_set_review_comment_hidden",
    {
      p_review_id: reviewId,
      p_comment_hidden: commentHidden,
      p_reason: cleanReason,
    },
  );
  if (error) throw classifyError(error);
  return adminSetReviewVisibilityResultSchema.parse(data);
}

export async function fetchAdminIncidents(
  filters: AdminIncidentFilters = {},
): Promise<AdminIncidentPage> {
  const limit = Math.min(100, Math.max(1, Math.trunc(filters.limit ?? 25)));
  const offset = Math.max(0, Math.trunc(filters.offset ?? 0));
  const { data, error } = await cloudClient().rpc("uzta_admin_list_incidents", {
    p_type: filters.type ?? "all",
    p_status: filters.status ?? "open",
    p_include_examples: filters.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_limit: limit,
    p_offset: offset,
  });
  if (error) throw classifyError(error);
  return adminIncidentPageSchema.parse(data);
}

export async function resolveAdminStockOverflow(
  overflowId: string,
  reason: string,
): Promise<AdminResolveOverflowResult> {
  z.string().uuid().parse(overflowId);
  const cleanReason = reason.trim();
  if (cleanReason.length < 1 || cleanReason.length > 500) {
    throw new AdminRpcError(
      "invalid_filter",
      "Indica un motivo de entre 1 y 500 caracteres.",
    );
  }
  const { data, error } = await cloudClient().rpc(
    "uzta_admin_resolve_stock_overflow",
    {
      p_overflow_id: overflowId,
      p_reason: cleanReason,
    },
  );
  if (error) throw classifyError(error);
  return adminResolveOverflowResultSchema.parse(data);
}
