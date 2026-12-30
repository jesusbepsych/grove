import { useCallback, useEffect, useRef, useState } from "react";
import { isStaticPagesRuntime } from "./google-calendar";
import { EMPTY_PROJECT_FEED, type ProjectFeed } from "./projects";

export const PROJECTS_POLL_MS = 30_000;

export type ProjectsFeedState = {
  status: "loading" | "ready" | "error" | "pages";
  error: string;
  feed: ProjectFeed;
  previous: ProjectFeed | null;
  changed: boolean;
  reload: () => Promise<void>;
};

export function useProjectsFeed(): ProjectsFeedState {
  const staticSite = isStaticPagesRuntime();
  const [status, setStatus] = useState<ProjectsFeedState["status"]>(staticSite ? "pages" : "loading");
  const [error, setError] = useState("");
  const [feed, setFeed] = useState<ProjectFeed>(EMPTY_PROJECT_FEED);
  const [previous, setPrevious] = useState<ProjectFeed | null>(null);
  const [changed, setChanged] = useState(false);
  const feedRef = useRef(feed);
  const loadedRef = useRef(false);
  feedRef.current = feed;

  const load = useCallback(async () => {
    if (staticSite) {
      setFeed(EMPTY_PROJECT_FEED);
      setPrevious(null);
      setChanged(false);
      setStatus("pages");
      return;
    }
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    try {
      const response = await fetch("/api/projects", { headers: { accept: "application/json" } });
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        syncedAt?: string | null;
        lastSweepAt?: string | null;
        revision?: string;
        bots?: ProjectFeed["bots"];
        projects?: ProjectFeed["projects"];
        accounts?: ProjectFeed["accounts"];
        history?: ProjectFeed["history"];
        needsYouResponses?: ProjectFeed["needsYouResponses"];
      };
      if (!response.ok || body.ok === false) throw new Error(body.error || "Could not load projects.");
      const next: ProjectFeed = {
        ok: true,
        syncedAt: body.syncedAt ?? null,
        lastSweepAt: body.lastSweepAt ?? null,
        revision: body.revision || "",
        bots: body.bots ?? [],
        projects: body.projects ?? [],
        accounts: body.accounts ?? [],
        history: body.history ?? [],
        needsYouResponses: body.needsYouResponses ?? [],
      };
      const current = feedRef.current;
      if (current.revision && next.revision && current.revision === next.revision) {
        setStatus("ready");
        setError("");
        setChanged(false);
        return;
      }
      setPrevious(loadedRef.current ? current : null);
      setFeed(next);
      setChanged(loadedRef.current);
      loadedRef.current = true;
      setStatus("ready");
      setError("");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Could not load projects.");
    }
  }, [staticSite]);

  useEffect(() => {
    setStatus(staticSite ? "pages" : "loading");
    void load();
    if (staticSite) return;
    const timer = window.setInterval(() => {
      void load();
    }, PROJECTS_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    const onFocus = () => {
      void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
    };
  }, [load, staticSite]);

  return { status, error, feed, previous, changed, reload: load };
}
