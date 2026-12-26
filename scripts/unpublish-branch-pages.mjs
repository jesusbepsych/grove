#!/usr/bin/env node
/**
 * The published snapshot sits at the repo root so GitHub Pages can serve it.
 * Vite treats a root index.html as the app template, so a later build would
 * keep the previous asset hashes. Remove the snapshot before building.
 */
import { rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const names = ["index.html", "404.html", ".nojekyll", "favicon.svg", "og.jpg", "assets", "figures", "__grok", "bots", "mailroom", "market", "marketplace", "memoire", "settings", "ledger"];

for (const name of names) {
  await rm(resolve(root, name), { recursive: true, force: true });
}

console.log("[pages] removed the branch snapshot before build");
