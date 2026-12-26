import { MAIL_PERSONAS, type MailPersona } from "./mail.ts";

/** Default Mailroom courier names shown on the stage. */
export const MAIL_CHARACTER_DEFAULT_NAMES: Record<MailPersona, string> = {
  everyday: "Everyday",
  scholar: "Scholar",
  studio: "Studio",
};

/** Soft cap for a custom courier name. */
export const MAIL_CHARACTER_NAME_MAX = 20;

/**
 * Wait this long after a house click before treating it as a single click.
 * Short enough to stay snappy, long enough to catch a double-click or double-tap.
 */
export const MAIL_HOUSE_CLICK_DELAY_MS = 240;

export type MailCharacterNamePlacement = "house" | "courier";

export type MailHouseClickKind = "pending" | "double";

export type MailHouseClickScheduler = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
};

export function isMailPersona(value: string): value is MailPersona {
  return (MAIL_PERSONAS as readonly string[]).includes(value);
}

export function defaultMailCharacterName(persona: MailPersona): string {
  return MAIL_CHARACTER_DEFAULT_NAMES[persona];
}

/** Collapse whitespace and trim. Does not enforce the length cap. */
export function trimMailCharacterName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Validate a proposed courier name.
 * Empty names are rejected. Names longer than the cap are rejected.
 */
export function parseMailCharacterName(value: unknown): { ok: true; name: string } | { ok: false; error: string } {
  if (typeof value !== "string") return { ok: false, error: "Name must be text." };
  const name = trimMailCharacterName(value);
  if (!name) return { ok: false, error: "Name cannot be empty." };
  if (name.length > MAIL_CHARACTER_NAME_MAX) {
    return { ok: false, error: `Name must be ${MAIL_CHARACTER_NAME_MAX} characters or fewer.` };
  }
  return { ok: true, name };
}

/** Use a stored custom name when it is valid; otherwise fall back to the persona default. */
export function resolveMailCharacterName(persona: MailPersona, stored: string | null | undefined): string {
  if (typeof stored !== "string") return defaultMailCharacterName(persona);
  const parsed = parseMailCharacterName(stored);
  return parsed.ok ? parsed.name : defaultMailCharacterName(persona);
}

/** Persist null when the chosen name is the default, so later default changes still apply. */
export function storedMailCharacterName(persona: MailPersona, name: string): string | null {
  const parsed = parseMailCharacterName(name);
  if (!parsed.ok) return null;
  return parsed.name === defaultMailCharacterName(persona) ? null : parsed.name;
}

export function mailCharacterNamePlacement(inside: boolean): MailCharacterNamePlacement {
  return inside ? "house" : "courier";
}

export function readMailRenameInput(payload: unknown): {
  persona: MailPersona;
  name: string | null;
  reset: boolean;
} {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("Rename needs a persona and a name.");
  }
  const body = payload as { persona?: unknown; name?: unknown; reset?: unknown };
  if (typeof body.persona !== "string" || !isMailPersona(body.persona)) {
    throw new Error("Unknown mail courier.");
  }
  if (body.reset === true) {
    return { persona: body.persona, name: null, reset: true };
  }
  const parsed = parseMailCharacterName(body.name);
  if (!parsed.ok) throw new Error(parsed.error);
  return { persona: body.persona, name: storedMailCharacterName(body.persona, parsed.name), reset: false };
}

/**
 * Distinguish a single house click from a double-click without firing the
 * single-click action first. The second click inside the window cancels it.
 */
export function createMailHouseClickGate(options?: {
  delayMs?: number;
  scheduler?: MailHouseClickScheduler;
}) {
  const delayMs = options?.delayMs ?? MAIL_HOUSE_CLICK_DELAY_MS;
  const scheduler = options?.scheduler ?? {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  };
  let timer: unknown = null;
  let lastAt = 0;

  function clearPending() {
    if (timer != null) {
      scheduler.clearTimeout(timer);
      timer = null;
    }
  }

  return {
    delayMs,
    click(now: number, handlers: { onSingle: () => void; onDouble: () => void }): MailHouseClickKind {
      if (lastAt > 0 && now - lastAt <= delayMs) {
        clearPending();
        lastAt = 0;
        handlers.onDouble();
        return "double";
      }
      clearPending();
      lastAt = now;
      timer = scheduler.setTimeout(() => {
        timer = null;
        lastAt = 0;
        handlers.onSingle();
      }, delayMs);
      return "pending";
    },
    cancel() {
      clearPending();
      lastAt = 0;
    },
  };
}
