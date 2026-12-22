import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { BOT_DESCRIPTOR_MAX, botDescriptorText, normalizeBotDescriptor } from "@/lib/grove/bot-descriptor";
import { isStaticPagesRuntime } from "@/lib/grove/google-calendar";
import { setGrokBotDescriptor } from "@/lib/grove/routines.functions";
import { useGrove } from "@/lib/grove/store";
import { useInvalidateGrokBots } from "@/lib/grove/use-grok-bots";
import type { Bot } from "@/lib/grove/types";

export function BotDescriptor({
  bot,
  className,
}: {
  bot: Bot;
  className?: string;
}) {
  const setBotDescriptor = useGrove((state) => state.setBotDescriptor);
  const refresh = useInvalidateGrokBots();
  const shown = botDescriptorText(bot);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(bot.descriptor ?? "");
  const inputRef = useRef<HTMLInputElement>(null);
  const skipBlur = useRef(false);

  useEffect(() => {
    if (!editing) setDraft(bot.descriptor ?? "");
  }, [bot.descriptor, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const startEdit = () => {
    if (bot.sample) return;
    setDraft(bot.descriptor ?? "");
    setEditing(true);
  };

  const cancel = () => {
    skipBlur.current = true;
    setDraft(bot.descriptor ?? "");
    setEditing(false);
  };

  const save = async () => {
    const next = normalizeBotDescriptor(draft);
    setBotDescriptor(bot.id, next);
    setEditing(false);
    if (!bot.live || isStaticPagesRuntime()) return;
    try {
      await setGrokBotDescriptor({ data: { botId: bot.id, descriptor: next } });
      await refresh();
    } catch {
      // Keep the local descriptor if the live save cannot reach the server.
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      void save();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      cancel();
    }
  };

  if (editing) {
    return (
      <input
        ref={inputRef}
        value={draft}
        maxLength={BOT_DESCRIPTOR_MAX}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (skipBlur.current) {
            skipBlur.current = false;
            return;
          }
          void save();
        }}
        onKeyDown={onKeyDown}
        onClick={(event) => event.stopPropagation()}
        aria-label={`Edit ${bot.name} descriptor`}
        data-bot-descriptor-input={bot.id}
        className={cn(
          "mt-1 h-8 w-full rounded-lg border border-line bg-paper px-2 text-sm text-ink outline-none focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal/30",
          className,
        )}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        startEdit();
      }}
      disabled={bot.sample}
      aria-label={bot.sample ? shown : `Edit descriptor: ${shown}`}
      data-bot-descriptor={bot.id}
      className={cn(
        "group mt-1 inline-flex max-w-full items-start gap-1 text-left text-sm text-mute",
        bot.sample ? "cursor-default" : "hover:text-ink",
        className,
      )}
    >
      <span className="min-w-0">{shown}</span>
      {bot.sample ? null : (
        <Pencil
          className="mt-0.5 size-3 shrink-0 text-stone-400 transition-colors group-hover:text-stone-500"
          aria-hidden="true"
          data-bot-descriptor-pencil=""
        />
      )}
    </button>
  );
}
