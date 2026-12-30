import { cn } from "@/lib/cn";

export type ProjectStageIconName =
  | "Idea"
  | "Research"
  | "Setup"
  | "Building"
  | "Launched"
  | "Growing"
  | "Operating";

export type ProjectStageIconTone = "current" | "complete" | "future";

const TONE: Record<ProjectStageIconTone, { fill: string; ink: string; mute: string; wash: string }> = {
  current: { fill: "#0e7c72", ink: "#1a2b28", mute: "#c56a3a", wash: "#d7efe9" },
  complete: { fill: "#5aa89f", ink: "#3d524e", mute: "#c98968", wash: "#e7f4f1" },
  future: { fill: "none", ink: "#8a9a96", mute: "#8a9a96", wash: "none" },
};

function knownStage(stage: string): ProjectStageIconName | null {
  if (
    stage === "Idea" ||
    stage === "Research" ||
    stage === "Setup" ||
    stage === "Building" ||
    stage === "Launched" ||
    stage === "Growing" ||
    stage === "Operating"
  ) {
    return stage;
  }
  return null;
}

export function ProjectStageIcon({
  stage,
  tone,
  size = 24,
  className,
}: {
  stage: string;
  tone: ProjectStageIconTone;
  size?: 24 | 40;
  className?: string;
}) {
  const name = knownStage(stage);
  const colors = TONE[tone];
  const stroke = tone === "future" ? 1.6 : 1.8;
  return (
    <svg
      viewBox="0 0 40 40"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      aria-hidden="true"
      data-project-stage-icon={name ?? stage}
      data-tone={tone}
    >
      <circle cx="20" cy="20" r="18.2" fill={colors.wash} stroke={colors.ink} strokeWidth={stroke} />
      {name === "Idea" ? <IdeaMark colors={colors} stroke={stroke} /> : null}
      {name === "Research" ? <ResearchMark colors={colors} stroke={stroke} /> : null}
      {name === "Setup" ? <SetupMark colors={colors} stroke={stroke} /> : null}
      {name === "Building" ? <BuildingMark colors={colors} stroke={stroke} /> : null}
      {name === "Launched" ? <LaunchedMark colors={colors} stroke={stroke} /> : null}
      {name === "Growing" ? <GrowingMark colors={colors} stroke={stroke} /> : null}
      {name === "Operating" ? <OperatingMark colors={colors} stroke={stroke} /> : null}
      {!name ? (
        <text x="20" y="24" textAnchor="middle" fontSize="11" fill={colors.ink}>
          {stage.slice(0, 1)}
        </text>
      ) : null}
    </svg>
  );
}

function IdeaMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 27.5c-3.4-2.2-5.4-4.8-5.4-8 0-3.2 2.4-5.6 5.4-5.6s5.4 2.4 5.4 5.6c0 3.2-2 5.8-5.4 8Z" fill={colors.fill} />
      <path d="M20 13.2v-2.4M15.2 15.1l-1.8-1.6M24.8 15.1l1.8-1.6" />
      <path d="M17.6 28.8h4.8" />
    </g>
  );
}

function ResearchMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d="M11.2 26.2c2.4-6.8 5.2-10.4 8.8-10.4s6.4 3.6 8.8 10.4" fill={colors.wash === "none" ? "none" : "#f6e7d4"} />
      <path d="M14.4 22.4h11.2M16.6 18.8h6.8" />
      <circle cx="18.6" cy="17.4" r="4.1" fill={colors.fill} />
      <path d="M21.6 20.4 26.4 25.4" />
    </g>
  );
}

function SetupMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="15.2" cy="16.4" r="3.3" fill={colors.mute} />
      <path d="M17.8 18.4 24.8 25.6M22.2 23.1l2.2-2.1M20.4 24.8l1.8-1.7" />
      <path d="M27.4 27.2V14.4" />
      <path d="M27.4 15.2h-5.2l1.5 2.1-1.5 2.1h5.2" fill={colors.fill} />
    </g>
  );
}

function BuildingMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinejoin="round">
      <rect x="11.4" y="23.2" width="7.2" height="5.4" rx="0.8" fill={colors.fill} />
      <rect x="19.4" y="23.2" width="7.2" height="5.4" rx="0.8" fill={colors.fill} />
      <rect x="15.4" y="17.2" width="7.2" height="5.4" rx="0.8" fill={colors.mute} />
      <rect x="15.4" y="11.2" width="7.2" height="5.4" rx="0.8" fill={colors.wash === "none" ? "none" : "#f6e7d4"} />
    </g>
  );
}

function LaunchedMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d="M13.2 26.8 26.8 13.4c.2 4.8-1.4 8.4-5.2 11.2-2.2 1.6-5.2 2.2-8.4 2.2Z" fill={colors.fill} />
      <path d="M13.2 26.8c1.8-1.2 3.2-3.2 3.8-5.4" />
    </g>
  );
}

function GrowingMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 28.2V18.4" />
      <path d="M20 20.6c-4.4-.2-6.6-2.8-6.8-6.4 4.2.2 6.6 2.4 6.8 6.4Z" fill={colors.fill} />
      <path d="M20 18.8c4.2-.4 6.6-2.8 7-6.6-4.2.4-6.6 2.6-7 6.6Z" fill={colors.mute} />
    </g>
  );
}

function OperatingMark({ colors, stroke }: { colors: (typeof TONE)[ProjectStageIconTone]; stroke: number }) {
  return (
    <g fill="none" stroke={colors.ink} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="20" cy="20" r="4.2" fill={colors.fill} />
      <path d="M20 11.4v2.2M20 26.4v2.2M11.4 20h2.2M26.4 20h2.2M14 14l1.6 1.6M24.4 24.4 26 26M26 14l-1.6 1.6M15.6 24.4 14 26" />
    </g>
  );
}
