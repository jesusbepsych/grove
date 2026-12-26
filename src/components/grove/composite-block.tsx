import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  buildComposite,
  flattenClusterLines,
  type ClusterLines,
  type CompositeBlock,
  type CompositeLine,
  type SourceSpan,
} from "@/lib/grove/composite";
import type { Bot } from "@/lib/grove/types";
import { BLOCK_PAD_Y_PX, COMPANION_CHIP_PX, LINE_PX } from "@/lib/grove/hours";
import type { CompanionChipModel } from "@/lib/grove/week-layout";
import {
  BLOCK_EDGE_GUTTER_PX,
  BOT_AVATAR_GAP_PX,
  BOT_AVATAR_PX,
  TWO_AVATAR_MIN_PX,
  botAvatarLayout,
  botLineLabel,
} from "@/lib/grove/week-grid";
import { BotSignatureChip } from "./bot-signature-chip";
import { EventOverflowChip } from "./event-overflow";
import { Robot } from "./robot";
import { statusFor } from "@/lib/grove/model";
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
  left = BLOCK_EDGE_GUTTER_PX,
  width,
  now,
  bots,
  onSelect,
  onOpenBot,
}: {
  block: CompositeBlock;
  top: number;
  height: number;
  left?: number;
  width?: number;
  now: Date;
  bots: Bot[];
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
}) {
  const inner = Math.max(LINE_PX, height - BLOCK_PAD_Y_PX * 2);
  const maxLines = Math.max(1, Math.floor((inner + 0.01) / LINE_PX));
  const fitted = fitClusterLines(block.lines, maxLines);
  const boxStyle = {
    top,
    height,
    left: left ?? BLOCK_EDGE_GUTTER_PX,
    right: BLOCK_EDGE_GUTTER_PX,
  };
  return (
    <div
      className="week-event absolute z-20 overflow-hidden rounded-md bg-paper text-left shadow-sm"
      data-composite-block="true"
      data-cluster-block="true"
      data-sources={block.sources.join(",")}
      data-cluster-start={String(block.start)}
      data-block-width={width && width > 0 ? String(width) : undefined}
      style={boxStyle}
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

function runBots(line: CompositeLine, items: CompositeBlock["items"], bots: Bot[]) {
  return line.itemIds
    .map((id) => {
      const item = items.find((entry) => entry.id === id);
      return bots.find((bot) => bot.id === item?.botId);
    })
    .filter((bot): bot is Bot => Boolean(bot));
}

function BotLine({
  line,
  now,
  bots,
  items,
  onSelect,
  onOpenBot,
  compact = false,
}: {
  line: CompositeLine;
  now: Date;
  bots: Bot[];
  items: CompositeBlock["items"];
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
  compact?: boolean;
}) {
  const runs = items.filter((item) => line.itemIds.includes(item.id));
  const runAvatars = runBots(line, items, bots);
  const lineBots = runAvatars.length
    ? runAvatars
    : line.botIds.map((id) => bots.find((bot) => bot.id === id)).filter((bot): bot is Bot => Boolean(bot));
  const aggregated = line.itemIds.length > 1;
  const loneBot = lineBots[0];
  const label = botLineLabel(
    lineBots.map((bot) => bot.name),
    Math.max(line.itemIds.length, lineBots.length, 1),
  );

  if (aggregated) {
    return (
      <BotRunsButton
        line={line}
        runs={runs}
        now={now}
        bots={bots}
        lineBots={lineBots}
        label={label}
        onSelect={onSelect}
        onOpenBot={onOpenBot}
        compact={compact}
      />
    );
  }

  return (
    <button
      type="button"
      data-composite-line="bot"
      data-line-group="bots"
      data-bot-line="true"
      className="flex h-[18px] w-full min-w-0 items-center text-left text-[11px] leading-[18px] text-ink"
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
        if (loneBot) onOpenBot(loneBot.id);
      }}
    >
      <BotGlyph now={now} bots={lineBots} runCount={Math.max(line.itemIds.length, 1)} compact={compact} />
    </button>
  );
}

function BotRunsButton({
  line,
  runs,
  now,
  bots,
  lineBots,
  label,
  onSelect,
  onOpenBot,
  compact = false,
}: {
  line: CompositeLine;
  runs: SourceSpan[];
  now: Date;
  bots: Bot[];
  lineBots: Bot[];
  label: string;
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
  compact?: boolean;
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
        data-bot-line="true"
        className="flex h-[18px] w-full min-w-0 items-center text-left text-[11px] leading-[18px] text-ink"
        title={label}
        aria-label={label}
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
        <BotGlyph
          now={now}
          bots={lineBots}
          runCount={Math.max(line.itemIds.length, lineBots.length, 1)}
          compact={compact}
        />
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
                        {bot ? (
                          <BotSignatureChip bot={bot} size={24}>
                            <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-6 shrink-0" />
                          </BotSignatureChip>
                        ) : null}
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

function BotGlyph({
  now,
  bots,
  runCount,
  compact = false,
}: {
  now: Date;
  bots: Bot[];
  runCount: number;
  compact?: boolean;
}) {
  const layout = botAvatarLayout(runCount, compact ? 1 : undefined);
  const shown = bots.slice(0, layout.avatarCount);
  const avatarSpan =
    shown.length <= 0 ? 0 : shown.length * BOT_AVATAR_PX + Math.max(0, shown.length - 1) * BOT_AVATAR_GAP_PX;
  return (
    <span
      className="flex h-[18px] min-w-0 items-center"
      style={{
        gap: BOT_AVATAR_GAP_PX,
        minWidth: shown.length >= 2 ? Math.max(TWO_AVATAR_MIN_PX, avatarSpan) : avatarSpan,
      }}
      data-avatar-cluster="true"
      data-avatar-count={String(shown.length)}
      data-run-count={String(runCount)}
      aria-hidden="true"
    >
      {shown.map((bot, index) => (
        <BotSignatureChip
          key={`${bot.id}-${index}`}
          bot={bot}
          size={BOT_AVATAR_PX}
          className="inline-flex shrink-0"
          data-bot-avatar="true"
        >
          <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-4 rounded-full" />
        </BotSignatureChip>
      ))}
      {layout.overflowCount > 0 ? (
        <span className="shrink-0 text-[11px] font-medium leading-none text-mute" data-bot-overflow="true">
          +{layout.overflowCount}
        </span>
      ) : null}
    </span>
  );
}

export function CompanionChip({
  chip,
  top,
  left,
  width,
  now,
  bots,
  onSelect,
  onOpenBot,
}: {
  chip: CompanionChipModel;
  top: number;
  left: number;
  width: number;
  now: Date;
  bots: Bot[];
  onSelect: () => void;
  onOpenBot: (botId: string) => void;
}) {
  const block = buildComposite(chip.items);
  if (!chip.overlay) {
    return (
      <CompositeStack
        block={block}
        top={top}
        height={COMPANION_CHIP_PX}
        left={left}
        width={width}
        now={now}
        bots={bots}
        onSelect={onSelect}
        onOpenBot={onOpenBot}
      />
    );
  }

  const botLine = block.lines.bots[0];
  const jotLine = block.lines.jots[0];
  return (
    <div
      className="week-event companion-pill absolute z-30 overflow-hidden rounded-full bg-paper text-left shadow-sm"
      data-companion-chip="true"
      data-companion-kind={chip.kind}
      data-companion-overlay="true"
      data-cluster-start={String(chip.start)}
      style={{ top, left, width, height: COMPANION_CHIP_PX }}
    >
      <span
        className="absolute inset-y-1 left-1 w-[3px] rounded-full"
        data-spine="true"
        style={{ backgroundColor: chip.color }}
        aria-hidden="true"
      />
      <div className="flex h-full items-center pr-1.5 pl-2.5">
        {botLine ? (
          <BotLine
            line={botLine}
            now={now}
            bots={bots}
            items={block.items}
            onSelect={onSelect}
            onOpenBot={onOpenBot}
            compact
          />
        ) : jotLine ? (
          <JotLine line={jotLine} onSelect={onSelect} />
        ) : (
          <span className="truncate text-[11px] font-medium text-ink">{chip.title}</span>
        )}
      </div>
    </div>
  );
}
