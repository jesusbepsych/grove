import { computeInvoiceTotals, type InvoiceKind, type InvoiceLineItem, type InvoiceTotals } from "./invoice-totals.ts";

export const INVOICE_STATUSES = ["draft", "reviewed", "submitted", "paid"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const INVOICE_SYNC_MAX = 40;
export const INVOICE_PDF_MAX_BYTES = 2_000_000;

export type JobProfile = {
  id: string;
  name: string;
  kind: InvoiceKind;
  rate: number;
  billingTo: string;
  color: string;
  jobCode: string;
};

export type InvoiceFlags = {
  pending: string[];
  unlabeled: string[];
};

export type InvoicePdfInput = {
  filename: string;
  base64: string;
};

export type InvoiceSyncItem = {
  idempotencyKey: string;
  kind: InvoiceKind;
  routineName: string;
  jobProfile: string;
  periodStart: string;
  periodEnd: string;
  invoiceNumber: string | null;
  billingTo: string | null;
  rate: number | null;
  source: unknown;
  totals: InvoiceTotals;
  flags: InvoiceFlags;
  pdf: { filename: string; bytes: Uint8Array } | null;
  dispatchId: string | null;
};

export type InvoiceSummary = {
  id: string;
  idempotencyKey: string;
  kind: InvoiceKind;
  routineName: string;
  jobProfileId: string;
  jobProfileName: string;
  periodStart: string;
  periodEnd: string;
  invoiceNumber: string;
  billingTo: string;
  rate: number;
  hours: number;
  amount: number;
  status: InvoiceStatus;
  flags: InvoiceFlags;
  dispatchId: string | null;
  pdfFilename: string | null;
  hasPdf: boolean;
  createdAt: string;
  updatedAt: string;
};

export type InvoiceDetail = InvoiceSummary & {
  lines: InvoiceLineItem[];
  history: InvoiceStatusChange[];
  source: unknown;
};

export type InvoiceStatusChange = {
  id: string;
  fromStatus: InvoiceStatus | null;
  toStatus: InvoiceStatus;
  changedAt: string;
  changedBy: string;
};

export type MonthLedger = {
  month: string;
  billed: number;
  paid: number;
  unpaid: number;
  hours: number;
  invoices: InvoiceSummary[];
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function isInvoiceStatus(value: unknown): value is InvoiceStatus {
  return typeof value === "string" && (INVOICE_STATUSES as readonly string[]).includes(value);
}

export function isInvoiceKind(value: unknown): value is InvoiceKind {
  return value === "rb" || value === "clinic";
}

export function routineSlug(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "invoice";
}

export function expectedIdempotencyKey(routineName: string, periodStart: string, periodEnd: string): string {
  return `${routineSlug(routineName)}:${periodStart}:${periodEnd}`;
}

export function defaultJobCode(kind: InvoiceKind, jobProfile: string): string {
  if (kind === "clinic") return "CLIN";
  const compact = jobProfile.replace(/[^A-Za-z]/g, "").toUpperCase();
  if (compact.includes("BEHA") || /r\.?b/i.test(jobProfile) || kind === "rb") return "BEHA";
  return (compact.slice(0, 4) || "JOBX").padEnd(4, "X");
}

export function defaultInvoiceNumber(input: {
  kind: InvoiceKind;
  periodStart: string;
  jobCode: string;
  siblingCount: number;
}): string {
  const stamp = input.periodStart.slice(0, 7).replace("-", "");
  const base = `INV-${stamp}-${input.jobCode}`;
  if (input.kind !== "rb" || input.siblingCount < 2) return base;
  const day = Number(input.periodStart.slice(8, 10));
  return `${base}-${day <= 16 ? "A" : "B"}`;
}

export function periodSuffix(periodStart: string): "A" | "B" {
  return Number(periodStart.slice(8, 10)) <= 16 ? "A" : "B";
}

function stringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === "string" ? item.trim() : "")).filter(Boolean);
}

function readFlags(value: unknown): InvoiceFlags {
  if (!value || typeof value !== "object" || Array.isArray(value)) return { pending: [], unlabeled: [] };
  const row = value as Record<string, unknown>;
  return { pending: stringList(row.pending), unlabeled: stringList(row.unlabeled) };
}

function decodePdf(value: unknown): { filename: string; bytes: Uint8Array } | null {
  if (value == null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("pdf must be an object.");
  const row = value as Record<string, unknown>;
  const filename = text(row.filename) || "invoice.pdf";
  const base64 = text(row.base64).replace(/\s+/g, "");
  if (!base64) throw new Error("pdf.base64 is required.");
  const bytes = Uint8Array.from(Buffer.from(base64, "base64"));
  if (bytes.byteLength === 0) throw new Error("pdf is empty.");
  if (bytes.byteLength > INVOICE_PDF_MAX_BYTES) throw new Error("pdf is too large.");
  return { filename, bytes };
}

export function readInvoiceSyncItem(value: unknown, profiles: JobProfile[]): InvoiceSyncItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid invoice.");
  const row = value as Record<string, unknown>;
  const kind = row.kind;
  if (!isInvoiceKind(kind)) throw new Error("Invoice kind must be rb or clinic.");
  const routineName = text(row.routineName) || text(row.routine_name);
  const jobProfile = text(row.jobProfile) || text(row.job_profile);
  const periodStart = text(row.periodStart) || text(row.period_start);
  const periodEnd = text(row.periodEnd) || text(row.period_end);
  if (!routineName) throw new Error("routineName is required.");
  if (!jobProfile) throw new Error("jobProfile is required.");
  if (!DATE.test(periodStart) || !DATE.test(periodEnd)) throw new Error("periodStart and periodEnd must be YYYY-MM-DD.");
  if (periodEnd < periodStart) throw new Error("periodEnd must be on or after periodStart.");
  const idempotencyKey = text(row.idempotencyKey) || text(row.idempotency_key);
  const expected = expectedIdempotencyKey(routineName, periodStart, periodEnd);
  if (!idempotencyKey) throw new Error("idempotencyKey is required.");
  if (idempotencyKey !== expected && !idempotencyKey.endsWith(`:${periodStart}:${periodEnd}`)) {
    throw new Error("idempotencyKey must be <routine-slug>:<periodStart>:<periodEnd>.");
  }
  if (row.source == null) throw new Error("source is required.");
  const profile = matchJobProfile(profiles, kind, jobProfile);
  const rate = num(row.rate) ?? profile.rate;
  const totals = computeInvoiceTotals(kind, row.source, rate);
  return {
    idempotencyKey,
    kind,
    routineName,
    jobProfile,
    periodStart,
    periodEnd,
    invoiceNumber: text(row.invoiceNumber) || text(row.invoice_number) || null,
    billingTo: text(row.billingTo) || text(row.billing_to) || null,
    rate,
    source: row.source,
    totals,
    flags: readFlags(row.flags),
    pdf: decodePdf(row.pdf),
    dispatchId: text(row.dispatchId) || text(row.dispatch_id) || null,
  };
}

export function matchJobProfile(profiles: JobProfile[], kind: InvoiceKind, jobProfile: string): JobProfile {
  const needle = jobProfile.trim().toLowerCase();
  const exact = profiles.find((profile) => profile.id === needle || profile.name.toLowerCase() === needle);
  if (exact) return exact;
  const byKind = profiles.find((profile) => profile.kind === kind);
  if (byKind) return byKind;
  throw new Error("Unknown job profile.");
}

export function readInvoiceSync(input: unknown, profiles: JobProfile[]): InvoiceSyncItem[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Sync body must be an object.");
  const body = input as Record<string, unknown>;
  if (!Array.isArray(body.invoices)) throw new Error("invoices must be an array.");
  if (body.invoices.length > INVOICE_SYNC_MAX) throw new Error("Sync payload is too large.");
  return body.invoices.map((item) => readInvoiceSyncItem(item, profiles));
}

export function nextInvoiceStatus(current: InvoiceStatus): InvoiceStatus {
  const index = INVOICE_STATUSES.indexOf(current);
  return INVOICE_STATUSES[(index + 1) % INVOICE_STATUSES.length]!;
}

export function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export function invoiceStatusLabel(status: InvoiceStatus): string {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}
