import type { Bot, BotRole, Jot, Routine } from "./types";
import { personalityFor } from "./model";

function daysAgo(days: number, hour = 9): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
}

function onDay(offset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function routine(
  id: string,
  title: string,
  days: number[],
  time: string,
  promptPreview: string,
): Routine {
  return { id, title, days, time, enabled: true, paused: false, promptPreview };
}

const WEEKDAYS = [1, 2, 3, 4, 5];

export function routinesFor(role: BotRole, id: string): Routine[] {
  if (role === "research") {
    return [
      routine(
        `${id}-brief`,
        "Morning brief",
        WEEKDAYS,
        "08:00",
        "Scan overnight sources and leave a short brief of what changed.",
      ),
      routine(
        `${id}-sweep`,
        "Source sweep",
        [1, 3, 5],
        "16:30",
        "Collect three sources worth keeping and file why they matter.",
      ),
    ];
  }
  if (role === "writing") {
    return [
      routine(
        `${id}-draft`,
        "Draft block",
        WEEKDAYS,
        "09:30",
        "Move the active draft forward. Do not open new projects.",
      ),
      routine(
        `${id}-edit`,
        "Edit pass",
        [2, 4],
        "15:00",
        "Tighten yesterday's pages. Leave one concrete next cut.",
      ),
    ];
  }
  if (role === "ops") {
    return [
      routine(
        `${id}-inbox`,
        "Inbox triage",
        WEEKDAYS,
        "08:15",
        "Sort what needs a reply, a date, or nothing. Don't invent tasks.",
      ),
      routine(
        `${id}-recap`,
        "Friday recap",
        [5],
        "17:00",
        "List what closed this week and what still needs a person.",
      ),
    ];
  }
  if (role === "wellness") {
    return [
      routine(
        `${id}-check`,
        "Morning check-in",
        [0, 1, 2, 3, 4, 5, 6],
        "07:30",
        "Ask how the body feels and suggest one small kindness.",
      ),
      routine(
        `${id}-wind`,
        "Wind-down",
        [0, 1, 2, 3, 4, 5, 6],
        "20:30",
        "Note what can wait until tomorrow. Keep it to four lines.",
      ),
    ];
  }
  return [
    routine(
      `${id}-sketch`,
      "Sketch hour",
      [1, 3],
      "11:00",
      "Gather visual notes. No finishing. Stop while it's still interesting.",
    ),
    routine(
      `${id}-board`,
      "Mood board",
      [5],
      "14:00",
      "Arrange the week's scraps into one board and name the mood.",
    ),
  ];
}

function bot(
  id: string,
  name: string,
  role: BotRole,
  age: number,
  interactions: number,
  reports: Bot["reports"],
): Bot {
  return {
    id,
    name,
    grokId: id,
    role,
    personality: personalityFor(role),
    createdAt: daysAgo(age, 8),
    interactions,
    routines: routinesFor(role, id),
    reports,
    discontinued: false,
  };
}

export function seedBots(): Bot[] {
  return [
    bot("pip", "Pip", "research", 12, 4, [
      {
        id: "pip-r1",
        at: daysAgo(0, 8),
        summary: "Morning brief stayed short. Two sources, no noise.",
        detail:
          "Pip filed a transit note and a materials paper. Both are tagged for later, neither needs you today.",
      },
      {
        id: "pip-r2",
        at: daysAgo(1, 16),
        summary: "Source sweep found one worth keeping.",
        detail:
          "A field report on neighborhood shade trees. Pip left the link and a one-line reason.",
      },
    ]),
    bot("mara", "Mara", "writing", 128, 11, [
      {
        id: "mara-r1",
        at: daysAgo(0, 9),
        summary: "Draft block moved the second section forward.",
        detail:
          "Mara cut a detour and left the next paragraph started so it is easy to pick up.",
      },
      {
        id: "mara-r2",
        at: daysAgo(2, 15),
        summary: "Edit pass was quiet and useful.",
        detail: "Three sentences tightened. One question left in the margin about the ending.",
      },
    ]),
    bot("otto", "Otto", "ops", 410, 18, [
      {
        id: "otto-r1",
        at: daysAgo(0, 8),
        summary: "Inbox triage cleared the overnight pile.",
        detail:
          "Four notes filed, one reply drafted for you to send, nothing urgent hiding.",
      },
      {
        id: "otto-r2",
        at: daysAgo(6, 17),
        summary: "Friday recap: the errands closed, the form did not.",
        detail:
          "Otto parked the form at the top of next week so it doesn't pretend to be done.",
      },
    ]),
    {
      ...bot("nia", "Nia", "creative", 21, 3, [
        {
          id: "nia-r1",
          at: daysAgo(1, 8),
          summary: "Late brief stayed on the Wednesday and Thursday board.",
          detail: "Nia left two notes from the 8:30 pass. Neither needs a reply today.",
        },
      ]),
      routines: [
        routine(
          "nia-late-brief",
          "Late brief",
          [3, 4],
          "08:30",
          "Scan the morning board and leave one late note.",
        ),
      ],
    },
    {
      ...bot("lumen", "Lumen", "wellness", 9, 2, [
        {
          id: "lumen-r1",
          at: daysAgo(0, 8),
          summary: "Second 8:30 check-in stayed short.",
          detail: "Lumen asked one question and stopped.",
        },
      ]),
      routines: [
        routine(
          "lumen-check",
          "Late check-in",
          [3, 4],
          "08:30",
          "Ask how the morning feels. Keep it to one line.",
        ),
      ],
    },
  ];
}

export function findKnownBot(query: string): Bot | null {
  const key = query.trim().toLowerCase();
  if (!key) return null;
  return (
    seedBots().find(
      (bot) =>
        bot.id.toLowerCase() === key ||
        bot.grokId.toLowerCase() === key ||
        bot.name.toLowerCase() === key,
    ) ?? null
  );
}

export function seedJots(): Jot[] {
  return [
    {
      id: "jot-fern",
      title: "Water the fern",
      date: onDay(0),
      repeat: "daily",
      done: false,
      completedOn: [],
    },
    {
      id: "jot-books",
      title: "Return library books",
      date: onDay(1),
      repeat: "none",
      done: false,
      completedOn: [],
    },
    {
      id: "jot-landlord",
      title: "Call the landlord",
      date: onDay(4),
      repeat: "none",
      done: false,
      completedOn: [],
    },
    {
      id: "jot-bag",
      title: "Pack the overnight bag",
      date: onDay(11),
      repeat: "none",
      done: false,
      completedOn: [],
    },
  ];
}
