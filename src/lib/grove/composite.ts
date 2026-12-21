export const COMPOSITE_LINE_CAP = 2;
export const BOT_SPINE_COLOR = "#0e7c72";
export const JOT_SPINE_COLOR = "#e07a3d";
export const MIN_VISIBLE_CHARS = 4;
export const BOT_LINE_RUN_CAP = 6;
export const CLUSTER_START_WINDOW_MINUTES = 30;

export type SourceKind = "google" | "bot" | "jot";

export type SourceSpan = {
  id: string;
  title: string;
  start: number;
  end: number;
  source: SourceKind;
  color: string;
  duration?: number;
  botId?: string;
  botName?: string;
};

export type CompositeLine = {
  id: string;
  source: SourceKind;
  title: string;
  color: string;
  itemIds: string[];
  start: number;
  end: number;
  botIds: string[];
};

export type ClusterLines = {
  events: CompositeLine[];
  bots: CompositeLine[];
  jots: CompositeLine[];
};

export type CompositeBlock = {
  id: string;
  start: number;
  end: number;
  spineColor: string;
  sources: SourceKind[];
  lines: ClusterLines;
  items: SourceSpan[];
};

export type WeekSourceLayout = {
  blocks: CompositeBlock[];
};

const SOURCE_RANK: Record<SourceKind, number> = {
  google: 0,
  jot: 1,
  bot: 2,
};

export function clusterOverlaps<T extends { start: number; end: number; id: string }>(items: T[]): T[][] {
  const sorted = [...items].sort(compareSpans);
  const clusters: T[][] = [];
  let current: T[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;

  for (const item of sorted) {
    if (current.length && item.start >= clusterEnd) {
      clusters.push(current);
      current = [];
      clusterEnd = Number.NEGATIVE_INFINITY;
    }
    current.push(item);
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  if (current.length) clusters.push(current);
  return clusters;
}

export function clusterTimedItems(items: SourceSpan[]): SourceSpan[][] {
  const remaining = items.map((item) => [item]);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < remaining.length; i += 1) {
      for (let j = i + 1; j < remaining.length; j += 1) {
        if (clustersConnect(remaining[i]!, remaining[j]!)) {
          remaining[i]!.push(...remaining[j]!);
          remaining.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return remaining
    .map((cluster) => [...cluster].sort(compareSpans))
    .sort((left, right) => compareSpans(left[0]!, right[0]!));
}

export function unionRange(items: { start: number; end: number }[]) {
  return {
    start: Math.min(...items.map((item) => item.start)),
    end: Math.max(...items.map((item) => item.end)),
  };
}

export function sourcesIn(items: SourceSpan[]): SourceKind[] {
  const seen = new Set<SourceKind>();
  for (const item of items) seen.add(item.source);
  return (["google", "bot", "jot"] as const).filter((source) => seen.has(source));
}

export function firstNonEmptyGroup(lines: ClusterLines): SourceKind | null {
  if (lines.events.length) return "google";
  if (lines.jots.length) return "jot";
  if (lines.bots.length) return "bot";
  return null;
}

export function spineColorFor(items: SourceSpan[]): string {
  const lines = buildClusterLines(items);
  const group = firstNonEmptyGroup(lines);
  if (group === "google") return lines.events[0]?.color || items.find((item) => item.source === "google")?.color || "#5484ed";
  if (group === "jot") return lines.jots[0]?.color || JOT_SPINE_COLOR;
  const bot = items.find((item) => item.source === "bot");
  return bot?.color || BOT_SPINE_COLOR;
}

export function buildClusterLines(items: SourceSpan[]): ClusterLines {
  const google = items.filter((item) => item.source === "google").sort(compareSpans);
  const bots = items.filter((item) => item.source === "bot").sort(compareSpans);
  const jots = items.filter((item) => item.source === "jot").sort(compareSpans);
  return {
    events: google.map((item) => lineFromItem(item)),
    bots: chunkBots(bots, BOT_LINE_RUN_CAP).map((chunk) => botLineFrom(chunk)),
    jots: jots.map((item) => lineFromItem(item)),
  };
}

export function flattenClusterLines(lines: ClusterLines): CompositeLine[] {
  return [...lines.events, ...lines.bots, ...lines.jots];
}

export function buildCompositeLines(items: SourceSpan[]): CompositeLine[] {
  return flattenClusterLines(buildClusterLines(items));
}

export function buildComposite(cluster: SourceSpan[]): CompositeBlock {
  const items = [...cluster].sort(compareSourceSpans);
  const range = unionRange(items);
  const lines = buildClusterLines(items);
  return {
    id: `cluster-${items.map((item) => item.id).join("-")}`,
    start: range.start,
    end: range.end,
    spineColor: spineColorFor(items),
    sources: sourcesIn(items),
    lines,
    items,
  };
}

export function layoutWeekSources(items: SourceSpan[]): WeekSourceLayout {
  const events = items.filter((item) => item.source === "google").sort(compareSourceSpans);
  const companions = items.filter((item) => item.source !== "google");
  return {
    blocks: [
      ...events.map((item) => buildComposite([item])),
      ...clusterTimedItems(companions).map((cluster) => buildComposite(cluster)),
    ],
  };
}

export function aggregateBotTitle(bots: SourceSpan[]): string {
  if (bots.length === 1) {
    const bot = bots[0]!;
    return bot.botName || bot.title;
  }
  return `${bots.length} bots`;
}

export function visibleTitle(title: string, minChars = MIN_VISIBLE_CHARS): string {
  const trimmed = title.trim();
  if (trimmed.length <= minChars) return trimmed;
  return trimmed;
}

export function allDayVisibleChars(title: string, visible: string, minChars = MIN_VISIBLE_CHARS): boolean {
  const full = title.trim();
  const shown = visible.replace(/…|\.\.\./g, "").trim();
  if (full.length <= minChars) return shown.length === full.length;
  return shown.length >= minChars;
}

export function clusterLineCount(lines: ClusterLines): number {
  return lines.events.length + lines.bots.length + lines.jots.length;
}

function clustersConnect(left: SourceSpan[], right: SourceSpan[]) {
  if (rangesOverlap(unionRange(left), unionRange(right))) return true;
  const leftBots = left.filter((item) => item.source === "bot");
  const rightBots = right.filter((item) => item.source === "bot");
  if (!leftBots.length || !rightBots.length) return false;
  return leftBots.some((leftBot) =>
    rightBots.some((rightBot) => Math.abs(leftBot.start - rightBot.start) <= CLUSTER_START_WINDOW_MINUTES),
  );
}

function botLineFrom(bots: SourceSpan[]): CompositeLine {
  if (bots.length === 1) return lineFromItem(bots[0]!);
  const range = unionRange(bots);
  return {
    id: `bots-${bots.map((item) => item.id).join("-")}`,
    source: "bot",
    title: aggregateBotTitle(bots),
    color: bots[0]?.color || BOT_SPINE_COLOR,
    itemIds: bots.map((item) => item.id),
    start: range.start,
    end: range.end,
    botIds: uniqueBotIds(bots),
  };
}

function chunkBots(bots: SourceSpan[], cap: number): SourceSpan[][] {
  if (!bots.length) return [];
  if (bots.length <= cap) return [bots];
  const chunks: SourceSpan[][] = [];
  for (let index = 0; index < bots.length; index += cap) {
    chunks.push(bots.slice(index, index + cap));
  }
  return chunks;
}

function lineFromItem(item: SourceSpan): CompositeLine {
  return {
    id: item.id,
    source: item.source,
    title: item.source === "bot" ? item.botName || item.title : item.title,
    color: item.color,
    itemIds: [item.id],
    start: item.start,
    end: item.end,
    botIds: item.botId ? [item.botId] : [],
  };
}

function uniqueBotIds(bots: SourceSpan[]): string[] {
  const ids: string[] = [];
  for (const bot of bots) {
    if (bot.botId && !ids.includes(bot.botId)) ids.push(bot.botId);
  }
  return ids;
}

function rangesOverlap(left: { start: number; end: number }, right: { start: number; end: number }) {
  return left.start < right.end && right.start < left.end;
}

function compareSpans<T extends { start: number; end: number; id: string }>(left: T, right: T) {
  return left.start - right.start || right.end - left.end || left.id.localeCompare(right.id);
}

function compareSourceSpans(left: SourceSpan, right: SourceSpan) {
  return (
    SOURCE_RANK[left.source] - SOURCE_RANK[right.source] ||
    left.start - right.start ||
    left.id.localeCompare(right.id)
  );
}
