import { format, parseISO } from "date-fns";
import { useState } from "react";
import { withSampleBots } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import { useNow } from "./clock";

export function ActivityFeed() {
  const stored = useGrove((state) => state.bots);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const botsSource = useGrove((state) => state.botsSource);
  const now = useNow();
  const bots = withSampleBots(stored, showSampleRunning && botsSource !== "live", now);
  const [openId, setOpenId] = useState<string | null>(null);
  const items = bots
    .filter((bot) => !bot.discontinued)
    .flatMap((bot) => bot.reports.map((report) => ({ bot, report })))
    .sort((a, b) => (a.report.at < b.report.at ? 1 : -1));

  return (
    <section
      className="flex h-full min-h-[160px] flex-col overflow-hidden rounded-3xl bg-paper shadow-card"
      aria-label="Activity"
      data-activity-panel="true"
      style={{ minHeight: 160, minWidth: 0 }}
    >
      <h2 className="sticky top-0 z-10 shrink-0 rounded-t-3xl bg-paper px-4 pt-3 pb-2 font-display text-xl">Activity</h2>
      <ul className="rail-panel min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-3" style={{ minHeight: 0, overflowY: "auto" }}>
        {items.length === 0 ? <li className="px-1 text-sm text-mute">No reports yet.</li> : null}
        {items.map(({ bot, report }) => {
          const open = openId === report.id;
          return (
            <li key={report.id}>
              <button
                type="button"
                className="w-full rounded-2xl bg-cream px-3 py-2 text-left"
                onClick={() => setOpenId(open ? null : report.id)}
                aria-expanded={open}
              >
                <p className="text-xs text-mute">
                  {bot.name} · {format(parseISO(report.at), "MMM d")}
                </p>
                <p className="mt-1 text-sm">{report.summary}</p>
                {open ? <p className="mt-2 text-sm text-mute">{report.detail}</p> : null}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
