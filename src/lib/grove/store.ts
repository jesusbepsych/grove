import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { parseISO } from "date-fns";
import { personalityFor, scheduledCompletions, stageRank, stageFor } from "./model";
import { normalizeBotDescriptor } from "./bot-descriptor";
import { normalizeBotDisplayName, shownBotName } from "./bot-display-name";
import { findKnownBot, routinesFor, seedBots, seedJots, stripSeedJots } from "./seed";
import { removeJotAt, restoreJotAt } from "./jot-remove";
import type {
  Bot,
  BotRole,
  CalendarSyncMode,
  GEvent,
  Jot,
  RemoteKind,
  Repeat,
  Routine,
  SourceFlags,
  ViewMode,
  WeekStart,
} from "./types";
import type { GoogleCalendarInfo } from "./google-calendar";

type GroveState = {
  jots: Jot[];
  bots: Bot[];
  view: ViewMode;
  weekStartsOn: WeekStart;
  sources: SourceFlags;
  showSample: boolean;
  calendarMode: CalendarSyncMode;
  selectedCalendarIds: string[] | null;
  remoteCalendars: GoogleCalendarInfo[];
  lastSyncedAt: string;
  pendingSyncCount: number;
  failedMutations: { id: string; error: string; action: string }[];
  remoteErrorKind: string;
  showSampleCounts: boolean;
  showSampleTimers: boolean;
  showSampleRunning: boolean;
  showInternalRoutines: boolean;
  showMailroom: boolean;
  botsSource: "sample" | "live";
  liveSnapshot: import("./routines-types").GrokBotsSnapshot | null;
  feedOpen: boolean;
  railOpen: boolean;
  activityOpen: boolean;
  searchOpen: boolean;
  cursor: string;
  selected: string;
  openBotId: string | null;
  remote: RemoteKind;
  remoteEvents: GEvent[];
  remoteMessage: string;
  loginUrl: string;
  setView: (view: ViewMode) => void;
  setWeekStartsOn: (weekStartsOn: WeekStart) => void;
  setSources: (sources: SourceFlags) => void;
  toggleSource: (key: keyof SourceFlags) => void;
  setShowSample: (showSample: boolean) => void;
  setCalendarMode: (calendarMode: CalendarSyncMode) => void;
  setSelectedCalendarIds: (selectedCalendarIds: string[] | null) => void;
  toggleCalendarId: (calendarId: string) => void;
  setRemoteCalendars: (remoteCalendars: GoogleCalendarInfo[]) => void;
  setLastSyncedAt: (lastSyncedAt: string) => void;
  setPendingSyncCount: (pendingSyncCount: number) => void;
  setFailedMutations: (failedMutations: { id: string; error: string; action: string }[]) => void;
  setShowSampleCounts: (showSampleCounts: boolean) => void;
  setShowSampleTimers: (showSampleTimers: boolean) => void;
  setShowSampleRunning: (showSampleRunning: boolean) => void;
  setShowInternalRoutines: (showInternalRoutines: boolean) => void;
  setShowMailroom: (showMailroom: boolean) => void;
  applyLiveBots: (
    bots: Bot[] | null,
    snapshot?: import("./routines-types").GrokBotsSnapshot | null,
  ) => void;
  setFeedOpen: (feedOpen: boolean) => void;
  setRailOpen: (railOpen: boolean) => void;
  setActivityOpen: (activityOpen: boolean) => void;
  setSearchOpen: (searchOpen: boolean) => void;
  setCursor: (cursor: string) => void;
  setSelected: (selected: string) => void;
  setOpenBot: (openBotId: string | null) => void;
  setRemote: (remote: RemoteKind, events: GEvent[], message?: string, loginUrl?: string, errorKind?: string) => void;
  addJot: (title: string, date: string, repeat: Repeat) => void;
  toggleJot: (id: string, date: string) => void;
  removeJot: (id: string) => void;
  restoreJot: (jot: Jot, index: number) => void;
  connectBot: (query: string) => { ok: true; id: string; placeholder: boolean } | { ok: false; reason: "empty" | "duplicate" };
  noteInteraction: (id: string) => void;
  applyRoutine: (botId: string, routine: Routine) => boolean;
  setBotDescriptor: (botId: string, descriptor: string | null) => void;
  setBotDisplayName: (botId: string, displayName: string | null) => void;
  runRoutine: (botId: string, routineId: string) => boolean;
  settleRuns: (now: Date) => void;
  retireBot: (id: string, now: Date) => "memoire" | "released" | "missing";
};

function uid(prefix: string): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useGrove = create<GroveState>()(
  persist(
    (set, get) => ({
      jots: seedJots(),
      bots: seedBots(),
      view: "month",
      weekStartsOn: 0,
      sources: { bots: true, events: true, jots: true },
      showSample: true,
      calendarMode: "live",
      selectedCalendarIds: null,
      remoteCalendars: [],
      lastSyncedAt: "",
      pendingSyncCount: 0,
      failedMutations: [],
      remoteErrorKind: "",
      showSampleCounts: true,
      showSampleTimers: true,
      showSampleRunning: true,
      showInternalRoutines: false,
      showMailroom: true,
      botsSource: "sample",
      liveSnapshot: null,
      feedOpen: true,
      railOpen: false,
      activityOpen: false,
      searchOpen: false,
      cursor: "",
      selected: "",
      openBotId: null,
      remote: "idle",
      remoteEvents: [],
      remoteMessage: "",
      loginUrl: "",
      setView: (view) => set({ view }),
      setWeekStartsOn: (weekStartsOn) => set({ weekStartsOn }),
      setSources: (sources) => set({ sources }),
      toggleSource: (key) =>
        set({ sources: { ...get().sources, [key]: !get().sources[key] } }),
      setShowSample: (showSample) => set({ showSample }),
      setCalendarMode: (calendarMode) => set({ calendarMode }),
      setSelectedCalendarIds: (selectedCalendarIds) => set({ selectedCalendarIds }),
      toggleCalendarId: (calendarId) => {
        const calendars = get().remoteCalendars;
        const current = get().selectedCalendarIds ?? calendars.map((calendar) => calendar.id);
        const next = current.includes(calendarId)
          ? current.filter((id) => id !== calendarId)
          : [...current, calendarId];
        set({ selectedCalendarIds: next });
      },
      setRemoteCalendars: (remoteCalendars) => set({ remoteCalendars }),
      setLastSyncedAt: (lastSyncedAt) => set({ lastSyncedAt }),
      setPendingSyncCount: (pendingSyncCount) => set({ pendingSyncCount }),
      setFailedMutations: (failedMutations) => set({ failedMutations }),
      setShowSampleCounts: (showSampleCounts) => set({ showSampleCounts }),
      setShowSampleTimers: (showSampleTimers) => set({ showSampleTimers }),
      setShowSampleRunning: (showSampleRunning) => set({ showSampleRunning }),
      setShowInternalRoutines: (showInternalRoutines) => set({ showInternalRoutines }),
      setShowMailroom: (showMailroom) => set({ showMailroom }),
      applyLiveBots: (bots, snapshot = null) => {
        if (!bots) {
          if (get().botsSource === "live") return;
          set({ liveSnapshot: snapshot });
          return;
        }
        const previous = new Map(get().bots.map((bot) => [bot.id, bot.descriptor]));
        set({
          bots: bots.map((bot) => ({
            ...bot,
            descriptor: bot.descriptor !== undefined ? bot.descriptor : (previous.get(bot.id) ?? null),
          })),
          botsSource: "live",
          liveSnapshot: snapshot,
        });
      },
      setFeedOpen: (feedOpen) => set({ feedOpen }),
      setRailOpen: (railOpen) => set({ railOpen }),
      setActivityOpen: (activityOpen) => set({ activityOpen }),
      setSearchOpen: (searchOpen) => set({ searchOpen }),
      setCursor: (cursor) => set({ cursor }),
      setSelected: (selected) => set({ selected }),
      setOpenBot: (openBotId) => set({ openBotId }),
      setRemote: (remote, events, message = "", loginUrl = "", errorKind = "") =>
        set({ remote, remoteEvents: events, remoteMessage: message, loginUrl, remoteErrorKind: errorKind }),
      addJot: (title, date, repeat) =>
        set({
          jots: [
            {
              id: uid("jot"),
              title: title.trim(),
              date,
              repeat,
              done: false,
              completedOn: [],
            },
            ...get().jots,
          ],
        }),
      toggleJot: (id, date) =>
        set({
          jots: get().jots.map((jot) => {
            if (jot.id !== id) return jot;
            if (jot.repeat === "none") return { ...jot, done: !jot.done };
            const has = jot.completedOn.includes(date);
            return {
              ...jot,
              completedOn: has
                ? jot.completedOn.filter((item) => item !== date)
                : [...jot.completedOn, date],
            };
          }),
        }),
      removeJot: (id) => set({ jots: removeJotAt(get().jots, id).jots }),
      restoreJot: (jot, index) => set({ jots: restoreJotAt(get().jots, jot, index) }),
      connectBot: (query) => {
        const name = query.trim();
        if (!name) return { ok: false, reason: "empty" };
        const key = name.toLowerCase();
        const existing = get().bots.find(
          (bot) =>
            bot.id.toLowerCase() === key ||
            bot.grokId.toLowerCase() === key ||
            bot.name.toLowerCase() === key,
        );
        if (existing && !existing.discontinued) return { ok: false, reason: "duplicate" };
        if (existing) {
          set({
            bots: get().bots.map((bot) =>
              bot.id === existing.id ? { ...bot, discontinued: false, discontinuedAt: undefined } : bot,
            ),
            openBotId: existing.id,
          });
          return { ok: true, id: existing.id, placeholder: false };
        }
        const known = findKnownBot(name);
        if (known) {
          set({ bots: [known, ...get().bots], openBotId: known.id });
          return { ok: true, id: known.id, placeholder: false };
        }
        const id = uid("bot");
        const role: BotRole = "research";
        const bot: Bot = {
          id,
          name,
          grokId: name,
          role,
          personality: personalityFor(role),
          createdAt: new Date().toISOString(),
          interactions: 1,
          routines: routinesFor(role, id),
          routinesCompleted: 0,
          runsSettledThrough: new Date().toISOString(),
          placeholder: true,
          reports: [
            {
              id: uid("report"),
              at: new Date().toISOString(),
              summary: `${name} is a placeholder. No live Grok Bot was found.`,
              detail:
                "Grove has no live bot bridge yet, so this is a starter research schedule saved on this device. Confirming a change does not send it anywhere.",
            },
          ],
          discontinued: false,
        };
        set({ bots: [bot, ...get().bots], openBotId: id });
        return { ok: true, id, placeholder: true };
      },
      noteInteraction: (id) =>
        set({
          bots: get().bots.map((bot) =>
            bot.id === id ? { ...bot, interactions: bot.interactions + 1 } : bot,
          ),
        }),
      applyRoutine: (botId, routine) => {
        const current = get().bots.find((bot) => bot.id === botId);
        if (!current) return false;
        const local = "Saved on this device only. Not sent to a Grok Bot.";
        const summary = !routine.enabled
          ? `${current.name} disabled ${routine.title} locally.`
          : routine.paused
            ? `${current.name} paused ${routine.title} locally.`
            : routine.days.length === 0
              ? `${current.name} set ${routine.title} to no days, locally.`
              : `${current.name} saved a new time for ${routine.title} locally.`;
        set({
          bots: get().bots.map((bot) => {
            if (bot.id !== botId) return bot;
            return {
              ...bot,
              interactions: bot.interactions + 1,
              routines: bot.routines.map((item) => (item.id === routine.id ? routine : item)),
              reports: [
                {
                  id: uid("report"),
                  at: new Date().toISOString(),
                  summary,
                  detail: `${local} The prompt is unchanged.`,
                },
                ...bot.reports,
              ].slice(0, 8),
            };
          }),
        });
        return true;
      },
      setBotDescriptor: (botId, descriptor) =>
        set({
          bots: get().bots.map((bot) =>
            bot.id === botId ? { ...bot, descriptor: normalizeBotDescriptor(descriptor) } : bot,
          ),
        }),
      setBotDisplayName: (botId, displayName) =>
        set({
          bots: get().bots.map((bot) => {
            if (bot.id !== botId) return bot;
            const next = normalizeBotDisplayName(displayName);
            const syncedName = bot.syncedName ?? bot.name;
            return {
              ...bot,
              syncedName,
              displayName: next,
              name: shownBotName(syncedName, next),
            };
          }),
        }),
      runRoutine: (botId, routineId) => {
        const current = get().bots.find((bot) => bot.id === botId);
        const routine = current?.routines.find((item) => item.id === routineId);
        if (!current || !routine) return false;
        set({
          bots: get().bots.map((bot) => {
            if (bot.id !== botId) return bot;
            return {
              ...bot,
              reports: [
                {
                  id: uid("report"),
                  at: new Date().toISOString(),
                  summary: `${current.name} ran ${routine.title} now.`,
                  detail:
                    "Started once by hand. The days, time, and prompt are unchanged, and nothing was sent to a Grok Bot.",
                },
                ...bot.reports,
              ].slice(0, 8),
              routinesCompleted: (bot.routinesCompleted ?? 0) + 1,
            };
          }),
        });
        return true;
      },
      settleRuns: (now) => {
        let changed = false;
        const bots = get().bots.map((bot) => {
          if (bot.live) return bot;
          if (!bot.runsSettledThrough) {
            changed = true;
            return {
              ...bot,
              routinesCompleted: scheduledCompletions(bot, parseISO(bot.createdAt), now) + (bot.routinesCompleted ?? 0),
              runsSettledThrough: now.toISOString(),
            };
          }
          const added = scheduledCompletions(bot, parseISO(bot.runsSettledThrough), now);
          if (!added) return bot;
          changed = true;
          return {
            ...bot,
            routinesCompleted: (bot.routinesCompleted ?? 0) + added,
            runsSettledThrough: now.toISOString(),
          };
        });
        if (changed) set({ bots });
      },
      retireBot: (id, now) => {
        const bot = get().bots.find((item) => item.id === id);
        if (!bot) return "missing";
        const stage = stageFor(bot.createdAt, now);
        if (stageRank(stage) < 1) {
          set({
            bots: get().bots.filter((item) => item.id !== id),
            openBotId: get().openBotId === id ? null : get().openBotId,
          });
          return "released";
        }
        set({
          bots: get().bots.map((item) =>
            item.id === id
              ? { ...item, discontinued: true, discontinuedAt: now.toISOString() }
              : item,
          ),
          openBotId: null,
        });
        return "memoire";
      },
    }),
    {
      name: "grove-calendar-v1",
      skipHydration: true,
      storage: createJSONStorage(() => ({
        getItem: (key) => {
          try {
            return localStorage.getItem(key);
          } catch {
            return null;
          }
        },
        setItem: (key, value) => {
          try {
            localStorage.setItem(key, value);
          } catch {
            // Keep the in-memory count for this session if storage is blocked.
          }
        },
        removeItem: (key) => {
          try {
            localStorage.removeItem(key);
          } catch {
            // Ignore a blocked store.
          }
        },
      })),
      merge: (persisted, current) => {
        const incoming = persisted && typeof persisted === "object" ? { ...(persisted as Record<string, unknown>) } : {};
        delete incoming.railOpen;
        const persistedBots = Array.isArray(incoming.bots) ? (incoming.bots as Bot[]) : current.bots;
        const persistedJots = Array.isArray(incoming.jots) ? (incoming.jots as Jot[]) : current.jots;
        const live = incoming.botsSource === "live" || persistedBots.some((bot) => bot.live);
        const seen = new Set(persistedBots.map((bot) => bot.id));
        const bots = live
          ? persistedBots.filter((bot) => bot.live)
          : [...persistedBots, ...seedBots().filter((bot) => !seen.has(bot.id))];
        return {
          ...current,
          ...incoming,
          jots: stripSeedJots(persistedJots),
          bots,
          botsSource: live ? "live" : "sample",
          liveSnapshot: current.liveSnapshot,
          railOpen: current.railOpen,
          view: incoming.view === "day" || incoming.view === "week" || incoming.view === "month" ? incoming.view : current.view,
        } as typeof current;
      },
      partialize: (state) => ({
        jots: state.jots,
        bots: state.bots,
        view: state.view,
        weekStartsOn: state.weekStartsOn,
        sources: state.sources,
        showSample: state.showSample,
        calendarMode: state.calendarMode,
        selectedCalendarIds: state.selectedCalendarIds,
        showSampleCounts: state.showSampleCounts,
        showSampleTimers: state.showSampleTimers,
        showSampleRunning: state.showSampleRunning,
        showInternalRoutines: state.showInternalRoutines,
        showMailroom: state.showMailroom,
        botsSource: state.botsSource,
        feedOpen: state.feedOpen,
        activityOpen: state.activityOpen,
      }),
    },
  ),
);
