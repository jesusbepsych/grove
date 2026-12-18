import { create } from "zustand";
import { persist } from "zustand/middleware";
import { stageRank, stageFor } from "./model";
import { routinesFor, seedBots, seedJots } from "./seed";
import type {
  Bot,
  BotRole,
  GEvent,
  Jot,
  RemoteKind,
  Repeat,
  Routine,
  SourceFlags,
  ViewMode,
  WeekStart,
} from "./types";

type GroveState = {
  jots: Jot[];
  bots: Bot[];
  view: ViewMode;
  weekStartsOn: WeekStart;
  sources: SourceFlags;
  showSample: boolean;
  feedOpen: boolean;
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
  setFeedOpen: (feedOpen: boolean) => void;
  setSearchOpen: (searchOpen: boolean) => void;
  setCursor: (cursor: string) => void;
  setSelected: (selected: string) => void;
  setOpenBot: (openBotId: string | null) => void;
  setRemote: (remote: RemoteKind, events: GEvent[], message?: string, loginUrl?: string) => void;
  addJot: (title: string, date: string, repeat: Repeat) => void;
  toggleJot: (id: string, date: string) => void;
  removeJot: (id: string) => void;
  connectBot: (input: { name: string; grokId: string; role: BotRole; createdAt: string }) => string;
  noteInteraction: (id: string) => void;
  applyRoutine: (botId: string, routine: Routine) => void;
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
      feedOpen: true,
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
      setFeedOpen: (feedOpen) => set({ feedOpen }),
      setSearchOpen: (searchOpen) => set({ searchOpen }),
      setCursor: (cursor) => set({ cursor }),
      setSelected: (selected) => set({ selected }),
      setOpenBot: (openBotId) => set({ openBotId }),
      setRemote: (remote, events, message = "", loginUrl = "") =>
        set({ remote, remoteEvents: events, remoteMessage: message, loginUrl }),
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
      removeJot: (id) => set({ jots: get().jots.filter((jot) => jot.id !== id) }),
      connectBot: ({ name, grokId, role, createdAt }) => {
        const id = uid("bot");
        const bot: Bot = {
          id,
          name: name.trim(),
          grokId: grokId.trim() || id,
          role,
          personality: role === "writing" ? "precise" : role === "ops" ? "energetic" : role === "wellness" ? "calm" : "curious",
          createdAt,
          interactions: 1,
          routines: routinesFor(role, id),
          reports: [
            {
              id: uid("report"),
              at: new Date().toISOString(),
              summary: `${name.trim()} connected and pulled a starter schedule.`,
              detail:
                "The routines are a working copy you can retune. Confirming a change applies it to this bot. Prompts stay as they are.",
            },
          ],
          discontinued: false,
        };
        set({ bots: [bot, ...get().bots], openBotId: id });
        return id;
      },
      noteInteraction: (id) =>
        set({
          bots: get().bots.map((bot) =>
            bot.id === id ? { ...bot, interactions: bot.interactions + 1 } : bot,
          ),
        }),
      applyRoutine: (botId, routine) =>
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
                  summary: `${bot.name} applied the new time for ${routine.title}.`,
                  detail: routine.paused
                    ? `${routine.title} is paused. The prompt is unchanged.`
                    : `${routine.title} now runs at ${routine.time}. The prompt is unchanged.`,
                },
                ...bot.reports,
              ].slice(0, 8),
            };
          }),
        }),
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
      partialize: (state) => ({
        jots: state.jots,
        bots: state.bots,
        view: state.view,
        weekStartsOn: state.weekStartsOn,
        sources: state.sources,
        showSample: state.showSample,
        feedOpen: state.feedOpen,
      }),
    },
  ),
);
