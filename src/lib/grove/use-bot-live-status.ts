import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { isStaticPagesRuntime } from "./google-calendar";
import {
  LIVE_STATUS_ARRIVAL_MS,
  LIVE_STATUS_ELAPSED_TICK_MS,
  LIVE_STATUS_POLL_MS,
  homeLiveChipLabel,
  liveRunIsActive,
  liveStatusArrivals,
  liveStatusByBotId,
  runningLiveStatuses,
  type BotLiveStatusView,
} from "./live-status";

export type LiveStatusFeed = {
  statuses: BotLiveStatusView[];
  byBotId: Record<string, BotLiveStatusView>;
  running: BotLiveStatusView[];
  arrivedBotIds: Record<string, number>;
  dispatchEpoch: number;
  nowMs: number;
  chipLabel: string | null;
};

const EMPTY: LiveStatusFeed = {
  statuses: [],
  byBotId: {},
  running: [],
  arrivedBotIds: {},
  dispatchEpoch: 0,
  nowMs: 0,
  chipLabel: null,
};

const LiveStatusContext = createContext<LiveStatusFeed>(EMPTY);

export function LiveStatusProvider({ children }: { children: ReactNode }) {
  const staticSite = isStaticPagesRuntime();
  const [statuses, setStatuses] = useState<BotLiveStatusView[]>([]);
  const [arrivedBotIds, setArrivedBotIds] = useState<Record<string, number>>({});
  const [dispatchEpoch, setDispatchEpoch] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const previousRef = useRef<BotLiveStatusView[] | null>(null);
  const arrivalTimers = useRef<Map<string, number>>(new Map());

  const markArrivals = useCallback((botIds: string[]) => {
    if (botIds.length === 0) return;
    const until = Date.now() + LIVE_STATUS_ARRIVAL_MS;
    setArrivedBotIds((current) => {
      const next = { ...current };
      for (const botId of botIds) next[botId] = until;
      return next;
    });
    for (const botId of botIds) {
      const existing = arrivalTimers.current.get(botId);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        arrivalTimers.current.delete(botId);
        setArrivedBotIds((current) => {
          if (!(botId in current)) return current;
          const next = { ...current };
          delete next[botId];
          return next;
        });
      }, LIVE_STATUS_ARRIVAL_MS);
      arrivalTimers.current.set(botId, timer);
    }
  }, []);

  const load = useCallback(async () => {
    if (staticSite) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    try {
      const response = await fetch("/api/bots/status", { headers: { accept: "application/json" } });
      const body = (await response.json()) as {
        ok?: boolean;
        statuses?: BotLiveStatusView[];
      };
      if (!response.ok || body.ok === false) return;
      const next = body.statuses ?? [];
      const arrived = liveStatusArrivals(previousRef.current, next);
      previousRef.current = next;
      setStatuses(next);
      setNowMs(Date.now());
      if (arrived.length > 0) {
        markArrivals(arrived);
        setDispatchEpoch((value) => value + 1);
      }
    } catch {
      // Keep the last quiet snapshot; a missed poll should not blank the roster.
    }
  }, [markArrivals, staticSite]);

  useEffect(() => {
    if (staticSite) return;
    void load();
    const timer = window.setInterval(() => {
      void load();
    }, LIVE_STATUS_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      for (const handle of arrivalTimers.current.values()) window.clearTimeout(handle);
      arrivalTimers.current.clear();
    };
  }, [load, staticSite]);

  const running = useMemo(() => runningLiveStatuses(statuses), [statuses]);

  useEffect(() => {
    if (running.length === 0) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), LIVE_STATUS_ELAPSED_TICK_MS);
    return () => window.clearInterval(timer);
  }, [running.length]);

  const value = useMemo<LiveStatusFeed>(
    () => ({
      statuses,
      byBotId: liveStatusByBotId(statuses),
      running,
      arrivedBotIds,
      dispatchEpoch,
      nowMs,
      chipLabel: homeLiveChipLabel(running, nowMs || Date.now()),
    }),
    [arrivedBotIds, dispatchEpoch, nowMs, running, statuses],
  );

  return createElement(LiveStatusContext.Provider, { value }, children);
}

export function useBotLiveStatus(): LiveStatusFeed {
  return useContext(LiveStatusContext);
}

export function useBotIsLiveRunning(botId: string): boolean {
  const feed = useBotLiveStatus();
  return liveRunIsActive(feed.byBotId[botId]);
}
