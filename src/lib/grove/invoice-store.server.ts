import type { Sql } from "../db.ts";
import {
  defaultInvoiceNumber,
  defaultJobCode,
  isInvoiceStatus,
  matchJobProfile,
  monthKey,
  periodSuffix,
  type InvoiceDetail,
  type InvoiceFlags,
  type InvoiceStatus,
  type InvoiceSummary,
  type InvoiceSyncItem,
  type JobProfile,
  type MonthLedger,
} from "./invoices.ts";
import type { InvoiceKind, InvoiceLineItem } from "./invoice-totals.ts";

let sqlForTests: Sql | null = null;

export function setInvoiceSqlForTests(sql: Sql | null): void {
  sqlForTests = sql;
}

async function db(): Promise<Sql> {
  if (sqlForTests) return sqlForTests;
  const { getSql } = await import("../db.ts");
  return getSql();
}

async function ownerIdForWrite(): Promise<string> {
  const { currentGroveOwnerId } = await import("./grove-owner.server.ts");
  return currentGroveOwnerId();
}

async function assertOwner(userId: string): Promise<void> {
  const { claimGroveOwner } = await import("./grove-owner.server.ts");
  await claimGroveOwner(userId);
}

function iso(value: string | Date | null | undefined): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Date) return value.toISOString();
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : String(value);
}

function dateOnly(value: string | Date): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function num(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function flagsOf(value: unknown): InvoiceFlags {
  if (!value) return { pending: [], unlabeled: [] };
  const parsed = typeof value === "string" ? (JSON.parse(value) as unknown) : value;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return { pending: [], unlabeled: [] };
  const row = parsed as Record<string, unknown>;
  const list = (input: unknown) =>
    Array.isArray(input) ? input.filter((item): item is string => typeof item === "string") : [];
  return { pending: list(row.pending), unlabeled: list(row.unlabeled) };
}

function jsonOf(value: unknown): unknown {
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as unknown;
    } catch {
      return value;
    }
  }
  return value;
}

type ProfileRow = {
  id: string;
  name: string;
  kind: string;
  rate: unknown;
  billing_to: string;
  color: string;
  job_code: string;
};

type InvoiceRow = {
  id: string;
  idempotency_key: string;
  kind: string;
  routine_name: string;
  job_profile_id: string;
  job_profile_name: string;
  period_start: string | Date;
  period_end: string | Date;
  invoice_number: string;
  invoice_number_locked: boolean | string;
  billing_to: string;
  rate: unknown;
  hours: unknown;
  amount: unknown;
  status: string;
  source: unknown;
  flags: unknown;
  dispatch_id: string | null;
  pdf_filename: string | null;
  has_pdf: boolean | string | number;
  created_at: string | Date;
  updated_at: string | Date;
};

function bool(value: unknown): boolean {
  return value === true || value === "t" || value === "true" || value === 1 || value === "1";
}

function rowToProfile(row: ProfileRow): JobProfile {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind === "clinic" ? "clinic" : "rb",
    rate: num(row.rate),
    billingTo: row.billing_to,
    color: row.color,
    jobCode: row.job_code,
  };
}

function rowToSummary(row: InvoiceRow): InvoiceSummary {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    kind: row.kind === "clinic" ? "clinic" : "rb",
    routineName: row.routine_name,
    jobProfileId: row.job_profile_id,
    jobProfileName: row.job_profile_name,
    periodStart: dateOnly(row.period_start),
    periodEnd: dateOnly(row.period_end),
    invoiceNumber: row.invoice_number,
    billingTo: row.billing_to,
    rate: num(row.rate),
    hours: num(row.hours),
    amount: num(row.amount),
    status: isInvoiceStatus(row.status) ? row.status : "draft",
    flags: flagsOf(row.flags),
    dispatchId: row.dispatch_id,
    pdfFilename: row.pdf_filename,
    hasPdf: bool(row.has_pdf),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

const SUMMARY_COLUMNS = `id, idempotency_key, kind, routine_name, job_profile_id, job_profile_name,
  period_start, period_end, invoice_number, invoice_number_locked, billing_to, rate, hours, amount,
  status, source, flags, dispatch_id, pdf_filename, (pdf_bytes is not null) as has_pdf, created_at, updated_at`;

export async function listJobProfiles(): Promise<JobProfile[]> {
  const sql = await db();
  const rows = await sql.query<ProfileRow>(
    "select id, name, kind, rate, billing_to, color, job_code from job_profiles order by kind, name",
  );
  return rows.map(rowToProfile);
}

export async function updateJobProfile(
  id: string,
  patch: { rate?: number; billingTo?: string; name?: string; color?: string },
  userId: string,
): Promise<JobProfile> {
  await assertOwner(userId);
  const sql = await db();
  const current = (await sql.query<ProfileRow>("select id, name, kind, rate, billing_to, color, job_code from job_profiles where id = $1", [id]))[0];
  if (!current) throw new Error("Unknown job profile.");
  const rate = patch.rate != null && patch.rate > 0 ? patch.rate : num(current.rate);
  const billingTo = patch.billingTo?.trim() || current.billing_to;
  const name = patch.name?.trim() || current.name;
  const color = patch.color?.trim() || current.color;
  await sql.query(
    "update job_profiles set rate = $2, billing_to = $3, name = $4, color = $5, updated_at = now() where id = $1",
    [id, rate, billingTo, name, color],
  );
  return rowToProfile({ ...current, rate, billing_to: billingTo, name, color });
}

async function siblingRbCount(sql: Sql, periodStart: string, excludeKey?: string): Promise<number> {
  const month = monthKey(periodStart);
  const rows = await sql.query<{ n: number }>(
    `select count(*)::int as n from invoices
     where kind = 'rb' and to_char(period_start, 'YYYY-MM') = $1
       and ($2::text is null or idempotency_key <> $2)`,
    [month, excludeKey ?? null],
  );
  return (rows[0]?.n ?? 0) + 1;
}

async function relabelRbMonth(sql: Sql, periodStart: string): Promise<void> {
  const month = monthKey(periodStart);
  const rows = await sql.query<{
    id: string;
    period_start: string | Date;
    invoice_number: string;
    invoice_number_locked: boolean | string;
    job_code: string;
  }>(
    `select i.id, i.period_start, i.invoice_number, i.invoice_number_locked, p.job_code
     from invoices i join job_profiles p on p.id = i.job_profile_id
     where i.kind = 'rb' and to_char(i.period_start, 'YYYY-MM') = $1
     order by i.period_start`,
    [month],
  );
  if (rows.length < 2) return;
  for (const row of rows) {
    if (bool(row.invoice_number_locked)) continue;
    const start = dateOnly(row.period_start);
    const next = defaultInvoiceNumber({
      kind: "rb",
      periodStart: start,
      jobCode: row.job_code,
      siblingCount: rows.length,
    });
    if (next !== row.invoice_number) {
      await sql.query("update invoices set invoice_number = $2, updated_at = now() where id = $1", [row.id, next]);
    }
  }
}

async function replaceLines(sql: Sql, invoiceId: string, lines: InvoiceLineItem[]): Promise<void> {
  await sql.query("delete from invoice_line_items where invoice_id = $1", [invoiceId]);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    await sql.query(
      `insert into invoice_line_items (id, invoice_id, line_date, hours, services, amount, sort_order)
       values ($1,$2,$3,$4,$5,$6,$7)`,
      [`${invoiceId}:${line.date}`, invoiceId, line.date, line.hours, line.services, line.amount, i],
    );
  }
}

export async function applyIncomingInvoices(items: InvoiceSyncItem[]): Promise<{ upsertedCount: number; createdIds: string[] }> {
  const sql = await db();
  const profiles = await listJobProfiles();
  const userId = await ownerIdForWrite();
  const createdIds: string[] = [];
  let upsertedCount = 0;

  for (const item of items) {
    const profile = matchJobProfile(profiles, item.kind, item.jobProfile);
    const existing = (
      await sql.query<{ id: string; status: string; invoice_number: string; invoice_number_locked: boolean | string }>(
        "select id, status, invoice_number, invoice_number_locked from invoices where idempotency_key = $1",
        [item.idempotencyKey],
      )
    )[0];
    const siblings = item.kind === "rb" ? await siblingRbCount(sql, item.periodStart, item.idempotencyKey) : 1;
    const invoiceNumber =
      item.invoiceNumber ||
      (existing && bool(existing.invoice_number_locked)
        ? existing.invoice_number
        : defaultInvoiceNumber({
            kind: item.kind,
            periodStart: item.periodStart,
            jobCode: profile.jobCode || defaultJobCode(item.kind, item.jobProfile),
            siblingCount: siblings,
          }));
    const locked = Boolean(item.invoiceNumber) || Boolean(existing && bool(existing.invoice_number_locked));
    const billingTo = item.billingTo || profile.billingTo;
    const rate = item.rate ?? profile.rate;
    const pdfBytes = item.pdf ? Buffer.from(item.pdf.bytes) : null;
    const pdfFilename = item.pdf?.filename ?? null;

    if (!existing) {
      const id = item.idempotencyKey;
      await sql.query(
        `insert into invoices (
           id, idempotency_key, kind, routine_name, job_profile_id, job_profile_name,
           period_start, period_end, invoice_number, invoice_number_locked, billing_to, rate,
           hours, amount, status, source, flags, dispatch_id, pdf_filename, pdf_bytes, user_id
         ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'draft',$15::jsonb,$16::jsonb,$17,$18,$19,$20)`,
        [
          id,
          item.idempotencyKey,
          item.kind,
          item.routineName,
          profile.id,
          profile.name,
          item.periodStart,
          item.periodEnd,
          invoiceNumber,
          locked,
          billingTo,
          rate,
          item.totals.hours,
          item.totals.amount,
          JSON.stringify(item.source),
          JSON.stringify(item.flags),
          item.dispatchId,
          pdfFilename,
          pdfBytes,
          userId,
        ],
      );
      await sql.query(
        `insert into invoice_status_history (id, invoice_id, from_status, to_status, changed_by)
         values ($1,$2,null,'draft',$3)`,
        [`${id}:draft:${Date.now()}`, id, "ledger"],
      );
      createdIds.push(id);
    } else {
      await sql.query(
        `update invoices set
           kind = $2,
           routine_name = $3,
           job_profile_id = $4,
           job_profile_name = $5,
           period_start = $6,
           period_end = $7,
           invoice_number = $8,
           invoice_number_locked = $9,
           billing_to = $10,
           rate = $11,
           hours = $12,
           amount = $13,
           source = $14::jsonb,
           flags = $15::jsonb,
           dispatch_id = coalesce($16, dispatch_id),
           pdf_filename = coalesce($17, pdf_filename),
           pdf_bytes = coalesce($18, pdf_bytes),
           updated_at = now()
         where id = $1`,
        [
          existing.id,
          item.kind,
          item.routineName,
          profile.id,
          profile.name,
          item.periodStart,
          item.periodEnd,
          invoiceNumber,
          locked,
          billingTo,
          rate,
          item.totals.hours,
          item.totals.amount,
          JSON.stringify(item.source),
          JSON.stringify(item.flags),
          item.dispatchId,
          pdfFilename,
          pdfBytes,
        ],
      );
    }
    const invoiceId = existing?.id ?? item.idempotencyKey;
    await replaceLines(sql, invoiceId, item.totals.lines);
    if (item.kind === "rb") await relabelRbMonth(sql, item.periodStart);
    upsertedCount += 1;
  }

  return { upsertedCount, createdIds };
}

export async function listInvoices(userId: string, month?: string): Promise<InvoiceSummary[]> {
  await assertOwner(userId);
  const sql = await db();
  const rows = month
    ? await sql.query<InvoiceRow>(
        `select ${SUMMARY_COLUMNS} from invoices
         where to_char(period_start, 'YYYY-MM') = $1
         order by period_start, kind, invoice_number`,
        [month],
      )
    : await sql.query<InvoiceRow>(
        `select ${SUMMARY_COLUMNS} from invoices order by period_start desc, kind, invoice_number`,
      );
  return rows.map(rowToSummary);
}

export async function monthLedger(userId: string, month: string): Promise<MonthLedger> {
  const invoices = await listInvoices(userId, month);
  const billed = invoices.reduce((sum, invoice) => sum + invoice.amount, 0);
  const paid = invoices.filter((invoice) => invoice.status === "paid").reduce((sum, invoice) => sum + invoice.amount, 0);
  const hours = invoices.reduce((sum, invoice) => sum + invoice.hours, 0);
  return {
    month,
    billed: Math.round(billed * 100) / 100,
    paid: Math.round(paid * 100) / 100,
    unpaid: Math.round((billed - paid) * 100) / 100,
    hours: Math.round(hours * 100) / 100,
    invoices,
  };
}

export async function yearLedger(userId: string, year: string): Promise<Array<{ month: string; billed: number }>> {
  await assertOwner(userId);
  const sql = await db();
  const rows = await sql.query<{ month: string; billed: unknown }>(
    `select to_char(period_start, 'YYYY-MM') as month, coalesce(sum(amount),0) as billed
     from invoices where to_char(period_start, 'YYYY') = $1
     group by 1 order by 1`,
    [year],
  );
  return rows.map((row) => ({ month: row.month, billed: num(row.billed) }));
}

export async function readInvoice(id: string, userId: string): Promise<InvoiceDetail> {
  await assertOwner(userId);
  const sql = await db();
  const row = (await sql.query<InvoiceRow>(`select ${SUMMARY_COLUMNS} from invoices where id = $1`, [id]))[0];
  if (!row) throw new Error("Invoice not found.");
  const lines = await sql.query<{ line_date: string | Date; hours: unknown; services: string; amount: unknown }>(
    "select line_date, hours, services, amount from invoice_line_items where invoice_id = $1 order by sort_order, line_date",
    [id],
  );
  const history = await sql.query<{
    id: string;
    from_status: string | null;
    to_status: string;
    changed_at: string | Date;
    changed_by: string;
  }>(
    "select id, from_status, to_status, changed_at, changed_by from invoice_status_history where invoice_id = $1 order by changed_at",
    [id],
  );
  return {
    ...rowToSummary(row),
    source: jsonOf(row.source),
    lines: lines.map((line) => ({
      date: dateOnly(line.line_date),
      hours: num(line.hours),
      services: line.services,
      amount: num(line.amount),
    })),
    history: history.map((entry) => ({
      id: entry.id,
      fromStatus: isInvoiceStatus(entry.from_status) ? entry.from_status : null,
      toStatus: isInvoiceStatus(entry.to_status) ? entry.to_status : "draft",
      changedAt: iso(entry.changed_at),
      changedBy: entry.changed_by,
    })),
  };
}

export async function setInvoiceStatus(id: string, status: InvoiceStatus, userId: string): Promise<InvoiceDetail> {
  await assertOwner(userId);
  if (!isInvoiceStatus(status)) throw new Error("Unknown invoice status.");
  const sql = await db();
  const current = (await sql.query<{ status: string }>("select status from invoices where id = $1", [id]))[0];
  if (!current) throw new Error("Invoice not found.");
  const from = isInvoiceStatus(current.status) ? current.status : "draft";
  if (from !== status) {
    await sql.query("update invoices set status = $2, updated_at = now() where id = $1", [id, status]);
    await sql.query(
      `insert into invoice_status_history (id, invoice_id, from_status, to_status, changed_by)
       values ($1,$2,$3,$4,$5)`,
      [`${id}:${status}:${Date.now()}`, id, from, status, userId],
    );
  }
  return readInvoice(id, userId);
}

export async function readInvoicePdf(
  id: string,
  userId: string,
): Promise<{ filename: string; bytes: Uint8Array }> {
  await assertOwner(userId);
  const sql = await db();
  const row = (
    await sql.query<{ pdf_filename: string | null; pdf_bytes: Uint8Array | Buffer | null }>(
      "select pdf_filename, pdf_bytes from invoices where id = $1",
      [id],
    )
  )[0];
  if (!row) throw new Error("Invoice not found.");
  if (!row.pdf_bytes) throw new Error("PDF not stored.");
  const bytes = row.pdf_bytes instanceof Uint8Array ? row.pdf_bytes : Uint8Array.from(row.pdf_bytes as Buffer);
  return { filename: row.pdf_filename || "invoice.pdf", bytes };
}

export async function findInvoiceForDispatch(
  userId: string,
  dispatch: { id: string; routineName: string | null; runAt: string },
): Promise<InvoiceSummary | null> {
  await assertOwner(userId);
  const sql = await db();
  const byId = (
    await sql.query<InvoiceRow>(`select ${SUMMARY_COLUMNS} from invoices where dispatch_id = $1 limit 1`, [dispatch.id])
  )[0];
  if (byId) return rowToSummary(byId);
  const routine = (dispatch.routineName ?? "").trim();
  if (!routine) return null;
  const day = dispatch.runAt.slice(0, 10);
  const rows = await sql.query<InvoiceRow>(
    `select ${SUMMARY_COLUMNS} from invoices
     where lower(routine_name) = lower($1)
       and period_start <= $2::date and period_end >= $2::date
     order by updated_at desc limit 1`,
    [routine, day],
  );
  return rows[0] ? rowToSummary(rows[0]) : null;
}

export async function homeLedgerSnapshot(userId: string, month: string): Promise<{
  billed: number;
  unpaidCount: number;
  month: string;
}> {
  const ledger = await monthLedger(userId, month);
  return {
    billed: ledger.billed,
    unpaidCount: ledger.invoices.filter((invoice) => invoice.status !== "paid").length,
    month,
  };
}

export { periodSuffix };
export type { InvoiceKind };
