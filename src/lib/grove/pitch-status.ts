import { differenceInCalendarDays, parseISO } from "date-fns";
import type { InvoiceStatus, InvoiceSummary } from "./invoices.ts";
import type { PitchCashStatus } from "./pitch-cash.ts";

/** Submitted invoices become overdue this many days after period end. */
export const OVERDUE_DAYS = 30;

const STATUS_RANK: Record<PitchCashStatus, number> = {
  paid: 0,
  draft: 1,
  sent: 2,
  overdue: 3,
};

export function mapInvoiceStatus(status: InvoiceStatus): Exclude<PitchCashStatus, "overdue"> {
  if (status === "paid") return "paid";
  if (status === "submitted") return "sent";
  return "draft";
}

export function isInvoiceOverdue(
  invoice: Pick<InvoiceSummary, "status" | "periodEnd">,
  today: Date = new Date(),
): boolean {
  if (invoice.status !== "submitted") return false;
  const end = parseISO(invoice.periodEnd);
  if (Number.isNaN(end.getTime())) return false;
  return differenceInCalendarDays(today, end) > OVERDUE_DAYS;
}

export function pitchStatusForInvoice(
  invoice: Pick<InvoiceSummary, "status" | "periodEnd">,
  today: Date = new Date(),
): PitchCashStatus {
  if (isInvoiceOverdue(invoice, today)) return "overdue";
  return mapInvoiceStatus(invoice.status);
}

export function worstPitchStatus(
  invoices: Array<Pick<InvoiceSummary, "status" | "periodEnd">>,
  today: Date = new Date(),
): PitchCashStatus {
  if (invoices.length === 0) return "draft";
  return invoices.reduce<PitchCashStatus>((worst, invoice) => {
    const next = pitchStatusForInvoice(invoice, today);
    return STATUS_RANK[next] > STATUS_RANK[worst] ? next : worst;
  }, "paid");
}

export function profilePeriodTotal(
  invoices: Array<Pick<InvoiceSummary, "jobProfileId" | "amount">>,
  profileId: string,
): number {
  return invoices
    .filter((invoice) => invoice.jobProfileId === profileId)
    .reduce((sum, invoice) => sum + invoice.amount, 0);
}
