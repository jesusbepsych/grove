import type { CompositeBlock, CompositeLine } from "@/lib/grove/composite";
import type { Bot } from "@/lib/grove/types";
import { EventOverflowChip } from "./event-overflow";
import { Robot } from "./robot";
import { statusFor } from "@/lib/grove/model";

function inkOn(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const red = (value >> 16) & 255;
  const green = (value >> 8) & 255;
  const blue = value & 255;
  return red * 0.299 + green * 0.587 + blue * 0.114 > 165 ? "#1a2b28" : "#fffaf2";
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
      <div className="flex h-full flex-col justify-start gap-0 py-1 pr-1 pl-2">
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
              startLabel: sourceLabel(line.source),
              endLabel: "",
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
  const bot = line.source === "bot" ? bots.find((entry) => entry.id === items.find((item) => item.id === line.itemIds[0])?.botId) : undefined;
  return (
    <button
      type="button"
      data-composite-line={line.source}
      className="flex h-[18px] min-w-0 items-center gap-1 text-left text-[11px] leading-none text-ink"
      title={line.title}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
        if (bot) onOpenBot(bot.id);
      }}
    >
      {bot ? <Robot bot={bot} now={now} status={statusFor(bot, now)} className="size-4 shrink-0" /> : (
        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: line.color }} aria-hidden="true" />
      )}
      <span className="min-w-0 truncate font-medium">{line.title}</span>
    </button>
  );
}

function sourceLabel(source: CompositeLine["source"]) {
  if (source === "google") return "Calendar";
  if (source === "bot") return "Bots";
  return "Jots";
}
