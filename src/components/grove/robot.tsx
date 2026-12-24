import { cn } from "@/lib/cn";
import { botCharacterSrc, resolveBotCharacter } from "@/lib/grove/bot-characters";
import { stageFor } from "@/lib/grove/model";
import type { Bot, BotStatus, FigurePose } from "@/lib/grove/types";
import { useMotion } from "./motion";

export function Robot({
  bot,
  now,
  status,
  className,
  label,
  room = false,
}: {
  bot: Pick<Bot, "role" | "personality" | "createdAt" | "interactions" | "routines" | "discontinued" | "discontinuedAt" | "name"> &
    Partial<Pick<Bot, "id" | "grokId">>;
  now: Date;
  status?: BotStatus | FigurePose;
  className?: string;
  label?: string;
  room?: boolean;
}) {
  const stage = stageFor(bot.createdAt, now);
  const pose: FigurePose = status ?? "idle";
  const character = resolveBotCharacter(bot);
  const src = botCharacterSrc(character);
  const ref = useMotion<HTMLDivElement>();

  return (
    <div
      ref={ref}
      className={cn("robot", className)}
      data-motion="robot"
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      data-role={bot.role}
      data-name={bot.name}
      data-character={character.id}
      data-mote={character.mote}
      data-room={room ? "1" : undefined}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
      style={{
        ["--robot-mote" as string]: character.moteColor,
        ["--robot-aura" as string]: character.auraColor,
      }}
    >
      {room ? <span className="robot-stage" aria-hidden="true" /> : null}
      {stage === "legend" ? <span className="robot-halo" aria-hidden="true" /> : null}
      <span className="robot-aura" aria-hidden="true" />
      <span className="robot-shadow" aria-hidden="true" />
      <span className="robot-actor">
        <img
          className="robot-sprite"
          src={src}
          alt=""
          draggable={false}
          decoding="async"
          suppressHydrationWarning
        />
      </span>
      <span className="robot-motes" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span className="robot-sleep" aria-hidden="true">
        <b>z</b>
        <b>z</b>
        <b>Z</b>
      </span>
    </div>
  );
}
