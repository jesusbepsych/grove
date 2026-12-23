export const MAIL_SEARCH_PULSE_MS = 3000;

export type MailSearchPulse = {
  token: number;
  active: boolean;
};

export function idleMailSearchPulse(): MailSearchPulse {
  return { token: 0, active: false };
}

/** Bump the token on every courier tap so the Search button can restart its cue. */
export function triggerMailSearchPulse(previous: MailSearchPulse): MailSearchPulse {
  return { token: previous.token + 1, active: true };
}

export function settleMailSearchPulse(current: MailSearchPulse): MailSearchPulse {
  return { token: current.token, active: false };
}

export function mailSearchPulseDurationMs(): number {
  return MAIL_SEARCH_PULSE_MS;
}
