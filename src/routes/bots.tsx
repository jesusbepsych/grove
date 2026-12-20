import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Retire, RoutineEditor } from "@/components/grove/bot-panel";
import { ConnectDialog } from "@/components/grove/connect-dialog";
import { useNow } from "@/components/grove/clock";
import { Robot } from "@/components/grove/robot";
import { Shell } from "@/components/grove/shell";
import { Button } from "@/components/grove/ui";
import {
  ROLE_BLURB,
  STAGE_LABEL,
  ageLabel,
  bondFor,
  figurePose,
  formatClock,
  nextRunLabel,
  sampleRunCount,
  sampleTimerLabel,
  stageFor,
  statusFor,
  withSampleBots,
} from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Bot, FigurePose } from "@/lib/grove/types";

export const Route = createFileRoute("/bots")({ component: BotsPage });

function BotsPage() {
  const now = useNow();
  const roster = useGrove((state) => state.bots);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const bots = useMemo(
    () => withSampleBots(roster, showSampleRunning, now).filter((bot) => !bot.discontinued),
    [roster, showSampleRunning, now],
  );
  const [connect, setConnect] = useState(false);

  return (
    <Shell>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-4xl">Roster</h1>
          <p className="mt-1 max-w-lg text-sm text-mute">
            Companions you have connected. Age moves them through stages. Bond grows from time, routines, and visits.
          </p>
        </div>
        <Button onClick={() => setConnect(true)}>Connect bot</Button>
      </div>
      {now ? (
        <>
          <ul className="mt-6 flex flex-col gap-3 sm:hidden">
            {bots.map((bot) => (
              <RosterCard key={bot.id} bot={bot} now={now} />
            ))}
          </ul>
          <div className="mt-6 hidden items-start gap-3 sm:flex">
            {[0, 1].map((column) => (
              <ul key={column} className="flex min-w-0 flex-1 flex-col gap-3">
                {bots
                  .filter((_, index) => index % 2 === column)
                  .map((bot) => (
                    <RosterCard key={bot.id} bot={bot} now={now} />
                  ))}
              </ul>
            ))}
          </div>
        </>
      ) : (
        <div className="mt-6 h-40 rounded-3xl bg-paper shadow-card" />
      )}
      {connect ? <ConnectDialog onClose={() => setConnect(false)} /> : null}
    </Shell>
  );
}

const POSE_LABEL: Record<FigurePose, string> = {
  idle: "standing",
  working: "working",
  sleeping: "resting",
  preparing: "stretching",
};

function RosterCard({ bot, now }: { bot: Bot; now: Date }) {
  const stage = stageFor(bot.createdAt, now);
  const bond = bondFor(bot, now);
  const base = figurePose(bot, now);
  const { pose, present } = usePresentedPose(base);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const showSampleCounts = useGrove((state) => state.showSampleCounts);
  const showSampleTimers = useGrove((state) => state.showSampleTimers);
  const countdown =
    bot.sample && statusFor(bot, now) === "working"
      ? "Now"
      : showSampleTimers
        ? sampleTimerLabel(bot, now)
        : nextRunLabel(bot, now);
  const runs = showSampleCounts ? sampleRunCount(bot) : (bot.routinesCompleted ?? 0);
  return (
    <li className="roster-card relative overflow-hidden rounded-3xl bg-paper shadow-card">
      <p
        className="absolute top-3 left-3 z-10 rounded-full bg-cream px-2.5 py-1 text-[11px] font-medium text-teal-deep tabular-nums ring-1 ring-teal/40"
        aria-label={
          showSampleTimers
            ? `Sample next run ${countdown}`
            : countdown === "—"
              ? "No routine scheduled"
              : `Next run ${countdown}`
        }
      >
        {countdown}
      </p>
      <p
        className="absolute top-3 right-3 z-10 min-w-6 rounded-full bg-cream px-2.5 py-1 text-center text-[11px] font-medium text-teal-deep tabular-nums ring-1 ring-teal/40"
        aria-label={showSampleCounts ? `Sample runs ${runs}` : `${runs} routines completed`}
      >
        {runs}
      </p>
      <div className="flex flex-col items-center px-3 pt-4 pb-4">
        <button
          type="button"
          onClick={present}
          className="relative h-44 w-full overflow-hidden rounded-3xl transition-colors duration-300 hover:bg-mist/70"
          aria-label={`${bot.name}, ${POSE_LABEL[pose]}`}
        >
          <Robot bot={bot} now={now} status={pose} room className="absolute inset-0 h-full w-full" />
        </button>
        <div className="mt-3 w-full">
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-display text-2xl leading-none">{bot.name}</span>
            {bot.placeholder ? (
              <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Placeholder</span>
            ) : null}
            {bot.sample ? (
              <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Sample</span>
            ) : null}
          </p>
          <p className="mt-1 text-sm text-mute">{ROLE_BLURB[bot.role]}</p>
        </div>
        <dl className="mt-3 grid w-full grid-cols-3 gap-2 text-center">
          <Mini label="Stage" value={STAGE_LABEL[stage]} />
          <Mini label="Age" value={ageLabel(bot.createdAt, now)} />
          <Mini label="Bond" value={`${bond}`} />
        </dl>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mist">
          <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${bond}%` }} />
        </div>
        <p className="mt-2 w-full text-xs text-teal-deep">Status: {POSE_LABEL[base]}</p>
        <button
          type="button"
          onClick={() => setScheduleOpen((open) => !open)}
          aria-expanded={scheduleOpen}
          className="mt-3 h-9 self-start rounded-full px-3 text-xs text-teal-deep transition-colors hover:bg-mist"
        >
          {scheduleOpen ? "Hide schedule" : "Schedule"}
        </button>
      </div>
      <div className="fold" data-open={scheduleOpen ? "true" : "false"} inert={scheduleOpen ? undefined : true}>
        <div className="fold-inner">
          <div className="space-y-3 border-t border-line/70 px-3 py-3">
            <ul className="space-y-1 text-sm">
              {bot.routines.map((routine) => (
                <li key={routine.id}>
                  {routine.title} · {formatClock(routine.time)} · {routine.paused ? "Paused" : routine.enabled ? "On" : "Off"}
                </li>
              ))}
            </ul>
            {bot.placeholder ? (
              <p className="text-xs text-mute">Placeholder schedule. Confirming a change stays on this device.</p>
            ) : null}
            {bot.sample ? (
              <p className="text-xs text-mute">Sample only. Sol is not a connected bot. The routine is running so the working pose is visible.</p>
            ) : (
              bot.routines.map((routine) => (
                <RoutineEditor key={routine.id} botId={bot.id} botName={bot.name} routine={routine} />
              ))
            )}
            {bot.sample ? null : <Retire botId={bot.id} name={bot.name} baby={stage === "baby"} />}
          </div>
        </div>
      </div>
    </li>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-cream px-1 py-2">
      <dt className="text-[10px] text-mute">{label}</dt>
      <dd className="mt-1 font-display text-sm leading-none tabular-nums">{value}</dd>
    </div>
  );
}

function usePresentedPose(base: FigurePose) {
  const [until, setUntil] = useState(0);
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (until <= Date.now()) return;
    const delay = until - Date.now();
    const id = window.setTimeout(() => setNowTick(Date.now()), delay);
    return () => window.clearTimeout(id);
  }, [until]);
  const presenting = until > nowTick;
  return {
    pose: presenting ? ("idle" as const) : base,
    present: () => {
      const next = Date.now() + 15_000;
      setUntil(next);
      setNowTick(Date.now());
    },
  };
}
