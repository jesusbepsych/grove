import { format, parseISO } from "date-fns";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import {
  DAY_CODES,
  DAY_PICKER_ORDER,
  DAY_PRESETS,
  STAGE_LABEL,
  ROLE_BLURB,
  ageLabel,
  bondFor,
  daysMatchPreset,
  formatClock,
  gearFor,
  routineIsOn,
  routineLastRunLabel,
  routineNextRunLabel,
  stageFor,
  statusFor,
  withSampleBots,
} from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Routine } from "@/lib/grove/types";
import { useNow } from "./clock";
import { Robot } from "./robot";
import { Button, useEscape } from "./ui";

export function BotPanel() {
  const now = useNow();
  const openBotId = useGrove((state) => state.openBotId);
  const bots = useGrove((state) => state.bots);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const setOpenBot = useGrove((state) => state.setOpenBot);
  const noteInteraction = useGrove((state) => state.noteInteraction);
  const bot = withSampleBots(bots, showSampleRunning, now).find((item) => item.id === openBotId && !item.discontinued);
  useEscape(Boolean(bot), () => setOpenBot(null));

  useEffect(() => {
    if (!bot || bot.sample) return;
    noteInteraction(bot.id);
    // Count one visit per open, not per render of the same id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bot?.id]);

  if (!now || !bot) return null;
  const stage = stageFor(bot.createdAt, now);
  const bond = bondFor(bot, now);
  const gear = gearFor(bot, now);
  const status = statusFor(bot, now);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/25" onClick={() => setOpenBot(null)}>
      <aside
        className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-paper shadow-card"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-label={`${bot.name} profile`}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="flex items-center gap-3">
            <Robot bot={bot} now={now} status={status} className="size-16" />
            <div>
              <h2 className="font-display text-3xl leading-none">{bot.name}</h2>
              <p className="mt-1 text-sm text-mute">{ROLE_BLURB[bot.role]}</p>
            </div>
          </div>
          <button type="button" className="size-11 text-sm text-mute" onClick={() => setOpenBot(null)} aria-label="Close profile">
            Close
          </button>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-2 px-5 text-center">
          <Stat label="Stage" value={STAGE_LABEL[stage]} />
          <Stat label="Age" value={ageLabel(bot.createdAt, now)} />
          <Stat label="Bond" value={`${bond}`} />
        </dl>
        <div className="px-5 pt-3">
          <div className="h-2 overflow-hidden rounded-full bg-mist">
            <div className="h-full rounded-full bg-teal" style={{ width: `${bond}%` }} />
          </div>
          <p className="mt-2 text-sm text-mute">
            {gear.legend
              ? "A rare, mythic stage. The work shows, gently."
              : gear.cane
                ? "Older now — a little wear, still steady."
                : gear.roleTool
                  ? "Role gear is unlocked from time spent working."
                  : "Still growing into the work."}
          </p>
          <p className="mt-1 text-xs text-mute">Status: {status}</p>
        </div>
        <div className="mt-6 space-y-4 px-5">
          <h3 className="font-display text-2xl">Schedule</h3>
          {bot.sample ? (
            <p className="text-sm text-mute">
              Sample only. Sol is not connected. The routine is placed over the current time so the working pose stays visible.
            </p>
          ) : bot.placeholder ? (
            <p className="text-sm text-mute">
              Placeholder schedule. Grove could not reach a live Grok Bot, so nothing here is sent when you confirm.
            </p>
          ) : (
            <p className="text-sm text-mute">
              Confirming a change saves it on this device. It is not sent to a Grok Bot until a live bridge is connected.
            </p>
          )}
          {bot.sample
            ? null
            : bot.routines.map((routine) => (
                <RoutineEditor key={routine.id} botId={bot.id} botName={bot.name} routine={routine} />
              ))}
        </div>
        <div className="mt-6 px-5">
          <h3 className="font-display text-2xl">Recent</h3>
          <ul className="mt-2 space-y-3">
            {bot.reports.slice(0, 3).map((report) => (
              <li key={report.id} className="rounded-2xl bg-cream px-3 py-3">
                <p className="text-xs text-mute">{format(parseISO(report.at), "MMM d · h:mm a")}</p>
                <p className="mt-1 text-sm">{report.summary}</p>
              </li>
            ))}
          </ul>
        </div>
        {bot.sample ? null : <Retire botId={bot.id} name={bot.name} baby={stage === "baby"} />}
      </aside>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-cream px-2 py-3">
      <dt className="text-xs text-mute">{label}</dt>
      <dd className="mt-1 font-display text-lg leading-none tabular-nums">{value}</dd>
    </div>
  );
}

export function RoutineEditor({
  botId,
  botName,
  routine,
}: {
  botId: string;
  botName: string;
  routine: Routine;
}) {
  const now = useNow();
  const applyRoutine = useGrove((state) => state.applyRoutine);
  const runRoutine = useGrove((state) => state.runRoutine);
  const [draft, setDraft] = useState(routine);
  const [preview, setPreview] = useState(false);
  const [note, setNote] = useState("");
  const [running, setRunning] = useState(false);
  const on = routineIsOn(draft);
  const savedOn = routineIsOn(routine);

  useEffect(() => {
    setDraft(routine);
    setPreview(false);
  }, [routine]);

  const dirty =
    draft.time !== routine.time ||
    draft.enabled !== routine.enabled ||
    draft.paused !== routine.paused ||
    draft.days.join(",") !== routine.days.join(",");

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setRunning(false), 1400);
    return () => window.clearTimeout(id);
  }, [running]);

  const markDraft = (next: Routine) => {
    setDraft(next);
    setPreview(false);
    setNote("");
  };

  const confirm = () => {
    const saved = applyRoutine(botId, draft);
    setPreview(false);
    setNote(saved ? "Saved on this device. Not sent to a Grok Bot." : "Couldn't save that change.");
  };

  return (
    <div
      className={cn("rounded-2xl bg-cream p-3", !on && "opacity-55")}
      data-schedule-panel={routine.id}
      data-enabled={on ? "true" : "false"}
    >
      <div className="flex items-start justify-between gap-3" data-routine-header={routine.id}>
        <div className="min-w-0">
          <p className="font-medium">{routine.title}</p>
          <p className="mt-1 text-xs text-mute">{routine.promptPreview}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label={`${routine.title} ${on ? "On" : "Off"}`}
            data-enabled-toggle={routine.id}
            onClick={() =>
              markDraft({
                ...draft,
                enabled: !on,
                paused: false,
              })
            }
            className={cn(
              "relative h-7 w-12 rounded-full transition-colors",
              on ? "bg-teal" : "bg-line",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-6 rounded-full bg-paper shadow-card transition-[left]",
                on ? "left-5" : "left-0.5",
              )}
            />
          </button>
          <span className="w-6 text-xs text-mute">{on ? "On" : "Off"}</span>
        </div>
      </div>
      <div className="mt-3">
        <p className="text-xs font-medium text-mute">Days</p>
        <div className="mt-1 flex flex-wrap gap-1" data-days-row="">
          {DAY_PICKER_ORDER.map((day) => {
            const selected = draft.days.includes(day);
            const code = DAY_CODES[day];
            return (
              <button
                key={`${routine.id}-${code}`}
                type="button"
                aria-pressed={selected}
                aria-label={`Toggle ${code}`}
                onClick={() => {
                  const days = selected ? draft.days.filter((item) => item !== day) : [...draft.days, day].sort();
                  markDraft({ ...draft, days });
                }}
                className={cn(
                  "h-9 min-w-9 rounded-full px-2 text-xs",
                  selected ? "bg-teal text-paper" : "bg-paper text-mute",
                )}
              >
                {code}
              </button>
            );
          })}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-3" data-day-presets="">
          {(
            [
              ["daily", "Daily"],
              ["weekdays", "Weekdays"],
              ["weekends", "Weekends"],
            ] as const
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              aria-pressed={daysMatchPreset(draft.days, preset)}
              data-day-preset={preset}
              onClick={() => markDraft({ ...draft, days: [...DAY_PRESETS[preset]] })}
              className={cn(
                "bg-transparent p-0 text-xs underline-offset-2 hover:underline",
                daysMatchPreset(draft.days, preset) ? "text-teal-deep" : "text-mute hover:text-teal-deep",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div
        className="mt-3 flex h-11 items-center gap-2"
        data-time-row={routine.id}
        style={{ height: 44 }}
      >
        <Clock className="size-4 shrink-0 text-mute" aria-hidden="true" data-clock-glyph="time" />
        <span className="shrink-0 text-xs font-medium text-mute">Time</span>
        <input
          type="time"
          value={draft.time}
          onChange={(event) => markDraft({ ...draft, time: event.target.value })}
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-paper px-2 text-sm text-ink outline-none focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal/30"
          aria-label={`${routine.title} time`}
          data-time-input={routine.id}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          className="h-9"
          disabled={running || !on || !savedOn}
          aria-busy={running}
          data-run-now={routine.id}
          onClick={() => {
            if (running || !savedOn || !runRoutine(botId, routine.id)) return;
            setRunning(true);
          }}
        >
          {running ? "Running…" : "Run now"}
        </Button>
        <button
          type="button"
          className="text-sm text-teal-deep underline-offset-2 hover:underline disabled:text-mute disabled:no-underline"
          disabled={!dirty}
          data-preview={routine.id}
          onClick={() => setPreview(true)}
        >
          Preview
        </button>
      </div>
      {now ? (
        <p className="mt-2 text-xs text-mute" data-run-times={routine.id}>
          {routineLastRunLabel(routine, now)} · {routineNextRunLabel(routine, now)}
        </p>
      ) : null}
      {preview && dirty ? (
        <div className="mt-3 rounded-2xl bg-paper p-3">
          <p className="text-sm">{routineChangeCopy(botName, draft)}</p>
          <div className="mt-3 flex gap-2">
            <Button variant="primary" className="h-9" onClick={confirm}>
              Confirm
            </Button>
            <Button
              variant="ghost"
              className="h-9"
              onClick={() => {
                setDraft(routine);
                setPreview(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
      {note ? <p className="mt-2 text-sm text-teal-deep">{note}</p> : null}
    </div>
  );
}

function routineChangeCopy(name: string, draft: Routine): string {
  const local = " This stays on this device until a Grok Bot can take it. The prompt stays the same.";
  if (!routineIsOn(draft)) return `${name} will turn off ${draft.title}.${local}`;
  if (draft.days.length === 0) return `${name} will not run ${draft.title} on any day.${local}`;
  const days = draft.days.map((day) => DAY_CODES[day]).join(" ");
  return `${name} will run ${draft.title} at ${formatClock(draft.time)} on ${days}.${local}`;
}

export function Retire({ botId, name, baby }: { botId: string; name: string; baby: boolean }) {
  const now = useNow();
  const retireBot = useGrove((state) => state.retireBot);
  const [ask, setAsk] = useState(false);
  if (!now) return null;
  return (
    <div className="mt-8 px-5 pb-8">
      {ask ? (
        <div className="rounded-2xl bg-sand p-3">
          <p className="text-sm">
            {baby
              ? `${name} is still a baby, so retiring removes them without a memoire.`
              : `${name} will leave the roster and keep a portrait in Memoire.`}
          </p>
          <div className="mt-3 flex gap-2">
            <Button variant="danger" className="h-9" onClick={() => retireBot(botId, now)}>
              {baby ? "Release" : "Retire"}
            </Button>
            <Button variant="ghost" className="h-9" onClick={() => setAsk(false)}>
              Keep
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" onClick={() => setAsk(true)}>
          {baby ? "Release bot" : "Retire to Memoire"}
        </Button>
      )}
    </div>
  );
}
