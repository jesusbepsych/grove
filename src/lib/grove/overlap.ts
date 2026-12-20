export const MIN_COLUMN_PX = 44;
export const COLUMN_GUTTER_PX = 2;
export const MAX_OVERLAP_COLUMNS = 4;
export const SHORT_EVENT_MINUTES = 20;
export const SHORT_EVENT_PX = 18;

export type TimedSpan = {
  id: string;
  start: number;
  end: number;
};

export type PlacedSpan<T extends TimedSpan> = {
  item: T;
  col: number;
  cols: number;
};

export type OverflowSlot<T extends TimedSpan> = {
  id: string;
  start: number;
  end: number;
  col: number;
  cols: number;
  events: T[];
};

export type DayOverlapLayout<T extends TimedSpan> = {
  placed: PlacedSpan<T>[];
  overflow: OverflowSlot<T>[];
  fitColumns: number;
};

export function columnsThatFit(width: number): number {
  if (!Number.isFinite(width) || width <= 0) return MAX_OVERLAP_COLUMNS;
  const fit = Math.floor((width + COLUMN_GUTTER_PX) / (MIN_COLUMN_PX + COLUMN_GUTTER_PX));
  return Math.max(1, Math.min(MAX_OVERLAP_COLUMNS, fit));
}

export function columnMetrics(col: number, cols: number, width: number) {
  const safeCols = Math.max(1, cols);
  const inner = Math.max(0, width);
  if (inner <= 0) {
    return {
      left: `${(col / safeCols) * 100}%`,
      width: `${100 / safeCols}%`,
    };
  }
  const gutter = safeCols > 1 ? COLUMN_GUTTER_PX : 0;
  const colWidth = (inner - gutter * (safeCols - 1)) / safeCols;
  return {
    left: `${col * (colWidth + gutter)}px`,
    width: `${colWidth}px`,
  };
}

export function isShortEvent(start: number, end: number, durationMinutes?: number) {
  const duration = durationMinutes ?? end - start;
  return duration < SHORT_EVENT_MINUTES;
}

export function eventBlockHeight(start: number, end: number, durationMinutes: number | undefined, spanPx: number) {
  if (isShortEvent(start, end, durationMinutes)) return SHORT_EVENT_PX;
  return Math.max(SHORT_EVENT_PX, spanPx);
}

export function layoutDayEvents<T extends TimedSpan>(events: T[], columnWidth: number): DayOverlapLayout<T> {
  const fitColumns = columnsThatFit(columnWidth);
  const placed: PlacedSpan<T>[] = [];
  const overflow: OverflowSlot<T>[] = [];

  for (const cluster of clusterEvents(events)) {
    const assigned = assignColumns(cluster);
    const needed = assigned.reduce((max, entry) => Math.max(max, entry.col + 1), 1);
    const { eventCols, visualCols, overflowCol } = splitColumns(needed, fitColumns);

    const hidden: T[] = [];
    for (const entry of assigned) {
      if (entry.col < eventCols) {
        placed.push({ item: entry.item, col: entry.col, cols: visualCols });
      } else {
        hidden.push(entry.item);
      }
    }

    if (hidden.length) {
      overflow.push(...groupOverflow(hidden, overflowCol, visualCols));
    }
  }

  return { placed, overflow, fitColumns };
}

function splitColumns(needed: number, fitColumns: number) {
  if (needed <= fitColumns) {
    return { eventCols: needed, visualCols: needed, overflowCol: needed };
  }
  if (fitColumns <= 1) {
    return { eventCols: 1, visualCols: 1, overflowCol: 0 };
  }
  return { eventCols: fitColumns - 1, visualCols: fitColumns, overflowCol: fitColumns - 1 };
}

function clusterEvents<T extends TimedSpan>(events: T[]): T[][] {
  const sorted = [...events].sort(compareSpans);
  const clusters: T[][] = [];
  let current: T[] = [];
  let clusterEnd = Number.NEGATIVE_INFINITY;

  for (const event of sorted) {
    if (current.length && event.start >= clusterEnd) {
      clusters.push(current);
      current = [];
      clusterEnd = Number.NEGATIVE_INFINITY;
    }
    current.push(event);
    clusterEnd = Math.max(clusterEnd, event.end);
  }
  if (current.length) clusters.push(current);
  return clusters;
}

function assignColumns<T extends TimedSpan>(cluster: T[]) {
  const placed: { item: T; col: number }[] = [];
  const assigned: { item: T; col: number }[] = [];
  for (const item of cluster) {
    const used = new Set(placed.filter((entry) => entry.item.end > item.start).map((entry) => entry.col));
    let col = 0;
    while (used.has(col)) col += 1;
    placed.push({ item, col });
    assigned.push({ item, col });
  }
  return assigned;
}

function groupOverflow<T extends TimedSpan>(events: T[], col: number, cols: number): OverflowSlot<T>[] {
  const clusters = clusterEvents(events);
  return clusters.map((group, index) => {
    const start = Math.min(...group.map((event) => event.start));
    const end = Math.max(...group.map((event) => event.end));
    return {
      id: `overflow-${group.map((event) => event.id).join("-")}-${index}`,
      start,
      end,
      col,
      cols,
      events: [...group].sort(compareSpans),
    };
  });
}

function compareSpans<T extends TimedSpan>(left: T, right: T) {
  return left.start - right.start || right.end - left.end || left.id.localeCompare(right.id);
}
