const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export type WeeklyCron = {
  minute: number;
  hour: number;
  days: number[];
};

export type CronFields = {
  minutes: number[];
  hours: number[];
  daysOfMonth: number[] | "*";
  months: number[] | "*";
  daysOfWeek: number[] | "*";
};

const STANDARD_WEEKLY = /^(\d{1,2})\s+(\d{1,2})\s+\*\s+\*\s+([\d*,\-/]+)$/;
const CRON_TZ_PREFIX = /^CRON_TZ=(\S+)\s+(.+)$/i;

export type NormalizedCron = {
  cron: string;
  timezone?: string;
};

/** Strip a `CRON_TZ=<zone>` prefix so callers always see a 5-field expression. */
export function normalizeCronSchedule(
  cron: string | null | undefined,
  timezone?: string | null,
): NormalizedCron {
  const raw = cron?.trim() ?? "";
  const explicit = timezone?.trim() || undefined;
  if (!raw) return { cron: "", timezone: explicit };
  const match = CRON_TZ_PREFIX.exec(raw);
  if (!match) return { cron: raw, timezone: explicit };
  return {
    cron: match[2]!.trim(),
    timezone: explicit || match[1],
  };
}

export function parseCron(cron: string): CronFields | null {
  const parts = normalizeCronSchedule(cron).cron.split(/\s+/).filter(Boolean);
  if (parts.length !== 5) return null;
  const minutes = parseField(parts[0]!, 0, 59);
  const hours = parseField(parts[1]!, 0, 23);
  const daysOfMonth = parseFieldOrStar(parts[2]!, 1, 31);
  const months = parseFieldOrStar(parts[3]!, 1, 12);
  const daysOfWeek = parseDow(parts[4]!);
  if (!minutes || !hours || !daysOfMonth || !months || !daysOfWeek) return null;
  return { minutes, hours, daysOfMonth, months, daysOfWeek };
}

export function parseStandardWeeklyCron(cron: string | null | undefined): WeeklyCron | null {
  if (!cron) return null;
  const match = STANDARD_WEEKLY.exec(normalizeCronSchedule(cron).cron);
  if (!match) return null;
  const minute = Number(match[1]);
  const hour = Number(match[2]);
  if (!Number.isInteger(minute) || minute < 0 || minute > 59) return null;
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  const days = parseDow(match[3]!);
  if (!days || days === "*") {
    if (match[3] === "*") return { minute, hour, days: [0, 1, 2, 3, 4, 5, 6] };
    return null;
  }
  if (days.length === 0) return null;
  return { minute, hour, days };
}

export function isStandardWeeklyCron(cron: string | null | undefined): boolean {
  return parseStandardWeeklyCron(cron) !== null;
}

export function weeklyScheduleToCron(days: number[], time: string): string {
  const [hourRaw, minuteRaw] = time.split(":");
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  const safeHour = Number.isInteger(hour) ? Math.min(23, Math.max(0, hour)) : 0;
  const safeMinute = Number.isInteger(minute) ? Math.min(59, Math.max(0, minute)) : 0;
  const unique = [...new Set(days.filter((day) => day >= 0 && day <= 6))].sort((a, b) => a - b);
  const dow = unique.length === 7 || unique.length === 0 ? "*" : unique.join(",");
  return `${safeMinute} ${safeHour} * * ${dow}`;
}

export function weeklyCronToSchedule(cron: string): { days: number[]; time: string } | null {
  const parsed = parseStandardWeeklyCron(cron);
  if (!parsed) return null;
  return {
    days: parsed.days,
    time: `${String(parsed.hour).padStart(2, "0")}:${String(parsed.minute).padStart(2, "0")}`,
  };
}

export function describeCron(
  cron: string | null | undefined,
  timezone?: string | null,
  triggerKind?: string | null,
): string {
  if (triggerKind === "webhook") return "Runs when Grove or another webhook asks.";
  if (triggerKind === "event") return "Runs when a matching event arrives.";
  const normalized = normalizeCronSchedule(cron, timezone);
  if (!normalized.cron) {
    if (triggerKind === "other") return "Custom trigger.";
    return "No schedule.";
  }
  const weekly = parseStandardWeeklyCron(normalized.cron);
  const zone = normalized.timezone ? ` (${normalized.timezone})` : "";
  if (weekly) {
    const clock = formatHourMinute(weekly.hour, weekly.minute);
    return `${describeDays(weekly.days)} at ${clock}${zone}`;
  }
  const parsed = parseCron(normalized.cron);
  if (!parsed) return `${normalized.cron}${zone}`;
  const times = parsed.hours.flatMap((hour) => parsed.minutes.map((minute) => formatHourMinute(hour, minute)));
  const timeLabel = times.length <= 3 ? times.join(", ") : `${times[0]} and ${times.length - 1} more times`;
  const dayLabel = describeComplexDays(parsed);
  return `${dayLabel} at ${timeLabel}${zone}`;
}

export function cronOccursOnDate(cron: string, date: Date, timezone?: string | null): boolean {
  const normalized = normalizeCronSchedule(cron, timezone);
  const parsed = parseCron(normalized.cron);
  if (!parsed) return false;
  const wall = wallClock(date, normalized.timezone);
  if (parsed.months !== "*" && !parsed.months.includes(wall.month)) return false;
  const domStar = parsed.daysOfMonth === "*";
  const dowStar = parsed.daysOfWeek === "*";
  const domMatch = parsed.daysOfMonth !== "*" && parsed.daysOfMonth.includes(wall.day);
  const dowMatch = parsed.daysOfWeek !== "*" && parsed.daysOfWeek.includes(wall.weekday);
  if (domStar && dowStar) return true;
  if (domStar) return dowMatch;
  if (dowStar) return domMatch;
  return domMatch || dowMatch;
}

export function nextCronRun(cron: string, from: Date, timezone?: string | null): Date | null {
  const normalized = normalizeCronSchedule(cron, timezone);
  const parsed = parseCron(normalized.cron);
  if (!parsed) return null;
  const zone = normalized.timezone;
  const start = new Date(from.getTime() + 1000);
  for (let offset = 0; offset < 400; offset += 1) {
    const probe = new Date(start.getTime() + offset * 86_400_000);
    const wall = wallClock(probe, zone);
    const dayDate = zonedDate(wall.year, wall.month, wall.day, 12, 0, zone);
    if (!cronOccursOnDate(normalized.cron, dayDate, zone)) continue;
    for (const hour of parsed.hours) {
      for (const minute of parsed.minutes) {
        const at = zonedDate(wall.year, wall.month, wall.day, hour, minute, zone);
        if (at.getTime() > from.getTime()) return at;
      }
    }
  }
  return null;
}

export function lastCronRun(cron: string, from: Date, timezone?: string | null): Date | null {
  const normalized = normalizeCronSchedule(cron, timezone);
  const parsed = parseCron(normalized.cron);
  if (!parsed) return null;
  const zone = normalized.timezone;
  for (let offset = 0; offset < 400; offset += 1) {
    const probe = new Date(from.getTime() - offset * 86_400_000);
    const wall = wallClock(probe, zone);
    const dayDate = zonedDate(wall.year, wall.month, wall.day, 12, 0, zone);
    if (!cronOccursOnDate(normalized.cron, dayDate, zone)) continue;
    for (let h = parsed.hours.length - 1; h >= 0; h -= 1) {
      const hour = parsed.hours[h]!;
      for (let m = parsed.minutes.length - 1; m >= 0; m -= 1) {
        const minute = parsed.minutes[m]!;
        const at = zonedDate(wall.year, wall.month, wall.day, hour, minute, zone);
        if (at.getTime() <= from.getTime()) return at;
      }
    }
  }
  return null;
}

function describeDays(days: number[]): string {
  const unique = [...new Set(days)].sort((a, b) => a - b);
  if (unique.length === 7) return "Every day";
  if (unique.join(",") === "1,2,3,4,5") return "Weekdays";
  if (unique.join(",") === "0,6") return "Weekends";
  if (unique.length === 1) return `Every ${DAY_NAMES[unique[0]!]}`;
  return unique.map((day) => DAY_SHORT[day]).join(", ");
}

function describeComplexDays(parsed: CronFields): string {
  if (parsed.daysOfMonth !== "*" && parsed.daysOfWeek === "*") {
    return `On day ${formatNumberList(parsed.daysOfMonth)} of the month`;
  }
  if (parsed.daysOfWeek !== "*" && parsed.daysOfMonth === "*") {
    return describeDays(parsed.daysOfWeek);
  }
  if (parsed.daysOfMonth !== "*" && parsed.daysOfWeek !== "*") {
    return `On day ${formatNumberList(parsed.daysOfMonth)} or ${describeDays(parsed.daysOfWeek)}`;
  }
  return "Every day";
}

function formatNumberList(values: number[]): string {
  if (values.length === 0) return "";
  const ranges: string[] = [];
  let start = values[0]!;
  let prev = values[0]!;
  for (let i = 1; i <= values.length; i += 1) {
    const current = values[i];
    if (current === prev + 1) {
      prev = current;
      continue;
    }
    ranges.push(start === prev ? String(start) : `${start}–${prev}`);
    if (current != null) {
      start = current;
      prev = current;
    }
  }
  return ranges.join(", ");
}

function formatHourMinute(hour: number, minute: number): string {
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function parseFieldOrStar(field: string, min: number, max: number): number[] | "*" | null {
  if (field === "*") return "*";
  return parseField(field, min, max);
}

function parseDow(field: string): number[] | "*" | null {
  if (field === "*") return "*";
  const parsed = parseField(field, 0, 7);
  if (!parsed) return null;
  return [...new Set(parsed.map((day) => (day === 7 ? 0 : day)))].sort((a, b) => a - b);
}

function parseField(field: string, min: number, max: number): number[] | null {
  const values = new Set<number>();
  for (const piece of field.split(",")) {
    const stepMatch = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(piece.trim());
    if (!stepMatch) return null;
    const range = stepMatch[1]!;
    const step = stepMatch[2] ? Number(stepMatch[2]) : 1;
    if (!Number.isInteger(step) || step < 1) return null;
    let start = min;
    let end = max;
    if (range !== "*") {
      const bounds = range.split("-").map((part) => Number(part));
      start = bounds[0]!;
      end = bounds[1] ?? bounds[0]!;
    }
    if (![start, end].every((value) => Number.isInteger(value) && value >= min && value <= max) || start > end) {
      return null;
    }
    for (let value = start; value <= end; value += step) values.add(value);
  }
  return [...values].sort((a, b) => a - b);
}

type WallClock = { year: number; month: number; day: number; hour: number; minute: number; weekday: number };

function wallClock(date: Date, timezone?: string | null): WallClock {
  const zone = timezone?.trim() || undefined;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hourCycle: "h23",
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  const weekdayName = parts.weekday ?? "Sun";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(weekdayName);
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    weekday: weekday >= 0 ? weekday : 0,
  };
}

function zonedDate(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timezone?: string | null,
): Date {
  const zone = timezone?.trim();
  if (!zone) return new Date(year, month - 1, day, hour, minute, 0, 0);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const first = utcGuess - tzOffsetMs(new Date(utcGuess), zone);
  const second = utcGuess - tzOffsetMs(new Date(first), zone);
  return new Date(second);
}

function tzOffsetMs(date: Date, timeZone: string): number {
  const wall = wallClock(date, timeZone);
  const asUtc = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, 0, 0);
  return asUtc - date.getTime();
}
