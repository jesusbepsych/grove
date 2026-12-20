import { cn } from "@/lib/cn";
import { stageFor } from "@/lib/grove/model";
import type { Bot, BotRole, BotStatus, FigurePose, Stage } from "@/lib/grove/types";
import { useMotion } from "./motion";
import { useId } from "react";

const CAST: Record<BotRole, { body: string; shade: string; accent: string; face: string }> = {
  research: { body: "#0e7c72", shade: "#063f3b", accent: "#9ee7de", face: "#fffaf2" },
  writing: { body: "#243044", shade: "#141b2b", accent: "#f0d48a", face: "#fff8ee" },
  ops: { body: "#e07a3d", shade: "#9a4318", accent: "#143f3b", face: "#ffe4cc" },
  wellness: { body: "#2f9d6a", shade: "#1a6844", accent: "#b6e38a", face: "#fff4ea" },
  creative: { body: "#6a56d6", shade: "#3a2d86", accent: "#ff8b62", face: "#fff6ef" },
};

export function Robot({
  bot,
  now,
  status,
  className,
  label,
  room = false,
}: {
  bot: Pick<Bot, "role" | "personality" | "createdAt" | "interactions" | "routines" | "discontinued" | "discontinuedAt" | "name">;
  now: Date;
  status?: BotStatus | FigurePose;
  className?: string;
  label?: string;
  room?: boolean;
}) {
  const stage = stageFor(bot.createdAt, now);
  const pose: FigurePose = status ?? "idle";
  const role: BotRole = bot.role in CAST ? bot.role : "research";
  const ref = useMotion<SVGSVGElement>();
  const uid = useId().replace(/:/g, "");
  const ink = CAST[role];

  return (
    <svg
      ref={ref}
      viewBox={room ? "0 0 220 112" : "0 0 80 112"}
      preserveAspectRatio={room ? "xMidYMax meet" : undefined}
      className={cn("robot", className)}
      data-motion="robot"
      data-status={pose}
      data-personality={bot.personality}
      data-stage={stage}
      data-role={role}
      data-name={bot.name}
      data-room={room ? "1" : undefined}
      role="img"
      aria-label={label ?? `${bot.name}, ${pose}`}
    >
      <defs>
        <linearGradient id={`${uid}-body`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={ink.body} />
          <stop offset="1" stopColor={ink.shade} />
        </linearGradient>
      </defs>
      {room ? <RoomSet role={role} ink={ink} /> : null}
      <g className="actor">
        <ellipse cx="40" cy="106" rx="16" ry="2.6" fill="#24302e" opacity="0.16" />
        <Cast role={role} uid={uid} stage={stage} />
      </g>
    </svg>
  );
}

function RoomSet({ role, ink }: { role: BotRole; ink: (typeof CAST)[BotRole] }) {
  return (
    <g aria-hidden>
      <path d="M16 106h188" stroke="#24302e" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
      {role === "research" ? (
        <>
          <circle cx="30" cy="98" r="7" fill={ink.accent} />
          <path className="work-mark" d="M26 98h8" fill="none" stroke="#063f3b" strokeWidth="1.8" strokeLinecap="round" pathLength={1} strokeDasharray="1" opacity="0.15" />
        </>
      ) : null}
      {role === "writing" ? (
        <>
          <rect x="186" y="92" width="14" height="12" rx="2" fill={ink.accent} />
          <path className="work-mark" d="M188 95h10M188 98h8M188 101h9" fill="none" stroke="#243044" strokeWidth="1.2" strokeLinecap="round" pathLength={1} strokeDasharray="1" opacity="0.15" />
        </>
      ) : null}
      {role === "ops" ? (
        <>
          <rect x="24" y="94" width="16" height="12" rx="2" fill={ink.accent} />
          <path className="work-mark" d="M27 100h10" fill="none" stroke="#ffe4cc" strokeWidth="2" strokeLinecap="round" pathLength={1} strokeDasharray="1" opacity="0.15" />
        </>
      ) : null}
      {role === "wellness" ? (
        <>
          <path d="M34 106c0-12 5-16 7-20 2 4 7 8 7 20" fill={ink.accent} />
          <path className="work-mark" d="M41 92c2-8 6-10 8-12" stroke="#1a6844" strokeWidth="1.8" strokeLinecap="round" pathLength={1} strokeDasharray="1" opacity="0.15" fill="none" />
        </>
      ) : null}
      {role === "creative" ? (
        <>
          <rect x="184" y="78" width="16" height="26" rx="2" fill={ink.accent} />
          <path className="work-mark" d="M188 84v16M192 86v12M196 88v10" stroke="#fff6ef" strokeWidth="1.6" strokeLinecap="round" pathLength={1} strokeDasharray="1" opacity="0.15" fill="none" />
        </>
      ) : null}
    </g>
  );
}

function Cast({ role, uid, stage }: { role: BotRole; uid: string; stage: Stage }) {
  const ink = CAST[role];
  const fill = `url(#${uid}-body)`;
  const aged = stage === "senior" || stage === "legend";
  return (
    <>
      <g className="leg leg-l">{role === "ops" ? <Boot side="l" ink={ink} /> : <Limb side="l" fill={fill} thin={role === "research" || role === "writing"} />}</g>
      <g className="leg leg-r">{role === "ops" ? <Boot side="r" ink={ink} /> : <Limb side="r" fill={fill} thin={role === "research" || role === "writing"} />}</g>
      <g className="arm arm-l">
        <Arm side="l" fill={role === "wellness" ? ink.accent : fill} />
        {role === "creative" ? <path d="M14 70c2-14 6-20 8-22" stroke={ink.accent} strokeWidth="3" strokeLinecap="round" /> : null}
        {role === "ops" ? <path d="M16 78h8v3h-5l1 6h-4z" fill={ink.accent} /> : null}
      </g>
      <g className="arm arm-r">
        <Arm side="r" fill={role === "wellness" ? ink.accent : fill} />
        {role === "writing" ? <path d="M60 66c8-16 14-18 16-14" stroke={ink.accent} strokeWidth="2.4" strokeLinecap="round" /> : null}
      </g>
      <g className="torso">
        {role === "research" ? <ResearchBody fill={fill} ink={ink} /> : null}
        {role === "writing" ? <WritingBody fill={fill} ink={ink} /> : null}
        {role === "ops" ? <OpsBody fill={fill} ink={ink} /> : null}
        {role === "wellness" ? <WellnessBody fill={fill} ink={ink} /> : null}
        {role === "creative" ? <CreativeBody fill={fill} ink={ink} /> : null}
      </g>
      <g className="head">
        {role === "research" ? <ResearchHead ink={ink} /> : null}
        {role === "writing" ? <WritingHead ink={ink} /> : null}
        {role === "ops" ? <OpsHead ink={ink} /> : null}
        {role === "wellness" ? <WellnessHead ink={ink} /> : null}
        {role === "creative" ? <CreativeHead ink={ink} /> : null}
        {aged ? <Glasses y={role === "research" ? 30 : role === "ops" ? 38 : 34} /> : null}
        {stage === "legend" ? (
          <path d="M24 16c6-7 26-7 32 0" fill="none" stroke={ink.accent} strokeWidth="1.6" strokeLinecap="round" />
        ) : null}
      </g>
    </>
  );
}

function Arm({ side, fill }: { side: "l" | "r"; fill: string }) {
  const d = side === "l" ? "M27 64c-3 1-8 8-7 16 1 4 6 4 7 1 2-6 3-12 0-17z" : "M53 64c3 1 8 8 7 16-1 4-6 4-7 1-2-6-3-12 0-17z";
  return <path d={d} fill={fill} />;
}

function Limb({ side, fill, thin }: { side: "l" | "r"; fill: string; thin: boolean }) {
  const x = side === "l" ? 32 : 48;
  return (
    <>
      <path d={`M${x} 84c${side === "l" ? -1 : 1} 8 0 14 0 18`} stroke={fill} strokeWidth={thin ? 4.4 : 6} strokeLinecap="round" />
      <ellipse cx={x} cy="104" rx={thin ? 4.2 : 5.4} ry="2.2" fill="#1c2422" />
    </>
  );
}

function Boot({ side, ink }: { side: "l" | "r"; ink: (typeof CAST)["ops"] }) {
  const x = side === "l" ? 24 : 44;
  return (
    <>
      <path d={`M${x + 6} 82c-1 8 0 12 1 16h8c1-6 0-12-1-16z`} fill={ink.shade} />
      <path d={`M${x} 98h16v6h-16z`} fill="#2a2420" />
    </>
  );
}

function ResearchBody({ fill, ink }: { fill: string; ink: (typeof CAST)["research"] }) {
  return (
    <>
      <path d="M31 60c0-6 4-10 9-10s9 4 9 10c1 12 2 22 0 30-2 5-5 7-9 7s-7-2-9-7c-2-8-1-18 0-30z" fill={fill} />
      <path d="M30 66c6 8 14 8 20 0v8c-6 6-14 6-20 0z" fill={ink.accent} />
    </>
  );
}

function WritingBody({ fill, ink }: { fill: string; ink: (typeof CAST)["writing"] }) {
  return (
    <>
      <path d="M30 58h20v40c0 4-4 6-10 6s-10-2-10-6z" fill={fill} />
      <path d="M34 70h12v14h-12z" fill={ink.face} />
      <path d="M36 74h8M36 78h6" stroke={ink.shade} strokeWidth="1.2" strokeLinecap="round" />
    </>
  );
}

function OpsBody({ fill, ink }: { fill: string; ink: (typeof CAST)["ops"] }) {
  return (
    <>
      <path d="M20 62c0-8 8-14 20-14s20 6 20 14v28c0 6-8 10-20 10s-20-4-20-10z" fill={fill} />
      <path d="M24 74h32v5H24z" fill={ink.accent} />
      <circle cx="40" cy="76.5" r="2" fill={ink.body} />
    </>
  );
}

function WellnessBody({ fill, ink }: { fill: string; ink: (typeof CAST)["wellness"] }) {
  return (
    <>
      <ellipse cx="40" cy="78" rx="16" ry="18" fill={fill} />
      <path d="M40 68c5-8 12-2 6 6-6 4-10 2-6-6z" fill={ink.accent} />
    </>
  );
}

function CreativeBody({ fill, ink }: { fill: string; ink: (typeof CAST)["creative"] }) {
  return (
    <>
      <path d="M26 60c2-10 8-14 14-14s12 4 14 14c2 14 2 26-2 34-4 6-8 8-12 8s-8-2-12-8c-4-8-4-20-2-34z" fill={fill} />
      <path d="M46 70c6 2 8 10 2 12-6-2-8-8-2-12z" fill={ink.accent} />
      <circle cx="34" cy="84" r="3" fill={ink.accent} opacity="0.85" />
    </>
  );
}

function Eyes({ y, gap = 4.2 }: { y: number; gap?: number }) {
  return (
    <>
      <ellipse className="eye" cx={40 - gap} cy={y} rx="1.7" ry="2.2" fill="#1a2b28" />
      <ellipse className="eye" cx={40 + gap} cy={y} rx="1.7" ry="2.2" fill="#1a2b28" />
      <circle cx={40 - gap + 0.6} cy={y - 0.7} r="0.55" fill="#fffaf2" />
    </>
  );
}

function ResearchHead({ ink }: { ink: (typeof CAST)["research"] }) {
  return (
    <>
      <ellipse cx="40" cy="30" rx="16" ry="18" fill={ink.shade} />
      <ellipse cx="40" cy="32" rx="12" ry="11" fill={ink.face} />
      <Eyes y={31} />
      <circle cx="50" cy="30" r="7" fill={ink.accent} opacity="0.9" />
      <circle cx="50" cy="30" r="7" fill="none" stroke={ink.shade} strokeWidth="1.6" />
      <circle cx="47.5" cy="27.5" r="1.4" fill="#fff" opacity="0.8" />
    </>
  );
}

function WritingHead({ ink }: { ink: (typeof CAST)["writing"] }) {
  return (
    <>
      <path d="M24 16h26l6 6v28H24z" fill={ink.face} />
      <path d="M50 16v6h6" fill={ink.accent} />
      <Eyes y={32} gap={5} />
      <path d="M34 40h12" stroke={ink.shade} strokeWidth="1.3" strokeLinecap="round" />
    </>
  );
}

function OpsHead({ ink }: { ink: (typeof CAST)["ops"] }) {
  return (
    <>
      <path d="M22 22h36v20c0 8-8 14-18 14s-18-6-18-14z" fill={ink.face} />
      <path d="M20 22h40v8H20z" fill={ink.shade} />
      <Eyes y={38} gap={5} />
      <path d="M33 46c4 3 10 3 14 0" fill="none" stroke={ink.shade} strokeWidth="1.4" strokeLinecap="round" />
    </>
  );
}

function WellnessHead({ ink }: { ink: (typeof CAST)["wellness"] }) {
  return (
    <>
      <path d="M34 12c4-8 8-8 12 0 2 4-2 6-6 4-4 2-8 0-6-4z" fill={ink.accent} />
      <circle cx="40" cy="34" r="15" fill={ink.face} />
      <circle cx="31" cy="38" r="2.2" fill="#f0b4a0" />
      <circle cx="49" cy="38" r="2.2" fill="#f0b4a0" />
      <Eyes y={34} />
      <path d="M35 41c3 3 7 3 10 0" fill="none" stroke={ink.shade} strokeWidth="1.3" strokeLinecap="round" />
    </>
  );
}

function CreativeHead({ ink }: { ink: (typeof CAST)["creative"] }) {
  return (
    <>
      <path d="M22 28c2-14 34-16 38-2 1 4-6 6-10 2H30c-4 5-10 3-8 0z" fill={ink.shade} />
      <circle cx="40" cy="36" r="14" fill={ink.face} />
      <Eyes y={35} gap={4.6} />
      <circle cx="50" cy="40" r="2.4" fill={ink.accent} />
      <path d="M34 43c3 2 8 2 11-1" fill="none" stroke={ink.shade} strokeWidth="1.3" strokeLinecap="round" />
    </>
  );
}

function Glasses({ y }: { y: number }) {
  return (
    <g fill="none" stroke="#1a2b28" strokeWidth="1.15" opacity="0.8">
      <ellipse cx="35" cy={y} rx="4.2" ry="3" />
      <ellipse cx="45" cy={y} rx="4.2" ry="3" />
      <path d={`M39.2 ${y}h1.6`} />
    </g>
  );
}
