import {
  addDays,
  differenceInCalendarDays,
  format,
  parseISO,
  startOfDay,
  startOfWeek,
} from "date-fns";
import type {
  Bot,
  BotRole,
  BotStatus,
  DensityLevel,
  FigurePose,
  GEvent,
  Jot,
  Personality,
  Repeat,
  Routine,
  Stage,
} from "./types";
import { eventOccursOnDay } from "./google-calendar.ts";
import { cronOccursOnDate, lastCronRun, nextCronRun } from "./cron-schedule.ts";

const STAGE_DAYS: { stage: Stage; min: number }[] = [
  { stage: "legend", min: 730 },
  { stage: "senior", min: 365 },
  { stage: "adult", min: 90 },
  { stage: "junior", min: 30 },
  { stage: "toddler", min: 7 },
  { stage: "baby", min: 0 },
];

const REPEAT_FACTOR: Record<Repeat, number> = {
  none: 1,
  monthly: 0.85,
  weekly: 0.5,
  daily: 0.12,
};

/** Relative busyness points. Work is scored per scheduled hour. */
export const BUSYNESS_WEIGHT = {
  jot: 3,
  deadline: 2.5,
  appointment: 1.25,
  work: 0.2,
} as const;

export const DEFAULT_WORK_HOURS = 5;
export const DENSITY_WINDOW_DAYS = 7;

export type DensityBreakdown = {
  jots: number;
  deadlines: number;
  appointments: number;
  workCount: number;
  workHours: number;
};

export type BusynessCalendar = {
  id: string;
  summary: string;
};

const DEADLINE_LABEL = /\bdeadlines?\b/i;
const APPOINTMENT_LABEL = /\bappointments?\b/i;
const WORK_LABEL = /\bwork\b/i;
const HOLIDAY_LABEL = /\bholidays?\b/i;
const HOLIDAY_CALENDAR_ID = /#holiday@|holiday@group\.v\.calendar\.google\.com/i;

export const ROLE_BLURB: Record<BotRole, string> = {
  research: "Finds and files what you asked.",
  writing: "Keeps drafts moving.",
  ops: "Clears the small logistics.",
  wellness: "Reminds you to come back to yourself.",
  creative: "Collects sparks before they fade.",
};

export const STAGE_LABEL: Record<Stage, string> = {
  baby: "Baby",
  toddler: "Toddler",
  junior: "Junior",
  adult: "Adult",
  senior: "Senior",
  legend: "Legend",
};

export const DENSITY_COPY: Record<DensityLevel, { title: string; hint: string }> = {
  calm: {
    title: "Open space",
    hint: "The days ahead are quiet. Plenty of room around you.",
  },
  light: {
    title: "A light step",
    hint: "A few things sit nearby. Easy to move through.",
  },
  busy: {
    title: "Filling up",
    hint: "The next stretch has real weight. One checkoff loosens it.",
  },
  emergency: {
    title: "A lot is waiting",
    hint: "Crowded, not a verdict. Clearing one thing makes room.",
  },
};

export function dayKey(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function ageDays(createdAt: string, now: Date): number {
  return Math.max(0, differenceInCalendarDays(now, parseISO(createdAt)));
}

export function stageFor(createdAt: string, now: Date): Stage {
  const days = ageDays(createdAt, now);
  return STAGE_DAYS.find((row) => days >= row.min)?.stage ?? "baby";
}

export function stageRank(stage: Stage): number {
  return ["baby", "toddler", "junior", "adult", "senior", "legend"].indexOf(stage);
}

export function ageLabel(createdAt: string, now: Date): string {
  const days = ageDays(createdAt, now);
  if (days < 14) return days === 1 ? "1 day" : `${days} days`;
  if (days < 60) {
    const weeks = Math.max(1, Math.round(days / 7));
    return weeks === 1 ? "1 week" : `${weeks} weeks`;
  }
  if (days < 365) {
    const months = Math.max(1, Math.floor(days / 30));
    return months === 1 ? "1 month" : `${months} months`;
  }
  const years = Math.floor(days / 365);
  const months = Math.floor((days % 365) / 30);
  if (!months) return years === 1 ? "1 year" : `${years} years`;
  return `${years}y ${months}m`;
}

export function personalityFor(role: BotRole): Personality {
  if (role === "writing") return "precise";
  if (role === "ops") return "energetic";
  if (role === "wellness") return "calm";
  return "curious";
}

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map((part) => Number(part));
  return (h || 0) * 60 + (m || 0);
}

export function routineRuns(bot: Bot, until: Date): number {
  const end = bot.discontinuedAt ? parseISO(bot.discontinuedAt) : until;
  const start = startOfDay(parseISO(bot.createdAt));
  const last = startOfDay(end);
  if (last < start) return 0;
  let count = 0;
  const span = differenceInCalendarDays(last, start);
  const capped = Math.min(span, 800);
  for (let i = 0; i <= capped; i += 1) {
    const day = addDays(start, i);
    const dow = day.getDay();
    for (const routine of bot.routines) {
      if (!routine.enabled || routine.paused) continue;
      if (routine.days.includes(dow)) count += 1;
    }
  }
  return count;
}

const RUN_MINUTES = 50;

export function scheduledCompletions(bot: Bot, after: Date, until: Date): number {
  const endLimit = bot.discontinuedAt ? earlier(parseISO(bot.discontinuedAt), until) : until;
  if (endLimit <= after) return 0;
  const first = startOfDay(after);
  const span = differenceInCalendarDays(startOfDay(endLimit), first);
  const capped = Math.min(Math.max(span, 0), 800);
  let count = 0;
  for (let i = 0; i <= capped; i += 1) {
    const day = addDays(first, i);
    const dow = day.getDay();
    for (const routine of bot.routines) {
      if (!routine.enabled || routine.paused || !routine.days.includes(dow)) continue;
      const endAt = new Date(day);
      endAt.setHours(0, 0, 0, 0);
      endAt.setMinutes(minutesOf(routine.time) + RUN_MINUTES);
      if (endAt > after && endAt <= endLimit) count += 1;
    }
  }
  return count;
}

function earlier(left: Date, right: Date): Date {
  return left.getTime() < right.getTime() ? left : right;
}

export function bondFor(bot: Bot, now: Date): number {
  const age = Math.min(ageDays(bot.createdAt, now), 500);
  const runs = Math.min(routineRuns(bot, now), 260);
  const score = age * 0.07 + runs * 0.3 + bot.interactions * 1.5;
  return Math.round(Math.max(0, Math.min(100, score)));
}

export function routineOccursOn(routine: Routine, date: Date): boolean {
  if (!routine.enabled || routine.paused) return false;
  if (routine.cron) return cronOccursOnDate(routine.cron, date, routine.timezone);
  return routine.days.includes(date.getDay());
}

export function nextRoutineMinutes(bot: Bot, now: Date): number | null {
  const next = nextRoutineAt(bot, now);
  if (!next) return null;
  return Math.max(0, Math.round((next.getTime() - now.getTime()) / 60_000));
}

export function botIsManualOnly(bot: Bot): boolean {
  if (bot.manualOnly === true) return true;
  return bot.live === true && bot.routines.length === 0;
}

export function botIsManualActive(bot: Bot): boolean {
  return botIsManualOnly(bot);
}

export function nextRunLabel(bot: Bot, now: Date): string {
  if (botIsManualOnly(bot)) return "Manual";
  const next = nextRoutineAt(bot, now);
  if (!next) return "—";
  const delta = Math.max(0, Math.round((next.getTime() - now.getTime()) / 60_000));
  if (delta <= 0) return "Now";
  const ahead = Math.round((startOfDay(next).getTime() - startOfDay(now).getTime()) / 86_400_000);
  if (ahead === 0) {
    if (delta < 60) return `${delta}m`;
    const hours = Math.floor(delta / 60);
    const rest = delta % 60;
    return rest ? `${hours}h ${rest}m` : `${hours}h`;
  }
  if (ahead === 1) return "Tomorrow";
  return `${ahead}d`;
}

export function sampleRunningBot(now: Date): Bot {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const wrapped = ((minutes - 18) % (24 * 60) + 24 * 60) % (24 * 60);
  const time = `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
  return {
    id: "sample-sol",
    name: "Sol",
    grokId: "sample-sol",
    role: "creative",
    personality: "energetic",
    createdAt: "2026-11-09T15:00:00.000Z",
    interactions: 4,
    routines: [
      {
        id: "sample-sol-color",
        title: "Color pass",
        days: [0, 1, 2, 3, 4, 5, 6],
        time,
        enabled: true,
        paused: false,
        promptPreview: "Sample only. Not a live Grok Bot.",
      },
    ],
    reports: [
      {
        id: "sample-sol-r1",
        at: now.toISOString(),
        summary: "Sample run in progress. Sol is not connected.",
        detail: "Shown so the working pose is visible. Turn it off under Sample running bot.",
      },
    ],
    routinesCompleted: 4,
    discontinued: false,
    sample: true,
  };
}

export function withSampleBots(bots: Bot[], show: boolean, now: Date | null): Bot[] {
  const real = bots.filter((bot) => !bot.sample);
  if (!show || !now) return real;
  if (real.some((bot) => bot.live)) return real;
  return [...real, sampleRunningBot(now)];
}
const SAMPLE_COUNTS: Record<string, number> = { pip: 12, mara: 47, otto: 86 };
const SAMPLE_CYCLES: Record<string, number> = { pip: 35, mara: 154, otto: 75 };

export function sampleRunCount(bot: Bot): number {
  const known = SAMPLE_COUNTS[bot.id];
  if (known) return known;
  const mix = [...bot.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return 4 + (mix % 36);
}

export function sampleTimerLabel(bot: Bot, now: Date): string {
  const cycle = SAMPLE_CYCLES[bot.id] ?? 60 + (bot.name.charCodeAt(0) % 50);
  const phase = [...bot.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const minute = Math.floor(now.getTime() / 60_000);
  const left = cycle - ((minute + phase) % cycle);
  if (left <= 1) return "Now";
  if (left < 60) return `${left}m`;
  const hours = Math.floor(left / 60);
  const rest = left % 60;
  return rest ? `${hours}h ${rest}m` : `${hours}h`;
}

export function figurePose(bot: Bot, now: Date): FigurePose {
  if (bot.discontinued) return "sleeping";
  const status = statusFor(bot, now);
  if (status === "working") return "working";
  if (status === "sleeping") return "sleeping";
  const next = nextRoutineMinutes(bot, now);
  if (next !== null && next <= 24 * 60) return "preparing";
  return "sleeping";
}

export function statusFor(bot: Bot, now: Date): BotStatus {
  if (bot.discontinued) return "sleeping";
  const live = bot.routines.filter((routine) => routine.enabled && !routine.paused);
  if (live.length === 0) return "sleeping";
  const minutes = now.getHours() * 60 + now.getMinutes();
  const working = live.some((routine) => {
    if (routineOccursOn(routine, now)) {
      const start = minutesOf(routine.time);
      if (minutes >= start && minutes < start + 50) return true;
    }
    const yesterday = addDays(now, -1);
    if (routineOccursOn(routine, yesterday)) {
      const start = minutesOf(routine.time);
      const overflow = start + 50 - 24 * 60;
      if (overflow > 0 && minutes < overflow) return true;
    }
    return false;
  });
  if (working) return "working";
  const hour = now.getHours();
  if (hour >= 22 || hour < 6) return "sleeping";
  return "idle";
}

export type GearFlags = {
  roleTool: boolean;
  glasses: boolean;
  cane: boolean;
  legend: boolean;
};

export function gearFor(bot: Bot, now: Date): GearFlags {
  const stage = stageFor(bot.createdAt, now);
  const bond = bondFor(bot, now);
  const rank = stageRank(stage);
  return {
    roleTool: rank >= 2 || bond >= 18,
    glasses: stage === "senior" || stage === "legend",
    cane:
      (stage === "senior" || stage === "legend") &&
      (bot.role === "ops" || bot.role === "wellness" || bot.role === "writing"),
    legend: stage === "legend",
  };
}

export function jotOccursOn(jot: Jot, date: Date): boolean {
  const start = startOfDay(parseISO(jot.date));
  const day = startOfDay(date);
  if (day < start) return false;
  if (jot.repeat === "none") return day.getTime() === start.getTime();
  if (jot.repeat === "daily") return true;
  if (jot.repeat === "weekly") return day.getDay() === start.getDay();
  const last = new Date(day.getFullYear(), day.getMonth() + 1, 0).getDate();
  return day.getDate() === Math.min(start.getDate(), last);
}

export function jotDoneOn(jot: Jot, date: Date): boolean {
  if (!jotOccursOn(jot, date)) return false;
  if (jot.repeat === "none") return jot.done;
  return jot.completedOn.includes(dayKey(date));
}

export function eventOnDay(event: GEvent, key: string): boolean {
  return eventOccursOnDay(event, key);
}

export const JOT_SWATCHES = ["#e07a3d", "#0e7c72", "#5484ed", "#8e5bd6", "#d4534e"] as const;

export function jotSwatch(jots: Jot[], jot: Jot, date: Date): string {
  const occurring = jots
    .filter((item) => jotOccursOn(item, date))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id.localeCompare(b.id)));
  const used = new Set<number>();
  for (const [order, item] of occurring.entries()) {
    let index = 0;
    if (used.size >= JOT_SWATCHES.length) index = order % JOT_SWATCHES.length;
    else while (used.has(index)) index += 1;
    if (used.size < JOT_SWATCHES.length) used.add(index);
    if (item.id === jot.id) return JOT_SWATCHES[index] ?? JOT_SWATCHES[0];
  }
  return JOT_SWATCHES[0];
}

export function eventColor(event: GEvent): string {
  return event.color && /^#[0-9a-fA-F]{6}$/.test(event.color) ? event.color : "#039be5";
}

export function eventMinutes(event: GEvent): number {
  if (event.allDay) return 0;
  const start = parseISO(event.start);
  return start.getHours() * 60 + start.getMinutes();
}

export function densityLevel(score: number): DensityLevel {
  if (score >= 18) return "emergency";
  if (score >= 9) return "busy";
  if (score > 0) return "light";
  return "calm";
}

export function isHolidayCalendar(calendar: BusynessCalendar): boolean {
  return HOLIDAY_CALENDAR_ID.test(calendar.id) || HOLIDAY_LABEL.test(calendar.summary);
}

export function isHolidayEvent(event: GEvent, calendars: BusynessCalendar[] = []): boolean {
  if (HOLIDAY_LABEL.test(event.title)) return true;
  if (event.calendarId && HOLIDAY_CALENDAR_ID.test(event.calendarId)) return true;
  if (!event.calendarId) return false;
  const calendar = calendars.find((item) => item.id === event.calendarId);
  return calendar ? isHolidayCalendar(calendar) : false;
}

export function eventBusynessKind(
  event: GEvent,
  calendars: BusynessCalendar[] = [],
): "deadline" | "appointment" | "work" | null {
  if (isHolidayEvent(event, calendars)) return null;
  if (DEADLINE_LABEL.test(event.title)) return "deadline";
  if (APPOINTMENT_LABEL.test(event.title)) return "appointment";
  if (WORK_LABEL.test(event.title)) return "work";
  return null;
}

function rangeDayCount(rangeStart: Date, rangeEnd: Date): number {
  return Math.max(0, differenceInCalendarDays(startOfDay(rangeEnd), startOfDay(rangeStart)));
}

function eventOverlapsRange(event: GEvent, rangeStart: Date, rangeEnd: Date): boolean {
  const days = rangeDayCount(rangeStart, rangeEnd);
  const start = startOfDay(rangeStart);
  for (let offset = 0; offset < days; offset += 1) {
    if (eventOnDay(event, dayKey(addDays(start, offset)))) return true;
  }
  return false;
}

function allDayOverlapDays(event: GEvent, rangeStart: Date, rangeEnd: Date): number {
  const days = rangeDayCount(rangeStart, rangeEnd);
  const start = startOfDay(rangeStart);
  let count = 0;
  for (let offset = 0; offset < days; offset += 1) {
    if (eventOnDay(event, dayKey(addDays(start, offset)))) count += 1;
  }
  return count;
}

function timedWorkHours(event: GEvent, rangeStart: Date, rangeEnd: Date): number | null {
  const start = parseISO(event.start);
  const end = parseISO(event.end);
  if (Number.isNaN(start.getTime())) return 0;
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) return null;
  const overlapStart = start.getTime() > rangeStart.getTime() ? start : rangeStart;
  const overlapEnd = end.getTime() < rangeEnd.getTime() ? end : rangeEnd;
  if (overlapEnd.getTime() <= overlapStart.getTime()) return 0;
  return (overlapEnd.getTime() - overlapStart.getTime()) / 3_600_000;
}

/** Hours of a Work event inside [rangeStart, rangeEnd). All-day or invalid duration defaults to 5h per overlapping day. */
export function workDurationHours(event: GEvent, rangeStart: Date, rangeEnd: Date): number {
  if (!(rangeEnd.getTime() > rangeStart.getTime())) return 0;
  if (event.allDay) return allDayOverlapDays(event, rangeStart, rangeEnd) * DEFAULT_WORK_HOURS;
  const timed = timedWorkHours(event, rangeStart, rangeEnd);
  if (timed === null) return eventOverlapsRange(event, rangeStart, rangeEnd) ? DEFAULT_WORK_HOURS : 0;
  return timed;
}

export function workHoursOnDay(event: GEvent, date: Date): number {
  const dayStart = startOfDay(date);
  return workDurationHours(event, dayStart, addDays(dayStart, 1));
}

export function eventBusynessWeight(
  event: GEvent,
  calendars: BusynessCalendar[] = [],
  date?: Date,
): number {
  const kind = eventBusynessKind(event, calendars);
  if (!kind) return 0;
  if (kind !== "work") return BUSYNESS_WEIGHT[kind];
  const hours = date ? workHoursOnDay(event, date) : fullWorkHours(event);
  return hours * BUSYNESS_WEIGHT.work;
}

function fullWorkHours(event: GEvent): number {
  if (event.allDay) return DEFAULT_WORK_HOURS;
  const start = parseISO(event.start);
  const end = parseISO(event.end);
  if (Number.isNaN(start.getTime())) return 0;
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) return DEFAULT_WORK_HOURS;
  return (end.getTime() - start.getTime()) / 3_600_000;
}

export function jotBusynessWeight(jot: Jot, date: Date): number {
  if (!jotOccursOn(jot, date) || jotDoneOn(jot, date)) return 0;
  return BUSYNESS_WEIGHT.jot;
}

export function routineBusynessWeight(): number {
  return 0;
}

export function dayBusynessScore(
  date: Date,
  jots: Jot[],
  events: GEvent[],
  calendars: BusynessCalendar[] = [],
): number {
  const key = dayKey(date);
  let score = 0;
  for (const jot of jots) score += jotBusynessWeight(jot, date);
  for (const event of events) {
    if (eventOnDay(event, key)) score += eventBusynessWeight(event, calendars, date);
  }
  return Math.round(score * 100) / 100;
}

function windowRange(anchor: Date, days: number): { start: Date; end: Date } {
  const start = startOfDay(anchor);
  return { start, end: addDays(start, days) };
}

export function densityBreakdown(
  anchor: Date,
  days: number,
  jots: Jot[],
  events: GEvent[],
  calendars: BusynessCalendar[] = [],
): DensityBreakdown {
  const { start, end } = windowRange(anchor, days);
  const openJots = new Set<string>();
  for (let offset = 0; offset < days; offset += 1) {
    const day = addDays(start, offset);
    for (const jot of jots) {
      if (jotBusynessWeight(jot, day) > 0) openJots.add(jot.id);
    }
  }
  const deadlines = new Set<string>();
  const appointments = new Set<string>();
  const work = new Set<string>();
  let workHours = 0;
  for (const event of events) {
    const kind = eventBusynessKind(event, calendars);
    if (!kind || !eventOverlapsRange(event, start, end)) continue;
    if (kind === "deadline") deadlines.add(event.id);
    else if (kind === "appointment") appointments.add(event.id);
    else {
      work.add(event.id);
      workHours += workDurationHours(event, start, end);
    }
  }
  return {
    jots: openJots.size,
    deadlines: deadlines.size,
    appointments: appointments.size,
    workCount: work.size,
    workHours: Math.round(workHours * 100) / 100,
  };
}

export function formatDensityBreakdown(breakdown: DensityBreakdown): string {
  const parts: string[] = [];
  if (breakdown.jots > 0) {
    parts.push(`${breakdown.jots} ${breakdown.jots === 1 ? "jot" : "jots"}`);
  }
  if (breakdown.deadlines > 0) {
    parts.push(`${breakdown.deadlines} ${breakdown.deadlines === 1 ? "deadline" : "deadlines"}`);
  }
  if (breakdown.appointments > 0) {
    parts.push(
      `${breakdown.appointments} ${breakdown.appointments === 1 ? "appointment" : "appointments"}`,
    );
  }
  if (breakdown.workCount > 0) {
    const hours = Math.round(breakdown.workHours);
    parts.push(`${breakdown.workCount} work (${hours}h)`);
  }
  return parts.length ? parts.join(" · ") : "Nothing weighed ahead";
}

export function densityScore(
  anchor: Date,
  jots: Jot[],
  events: GEvent[],
  calendars: BusynessCalendar[] = [],
): number {
  const { start, end } = windowRange(anchor, DENSITY_WINDOW_DAYS);
  let score = 0;
  for (let offset = 0; offset < DENSITY_WINDOW_DAYS; offset += 1) {
    const day = addDays(start, offset);
    for (const jot of jots) {
      const jotWeight = jotBusynessWeight(jot, day);
      if (!jotWeight) continue;
      score += jotWeight * REPEAT_FACTOR[jot.repeat];
    }
  }
  for (const event of events) {
    const kind = eventBusynessKind(event, calendars);
    if (!kind || !eventOverlapsRange(event, start, end)) continue;
    if (kind === "work") score += workDurationHours(event, start, end) * BUSYNESS_WEIGHT.work;
    else score += BUSYNESS_WEIGHT[kind];
  }
  return Math.round(score * 10) / 10;
}

export function openCount(
  anchor: Date,
  days: number,
  jots: Jot[],
  events: GEvent[],
  calendars: BusynessCalendar[] = [],
): number {
  const start = startOfDay(anchor);
  let count = 0;
  for (let offset = 0; offset < days; offset += 1) {
    const day = addDays(start, offset);
    const key = dayKey(day);
    for (const jot of jots) {
      if (jotBusynessWeight(jot, day) > 0) count += 1;
    }
    for (const event of events) {
      if (eventOnDay(event, key) && eventBusynessWeight(event, calendars) > 0) count += 1;
    }
  }
  return count;
}

export function sampleEvents(now: Date): GEvent[] {
  const year = now.getFullYear();
  const month = now.getMonth();
  const at = (
    day: number,
    hour: number,
    minute: number,
    title: string,
    minutes = 60,
    color?: string,
  ): GEvent => {
    const start = new Date(year, month, day, hour, minute, 0, 0);
    const end = new Date(start.getTime() + minutes * 60_000);
    return {
      id: `sample-${month}-${day}-${hour}-${title}`,
      title,
      start: start.toISOString(),
      end: end.toISOString(),
      allDay: false,
      sample: true,
      color,
    };
  };
  const allDay = (day: number, title: string, color: string): GEvent => {
    const start = new Date(year, month, day);
    const end = new Date(year, month, day + 1);
    const keyOf = (date: Date) => {
      const monthNumber = String(date.getMonth() + 1).padStart(2, "0");
      const dayNumber = String(date.getDate()).padStart(2, "0");
      return `${date.getFullYear()}-${monthNumber}-${dayNumber}`;
    };
    return {
      id: `sample-day-${month}-${day}-${title}`,
      title,
      start: keyOf(start),
      end: keyOf(end),
      allDay: true,
      sample: true,
      color,
    };
  };
  return [
    at(1, 9, 30, "Kickoff", 45, "#5484ed"),
    at(2, 14, 0, "Design review", 60, "#a4bdfc"),
    at(3, 11, 0, "Studio visit", 90, "#ffb878"),
    at(4, 16, 0, "School pickup", 40, "#51b749"),
    at(4, 16, 15, "Coffee nearby", 25, "#fbd75b"),
    at(7, 10, 0, "Clinic Work", 60, "#5484ed"),
    allDay(8, "Library hold", "#dbadff"),
    allDay(8, "Public Holiday", "#0b8043"),
    at(9, 13, 0, "Lunch with Nia", 50, "#46d6db"),
    at(10, 15, 0, "Focus block", 80, "#7ae7bf"),
    at(11, 18, 30, "Dinner", 90, "#dc2127"),
    at(14, 9, 0, "Dentist Appointment", 60, "#ff887c"),
    at(15, 11, 30, "Team sync", 45, "#5484ed"),
    at(16, 14, 0, "Apartment walkthrough", 90, "#51b749"),
    at(17, 10, 15, "Standup", 20, "#fbd75b"),
    at(18, 16, 0, "Errands", 60, "#ffb878"),
    allDay(20, "Farmers market", "#e1e1e1"),
    at(21, 10, 0, "Tax Deadline", 60, "#a4bdfc"),
    at(22, 13, 30, "Lunch", 45, "#46d6db"),
    allDay(23, "Out of office", "#e1e1e1"),
    at(28, 11, 0, "Year-end notes", 60, "#7ae7bf"),
    at(30, 15, 0, "Handoff", 45, "#dbadff"),
    ...weekOverlapSamples(now),
    ...busynessSamples(now),
  ];
}

function busynessSamples(now: Date): GEvent[] {
  const at = (
    offset: number,
    hour: number,
    minute: number,
    title: string,
    minutes: number,
    color: string,
  ): GEvent => {
    const day = addDays(startOfDay(now), offset);
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
    const end = new Date(start.getTime() + minutes * 60_000);
    return {
      id: `sample-busy-${offset}-${hour}-${title}`,
      title,
      start: start.toISOString(),
      end: end.toISOString(),
      allDay: false,
      sample: true,
      color,
    };
  };
  const holiday = addDays(startOfDay(now), 2);
  const holidayKey = `${holiday.getFullYear()}-${String(holiday.getMonth() + 1).padStart(2, "0")}-${String(holiday.getDate()).padStart(2, "0")}`;
  const holidayEnd = addDays(holiday, 1);
  const holidayEndKey = `${holidayEnd.getFullYear()}-${String(holidayEnd.getMonth() + 1).padStart(2, "0")}-${String(holidayEnd.getDate()).padStart(2, "0")}`;
  return [
    at(0, 9, 0, "Clinic Work", 60, "#5484ed"),
    at(1, 11, 0, "Dentist Appointment", 50, "#ff887c"),
    at(3, 16, 0, "Tax Deadline", 30, "#a4bdfc"),
    at(0, 18, 0, "Workout", 45, "#51b749"),
    {
      id: "sample-busy-holiday",
      title: "Public Holiday",
      start: holidayKey,
      end: holidayEndKey,
      allDay: true,
      sample: true,
      color: "#0b8043",
      calendarId: "en.usa#holiday@group.v.calendar.google.com",
    },
  ];
}

function weekOverlapSamples(now: Date): GEvent[] {
  const weekStart = startOfWeek(now, { weekStartsOn: 0 });
  const at = (
    offset: number,
    hour: number,
    minute: number,
    title: string,
    minutes: number,
    color: string,
  ): GEvent => {
    const day = addDays(weekStart, offset);
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute, 0, 0);
    const end = new Date(start.getTime() + minutes * 60_000);
    return {
      id: `sample-overlap-${offset}-${hour}-${minute}-${title}`,
      title,
      start: start.toISOString(),
      end: end.toISOString(),
      allDay: false,
      sample: true,
      color,
    };
  };
  return [
    at(0, 10, 0, "Studio pairing", 60, "#5484ed"),
    at(0, 10, 30, "Call with Ren", 45, "#fbd75b"),
    at(1, 11, 0, "Critique", 60, "#ffb878"),
    at(1, 11, 15, "Vendor hold", 50, "#51b749"),
    at(1, 11, 30, "Copy pass", 40, "#dbadff"),
    at(2, 8, 0, "Morning standup", 45, "#5484ed"),
    at(2, 15, 0, "Roadmap", 70, "#5484ed"),
    at(2, 15, 10, "Budget sync", 50, "#a4bdfc"),
    at(2, 15, 20, "Hiring loop", 55, "#ff887c"),
    at(2, 15, 30, "Ops check", 45, "#7ae7bf"),
    at(3, 14, 0, "Workshop A", 60, "#5484ed"),
    at(3, 14, 5, "Workshop B", 55, "#46d6db"),
    at(3, 14, 10, "Workshop C", 50, "#fbd75b"),
    at(3, 14, 15, "Workshop D", 45, "#ffb878"),
    at(3, 14, 20, "Workshop E", 40, "#51b749"),
    at(3, 14, 25, "Workshop F", 35, "#dbadff"),
    at(4, 9, 0, "Quick ping", 10, "#dc2127"),
    at(6, 9, 30, "Studio morning", 240, "#7ae7bf"),
    at(4, 9, 20, "Stand-up notes", 25, "#fbd75b"),
    at(4, 10, 0, "Behavioral Work: R.B", 60, "#7ae7bf"),
    at(4, 11, 0, "Review notes", 60, "#a4bdfc"),
    at(4, 16, 0, "School pickup", 40, "#51b749"),
    at(4, 16, 15, "Coffee nearby", 25, "#fbd75b"),
    at(5, 15, 0, "Market run", 15, "#ffb878"),
    at(6, 14, 0, "Saturday ping", 0, "#dc2127"),
  ];
}

export function formatClock(time: string): string {
  const [hRaw, mRaw] = time.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, "0")}${suffix}` : `${hour}${suffix}`;
}

export function formatClockLong(time: string): string {
  const [hRaw, mRaw] = time.split(":");
  const h = Number(hRaw);
  const m = Number(mRaw);
  const suffix = h >= 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(Number.isFinite(m) ? m : 0).padStart(2, "0")} ${suffix}`;
}

export const DAY_CODES = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;
export const DAY_PICKER_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;
export const DAY_PRESETS = {
  daily: [0, 1, 2, 3, 4, 5, 6],
  weekdays: [1, 2, 3, 4, 5],
  weekends: [0, 6],
} as const;

export type DayPreset = keyof typeof DAY_PRESETS;

export function daysMatchPreset(days: number[], preset: DayPreset): boolean {
  const expected = DAY_PRESETS[preset];
  if (days.length !== expected.length) return false;
  const set = new Set(days);
  return expected.every((day) => set.has(day));
}

export function routineIsOn(routine: { enabled: boolean; paused: boolean }): boolean {
  return routine.enabled && !routine.paused;
}

export function botSchedulePaused(bot: Bot): boolean {
  return bot.routines.length === 0 || bot.routines.every((routine) => !routineIsOn(routine));
}

export function nextRoutineAt(bot: Bot, now: Date): Date | null {
  let best: Date | null = null;
  for (const routine of bot.routines) {
    const at = nextRoutineOccurrence(routine, now);
    if (!at) continue;
    if (!best || at.getTime() < best.getTime()) best = at;
  }
  return best;
}

export function lastRoutineAt(bot: Bot, now: Date): Date | null {
  let best: Date | null = null;
  for (const routine of bot.routines) {
    const at = lastRoutineOccurrence(routine, now);
    if (!at) continue;
    if (!best || at.getTime() > best.getTime()) best = at;
  }
  return best;
}

export function nextRoutineOccurrence(
  routine: {
    days: number[];
    time: string;
    enabled: boolean;
    paused: boolean;
    cron?: string;
    timezone?: string;
    nextRunAt?: string;
  },
  now: Date,
): Date | null {
  if (!routineIsOn(routine)) return null;
  if (routine.nextRunAt) {
    const stamped = parseISO(routine.nextRunAt);
    if (!Number.isNaN(stamped.getTime()) && stamped.getTime() >= now.getTime() - 60_000) return stamped;
  }
  if (routine.cron) return nextCronRun(routine.cron, now, routine.timezone);
  if (routine.days.length === 0) return null;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = minutesOf(routine.time);
  for (let ahead = 0; ahead < 8; ahead += 1) {
    const day = addDays(startOfDay(now), ahead);
    if (!routine.days.includes(day.getDay())) continue;
    if (ahead === 0 && start < minutes) continue;
    const at = new Date(day);
    at.setHours(Math.floor(start / 60), start % 60, 0, 0);
    return at;
  }
  return null;
}

export function lastRoutineOccurrence(
  routine: {
    days: number[];
    time: string;
    enabled: boolean;
    paused: boolean;
    cron?: string;
    timezone?: string;
    lastRunAt?: string;
  },
  now: Date,
): Date | null {
  if (routine.lastRunAt) {
    const stamped = parseISO(routine.lastRunAt);
    if (!Number.isNaN(stamped.getTime())) return stamped;
  }
  if (routine.cron) return lastCronRun(routine.cron, now, routine.timezone);
  if (routine.days.length === 0) return null;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = minutesOf(routine.time);
  for (let ago = 0; ago < 8; ago += 1) {
    const day = addDays(startOfDay(now), -ago);
    if (!routine.days.includes(day.getDay())) continue;
    if (ago === 0 && start > minutes) continue;
    const at = new Date(day);
    at.setHours(Math.floor(start / 60), start % 60, 0, 0);
    return at;
  }
  return null;
}

export function formatRunWhen(at: Date, now: Date): string {
  const time = format(at, "h:mm a");
  const delta = differenceInCalendarDays(startOfDay(at), startOfDay(now));
  if (delta === 0) return `today ${time}`;
  if (delta === 1) return `tomorrow ${time}`;
  if (delta === -1) return `yesterday ${time}`;
  return `${format(at, "EEE")} ${time}`;
}

export function rosterNextStatus(bot: Bot, now: Date): string {
  if (botIsManualActive(bot)) {
    const last = bot.lastManualRunAt ? parseISO(bot.lastManualRunAt) : null;
    if (last && !Number.isNaN(last.getTime()) && differenceInCalendarDays(startOfDay(now), startOfDay(last)) === 0) {
      return "Manual · Last used today";
    }
    return "Manual · Active";
  }
  if (botSchedulePaused(bot)) return "Paused";
  const next = nextRoutineAt(bot, now);
  if (!next) return "Paused";
  return `Next: ${formatRunWhen(next, now)}`;
}

export function routineLastRunLabel(
  routine: { days: number[]; time: string; enabled: boolean; paused: boolean },
  now: Date,
): string {
  const last = lastRoutineOccurrence(routine, now);
  return last ? `Last: ${formatRunWhen(last, now)}` : "Last: —";
}

export function routineNextRunLabel(
  routine: { days: number[]; time: string; enabled: boolean; paused: boolean },
  now: Date,
): string {
  if (!routineIsOn(routine)) return "Next: Paused";
  const next = nextRoutineOccurrence(routine, now);
  return next ? `Next: ${formatRunWhen(next, now)}` : "Next: —";
}

export function formatMinutesClock(minutes: number): string {
  const safe = Number.isFinite(minutes) ? Math.max(0, minutes) : 0;
  const hours = Math.floor(safe / 60);
  const mins = Math.floor(safe % 60);
  const suffix = hours >= 12 ? "PM" : "AM";
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(mins).padStart(2, "0")} ${suffix}`;
}

export function formatMinutesRange(start: number, end: number): string {
  return `${formatMinutesClock(start)} – ${formatMinutesClock(end)}`;
}

export function formatEventTime(event: GEvent): string {
  if (event.allDay) return "All day";
  const start = parseISO(event.start);
  const end = parseISO(event.end);
  if (Number.isNaN(start.getTime())) return "";
  if (Number.isNaN(end.getTime()) || end.getTime() <= start.getTime()) {
    return format(start, "h:mm a");
  }
  return `${format(start, "h:mm a")} – ${format(end, "h:mm a")}`;
}

export function dayLetters(weekStartsOn: 0 | 1): string[] {
  const letters = ["S", "M", "T", "W", "T", "F", "S"];
  return weekStartsOn === 1 ? [...letters.slice(1), letters[0]!] : letters;
}

export function weekdayNames(weekStartsOn: 0 | 1): string[] {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return weekStartsOn === 1 ? [...names.slice(1), names[0]!] : names;
}
