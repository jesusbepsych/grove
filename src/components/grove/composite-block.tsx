import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  BOT_SPINE_COLOR,
  flattenClusterLines,
  type ClusterLines,
  type CompositeBlock,
  type CompositeLine,
  type SourceSpan,
} from "@/lib/grove/composite";
import type { Bot } from "@/lib/grove/types";
import { BLOCK_PAD_Y_PX, LINE_PX } from "@/lib/grove/hours";
import { EventOverflowChip } from "./event-overflow";
import { Robot } from "./robot";
import { statusFor } from "@/lib/grove/model";
import { useEscape } from "./ui";

const BOT_GLYPH = BOT_SPINE_COLOR;

function inkOn(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return red * 0.299 + green * 0.587 + blue * 0.114 > 165 ? "#1a2b28" : "#fffaf2";
}

function minutesLabel(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return m ? `${hour}:${String(m).padStart(2, "0")}${suffix}` : `${hour}${suffix}`;
}

export function CompositeStack({
  block,
  top,
  height,
  now,
  bots,
  onSelect,
  onOpenBot,
}: {
  block: CompositeBlock;
  top: number;
  height: number;
  now: Date;
  bots: Bot[];
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
}) {
  const inner = Math.max(LINE_PX, height - BLOCK_PAD_Y_PX * 2);
  const maxLines = Math.max(1, Math.floor((inner + 0.01) / LINE_PX));
  const fitted = fitClusterLines(block.lines, maxLines);
  return (
    <div
      className="week-event absolute z-20 overflow-hidden rounded-md bg-paper text-left shadow-sm"
      data-composite-block="true"
      data-cluster-block="true"
      data-sources={block.sources.join(",")}
      data-cluster-start={String(block.start)}
      style={{ top, height, left: 1, right: 1 }}
    >
      <span
        className="absolute inset-y-0 left-0 w-[3px]"
        data-spine="true"
        style={{ backgroundColor: block.spineColor }}
        aria-hidden="true"
      />
      <div
        className="flex h-full flex-col justify-start pr-1 pl-2"
        style={{ paddingTop: BLOCK_PAD_Y_PX, paddingBottom: BLOCK_PAD_Y_PX, gap: 0 }}
      >
        {fitted.events.map((line) => (
          <EventLine key={line.id} line={line} onSelect={onSelect} />
        ))}
        {fitted.bots.map((line) => (
          <BotLine
            key={line.id}
            line={line}
            now={now}
            bots={bots}
            items={block.items}
            onSelect={onSelect}
            onOpenBot={onOpenBot}
          />
        ))}
        {fitted.jots.map((line) => (
          <JotLine key={line.id} line={line} onSelect={onSelect} />
        ))}
        {fitted.hidden.length > 0 ? (
          <EventOverflowChip
            count={fitted.hidden.length}
            events={fitted.hidden.map((line) => ({
              id: line.id,
              title: line.title,
              startLabel: minutesLabel(line.start),
              endLabel: minutesLabel(line.end),
              color: line.color,
              ink: inkOn(line.color),
            }))}
            className="relative z-30 h-[18px] w-full leading-[18px]"
            inline
          />
        ) : null}
      </div>
    </div>
  );
}

function fitClusterLines(lines: ClusterLines, maxLines: number) {
  const ordered = flattenClusterLines(lines);
  if (ordered.length <= maxLines) {
    return { ...lines, hidden: [] as CompositeLine[] };
  }
  const visibleBudget = Math.max(1, maxLines - 1);
  const visible = ordered.slice(0, visibleBudget);
  return {
    events: visible.filter((line) => line.source === "google"),
    bots: visible.filter((line) => line.source === "bot"),
    jots: visible.filter((line) => line.source === "jot"),
    hidden: ordered.slice(visibleBudget),
  };
}

function EventLine({ line, onSelect }: { line: CompositeLine; onSelect: () => void }) {
  return (
    <button
      type="button"
      data-composite-line="google"
      data-line-group="events"
      className="flex w-full min-w-0 items-start text-left text-[11px] text-ink"
      style={{ minHeight: LINE_PX, lineHeight: `${LINE_PX}px` }}
      title={`${line.title} · ${minutesLabel(line.start)}–${minutesLabel(line.end)}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <span className="week-title-wrap min-w-0 flex-1 font-medium">{line.title}</span>
    </button>
  );
}

function JotLine({ line, onSelect }: { line: CompositeLine; onSelect: () => void }) {
  return (
    <button
      type="button"
      data-composite-line="jot"
      data-line-group="jots"
      className="flex h-[18px] w-full min-w-0 items-center text-left text-[11px] leading-[18px] text-ink"
      title={`${line.title} · ${minutesLabel(line.start)}–${minutesLabel(line.end)}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
    >
      <span className="week-title-line min-w-0 flex-1 font-medium">{line.title}</span>
    </button>
  );
}

function BotLine({
  line,
  now,
  bots,
  items,
  onSelect,
  onOpenBot,
}: {
  line: CompositeLine;
  now: Date;
  bots: Bot[];
  items: CompositeBlock["items"];
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
}) {
  const lineBots = line.botIds
    .map((id) => bots.find((bot) => bot.id === id))
    .filter((bot): bot is Bot => Boolean(bot));
  const runs = items.filter((item) => line.itemIds.includes(item.id));
  const aggregated = line.itemIds.length > 1;
  const loneBot = lineBots[0];

  if (aggregated) {
    return (
      <BotRunsButton
        line={line}
        runs={runs}
        now={now}
        bots={bots}
        lineBots={lineBots}
        onSelect={onSelect}
        onOpenBot={onOpenBot}
      />
    );
  }

  return (
    <button
      type="button"
      data-composite-line="bot"
      data-line-group="bots"
      className="flex h-[18px] w-full min-w-0 items-center gap-1 text-left text-[11px] leading-[18px] text-ink"
      title={`${line.title} · ${minutesLabel(line.start)}–${minutesLabel(line.end)}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
        if (loneBot) onOpenBot(loneBot.id);
      }}
    >
      <BotGlyph now={now} bots={lineBots} />
      <span className="week-title-line min-w-0 flex-1 font-medium">{line.title}</span>
    </button>
  );
}

function BotRunsButton({
  line,
  runs,
  now,
  bots,
  lineBots,
  onSelect,
  onOpenBot,
}: {
  line: CompositeLine;
  runs: SourceSpan[];
  now: Date;
  bots: Bot[];
  lineBots: Bot[];
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [coords, setCoords] = useState({ top: 0, left: 0, ready: false });

  useEscape(open, () => setOpen(false));

  useLayoutEffect(() => {
    if (!open || !buttonRef.current || !panelRef.current) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      const panel = panelRef.current?.getBoundingClientRect();
      if (!rect || !panel) return;
      const width = panel.width || 240;
      const height = panel.height || 160;
      const left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      const below = rect.bottom + 6;
      const top = below + height > window.innerHeight - 8 ? Math.max(8, rect.top - height - 6) : below;
      setCoords({ top, left, ready: true });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-composite-line="bot"
        data-line-group="bots"
        data-bot-aggregate="true"
        className="flex h-[18px] w-full min-w-0 items-center gap-1 text-left text-[11px] leading-[18px] text-ink"
        title={`${line.title} · ${minutesLabel(line.start)}–${minutesLabel(line.end)}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={panelId}
        onClick={(event) => {
          event.stopPropagation();
          onSelect();
          setOpen((value) => {
            if (value) setCoords({ top: 0, left: 0, ready: false });
            return !value;
          });
        }}
      >
        <BotGlyph now={now} bots={lineBots} />
        <span className="week-title-line min-w-0 flex-1 font-medium">{line.title}</span>
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              id={panelId}
              role="dialog"
              aria-label="Bot runs"
              tabIndex={-1}
              data-bot-run-list="true"
              className="fixed z-50 w-64 rounded-2xl bg-paper p-2 shadow-card outline-none"
              style={{ top: coords.top, left: coords.left, visibility: coords.ready ? "visible" : "hidden" }}
            >
              <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-mute uppercase">Bot runs</p>
              <ul className="max-h-52 space-y-1 overflow-y-auto">
                {runs.map((run) => {
                  const bot = bots.find((entry) => entry.id === run.botId);
                  return (
                    <li key={run.id}>
                      <button
                        type="button"
                        className="flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-[11px] hover:bg-cream"
                        onClick={(event) => {
                          event.stopPropagation();
                          if (bot) onOpenBot(bot.id);
                          setOpen(false);
                        }}
                      >
                        {bot ? <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-6 shrink-0" /> : null}
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{bot?.name ?? run.botName ?? run.title}</span>
                          <span className="block text-mute">
                            {run.title} · {minutesLabel(run.start)}–{minutesLabel(run.end)}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function BotGlyph({ now, bots }: { now: Date; bots: Bot[] }) {
  return (
    <span className="flex h-[18px] shrink-0 items-center gap-1" aria-hidden="true">
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: BOT_GLYPH }}
        data-source-glyph="bot"
      />
      {bots.length > 0 ? (
        <span className="flex items-center -space-x-1" data-avatar-cluster="true">
          {bots.slice(0, 3).map((bot) => (
            <Robot key={bot.id} bot={bot} now={now} status={statusFor(bot, now)} className="size-4 rounded-full bg-paper" />
          ))}
        </span>
      ) : null}
    </span>
  );
}
