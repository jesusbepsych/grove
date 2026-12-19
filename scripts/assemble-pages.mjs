#!/usr/bin/env node
/**
 * Turn a GROVE_PAGES=1 production build into a static GitHub Pages site.
 * The calendar itself runs in the browser. Live Google Calendar calls need
 * the hosted server, so this snapshot keeps the sample-day fallback.
 */
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const origin = process.env.PAGES_ORIGIN ?? "http://127.0.0.1:8081";
const out = resolve(root, ".output/public");

async function html(pathname) {
  const response = await fetch(new URL(pathname, origin));
  if (!response.ok) {
    throw new Error(`${pathname} returned ${response.status}`);
  }
  const text = await response.text();
  if (!text.includes("Grove") || !text.includes("/grove/assets/")) {
    throw new Error(`${pathname} is not the Grove app shell`);
  }
  return text;
}

const home = await html("/grove/");
const shell = await html("/grove/bots").catch(() => home);
await mkdir(out, { recursive: true });
await cp(resolve(root, ".vercel/output/static"), out, { recursive: true });
await writeFile(resolve(out, "index.html"), home);
await writeFile(resolve(out, "404.html"), shell);
await writeFile(resolve(out, ".nojekyll"), "");
console.log(`[pages] wrote ${out}`);
