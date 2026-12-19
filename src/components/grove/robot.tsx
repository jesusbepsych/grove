import { cn } from "@/lib/cn";
import { stageFor } from "@/lib/grove/model";
import type { Bot, BotRole, BotStatus, FigurePose, Stage } from "@/lib/grove/types";

const ROLES: BotRole[] = ["research", "writing", "ops", "wellness", "creative"];

function figureFile(role: BotRole, stage: Stage, pose: FigurePose) {
  const aged = (stage === "senior" || stage === "legend") && (pose === "idle" || pose === "sleeping");
  return `${role}-${aged ? "senior" : pose}.jpg`;
}

export function Robot({
  bot,
  now,
  status,
  className,
  label,
}: {
  bot: Pick<Bot, "role" | "personality" | "createdAt" | "interactions" | "routines" | "discontinued" | "discontinuedAt" | "name">;
  now: Date;
  status?: BotStatus | FigurePose;
  className?: string;
  label?: string;
}) {
  const stage = stageFor(bot.createdAt, now);
  const pose: FigurePose = status ?? "idle";
  const role = ROLES.includes(bot.role) ? bot.role : "research";
  const src = `${import.meta.env.BASE_URL}figures/robots/${figureFile(role, stage, pose)}`;

  return (
    <img
      src={src}
      alt={label ?? `${bot.name}, ${pose}`}
      className={cn("robot object-contain", className)}
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      draggable={false}
    />
  );
}
