import { cn } from "@/lib/cn";
import { DENSITY_COPY, formatDensityBreakdown, type DensityBreakdown } from "@/lib/grove/model";
import type { DensityLevel } from "@/lib/grove/types";
import { useMotion } from "./motion";
import { useId } from "react";

const BLOBS = [0, 1, 2, 3, 4, 5];

const MOOD: Record<DensityLevel, { cloth: string; shade: string; blob: string; hot: string }> = {
  calm: { cloth: "#d5efe8", shade: "#7ec8be", blob: "#0e7c72", hot: "#9ee7de" },
  light: { cloth: "#e7f6f1", shade: "#0e7c72", blob: "#0e7c72", hot: "#b7efe8" },
  busy: { cloth: "#f6d3ae", shade: "#c56a3a", blob: "#c56a3a", hot: "#e07a3d" },
  emergency: { cloth: "#e07a3d", shade: "#9a4318", blob: "#9a4318", hot: "#ffd7a8" },
};

export function DensityScene({
  level,
  breakdown,
  compact = false,
  className,
}: {
  level: DensityLevel;
  breakdown?: DensityBreakdown;
  compact?: boolean;
  className?: string;
}) {
  const copy = DENSITY_COPY[level];
  const summary = breakdown ? formatDensityBreakdown(breakdown) : null;
  return (
    <section
      className={cn("density-card rounded-3xl p-3 text-ink shadow-card", className)}
      data-level={level}
      aria-label={summary ? `${copy.title}. ${copy.hint} Next 7 days: ${summary}` : `${copy.title}. ${copy.hint}`}
    >
      <div className={cn(compact ? "h-16" : "h-24")}>
        <DensityRig level={level} />
      </div>
      <div className="mt-1 px-1">
        <p className={cn("font-display leading-tight text-ink", compact ? "text-lg" : "text-xl")}>{copy.title}</p>
        <p className={cn("mt-1 text-ink/80", compact ? "line-clamp-2 text-xs" : "text-sm")}>{copy.hint}</p>
        {summary ? (
          <div className="mt-2">
            <p className="text-[11px] uppercase tracking-wide text-mute">Next 7 days</p>
            <p className="mt-0.5 text-xs tabular-nums text-mute">{summary}</p>
          </div>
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
      data-level={level}
      aria-expanded={open}
      className="density-pulse inline-flex h-11 max-w-full items-center gap-2 rounded-full px-3 text-sm text-ink shadow-card"
    >
      <DensityRig level={level} mark className="size-6" />
      <span className="truncate">{open ? "Hide density" : copy.title}</span>
    </button>
  );
}

function DensityRig({ level, mark = false, className }: { level: DensityLevel; mark?: boolean; className?: string }) {
  const ref = useMotion<SVGSVGElement>();
  const uid = useId().replace(/:/g, "");
  const mood = MOOD[level];
  const panic = level === "emergency";
  const busy = level === "busy" || panic;
  const calm = level === "calm";
  return (
    <svg
      ref={ref}
      viewBox={mark ? "58 18 44 70" : "0 0 160 96"}
      className={cn("density-rig h-full w-full", className)}
      data-motion="density"
      data-level={level}
      data-lane={mark ? undefined : "1"}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-cloth`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={mood.cloth} />
          <stop offset="1" stopColor={mood.shade} />
        </linearGradient>
      </defs>
      {mark ? null : (
        <g aria-hidden>
          <path d="M44 90h72" stroke="#24302e" strokeOpacity="0.2" strokeWidth="2" strokeLinecap="round" />
          <path d="M44 86v8M116 86v8" stroke="#24302e" strokeOpacity="0.28" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}
      {mark
        ? null
        : BLOBS.map((index) => (
            <g key={index} data-blob="" className="blob" opacity="0">
              {panic && index % 2 === 0 ? (
                <path d="M0-7l5 12h-10z" fill={index % 4 === 0 ? mood.hot : mood.blob} />
              ) : (
                <ellipse cx="0" cy="0" rx={panic ? 8 : 6.5 - (index % 3)} ry={panic ? 6 : 5} fill={mood.blob} opacity={calm ? 0.45 : 0.9} />
              )}
            </g>
          ))}
      {!mark && panic ? (
        <g fill="none" stroke={mood.shade} strokeWidth="1.6" strokeLinecap="round" opacity="0.7">
          <path d="M46 34h12M44 44h10" />
          <path d="M104 30h14M108 40h10" />
        </g>
      ) : null}
      <g className="d-person">
        <ellipse cx="80" cy="88" rx={panic ? 22 : 14} ry="2.6" fill="#24302e" opacity="0.14" />
        <g className="d-leg d-leg-l">
          <path d={panic ? "M72 68c-10 6-12 14-6 18h8c2-6 2-12 4-18z" : "M74 70c-1 6 0 10 1 14 1 1 4 1 5-1 0-5 0-9 0-13z"} fill={mood.shade} />
        </g>
        <g className="d-leg d-leg-r">
          <path d={panic ? "M88 68c10 6 12 14 6 18h-8c-2-6-2-12-4-18z" : "M86 70c1 6 0 10-1 14-1 1-4 1-5-1 0-5 0-9 0-13z"} fill={mood.shade} />
        </g>
        <g className="d-arm d-arm-l">
          <path d={panic ? "M70 48c-10-6-16-2-14 6 2 6 8 6 10 2 4-6 6-8 4-8z" : "M70 50c-8 2-12 8-10 12 1 2 5 2 6 0 3-3 5-8 4-12z"} fill={`url(#${uid}-cloth)`} />
        </g>
        <g className="d-arm d-arm-r">
          <path d={panic ? "M90 48c10-6 16-2 14 6-2 6-8 6-10 2-4-6-6-8-4-8z" : "M90 50c8 2 12 8 10 12-1 2-5 2-6 0-3-3-5-8-4-12z"} fill={`url(#${uid}-cloth)`} />
        </g>
        <g className="d-body">
          <path
            d={busy ? "M66 46c0-6 6-12 14-12s14 6 14 12c3 10 2 18-2 26-4 6-8 8-12 8s-8-2-12-8c-4-8-5-16-2-26z" : "M68 50c0-8 5-12 12-12s12 4 12 12c1 10 1 16-1 24-3 5-6 7-11 7s-8-2-11-7c-2-8-2-14-1-24z"}
            fill={`url(#${uid}-cloth)`}
          />
          <path d="M74 52h12" stroke={panic ? "#fff6ef" : "#0e7c72"} strokeWidth={panic ? 2.4 : 1.6} strokeLinecap="round" />
        </g>
        <g className="d-head">
          <ellipse cx="80" cy="34" rx={panic ? 11 : 9} ry={panic ? 11 : 10} fill={calm ? "#f3e2d2" : "#e7d3c0"} />
          <path d={calm ? "M73 28c2-4 12-4 14 0" : "M72 28c2-8 14-8 16 0"} fill={panic ? "#9a4318" : "#3e4c49"} />
          {busy ? <path d="M74 31c2-2 4-2 6 0M86 31c-2-2-4-2-6 0" fill="none" stroke="#1a2b28" strokeWidth="1.1" strokeLinecap="round" /> : null}
          <ellipse cx="77" cy={panic ? 35 : 37} rx={panic ? 1.7 : calm ? 1.15 : 1.15} ry={panic ? 2.2 : calm ? 0.85 : 1.5} fill="#1a2b28" />
          <ellipse cx="83" cy={panic ? 35 : 37} rx={panic ? 1.7 : calm ? 1.15 : 1.15} ry={panic ? 2.2 : calm ? 0.85 : 1.5} fill="#1a2b28" />
          {calm ? <path d="M76 41c2 2 6 2 8 0" fill="none" stroke="#1a2b28" strokeWidth="1" strokeLinecap="round" /> : null}
          {panic ? <path d="M76 42h8" stroke="#9a4318" strokeWidth="1.4" strokeLinecap="round" /> : null}
          {panic ? <path d="M90 26c1 4-2 6-3 3" fill="#7ec8c2" /> : null}
        </g>
      </g>
    </svg>
  );
}
