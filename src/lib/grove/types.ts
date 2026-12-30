export type Repeat = "none" | "daily" | "weekly" | "monthly";

export type Jot = {
  id: string;
  title: string;
  date: string;
  repeat: Repeat;
  done: boolean;
  completedOn: string[];
};

export type BotRole = "research" | "writing" | "ops" | "wellness" | "creative";

export type Personality = "precise" | "energetic" | "calm" | "curious";

export type Stage = "baby" | "toddler" | "junior" | "adult" | "senior" | "legend";

export type BotStatus = "idle" | "working" | "sleeping";

export type FigurePose = BotStatus | "preparing";

export type Routine = {
  id: string;
  title: string;
  days: number[];
  time: string;
  enabled: boolean;
  paused: boolean;
  promptPreview: string;
  cron?: string;
  timezone?: string;
  triggerKind?: string;
  scheduleLabel?: string;
  editableSchedule?: boolean;
  nextRunAt?: string;
  lastRunAt?: string;
  lastRunStatus?: string;
  runCount?: number;
  internal?: boolean;
  showInGrove?: boolean;
  pendingActionId?: string;
  live?: boolean;
};

export type Report = {
  id: string;
  at: string;
  summary: string;
  detail: string;
};

export type Bot = {
  id: string;
  name: string;
  grokId: string;
  role: BotRole;
  personality: Personality;
  createdAt: string;
  interactions: number;
  routines: Routine[];
  reports: Report[];
  /** Completed routine runs, scheduled and manual. */
  routinesCompleted?: number;
  /** Scheduled completions have been counted through this instant. */
  runsSettledThrough?: string;
  discontinued: boolean;
  discontinuedAt?: string;
  /** Starter schedule, not pulled from a live Grok Bot. */
  placeholder?: boolean;
  /** Illustrative bot, not connected. */
  sample?: boolean;
  /** Pulled from the Grok Bot routines sync. */
  live?: boolean;
  connected?: boolean;
  internal?: boolean;
  lastRunStatus?: string;
  pending?: boolean;
  /** Custom descriptor shown under the bot name. Null/undefined uses the role default. */
  descriptor?: string | null;
  /** Name from the last routines sync, before a Grove display-name override. */
  syncedName?: string;
  /** Grove-side display name override. Null/undefined uses the synced name. */
  displayName?: string | null;
  /** Manual chat/session runs that are not already counted on a visible routine. */
  manualRunCount?: number;
  lastManualRunAt?: string;
  /** True when this live bot has 0 visible non-internal routines and is tracked by sessions. */
  manualOnly?: boolean;
};

export type GEvent = {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  /** Google Calendar htmlLink, when the source provided one. */
  link?: string;
  /** Google Calendar event color, when the source assigned one. */
  color?: string;
  /** Google Calendar colorId `"1"`–`"11"`, when the event has its own color. */
  colorId?: string;
  calendarId?: string;
  status?: string;
  sample?: boolean;
  /** Local edit waiting for the next routine sync. */
  pendingSync?: boolean;
  description?: string;
};

export type CalendarSyncMode = "live" | "sample";

export type ViewMode = "day" | "week" | "month";

export type WeekStart = 0 | 1;

export type SourceFlags = {
  bots: boolean;
  events: boolean;
  jots: boolean;
};

export type RemoteKind = "idle" | "google" | "pending" | "error" | "login";

export type DensityLevel = "calm" | "light" | "busy" | "emergency";
