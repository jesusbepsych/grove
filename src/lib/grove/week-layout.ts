import {
  BOT_SPINE_COLOR,
  CLUSTER_START_WINDOW_MINUTES,
  JOT_SPINE_COLOR,
  aggregateBotTitle,
  clusterTimedItems,
  type SourceSpan,
} from "./composite.ts";
import {
  COMPANION_CHIP_PX,
  GRID_START_HOUR,
  timedEventBlockHeight,
  minutesToOffset,
} from "./hours.ts";
import { columnMetrics, layoutDayEvents, type OverflowSlot, type PlacedSpan } from "./overlap.ts";
import { BLOCK_EDGE_GUTTER_PX } from "./week-grid.ts";

export const COMPANION_PILL_MAX_PX = 78;
export const COMPANION_STACK_GAP_PX = 2;

export type TimedEventSpan = {
  id: string;
  title: string;
  start: number;
  end: number;
  duration: number;
  color: string;
  location?: string;
};

export type PlacedTimedEvent = PlacedSpan<TimedEventSpan> & {
  top: number;
  height: number;
  titleInset: number;
};

export type CompanionChipModel = {
  id: string;
  kind: "bot" | "jot";
  title: string;
  start: number;
  end: number;
  color: string;
  items: SourceSpan[];
  overlay: boolean;
  top: number;
};

export type WeekDayLayout = {
  events: PlacedTimedEvent[];
  overflow: Array<OverflowSlot<TimedEventSpan> & { top: number; height: number }>;
  companions: CompanionChipModel[];
};

export function hexToRgba(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  if (!Number.isFinite(value)) return `rgba(3, 155, 229, ${alpha})`;
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

export function eventBlockPaint(color: string) {
  return {
    spine: color,
    background: hexToRgba(color, 0.16),
    border: hexToRgba(color, 0.34),
  };
}

export function eventCoversMinute(events: { start: number; end: number }[], minute: number): boolean {
  return events.some((event) => minute >= event.start && minute < event.end);
}

export function clusterCompanionSources(items: SourceSpan[]): SourceSpan[][] {
  const bots = items.filter((item) => item.source === "bot");
  const jots = items.filter((item) => item.source === "jot");
  return [...clusterBotRuns(bots), ...jots.map((jot) => [jot])].sort((left, right) => {
    const a = left[0]!;
    const b = right[0]!;
    return a.start - b.start || a.id.localeCompare(b.id);
  });
}

export function clusterBotRuns(bots: SourceSpan[]): SourceSpan[][] {
  if (!bots.length) return [];
  return clusterTimedItems(bots);
}

export function companionChipTitle(items: SourceSpan[]): string {
  const bots = items.filter((item) => item.source === "bot");
  if (bots.length) return aggregateBotTitle(bots);
  return items[0]?.title ?? "";
}

export function companionOverlapsEvent(
  chip: { start: number; end: number },
  events: { start: number; end: number }[],
): boolean {
  return events.some((event) => chip.start < event.end && event.start < chip.end);
}

export function layoutWeekDay(options: {
  events: TimedEventSpan[];
  companions: SourceSpan[];
  columnWidth: number;
  heights: number[];
  startHour?: number;
}): WeekDayLayout {
  const startHour = options.startHour ?? GRID_START_HOUR;
  const overlap = layoutDayEvents(options.events, options.columnWidth);
  const companions = stackCompanionChips(
    clusterCompanionSources(options.companions).map((group) => {
      const start = Math.min(...group.map((item) => item.start));
      const end = Math.max(...group.map((item) => item.end));
      const kind = group[0]?.source === "jot" ? "jot" : "bot";
      return {
        id: `${kind}-${group.map((item) => item.id).join("-")}`,
        kind,
        title: companionChipTitle(group),
        start,
        end,
        color: group[0]?.color || (kind === "jot" ? JOT_SPINE_COLOR : BOT_SPINE_COLOR),
        items: group,
        overlay: companionOverlapsEvent({ start, end }, options.events),
        top: minutesToOffset(start, startHour, options.heights),
      } satisfies CompanionChipModel;
    }),
  );
  const events = overlap.placed.map((entry) => ({
    ...entry,
    top: minutesToOffset(entry.item.start, startHour, options.heights),
    height: timedEventBlockHeight(entry.item.start, entry.item.end, startHour, options.heights),
    titleInset:
      entry.col === entry.cols - 1
        ? Math.min(
            eventTitleInset(entry.item, companions, options.columnWidth),
            Math.max(0, options.columnWidth - 56),
          )
        : 0,
  }));
  const overflow = overlap.overflow.map((slot) => ({
    ...slot,
    top: minutesToOffset(slot.start, startHour, options.heights),
    height: timedEventBlockHeight(slot.start, slot.end, startHour, options.heights),
  }));

  return {
    events,
    overflow,
    companions,
  };
}

export function companionChipBox(
  chip: Pick<CompanionChipModel, "overlay" | "kind" | "items">,
  columnWidth: number,
): { left: number; width: number } {
  const inner = Math.max(0, columnWidth);
  const gutter = BLOCK_EDGE_GUTTER_PX;
  if (!chip.overlay) {
    return {
      left: gutter,
      width: Math.max(0, inner - gutter * 2),
    };
  }
  const width = overlayChipWidth(chip, inner);
  return {
    left: Math.max(gutter, inner - gutter - width),
    width,
  };
}

export function eventTitleInset(
  event: { start: number; end: number },
  companions: CompanionChipModel[],
  columnWidth: number,
): number {
  const overlapping = companions.filter(
    (chip) => chip.overlay && chip.start < event.end && event.start < chip.end,
  );
  if (!overlapping.length) return 0;
  return Math.max(...overlapping.map((chip) => companionChipBox(chip, columnWidth).width)) + 4;
}

function overlayChipWidth(
  chip: Pick<CompanionChipModel, "kind" | "items">,
  columnWidth: number,
): number {
  if (chip.kind === "jot") {
    return Math.min(COMPANION_PILL_MAX_PX, Math.max(44, columnWidth * 0.38));
  }
  const runs = Math.max(1, chip.items.length);
  const avatars = Math.min(1, runs);
  const overflow = runs > 1 ? 18 : 0;
  return Math.min(
    COMPANION_PILL_MAX_PX,
    12 + avatars * 16 + Math.max(0, avatars - 1) * 4 + overflow,
  );
}

export function eventColumnBox(
  col: number,
  cols: number,
  columnWidth: number,
): { left: string; width: string } {
  const inner = Math.max(0, columnWidth);
  const metrics = columnMetrics(col, cols, inner);
  return {
    left: `calc(${BLOCK_EDGE_GUTTER_PX}px + ${metrics.left})`,
    width: metrics.width,
  };
}

function stackCompanionChips(chips: CompanionChipModel[]): CompanionChipModel[] {
  const placed: CompanionChipModel[] = [];
  for (const chip of [...chips].sort((left, right) => left.top - right.top || left.id.localeCompare(right.id))) {
    let top = chip.top;
    for (const prior of placed) {
      if (prior.overlay !== chip.overlay) continue;
      const priorBottom = prior.top + COMPANION_CHIP_PX;
      if (top < priorBottom + COMPANION_STACK_GAP_PX && top + COMPANION_CHIP_PX > prior.top) {
        top = priorBottom + COMPANION_STACK_GAP_PX;
      }
    }
    placed.push({ ...chip, top });
  }
  return placed;
}

export { CLUSTER_START_WINDOW_MINUTES };
