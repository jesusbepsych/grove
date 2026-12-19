import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ConnectDialog } from "@/components/grove/connect-dialog";
import { useNow } from "@/components/grove/clock";
import { Robot } from "@/components/grove/robot";
import { Shell } from "@/components/grove/shell";
import { Button } from "@/components/grove/ui";
import { ROLE_BLURB, STAGE_LABEL, ageLabel, bondFor, stageFor, statusFor } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";

export const Route = createFileRoute("/bots")({ component: BotsPage });

function BotsPage() {
  const now = useNow();
  const roster = useGrove((state) => state.bots);
  const bots = useMemo(() => roster.filter((bot) => !bot.discontinued), [roster]);
  const setOpenBot = useGrove((state) => state.setOpenBot);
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
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {bots.map((bot) => {
            const stage = stageFor(bot.createdAt, now);
            const status = statusFor(bot, now);
            return (
              <li key={bot.id}>
                <button
                  type="button"
                  onClick={() => setOpenBot(bot.id)}
                  className="flex w-full items-center gap-3 rounded-3xl bg-paper p-4 text-left shadow-card"
                >
                  <Robot bot={bot} now={now} status={status} className="size-16 shrink-0" />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-2xl leading-none">{bot.name}</span>
                      {bot.placeholder ? (
                        <span className="rounded-full bg-sand px-2 py-0.5 text-[10px] font-medium text-clay">
                          Placeholder
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 block text-sm text-mute">{ROLE_BLURB[bot.role]}</span>
                    <span className="mt-2 block text-xs tabular-nums text-teal-deep">
                      {STAGE_LABEL[stage]} · {ageLabel(bot.createdAt, now)} · bond {bondFor(bot, now)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-6 h-40 rounded-3xl bg-paper shadow-card" />
      )}
      {connect ? <ConnectDialog onClose={() => setConnect(false)} /> : null}
    </Shell>
  );
}
