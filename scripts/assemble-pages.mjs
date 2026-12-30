#!/usr/bin/env node
/**
 * Turn a GROVE_PAGES=1 production build into a static GitHub Pages site.
 * Each route gets its own HTML so a direct link hydrates the page it names.
 */
import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const origin = process.env.PAGES_ORIGIN ?? "http://127.0.0.1:8081";
const out = resolve(root, ".output/public");

const ROUTES = [
  ["/", "index.html"],
  ["/bots", "bots/index.html"],
  ["/projects", "projects/index.html"],
  ["/marketplace", "marketplace/index.html"],
  ["/memoire", "memoire/index.html"],
  ["/settings", "settings/index.html"],
];

function tidy(html) {
  return html.replace(/<link rel="manifest" href="\/__grok\/manifest\.webmanifest">/g, "");
}

async function html(pathname, allowMissing = false) {
  const response = await fetch(new URL(pathname, origin));
  if (!response.ok && !(allowMissing && response.status === 404)) {
    throw new Error(`${pathname} returned ${response.status}`);
  }
  const text = tidy(await response.text());
  if (!text.includes("Grove") || !text.includes("/grove/assets/")) {
    throw new Error(`${pathname} is not the Grove app shell`);
  }
  return text;
}

await mkdir(out, { recursive: true });
await cp(resolve(root, ".vercel/output/static"), out, { recursive: true });

for (const [route, file] of ROUTES) {
  const body = await html(route === "/" ? "/grove/" : `/grove${route}`);
  const dest = resolve(out, file);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, body);
}

const missing = await html("/grove/does-not-exist", true);
if (!missing.includes("Not found")) {
  throw new Error("404 page did not render the Grove not-found view");
}
await writeFile(resolve(out, "404.html"), missing);
await mkdir(resolve(out, "__grok"), { recursive: true });
await writeFile(
  resolve(out, "__grok/manifest.webmanifest"),
  JSON.stringify({
    name: "Grove",
    short_name: "Grove",
    display: "standalone",
    start_url: "/grove/",
    background_color: "#F3EEE4",
    theme_color: "#F3EEE4",
    icons: [{ src: "/grove/__grok/icon-180.png", sizes: "180x180", type: "image/png" }],
  }),
);
await writeFile(resolve(out, ".nojekyll"), "");
console.log(`[pages] wrote ${out}`);
