import { cn } from "@/lib/cn";
import { DENSITY_COPY } from "@/lib/grove/model";
import type { DensityLevel } from "@/lib/grove/types";
import { useMotion } from "./motion";
import { useId } from "react";

const BLOBS = [0, 1, 2, 3, 4, 5];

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
  return (
    <section
      className={cn("density-card rounded-3xl p-3 text-ink shadow-card", className)}
      data-level={level}
      aria-label={`${copy.title}. ${copy.hint}`}
    >
      <div className={cn(compact ? "h-16" : "h-24")}>
        <DensityRig level={level} />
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
      <DensityRig level={level} mark className="size-6" />
      <span className="truncate">{open ? "Hide density" : copy.title}</span>
    </button>
  );
}

function DensityRig({ level, mark = false, className }: { level: DensityLevel; mark?: boolean; className?: string }) {
  const ref = useMotion<SVGSVGElement>();
  const uid = useId().replace(/:/g, "");
  return (
    <svg
      ref={ref}
      viewBox={mark ? "58 18 44 70" : "0 0 160 96"}
      className={cn("density-rig h-full w-full", className)}
      data-motion="density"
      data-level={level}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-cloth`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7f1e6" />
          <stop offset="1" stopColor="#d9cbb8" />
        </linearGradient>
      </defs>
      {mark
        ? null
        : BLOBS.map((index) => (
            <g key={index} data-blob="" className="blob" opacity="0">
              <ellipse cx="0" cy="0" rx={7 - (index % 3)} ry={5.5 - (index % 2)} fill="currentColor" />
            </g>
          ))}
      <g className="d-person">
        <ellipse className="d-shadow" cx="80" cy="88" rx="16" ry="2.4" fill="#24302e" opacity="0.12" />
        <g className="d-leg d-leg-l">
          <path d="M74 70c-1 6 0 10 1 14 1 1 4 1 5-1 0-5 0-9 0-13z" fill="#c9bba8" />
        </g>
        <g className="d-leg d-leg-r">
          <path d="M86 70c1 6 0 10-1 14-1 1-4 1-5-1 0-5 0-9 0-13z" fill="#c9bba8" />
        </g>
        <g className="d-arm d-arm-l">
          <path d="M70 50c-8 2-12 8-10 12 1 2 5 2 6 0 3-3 5-8 4-12z" fill={`url(#${uid}-cloth)`} />
        </g>
        <g className="d-arm d-arm-r">
          <path d="M90 50c8 2 12 8 10 12-1 2-5 2-6 0-3-3-5-8-4-12z" fill={`url(#${uid}-cloth)`} />
        </g>
        <g className="d-body">
          <path d="M68 48c0-6 5-10 12-10s12 4 12 10c2 10 2 18-1 26-3 5-6 7-11 7s-8-2-11-7c-3-8-3-16-1-26z" fill={`url(#${uid}-cloth)`} />
          <path d="M74 50h12" stroke="#1f7a74" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <g className="d-head">
          <ellipse cx="80" cy="36" rx="9" ry="10" fill="#e7d3c0" />
          <path d="M72 30c2-8 14-8 16 0" fill="#3e4c49" />
          <ellipse cx="77" cy="37" rx="1.1" ry="1.5" fill="#24302e" />
          <ellipse cx="83" cy="37" rx="1.1" ry="1.5" fill="#24302e" />
        </g>
      </g>
    </svg>
  );
}
