export type GrokBotRow = {
  id: string;
  name: string;
  connected: boolean;
  internal: boolean;
  present: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  descriptor: string | null;
  displayName?: string | null;
};

export type GrokRoutineRow = {
  id: string;
  botId: string;
  name: string;
  state: string;
  triggerKind: string;
  cron: string | null;
  timezone: string | null;
  scheduleJson: string | null;
  nextRunAt: string | null;
  lastRunStatus: string | null;
  lastRunAt: string | null;
  runCount: number;
  internal: boolean;
  showInGrove: boolean;
  present: boolean;
  desiredJson: string | null;
  pendingActionId: string | null;
};

export type GrokRunRow = {
  id: string;
  routineId: string;
  botId: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  triggerSource: string | null;
  actionId: string | null;
  summary: string | null;
};

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export type BotActionRow = {
  id: string;
  action: string;
  botId: string | null;
  routineId: string | null;
  payload: { [key: string]: JsonValue };
  status: string;
  resultText: string | null;
  errorMessage: string | null;
  createdAt: string;
  deliveredAt: string | null;
};

export type BotMessageRow = {
  id: string;
  botId: string;
  actionId: string | null;
  direction: string;
  body: string;
  createdAt: string;
};

export type GrokManualRunTally = {
  botId: string;
  routineId: string;
  count: number;
  lastStartedAt: string | null;
};

export type GrokBotsSnapshot = {
  lastSyncedAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  bots: GrokBotRow[];
  routines: GrokRoutineRow[];
  runs: GrokRunRow[];
  actions: BotActionRow[];
  messages: BotMessageRow[];
  manualRuns?: GrokManualRunTally[];
};
