import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { useNow } from "@/components/grove/clock";
import { Robot } from "@/components/grove/robot";
import { Shell } from "@/components/grove/shell";
import { botDescriptorText } from "@/lib/grove/bot-descriptor";
import { STAGE_LABEL, ageLabel, routineRuns, stageFor } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";

export const Route = createFileRoute("/memoire")({ component: MemoirePage });

function MemoirePage() {
  const now = useNow();
  const roster = useGrove((state) => state.bots);
  const bots = useMemo(() => roster.filter((bot) => bot.discontinued), [roster]);

  return (
    <Shell>
      <h1 className="font-display text-4xl">Memoire</h1>
      <p className="mt-1 max-w-lg text-sm text-mute">
        Bots that grew past baby leave a portrait here when you retire them. Babies simply go.
      </p>
      {!now ? <div className="mt-6 h-40 rounded-3xl bg-paper shadow-card" /> : null}
      {now && bots.length === 0 ? (
        <div className="mt-6 rounded-3xl bg-paper p-6 shadow-card">
          <p className="font-display text-2xl">No portraits yet</p>
          <p className="mt-2 max-w-md text-sm text-mute">
            When a companion has been with you long enough to leave babyhood, retiring them keeps their last stage, age, and a few reports.
          </p>
        </div>
      ) : null}
      {now ? (
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {bots.map((bot) => {
            const when = bot.discontinuedAt ? new Date(bot.discontinuedAt) : now;
            const stage = stageFor(bot.createdAt, when);
            return (
              <li key={bot.id} className="rounded-3xl bg-paper p-5 shadow-card">
                <div className="flex items-center gap-3">
                  <Robot bot={bot} now={when} status="sleeping" className="size-20" />
                  <div>
                    <h2 className="font-display text-3xl leading-none">{bot.name}</h2>
                    <p className="mt-1 text-sm text-mute">{botDescriptorText(bot)}</p>
                    <p className="mt-2 text-sm tabular-nums">
                      {STAGE_LABEL[stage]} · {ageLabel(bot.createdAt, when)} · {routineRuns(bot, when)} routines, estimated
                    </p>
                  </div>
                </div>
                <ul className="mt-4 space-y-2">
                  {bot.reports.slice(0, 3).map((report) => (
                    <li key={report.id} className="rounded-2xl bg-cream px-3 py-2 text-sm">
                      {report.summary}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      ) : null}
    </Shell>
  );
}
