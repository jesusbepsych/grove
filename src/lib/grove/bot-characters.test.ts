import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  BOT_CHARACTERS,
  botCharacterSrc,
  grovePublicUrl,
  resolveBotCharacter,
} from "./bot-characters.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const botsDir = join(root, "public/bots");

const EXPECTED_HASHES: Record<string, string> = {
  "bramble.webp": "e73aeb6ed78968ca067a81306fd0c6ddb9b7e664aa843ef5374accea44681af0",
  "snip.webp": "fc9fccc009e9ae5aa8e2f96b96472b8f218f3f5b8a9d7a277bc53593fa997dbc",
  "ember.webp": "5b00e7e4bdca6009ef80c3a2faea52443817cee4b86c8d1a231dc470a850fdfc",
  "ledger.webp": "656afc13eb309d796b14365db3758a1e6884ceec4ee16fe029fe7fa6321e5d70",
  "pippin.webp": "f802dc9deb05e7c2ccbbc3fc996275d958e984ff7b749ec6a16f8204d539016d",
  "moss.webp": "0bc6a9b34bc061c4be8248d1a7f1010b4eb9c6e26081ef243d47cdb755d94928",
  "tallow.webp": "5c62844957e957f8a328319af10de43ab6665b5ed086b55e578195226f4660dc",
};

describe("illustrated bot characters", () => {
  it("maps the seven Grove production bots to their original illustrated cast", () => {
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
  });

  it("deterministically assigns unknown and seed bots to one of the seven characters", () => {
    const seeds = ["Pip", "Mara", "Otto", "Nia", "Lumen", "Sol", "New Bot"];
    const ids = new Set(BOT_CHARACTERS.map((character) => character.id));
    for (const name of seeds) {
      const first = resolveBotCharacter({ name, id: name.toLowerCase() });
      const second = resolveBotCharacter({ name, id: name.toLowerCase() });
      assert.equal(first.id, second.id);
      assert.equal(ids.has(first.id), true);
      assert.match(first.src, /^\/bots\/(bramble|snip|ember|ledger|pippin|moss|tallow)\.webp$/);
    }
    assert.equal(resolveBotCharacter("Pip").id, resolveBotCharacter({ name: "Pip" }).id);
  });

  it("keeps decoded WebP sprites and removes every base64 staging file", () => {
    const files = readdirSync(botsDir);
    assert.equal(files.some((file) => file.endsWith(".webp.b64") || file.endsWith(".b64")), false);
    for (const [file, hash] of Object.entries(EXPECTED_HASHES)) {
      assert.equal(files.includes(file), true);
      const digest = createHash("sha256").update(readFileSync(join(botsDir, file))).digest("hex");
      assert.equal(digest, hash);
    }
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
    assert.match(robot, /robot-sprite/);
    assert.match(robot, /object-fit|robot-sprite/);
    assert.doesNotMatch(robot, /function ResearchHead/);
    assert.doesNotMatch(robot, /<svg/);
    assert.match(motion, /tickRobot/);
    assert.match(motion, /transform-origin|robot-actor/);
    assert.match(styles, /transform-origin:\s*50% 94%/);
    assert.match(styles, /prefers-reduced-motion: reduce[\s\S]*\.robot \.robot-actor/);
    assert.match(styles, /object-fit:\s*contain/);
  });
});
