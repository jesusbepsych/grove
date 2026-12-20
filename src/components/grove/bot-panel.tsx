import { format, parseISO } from "date-fns";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import {
  STAGE_LABEL,
  ROLE_BLURB,
  ageLabel,
  bondFor,
  formatClock,
  gearFor,
  stageFor,
  statusFor,
  withSampleBots,
} from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import type { Routine } from "@/lib/grove/types";
import { useNow } from "./clock";
import { Robot } from "./robot";
import { Button, useEscape } from "./ui";

const DAY = ["S", "M", "T", "W", "T", "F", "S"];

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
  const applyRoutine = useGrove((state) => state.applyRoutine);
  const runRoutine = useGrove((state) => state.runRoutine);
  const [draft, setDraft] = useState(routine);
  const [preview, setPreview] = useState(false);
  const [note, setNote] = useState("");
  const [running, setRunning] = useState(false);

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

  const confirm = () => {
    const saved = applyRoutine(botId, draft);
    setPreview(false);
    setNote(saved ? "Saved on this device. Not sent to a Grok Bot." : "Couldn't save that change.");
  };

  return (
    <div className="rounded-2xl bg-cream p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-medium">{routine.title}</p>
        <p className="text-xs text-mute">{routine.paused ? "Paused" : routine.enabled ? "On" : "Off"}</p>
      </div>
      <p className="mt-1 text-sm text-mute">{routine.promptPreview}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="time"
          value={draft.time}
          onChange={(event) => {
            setDraft({ ...draft, time: event.target.value });
            setPreview(false);
            setNote("");
          }}
          className="h-11 rounded-xl border border-line bg-paper px-2 text-sm"
          aria-label={`${routine.title} time`}
        />
        <div className="flex flex-wrap gap-1">
          {DAY.map((letter, index) => {
            const on = draft.days.includes(index);
            return (
              <button
                key={`${routine.id}-${letter}-${index}`}
                type="button"
                aria-pressed={on}
                aria-label={`Toggle ${letter}`}
                onClick={() => {
                  const days = on ? draft.days.filter((day) => day !== index) : [...draft.days, index].sort();
                  setDraft({ ...draft, days });
                  setPreview(false);
                  setNote("");
                }}
                className={cn(
                  "size-9 rounded-full text-xs",
                  on ? "bg-teal text-paper" : "bg-paper text-mute",
                )}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          variant="primary"
          className="h-9"
          disabled={running}
          aria-busy={running}
          onClick={() => {
            if (running || !runRoutine(botId, routine.id)) return;
            setRunning(true);
          }}
        >
          {running ? "Running…" : "Run"}
        </Button>
        <Button
          variant="quiet"
          className="h-9"
          onClick={() => {
            setDraft({ ...draft, paused: !draft.paused, enabled: draft.paused ? true : draft.enabled });
            setPreview(true);
            setNote("");
          }}
        >
          {draft.paused ? "Resume" : "Pause"}
        </Button>
        <Button
          variant="quiet"
          className="h-9"
          onClick={() => {
            setDraft({ ...draft, enabled: !draft.enabled });
            setPreview(true);
            setNote("");
          }}
        >
          {draft.enabled ? "Disable" : "Enable"}
        </Button>
        <Button variant="primary" className="h-9" disabled={!dirty} onClick={() => setPreview(true)}>
          Preview
        </Button>
      </div>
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
  if (!draft.enabled) return `${name} will disable ${draft.title}.${local}`;
  if (draft.paused) return `${name} will pause ${draft.title}.${local}`;
  if (draft.days.length === 0) return `${name} will not run ${draft.title} on any day.${local}`;
  const days = draft.days.map((day) => DAY[day]).join(" ");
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
