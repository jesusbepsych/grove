import { useState } from "react";
import { useGrove } from "@/lib/grove/store";
import { isStaticPagesRuntime } from "@/lib/grove/google-calendar";
import { queueBotAction, setGrokBotConnected } from "@/lib/grove/routines.functions";
import { useInvalidateGrokBots } from "@/lib/grove/use-grok-bots";
import { Button, Field, fieldClass, useEscape } from "./ui";
import { cn } from "@/lib/cn";

export function ConnectDialog({ onClose }: { onClose: () => void }) {
  const liveSnapshot = useGrove((state) => state.liveSnapshot);
  const botsSource = useGrove((state) => state.botsSource);
  const staticSite = isStaticPagesRuntime();
  const live = !staticSite && (botsSource === "live" || Boolean(liveSnapshot?.bots.length));
  useEscape(true, onClose);
  if (live) return <LiveConnectDialog onClose={onClose} />;
  return <SampleConnectDialog onClose={onClose} />;
}

function LiveConnectDialog({ onClose }: { onClose: () => void }) {
  const snapshot = useGrove((state) => state.liveSnapshot);
  const refresh = useInvalidateGrokBots();
  const [busyId, setBusyId] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const bots = (snapshot?.bots ?? []).filter((bot) => bot.present);
  const routineCount = (botId: string) =>
    (snapshot?.routines ?? []).filter((routine) => routine.botId === botId && routine.present).length;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 px-4 py-6 sm:items-center" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-3xl bg-paper p-5 shadow-card"
        role="dialog"
        aria-label="Connect a bot"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 className="font-display text-3xl">Connect a bot</h2>
        <p className="mt-1 text-sm text-mute">
          These Grok Bots were found on the last routines sync. Connect the ones that should appear in Grove.
        </p>
        <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto">
          {bots.length === 0 ? <li className="text-sm text-mute">No Grok Bots have synced yet.</li> : null}
          {bots.map((bot) => (
            <li key={bot.id} className="flex items-center gap-3 rounded-2xl bg-cream px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{bot.displayName?.trim() || bot.name}</span>
                <span className="block text-xs text-mute">
                  {routineCount(bot.id)} {routineCount(bot.id) === 1 ? "routine" : "routines"}
                  {bot.internal ? " · Internal" : ""}
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={bot.connected}
                aria-label={`${bot.connected ? "Disconnect" : "Connect"} ${bot.displayName?.trim() || bot.name}`}
                disabled={busyId === bot.id}
                onClick={() => {
                  setBusyId(bot.id);
                  setError("");
                  void setGrokBotConnected({ data: { botId: bot.id, connected: !bot.connected } })
                    .then(() => refresh())
                    .catch(() => setError("Couldn't update that bot."))
                    .finally(() => setBusyId(""));
                }}
                className={cn("relative h-7 w-12 rounded-full transition-colors", bot.connected ? "bg-teal" : "bg-line")}
              >
                <span
                  className={cn(
                    "absolute top-0.5 size-6 rounded-full bg-paper shadow-card transition-[left]",
                    bot.connected ? "left-5" : "left-0.5",
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
        {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button
            disabled={syncing}
            onClick={() => {
              setSyncing(true);
              setError("");
              void queueBotAction({ data: { action: "sync_now", payload: {} } })
                .then(() => refresh())
                .catch(() => setError("Couldn't ask Grove to sync bots."))
                .finally(() => setSyncing(false));
            }}
          >
            {syncing ? "Syncing…" : "Sync bots now"}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}

function SampleConnectDialog({ onClose }: { onClose: () => void }) {
  const connectBot = useGrove((state) => state.connectBot);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 px-4 py-6 sm:items-center" onClick={onClose}>
      <form
        className="w-full max-w-md rounded-3xl bg-paper p-5 shadow-card"
        role="dialog"
        aria-label="Connect a bot"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          const result = connectBot(query);
          if (!result.ok) {
            setError(
              result.reason === "duplicate"
                ? "That bot is already on the roster."
                : "Enter a name or id.",
            );
            return;
          }
          onClose();
        }}
      >
        <h2 className="font-display text-3xl">Connect a bot</h2>
        <p className="mt-1 text-sm text-mute">
          Sample companions stay on this device until a live Grok Bot snapshot arrives. Enter a name or id to add one of the starter bots.
        </p>
        <div className="mt-4">
          <Field label="Name or bot id">
            <input
              className={fieldClass}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setError("");
              }}
              required
              placeholder="Pip or pip"
              autoFocus
            />
          </Field>
          {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
        </div>
        <div className="mt-5 flex gap-2">
          <Button type="submit" disabled={!query.trim()}>
            Connect
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
