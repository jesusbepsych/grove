import { format, parseISO } from "date-fns";
import { useState } from "react";
import { withSampleBots } from "@/lib/grove/model";
import { useGrove } from "@/lib/grove/store";
import { useNow } from "./clock";
import { Button } from "./ui";

export function ActivityFeed() {
  const feedOpen = useGrove((state) => state.feedOpen);
  const setFeedOpen = useGrove((state) => state.setFeedOpen);
  const stored = useGrove((state) => state.bots);
  const showSampleRunning = useGrove((state) => state.showSampleRunning);
  const now = useNow();
  const bots = withSampleBots(stored, showSampleRunning, now);
  const [openId, setOpenId] = useState<string | null>(null);
  const items = bots
    .filter((bot) => !bot.discontinued)
    .flatMap((bot) => bot.reports.map((report) => ({ bot, report })))
    .sort((a, b) => (a.report.at < b.report.at ? 1 : -1))
    .slice(0, 6);

  return (
    <section className="rounded-3xl bg-paper p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl">Activity</h2>
        <Button variant="ghost" className="h-9 px-3" onClick={() => setFeedOpen(!feedOpen)} aria-expanded={feedOpen}>
          {feedOpen ? "Hide" : "Show"}
        </Button>
      </div>
      {feedOpen ? (
        <ul className="mt-3 space-y-3">
          {items.length === 0 ? <li className="text-sm text-mute">No reports yet.</li> : null}
          {items.map(({ bot, report }) => {
            const open = openId === report.id;
            return (
              <li key={report.id}>
                <button
                  type="button"
                  className="w-full rounded-2xl bg-cream px-3 py-3 text-left"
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
      ) : (
        <p className="mt-2 text-sm text-mute">Recent bot reports stay tucked until you want them.</p>
      )}
    </section>
  );
}
