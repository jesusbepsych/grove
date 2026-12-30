/** Grove-side bots that are no longer tracked. */

export const GROK_BOT_ID = "0e007f9c-a22a-4303-8c14-a0089a4526b9";
export const X_GROWTH_BUILDER_BOT_ID = "3080200e-c9e9-4992-97c5-7783f0d7e997";

export const EXCLUDED_BOT_IDS = [GROK_BOT_ID, X_GROWTH_BUILDER_BOT_ID] as const;

/** Name match is only for X Growth Builder. Grok Bot is excluded by id so a previous name cannot hide another bot. */
export const EXCLUDED_BOT_NAMES = ["x growth builder"] as const;

export function normalizeExcludedBotName(name: string | null | undefined): string {
  return (name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

export function isExcludedBot(id?: string | null, name?: string | null): boolean {
  const botId = (id ?? "").trim();
  if (botId && (EXCLUDED_BOT_IDS as readonly string[]).includes(botId)) return true;
  const normalized = normalizeExcludedBotName(name);
  return Boolean(normalized) && (EXCLUDED_BOT_NAMES as readonly string[]).includes(normalized);
}

export function excludedBotIdList(): string[] {
  return [...EXCLUDED_BOT_IDS];
}
