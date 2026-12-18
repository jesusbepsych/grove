import { cn } from "@/lib/cn";
import { gearFor } from "@/lib/grove/model";
import type { Bot, BotRole, BotStatus, Personality } from "@/lib/grove/types";

const ROLE_INK: Record<BotRole, string> = {
  research: "text-teal",
  writing: "text-ink",
  ops: "text-clay",
  wellness: "text-teal-deep",
  creative: "text-ink",
};

const HEAD_RX: Record<Personality, number> = {
  precise: 6,
  energetic: 11,
  calm: 16,
  curious: 12,
};

export function Robot({
  bot,
  now,
  status,
  className,
  label,
}: {
  bot: Pick<Bot, "role" | "personality" | "createdAt" | "interactions" | "routines" | "discontinued" | "discontinuedAt" | "name">;
  now: Date;
  status?: BotStatus;
  className?: string;
  label?: string;
}) {
  const gear = gearFor(bot as Bot, now);
  const pose = status ?? "idle";
  const eyes = bot.personality === "curious" ? 3 : 2.4;

  return (
    <svg
      viewBox="0 0 64 80"
      className={cn("robot", ROLE_INK[bot.role], className)}
      data-status={pose}
      data-personality={bot.personality}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
    >
      <ellipse cx="32" cy="75" rx="14" ry="2.4" fill="currentColor" opacity="0.16" />
      {gear.cane ? (
        <path
          d="M10 46v22"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity="0.8"
        />
      ) : null}
      <g className="arm arm-l">
        <rect x="6" y="44" width="12" height="6" rx="3" fill="currentColor" />
      </g>
      <g className="arm arm-r">
        <rect x="46" y="44" width="12" height="6" rx="3" fill="currentColor" />
      </g>
      <rect x="16" y="40" width="32" height="26" rx="11" fill="currentColor" />
      {gear.roleTool ? <RoleTool role={bot.role} /> : null}
      <rect x="14" y="10" width="36" height="32" rx={HEAD_RX[bot.personality]} fill="currentColor" />
      {bot.personality === "energetic" ? (
        <g className="antenna">
          <line x1="32" y1="10" x2="32" y2="4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="3" r="2.2" fill="currentColor" />
        </g>
      ) : null}
      {gear.legend ? (
        <path
          d="M22 8c2-6 18-6 20 0"
          fill="none"
          stroke="var(--color-clay)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      ) : null}
      <rect x="20" y="20" width="24" height="16" rx="6" fill="var(--color-paper)" />
      <ellipse className="eye" cx="27" cy="28" rx={eyes} ry={eyes + 0.3} fill="var(--color-ink)" />
      <ellipse className="eye" cx="37" cy="28" rx={eyes} ry={eyes + 0.3} fill="var(--color-ink)" />
      {gear.glasses ? (
        <g fill="none" stroke="var(--color-ink)" strokeWidth="1.3" opacity="0.75">
          <circle cx="27" cy="28" r="4.2" />
          <circle cx="37" cy="28" r="4.2" />
          <path d="M31.2 28h1.6" />
        </g>
      ) : null}
    </svg>
  );
}

function RoleTool({ role }: { role: BotRole }) {
  if (role === "research") {
    return (
      <g>
        <circle cx="44" cy="52" r="4" fill="none" stroke="var(--color-paper)" strokeWidth="1.6" />
        <path d="M47 55l3 3" stroke="var(--color-paper)" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    );
  }
  if (role === "writing") {
    return <rect x="28" y="48" width="8" height="10" rx="1.5" fill="var(--color-paper)" opacity="0.9" />;
  }
  if (role === "ops") {
    return (
      <g stroke="var(--color-paper)" strokeWidth="1.7" strokeLinecap="round">
        <path d="M26 50l8 8" />
        <path d="M24 54l4-4" />
        <path d="M32 58l4-4" />
      </g>
    );
  }
  if (role === "wellness") {
    return (
      <g fill="var(--color-paper)">
        <rect x="29" y="50" width="8" height="6" rx="2" />
        <path d="M31 50c0-2 4-2 4 0" fill="none" stroke="var(--color-paper)" strokeWidth="1.4" />
      </g>
    );
  }
  return (
    <g stroke="var(--color-clay)" strokeWidth="1.7" strokeLinecap="round">
      <path d="M40 48l6 10" />
      <path d="M38 47h5" />
    </g>
  );
}
