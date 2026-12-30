import { previewPathPrefix } from "../preview-path-prefix.ts";

export const BOT_CHARACTER_IDS = [
  "bramble",
  "snip",
  "ember",
  "ledger",
  "pippin",
  "moss",
  "tallow",
  "riffle",
] as const;

export type BotCharacterId = (typeof BOT_CHARACTER_IDS)[number];

export type BotMoteKind = "lantern" | "snip" | "spark" | "quill" | "check" | "mist" | "chime" | "card";

export type BotCharacter = {
  id: BotCharacterId;
  name: string;
  title: string;
  src: `/bots/${BotCharacterId}.webp`;
  aliases: readonly string[];
  mote: BotMoteKind;
  moteColor: string;
  auraColor: string;
};

/** Home calendar signature accents. Distinct from mote/aura colors used by the sprite engine. */
export const BOT_SIGNATURE_COLORS: Record<BotCharacterId, string> = {
  bramble: "#D4922A",
  ember: "#D64626",
  pippin: "#64B536",
  snip: "#5142A8",
  ledger: "#823F6D",
  tallow: "#1C7D82",
  moss: "#8CA6D4",
  riffle: "#D9577F",
};

export const BOT_CHARACTERS: readonly BotCharacter[] = [
  {
    id: "bramble",
    name: "Bramble",
    title: "Badger Lantern-Keeper",
    src: "/bots/bramble.webp",
    aliases: ["dashboard", "bramble", "dashboard production3", "dashboard production"],
    mote: "lantern",
    moteColor: "#e8a04a",
    auraColor: "rgba(232, 160, 74, 0.38)",
  },
  {
    id: "snip",
    name: "Snip",
    title: "Indigo Magpie Editor",
    src: "/bots/snip.webp",
    aliases: ["clipping", "snip", "clipping production"],
    mote: "snip",
    moteColor: "#7dcea0",
    auraColor: "rgba(196, 112, 74, 0.32)",
  },
  {
    id: "ember",
    name: "Ember",
    title: "Imp-Fox Director",
    src: "/bots/ember.webp",
    aliases: ["ragebait", "rage", "ember", "ragebait vid", "ragebait vid production"],
    mote: "spark",
    moteColor: "#f0c14a",
    auraColor: "rgba(240, 193, 74, 0.4)",
  },
  {
    id: "ledger",
    name: "Ledger",
    title: "Barn-Owl Bursar",
    src: "/bots/ledger.webp",
    aliases: ["invoices", "invoice", "ledger", "invoices production"],
    mote: "quill",
    moteColor: "#d4b06a",
    auraColor: "rgba(232, 214, 168, 0.42)",
  },
  {
    id: "pippin",
    name: "Pippin",
    title: "Moss Tree-Frog Critic",
    src: "/bots/pippin.webp",
    aliases: ["shorts", "reviewer", "pippin", "shorts reviewer"],
    mote: "check",
    moteColor: "#3cb8b0",
    auraColor: "rgba(60, 184, 176, 0.34)",
  },
  {
    id: "moss",
    name: "Moss",
    title: "Luna-Moth Archivist",
    src: "/bots/moss.webp",
    aliases: ["vigil", "seo", "moss", "vigil seo", "vigil seo admin"],
    mote: "mist",
    moteColor: "#7dcdc4",
    auraColor: "rgba(125, 205, 196, 0.36)",
  },
  {
    id: "tallow",
    name: "Tallow",
    title: "Clockwork-Shell Tortoise Timekeeper",
    src: "/bots/tallow.webp",
    aliases: ["grok", "tallow", "grok bot"],
    mote: "chime",
    moteColor: "#c4a15a",
    auraColor: "rgba(196, 161, 90, 0.38)",
  },
  {
    id: "riffle",
    name: "Riffle",
    title: "Jackrabbit Card-Dealer",
    src: "/bots/riffle.webp",
    aliases: [
      "riffle",
      "bot schedule shuffler",
      "schedule shuffler",
      "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8",
    ],
    mote: "card",
    moteColor: "#d9577f",
    auraColor: "rgba(217, 87, 127, 0.36)",
  },
];

const CHARACTER_BY_ID = new Map(BOT_CHARACTERS.map((character) => [character.id, character]));

export type BotCharacterQuery =
  | string
  | {
      name?: string | null;
      id?: string | null;
      grokId?: string | null;
    };

export function normalizeBotKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactBotKey(value: string): string {
  return normalizeBotKey(value).replace(/\s+/g, "");
}

function tokensOf(value: string): string[] {
  const normalized = normalizeBotKey(value);
  return normalized ? normalized.split(" ") : [];
}

function queryParts(query: BotCharacterQuery): string[] {
  if (typeof query === "string") return query.trim() ? [query] : [];
  return [query.name, query.id, query.grokId].filter((part): part is string => Boolean(part && part.trim()));
}

function aliasScore(haystack: string, alias: string): number {
  const compactHay = compactBotKey(haystack);
  const compactAlias = compactBotKey(alias);
  if (!compactHay || !compactAlias) return 0;
  if (compactHay === compactAlias) return 1000 + compactAlias.length;
  const tokens = tokensOf(haystack);
  if (tokens.includes(normalizeBotKey(alias)) || tokens.includes(compactAlias)) return 800 + compactAlias.length;
  if (compactAlias.length >= 4 && compactHay.includes(compactAlias)) return 400 + compactAlias.length;
  if (compactAlias.length < 4 && tokens.some((token) => token === compactAlias || token.startsWith(compactAlias))) {
    return 300 + compactAlias.length;
  }
  return 0;
}

function matchKnownCharacter(parts: string[]): BotCharacter | null {
  let best: { character: BotCharacter; score: number } | null = null;
  for (const part of parts) {
    for (const character of BOT_CHARACTERS) {
      const idScore = aliasScore(part, character.id);
      if (idScore && (!best || idScore > best.score)) best = { character, score: idScore };
      for (const alias of character.aliases) {
        const score = aliasScore(part, alias);
        if (score && (!best || score > best.score)) best = { character, score };
      }
    }
  }
  return best?.character ?? null;
}

export function hashBotKey(value: string): number {
  let hash = 2166136261;
  const key = compactBotKey(value) || "grove";
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function fallbackBotCharacter(query: BotCharacterQuery): BotCharacter {
  const parts = queryParts(query);
  const seed = parts.join("|") || "grove";
  const index = hashBotKey(seed) % BOT_CHARACTERS.length;
  return BOT_CHARACTERS[index]!;
}

export function matchKnownBotCharacter(query: BotCharacterQuery): BotCharacter | null {
  return matchKnownCharacter(queryParts(query));
}

export function resolveBotCharacter(query: BotCharacterQuery): BotCharacter {
  const parts = queryParts(query);
  return matchKnownCharacter(parts) ?? fallbackBotCharacter(query);
}

export function botCharacterById(id: string): BotCharacter | undefined {
  return CHARACTER_BY_ID.get(id as BotCharacterId);
}

export function botSignatureColor(query: BotCharacterQuery): string {
  return BOT_SIGNATURE_COLORS[resolveBotCharacter(query).id];
}

export function botSignatureRingPx(sizePx: number): number {
  return sizePx <= 20 ? 1 : 1.5;
}

export function grovePublicUrl(
  path: string,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string {
  const base =
    options?.baseUrl ??
    (typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/");
  const normalizedBase = base.endsWith("/") ? base : `${base}/`;
  const clean = path.replace(/^\//, "");
  let href = `${normalizedBase}${clean}`;
  const hostname =
    options?.hostname ?? (typeof window !== "undefined" ? window.location.hostname : undefined);
  const pathname =
    options?.pathname ?? (typeof window !== "undefined" ? window.location.pathname : undefined);
  if (hostname && pathname) {
    const prefix = previewPathPrefix(hostname, pathname);
    if (prefix && !href.startsWith(`${prefix}/`) && href !== prefix) {
      href = `${prefix}${href.startsWith("/") ? href : `/${href}`}`;
    }
  }
  return href;
}

export function botCharacterSrc(
  character: BotCharacter,
  options?: {
    baseUrl?: string;
    hostname?: string;
    pathname?: string;
  },
): string {
  return grovePublicUrl(character.src, options);
}
