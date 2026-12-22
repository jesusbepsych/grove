import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { isStaticPagesRuntime } from "./google-calendar";
import { liveSnapshotReady, mapLiveBots } from "./live-bots";
import { loadGrokBots, type GrokBotsLoadResult } from "./routines.functions";
import { useGrove } from "./store";

const IDLE_POLL_MS = 45_000;
const ACTIVE_POLL_MS = 5_000;

export function grokBotsQueryKey() {
  return ["grok-bots"] as const;
}

function hasActiveActions(data: GrokBotsLoadResult | undefined): boolean {
  return Boolean(data?.actions.some((action) => action.status === "pending" || action.status === "delivered"));
}

export function useGrokBots() {
  const staticSite = isStaticPagesRuntime();
  const showInternal = useGrove((state) => state.showInternalRoutines);
  const applyLiveBots = useGrove((state) => state.applyLiveBots);
  const query = useQuery({
    queryKey: grokBotsQueryKey(),
    enabled: !staticSite,
    queryFn: () => loadGrokBots(),
    retry: 0,
    staleTime: 4_000,
    refetchInterval: (current) => (hasActiveActions(current.state.data) ? ACTIVE_POLL_MS : IDLE_POLL_MS),
  });

  useEffect(() => {
    if (staticSite) return;
    if (!query.data) return;
    if (!liveSnapshotReady(query.data)) {
      applyLiveBots(null);
      return;
    }
    applyLiveBots(mapLiveBots(query.data, { showInternal }), query.data);
  }, [staticSite, query.data, showInternal, applyLiveBots]);

  return query;
}

export function useInvalidateGrokBots() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ queryKey: grokBotsQueryKey() });
}
