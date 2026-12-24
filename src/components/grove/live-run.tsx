import { Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { liveRunQuestLabel, type BotLiveStatusView } from "@/lib/grove/live-status";
import { useBotLiveStatus } from "@/lib/grove/use-bot-live-status";
import { cn } from "@/lib/cn";

export function LiveRunBeacon({ className }: { className?: string }) {
  return <span className={cn("live-run-beacon", className)} aria-hidden="true" data-live-beacon="" />;
}

export function LiveRunQuestTag({
  status,
  nowMs,
}: {
  status: BotLiveStatusView;
  nowMs: number;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-mist px-2 py-0.5 text-[10px] font-medium text-teal-deep"
      data-live-quest=""
      initial={reduce ? false : { opacity: 0, y: 4, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 28 }}
    >
      <LiveRunBeacon />
      <span className="truncate">{liveRunQuestLabel(status, nowMs)}</span>
    </motion.span>
  );
}

export function DispatchArrivedBadge() {
  const reduce = useReducedMotion();
  return (
    <motion.span
      className="dispatch-arrived-badge inline-flex items-center rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay"
      data-dispatch-arrived=""
      initial={reduce ? false : { opacity: 0, scale: 0.86 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 24 }}
    >
      Dispatch arrived
    </motion.span>
  );
}

export function HomeLiveRunChip() {
  const feed = useBotLiveStatus();
  if (!feed.chipLabel || feed.running.length === 0) return null;
  const single = feed.running.length === 1 ? feed.running[0] : null;
  return (
    <Link
      to="/bots"
      search={single ? { bot: single.botId, dispatch: true } : {}}
      className="live-run-chip inline-flex h-9 w-fit max-w-full items-center gap-2 rounded-full bg-mist px-3 text-xs font-medium text-teal-deep"
      data-live-run-chip=""
    >
      <LiveRunBeacon />
      <span className="truncate">{feed.chipLabel}</span>
    </Link>
  );
}
