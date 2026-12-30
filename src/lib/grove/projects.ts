import { isExcludedBot } from "./excluded-bots.ts";

export const PROJECTS_WRITER_BOT_ID = "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8";
export const PROJECTS_WRITER_BOT_NAME = "Bot SUB_MANAGER";

export const PROJECT_BOT_MAX = 250;
export const PROJECT_MAX = 1000;
export const PROJECT_ACCOUNT_MAX = 2000;
export const PROJECT_HISTORY_MAX = 5000;

export const PROJECT_TYPES = ["venture", "recurring", "mini_task"] as const;
export const PROJECT_STATUSES = ["active", "paused", "done", "archived"] as const;
export const PROJECT_CONFIDENCE = ["confirmed", "inferred"] as const;
export const BLOCKER_ACTORS = ["jesus", "bot", "third_party"] as const;
export const ACCOUNT_TYPES = ["domain", "service", "social", "email", "app", "payment", "connector"] as const;
export const ACCOUNT_STATUSES = ["planned", "active", "pending_approval", "disabled"] as const;
export const COST_PERIODS = ["day", "month", "year", "one_time"] as const;
export const HISTORY_KINDS = [
  "baseline",
  "project_stage",
  "blocker_opened",
  "blocker_resolved",
  "account_added",
  "purchase",
  "signup",
  "status",
  "rename",
] as const;

export const VENTURE_PROJECT_STAGES = ["Idea", "Research", "Setup", "Building", "Launched", "Growing"] as const;
export const RECURRING_PROJECT_STAGES = ["Setup", "Operating"] as const;

export type ProjectType = (typeof PROJECT_TYPES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export type ProjectConfidence = (typeof PROJECT_CONFIDENCE)[number];
export type BlockerActor = (typeof BLOCKER_ACTORS)[number];
export type AccountType = (typeof ACCOUNT_TYPES)[number];
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];
export type CostPeriod = (typeof COST_PERIODS)[number];
export type HistoryKind = (typeof HISTORY_KINDS)[number];

export type ProjectTrackerBot = {
  id: string;
  name: string;
  previousNames: string[];
  transcriptReadable: boolean;
  note?: string;
  syncedName?: string;
  displayName?: string | null;
};

export type ProjectBlocker = {
  id: string;
  summary: string;
  whoActs: BlockerActor;
  needsJesus: boolean;
  openedAt: string;
  resolvedAt: string | null;
};

export type ProjectTrackerProject = {
  id: string;
  name: string;
  ownerBotId: string;
  collaboratorBotIds: string[];
  type: ProjectType;
  projectStages: string[];
  projectStage: string;
  status: ProjectStatus;
  blocked: boolean;
  blockers: ProjectBlocker[];
  nextStep: string | null;
  evidence: string;
  confidence: ProjectConfidence;
  lastActivityAt: string;
  lastCheckedAt: string;
};

export type ProjectAccountCost = {
  amount: number;
  currency: string;
  period: CostPeriod;
  note: string;
};

export type ProjectTrackerAccount = {
  id: string;
  type: AccountType;
  service: string;
  handleOrUrl: string | null;
  linkedProjectIds: string[];
  status: AccountStatus;
  cost: ProjectAccountCost | null;
  trialEndsAt: string | null;
  renewalAt: string | null;
  acquiredAt: string | null;
  autoRenew: boolean | null;
  notes: string | null;
};

export type ProjectTrackerHistory = {
  id: string;
  at: string;
  kind: HistoryKind;
  projectId: string | null;
  accountId: string | null;
  botId: string | null;
  summary: string;
  notified: boolean;
  baseline: boolean;
};

export type ProjectSyncPayload = {
  botId: string;
  botName: string;
  syncedAt: string;
  lastSweepAt: string | null;
  bots: ProjectTrackerBot[];
  projects: ProjectTrackerProject[];
  accounts: ProjectTrackerAccount[];
  history: ProjectTrackerHistory[];
};

export const NEEDS_YOU_RESPONSES = ["confirm", "not_necessary"] as const;
export type NeedsYouResponseKind = (typeof NEEDS_YOU_RESPONSES)[number];

export type NeedsYouResponseState = {
  blockerId: string;
  projectId: string;
  botId: string;
  projectName: string;
  blockerText: string;
  kind: "dismissed" | "answered";
  response: NeedsYouResponseKind | null;
  actionId: string | null;
  status: string;
  error: string | null;
  requestedAt: string;
};

export type ProjectFeed = {
  ok: true;
  syncedAt: string | null;
  lastSweepAt: string | null;
  revision: string;
  bots: ProjectTrackerBot[];
  projects: ProjectTrackerProject[];
  accounts: ProjectTrackerAccount[];
  history: ProjectTrackerHistory[];
  needsYouResponses: NeedsYouResponseState[];
};

export type NeedsYouItem = {
  blockerId: string;
  projectId: string;
  projectName: string;
  botId: string;
  botName: string;
  summary: string;
  openedAt: string;
  error?: string | null;
};

export type ProjectBotGroup = {
  bot: ProjectTrackerBot;
  projects: ProjectTrackerProject[];
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SECRET_KEY = /^(password|passwd|secret|token|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|private[_-]?key|credential|authorization)$/i;
const SECRET_VALUE =
  /(?:password|passwd|secret|api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i;
const SECRET_PREFIX = /^(?:sk-|sk_live_|sk_test_|ghp_|gho_|github_pat_|xox[baprs]-|Bearer\s+\S{12,}|AKIA[0-9A-Z]{16})/;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function optionalText(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function bool(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  return fallback;
}

function isoTime(value: unknown, field: string): string {
  const raw = text(value);
  if (!raw) throw new Error(`${field} is required.`);
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) throw new Error(`${field} must be an ISO time.`);
  return new Date(parsed).toISOString();
}

function optionalIsoTime(value: unknown, field: string): string | null {
  if (value == null || value === "") return null;
  return isoTime(value, field);
}

function dateOnly(value: unknown, field: string): string | null {
  if (value == null || value === "") return null;
  const raw = text(value);
  if (!DATE.test(raw)) throw new Error(`${field} must be YYYY-MM-DD.`);
  return raw;
}

function stringList(value: unknown, field: string): string[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error(`${field} must be an array.`);
  return value.map((item, index) => {
    const next = text(item);
    if (!next) throw new Error(`${field}[${index}] must be a string.`);
    return next;
  });
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  const raw = text(value);
  if ((allowed as readonly string[]).includes(raw)) return raw as T;
  throw new Error(`${field} is invalid.`);
}

function asRecord(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${field} must be an object.`);
  return value as Record<string, unknown>;
}

function looksLikeSecret(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (SECRET_VALUE.test(trimmed) || SECRET_PREFIX.test(trimmed)) return true;
  return false;
}

export function payloadContainsSecret(value: unknown, key = ""): boolean {
  if (SECRET_KEY.test(key) && value != null && value !== "") return true;
  if (typeof value === "string") return looksLikeSecret(value);
  if (Array.isArray(value)) return value.some((item) => payloadContainsSecret(item));
  if (value && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).some(([childKey, child]) =>
      payloadContainsSecret(child, childKey),
    );
  }
  return false;
}

function readBot(value: unknown, index: number): ProjectTrackerBot {
  const row = asRecord(value, `bots[${index}]`);
  const id = text(row.id);
  const name = text(row.name);
  if (!id) throw new Error(`bots[${index}].id is required.`);
  if (!name) throw new Error(`bots[${index}].name is required.`);
  const bot: ProjectTrackerBot = {
    id,
    name,
    previousNames: stringList(row.previousNames, `bots[${index}].previousNames`),
    transcriptReadable: row.transcriptReadable == null ? true : bool(row.transcriptReadable, true),
  };
  const note = optionalText(row.note);
  if (note) bot.note = note;
  return bot;
}

function readBlocker(value: unknown, field: string): ProjectBlocker {
  const row = asRecord(value, field);
  const id = text(row.id);
  const summary = text(row.summary);
  if (!id) throw new Error(`${field}.id is required.`);
  if (!summary) throw new Error(`${field}.summary is required.`);
  return {
    id,
    summary,
    whoActs: oneOf(row.whoActs, BLOCKER_ACTORS, `${field}.whoActs`),
    needsJesus: bool(row.needsJesus),
    openedAt: isoTime(row.openedAt, `${field}.openedAt`),
    resolvedAt: optionalIsoTime(row.resolvedAt, `${field}.resolvedAt`),
  };
}

function readProject(value: unknown, index: number): ProjectTrackerProject {
  const row = asRecord(value, `projects[${index}]`);
  const id = text(row.id);
  const name = text(row.name);
  const ownerBotId = text(row.ownerBotId);
  if (!id) throw new Error(`projects[${index}].id is required.`);
  if (!name) throw new Error(`projects[${index}].name is required.`);
  if (!ownerBotId) throw new Error(`projects[${index}].ownerBotId is required.`);
  const projectStages = stringList(row.projectStages, `projects[${index}].projectStages`);
  if (projectStages.length === 0) throw new Error(`projects[${index}].projectStages is required.`);
  const projectStage = text(row.projectStage);
  if (!projectStage) throw new Error(`projects[${index}].projectStage is required.`);
  const blockersRaw = row.blockers == null ? [] : row.blockers;
  if (!Array.isArray(blockersRaw)) throw new Error(`projects[${index}].blockers must be an array.`);
  return {
    id,
    name,
    ownerBotId,
    collaboratorBotIds: stringList(row.collaboratorBotIds, `projects[${index}].collaboratorBotIds`),
    type: oneOf(row.type, PROJECT_TYPES, `projects[${index}].type`),
    projectStages,
    projectStage,
    status: oneOf(row.status, PROJECT_STATUSES, `projects[${index}].status`),
    blocked: bool(row.blocked),
    blockers: blockersRaw.map((blocker, blockerIndex) =>
      readBlocker(blocker, `projects[${index}].blockers[${blockerIndex}]`),
    ),
    nextStep: optionalText(row.nextStep),
    evidence: text(row.evidence),
    confidence: oneOf(row.confidence, PROJECT_CONFIDENCE, `projects[${index}].confidence`),
    lastActivityAt: isoTime(row.lastActivityAt, `projects[${index}].lastActivityAt`),
    lastCheckedAt: isoTime(row.lastCheckedAt, `projects[${index}].lastCheckedAt`),
  };
}

function readCost(value: unknown, field: string): ProjectAccountCost | null {
  if (value == null) return null;
  const row = asRecord(value, field);
  const amount = typeof row.amount === "number" ? row.amount : Number(row.amount);
  if (!Number.isFinite(amount)) throw new Error(`${field}.amount must be a number.`);
  const currency = text(row.currency) || "USD";
  return {
    amount,
    currency,
    period: oneOf(row.period, COST_PERIODS, `${field}.period`),
    note: text(row.note),
  };
}

function readAccount(value: unknown, index: number): ProjectTrackerAccount {
  const row = asRecord(value, `accounts[${index}]`);
  const id = text(row.id);
  const service = text(row.service);
  if (!id) throw new Error(`accounts[${index}].id is required.`);
  if (!service) throw new Error(`accounts[${index}].service is required.`);
  const autoRenew = row.autoRenew == null ? null : bool(row.autoRenew);
  return {
    id,
    type: oneOf(row.type, ACCOUNT_TYPES, `accounts[${index}].type`),
    service,
    handleOrUrl: optionalText(row.handleOrUrl),
    linkedProjectIds: stringList(row.linkedProjectIds, `accounts[${index}].linkedProjectIds`),
    status: oneOf(row.status, ACCOUNT_STATUSES, `accounts[${index}].status`),
    cost: readCost(row.cost, `accounts[${index}].cost`),
    trialEndsAt: dateOnly(row.trialEndsAt, `accounts[${index}].trialEndsAt`),
    renewalAt: dateOnly(row.renewalAt, `accounts[${index}].renewalAt`),
    acquiredAt: dateOnly(row.acquiredAt, `accounts[${index}].acquiredAt`),
    autoRenew,
    notes: optionalText(row.notes),
  };
}

function readHistory(value: unknown, index: number): ProjectTrackerHistory {
  const row = asRecord(value, `history[${index}]`);
  const id = text(row.id);
  const summary = text(row.summary);
  if (!id) throw new Error(`history[${index}].id is required.`);
  if (!summary) throw new Error(`history[${index}].summary is required.`);
  return {
    id,
    at: isoTime(row.at, `history[${index}].at`),
    kind: oneOf(row.kind, HISTORY_KINDS, `history[${index}].kind`),
    projectId: optionalText(row.projectId),
    accountId: optionalText(row.accountId),
    botId: optionalText(row.botId),
    summary,
    notified: bool(row.notified),
    baseline: bool(row.baseline),
  };
}

function uniqueIds(ids: string[], field: string): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new Error(`${field} ids must be unique.`);
    seen.add(id);
  }
}

export function readProjectSync(payload: unknown): ProjectSyncPayload {
  const row = asRecord(payload, "body");
  if (payloadContainsSecret(row)) throw new Error("Payload looks like it contains a password, token, or secret.");
  const botId = text(row.botId);
  const botName = text(row.botName) || PROJECTS_WRITER_BOT_NAME;
  if (!botId) throw new Error("botId is required.");
  const botsRaw = row.bots ?? [];
  const projectsRaw = row.projects ?? [];
  const accountsRaw = row.accounts ?? [];
  const historyRaw = row.history ?? [];
  if (!Array.isArray(botsRaw)) throw new Error("bots must be an array.");
  if (!Array.isArray(projectsRaw)) throw new Error("projects must be an array.");
  if (!Array.isArray(accountsRaw)) throw new Error("accounts must be an array.");
  if (!Array.isArray(historyRaw)) throw new Error("history must be an array.");
  if (botsRaw.length > PROJECT_BOT_MAX) throw new Error(`At most ${PROJECT_BOT_MAX} bots.`);
  if (projectsRaw.length > PROJECT_MAX) throw new Error(`At most ${PROJECT_MAX} projects.`);
  if (accountsRaw.length > PROJECT_ACCOUNT_MAX) throw new Error(`At most ${PROJECT_ACCOUNT_MAX} accounts.`);
  if (historyRaw.length > PROJECT_HISTORY_MAX) throw new Error(`At most ${PROJECT_HISTORY_MAX} history rows.`);
  const bots = botsRaw.map(readBot);
  const projects = projectsRaw.map(readProject);
  const accounts = accountsRaw.map(readAccount);
  const history = historyRaw.map(readHistory);
  uniqueIds(
    bots.map((bot) => bot.id),
    "bots",
  );
  uniqueIds(
    projects.map((project) => project.id),
    "projects",
  );
  uniqueIds(
    accounts.map((account) => account.id),
    "accounts",
  );
  uniqueIds(
    history.map((item) => item.id),
    "history",
  );
  return {
    botId,
    botName,
    syncedAt: isoTime(row.syncedAt ?? new Date().toISOString(), "syncedAt"),
    lastSweepAt: optionalIsoTime(row.lastSweepAt, "lastSweepAt"),
    bots,
    projects,
    accounts,
    history,
  };
}

export function writerBotId(payload: unknown): string {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return "";
  return text((payload as { botId?: unknown }).botId);
}

export function filterExcludedProjectSync(payload: ProjectSyncPayload): ProjectSyncPayload {
  const excludedIds = new Set(
    payload.bots.filter((bot) => isExcludedBot(bot.id, bot.name)).map((bot) => bot.id),
  );
  for (const project of payload.projects) {
    if (isExcludedBot(project.ownerBotId)) excludedIds.add(project.ownerBotId);
  }
  const bots = payload.bots.filter((bot) => !excludedIds.has(bot.id) && !isExcludedBot(bot.id, bot.name));
  const projects = payload.projects
    .filter((project) => !excludedIds.has(project.ownerBotId) && !isExcludedBot(project.ownerBotId))
    .map((project) => ({
      ...project,
      collaboratorBotIds: project.collaboratorBotIds.filter((id) => !excludedIds.has(id) && !isExcludedBot(id)),
    }));
  const keptProjectIds = new Set(projects.map((project) => project.id));
  const accounts = payload.accounts.map((account) => ({
    ...account,
    linkedProjectIds: account.linkedProjectIds.filter((id) => keptProjectIds.has(id)),
  }));
  const history = payload.history.filter((item) => {
    if (item.botId && (excludedIds.has(item.botId) || isExcludedBot(item.botId))) return false;
    if (item.projectId && !keptProjectIds.has(item.projectId) && payload.projects.some((project) => project.id === item.projectId)) {
      return false;
    }
    return true;
  });
  return { ...payload, bots, projects, accounts, history };
}

export function defaultProjectStages(type: ProjectType): string[] {
  return type === "venture" ? [...VENTURE_PROJECT_STAGES] : [...RECURRING_PROJECT_STAGES];
}

export function projectNeedsYou(project: ProjectTrackerProject): boolean {
  return project.blockers.some((blocker) => blocker.needsJesus && blocker.resolvedAt == null);
}

export function needsYouItems(
  feed: Pick<ProjectFeed, "bots" | "projects"> & { needsYouResponses?: NeedsYouResponseState[] },
): NeedsYouItem[] {
  const bots = new Map(feed.bots.map((bot) => [bot.id, bot]));
  const responses = new Map((feed.needsYouResponses ?? []).map((row) => [row.blockerId, row]));
  const items: NeedsYouItem[] = [];
  for (const project of feed.projects) {
    const bot = bots.get(project.ownerBotId);
    for (const blocker of project.blockers) {
      if (!blocker.needsJesus || blocker.resolvedAt != null) continue;
      const state = responses.get(blocker.id);
      if (state?.kind === "dismissed") continue;
      if (
        state?.kind === "answered" &&
        state.blockerText === blocker.summary &&
        (state.status === "pending" || state.status === "delivered" || state.status === "applied")
      ) {
        continue;
      }
      items.push({
        blockerId: blocker.id,
        projectId: project.id,
        projectName: project.name,
        botId: project.ownerBotId,
        botName: bot?.name ?? project.ownerBotId,
        summary: blocker.summary,
        openedAt: blocker.openedAt,
        error: state?.kind === "answered" && state.status === "failed" ? state.error : null,
      });
    }
  }
  return items.sort((a, b) => Date.parse(a.openedAt) - Date.parse(b.openedAt));
}

export function findNeedsYouBlocker(
  feed: Pick<ProjectFeed, "projects">,
  blockerId: string,
): { project: ProjectTrackerProject; blocker: ProjectBlocker } | null {
  for (const project of feed.projects) {
    const blocker = project.blockers.find((item) => item.id === blockerId);
    if (blocker && blocker.needsJesus && blocker.resolvedAt == null) return { project, blocker };
  }
  return null;
}

export function groupProjectsByBot(feed: Pick<ProjectFeed, "bots" | "projects">): ProjectBotGroup[] {
  const byOwner = new Map<string, ProjectTrackerProject[]>();
  for (const project of feed.projects) {
    const list = byOwner.get(project.ownerBotId) ?? [];
    list.push(project);
    byOwner.set(project.ownerBotId, list);
  }
  const groups: ProjectBotGroup[] = [];
  const seen = new Set<string>();
  for (const bot of feed.bots) {
    const projects = byOwner.get(bot.id);
    if (!projects?.length) continue;
    groups.push({ bot, projects });
    seen.add(bot.id);
  }
  for (const [ownerBotId, projects] of byOwner) {
    if (seen.has(ownerBotId)) continue;
    groups.push({
      bot: { id: ownerBotId, name: ownerBotId, previousNames: [], transcriptReadable: true },
      projects,
    });
  }
  return groups;
}

function dateRank(value: string | null): number {
  if (!value) return Number.POSITIVE_INFINITY;
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed) ? parsed : Number.POSITIVE_INFINITY;
}

export function sortAccounts(accounts: ProjectTrackerAccount[]): ProjectTrackerAccount[] {
  return [...accounts].sort((a, b) => {
    const aTrial = a.trialEndsAt != null;
    const bTrial = b.trialEndsAt != null;
    if (aTrial !== bTrial) return aTrial ? -1 : 1;
    if (aTrial && bTrial) {
      const delta = dateRank(a.trialEndsAt) - dateRank(b.trialEndsAt);
      if (delta !== 0) return delta;
    }
    const aRenew = a.renewalAt != null;
    const bRenew = b.renewalAt != null;
    if (!aTrial && !bTrial) {
      if (aRenew !== bRenew) return aRenew ? -1 : 1;
      if (aRenew && bRenew) {
        const delta = dateRank(a.renewalAt) - dateRank(b.renewalAt);
        if (delta !== 0) return delta;
      }
    }
    return a.service.localeCompare(b.service) || a.id.localeCompare(b.id);
  });
}

export function filterAccounts(
  accounts: ProjectTrackerAccount[],
  projects: ProjectTrackerProject[],
  query: string,
): ProjectTrackerAccount[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return accounts;
  const projectName = new Map(projects.map((project) => [project.id, project.name.toLowerCase()]));
  return accounts.filter((account) => {
    const linked = account.linkedProjectIds.map((id) => projectName.get(id) ?? id.toLowerCase()).join(" ");
    return [account.service, account.handleOrUrl ?? "", account.type, linked].some((value) =>
      value.toLowerCase().includes(needle),
    );
  });
}

export function formatPacific(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(parsed));
}

export function formatPacificDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = Date.parse(`${value}T12:00:00.000Z`);
  if (!Number.isFinite(parsed)) return "—";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(parsed));
}

export function formatCost(cost: ProjectAccountCost | null): string {
  if (!cost) return "—";
  const amount = new Intl.NumberFormat("en-US", { style: "currency", currency: cost.currency || "USD" }).format(
    cost.amount,
  );
  const period = cost.period === "one_time" ? "once" : `/${cost.period}`;
  return cost.note ? `${amount} ${period} · ${cost.note}` : `${amount} ${period}`;
}

export function projectTypeLabel(type: ProjectType): string {
  if (type === "mini_task") return "Mini task";
  if (type === "recurring") return "Recurring";
  return "Venture";
}

export function accountTypeLabel(type: AccountType): string {
  return type.replace(/_/g, " ");
}

export function accountStatusLabel(status: AccountStatus): string {
  return status.replace(/_/g, " ");
}

export function projectFingerprint(project: ProjectTrackerProject): string {
  return JSON.stringify(project);
}

export function accountFingerprint(account: ProjectTrackerAccount): string {
  return JSON.stringify(account);
}

export function feedRevision(input: {
  syncedAt: string | null;
  lastSweepAt: string | null;
  bots: ProjectTrackerBot[];
  projects: ProjectTrackerProject[];
  accounts: ProjectTrackerAccount[];
  history: ProjectTrackerHistory[];
  needsYouResponses?: NeedsYouResponseState[];
}): string {
  const raw = JSON.stringify(input);
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `W/"${(hash >>> 0).toString(16)}"`;
}

export const EMPTY_PROJECT_FEED: ProjectFeed = {
  ok: true,
  syncedAt: null,
  lastSweepAt: null,
  revision: 'W/"empty"',
  bots: [],
  projects: [],
  accounts: [],
  history: [],
  needsYouResponses: [],
};
