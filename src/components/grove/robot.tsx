import { cn } from "@/lib/cn";
import { gearFor, stageFor } from "@/lib/grove/model";
import type { Bot, BotRole, BotStatus, FigurePose } from "@/lib/grove/types";

const ROLE_INK: Record<BotRole, string> = {
  research: "text-teal",
  writing: "text-ink",
  ops: "text-clay",
  wellness: "text-teal-deep",
  creative: "text-ink",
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

  return (
    <svg
      viewBox="0 0 120 156"
      className={cn("robot", ROLE_INK[bot.role], className)}
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
    >
      <ellipse className="shadow" cx="60" cy="146" rx="28" ry="5" fill="currentColor" opacity="0.16" />
      {gear.cane ? (
        <path
          className="cane"
          d="M22 96c-6 14-4 28 2 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.7"
        />
      ) : null}
      <g className="leg leg-l">
        <path d="M46 112c-2 10-1 18 1 26 1 2 6 3 8 1 1-8 2-18 0-27z" fill="currentColor" />
        <ellipse cx="50" cy="140" rx="8" ry="3.2" fill="currentColor" />
      </g>
      <g className="leg leg-r">
        <path d="M74 112c2 10 1 18-1 26-1 2-6 3-8 1-1-8-2-18 0-27z" fill="currentColor" />
        <ellipse cx="70" cy="140" rx="8" ry="3.2" fill="currentColor" />
      </g>
      <g className="arm arm-l">
        <path d="M34 78c-10 1-18 8-18 16 0 6 6 9 11 7 8-4 12-12 10-20z" fill="currentColor" />
        <circle cx="36" cy="80" r="5" fill="currentColor" />
      </g>
      <g className="arm arm-r">
        <path d="M86 78c10 1 18 8 18 16 0 6-6 9-11 7-8-4-12-12-10-20z" fill="currentColor" />
        <circle cx="84" cy="80" r="5" fill="currentColor" />
      </g>
      <path
        className="torso"
        d="M38 70c0-8 8-14 22-14s22 6 22 14c2 16 4 34-2 46-6 10-12 14-20 14s-14-4-20-14c-6-12-4-30-2-46z"
        fill="currentColor"
      />
      <path d="M48 64c6-6 18-6 24 0" fill="none" stroke="var(--color-paper)" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
      {gear.roleTool ? <RoleMark role={bot.role} /> : null}
      <g className="head">
        <path
          d={bot.personality === "calm" ? "M34 28c0-16 12-26 26-26s26 10 26 26c0 18-10 32-26 32S34 46 34 28z" : "M36 30c0-14 10-24 24-24s24 10 24 24c1 16-8 30-24 30S35 46 36 30z"}
          fill="currentColor"
        />
        {bot.personality === "energetic" || bot.role === "creative" ? (
          <g className="antenna">
            <path d="M60 10V2" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="60" cy="2" r="3" fill="currentColor" />
          </g>
        ) : null}
        {gear.legend ? (
          <path d="M40 14c4-10 36-10 40 0" fill="none" stroke="var(--color-clay)" strokeWidth="2.4" strokeLinecap="round" />
        ) : null}
        <ellipse cx="60" cy="36" rx="16" ry="13" fill="var(--color-paper)" />
        <ellipse className="eye" cx="53" cy="35" rx="2.4" ry="3" fill="var(--color-ink)" />
        <ellipse className="eye" cx="67" cy="35" rx="2.4" ry="3" fill="var(--color-ink)" />
        <circle cx="54" cy="34" r="0.8" fill="var(--color-paper)" />
        <circle cx="68" cy="34" r="0.8" fill="var(--color-paper)" />
        <path className="mouth" d="M55 43c2 2 8 2 10 0" fill="none" stroke="var(--color-ink)" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
        {gear.glasses ? (
          <g fill="none" stroke="var(--color-ink)" strokeWidth="1.5" opacity="0.75">
            <ellipse cx="53" cy="35" rx="5.2" ry="4.2" />
            <ellipse cx="67" cy="35" rx="5.2" ry="4.2" />
            <path d="M58.2 35h3.6" />
          </g>
        ) : null}
      </g>
      <g className="sleep-mark" aria-hidden="true" fill="currentColor">
        <text x="86" y="28" fontSize="13" fontFamily="Georgia, serif">z</text>
        <text x="96" y="18" fontSize="9" fontFamily="Georgia, serif">z</text>
      </g>
    </svg>
  );
}

function RoleMark({ role }: { role: BotRole }) {
  if (role === "research") {
    return (
      <g>
        <circle cx="78" cy="96" r="7" fill="none" stroke="var(--color-paper)" strokeWidth="2" />
        <path d="M83 101l6 6" stroke="var(--color-paper)" strokeWidth="2" strokeLinecap="round" />
      </g>
    );
  }
  if (role === "writing") {
    return <path d="M54 92h12l-1 16H55z" fill="var(--color-paper)" opacity="0.92" />;
  }
  if (role === "ops") {
    return (
      <g stroke="var(--color-paper)" strokeWidth="2.2" strokeLinecap="round">
        <path d="M50 94l14 14" />
        <path d="M48 100l6-6" />
        <path d="M58 110l6-6" />
      </g>
    );
  }
  if (role === "wellness") {
    return <path d="M60 92c6-8 14 0 0 12-14-12-6-20 0-12z" fill="var(--color-paper)" />;
  }
  return (
    <g stroke="var(--color-clay)" strokeWidth="2.2" strokeLinecap="round">
      <path d="M74 90l10 18" />
      <path d="M70 90h10" />
    </g>
  );
}
