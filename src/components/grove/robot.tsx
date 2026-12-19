import { cn } from "@/lib/cn";
import { stageFor } from "@/lib/grove/model";
import type { Bot, BotRole, BotStatus, FigurePose } from "@/lib/grove/types";
import { useMotion } from "./motion";
import { useId } from "react";

const HEADS: Record<BotRole, string> = {
  research: "M26 36c0-13 6-22 14-22s14 9 14 22c0 11-6 17-14 17s-14-6-14-17z",
  writing: "M29 37c0-13 5-21 11-21s11 8 11 21c1 9-4 15-11 15s-12-6-11-15z",
  ops: "M24 38c0-11 7-20 16-20s16 9 16 20c0 10-7 16-16 16s-16-6-16-16z",
  wellness: "M25 38c0-13 7-22 15-22s15 9 15 22-7 17-15 17-15-4-15-17z",
  creative: "M27 38c0-12 5-20 13-20s13 8 13 20c0 10-6 16-13 16s-13-6-13-16z",
};

const TORSOS: Record<BotRole, string> = {
  research: "M29 62c0-8 5-13 11-13s11 5 11 13c2 14 3 24 0 32-3 6-6 8-11 8s-8-2-11-8c-3-8-2-18 0-32z",
  writing: "M31 62c0-8 4-13 9-13s9 5 9 13c1 14 2 24 0 32-2 6-5 8-9 8s-7-2-9-8c-2-8-1-18 0-32z",
  ops: "M23 64c0-9 7-15 17-15s17 6 17 15c2 13 2 22-2 30-4 6-9 8-15 8s-11-2-15-8c-4-8-4-17-2-30z",
  wellness: "M27 66c0-11 6-17 13-17s13 6 13 17c2 12 2 20-1 28-4 7-7 9-12 9s-8-2-12-9c-3-8-3-16-1-28z",
  creative: "M28 60c1-8 5-13 12-13s11 5 12 13c2 15 3 26 0 34-3 6-6 8-12 8s-9-2-12-8c-3-8-2-19 0-34z",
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
  const stage = stageFor(bot.createdAt, now);
  const pose: FigurePose = status ?? "idle";
  const role: BotRole = bot.role in HEADS ? bot.role : "research";
  const ref = useMotion<SVGSVGElement>();
  const uid = useId().replace(/:/g, "");
  const aged = stage === "senior" || stage === "legend";

  return (
    <svg
      ref={ref}
      viewBox="0 0 80 112"
      className={cn("robot", className)}
      data-motion="robot"
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
    >
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b9894" />
          <stop offset="0.42" stopColor="#4a5a56" />
          <stop offset="1" stopColor="#2c3835" />
        </linearGradient>
        <radialGradient id={`${uid}-face`} cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#fffaf2" />
          <stop offset="1" stopColor="#e7dfd2" />
        </radialGradient>
      </defs>
      <ellipse cx="40" cy="106" rx="14" ry="2.4" fill="#24302e" opacity="0.14" />
      <g className="leg leg-l">
        <path d="M30 84c-1 8 0 14 2 18 1 1 5 1 6-1 0-6-1-12-1-17z" fill={`url(#${uid}-body)`} />
        <ellipse cx="34" cy="104" rx="5.5" ry="2.1" fill="#2c3835" />
      </g>
      <g className="leg leg-r">
        <path d="M50 84c1 8 0 14-2 18-1 1-5 1-6-1 0-6 1-12 1-17z" fill={`url(#${uid}-body)`} />
        <ellipse cx="46" cy="104" rx="5.5" ry="2.1" fill="#2c3835" />
      </g>
      <g className="arm arm-l">
        <path d="M27 64c-9 2-13 10-11 16 1 3 6 4 8 1 4-5 6-11 4-16z" fill={`url(#${uid}-body)`} />
        {role === "creative" ? <path d="M16 78l-7 8" stroke="#c47a55" strokeWidth="1.7" strokeLinecap="round" /> : null}
      </g>
      <g className="arm arm-r">
        <path d="M53 64c9 2 13 10 11 16-1 3-6 4-8 1-4-5-6-11-4-16z" fill={`url(#${uid}-body)`} />
        {role === "writing" ? <path d="M62 74h7l1 10h-7z" fill="#f7f3ea" stroke="#24302e" strokeWidth="0.6" /> : null}
      </g>
      <g className="torso">
        <path d={TORSOS[role]} fill={`url(#${uid}-body)`} />
        <path d="M34 64c4-4 10-4 14 0" fill="none" stroke="#d5ddd9" strokeWidth="1.1" strokeLinecap="round" opacity="0.55" />
        {role === "research" ? <circle cx="40" cy="76" r="3.1" fill="#1f7a74" /> : null}
        {role === "ops" ? <path d="M30 70h22" stroke="#c47a55" strokeWidth="2.2" strokeLinecap="round" /> : null}
        {role === "wellness" ? <path d="M40 74c4-6 8 0 0 7-8-7-4-13 0-7z" fill="#1f7a74" /> : null}
        {role === "creative" ? <circle cx="48" cy="78" r="2.2" fill="#c47a55" /> : null}
        {role === "writing" ? <path d="M36 78h8" stroke="#1f7a74" strokeWidth="1.4" strokeLinecap="round" /> : null}
      </g>
      <g className="head">
        {role === "creative" ? <path d="M30 22c4-10 16-8 16 2" fill="#c47a55" /> : null}
        <path d={HEADS[role]} fill={`url(#${uid}-body)`} />
        <path d="M30 26c3-8 12-12 18-7" fill="none" stroke="#d7e0dc" strokeWidth="1.4" strokeLinecap="round" opacity="0.7" />
        <ellipse cx="40" cy="38" rx="11" ry="9" fill={`url(#${uid}-face)`} />
        <ellipse className="eye" cx="36" cy="37.5" rx="1.45" ry="2.05" fill="#24302e" />
        <ellipse className="eye" cx="44.5" cy="37.5" rx="1.45" ry="2.05" fill="#24302e" />
        <circle cx="36.6" cy="36.8" r="0.45" fill="#fffaf2" />
        {role === "research" ? (
          <circle cx="44.5" cy="37.5" r="3.6" fill="none" stroke="#1f7a74" strokeWidth="1.3" />
        ) : null}
        {aged ? (
          <g fill="none" stroke="#24302e" strokeWidth="1" opacity="0.75">
            <ellipse cx="36" cy="37.5" rx="3.4" ry="2.6" />
            <ellipse cx="44.5" cy="37.5" rx="3.4" ry="2.6" />
            <path d="M39.4 37.5h1.6" />
          </g>
        ) : null}
        {stage === "legend" ? (
          <path d="M30 24c4-6 16-6 20 0" fill="none" stroke="#c47a55" strokeWidth="1.3" strokeLinecap="round" opacity="0.8" />
        ) : null}
      </g>
    </svg>
  );
}
