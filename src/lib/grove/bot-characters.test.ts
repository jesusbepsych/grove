import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BOT_CHARACTERS,
  BOT_CHARACTER_IDS,
  BOT_SIGNATURE_COLORS,
  botCharacterSrc,
  botSignatureColor,
  botSignatureRingPx,
  grovePublicUrl,
  resolveBotCharacter,
} from "./bot-characters.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const botsDir = join(root, "public/bots");

const EXPECTED_HASHES: Record<string, string> = {
  "bramble.webp": "1749b37999d6dcd4e99594ea4a8e81a5cc56024b8e33403ff6df84571fd4f16a",
  "snip.webp": "ceab4af756c37a816b42162ab5b1795d9ce6d597fb71ca998049addfe0a06fc9",
  "ember.webp": "966534819a38aa1088f14a6164e3c0520c223db81a02a6133907e0c69c6c7335",
  "ledger.webp": "3f56b5a33d11177a4d3b3042920631923ce58446336c15582491a25dc0254cba",
  "pippin.webp": "992666e857a0d7f3a3c1f485f780848b215f25e077403c045a4ee12e94017c63",
  "moss.webp": "eb3355f23319011b2f748ad0d82e51b559d3ba73054237f19099cd0fc78c6b36",
  "tallow.webp": "e558fb67fcf9cde222d49b350f90b9d4975a27e7d6290af7c7e03806435f6e5e",
  "riffle.webp": "5618b10675597188359d80f8cf2eb19792ac9003e3e6ee8bc5fe8134f2d02b10",
};

describe("illustrated bot characters", () => {
  it("maps the eight Grove production bots to their original illustrated cast", () => {
    assert.equal(resolveBotCharacter("Dashboard PRODUCTION3").id, "bramble");
    assert.equal(resolveBotCharacter({ name: "Dashboard PRODUCTION3", id: "dash" }).id, "bramble");
    assert.equal(resolveBotCharacter("dashboard").id, "bramble");
    assert.equal(resolveBotCharacter("bramble").id, "bramble");

    assert.equal(resolveBotCharacter("Clipping PRODUCTION").id, "snip");
    assert.equal(resolveBotCharacter("clipping").id, "snip");
    assert.equal(resolveBotCharacter("snip").id, "snip");

    assert.equal(resolveBotCharacter("RageBait Vid PRODUCTION").id, "ember");
    assert.equal(resolveBotCharacter("ragebait").id, "ember");
    assert.equal(resolveBotCharacter("rage").id, "ember");
    assert.equal(resolveBotCharacter("ember").id, "ember");

    assert.equal(resolveBotCharacter("Invoices PRODUCTION").id, "ledger");
    assert.equal(resolveBotCharacter("invoices").id, "ledger");
    assert.equal(resolveBotCharacter("invoice").id, "ledger");
    assert.equal(resolveBotCharacter("ledger").id, "ledger");

    assert.equal(resolveBotCharacter("SHORTS REVIEWER").id, "pippin");
    assert.equal(resolveBotCharacter("shorts").id, "pippin");
    assert.equal(resolveBotCharacter("reviewer").id, "pippin");
    assert.equal(resolveBotCharacter("pippin").id, "pippin");

    assert.equal(resolveBotCharacter("Vigil SEO Admin").id, "moss");
    assert.equal(resolveBotCharacter("vigil").id, "moss");
    assert.equal(resolveBotCharacter("seo").id, "moss");
    assert.equal(resolveBotCharacter("moss").id, "moss");

    assert.equal(resolveBotCharacter("Grok Bot").id, "tallow");
    assert.equal(resolveBotCharacter("grok").id, "tallow");
    assert.equal(resolveBotCharacter("tallow").id, "tallow");

    assert.equal(resolveBotCharacter("Bot Schedule SHUFFLER").id, "riffle");
    assert.equal(resolveBotCharacter("schedule shuffler").id, "riffle");
    assert.equal(resolveBotCharacter("riffle").id, "riffle");
    assert.equal(resolveBotCharacter({ name: "Bot Schedule SHUFFLER", id: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8" }).id, "riffle");
    assert.equal(resolveBotCharacter({ grokId: "4a1cc3f2-eb64-4aa1-8c1d-5cb4aa974de8" }).id, "riffle");
  });

  it("deterministically assigns unknown and seed bots to one of the eight characters", () => {
    const seeds = ["Pip", "Mara", "Otto", "Nia", "Lumen", "Sol", "New Bot"];
    const ids = new Set(BOT_CHARACTERS.map((character) => character.id));
    for (const name of seeds) {
      const first = resolveBotCharacter({ name, id: name.toLowerCase() });
      const second = resolveBotCharacter({ name, id: name.toLowerCase() });
      assert.equal(first.id, second.id);
      assert.equal(ids.has(first.id), true);
      assert.match(first.src, /^\/bots\/(bramble|snip|ember|ledger|pippin|moss|tallow|riffle)\.webp$/);
    }
    assert.equal(resolveBotCharacter("Pip").id, resolveBotCharacter({ name: "Pip" }).id);
  });

  it("keeps decoded WebP sprites and removes every base64 staging file", () => {
    const files = readdirSync(botsDir);
    assert.equal(files.some((file) => file.endsWith(".webp.b64") || file.endsWith(".b64")), false);
    assert.equal(readdirSync(join(root, "public")).includes("bots-fierce"), false);
    for (const [file, hash] of Object.entries(EXPECTED_HASHES)) {
      assert.equal(files.includes(file), true);
      const digest = createHash("sha256").update(readFileSync(join(botsDir, file))).digest("hex");
      assert.equal(digest, hash);
    }
  });

  it("pins a distinct Home signature color for each illustrated bot", () => {
    assert.deepEqual(BOT_SIGNATURE_COLORS, {
      bramble: "#D4922A",
      ember: "#D64626",
      pippin: "#64B536",
      snip: "#5142A8",
      ledger: "#823F6D",
      tallow: "#1C7D82",
      moss: "#8CA6D4",
      riffle: "#D9577F",
    });
    assert.equal(new Set(Object.values(BOT_SIGNATURE_COLORS)).size, BOT_CHARACTER_IDS.length);
    for (const id of BOT_CHARACTER_IDS) {
      assert.equal(botSignatureColor(id), BOT_SIGNATURE_COLORS[id]);
    }
    assert.equal(botSignatureRingPx(16), 1);
    assert.equal(botSignatureRingPx(20), 1);
    assert.equal(botSignatureRingPx(24), 1.5);
    assert.equal(botSignatureRingPx(48), 1.5);
  });

  it("prefixes public sprite URLs for GitHub Pages and path-based previews", () => {
    const bramble = resolveBotCharacter("Bramble");
    assert.equal(botCharacterSrc(bramble, { baseUrl: "/" }), "/bots/bramble.webp");
    assert.equal(botCharacterSrc(bramble, { baseUrl: "/grove/" }), "/grove/bots/bramble.webp");
    assert.equal(
      grovePublicUrl("/bots/bramble.webp", {
        baseUrl: "/",
        hostname: "preview.grokgsac.com",
        pathname: "/hds-up68yqz8egcm-6014-7b575/bots",
      }),
      "/hds-up68yqz8egcm-6014-7b575/bots/bramble.webp",
    );
  });

  it("renders illustrated sprites from robot.tsx instead of geometric SVG bodies", () => {
    const robot = readFileSync(new URL("../../components/grove/robot.tsx", import.meta.url), "utf8");
    const motion = readFileSync(new URL("../../components/grove/motion.ts", import.meta.url), "utf8");
    const styles = readFileSync(new URL("../../styles.css", import.meta.url), "utf8");
    assert.match(robot, /resolveBotCharacter/);
    assert.match(robot, /FluidBotCanvas/);
    const fluid = readFileSync(new URL("../../components/grove/fluid-bot-canvas.tsx", import.meta.url), "utf8");
    assert.match(fluid, /botWalkClipFor/);
    assert.match(fluid, /fluid-bot-walk/);
    assert.match(robot, /robot-actor/);
    assert.match(robot, /robot-flourish/);
    assert.match(robot, /robot-landmarks/);
    assert.doesNotMatch(robot, /function ResearchHead/);
    assert.doesNotMatch(robot, /<svg/);
    assert.match(motion, /tickRobot/);
    assert.match(motion, /data-fluid-bot/);
    assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*\.robot \.robot-actor/);
    assert.match(styles, /object-fit:\s*contain/);
    assert.match(styles, /\.fluid-bot/);
  });
});
