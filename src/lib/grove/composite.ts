export const COMPOSITE_LINE_CAP = 2;
export const BOT_SPINE_COLOR = "#0e7c72";
export const JOT_SPINE_COLOR = "#e07a3d";
export const MIN_VISIBLE_CHARS = 4;
export const BOT_LINE_RUN_CAP = 6;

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

export function clusterBotsByHour(bots: SourceSpan[]): SourceSpan[][] {
  const groups = new Map<number, SourceSpan[]>();
  for (const bot of [...bots].sort(compareSpans)) {
    const hour = Math.floor(bot.start / 60);
    const list = groups.get(hour) ?? [];
    list.push(bot);
    groups.set(hour, list);
  }
  return [...groups.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([, list]) => list);
}

export function clusterWeekSources(items: SourceSpan[]): SourceSpan[][] {
  const bots = items.filter((item) => item.source === "bot");
  const others = items.filter((item) => item.source !== "bot");
  const clusters = clusterOverlaps(others).map((cluster) => [...cluster]);

  for (const group of clusterBotsByHour(bots)) {
    const range = unionRange(group);
    const hits = clusters
      .map((cluster, index) => ({ cluster, index }))
      .filter(({ cluster }) => cluster.length && rangesOverlap(unionRange(cluster), range));
    if (!hits.length) {
      clusters.push([...group]);
      continue;
    }
    const target = hits[0]!.cluster;
    target.push(...group);
    for (const hit of hits.slice(1).reverse()) {
      target.push(...hit.cluster);
      hit.cluster.length = 0;
    }
  }

  return mergeOverlappingClusters(clusters.filter((cluster) => cluster.length));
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
  const jot = items.find((item) => item.source === "jot");
  if (jot) return jot.color || JOT_SPINE_COLOR;
  const bot = items.find((item) => item.source === "bot");
  return bot?.color || BOT_SPINE_COLOR;
}

export function buildCompositeLines(items: SourceSpan[]): CompositeLine[] {
  const google = items.filter((item) => item.source === "google").sort(compareSpans);
  const bots = items.filter((item) => item.source === "bot").sort(compareSpans);
  const jots = items.filter((item) => item.source === "jot").sort(compareSpans);
  const lines: CompositeLine[] = google.map((item) => lineFromItem(item));

  for (const chunk of chunkBots(bots, BOT_LINE_RUN_CAP)) {
    lines.push(botLineFrom(chunk));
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

  for (const cluster of clusterWeekSources(items)) {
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

function mergeOverlappingClusters(clusters: SourceSpan[][]): SourceSpan[][] {
  const remaining = clusters.map((cluster) => [...cluster]);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < remaining.length; i += 1) {
      for (let j = i + 1; j < remaining.length; j += 1) {
        if (rangesOverlap(unionRange(remaining[i]!), unionRange(remaining[j]!))) {
          remaining[i]!.push(...remaining[j]!);
          remaining.splice(j, 1);
          merged = true;
          break outer;
        }
      }
    }
  }
  return remaining;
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
