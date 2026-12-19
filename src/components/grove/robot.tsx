import { cn } from "@/lib/cn";
import { gearFor, stageFor } from "@/lib/grove/model";
import type { Bot, BotRole, BotStatus, FigurePose, Personality } from "@/lib/grove/types";

const ROLE_INK: Record<BotRole, string> = {
  research: "text-teal",
  writing: "text-ink",
  ops: "text-clay",
  wellness: "text-teal-deep",
  creative: "text-ink",
};

const HEAD_RX: Record<Personality, number> = {
  precise: 8,
  energetic: 14,
  calm: 18,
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
  status?: BotStatus | FigurePose;
  className?: string;
  label?: string;
}) {
  const full = bot as Bot;
  const gear = gearFor(full, now);
  const stage = stageFor(full.createdAt, now);
  const pose = status ?? "idle";
  const headRx = HEAD_RX[bot.personality];
  const broad = bot.role === "ops";
  const round = bot.role === "wellness" || bot.personality === "calm";
  const torsoW = broad ? 38 : round ? 34 : 30;
  const torsoX = (88 - torsoW) / 2;

  return (
    <svg
      viewBox="0 0 88 120"
      className={cn("robot", ROLE_INK[bot.role], className)}
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
    >
      <ellipse className="shadow" cx="44" cy="112" rx="18" ry="3.2" fill="currentColor" opacity="0.16" />
      {gear.cane ? (
        <path className="cane" d="M16 70c-2 10-1 22 2 34" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity="0.75" />
      ) : null}
      <g className="leg leg-l">
        <rect x="32" y="86" width="8" height="20" rx="4" fill="currentColor" />
      </g>
      <g className="leg leg-r">
        <rect x="48" y="86" width="8" height="20" rx="4" fill="currentColor" />
      </g>
      <g className="arm arm-l">
        <rect x="8" y="58" width="16" height="7" rx="3.5" fill="currentColor" />
      </g>
      <g className="arm arm-r">
        <rect x="64" y="58" width="16" height="7" rx="3.5" fill="currentColor" />
      </g>
      <rect className="torso" x={torsoX} y="52" width={torsoW} height="36" rx={round ? 16 : 12} fill="currentColor" />
      {gear.roleTool ? <RoleTool role={bot.role} /> : null}
      <rect className="head" x="22" y="14" width="44" height="40" rx={headRx} fill="currentColor" />
      {bot.personality === "energetic" || bot.role === "creative" ? (
        <g className="antenna">
          <path d="M44 14V6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="44" cy="5" r="2.6" fill="currentColor" />
        </g>
      ) : null}
      {gear.legend ? (
        <path d="M28 12c3-7 29-7 32 0" fill="none" stroke="var(--color-clay)" strokeWidth="2.2" strokeLinecap="round" />
      ) : null}
      <rect x="30" y="26" width="28" height="18" rx="7" fill="var(--color-paper)" />
      <ellipse className="eye" cx="38" cy="35" rx="2.6" ry="3" fill="var(--color-ink)" />
      <ellipse className="eye" cx="50" cy="35" rx="2.6" ry="3" fill="var(--color-ink)" />
      <path className="mouth" d="M39 40.5h10" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      {gear.glasses ? (
        <g fill="none" stroke="var(--color-ink)" strokeWidth="1.4" opacity="0.8">
          <circle cx="38" cy="35" r="4.6" />
          <circle cx="50" cy="35" r="4.6" />
          <path d="M42.6 35h2.8" />
        </g>
      ) : null}
      <g className="sleep-mark" aria-hidden="true" fill="currentColor">
        <text x="62" y="22" fontSize="10" fontFamily="Georgia, serif">
          z
        </text>
        <text x="70" y="14" fontSize="7" fontFamily="Georgia, serif">
          z
        </text>
      </g>
    </svg>
  );
}

function RoleTool({ role }: { role: BotRole }) {
  if (role === "research") {
    return (
      <g>
        <circle cx="58" cy="68" r="5" fill="none" stroke="var(--color-paper)" strokeWidth="1.7" />
        <path d="M62 72l4 4" stroke="var(--color-paper)" strokeWidth="1.7" strokeLinecap="round" />
      </g>
    );
  }
  if (role === "writing") {
    return <rect x="40" y="64" width="9" height="12" rx="1.6" fill="var(--color-paper)" opacity="0.92" />;
  }
  if (role === "ops") {
    return (
      <g stroke="var(--color-paper)" strokeWidth="1.8" strokeLinecap="round">
        <path d="M36 66l10 10" />
        <path d="M34 70l5-5" />
        <path d="M42 74l5-5" />
      </g>
    );
  }
  if (role === "wellness") {
    return (
      <g fill="var(--color-paper)">
        <rect x="40" y="66" width="9" height="7" rx="2.5" />
        <path d="M42 66c0-2.4 5-2.4 5 0" fill="none" stroke="var(--color-paper)" strokeWidth="1.5" />
      </g>
    );
  }
  return (
    <g stroke="var(--color-clay)" strokeWidth="1.8" strokeLinecap="round">
      <path d="M54 64l7 12" />
      <path d="M52 63h6" />
    </g>
  );
}
