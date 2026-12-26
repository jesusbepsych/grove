import { cashPileBreakdown } from "./cash-pile.ts";
import type { InvoiceDetail, InvoiceSummary, JobProfile, MonthLedger } from "./invoices.ts";

export const SAMPLE_JOB_PROFILES: JobProfile[] = [
  {
    id: "rb",
    name: "Behavioral Care R.B",
    kind: "rb",
    rate: 20,
    billingTo: "Chad/Private",
    color: "#823F6D",
    jobCode: "BEHA",
  },
  {
    id: "clinic",
    name: "Clinic Work",
    kind: "clinic",
    rate: 22,
    billingTo: "Mariposas Project / M.P Health",
    color: "#823F6D",
    jobCode: "CLIN",
  },
];

function summary(partial: Omit<InvoiceSummary, "createdAt" | "updatedAt" | "hasPdf" | "pdfFilename" | "flags" | "dispatchId"> & Partial<InvoiceSummary>): InvoiceSummary {
  return {
    flags: { pending: [], unlabeled: [] },
    dispatchId: null,
    pdfFilename: null,
    hasPdf: false,
    createdAt: "2026-11-30T18:00:00.000Z",
    updatedAt: "2026-11-30T18:00:00.000Z",
    ...partial,
  };
}

export const SAMPLE_INVOICES: InvoiceSummary[] = [
  summary({
    id: "r-b-biweekly-billing-record:2026-11-01:2026-11-16",
    idempotencyKey: "r-b-biweekly-billing-record:2026-11-01:2026-11-16",
    kind: "rb",
    routineName: "R.B Biweekly Billing Record",
    jobProfileId: "rb",
    jobProfileName: "Behavioral Care R.B",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-16",
    invoiceNumber: "INV-202611-BEHA-A",
    billingTo: "Chad/Private",
    rate: 20,
    hours: 54,
    amount: 1080,
    status: "submitted",
  }),
  summary({
    id: "r-b-biweekly-billing-record:2026-11-17:2026-11-30",
    idempotencyKey: "r-b-biweekly-billing-record:2026-11-17:2026-11-30",
    kind: "rb",
    routineName: "R.B Biweekly Billing Record",
    jobProfileId: "rb",
    jobProfileName: "Behavioral Care R.B",
    periodStart: "2026-11-17",
    periodEnd: "2026-11-30",
    invoiceNumber: "INV-202611-BEHA-B",
    billingTo: "Chad/Private",
    rate: 20,
    hours: 50,
    amount: 1000,
    status: "reviewed",
  }),
  summary({
    id: "clinic-work-monthly-timesheet:2026-11-01:2026-11-30",
    idempotencyKey: "clinic-work-monthly-timesheet:2026-11-01:2026-11-30",
    kind: "clinic",
    routineName: "Clinic Work Monthly Timesheet",
    jobProfileId: "clinic",
    jobProfileName: "Clinic Work",
    periodStart: "2026-11-01",
    periodEnd: "2026-11-30",
    invoiceNumber: "INV-202611-CLIN",
    billingTo: "Mariposas Project / M.P Health",
    rate: 22,
    hours: 26,
    amount: 572,
    status: "draft",
    flags: { pending: [], unlabeled: ["2026-11-03", "2026-11-04"] },
  }),
];

export function sampleMonthLedger(month = "2026-11"): MonthLedger {
  const invoices = SAMPLE_INVOICES.filter((invoice) => invoice.periodStart.startsWith(month));
  const billed = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const paid = invoices.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.amount, 0);
  const hours = invoices.reduce((sum, invoice) => sum + invoice.hours, 0);
  return { month, billed, paid, unpaid: billed - paid, hours, invoices };
}

export function sampleInvoiceDetail(id: string): InvoiceDetail | null {
  const invoice = SAMPLE_INVOICES.find((item) => item.id === id);
  if (!invoice) return null;
  return {
    ...invoice,
    source: {},
    lines:
      invoice.kind === "clinic"
        ? [
            { date: "2026-11-02", hours: 2, services: "SLP Translation Services", amount: 44 },
            { date: "2026-11-03", hours: 2, services: "", amount: 44 },
          ]
        : [
            { date: invoice.periodStart, hours: invoice.hours, services: "", amount: invoice.amount },
          ],
    history: [
      {
        id: `${invoice.id}:draft`,
        fromStatus: null,
        toStatus: "draft",
        changedAt: invoice.createdAt,
        changedBy: "ledger",
      },
    ],
  };
}

export function sampleHomeSnapshot() {
  const ledger = sampleMonthLedger("2026-11");
  return {
    month: ledger.month,
    billed: ledger.billed,
    unpaidCount: ledger.invoices.filter((invoice) => invoice.status !== "paid").length,
    pile: cashPileBreakdown(ledger.billed, "home"),
  };
}
