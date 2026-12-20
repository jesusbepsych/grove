export const COMPOSITE_LINE_CAP = 4;
export const BOT_SPINE_COLOR = "#0e7c72";
export const JOT_SPINE_COLOR = "#e07a3d";
export const MIN_VISIBLE_CHARS = 4;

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

export type CompositeBlock = {
  id: string;
  start: number;
  end: number;
  spineColor: string;
  sources: SourceKind[];
  lines: CompositeLine[];
  visibleLines: CompositeLine[];
  hiddenLines: CompositeLine[];
  items: SourceSpan[];
};

export type WeekSourceLayout = {
  googleOnly: SourceSpan[];
  stacks: CompositeBlock[];
};

const SOURCE_RANK: Record<SourceKind, number> = {
  google: 0,
  bot: 1,
  jot: 2,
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

export function spineColorFor(items: SourceSpan[]): string {
  const google = items.find((item) => item.source === "google");
  if (google) return google.color;
  const bot = items.find((item) => item.source === "bot");
  if (bot) return bot.color || BOT_SPINE_COLOR;
  return items[0]?.color || JOT_SPINE_COLOR;
}

export function buildCompositeLines(items: SourceSpan[]): CompositeLine[] {
  const google = items.filter((item) => item.source === "google").sort(compareSpans);
  const bots = items.filter((item) => item.source === "bot").sort(compareSpans);
  const jots = items.filter((item) => item.source === "jot").sort(compareSpans);
  const lines: CompositeLine[] = google.map((item) => lineFromItem(item));

  if (bots.length) {
    const range = unionRange(bots);
    lines.push({
      id: `bots-${bots.map((item) => item.id).join("-")}`,
      source: "bot",
      title: aggregateBotTitle(bots),
      color: bots[0]?.color || BOT_SPINE_COLOR,
      itemIds: bots.map((item) => item.id),
      start: range.start,
      end: range.end,
      botIds: uniqueBotIds(bots),
    });
  }

  if (jots.length === 1) {
    lines.push(lineFromItem(jots[0]!));
  } else if (jots.length > 1) {
    const range = unionRange(jots);
    lines.push({
      id: `jots-${jots.map((item) => item.id).join("-")}`,
      source: "jot",
      title: jots.map((item) => item.title).join(" · "),
      color: jots[0]?.color || JOT_SPINE_COLOR,
      itemIds: jots.map((item) => item.id),
      start: range.start,
      end: range.end,
      botIds: [],
    });
  }

  return lines;
}

export function capCompositeLines(lines: CompositeLine[], cap = COMPOSITE_LINE_CAP) {
  return {
    visibleLines: lines.slice(0, cap),
    hiddenLines: lines.slice(cap),
  };
}

export function buildComposite(cluster: SourceSpan[]): CompositeBlock {
  const items = [...cluster].sort(compareSourceSpans);
  const range = unionRange(items);
  const lines = buildCompositeLines(items);
  const { visibleLines, hiddenLines } = capCompositeLines(lines);
  return {
    id: `stack-${items.map((item) => item.id).join("-")}`,
    start: range.start,
    end: range.end,
    spineColor: spineColorFor(items),
    sources: sourcesIn(items),
    lines,
    visibleLines,
    hiddenLines,
    items,
  };
}

export function layoutWeekSources(items: SourceSpan[]): WeekSourceLayout {
  const googleOnly: SourceSpan[] = [];
  const stacks: CompositeBlock[] = [];

  for (const cluster of clusterOverlaps(items)) {
    const sources = sourcesIn(cluster);
    if (sources.length === 1 && sources[0] === "google") {
      googleOnly.push(...cluster);
      continue;
    }
    stacks.push(buildComposite(cluster));
  }

  return { googleOnly, stacks };
}

export function aggregateBotTitle(bots: SourceSpan[]): string {
  if (bots.length === 1) {
    const bot = bots[0]!;
    return bot.botName || bot.title;
  }
  return `${bots.length} bot runs`;
}

export function visibleTitle(title: string, minChars = MIN_VISIBLE_CHARS): string {
  const trimmed = title.trim();
  if (trimmed.length <= minChars) return trimmed;
  return trimmed;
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
