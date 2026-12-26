import { createFileRoute } from "@tanstack/react-router";
import { Clock, Heart, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { BotDescriptor } from "@/components/grove/bot-descriptor";
import { Retire, RoutineEditor } from "@/components/grove/bot-panel";
import { ConnectDialog } from "@/components/grove/connect-dialog";
import { DispatchCodex, DispatchUnreadPip } from "@/components/grove/dispatch-log";
import { useNow } from "@/components/grove/clock";
import { Robot } from "@/components/grove/robot";
import { Shell } from "@/components/grove/shell";
import { Button } from "@/components/grove/ui";
import {
  STAGE_LABEL,
  ageLabel,
  bondFor,
  figurePose,
  botIsManualActive,
  nextRunLabel,
  rosterNextStatus,
  sampleRunCount,
  sampleTimerLabel,
  stageFor,
  statusFor,
  withSampleBots,
} from "@/lib/grove/model";
import {
  filterRoster,
  rosterColumnCount,
  rosterGridPlacement,
  activityBadgeCount,
  isRosterSortKey,
  readRosterSort,
  rosterRoutineCount,
  runsBadgeAriaLabel,
  runsBadgeCount,
  runsBadgeUnit,
  sessionsBadgeAriaLabel,
  sessionsBadgeUnit,
  sortRoster,
  timerBadgeText,
  writeRosterSort,
  type RosterSortKey,
} from "@/lib/grove/roster-grid";
import { cn } from "@/lib/cn";
import { useGrove } from "@/lib/grove/store";
import type { Bot, FigurePose } from "@/lib/grove/types";
import { poseWithLiveRun, type BotLiveStatusView } from "@/lib/grove/live-status";
import { useBotDispatches } from "@/lib/grove/use-bot-dispatches";
import { useBotLiveStatus } from "@/lib/grove/use-bot-live-status";
import { DispatchArrivedBadge, LiveRunQuestTag } from "@/components/grove/live-run";
import { MarketRowLink } from "@/components/grove/market-row";
import { resolveBotCharacter } from "@/lib/grove/bot-characters";

type BotsSearch = {
  bot?: string;
  dispatch?: boolean;
};

export const Route = createFileRoute("/bots")({
  validateSearch: (search: Record<string, unknown>): BotsSearch => ({
    bot: typeof search.bot === "string" && search.bot.trim() ? search.bot.trim() : undefined,
    dispatch:
      search.dispatch === true || search.dispatch === "true" || search.dispatch === "1" || search.dispatch === 1
        ? true
        : undefined,
  }),
  component: BotsPage,
});

function BotsPage() {
  const now = useNow();
  const { bot: focusBotId, dispatch: openDispatch } = Route.useSearch();
  const live = useBotLiveStatus();
  const roster = useGrove((state) => state.bots);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const showSampleCounts = useGrove((state) => state.showSampleCounts);
  const botsSource = useGrove((state) => state.botsSource);
  const bots = useMemo(
    () => withSampleBots(roster, showSampleRunning && botsSource !== "live", now).filter((bot) => !bot.discontinued),
    [roster, showSampleRunning, botsSource, now],
  );
  const [connect, setConnect] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<RosterSortKey>("name");
  const reduceMotion = useReducedMotion();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [dispatchBotId, setDispatchBotId] = useState<string | null>(null);
  const dispatches = useBotDispatches(dispatchBotId);
  const columns = useRosterColumns();
  const visible = useMemo(() => {
    if (!now) return [];
    return sortRoster(filterRoster(bots, query), sort, now, showSampleCounts);
  }, [bots, query, sort, now, showSampleCounts]);
  const expandedIndex = expandedId ? visible.findIndex((bot) => bot.id === expandedId) : -1;
  const placements = rosterGridPlacement(visible.length, expandedIndex >= 0 ? expandedIndex : null, columns);

  useEffect(() => {
    setSort(readRosterSort());
  }, []);

  useEffect(() => {
    if (focusBotId && visible.some((bot) => bot.id === focusBotId) && !openDispatch) setExpandedId(focusBotId);
  }, [focusBotId, openDispatch, visible]);

  useEffect(() => {
    if (openDispatch && focusBotId && bots.some((bot) => bot.id === focusBotId)) setDispatchBotId(focusBotId);
  }, [openDispatch, focusBotId, bots]);

  useEffect(() => {
    if (expandedId && !visible.some((bot) => bot.id === expandedId)) setExpandedId(null);
  }, [expandedId, visible]);

  useEffect(() => {
    if (dispatchBotId && !bots.some((bot) => bot.id === dispatchBotId)) setDispatchBotId(null);
  }, [dispatchBotId, bots]);

  const dispatchBot = dispatchBotId ? (bots.find((bot) => bot.id === dispatchBotId) ?? null) : null;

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
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="block min-w-0 flex-1">
          <span className="sr-only">Search roster</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search roster"
            className="h-11 w-full rounded-xl border border-line bg-paper px-3 text-sm text-ink outline-none focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal/30"
            data-roster-search=""
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-mute">
          Sort
          <select
            value={sort}
            onChange={(event) => {
              const next = event.target.value;
              if (!isRosterSortKey(next)) return;
              setSort(next);
              writeRosterSort(next);
            }}
            className="h-11 rounded-xl border border-line bg-paper px-3 text-sm text-ink outline-none focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal/30"
            data-roster-sort=""
          >
            <option value="stage">Stage</option>
            <option value="next-run">Next run</option>
            <option value="name">Name</option>
            <option value="runs">Runs completed</option>
          </select>
        </label>
      </div>
      {now ? (
        <motion.ul
          className="roster-grid mt-6"
          data-roster-grid=""
          data-columns={columns}
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          layout={!reduceMotion}
        >
          {visible.map((bot, index) => (
            <RosterCard
              key={bot.id}
              bot={bot}
              now={now}
              expanded={expandedId === bot.id}
              unreadDispatches={dispatches.feed.unreadByBotId[bot.id] ?? 0}
              liveStatus={live.byBotId[bot.id]}
              liveNowMs={live.nowMs}
              arrived={Boolean(live.arrivedBotIds[bot.id])}
              placement={placements[index]!}
              onToggleSchedule={() => setExpandedId((current) => (current === bot.id ? null : bot.id))}
              onOpenDispatch={() => setDispatchBotId(bot.id)}
            />
          ))}
        </motion.ul>
      ) : (
        <div className="mt-6 h-40 rounded-3xl bg-paper shadow-card" />
      )}
      {visible.length === 0 && now ? <p className="mt-4 text-sm text-mute">No bots match that search.</p> : null}
      {dispatchBot && now ? (
        <DispatchCodex
          bots={bots}
          bot={dispatchBot}
          now={now}
          feed={dispatches.feed}
          status={dispatches.status}
          error={dispatches.error}
          markRead={dispatches.markRead}
          liveByBotId={live.byBotId}
          liveNowMs={live.nowMs}
          arrivedBotIds={live.arrivedBotIds}
          onSelectBot={setDispatchBotId}
          onClose={() => setDispatchBotId(null)}
        />
      ) : null}
      {connect ? <ConnectDialog onClose={() => setConnect(false)} /> : null}
    </Shell>
  );
}

function RosterCard({
  bot,
  now,
  expanded,
  unreadDispatches,
  liveStatus,
  liveNowMs,
  arrived,
  placement,
  onToggleSchedule,
  onOpenDispatch,
}: {
  bot: Bot;
  now: Date;
  expanded: boolean;
  unreadDispatches: number;
  liveStatus?: BotLiveStatusView;
  liveNowMs: number;
  arrived: boolean;
  placement: { row: number; column: number; columnSpan: number };
  onToggleSchedule: () => void;
  onOpenDispatch: () => void;
}) {
  const stage = stageFor(bot.createdAt, now);
  const bond = bondFor(bot, now);
  const liveRunning = liveStatus?.status === "running";
  const base = poseWithLiveRun(figurePose(bot, now), liveRunning);
  const { pose, present } = usePresentedPose(base, liveRunning);
  const cardRef = useRef<HTMLLIElement>(null);
  const [pinnedHeight, setPinnedHeight] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();
  const showSampleCounts = useGrove((state) => state.showSampleCounts);
  const showSampleTimers = useGrove((state) => state.showSampleTimers);
  const live = bot.live === true;
  const countdown =
    bot.sample && statusFor(bot, now) === "working"
      ? "Now"
      : !live && showSampleTimers
        ? sampleTimerLabel(bot, now)
        : nextRunLabel(bot, now);
  const nextIn = timerBadgeText(countdown);
  const manualOnly = live && botIsManualActive(bot);
  const runs = runsBadgeCount(!live && showSampleCounts ? sampleRunCount(bot) : activityBadgeCount(bot));
  const routineCount = rosterRoutineCount(bot);

  useEffect(() => {
    if (!expanded) {
      setPinnedHeight(null);
      return;
    }
    cardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [expanded]);

  const toggleSchedule = () => {
    if (!expanded && cardRef.current) {
      setPinnedHeight(cardRef.current.getBoundingClientRect().height);
    } else {
      setPinnedHeight(null);
    }
    onToggleSchedule();
  };

  const expandedStyle =
    expanded && pinnedHeight != null
      ? {
          height: `${pinnedHeight}px`,
          overflow: "hidden" as const,
          display: "flex",
          flexDirection: "column" as const,
        }
      : undefined;

  return (
    <motion.li
      ref={cardRef}
      className={cn(
        "roster-card relative rounded-3xl border border-line bg-paper shadow-card",
        liveRunning && "live-run-card",
        arrived && "dispatch-arrived-card",
      )}
      data-roster-card={bot.id}
      data-live-running={liveRunning ? "true" : "false"}
      data-dispatch-arrived={arrived ? "true" : "false"}
      data-expanded={expanded ? "true" : "false"}
      data-row={placement.row}
      data-column={placement.column}
      layout={!reduceMotion}
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }}
      style={{
        gridColumn: `${placement.column} / span 1`,
        gridRow: placement.row,
        scrollMarginTop: 12,
        ...expandedStyle,
      }}
    >
      <p
        className="absolute top-3 left-3 z-10 inline-flex items-center gap-1 rounded-full bg-cream px-2.5 py-1 text-[11px] font-medium text-teal-deep tabular-nums ring-1 ring-teal/40"
        aria-label={
          showSampleTimers
            ? `Sample next run ${countdown}`
            : countdown === "Manual"
              ? "Manual bot"
              : countdown === "—"
                ? "No routine scheduled"
                : `Next run ${countdown}`
        }
        data-timer-badge=""
      >
        <Clock className="size-3" aria-hidden="true" data-clock-glyph="badge" />
        <span>{nextIn}</span>
      </p>
      <p
        className="absolute top-3 right-3 z-10 inline-flex min-w-6 items-center justify-center gap-1 rounded-full bg-cream px-2.5 py-1 text-center text-[11px] font-medium text-teal-deep tabular-nums ring-1 ring-teal/40"
        aria-label={manualOnly ? sessionsBadgeAriaLabel(runs) : runsBadgeAriaLabel(runs)}
        data-runs-badge=""
        data-activity-kind={manualOnly ? "sessions" : "runs"}
      >
        <Heart className="size-3" aria-hidden="true" data-bond-glyph="" />
        <span data-runs-count="">{runs}</span>
        <span className="font-normal text-mute" data-runs-unit="">
          {manualOnly ? sessionsBadgeUnit(runs) : runsBadgeUnit(runs)}
        </span>
      </p>
      {expanded ? null : <DispatchUnreadPip count={unreadDispatches} onOpen={onOpenDispatch} />}
      {expanded ? (
        <>
          <div className="shrink-0 px-3 pt-10 pb-2" data-pinned-header="">
            <div className="flex items-center gap-3">
              <div className="size-14 shrink-0 overflow-visible rounded-2xl bg-mist/60" data-portrait="56">
                <Robot bot={bot} now={now} status={pose} roam="portrait" className="h-14 w-14" />
              </div>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onOpenDispatch}
                    className="font-display text-2xl leading-none text-left"
                    data-dispatch-bot=""
                  >
                    {bot.name}
                  </button>
                  {bot.placeholder ? (
                    <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Placeholder</span>
                  ) : null}
                  {bot.sample ? (
                    <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Sample</span>
                  ) : null}
                  {bot.pending ? (
                    <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Pending</span>
                  ) : null}
                  {bot.routines.length > 0 && bot.routines.every((routine) => routine.paused) ? (
                    <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Paused</span>
                  ) : null}
                  {botIsManualActive(bot) ? (
                    <span className="rounded-full bg-mist px-2 py-0.5 text-[10px] font-medium text-teal-deep">Manual</span>
                  ) : null}
                  {liveRunning && liveStatus ? <LiveRunQuestTag status={liveStatus} nowMs={liveNowMs} /> : null}
                  <DispatchUnreadPip count={unreadDispatches} onOpen={onOpenDispatch} inline />
                  {arrived ? <DispatchArrivedBadge /> : null}
                </p>
                <BotDescriptor bot={bot} />
              </div>
            </div>
            <RosterStats stage={STAGE_LABEL[stage]} age={ageLabel(bot.createdAt, now)} routines={routineCount} />
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${bond}%` }} />
            </div>
            <div className="mt-2 flex items-center justify-between gap-2" data-next-row="">
              <p className="min-w-0 truncate text-xs text-teal-deep" data-roster-status="">
                {rosterNextStatus(bot, now)}
              </p>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenDispatch}
                  className="h-9 rounded-full px-3 text-xs text-teal-deep transition-colors hover:bg-mist"
                  data-dispatch-toggle=""
                >
                  Dispatch log
                </button>
                {resolveBotCharacter({ name: bot.name, id: bot.id, grokId: bot.grokId }).id === "ledger" ? (
                  <MarketRowLink className="inline-flex h-9 items-center rounded-full px-3 text-xs text-teal-deep hover:bg-mist" />
                ) : null}
                <button
                  type="button"
                  onClick={toggleSchedule}
                  aria-expanded={expanded}
                  aria-label="Hide schedule"
                  title="Hide schedule"
                  className="inline-flex size-8 min-h-8 min-w-8 items-center justify-center rounded-full text-[#dc2626] transition-colors hover:bg-red-50"
                  data-schedule-toggle=""
                  data-hide-schedule=""
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
          <div
            className="roster-schedule-scroll px-3 pb-3"
            data-schedule-surface=""
            data-schedule-scroll=""
            style={{ flex: 1, minHeight: 0, overflowY: "auto" }}
          >
            <div className="space-y-3 border-t border-line/70 pt-3">
              {bot.placeholder ? (
                <p className="text-xs text-mute">Placeholder schedule. Confirming a change stays on this device.</p>
              ) : null}
              {bot.sample ? (
                <p className="text-xs text-mute">Sample only. Sol is not a connected bot. The routine is running so the working pose is visible.</p>
              ) : (
                bot.routines.map((routine) => (
                  <RoutineEditor key={routine.id} botId={bot.id} botName={bot.name} routine={routine} live={bot.live === true} />
                ))
              )}
              {bot.sample || bot.live ? null : <Retire botId={bot.id} name={bot.name} baby={stage === "baby"} />}
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="flex flex-col items-center px-3 pt-10 pb-4">
            <motion.button
              type="button"
              onClick={present}
              className="relative h-44 w-full overflow-hidden rounded-3xl transition-colors duration-300 hover:bg-mist/70"
              aria-label={`${bot.name}, ${pose}`}
              whileHover={reduceMotion ? undefined : { y: -1 }}
              whileTap={reduceMotion ? undefined : { scale: 0.992 }}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
            >
              <Robot bot={bot} now={now} status={pose} room className="absolute inset-0 h-full w-full" />
            </motion.button>
            <div className="mt-3 w-full">
              <p className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenDispatch}
                  className="font-display text-2xl leading-none text-left"
                  data-dispatch-bot=""
                >
                  {bot.name}
                </button>
                {bot.placeholder ? (
                  <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Placeholder</span>
                ) : null}
                {bot.sample ? (
                  <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Sample</span>
                ) : null}
                {bot.pending ? (
                  <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Pending</span>
                ) : null}
                {bot.live && bot.routines.length > 0 && bot.routines.every((routine) => routine.paused) ? (
                  <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">Paused</span>
                ) : null}
                {botIsManualActive(bot) ? (
                  <span className="rounded-full bg-mist px-2 py-0.5 text-[10px] font-medium text-teal-deep">Manual</span>
                ) : null}
                {liveRunning && liveStatus ? <LiveRunQuestTag status={liveStatus} nowMs={liveNowMs} /> : null}
                {arrived ? <DispatchArrivedBadge /> : null}
              </p>
              <BotDescriptor bot={bot} />
            </div>
          </div>
          <div className="px-3 pb-4">
            <RosterStats stage={STAGE_LABEL[stage]} age={ageLabel(bot.createdAt, now)} routines={routineCount} />
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-mist">
              <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${bond}%` }} />
            </div>
            <p className="mt-2 w-full text-xs text-teal-deep" data-roster-status="">
              {rosterNextStatus(bot, now)}
            </p>
            <div className="mt-3 flex flex-wrap gap-1">
              <button
                type="button"
                onClick={toggleSchedule}
                aria-expanded={expanded}
                className="h-9 rounded-full px-3 text-xs text-teal-deep transition-colors hover:bg-mist"
                data-schedule-toggle=""
              >
                Schedule
              </button>
              <button
                type="button"
                onClick={onOpenDispatch}
                className="h-9 rounded-full px-3 text-xs text-teal-deep transition-colors hover:bg-mist"
                data-dispatch-toggle=""
              >
                Dispatch log
              </button>
              {resolveBotCharacter({ name: bot.name, id: bot.id, grokId: bot.grokId }).id === "ledger" ? (
                <MarketRowLink className="inline-flex h-9 items-center rounded-full px-3 text-xs text-teal-deep hover:bg-mist" />
              ) : null}
            </div>
          </div>
        </>
      )}
    </motion.li>
  );
}

function RosterStats({ stage, age, routines }: { stage: string; age: string; routines: number }) {
  return (
    <dl
      className="mt-3 grid w-full gap-2 text-center"
      style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}
      data-stat-row=""
    >
      <Mini label="Stage" value={stage} />
      <Mini label="Age" value={age} />
      <Mini label="Routines" value={`${routines}`} />
    </dl>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-cream px-1 py-2" data-stat={label}>
      <dt className="text-[10px] text-mute">{label}</dt>
      <dd className="mt-1 truncate font-display text-xs leading-none tabular-nums">{value}</dd>
    </div>
  );
}

function usePresentedPose(base: FigurePose, liveRunning = false) {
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
    pose: presenting && !liveRunning ? ("idle" as const) : base,
    present: () => {
      const next = Date.now() + 15_000;
      setUntil(next);
      setNowTick(Date.now());
    },
  };
}

function useRosterColumns() {
  const [columns, setColumns] = useState<1 | 2 | 3>(() =>
    typeof window === "undefined" ? 3 : rosterColumnCount(window.innerWidth),
  );
  useEffect(() => {
    const update = () => setColumns(rosterColumnCount(window.innerWidth));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return columns;
}
