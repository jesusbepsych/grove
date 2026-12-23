export const DISPATCH_LIST_DEFAULT_LIMIT = 50;
export const DISPATCH_LIST_MAX_LIMIT = 200;
export const DISPATCH_SYNC_MAX = 200;
export const DISPATCH_BODY_MAX = 500_000;
export const DISPATCH_SNIPPET_MAX = 88;
export const DISPATCH_BACK_TO_TOP_PX = 240;

export type BotDispatch = {
  id: string;
  botId: string;
  botName: string;
  routineId: string | null;
  routineName: string | null;
  runAt: string;
  bodyMarkdown: string;
  isRead: boolean;
  createdAt: string;
};

export type DispatchSyncItem = {
  id: string;
  botId: string;
  botName: string;
  routineId: string | null;
  routineName: string | null;
  runAt: string;
  bodyMarkdown: string;
};

export type DispatchSyncPush = {
  dispatches: DispatchSyncItem[];
};

export type DispatchReadInput = {
  id?: string;
  botId?: string;
};

export type DispatchListQuery = {
  botId?: string;
  limit: number;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function rawText(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function isoStamp(value: string): string | null {
  if (!value) return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

export function dispatchIdFor(input: {
  id?: string;
  botId: string;
  routineId?: string | null;
  runAt: string;
}): string {
  const given = (input.id ?? "").trim();
  if (given) return given;
  const routine = (input.routineId ?? "").trim() || "run";
  return `${input.botId}:${routine}:${input.runAt}`;
}

export function readDispatchItem(value: unknown): DispatchSyncItem {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Invalid dispatch.");
  }
  const row = value as Record<string, unknown>;
  const botId = text(row.botId) || text(row.bot_id);
  const bodyMarkdown = rawText(row.bodyMarkdown) ?? rawText(row.body_markdown);
  const runAtRaw = text(row.runAt) || text(row.run_at);
  const runAt = isoStamp(runAtRaw);
  if (!botId) throw new Error("Dispatch bot id is required.");
  if (bodyMarkdown == null) throw new Error("Dispatch bodyMarkdown is required.");
  if (bodyMarkdown.length > DISPATCH_BODY_MAX) throw new Error("Dispatch body is too large.");
  if (!runAt) throw new Error("Dispatch runAt is required.");
  const routineId = text(row.routineId) || text(row.routine_id) || null;
  const routineName = text(row.routineName) || text(row.routine_name) || null;
  const botName = text(row.botName) || text(row.bot_name) || botId;
  const id = dispatchIdFor({
    id: text(row.id) || text(row.externalId) || text(row.external_id),
    botId,
    routineId,
    runAt,
  });
  return { id, botId, botName, routineId, routineName, runAt, bodyMarkdown };
}

export function readDispatchSync(input: unknown): DispatchSyncPush {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Sync body must be an object.");
  }
  const body = input as Record<string, unknown>;
  if (!Array.isArray(body.dispatches)) throw new Error("dispatches must be an array.");
  if (body.dispatches.length > DISPATCH_SYNC_MAX) throw new Error("Sync payload is too large.");
  return { dispatches: body.dispatches.map(readDispatchItem) };
}

export function readOptionalDispatches(input: unknown): DispatchSyncItem[] | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const body = input as Record<string, unknown>;
  if (body.dispatches == null) return null;
  return readDispatchSync({ dispatches: body.dispatches }).dispatches;
}

export function readDispatchListQuery(url: URL): DispatchListQuery {
  const botId = (url.searchParams.get("botId") || url.searchParams.get("bot_id") || "").trim() || undefined;
  const rawLimit = url.searchParams.get("limit");
  let limit = DISPATCH_LIST_DEFAULT_LIMIT;
  if (rawLimit != null && rawLimit.trim()) {
    const parsed = Number(rawLimit);
    if (!Number.isFinite(parsed) || parsed < 1) throw new Error("limit must be a positive number.");
    limit = Math.min(DISPATCH_LIST_MAX_LIMIT, Math.floor(parsed));
  }
  return { botId, limit };
}

export function readDispatchReadInput(input: unknown): DispatchReadInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Body must be an object.");
  }
  const row = input as Record<string, unknown>;
  const id = text(row.id) || undefined;
  const botId = text(row.botId) || text(row.bot_id) || undefined;
  if (!id && !botId) throw new Error("id or botId is required.");
  return { id, botId };
}

export function unreadByBotId(dispatches: Array<Pick<BotDispatch, "botId" | "isRead">>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const dispatch of dispatches) {
    if (dispatch.isRead) continue;
    counts[dispatch.botId] = (counts[dispatch.botId] ?? 0) + 1;
  }
  return counts;
}

export function routineNamesFor(dispatches: Array<Pick<BotDispatch, "routineName">>): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const dispatch of dispatches) {
    const name = (dispatch.routineName ?? "").trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

export function filterDispatchesByRoutine<T extends Pick<BotDispatch, "routineName">>(
  dispatches: T[],
  routineName: string | "all",
): T[] {
  if (routineName === "all") return dispatches;
  return dispatches.filter((dispatch) => (dispatch.routineName ?? "").trim() === routineName);
}

export function dispatchSnippet(bodyMarkdown: string, max = DISPATCH_SNIPPET_MAX): string {
  const line =
    bodyMarkdown
      .split(/\r?\n/)
      .map((entry) =>
        entry
          .replace(/^#+\s*/, "")
          .replace(/^\s*[-*+]\s+/, "")
          .replace(/^\s*\d+[.)]\s+/, "")
          .replace(/[*_`>#]/g, "")
          .replace(/\|/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .find((entry) => entry.length > 0 && !/^:?-{3,}/.test(entry)) ?? "";
  if (line.length <= max) return line;
  return `${line.slice(0, Math.max(1, max - 1)).trimEnd()}…`;
}

export function jotTitleFromDispatch(dispatch: Pick<BotDispatch, "botName" | "routineName" | "bodyMarkdown">): string {
  const heading = dispatch.bodyMarkdown
    .split(/\r?\n/)
    .map((line) => line.replace(/^#+\s*/, "").trim())
    .find((line) => line.length > 0);
  const routine = (dispatch.routineName ?? "").trim();
  const lead = heading || routine || "Field dispatch";
  const bot = dispatch.botName.trim();
  const title = bot ? `${bot}: ${lead}` : lead;
  return title.slice(0, 180);
}

export function mergeDispatchReadState(
  existing: Pick<BotDispatch, "isRead"> | null | undefined,
  incomingRead = false,
): boolean {
  if (existing?.isRead) return true;
  return incomingRead;
}
