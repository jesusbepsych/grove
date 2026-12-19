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
  stageFor,
} from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Bot, FigurePose } from "@/lib/grove/types";

export const Route = createFileRoute("/bots")({ component: BotsPage });

function BotsPage() {
  const now = useNow();
  const roster = useGrove((state) => state.bots);
  const bots = useMemo(() => roster.filter((bot) => !bot.discontinued), [roster]);
  const [connect, setConnect] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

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
        <ul className="mt-6 grid grid-cols-2 items-start gap-3">
          {bots.map((bot) => (
            <RosterCard
              key={bot.id}
              bot={bot}
              now={now}
              open={!collapsed[bot.id]}
              onToggle={() => setCollapsed((current) => ({ ...current, [bot.id]: !current[bot.id] }))}
            />
          ))}
        </ul>
      ) : (
        <div className="mt-6 h-40 rounded-3xl bg-paper shadow-card" />
      )}
      {connect ? <ConnectDialog onClose={() => setConnect(false)} /> : null}
    </Shell>
  );
}

function RosterCard({
  bot,
  now,
  open,
  onToggle,
}: {
  bot: Bot;
  now: Date;
  open: boolean;
  onToggle: () => void;
}) {
  const stage = stageFor(bot.createdAt, now);
  const bond = bondFor(bot, now);
  const base = figurePose(bot, now);
  const { pose, present } = usePresentedPose(base);
  return (
    <li className="roster-card overflow-hidden rounded-3xl bg-paper shadow-card">
      <div className="flex flex-col items-center px-3 pt-4">
        <button
          type="button"
          onClick={present}
          className="rounded-3xl bg-cream px-3 py-2 transition-colors hover:bg-mist"
          aria-label={`${bot.name}, standing still`}
        >
          <Robot bot={bot} now={now} status={pose} className="h-36 w-28 sm:h-44 sm:w-32" />
        </button>
        <div className="mt-3 flex w-full items-center justify-between gap-2 pb-3">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              <span className="truncate font-display text-2xl leading-none">{bot.name}</span>
              {bot.placeholder ? (
                <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Placeholder</span>
              ) : null}
            </p>
            <p className="mt-1 truncate text-xs text-mute">{ROLE_BLURB[bot.role]}</p>
          </div>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="h-9 shrink-0 rounded-full px-3 text-xs text-teal-deep transition-colors hover:bg-mist"
          >
            {open ? "Collapse" : "Details"}
          </button>
        </div>
      </div>
      <div className="fold" data-open={open ? "true" : "false"}>
        <div className="fold-inner">
          <div className="space-y-3 border-t border-line/70 px-3 py-3">
            <dl className="grid grid-cols-3 gap-2 text-center">
              <Mini label="Stage" value={STAGE_LABEL[stage]} />
              <Mini label="Age" value={ageLabel(bot.createdAt, now)} />
              <Mini label="Bond" value={`${bond}`} />
            </dl>
            <div className="h-1.5 overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${bond}%` }} />
            </div>
            <div>
              <p className="text-xs font-medium text-mute">Schedule</p>
              <ul className="mt-1 space-y-1 text-sm">
                {bot.routines.map((routine) => (
                  <li key={routine.id}>
                    {routine.title} · {formatClock(routine.time)} ·{" "}
                    {routine.paused ? "Paused" : routine.enabled ? "On" : "Off"}
                  </li>
                ))}
              </ul>
            </div>
            {bot.placeholder ? (
              <p className="text-xs text-mute">Placeholder schedule. Confirming a change stays on this device.</p>
            ) : null}
            {bot.routines.map((routine) => (
              <RoutineEditor key={routine.id} botId={bot.id} botName={bot.name} routine={routine} />
            ))}
            <Retire botId={bot.id} name={bot.name} baby={stage === "baby"} />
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
