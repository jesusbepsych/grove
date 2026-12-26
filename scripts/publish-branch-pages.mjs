#!/usr/bin/env node
/**
 * GitHub Pages for this repo is "Deploy from branch / main / root" and the
 * token cannot switch it to Actions. Copy the assembled site onto the branch
 * root, with .nojekyll, so that source serves the app instead of the README.
 */
import { cp, mkdir, readdir, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const site = resolve(root, ".output/public");
const names = ["index.html", "404.html", ".nojekyll", "favicon.svg", "og.jpg", "assets", "__grok", "bots", "mailroom", "marketplace", "memoire", "settings", "ledger"];

const present = new Set(await readdir(site));
if (!present.has("index.html")) throw new Error("missing .output/public/index.html — run the pages build first");

for (const name of names) {
  if (!present.has(name)) continue;
  const dest = resolve(root, name);
  await rm(dest, { recursive: true, force: true });
  await mkdir(dirname(dest), { recursive: true });
  await cp(resolve(site, name), dest, { recursive: true });
}

console.log("[pages] copied the app onto the branch root");
