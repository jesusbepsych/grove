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
          <ellipse cx="80" cy="88" rx="54" ry="5" fill="currentColor" opacity="0.12" />
          <SceneObject show={rank >= 1} x={18} y={62} kind="pebble" />
          <SceneObject show={rank >= 1} x={128} y={58} kind="page" />
          <SceneObject show={rank >= 2} x={22} y={34} kind="cup" />
          <SceneObject show={rank >= 2} x={126} y={30} kind="leaf" />
          <SceneObject show={rank >= 3} x={8} y={48} kind="page" />
          <SceneObject show={rank >= 3} x={138} y={70} kind="pebble" />
          <g className="density-figure">
            <circle cx="80" cy="34" r="9" fill="currentColor" />
            <rect x="71" y="45" width="18" height="20" rx="8" fill="currentColor" />
            <rect x="72" y="64" width="6" height="16" rx="3" fill="currentColor" />
            <rect x="82" y="64" width="6" height="16" rx="3" fill="currentColor" />
            <rect x={rank >= 1 ? 54 : 58} y={rank >= 3 ? 46 : 50} width="14" height="4.5" rx="2" fill="currentColor" />
            <rect x={rank >= 1 ? 92 : 88} y={rank >= 3 ? 44 : 50} width="14" height="4.5" rx="2" fill="currentColor" />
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
      {kind === "pebble" ? <circle cx="0" cy="0" r="6" fill="currentColor" /> : null}
      {kind === "page" ? <rect x="-7" y="-8" width="14" height="16" rx="2" fill="currentColor" /> : null}
      {kind === "cup" ? (
        <>
          <rect x="-6" y="-4" width="12" height="10" rx="2" fill="currentColor" />
          <path d="M6 -1h3a4 4 0 0 1 0 8h-3" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </>
      ) : null}
      {kind === "leaf" ? (
        <>
          <circle cx="0" cy="2" r="6" fill="currentColor" />
          <path d="M0 8v8" stroke="currentColor" strokeWidth="1.6" />
        </>
      ) : null}
    </g>
  );
}
