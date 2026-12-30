import { Pencil } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { BOT_DISPLAY_NAME_MAX, normalizeBotDisplayName } from "@/lib/grove/bot-display-name";
import { isStaticPagesRuntime } from "@/lib/grove/google-calendar";
import { setGrokBotDisplayName } from "@/lib/grove/routines.functions";
import { useGrove } from "@/lib/grove/store";
import { useInvalidateGrokBots } from "@/lib/grove/use-grok-bots";
import type { Bot } from "@/lib/grove/types";

export function BotName({
  bot,
  className,
  nameClassName,
  onOpen,
  trailing,
}: {
  bot: Bot;
  className?: string;
  nameClassName?: string;
  onOpen?: () => void;
  trailing?: ReactNode;
}) {
  const setBotDisplayName = useGrove((state) => state.setBotDisplayName);
  const refresh = useInvalidateGrokBots();
  const syncedName = bot.syncedName ?? bot.name;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(bot.name);
  const inputRef = useRef<HTMLInputElement>(null);
  const skipBlur = useRef(false);
  const canEdit = !bot.sample;

  useEffect(() => {
    if (!editing) setDraft(bot.name);
  }, [bot.name, editing]);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  const startEdit = () => {
    if (!canEdit) return;
    setDraft(bot.name);
    setEditing(true);
  };

  const cancel = () => {
    skipBlur.current = true;
    setDraft(bot.name);
    setEditing(false);
  };

  const persist = async (next: string | null) => {
    setBotDisplayName(bot.id, next);
    setEditing(false);
    if (!bot.live || isStaticPagesRuntime()) return;
    try {
      await setGrokBotDisplayName({ data: { botId: bot.id, displayName: next } });
      await refresh();
    } catch {
      // Keep the local name if the live save cannot reach the server.
    }
  };

  const save = async () => {
    const next = normalizeBotDisplayName(draft);
    if (!next || next === syncedName) {
      await persist(null);
      return;
    }
    await persist(next);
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
        maxLength={BOT_DISPLAY_NAME_MAX}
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
        aria-label={`Edit ${syncedName} name`}
        data-bot-name-input={bot.id}
        className={cn(
          "h-8 w-full min-w-0 rounded-lg border border-line bg-paper px-2 font-display text-2xl leading-none text-ink outline-none focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal/30",
          className,
        )}
      />
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 max-w-full flex-wrap items-center gap-1", className)}>
      {onOpen ? (
        <button type="button" onClick={onOpen} className={cn("text-left", nameClassName)} data-dispatch-bot="">
          {bot.name}
        </button>
      ) : (
        <span className={nameClassName}>{bot.name}</span>
      )}
      {canEdit ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            startEdit();
          }}
          aria-label={`Edit name: ${bot.name}`}
          data-bot-name-edit={bot.id}
          className="inline-flex size-6 items-center justify-center rounded-full text-stone-400 hover:text-stone-600"
        >
          <Pencil className="size-3" aria-hidden="true" data-bot-name-pencil="" />
        </button>
      ) : null}
      {bot.displayName ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            void persist(null);
          }}
          className="text-[11px] text-mute underline-offset-2 hover:underline"
          data-bot-name-reset={bot.id}
        >
          Reset
        </button>
      ) : null}
      {trailing}
    </span>
  );
}
