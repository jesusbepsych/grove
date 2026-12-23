import { useCallback, useEffect, useState } from "react";
import { isStaticPagesRuntime } from "./google-calendar";
import type { BotDispatch } from "./dispatches";
import { useBotLiveStatus } from "./use-bot-live-status";

export type DispatchFeed = {
  dispatches: BotDispatch[];
  unreadByBotId: Record<string, number>;
};

const EMPTY: DispatchFeed = { dispatches: [], unreadByBotId: {} };

export function useBotDispatches(botId: string | null) {
  const staticSite = isStaticPagesRuntime();
  const live = useBotLiveStatus();
  const [feed, setFeed] = useState<DispatchFeed>(EMPTY);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "pages">(staticSite ? "pages" : "loading");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (staticSite) {
      setStatus("pages");
      return;
    }
    try {
      const params = new URLSearchParams({ limit: botId ? "50" : "1" });
      if (botId) params.set("botId", botId);
      const response = await fetch(`/api/bots/dispatches?${params.toString()}`, {
        headers: { accept: "application/json" },
      });
      const body = (await response.json()) as DispatchFeed & { ok?: boolean; error?: string };
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not load the dispatch log.");
      setFeed({
        dispatches: body.dispatches ?? [],
        unreadByBotId: body.unreadByBotId ?? {},
      });
      setStatus("ready");
      setError("");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not load the dispatch log.");
    }
  }, [botId, staticSite]);

  useEffect(() => {
    setStatus(staticSite ? "pages" : "loading");
    void load();
    if (staticSite) return;
    const timer = window.setInterval(() => {
      void load();
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [load, staticSite]);

  useEffect(() => {
    if (staticSite || live.dispatchEpoch === 0) return;
    void load();
  }, [live.dispatchEpoch, load, staticSite]);

  const markRead = useCallback(
    async (input: { id?: string; botId?: string }) => {
      const response = await fetch("/api/bots/dispatches/read", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify(input),
      });
      const body = (await response.json()) as { ok?: boolean; error?: string; unreadByBotId?: Record<string, number> };
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not mark that dispatch read.");
      setFeed((current) => ({
        dispatches: current.dispatches.map((dispatch) => {
          if (input.id && dispatch.id === input.id) return { ...dispatch, isRead: true };
          if (!input.id && input.botId && dispatch.botId === input.botId) return { ...dispatch, isRead: true };
          return dispatch;
        }),
        unreadByBotId: body.unreadByBotId ?? current.unreadByBotId,
      }));
    },
    [],
  );

  return { feed, status, error, reload: load, markRead };
}
