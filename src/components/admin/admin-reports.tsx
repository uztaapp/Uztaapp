import {
  AlertCircle,
  Download,
  Eye,
  FilePlus2,
  FileText,
  History,
  Plus,
  Receipt,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  fetchAdminProducerOptions,
  formatDateTime,
  type AdminProducerOption,
} from "../../lib/admin";
import {
  addAdminExpense,
  createAdminReportRecord,
  customReportSections,
  defaultMonthPeriod,
  expenseCategories,
  fetchAdminReportData,
  formatEuroForLang,
  getAdminReportRecord,
  listAdminExpenses,
  listAdminReportRecords,
  reportLanguages,
  reportTypes,
  voidAdminExpense,
  type AdminExpenseList,
  type AdminReportData,
  type AdminReportRecordList,
  type AdminReportRecordSummary,
  type CustomReportSection,
  type ExpenseCategory,
} from "../../lib/admin-reports";
import {
  getReportCopy,
  type ReportLanguage,
  type ReportType,
} from "../../lib/admin-reports-i18n";
import { downloadReportPdf } from "../../lib/admin-reports-pdf";
import { currentLanguage, t, useLanguage } from "../../lib/language";
import { SkeletonLines } from "../route-loading";

type ReportsTab = "generator" | "history" | "expenses";

function asObj(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : {};
}

function asArr(val: unknown): Record<string, unknown>[] {
  return Array.isArray(val) ? (val as Record<string, unknown>[]) : [];
}

function asNum(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

const sectionLabelsMap: Record<CustomReportSection, string> = {
  producers: "Productores",
  products: "Productos",
  orders: "Pedidos",
  pickups: "Recogidas",
  sales_commissions: "Ventas y comisiones",
  incidents: "Incidencias",
  expenses: "Gastos registrados",
};

const opTypeOptions = [
  { key: "", label: "Todas las operaciones" },
  { key: "order_created", label: "Pedido creado" },
  { key: "order_cancelled", label: "Cancelación" },
  { key: "sale_completed", label: "Venta completada" },
  { key: "commission_collect", label: "Cobro de comisión" },
  { key: "commission_adjust", label: "Ajuste de comisión" },
  { key: "commission_void", label: "Anulación de comisión" },
  { key: "stock_overflow", label: "Exceso de stock" },
  { key: "expense", label: "Gasto" },
  { key: "audit", label: "Auditoría administrativa" },
] as const;

export function AdminReportsPanel() {
  useLanguage();
  const initialPeriod = defaultMonthPeriod();
  const [tab, setTab] = useState<ReportsTab>("generator");

  // Shared producer options
  const [producers, setProducers] = useState<AdminProducerOption[]>([]);

  // Generator state
  const [reportType, setReportType] = useState<ReportType>("monthly_summary");
  const [docLang, setDocLang] = useState<ReportLanguage>(() => currentLanguage());
  const [periodFrom, setPeriodFrom] = useState(initialPeriod.from);
  const [periodTo, setPeriodTo] = useState(initialPeriod.to);
  const [producerId, setProducerId] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "" | "Pendiente" | "Completado" | "Cancelado"
  >("");
  const [operationType, setOperationType] = useState("");
  const [includeExamples, setIncludeExamples] = useState(false);
  const [taxReservePct, setTaxReservePct] = useState("20");
  const [customSections, setCustomSections] = useState<CustomReportSection[]>([
    ...customReportSections,
  ]);
  const [customTitle, setCustomTitle] = useState("");

  // Preview & feedback state
  const [preview, setPreview] = useState<AdminReportData | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Revision state
  const [revising, setRevising] = useState<AdminReportRecordSummary | null>(null);
  const [revisionReason, setRevisionReason] = useState("");

  // History state
  const [history, setHistory] = useState<AdminReportRecordList | null>(null);
  const [historyType, setHistoryType] = useState<"" | ReportType>("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Expenses state
  const [expenses, setExpenses] = useState<AdminExpenseList | null>(null);
  const [loadingExpenses, setLoadingExpenses] = useState(false);
  const [expIncludeVoided, setExpIncludeVoided] = useState(false);
  const [expDate, setExpDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("hosting");
  const [expDesc, setExpDesc] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expRef, setExpRef] = useState("");
  const [savingExpense, setSavingExpense] = useState(false);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const copy = getReportCopy(docLang);
  const euro = (cents: number) => formatEuroForLang(cents, docLang);
  const taxReserveBps = Math.max(
    0,
    Math.min(6000, Math.round((Number(taxReservePct) || 0) * 100)),
  );

  useEffect(() => {
    void fetchAdminProducerOptions(true)
      .then((list) => setProducers(list))
      .catch(() => {
        // Producer dropdown remains empty if RPC unavailable.
      });
  }, []);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    setError("");
    try {
      const res = await listAdminReportRecords({
        type: historyType || null,
        limit: 25,
        offset: 0,
      });
      setHistory(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("No se pudo cargar el historial."));
    } finally {
      setLoadingHistory(false);
    }
  }, [historyType]);

  const loadExpenses = useCallback(async () => {
    setLoadingExpenses(true);
    setError("");
    try {
      const res = await listAdminExpenses({
        includeVoided: expIncludeVoided,
        limit: 50,
        offset: 0,
      });
      setExpenses(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("No se pudieron cargar los gastos."));
    } finally {
      setLoadingExpenses(false);
    }
  }, [expIncludeVoided]);

  useEffect(() => {
    if (tab === "history") void loadHistory();
    if (tab === "expenses") void loadExpenses();
  }, [tab, loadHistory, loadExpenses]);

  const applyMonthPreset = (offsetMonths: number) => {
    const now = new Date();
    const target = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offsetMonths, 1));
    const p = defaultMonthPeriod(target);
    setPeriodFrom(p.from);
    setPeriodTo(p.to);
    setPreview(null);
  };

  const toggleCustomSection = (sec: CustomReportSection) => {
    setCustomSections((prev) =>
      prev.includes(sec) ? prev.filter((item) => item !== sec) : [...prev, sec],
    );
  };

  const handlePreview = async (event?: FormEvent) => {
    event?.preventDefault();
    setError("");
    setNotice("");
    if (reportType === "producer_statement" && !producerId) {
      setError(t("Selecciona un productor para generar su extracto mensual."));
      return;
    }
    if (reportType === "custom" && customSections.length === 0) {
      setError(t("Selecciona al menos una sección para el informe personalizado."));
      return;
    }
    setLoadingPreview(true);
    try {
      const data = await fetchAdminReportData({
        type: reportType,
        from: periodFrom,
        to: periodTo,
        producerId: producerId || null,
        status: statusFilter || null,
        operationType: operationType || null,
        includeExamples,
        taxReserveBps: reportType === "monthly_summary" ? taxReserveBps : 0,
        sections: customSections,
      });
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : t("No se pudo obtener la vista previa."));
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleGeneratePdf = async () => {
    setError("");
    setNotice("");
    if (reportType === "producer_statement" && !producerId) {
      setError(t("Selecciona un productor para emitir su extracto."));
      return;
    }
    if (revising && revisionReason.trim().length < 3) {
      setError(t("Indica el motivo de la corrección (mínimo 3 caracteres)."));
      return;
    }
    setGenerating(true);
    try {
      const title =
        customTitle.trim() || copy.types[reportType].title;
      const saved = await createAdminReportRecord({
        type: reportType,
        language: docLang,
        from: periodFrom,
        to: periodTo,
        title,
        producerId: producerId || null,
        status: statusFilter || null,
        operationType: operationType || null,
        includeExamples,
        taxReserveBps: reportType === "monthly_summary" ? taxReserveBps : 0,
        sections: customSections,
        supersedesId: revising?.id ?? null,
        reason: revising ? revisionReason.trim() : "",
      });
      const fileName = await downloadReportPdf({
        reportNumber: saved.report_number,
        reportType: saved.report_type,
        version: saved.version,
        language: saved.language,
        periodFrom: saved.period_from,
        periodTo: saved.period_to,
        title: saved.title,
        issuedAt: saved.created_at,
        contentSha256: saved.content_sha256,
        reason: saved.reason,
        actorRef: saved.actor_ref,
        taxReserveBps: saved.tax_reserve_bps,
        snapshot: saved.payload_snapshot,
      });
      setNotice(
        t("Informe guardado ({num}, v{ver}) y descargado como {file}.", {
          num: saved.report_number,
          ver: saved.version,
          file: fileName,
        }),
      );
      setRevising(null);
      setRevisionReason("");
      setPreview(saved.payload_snapshot);
      if (tab === "history") void loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("No se pudo generar el PDF."));
    } finally {
      setGenerating(false);
    }
  };

  const handleRedownload = async (item: AdminReportRecordSummary) => {
    setError("");
    setNotice("");
    setDownloadingId(item.id);
    try {
      const full = await getAdminReportRecord(item.id);
      const fileName = await downloadReportPdf({
        reportNumber: full.report_number,
        reportType: full.report_type,
        version: full.version,
        language: full.language,
        periodFrom: full.period_from,
        periodTo: full.period_to,
        title: full.title,
        issuedAt: full.created_at,
        contentSha256: full.content_sha256,
        reason: full.reason,
        actorRef: full.actor_ref,
        taxReserveBps: full.tax_reserve_bps,
        snapshot: full.payload_snapshot,
      });
      setNotice(t("PDF regenerado desde instantánea inmutable: {file}.", { file: fileName }));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("No se pudo descargar el informe."));
    } finally {
      setDownloadingId(null);
    }
  };

  const startRevision = (item: AdminReportRecordSummary) => {
    setReportType(item.report_type);
    setDocLang(item.language);
    setPeriodFrom(item.period_from);
    setPeriodTo(item.period_to);
    setProducerId(item.producer_id ?? "");
    setTaxReservePct(String((item.tax_reserve_bps || 0) / 100));
    setCustomTitle(item.title);
    setRevising(item);
    setRevisionReason("");
    setPreview(null);
    setTab("generator");
  };

  const handleAddExpense = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const parsed = Number(expAmount.replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(t("Introduce un importe válido mayor que 0 €."));
      return;
    }
    setSavingExpense(true);
    try {
      await addAdminExpense({
        expenseDate: expDate,
        category: expCategory,
        description: expDesc,
        amountCents: Math.round(parsed * 100),
        reference: expRef,
      });
      setExpDesc("");
      setExpAmount("");
      setExpRef("");
      setNotice(t("Gasto registrado en el libro interno."));
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("No se pudo guardar el gasto."));
    } finally {
      setSavingExpense(false);
    }
  };

  const handleVoidExpense = async (id: string) => {
    setError("");
    setNotice("");
    if (voidReason.trim().length < 3) {
      setError(t("Indica un motivo de anulación (mínimo 3 caracteres)."));
      return;
    }
    try {
      await voidAdminExpense(id, voidReason);
      setVoidingId(null);
      setVoidReason("");
      setNotice(t("Gasto anulado (conservado en historial)."));
      await loadExpenses();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("No se pudo anular el gasto."));
    }
  };

  const renderPreviewContent = (data: AdminReportData) => {
    const body = data.data;
    const cfg = data.commission_config;
    return (
      <div className="adm-rep-preview-body">
        <div className="adm-rep-preview-head">
          <div>
            <h3>{copy.types[data.report_type].title}</h3>
            <p className="admin-card-detail">
              {data.period_from} — {data.period_to} · {docLang.toUpperCase()} ·{" "}
              {data.examples_included ? copy.examplesIncluded : copy.examplesExcluded}
            </p>
          </div>
          {!cfg.commission_active && (
            <span className="admin-severity warn">{copy.commissionNotActive}</span>
          )}
        </div>

        {!cfg.commission_active && (
          <div className="admin-alert">
            <AlertCircle size={16} aria-hidden="true" />
            <span>
              {copy.commissionNotActive}: {copy.noteRateZero}
            </span>
          </div>
        )}

        {data.report_type === "monthly_summary" && (() => {
          const rev = asObj(body.platform_revenue);
          const salesCtx = asObj(body.producer_sales_context);
          const exp = asObj(body.expenses);
          const res = asObj(body.result);
          const comp = asArr(body.monthly_comparison);
          const annual = asObj(body.annual_summary);
          return (
            <>
              <div className="admin-alert info">
                <span>{copy.disclaimers.monthlySummary}</span>
              </div>
              <div className="adm-rep-kpi-grid">
                <div className="adm-rep-kpi">
                  <span>{copy.fields.ownRevenue}</span>
                  <strong className="admin-tabular">{euro(asNum(rev.own_revenue_cents))}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.commissionCollected}</span>
                  <strong className="admin-tabular">
                    {euro(asNum(rev.commission_collected_cents))}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.commissionPending}</span>
                  <strong className="admin-tabular">
                    {euro(asNum(rev.commission_pending_cents))}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.expensesRecorded}</span>
                  <strong className="admin-tabular">{euro(asNum(exp.total_cents))}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.resultBeforeTax}</span>
                  <strong className="admin-tabular">{euro(asNum(res.before_tax_cents))}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>
                    {copy.fields.taxReserve} ({((asNum(res.tax_reserve_bps) || 0) / 100).toFixed(1)} %)
                  </span>
                  <strong className="admin-tabular">{euro(asNum(res.tax_reserve_cents))}</strong>
                </div>
                <div className="adm-rep-kpi highlight">
                  <span>{copy.fields.estimatedAvailable}</span>
                  <strong className="admin-tabular">
                    {euro(asNum(res.estimated_available_cents))}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.grossSales}</span>
                  <strong className="admin-tabular">{euro(asNum(salesCtx.gross_cents))}</strong>
                </div>
              </div>
              {asNum(exp.count) === 0 && (
                <p className="admin-card-detail">{copy.noExpenses}</p>
              )}
              {comp.length > 0 && (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{copy.fields.month}</th>
                        <th>{copy.fields.ownRevenue}</th>
                        <th>{copy.fields.commissionCollected}</th>
                        <th>{copy.fields.expensesRecorded}</th>
                        <th>{copy.fields.resultBeforeTax}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {comp.map((row) => (
                        <tr key={String(row.month)}>
                          <td className="admin-tabular">{String(row.month)}</td>
                          <td className="admin-tabular">
                            {euro(asNum(row.commission_effective_cents))}
                          </td>
                          <td className="admin-tabular">
                            {euro(asNum(row.commission_collected_cents))}
                          </td>
                          <td className="admin-tabular">{euro(asNum(row.expenses_cents))}</td>
                          <td className="admin-tabular">
                            {euro(asNum(row.result_before_tax_cents))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="adm-rep-inline-note">
                <strong>
                  {copy.sections.annualSummary} ({asNum(annual.year)}):
                </strong>{" "}
                {copy.fields.commissionRegistered}: {euro(asNum(annual.commission_effective_cents))}{" "}
                · {copy.fields.expensesRecorded}: {euro(asNum(annual.expenses_cents))} ·{" "}
                {copy.fields.resultBeforeTax}: {euro(asNum(annual.result_before_tax_cents))}
              </div>
            </>
          );
        })()}

        {data.report_type === "producer_statement" && (() => {
          const prod = asObj(body.producer);
          const ord = asObj(body.orders_summary);
          const sale = asObj(body.sales_summary);
          const comm = asObj(body.commission_summary);
          const ops = asArr(body.operations);
          return (
            <>
              <div className="adm-rep-kpi-grid">
                <div className="adm-rep-kpi">
                  <span>{copy.fields.producer}</span>
                  <strong>{String(prod.name ?? "-")}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.total}</span>
                  <strong className="admin-tabular">{asNum(ord.total)}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.grossSales}</span>
                  <strong className="admin-tabular">{euro(asNum(sale.gross_cents))}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.commission}</span>
                  <strong className="admin-tabular">
                    {comm.commission_active
                      ? euro(asNum(comm.effective_cents))
                      : copy.commissionNotActive}
                  </strong>
                </div>
              </div>
              {ops.length === 0 ? (
                <p className="admin-card-detail">{copy.noOperations}</p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{copy.fields.orderRef}</th>
                        <th>{copy.fields.date}</th>
                        <th>{copy.fields.status}</th>
                        <th>{copy.fields.amount}</th>
                        <th>{copy.fields.collectionStatus}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ops.map((op) => {
                        const cStat = String(op.commission_status ?? "not_active");
                        return (
                          <tr key={String(op.order_id)}>
                            <td className="admin-mono">{String(op.order_ref)}</td>
                            <td className="admin-tabular">
                              {String(op.created_at).slice(0, 10)}
                            </td>
                            <td>{String(op.status)}</td>
                            <td className="admin-tabular">{euro(asNum(op.total_cents))}</td>
                            <td>
                              {copy.commissionStatus[
                                cStat as keyof typeof copy.commissionStatus
                              ] ?? cStat}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="admin-alert info">
                <span>{copy.disclaimers.producerStatement}</span>
              </div>
            </>
          );
        })()}

        {data.report_type === "general" && (() => {
          const p = asObj(body.producers);
          const pd = asObj(body.products);
          const o = asObj(body.orders);
          const pk = asObj(body.pickups);
          const s = asObj(body.producer_sales);
          const r = asObj(body.platform_revenue);
          return (
            <>
              <div className="adm-rep-kpi-grid">
                <div className="adm-rep-kpi">
                  <span>{copy.sections.producers}</span>
                  <strong className="admin-tabular">
                    {asNum(p.active)} / {asNum(p.registered)}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.published}</span>
                  <strong className="admin-tabular">
                    {asNum(pd.published)} ({asNum(pd.available)})
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.received}</span>
                  <strong className="admin-tabular">
                    {asNum(o.received)} ({asNum(o.completed)} ok · {asNum(o.cancelled)} canc.)
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.sections.pickups}</span>
                  <strong className="admin-tabular">
                    {asNum(pk.completed)} / {asNum(pk.pending)} / {asNum(pk.overdue)}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.grossSales}</span>
                  <strong className="admin-tabular">{euro(asNum(s.gross_cents))}</strong>
                </div>
                <div className="adm-rep-kpi highlight">
                  <span>{copy.fields.ownRevenue}</span>
                  <strong className="admin-tabular">
                    {euro(asNum(r.commission_effective_cents))}
                  </strong>
                </div>
              </div>
              <p className="admin-card-detail">{copy.disclaimers.general}</p>
            </>
          );
        })()}

        {data.report_type === "operations_history" && (() => {
          const events = asArr(body.events);
          return events.length === 0 ? (
            <p className="admin-card-detail">{copy.noEvents}</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{copy.fields.date}</th>
                    <th>{copy.fields.operationType}</th>
                    <th>{copy.fields.status}</th>
                    <th>{copy.fields.summary}</th>
                    <th>{copy.fields.amount}</th>
                  </tr>
                </thead>
                <tbody>
                  {events.slice(0, 40).map((ev, idx) => (
                    <tr key={`${String(ev.occurred_at)}-${idx}`}>
                      <td className="admin-tabular">
                        {String(ev.occurred_at).replace("T", " ").slice(0, 16)}
                      </td>
                      <td>{copy.opTypes[String(ev.op_type)] ?? String(ev.op_type)}</td>
                      <td>{String(ev.status)}</td>
                      <td>{String(ev.summary)}</td>
                      <td className="admin-tabular">
                        {ev.amount_cents !== null && ev.amount_cents !== undefined
                          ? euro(asNum(ev.amount_cents))
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })()}

        {data.report_type === "accounting" && (() => {
          const rev = asObj(body.platform_revenue);
          const exp = asObj(body.expenses);
          const salesCtx = asObj(body.producer_sales_context);
          return (
            <>
              <div className="admin-alert info">
                <span>{copy.disclaimers.accounting}</span>
              </div>
              <div className="adm-rep-kpi-grid">
                <div className="adm-rep-kpi">
                  <span>{copy.fields.ownRevenue}</span>
                  <strong className="admin-tabular">{euro(asNum(rev.own_revenue_cents))}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.commissionInvoiced}</span>
                  <strong>{copy.unavailable}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.commissionCollected}</span>
                  <strong className="admin-tabular">
                    {euro(asNum(rev.commissions_collected_cents))}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.expensesRecorded}</span>
                  <strong className="admin-tabular">{euro(asNum(exp.total_cents))}</strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.resultBeforeTax}</span>
                  <strong className="admin-tabular">
                    {euro(asNum(body.result_before_tax_cents))}
                  </strong>
                </div>
                <div className="adm-rep-kpi">
                  <span>{copy.fields.grossSales}</span>
                  <strong className="admin-tabular">{euro(asNum(salesCtx.gross_cents))}</strong>
                </div>
              </div>
            </>
          );
        })()}

        {data.report_type === "custom" && (
          <div className="adm-rep-kpi-grid">
            {Boolean(body.producers) && (
              <div className="adm-rep-kpi">
                <span>{copy.sections.producers}</span>
                <strong className="admin-tabular">
                  {asNum(asObj(body.producers).active)} / {asNum(asObj(body.producers).registered)}
                </strong>
              </div>
            )}
            {Boolean(body.products) && (
              <div className="adm-rep-kpi">
                <span>{copy.sections.products}</span>
                <strong className="admin-tabular">
                  {asNum(asObj(body.products).published)} / {asNum(asObj(body.products).total)}
                </strong>
              </div>
            )}
            {Boolean(body.orders) && (
              <div className="adm-rep-kpi">
                <span>{copy.sections.orders}</span>
                <strong className="admin-tabular">{asNum(asObj(body.orders).received)}</strong>
              </div>
            )}
            {Boolean(body.pickups) && (
              <div className="adm-rep-kpi">
                <span>{copy.sections.pickups}</span>
                <strong className="admin-tabular">
                  {asNum(asObj(body.pickups).completed)} ok · {asNum(asObj(body.pickups).overdue)}{" "}
                  venc.
                </strong>
              </div>
            )}
            {Boolean(body.producer_sales) && (
              <div className="adm-rep-kpi">
                <span>{copy.fields.grossSales}</span>
                <strong className="admin-tabular">
                  {euro(asNum(asObj(body.producer_sales).gross_cents))}
                </strong>
              </div>
            )}
            {Boolean(body.expenses) && (
              <div className="adm-rep-kpi">
                <span>{copy.fields.expensesRecorded}</span>
                <strong className="admin-tabular">
                  {euro(asNum(asObj(body.expenses).total_cents))}
                </strong>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="adm-reports">
      <header className="admin-header">
        <div>
          <h1>{t("Informes")}</h1>
          <p>
            {t(
              "Generación real de documentos PDF desde PostgreSQL en ES, FR, EN y EU con versionado inmutable (sin costes de almacenamiento).",
            )}
          </p>
        </div>
      </header>

      <div
        className="admin-subnav"
        role="tablist"
        aria-label={t("Vistas de informes")}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "generator"}
          className={tab === "generator" ? "admin-subnav-link active" : "admin-subnav-link"}
          onClick={() => setTab("generator")}
        >
          <FilePlus2 size={15} aria-hidden="true" />
          <span>{t("Generar informe")}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "history"}
          className={tab === "history" ? "admin-subnav-link active" : "admin-subnav-link"}
          onClick={() => setTab("history")}
        >
          <History size={15} aria-hidden="true" />
          <span>{t("Historial y versiones")}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "expenses"}
          className={tab === "expenses" ? "admin-subnav-link active" : "admin-subnav-link"}
          onClick={() => setTab("expenses")}
        >
          <Receipt size={15} aria-hidden="true" />
          <span>{t("Gastos registrados")}</span>
        </button>
      </div>

      {error && (
        <div className="admin-alert error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="admin-alert success" role="status">
          <FileText size={17} aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {tab === "generator" && (
        <div className="adm-rep-stack">
          {revising && (
            <div className="admin-alert">
              <AlertCircle size={17} aria-hidden="true" />
              <span>
                {t("Creando nueva versión para {num} (v{ver} → v{next}). El documento anterior se conservará intacto.", {
                  num: revising.report_number,
                  ver: revising.version,
                  next: revising.version + 1,
                })}
              </span>
              <button
                type="button"
                className="admin-page-btn"
                onClick={() => {
                  setRevising(null);
                  setRevisionReason("");
                }}
              >
                {t("Cancelar corrección")}
              </button>
            </div>
          )}

          <section className="admin-panel">
            <h2>{t("1. Tipo de informe")}</h2>
            <div className="adm-rep-type-grid" role="radiogroup" aria-label={t("Tipo de informe")}>
              {reportTypes.map((typeKey) => {
                const selected = reportType === typeKey;
                return (
                  <button
                    key={typeKey}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={selected ? "adm-rep-type-card active" : "adm-rep-type-card"}
                    onClick={() => {
                      setReportType(typeKey);
                      setPreview(null);
                      setError("");
                    }}
                  >
                    <strong>{copy.types[typeKey].short}</strong>
                    <span>{copy.types[typeKey].desc}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <form className="admin-panel adm-rep-form" onSubmit={handlePreview}>
            <div className="adm-rep-form-head">
              <h2>{t("2. Periodo, idioma y filtros")}</h2>
              <div className="adm-rep-presets">
                <button
                  type="button"
                  className="admin-page-btn"
                  onClick={() => applyMonthPreset(0)}
                >
                  {t("Mes actual")}
                </button>
                <button
                  type="button"
                  className="admin-page-btn"
                  onClick={() => applyMonthPreset(-1)}
                >
                  {t("Mes anterior")}
                </button>
              </div>
            </div>

            <div className="adm-rep-fields">
              <label className="admin-field">
                <span>{t("Desde")}</span>
                <input
                  type="date"
                  value={periodFrom}
                  onChange={(e) => {
                    setPeriodFrom(e.target.value);
                    setPreview(null);
                  }}
                  required
                />
              </label>
              <label className="admin-field">
                <span>{t("Hasta")}</span>
                <input
                  type="date"
                  value={periodTo}
                  onChange={(e) => {
                    setPeriodTo(e.target.value);
                    setPreview(null);
                  }}
                  required
                />
              </label>
              <label className="admin-field">
                <span>{t("Idioma del documento")}</span>
                <select
                  value={docLang}
                  onChange={(e) => setDocLang(e.target.value as ReportLanguage)}
                >
                  {reportLanguages.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label}
                    </option>
                  ))}
                </select>
              </label>

              {(reportType === "producer_statement" ||
                reportType === "operations_history" ||
                reportType === "custom") && (
                <label className="admin-field">
                  <span>
                    {reportType === "producer_statement"
                      ? t("Productor (obligatorio)")
                      : t("Productor (opcional)")}
                  </span>
                  <select
                    value={producerId}
                    required={reportType === "producer_statement"}
                    onChange={(e) => {
                      setProducerId(e.target.value);
                      setPreview(null);
                    }}
                  >
                    <option value="">{t("Todos los productores")}</option>
                    {producers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.location})
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(reportType === "producer_statement" ||
                reportType === "operations_history" ||
                reportType === "custom") && (
                <label className="admin-field">
                  <span>{t("Estado de pedido")}</span>
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(
                        e.target.value as "" | "Pendiente" | "Completado" | "Cancelado",
                      );
                      setPreview(null);
                    }}
                  >
                    <option value="">{t("Todos los estados")}</option>
                    <option value="Pendiente">{t("Pendiente")}</option>
                    <option value="Completado">{t("Completado")}</option>
                    <option value="Cancelado">{t("Cancelado")}</option>
                  </select>
                </label>
              )}

              {reportType === "operations_history" && (
                <label className="admin-field">
                  <span>{t("Tipo de operación")}</span>
                  <select
                    value={operationType}
                    onChange={(e) => {
                      setOperationType(e.target.value);
                      setPreview(null);
                    }}
                  >
                    {opTypeOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {t(opt.label)}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {reportType === "monthly_summary" && (
                <label className="admin-field">
                  <span>{t("Reserva fiscal orientativa (%)")}</span>
                  <input
                    type="number"
                    min="0"
                    max="60"
                    step="0.5"
                    value={taxReservePct}
                    onChange={(e) => {
                      setTaxReservePct(e.target.value);
                      setPreview(null);
                    }}
                  />
                </label>
              )}

              <label className="admin-field">
                <span>{t("Título personalizado (opcional)")}</span>
                <input
                  type="text"
                  maxLength={160}
                  value={customTitle}
                  placeholder={copy.types[reportType].title}
                  onChange={(e) => setCustomTitle(e.target.value)}
                />
              </label>
            </div>

            {reportType === "custom" && (
              <div className="adm-rep-sections">
                <span className="adm-rep-label">{t("Bloques a incluir")}</span>
                <div className="adm-rep-checks">
                  {customReportSections.map((sec) => (
                    <label key={sec} className="adm-rep-check">
                      <input
                        type="checkbox"
                        checked={customSections.includes(sec)}
                        onChange={() => {
                          toggleCustomSection(sec);
                          setPreview(null);
                        }}
                      />
                      <span>{t(sectionLabelsMap[sec])}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <label className="adm-rep-check">
              <input
                type="checkbox"
                checked={includeExamples}
                onChange={(e) => {
                  setIncludeExamples(e.target.checked);
                  setPreview(null);
                }}
              />
              <span>{t("Incluir productores/productos de ejemplo")}</span>
            </label>

            {revising && (
              <label className="admin-field">
                <span>{t("Motivo de la nueva versión (obligatorio)")}</span>
                <input
                  type="text"
                  maxLength={400}
                  required
                  value={revisionReason}
                  placeholder={t("Ej.: Corrección tras registrar gasto de alojamiento")}
                  onChange={(e) => setRevisionReason(e.target.value)}
                />
              </label>
            )}

            <div className="admin-filter-actions">
              <button type="submit" className="admin-page-btn" disabled={loadingPreview}>
                <Eye size={16} aria-hidden="true" />
                <span>{loadingPreview ? t("Cargando…") : t("Previsualizar informe")}</span>
              </button>
              <button
                type="button"
                className="primary"
                disabled={generating || loadingPreview}
                onClick={() => void handleGeneratePdf()}
              >
                <Download size={16} aria-hidden="true" />
                <span>
                  {generating
                    ? t("Generando PDF…")
                    : revising
                      ? t("Emitir nueva versión PDF")
                      : t("Generar y descargar PDF")}
                </span>
              </button>
            </div>
          </form>

          <section className="admin-panel" aria-live="polite">
            <h2>{t("3. Previsualización")}</h2>
            {loadingPreview ? (
              <SkeletonLines />
            ) : preview ? (
              renderPreviewContent(preview)
            ) : (
              <p className="admin-card-detail">
                {t(
                  "Pulsa «Previsualizar informe» para comprobar los datos reales de PostgreSQL antes de emitir el PDF.",
                )}
              </p>
            )}
          </section>
        </div>
      )}

      {tab === "history" && (
        <section className="admin-panel">
          <div className="adm-rep-form-head">
            <div>
              <h2>{t("Historial y versiones de informes")}</h2>
              <p className="admin-card-detail">
                {t(
                  "Cada versión conserva una instantánea inmutable en PostgreSQL (0 € de almacenamiento). El PDF se regenera de forma determinista al descargar.",
                )}
              </p>
            </div>
            <div className="admin-filter-actions">
              <select
                aria-label={t("Filtrar por tipo")}
                value={historyType}
                onChange={(e) => setHistoryType(e.target.value as "" | ReportType)}
              >
                <option value="">{t("Todos los tipos")}</option>
                {reportTypes.map((tk) => (
                  <option key={tk} value={tk}>
                    {copy.types[tk].short}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="admin-page-btn"
                onClick={() => void loadHistory()}
                disabled={loadingHistory}
              >
                <RefreshCw size={15} aria-hidden="true" />
                <span>{t("Actualizar")}</span>
              </button>
            </div>
          </div>

          {loadingHistory ? (
            <SkeletonLines />
          ) : !history || history.items.length === 0 ? (
            <p className="admin-card-detail">
              {t("Aún no se ha emitido ningún informe.")}
            </p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("Número")}</th>
                    <th>{t("Tipo")}</th>
                    <th>{t("Versión")}</th>
                    <th>{t("Periodo")}</th>
                    <th>{t("Idioma")}</th>
                    <th>{t("Fecha")}</th>
                    <th>{t("Acciones")}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="admin-mono">{item.report_number}</div>
                        <div className="admin-card-detail admin-mono">
                          SHA: {item.content_sha256.slice(0, 12)}
                        </div>
                      </td>
                      <td>
                        <div>{copy.types[item.report_type].short}</div>
                        {item.producer_name && (
                          <div className="admin-card-detail">{item.producer_name}</div>
                        )}
                      </td>
                      <td className="admin-tabular">
                        v{item.version}
                        {item.reason && (
                          <div className="admin-card-detail">{item.reason}</div>
                        )}
                      </td>
                      <td className="admin-tabular">
                        {item.period_from} — {item.period_to}
                      </td>
                      <td>{item.language.toUpperCase()}</td>
                      <td className="admin-tabular">{formatDateTime(item.created_at)}</td>
                      <td>
                        <div className="admin-filter-actions">
                          <button
                            type="button"
                            className="admin-page-btn"
                            disabled={downloadingId === item.id}
                            onClick={() => void handleRedownload(item)}
                          >
                            <Download size={14} aria-hidden="true" />
                            <span>{t("Descargar")}</span>
                          </button>
                          <button
                            type="button"
                            className="admin-page-btn"
                            onClick={() => startRevision(item)}
                          >
                            <span>{t("Corregir (nueva versión)")}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "expenses" && (
        <div className="adm-rep-stack">
          <form className="admin-panel adm-rep-form" onSubmit={handleAddExpense}>
            <h2>{t("Registrar gasto real")}</h2>
            <p className="admin-card-detail">
              {t(
                "Libro interno opcional utilizado en «Mi resumen mensual» y «Informe para gestoría». No se precarga ningún gasto ficticio.",
              )}
            </p>
            <div className="adm-rep-fields">
              <label className="admin-field">
                <span>{t("Fecha")}</span>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>{t("Categoría")}</span>
                <select
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                >
                  {expenseCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {copy.categories[cat]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="admin-field">
                <span>{t("Descripción")}</span>
                <input
                  type="text"
                  maxLength={200}
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>{t("Importe (€)")}</span>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>{t("Referencia (opcional)")}</span>
                <input
                  type="text"
                  maxLength={120}
                  value={expRef}
                  onChange={(e) => setExpRef(e.target.value)}
                />
              </label>
            </div>
            <div className="admin-filter-actions">
              <button type="submit" className="primary" disabled={savingExpense}>
                <Plus size={16} aria-hidden="true" />
                <span>{savingExpense ? t("Guardando…") : t("Añadir gasto")}</span>
              </button>
            </div>
          </form>

          <section className="admin-panel">
            <div className="adm-rep-form-head">
              <div>
                <h2>{t("Gastos registrados")}</h2>
                {expenses && (
                  <p className="admin-card-detail admin-tabular">
                    {t("Total activo: {total}", {
                      total: euro(expenses.active_total_cents),
                    })}
                  </p>
                )}
              </div>
              <label className="adm-rep-check">
                <input
                  type="checkbox"
                  checked={expIncludeVoided}
                  onChange={(e) => setExpIncludeVoided(e.target.checked)}
                />
                <span>{t("Mostrar anulados")}</span>
              </label>
            </div>

            {loadingExpenses ? (
              <SkeletonLines />
            ) : !expenses || expenses.items.length === 0 ? (
              <p className="admin-card-detail">{copy.noExpenses}</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{t("Fecha")}</th>
                      <th>{t("Categoría")}</th>
                      <th>{t("Descripción")}</th>
                      <th>{t("Importe")}</th>
                      <th>{t("Estado")}</th>
                      <th>{t("Acción")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.items.map((exp) => (
                      <tr key={exp.id}>
                        <td className="admin-tabular">{exp.expense_date}</td>
                        <td>{copy.categories[exp.category]}</td>
                        <td>
                          <div>{exp.description}</div>
                          {exp.reference && (
                            <div className="admin-card-detail">{exp.reference}</div>
                          )}
                        </td>
                        <td className="admin-tabular">{euro(exp.amount_cents)}</td>
                        <td>
                          {exp.voided_at ? (
                            <span className="admin-status-text off">
                              {t("Anulado")} ({exp.void_reason})
                            </span>
                          ) : (
                            <span className="admin-status-text on">{t("Activo")}</span>
                          )}
                        </td>
                        <td>
                          {!exp.voided_at && (
                            voidingId === exp.id ? (
                              <div className="admin-filter-actions">
                                <input
                                  type="text"
                                  placeholder={t("Motivo")}
                                  value={voidReason}
                                  onChange={(e) => setVoidReason(e.target.value)}
                                />
                                <button
                                  type="button"
                                  className="admin-page-btn"
                                  onClick={() => void handleVoidExpense(exp.id)}
                                >
                                  {t("Confirmar")}
                                </button>
                                <button
                                  type="button"
                                  className="admin-page-btn"
                                  onClick={() => {
                                    setVoidingId(null);
                                    setVoidReason("");
                                  }}
                                >
                                  {t("Cancelar")}
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setVoidingId(exp.id)}
                              >
                                {t("Anular")}
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
