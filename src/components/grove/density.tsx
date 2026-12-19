import { cn } from "@/lib/cn";
import { DENSITY_COPY } from "@/lib/grove/model";
import type { DensityLevel } from "@/lib/grove/types";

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
      <div className={cn("overflow-hidden rounded-2xl bg-cream", compact ? "h-16" : "h-24")}>
        <img
          src={`${import.meta.env.BASE_URL}figures/density/${level}.jpg`}
          alt=""
          className="density-scene density-figure h-full w-full object-cover object-[center_35%]"
          draggable={false}
        />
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
      <img
        src={`${import.meta.env.BASE_URL}figures/density/${level}.jpg`}
        alt=""
        className="size-6 shrink-0 rounded-full object-cover object-[center_30%]"
        draggable={false}
      />
      <span className="truncate">{open ? "Hide density" : copy.title}</span>
    </button>
  );
}
