export const BOT_DISPLAY_NAME_MAX = 80;

export function normalizeBotDisplayName(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim().slice(0, BOT_DISPLAY_NAME_MAX);
  return trimmed ? trimmed : null;
}

export function shownBotName(syncedName: string, displayName?: string | null): string {
  const custom = displayName?.trim();
  return custom ? custom : syncedName;
}
