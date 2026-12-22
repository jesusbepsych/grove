import { ROLE_BLURB } from "./model.ts";
import type { Bot, BotRole } from "./types.ts";

export const BOT_DESCRIPTOR_MAX = 80;

export function normalizeBotDescriptor(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim().slice(0, BOT_DESCRIPTOR_MAX);
  return trimmed ? trimmed : null;
}

export function defaultBotDescriptor(role: BotRole): string {
  return ROLE_BLURB[role];
}

export function botDescriptorText(bot: Pick<Bot, "role" | "descriptor">): string {
  const custom = bot.descriptor?.trim();
  return custom ? custom : defaultBotDescriptor(bot.role);
}
