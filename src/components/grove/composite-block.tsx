import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { CompositeBlock, CompositeLine, SourceSpan } from "@/lib/grove/composite";
import type { Bot } from "@/lib/grove/types";
import { EventOverflowChip } from "./event-overflow";
import { Robot } from "./robot";
import { statusFor } from "@/lib/grove/model";
import { CalendarDays, CheckSquare } from "lucide-react";
import { useEscape } from "./ui";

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
  const hidden = block.hiddenLines.length;
  return (
    <div
      className="week-event absolute z-20 overflow-hidden rounded-md bg-paper text-left shadow-sm"
      data-composite-block="true"
      data-sources={block.sources.join(",")}
      style={{ top, height, left: 1, right: 1 }}
    >
      <span
        className="absolute inset-y-0 left-0 w-[3px]"
        data-spine="true"
        style={{ backgroundColor: block.spineColor }}
        aria-hidden="true"
      />
      <div className="flex h-full flex-col justify-start gap-0.5 py-1 pr-1 pl-2">
        {block.visibleLines.map((line) => (
          <CompositeLineRow
            key={line.id}
            line={line}
            now={now}
            bots={bots}
            items={block.items}
            onSelect={onSelect}
            onOpenBot={onOpenBot}
          />
        ))}
        {hidden > 0 ? (
          <EventOverflowChip
            count={hidden}
            events={block.hiddenLines.map((line) => ({
              id: line.id,
              title: line.title,
              startLabel: minutesLabel(line.start),
              endLabel: minutesLabel(line.end),
              color: line.color,
              ink: inkOn(line.color),
            }))}
            className="relative z-30 mt-0.5 h-[18px] w-full"
            inline
          />
        ) : null}
      </div>
    </div>
  );
}

function CompositeLineRow({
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
  const aggregated = line.source === "bot" && line.itemIds.length > 1;
  const loneBot = line.source === "bot" && lineBots[0];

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
      data-composite-line={line.source}
      className="flex min-h-[18px] w-full min-w-0 items-start gap-1 text-left text-[11px] leading-tight text-ink"
      title={`${line.title} · ${minutesLabel(line.start)}–${minutesLabel(line.end)}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
        if (loneBot) onOpenBot(loneBot.id);
      }}
    >
      <SourceGlyph line={line} now={now} bots={lineBots} />
      <span className="line-clamp-2 min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{line.title}</span>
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
        data-bot-aggregate="true"
        className="flex min-h-[18px] w-full min-w-0 items-start gap-1 text-left text-[11px] leading-tight text-ink"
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
        <SourceGlyph line={line} now={now} bots={lineBots} />
        <span className="line-clamp-2 min-w-0 flex-1 font-medium">{line.title}</span>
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

function SourceGlyph({ line, now, bots }: { line: CompositeLine; now: Date; bots: Bot[] }) {
  if (line.source === "bot") {
    if (bots.length > 1) {
      return (
        <span className="mt-0.5 flex shrink-0 -space-x-1" data-avatar-cluster="true" aria-hidden="true">
          {bots.slice(0, 3).map((bot) => (
            <Robot key={bot.id} bot={bot} now={now} status={statusFor(bot, now)} className="size-4 rounded-full bg-paper" />
          ))}
        </span>
      );
    }
    if (bots[0]) {
      return <Robot bot={bots[0]} now={now} status={statusFor(bots[0], now)} className="mt-0.5 size-4 shrink-0" />;
    }
    return <span className="mt-1 size-1.5 shrink-0 rounded-full" style={{ backgroundColor: line.color }} aria-hidden="true" />;
  }
  if (line.source === "google") {
    return <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-teal-deep" aria-hidden="true" data-source-glyph="google" />;
  }
  return <CheckSquare className="mt-0.5 size-3.5 shrink-0 text-clay" aria-hidden="true" data-source-glyph="jot" />;
}
