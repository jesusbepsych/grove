export type InvoiceKind = "rb" | "clinic";

export type InvoiceLineItem = {
  date: string;
  hours: number;
  services: string;
  amount: number;
};

export type InvoiceTotals = {
  hours: number;
  amount: number;
  rate: number;
  lines: InvoiceLineItem[];
};

const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function roundHours(value: number): number {
  return Math.round(value * 100) / 100;
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Parse MM/DD/YYYY, YYYY-MM-DD, or a day number against a known month. */
export function parseInvoiceDate(
  value: unknown,
  fallback?: { year: number; month: number },
): string | null {
  if (typeof value === "number" && Number.isInteger(value) && fallback) {
    return `${fallback.year}-${pad(fallback.month)}-${pad(value)}`;
  }
  if (typeof value !== "string") return null;
  const raw = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
  if (us) return `${us[3]}-${pad(Number(us[1]))}-${pad(Number(us[2]))}`;
  if (/^\d{1,2}$/.test(raw) && fallback) {
    return `${fallback.year}-${pad(fallback.month)}-${pad(Number(raw))}`;
  }
  return null;
}

export function monthNumber(value: unknown): number | null {
  const numeric = num(value);
  if (numeric != null && numeric >= 1 && numeric <= 12) return Math.floor(numeric);
  if (typeof value === "string") {
    const index = MONTHS.indexOf(value.trim().toLowerCase());
    if (index >= 0) return index + 1;
  }
  return null;
}

function stripTranslation(code: string): string {
  return code.replace(/\s*Translation Services?$/i, "").trim();
}

/** Clinic day description: unique service codes joined, then "Translation Services". */
export function clinicDayDescription(services: unknown, fallback?: unknown): string {
  const raw = Array.isArray(services) ? services : [];
  const codes: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const stripped = stripTranslation(item);
    const parts = stripped.split(/\s*&\s*/).map((part) => part.trim()).filter(Boolean);
    for (const part of parts) {
      const key = part.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      codes.push(part);
    }
  }
  if (codes.length === 0) {
    const note = typeof fallback === "string" ? fallback.trim() : "";
    return note;
  }
  return `${codes.join(" & ")} Translation Services`;
}

function sourceRate(source: Record<string, unknown>, fallback: number): number {
  const rate = num(source.rate);
  return rate != null && rate > 0 ? rate : fallback;
}

export function computeRbTotals(source: unknown, rateFallback = 20): InvoiceTotals {
  const record = asRecord(source);
  if (!record) throw new Error("R.B source must be an object.");
  const rate = sourceRate(record, rateFallback);
  const entries = Array.isArray(record.entries) ? record.entries : [];
  const merged = new Map<string, number>();
  for (const entry of entries) {
    const row = asRecord(entry);
    if (!row) continue;
    const date = parseInvoiceDate(row.date);
    const hours = num(row.hours);
    if (!date || hours == null) continue;
    merged.set(date, roundHours((merged.get(date) ?? 0) + hours));
  }
  const lines: InvoiceLineItem[] = [...merged.entries()]
    .filter(([, hours]) => hours !== 0)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, hours]) => ({
      date,
      hours,
      services: "",
      amount: roundMoney(hours * rate),
    }));
  const hours = roundHours(lines.reduce((sum, line) => sum + line.hours, 0));
  return { hours, amount: roundMoney(hours * rate), rate, lines };
}

function clinicDays(source: Record<string, unknown>, year: number, month: number): Array<{
  date: string;
  hours: number;
  services: unknown;
  description: unknown;
}> {
  const days = source.days;
  const rows: Array<{ date: string; hours: number; services: unknown; description: unknown }> = [];
  if (Array.isArray(days)) {
    for (const item of days) {
      const row = asRecord(item);
      if (!row) continue;
      const date = parseInvoiceDate(row.date, { year, month });
      const hours = num(row.hours) ?? 0;
      if (!date) continue;
      rows.push({ date, hours, services: row.services, description: row.description });
    }
    return rows;
  }
  const record = asRecord(days);
  if (!record) return rows;
  for (const [key, value] of Object.entries(record)) {
    const date = parseInvoiceDate(key, { year, month });
    const row = asRecord(value) ?? { hours: value };
    const hours = num(row.hours) ?? 0;
    if (!date) continue;
    rows.push({ date, hours, services: row.services, description: row.description });
  }
  return rows;
}

export function computeClinicTotals(source: unknown, rateFallback = 22): InvoiceTotals {
  const record = asRecord(source);
  if (!record) throw new Error("Clinic source must be an object.");
  const year = num(record.year);
  const month = monthNumber(record.month);
  if (year == null || month == null) throw new Error("Clinic source needs month and year.");
  const rate = sourceRate(record, rateFallback);
  const lines: InvoiceLineItem[] = clinicDays(record, Math.floor(year), month)
    .filter((day) => day.hours !== 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((day) => ({
      date: day.date,
      hours: roundHours(day.hours),
      services: clinicDayDescription(day.services, day.description),
      amount: roundMoney(roundHours(day.hours) * rate),
    }));
  const hours = roundHours(lines.reduce((sum, line) => sum + line.hours, 0));
  return { hours, amount: roundMoney(hours * rate), rate, lines };
}

export function computeInvoiceTotals(kind: InvoiceKind, source: unknown, rateFallback: number): InvoiceTotals {
  return kind === "clinic" ? computeClinicTotals(source, rateFallback) : computeRbTotals(source, rateFallback);
}
