import type { jsPDF } from "jspdf";
import type { AdminReportData } from "./admin-reports";
import { formatEuroForLang } from "./admin-reports";
import { getReportCopy, type ReportCopy, type ReportLanguage, type ReportType } from "./admin-reports-i18n";

export interface ReportPdfInput {
  reportNumber: string;
  reportType: ReportType;
  version: number;
  language: ReportLanguage;
  periodFrom: string;
  periodTo: string;
  title: string;
  issuedAt: string;
  contentSha256?: string;
  reason?: string;
  actorRef?: string;
  taxReserveBps?: number;
  snapshot: AdminReportData;
}

const FOREST: [number, number, number] = [27, 67, 50];
const FOREST_SOFT: [number, number, number] = [236, 243, 239];
const INK: [number, number, number] = [17, 24, 39];
const MUTED: [number, number, number] = [91, 100, 114];
const BORDER: [number, number, number] = [229, 231, 235];
const SUBTLE: [number, number, number] = [249, 250, 251];
const WARN_BG: [number, number, number] = [255, 251, 235];
const WARN_BORDER: [number, number, number] = [253, 230, 138];
const WARN_INK: [number, number, number] = [146, 64, 14];

function safeText(raw: unknown): string {
  if (raw === null || raw === undefined) return "—";
  return String(raw)
    .replace(/\u2026/g, "...")
    .replace(/\u2605/g, "*")
    .replace(/\u2014/g, "-")
    .replace(/\u2013/g, "-");
}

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

function formatUtcDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return safeText(iso);
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function formatShortDate(iso: unknown): string {
  if (!iso) return "-";
  const str = String(iso);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return safeText(str);
  return d.toISOString().slice(0, 10);
}

async function tryLoadLogoDataUrl(): Promise<string | null> {
  if (typeof window === "undefined" || typeof fetch !== "function") return null;
  try {
    const res = await fetch("/brand/logo-wordmark.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateReportPdfDoc(input: ReportPdfInput): Promise<{
  doc: jsPDF;
  bytes: Uint8Array;
  fileName: string;
}> {
  const [{ jsPDF: JsPDF }, autoTableMod] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const autoTable = autoTableMod.default;
  const copy: ReportCopy = getReportCopy(input.language);
  const euro = (cents: number) => safeText(formatEuroForLang(cents, input.language));

  const doc = new JsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 22) {
      doc.addPage();
      y = 18;
    }
  };

  const drawSectionTitle = (label: string) => {
    ensureSpace(14);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(...FOREST);
    doc.text(safeText(label), marginX, y);
    y += 2;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.3);
    doc.line(marginX, y, pageW - marginX, y);
    y += 5;
  };

  const drawNoticeBox = (text: string, warning = false) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    const lines = doc.splitTextToSize(safeText(text), contentW - 8);
    const boxH = lines.length * 4 + 6;
    ensureSpace(boxH + 4);
    doc.setFillColor(...(warning ? WARN_BG : SUBTLE));
    doc.setDrawColor(...(warning ? WARN_BORDER : BORDER));
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, y, contentW, boxH, 1.5, 1.5, "FD");
    doc.setTextColor(...(warning ? WARN_INK : MUTED));
    doc.text(lines, marginX + 4, y + 4.8);
    y += boxH + 5;
  };

  const drawKvTable = (rows: [string, string][]) => {
    if (rows.length === 0) return;
    ensureSpace(18);
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX, bottom: 20 },
      body: rows.map(([k, v]) => [safeText(k), safeText(v)]),
      theme: "plain",
      styles: {
        font: "helvetica",
        fontSize: 8.8,
        cellPadding: { top: 2.2, right: 3, bottom: 2.2, left: 3 },
        textColor: INK,
        lineColor: BORDER,
        lineWidth: 0.15,
      },
      alternateRowStyles: { fillColor: SUBTLE },
      columnStyles: {
        0: { cellWidth: contentW * 0.64, textColor: MUTED },
        1: { cellWidth: contentW * 0.36, halign: "right", fontStyle: "bold" },
      },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
  };

  // Top forest header strip
  doc.setFillColor(...FOREST);
  doc.rect(0, 0, pageW, 24, "F");

  const logoData = await tryLoadLogoDataUrl();
  if (logoData) {
    try {
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(marginX, 5.5, 30, 13, 1.5, 1.5, "F");
      doc.addImage(logoData, "PNG", marginX + 2.5, 7.5, 25, 9);
    } catch {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(255, 255, 255);
      doc.text("UZTA", marginX, 15);
    }
  } else {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text("UZTA", marginX, 14.5);
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(220, 235, 226);
  doc.text(safeText(copy.brandSubtitle), logoData ? marginX + 34 : marginX + 18, 13.5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text(safeText(input.reportNumber), pageW - marginX, 10.5, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.8);
  doc.setTextColor(220, 235, 226);
  doc.text(
    safeText(`${copy.versionLabel}: v${input.version}  |  ${input.language.toUpperCase()}`),
    pageW - marginX,
    15.5,
    { align: "right" },
  );

  // Title & Metadata block
  y = 32;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  doc.text(safeText(copy.types[input.reportType].title), marginX, y);
  y += 5.5;

  if (input.title && input.title.toUpperCase() !== copy.types[input.reportType].title.toUpperCase()) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(...MUTED);
    doc.text(safeText(input.title), marginX, y);
    y += 5;
  }

  doc.setFillColor(...SUBTLE);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(marginX, y, contentW, input.reason ? 20 : 15, 1.5, 1.5, "FD");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text(
    safeText(`${copy.periodLabel}: ${input.periodFrom} - ${input.periodTo}`),
    marginX + 3.5,
    y + 5.5,
  );
  doc.text(
    safeText(`${copy.issuedLabel}: ${formatUtcDate(input.issuedAt)}`),
    marginX + contentW * 0.5,
    y + 5.5,
  );
  doc.text(
    safeText(
      input.snapshot.examples_included ? copy.examplesIncluded : copy.examplesExcluded,
    ),
    marginX + 3.5,
    y + 10.5,
  );
  if (input.actorRef) {
    doc.text(safeText(`Admin: ${input.actorRef}`), marginX + contentW * 0.5, y + 10.5);
  }
  if (input.reason) {
    doc.text(
      safeText(`Motivo v${input.version}: ${input.reason}`),
      marginX + 3.5,
      y + 15.5,
    );
  }
  y += (input.reason ? 20 : 15) + 5;

  // Commission active / inactive banner
  const cfg = input.snapshot.commission_config;
  if (!cfg.commission_active) {
    drawNoticeBox(`${copy.commissionNotActive} — ${copy.noteRateZero}`, true);
  }

  const data = input.snapshot.data;

  // Type-specific rendering
  if (input.reportType === "general") {
    const producers = asObj(data.producers);
    const products = asObj(data.products);
    const orders = asObj(data.orders);
    const pickups = asObj(data.pickups);
    const sales = asObj(data.producer_sales);
    const revenue = asObj(data.platform_revenue);
    const incidents = asObj(data.incidents);
    const series = asArr(data.monthly_series);

    drawSectionTitle(copy.sections.producers);
    drawKvTable([
      [copy.fields.registered, String(asNum(producers.registered))],
      [copy.fields.active, String(asNum(producers.active))],
      [copy.fields.inactive, String(asNum(producers.inactive))],
    ]);

    drawSectionTitle(copy.sections.products);
    drawKvTable([
      [copy.fields.total, String(asNum(products.total))],
      [copy.fields.published, String(asNum(products.published))],
      [copy.fields.available, String(asNum(products.available))],
    ]);

    drawSectionTitle(`${copy.sections.orders} / ${copy.sections.pickups}`);
    drawKvTable([
      [copy.fields.received, String(asNum(orders.received))],
      [copy.fields.pending, String(asNum(orders.pending))],
      [copy.fields.completed, String(asNum(orders.completed))],
      [copy.fields.cancelled, String(asNum(orders.cancelled))],
      [`${copy.sections.pickups}: ${copy.fields.completed}`, String(asNum(pickups.completed))],
      [`${copy.sections.pickups}: ${copy.fields.pending}`, String(asNum(pickups.pending))],
      [`${copy.sections.pickups}: ${copy.fields.overdue}`, String(asNum(pickups.overdue))],
    ]);

    drawSectionTitle(copy.sections.producerSales);
    drawNoticeBox(copy.noteSeparation, false);
    drawKvTable([
      [copy.fields.salesCount, String(asNum(sales.sales_count))],
      [copy.fields.voidedSales, String(asNum(sales.voided_sales_count))],
      [copy.fields.grossSales, euro(asNum(sales.gross_cents))],
      [copy.fields.sellerNet, euro(asNum(sales.seller_net_cents))],
    ]);

    drawSectionTitle(copy.sections.platformRevenue);
    drawKvTable([
      [copy.fields.commissionBase, euro(asNum(revenue.commission_base_cents))],
      [copy.fields.adjustments, euro(asNum(revenue.commission_adjusted_cents))],
      [copy.fields.ownRevenue, euro(asNum(revenue.commission_effective_cents))],
      [copy.fields.commissionCollected, euro(asNum(revenue.commission_collected_cents))],
      [copy.fields.commissionPending, euro(asNum(revenue.commission_pending_cents))],
      [copy.fields.expensesRecorded, euro(asNum(revenue.expenses_cents))],
    ]);

    drawSectionTitle(copy.sections.incidents);
    drawKvTable([
      [copy.fields.overflowOpen, String(asNum(incidents.overflow_open))],
      [copy.fields.overflowResolved, String(asNum(incidents.overflow_resolved))],
      [copy.fields.lowReviews, String(asNum(incidents.low_reviews))],
    ]);

    if (series.length > 0) {
      drawSectionTitle(copy.sections.evolution);
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.month),
          safeText(copy.sections.orders),
          safeText(copy.fields.salesCount),
          safeText(copy.fields.grossSales),
          safeText(copy.fields.ownRevenue),
        ]],
        body: series.map((m) => [
          safeText(m.month),
          String(asNum(m.orders_count)),
          String(asNum(m.sales_count)),
          euro(asNum(m.gross_cents)),
          euro(asNum(m.commission_effective_cents)),
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 8 },
        styles: { fontSize: 8, cellPadding: 2, textColor: INK },
        columnStyles: {
          1: { halign: "right" },
          2: { halign: "right" },
          3: { halign: "right" },
          4: { halign: "right" },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawNoticeBox(copy.disclaimers.general, false);
  } else if (input.reportType === "monthly_summary") {
    const rev = asObj(data.platform_revenue);
    const salesCtx = asObj(data.producer_sales_context);
    const exp = asObj(data.expenses);
    const expItems = asArr(exp.items);
    const res = asObj(data.result);
    const comp = asArr(data.monthly_comparison);
    const annual = asObj(data.annual_summary);
    const taxPct = ((asNum(res.tax_reserve_bps) || 0) / 100).toFixed(2) + " %";

    drawNoticeBox(copy.disclaimers.monthlySummary, true);

    drawSectionTitle(copy.sections.platformRevenue);
    drawKvTable([
      [copy.fields.ownRevenue, euro(asNum(rev.own_revenue_cents))],
      [copy.fields.commissionRegistered, euro(asNum(rev.commission_registered_cents))],
      [copy.fields.commissionCollected, euro(asNum(rev.commission_collected_cents))],
      [copy.fields.commissionPending, euro(asNum(rev.commission_pending_cents))],
      [copy.fields.adjustments, euro(asNum(rev.commission_adjusted_cents))],
      [copy.fields.voidedSales, String(asNum(rev.voided_sales_count))],
      [`(${copy.fields.grossSales})`, euro(asNum(salesCtx.gross_cents))],
    ]);

    drawSectionTitle(copy.sections.expenses);
    if (expItems.length === 0) {
      drawNoticeBox(copy.noExpenses, false);
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.date),
          safeText(copy.fields.category),
          safeText(copy.fields.description),
          safeText(copy.fields.amount),
        ]],
        body: expItems.map((item) => [
          formatShortDate(item.expense_date),
          safeText(copy.categories[String(item.category)] ?? item.category),
          safeText(item.description),
          euro(asNum(item.amount_cents)),
        ]),
        foot: [[
          "",
          "",
          safeText(copy.fields.total),
          euro(asNum(exp.total_cents)),
        ]],
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 8 },
        footStyles: { fillColor: FOREST_SOFT, textColor: INK, fontStyle: "bold", fontSize: 8.2 },
        styles: { fontSize: 8, cellPadding: 2, textColor: INK },
        columnStyles: { 3: { halign: "right" } },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawSectionTitle(copy.sections.result);
    drawKvTable([
      [copy.fields.resultBeforeTax, euro(asNum(res.before_tax_cents))],
      [copy.fields.cashResultBeforeTax, euro(asNum(res.cash_before_tax_cents))],
      [`${copy.fields.taxReserve} (${taxPct})`, euro(asNum(res.tax_reserve_cents))],
      [copy.fields.estimatedAvailable, euro(asNum(res.estimated_available_cents))],
      [copy.fields.cashEstimatedAvailable, euro(asNum(res.cash_estimated_available_cents))],
    ]);

    if (comp.length > 0) {
      drawSectionTitle(copy.sections.comparison);
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.month),
          safeText(copy.fields.ownRevenue),
          safeText(copy.fields.commissionCollected),
          safeText(copy.fields.expensesRecorded),
          safeText(copy.fields.resultBeforeTax),
        ]],
        body: comp.map((m) => [
          safeText(m.month),
          euro(asNum(m.commission_effective_cents)),
          euro(asNum(m.commission_collected_cents)),
          euro(asNum(m.expenses_cents)),
          euro(asNum(m.result_before_tax_cents)),
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.8 },
        styles: { fontSize: 7.8, cellPadding: 1.9, textColor: INK },
        columnStyles: {
          1: { halign: "right" },
          2: { halign: "right" },
          3: { halign: "right" },
          4: { halign: "right" },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawSectionTitle(`${copy.sections.annualSummary} (${asNum(annual.year)})`);
    drawKvTable([
      [copy.fields.salesCount, String(asNum(annual.sales_count))],
      [copy.fields.grossSales, euro(asNum(annual.producer_gross_cents))],
      [copy.fields.commissionRegistered, euro(asNum(annual.commission_effective_cents))],
      [copy.fields.commissionCollected, euro(asNum(annual.commission_collected_cents))],
      [copy.fields.commissionPending, euro(asNum(annual.commission_pending_cents))],
      [copy.fields.expensesRecorded, euro(asNum(annual.expenses_cents))],
      [copy.fields.resultBeforeTax, euro(asNum(annual.result_before_tax_cents))],
      [copy.fields.cashResultBeforeTax, euro(asNum(annual.cash_result_before_tax_cents))],
    ]);
  } else if (input.reportType === "producer_statement") {
    const prod = asObj(data.producer);
    const ordSum = asObj(data.orders_summary);
    const pickSum = asObj(data.pickups_summary);
    const saleSum = asObj(data.sales_summary);
    const commSum = asObj(data.commission_summary);
    const ops = asArr(data.operations);
    const incs = asArr(data.incidents);

    drawSectionTitle(copy.sections.producerInfo);
    drawKvTable([
      [copy.fields.producer, safeText(prod.name)],
      [copy.fields.reference, safeText(prod.ref)],
      [copy.fields.location, safeText(prod.location)],
      [
        copy.fields.sellerType,
        prod.seller_type === "professional"
          ? copy.fields.professional
          : prod.seller_type === "private"
            ? copy.fields.privateSeller
            : "-",
      ],
      [copy.fields.ecological, prod.ecological ? copy.yes : copy.no],
      [copy.fields.status, prod.active ? copy.fields.active : copy.fields.inactive],
    ]);

    drawSectionTitle(copy.sections.operations);
    drawKvTable([
      [copy.fields.total, String(asNum(ordSum.total))],
      [copy.fields.completed, String(asNum(ordSum.completed))],
      [copy.fields.cancelled, String(asNum(ordSum.cancelled))],
      [`${copy.sections.pickups}: ${copy.fields.completed}`, String(asNum(pickSum.completed))],
      [`${copy.sections.pickups}: ${copy.fields.pending}`, String(asNum(pickSum.pending))],
      [`${copy.sections.pickups}: ${copy.fields.overdue}`, String(asNum(pickSum.overdue))],
      [copy.fields.grossSales, euro(asNum(saleSum.gross_cents))],
      [copy.fields.sellerNet, euro(asNum(saleSum.seller_net_cents))],
      [copy.fields.commissionBase, euro(asNum(commSum.base_cents))],
      [
        copy.fields.commission,
        commSum.commission_active
          ? euro(asNum(commSum.effective_cents))
          : copy.commissionNotActive,
      ],
      [copy.fields.commissionCollected, euro(asNum(commSum.collected_cents))],
      [copy.fields.commissionPending, euro(asNum(commSum.pending_cents))],
    ]);

    if (ops.length === 0) {
      drawNoticeBox(copy.noOperations, false);
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.orderRef),
          safeText(copy.fields.date),
          safeText(copy.fields.status),
          safeText(copy.fields.productsList),
          safeText(copy.fields.amount),
          safeText(copy.fields.collectionStatus),
        ]],
        body: ops.map((op) => {
          const lines = asArr(op.items)
            .map(
              (li) =>
                `${asNum(li.quantity)} ${safeText(li.unit)} ${safeText(li.product_name)} (${euro(asNum(li.unit_price_cents))})`,
            )
            .join("\n");
          const cStat = String(op.commission_status ?? "not_active");
          return [
            safeText(op.order_ref),
            formatShortDate(op.created_at),
            safeText(op.status),
            safeText(lines || "-"),
            euro(asNum(op.total_cents)),
            safeText(
              copy.commissionStatus[cStat as keyof typeof copy.commissionStatus] ?? cStat,
            ),
          ];
        }),
        foot: [[
          "",
          "",
          "",
          safeText(copy.fields.grossSales),
          euro(asNum(saleSum.gross_cents)),
          "",
        ]],
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.4 },
        footStyles: { fillColor: FOREST_SOFT, textColor: INK, fontStyle: "bold", fontSize: 7.8 },
        styles: { fontSize: 7.2, cellPadding: 1.8, textColor: INK, overflow: "linebreak" },
        columnStyles: {
          0: { cellWidth: 24 },
          1: { cellWidth: 18 },
          2: { cellWidth: 18 },
          3: { cellWidth: 62 },
          4: { cellWidth: 24, halign: "right" },
          5: { cellWidth: 36 },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawSectionTitle(copy.sections.incidents);
    if (incs.length === 0) {
      drawNoticeBox(copy.noIncidents, false);
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.date),
          safeText(copy.fields.operationType),
          safeText(copy.fields.orderRef),
          safeText(copy.fields.summary),
          safeText(copy.fields.status),
        ]],
        body: incs.map((inc) => [
          formatShortDate(inc.created_at),
          safeText(inc.kind),
          safeText(inc.order_ref),
          safeText(inc.detail),
          inc.resolved ? copy.fields.completed : copy.fields.pending,
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.8 },
        styles: { fontSize: 7.8, cellPadding: 1.8, textColor: INK },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawNoticeBox(copy.disclaimers.producerStatement, true);
  } else if (input.reportType === "operations_history") {
    const events = asArr(data.events);
    drawSectionTitle(copy.sections.operations);
    if (events.length === 0) {
      drawNoticeBox(copy.noEvents, false);
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.date),
          safeText(copy.fields.operationType),
          safeText(copy.fields.status),
          safeText(copy.fields.producer),
          safeText(copy.fields.summary),
          safeText(copy.fields.amount),
        ]],
        body: events.map((ev) => [
          formatUtcDate(String(ev.occurred_at)).slice(0, 16),
          safeText(copy.opTypes[String(ev.op_type)] ?? ev.op_type),
          safeText(ev.status),
          safeText(ev.producer_name ?? "-"),
          safeText(ev.summary),
          ev.amount_cents !== null && ev.amount_cents !== undefined
            ? euro(asNum(ev.amount_cents))
            : "-",
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.4 },
        styles: { fontSize: 7.2, cellPadding: 1.7, textColor: INK },
        columnStyles: { 5: { halign: "right" } },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }
  } else if (input.reportType === "accounting") {
    const rev = asObj(data.platform_revenue);
    const salesCtx = asObj(data.producer_sales_context);
    const exp = asObj(data.expenses);
    const expItems = asArr(exp.items);
    const lines = asArr(data.reconciliation_lines);
    const annual = asObj(data.annual_summary);
    const comp = asArr(data.monthly_summary);

    drawNoticeBox(copy.disclaimers.accounting, true);

    drawSectionTitle(copy.sections.platformRevenue);
    drawKvTable([
      [copy.fields.ownRevenue, euro(asNum(rev.own_revenue_cents))],
      [copy.fields.commissionGenerated, euro(asNum(rev.commissions_generated_cents))],
      [copy.fields.commissionInvoiced, copy.unavailable],
      [copy.fields.commissionCollected, euro(asNum(rev.commissions_collected_cents))],
      [copy.fields.commissionPending, euro(asNum(rev.commissions_pending_cents))],
      [copy.fields.adjustments, euro(asNum(rev.adjustments_cents))],
      [copy.fields.expensesRecorded, euro(asNum(exp.total_cents))],
      [copy.fields.resultBeforeTax, euro(asNum(data.result_before_tax_cents))],
      [copy.fields.cashResultBeforeTax, euro(asNum(data.cash_result_before_tax_cents))],
      [`(${copy.fields.grossSales})`, euro(asNum(salesCtx.gross_cents))],
    ]);

    if (expItems.length > 0) {
      drawSectionTitle(copy.sections.expenses);
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.date),
          safeText(copy.fields.category),
          safeText(copy.fields.description),
          safeText(copy.fields.reference),
          safeText(copy.fields.amount),
        ]],
        body: expItems.map((it) => [
          formatShortDate(it.expense_date),
          safeText(copy.categories[String(it.category)] ?? it.category),
          safeText(it.description),
          safeText(it.reference || "-"),
          euro(asNum(it.amount_cents)),
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.8 },
        styles: { fontSize: 7.6, cellPadding: 1.8, textColor: INK },
        columnStyles: { 4: { halign: "right" } },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawSectionTitle(copy.sections.reconciliation);
    if (lines.length === 0) {
      drawNoticeBox(copy.noData, false);
    } else {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.date),
          safeText(copy.fields.orderRef),
          safeText(copy.fields.producer),
          safeText(copy.fields.grossSales),
          safeText(copy.fields.commission),
          safeText(copy.fields.commissionCollected),
          safeText(copy.fields.commissionPending),
        ]],
        body: lines.map((l) => [
          formatShortDate(l.completed_at),
          safeText(l.order_ref),
          safeText(l.producer_name),
          euro(asNum(l.gross_cents)),
          euro(asNum(l.effective_cents)),
          euro(asNum(l.collected_cents)),
          euro(asNum(l.pending_cents)),
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.2 },
        styles: { fontSize: 7.1, cellPadding: 1.7, textColor: INK },
        columnStyles: {
          3: { halign: "right" },
          4: { halign: "right" },
          5: { halign: "right" },
          6: { halign: "right" },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    if (comp.length > 0) {
      drawSectionTitle(copy.sections.comparison);
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX, bottom: 20 },
        head: [[
          safeText(copy.fields.month),
          safeText(copy.fields.grossSales),
          safeText(copy.fields.ownRevenue),
          safeText(copy.fields.expensesRecorded),
          safeText(copy.fields.resultBeforeTax),
        ]],
        body: comp.map((m) => [
          safeText(m.month),
          euro(asNum(m.gross_cents)),
          euro(asNum(m.commission_effective_cents)),
          euro(asNum(m.expenses_cents)),
          euro(asNum(m.result_before_tax_cents)),
        ]),
        theme: "grid",
        headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontSize: 7.8 },
        styles: { fontSize: 7.8, cellPadding: 1.8, textColor: INK },
        columnStyles: {
          1: { halign: "right" },
          2: { halign: "right" },
          3: { halign: "right" },
          4: { halign: "right" },
        },
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 6;
    }

    drawSectionTitle(`${copy.sections.annualSummary} (${asNum(annual.year)})`);
    drawKvTable([
      [copy.fields.grossSales, euro(asNum(annual.producer_gross_cents))],
      [copy.fields.commissionRegistered, euro(asNum(annual.commission_effective_cents))],
      [copy.fields.commissionCollected, euro(asNum(annual.commission_collected_cents))],
      [copy.fields.commissionPending, euro(asNum(annual.commission_pending_cents))],
      [copy.fields.expensesRecorded, euro(asNum(annual.expenses_cents))],
      [copy.fields.resultBeforeTax, euro(asNum(annual.result_before_tax_cents))],
    ]);
    drawNoticeBox(copy.noteNoInvoices, false);
  } else {
    // custom
    if (data.producers) {
      const p = asObj(data.producers);
      drawSectionTitle(copy.sections.producers);
      drawKvTable([
        [copy.fields.registered, String(asNum(p.registered))],
        [copy.fields.active, String(asNum(p.active))],
        [copy.fields.inactive, String(asNum(p.inactive))],
      ]);
    }
    if (data.products) {
      const pd = asObj(data.products);
      drawSectionTitle(copy.sections.products);
      drawKvTable([
        [copy.fields.total, String(asNum(pd.total))],
        [copy.fields.published, String(asNum(pd.published))],
        [copy.fields.available, String(asNum(pd.available))],
      ]);
    }
    if (data.orders) {
      const o = asObj(data.orders);
      drawSectionTitle(copy.sections.orders);
      drawKvTable([
        [copy.fields.received, String(asNum(o.received))],
        [copy.fields.pending, String(asNum(o.pending))],
        [copy.fields.completed, String(asNum(o.completed))],
        [copy.fields.cancelled, String(asNum(o.cancelled))],
      ]);
    }
    if (data.pickups) {
      const pk = asObj(data.pickups);
      drawSectionTitle(copy.sections.pickups);
      drawKvTable([
        [copy.fields.completed, String(asNum(pk.completed))],
        [copy.fields.pending, String(asNum(pk.pending))],
        [copy.fields.overdue, String(asNum(pk.overdue))],
      ]);
    }
    if (data.producer_sales) {
      const s = asObj(data.producer_sales);
      const r = asObj(data.platform_revenue);
      drawSectionTitle(copy.sections.producerSales);
      drawKvTable([
        [copy.fields.salesCount, String(asNum(s.sales_count))],
        [copy.fields.grossSales, euro(asNum(s.gross_cents))],
        [copy.fields.sellerNet, euro(asNum(s.seller_net_cents))],
      ]);
      drawSectionTitle(copy.sections.platformRevenue);
      drawKvTable([
        [copy.fields.ownRevenue, euro(asNum(r.commission_effective_cents))],
        [copy.fields.commissionCollected, euro(asNum(r.commission_collected_cents))],
        [copy.fields.commissionPending, euro(asNum(r.commission_pending_cents))],
      ]);
    }
    if (data.incidents) {
      const inc = asObj(data.incidents);
      drawSectionTitle(copy.sections.incidents);
      drawKvTable([
        [copy.fields.overflowOpen, String(asNum(inc.overflow_open))],
        [copy.fields.overflowResolved, String(asNum(inc.overflow_resolved))],
        [copy.fields.lowReviews, String(asNum(inc.low_reviews))],
      ]);
    }
    if (data.expenses) {
      const ex = asObj(data.expenses);
      drawSectionTitle(copy.sections.expenses);
      drawKvTable([[copy.fields.expensesRecorded, euro(asNum(ex.total_cents))]]);
    }
  }

  // Page numbering & footer on every page
  const totalPages = doc.getNumberOfPages();
  const shortHash = input.contentSha256 ? input.contentSha256.slice(0, 12) : "";
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageH - 14, pageW - marginX, pageH - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.2);
    doc.setTextColor(...MUTED);
    const footerLeft = shortHash
      ? `${copy.disclaimers.footer} | ${input.reportNumber} | SHA: ${shortHash}`
      : `${copy.disclaimers.footer} | ${input.reportNumber}`;
    doc.text(safeText(footerLeft), marginX, pageH - 9);
    doc.text(
      safeText(`${copy.pageLabel} ${p} / ${totalPages}`),
      pageW - marginX,
      pageH - 9,
      { align: "right" },
    );
  }

  const out = doc.output("arraybuffer");
  const bytes = new Uint8Array(out);
  const fileName = `${input.reportNumber}_${input.language}.pdf`;
  return { doc, bytes, fileName };
}

export async function downloadReportPdf(input: ReportPdfInput): Promise<string> {
  const { bytes, fileName } = await generateReportPdfDoc(input);
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([buffer], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return fileName;
}
