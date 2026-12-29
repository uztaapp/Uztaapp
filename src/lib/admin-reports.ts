import { z } from "zod";
import config from "../../config/uzta-cloud.public.json";
import { cloudClient } from "./cloud-client";
import type { ReportLanguage, ReportType } from "./admin-reports-i18n";

export const reportTypes: readonly ReportType[] = [
  "general",
  "monthly_summary",
  "producer_statement",
  "operations_history",
  "accounting",
  "custom",
];

export const reportLanguages: readonly { code: ReportLanguage; label: string }[] = [
  { code: "es", label: "Español (ES)" },
  { code: "fr", label: "Français (FR)" },
  { code: "en", label: "English (EN)" },
  { code: "eu", label: "Euskara (EU)" },
];

export const customReportSections = [
  "producers",
  "products",
  "orders",
  "pickups",
  "sales_commissions",
  "incidents",
  "expenses",
] as const;
export type CustomReportSection = (typeof customReportSections)[number];

export const expenseCategories = [
  "hosting",
  "software",
  "legal",
  "marketing",
  "fees",
  "hardware",
  "other",
] as const;
export type ExpenseCategory = (typeof expenseCategories)[number];

const commissionConfigSchema = z.object({
  rate_bps: z.coerce.number().int().nonnegative(),
  commercial_reviewed: z.boolean(),
  commission_active: z.boolean(),
  invoicing_available: z.boolean(),
  bank_payouts_available: z.boolean(),
});

export const reportDataResponseSchema = z.object({
  report_type: z.enum([
    "general",
    "monthly_summary",
    "producer_statement",
    "operations_history",
    "accounting",
    "custom",
  ]),
  generated_at: z.string(),
  period_from: z.string(),
  period_to: z.string(),
  examples_included: z.boolean(),
  detected_example_orders: z.coerce.number().int().nonnegative(),
  commission_config: commissionConfigSchema,
  data: z.record(z.string(), z.unknown()),
});
export type AdminReportData = z.infer<typeof reportDataResponseSchema>;

export const reportRecordSummarySchema = z.object({
  id: z.string().uuid(),
  report_number: z.string(),
  report_type: z.enum([
    "general",
    "monthly_summary",
    "producer_statement",
    "operations_history",
    "accounting",
    "custom",
  ]),
  root_report_id: z.string().uuid(),
  supersedes_id: z.string().uuid().nullable(),
  version: z.coerce.number().int().positive(),
  language: z.enum(["es", "fr", "en", "eu"]),
  period_from: z.string(),
  period_to: z.string(),
  producer_id: z.string().uuid().nullable(),
  producer_name: z.string().nullable().optional(),
  title: z.string(),
  reason: z.string(),
  tax_reserve_bps: z.coerce.number().int().nonnegative(),
  content_sha256: z.string(),
  actor_ref: z.string(),
  created_at: z.string(),
});
export type AdminReportRecordSummary = z.infer<typeof reportRecordSummarySchema>;

export const reportRecordDetailSchema = reportRecordSummarySchema.extend({
  filters: z.record(z.string(), z.unknown()),
  payload_snapshot: reportDataResponseSchema,
});
export type AdminReportRecordDetail = z.infer<typeof reportRecordDetailSchema>;

export const reportRecordListSchema = z.object({
  items: z.array(reportRecordSummarySchema),
  total: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().positive(),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
});
export type AdminReportRecordList = z.infer<typeof reportRecordListSchema>;

export const expenseItemSchema = z.object({
  id: z.string().uuid(),
  expense_date: z.string(),
  category: z.enum(expenseCategories),
  description: z.string(),
  amount_cents: z.coerce.number().int().positive(),
  currency: z.string(),
  reference: z.string(),
  actor_ref: z.string(),
  created_at: z.string(),
  voided_at: z.string().nullable(),
  void_reason: z.string(),
});
export type AdminExpenseItem = z.infer<typeof expenseItemSchema>;

export const expenseListSchema = z.object({
  items: z.array(expenseItemSchema),
  total: z.coerce.number().int().nonnegative(),
  active_total_cents: z.coerce.number().int().nonnegative(),
  limit: z.coerce.number().int().positive(),
  offset: z.coerce.number().int().nonnegative(),
  has_more: z.boolean(),
});
export type AdminExpenseList = z.infer<typeof expenseListSchema>;

export interface ReportQueryParams {
  type: ReportType;
  from: string;
  to: string;
  producerId?: string | null;
  status?: "Pendiente" | "Completado" | "Cancelado" | null;
  operationType?: string | null;
  orderId?: string | null;
  includeExamples?: boolean;
  taxReserveBps?: number;
  sections?: CustomReportSection[];
}

function classifyReportError(error: { code?: string; message?: string }): Error {
  const msg = error.message ?? "Error al procesar el informe";
  if (error.code === "42501") {
    return new Error("No tienes permisos de administración verificados.");
  }
  if (error.code === "42883") {
    return new Error(
      "Las RPC de informes aún no están aplicadas en la base de datos.",
    );
  }
  return new Error(msg);
}

export function defaultMonthPeriod(date = new Date()): { from: string; to: string } {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  const first = new Date(Date.UTC(y, m, 1));
  const last = new Date(Date.UTC(y, m + 1, 0));
  return {
    from: first.toISOString().slice(0, 10),
    to: last.toISOString().slice(0, 10),
  };
}

export function formatEuroForLang(cents: number, lang: ReportLanguage): string {
  const locale =
    lang === "fr"
      ? "fr-FR"
      : lang === "en"
        ? "en-IE"
        : lang === "eu"
          ? "eu-ES"
          : "es-ES";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format((cents || 0) / 100);
}

export async function fetchAdminReportData(
  params: ReportQueryParams,
): Promise<AdminReportData> {
  const { data, error } = await cloudClient().rpc("uzta_admin_report_data", {
    p_type: params.type,
    p_from: params.from,
    p_to: params.to,
    p_producer_id: params.producerId || null,
    p_status: params.status || null,
    p_operation_type: params.operationType || null,
    p_order_id: params.orderId || null,
    p_include_examples: params.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_tax_reserve_bps: Math.max(0, Math.min(6000, Math.round(params.taxReserveBps ?? 0))),
    p_sections: params.sections ?? [...customReportSections],
  });
  if (error) throw classifyReportError(error);
  return reportDataResponseSchema.parse(data);
}

export async function createAdminReportRecord(
  params: ReportQueryParams & {
    language: ReportLanguage;
    title: string;
    supersedesId?: string | null;
    reason?: string;
  },
): Promise<AdminReportRecordDetail> {
  const { data, error } = await cloudClient().rpc("uzta_admin_create_report_record", {
    p_type: params.type,
    p_language: params.language,
    p_from: params.from,
    p_to: params.to,
    p_title: params.title.trim(),
    p_producer_id: params.producerId || null,
    p_status: params.status || null,
    p_operation_type: params.operationType || null,
    p_order_id: params.orderId || null,
    p_include_examples: params.includeExamples === true,
    p_exclude_producer_ids: config.knownExampleProducerIds ?? [],
    p_exclude_product_ids: config.knownExampleProductIds ?? [],
    p_tax_reserve_bps: Math.max(0, Math.min(6000, Math.round(params.taxReserveBps ?? 0))),
    p_sections: params.sections ?? [...customReportSections],
    p_supersedes_id: params.supersedesId || null,
    p_reason: (params.reason ?? "").trim(),
  });
  if (error) throw classifyReportError(error);
  return reportRecordDetailSchema.parse(data);
}

export async function listAdminReportRecords(
  filters: {
    type?: ReportType | null;
    producerId?: string | null;
    limit?: number;
    offset?: number;
  } = {},
): Promise<AdminReportRecordList> {
  const { data, error } = await cloudClient().rpc("uzta_admin_list_report_records", {
    p_type: filters.type || null,
    p_producer_id: filters.producerId || null,
    p_limit: filters.limit ?? 25,
    p_offset: filters.offset ?? 0,
  });
  if (error) throw classifyReportError(error);
  return reportRecordListSchema.parse(data);
}

export async function getAdminReportRecord(
  id: string,
): Promise<AdminReportRecordDetail> {
  const { data, error } = await cloudClient().rpc("uzta_admin_get_report_record", {
    p_id: id,
  });
  if (error) throw classifyReportError(error);
  return reportRecordDetailSchema.parse(data);
}

export async function listAdminExpenses(
  filters: {
    from?: string | null;
    to?: string | null;
    includeVoided?: boolean;
    limit?: number;
    offset?: number;
  } = {},
): Promise<AdminExpenseList> {
  const { data, error } = await cloudClient().rpc("uzta_admin_list_expenses", {
    p_from: filters.from || null,
    p_to: filters.to || null,
    p_include_voided: filters.includeVoided === true,
    p_limit: filters.limit ?? 50,
    p_offset: filters.offset ?? 0,
  });
  if (error) throw classifyReportError(error);
  return expenseListSchema.parse(data);
}

export async function addAdminExpense(input: {
  expenseDate: string;
  category: ExpenseCategory;
  description: string;
  amountCents: number;
  reference?: string;
}): Promise<void> {
  const { error } = await cloudClient().rpc("uzta_admin_add_expense", {
    p_expense_date: input.expenseDate,
    p_category: input.category,
    p_description: input.description.trim(),
    p_amount_cents: Math.round(input.amountCents),
    p_reference: (input.reference ?? "").trim(),
  });
  if (error) throw classifyReportError(error);
}

export async function voidAdminExpense(id: string, reason: string): Promise<void> {
  const { error } = await cloudClient().rpc("uzta_admin_void_expense", {
    p_id: id,
    p_reason: reason.trim(),
  });
  if (error) throw classifyReportError(error);
}
