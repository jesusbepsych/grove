import { cn } from "@/lib/cn";
import { DENSITY_COPY } from "@/lib/grove/model";
import type { DensityLevel } from "@/lib/grove/types";

const RANK: Record<DensityLevel, number> = {
  calm: 0,
  light: 1,
  busy: 2,
  emergency: 3,
};

export function DensityScene({
  level,
  count,
  compact = false,
  className,
}: {
  level: DensityLevel;
  count?: number;
  compact?: boolean;
  className?: string;
}) {
  const copy = DENSITY_COPY[level];
  const rank = RANK[level];
  return (
    <section
      className={cn("density-card rounded-3xl p-3 text-ink shadow-card", className)}
      data-level={level}
      aria-label={`${copy.title}. ${copy.hint}`}
    >
      <div className={cn("overflow-hidden", compact ? "h-16" : "h-24")}>
        <svg viewBox="0 0 160 100" className="density-scene h-full w-full" aria-hidden="true">
          <path d="M8 78c24-16 120-16 144 0v14H8z" fill="currentColor" opacity="0.08" />
          <ellipse cx="80" cy="90" rx="42" ry="4" fill="currentColor" opacity="0.14" />
          <SceneObject show={rank >= 1} x={24} y={66} kind="pebble" />
          <SceneObject show={rank >= 1} x={132} y={62} kind="page" />
          <SceneObject show={rank >= 2} x={28} y={38} kind="cup" />
          <SceneObject show={rank >= 2} x={126} y={34} kind="leaf" />
          <SceneObject show={rank >= 3} x={12} y={52} kind="page" />
          <SceneObject show={rank >= 3} x={146} y={72} kind="pebble" />
          <g className="density-figure">
            <path d="M80 18c6 0 10 5 10 11 0 8-5 13-10 13s-10-5-10-13c0-6 4-11 10-11z" fill="currentColor" />
            <path d="M70 20c2-8 18-8 20 0" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M68 40c2 2 4 10 12 14 8-4 10-12 12-14 3 3 6 12 2 18-8 6-20 6-28 0-4-6-1-15 2-18z" fill="currentColor" />
            <g className="density-legs">
              <path d="M74 62c-1 8 0 14 2 18 2 1 5 0 5-2 0-6-1-12-1-16z" fill="currentColor" />
              <path d="M86 62c1 8 0 14-2 18-2 1-5 0-5-2 0-6 1-12 1-16z" fill="currentColor" />
            </g>
            <path d={rank >= 3 ? "M52 42c8 2 12 6 14 10" : "M58 50c8 1 12 2 16 2"} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
            <path d={rank >= 3 ? "M108 40c-8 2-12 6-14 10" : "M102 50c-8 1-12 2-16 2"} fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </g>
        </svg>
      </div>
      <div className="mt-1 px-1">
        <p className={cn("font-display leading-tight text-ink", compact ? "text-lg" : "text-xl")}>{copy.title}</p>
        <p className={cn("mt-1 text-ink/80", compact ? "line-clamp-2 text-xs" : "text-sm")}>{copy.hint}</p>
        {typeof count === "number" ? (
          <p className="mt-2 text-xs tabular-nums text-mute">
            {count} open {count === 1 ? "thing" : "things"} in the next 7 days
          </p>
        ) : null}
      </div>
    </section>
  );
}

export function DensityChip({
  level,
  open,
  onToggle,
}: {
  level: DensityLevel;
  open: boolean;
  onToggle: () => void;
}) {
  const copy = DENSITY_COPY[level];
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="inline-flex h-11 max-w-full items-center gap-2 rounded-full bg-paper px-3 text-sm text-ink shadow-card"
    >
      <svg viewBox="58 18 44 62" className="size-6 shrink-0" aria-hidden="true">
        <g className="density-figure">
          <circle cx="80" cy="34" r="9" fill="currentColor" />
          <rect x="71" y="45" width="18" height="20" rx="8" fill="currentColor" />
          <rect x="72" y="64" width="6" height="14" rx="3" fill="currentColor" />
          <rect x="82" y="64" width="6" height="14" rx="3" fill="currentColor" />
        </g>
      </svg>
      <span className="truncate">{open ? "Hide density" : copy.title}</span>
    </button>
  );
}

function SceneObject({
  show,
  x,
  y,
  kind,
}: {
  show: boolean;
  x: number;
  y: number;
  kind: "pebble" | "page" | "cup" | "leaf";
}) {
  return (
    <g className="density-obj" opacity={show ? 0.85 : 0} transform={`translate(${x} ${y})`}>
      {kind === "pebble" ? <ellipse cx="0" cy="0" rx="7" ry="5" fill="currentColor" /> : null}
      {kind === "page" ? <path d="M-7-8h10l4 4v12h-14z" fill="currentColor" /> : null}
      {kind === "cup" ? (
        <>
          <path d="M-6-2h12l-1 10h-10z" fill="currentColor" />
          <path d="M6 0c4 0 4 8 0 8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </>
      ) : null}
      {kind === "leaf" ? <path d="M0 8C8 4 10-4 0-8-10-4-8 4 0 8z" fill="currentColor" /> : null}
    </g>
  );
}
