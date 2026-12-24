import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { navItemActive, presentedPathname } from "./presented-path.ts";

describe("presented tab path", () => {
  it("uses the leaf match that is currently painted", () => {
    assert.equal(
      presentedPathname([
        { pathname: "/" },
        { pathname: "/bots" },
      ]),
      "/bots",
    );
    assert.equal(presentedPathname([{ pathname: "/" }]), "/");
    assert.equal(presentedPathname([]), "/");
  });

  it("marks Calendar only on the home path", () => {
    assert.equal(navItemActive("/", "/"), true);
    assert.equal(navItemActive("/bots", "/"), false);
    assert.equal(navItemActive("/bots", "/bots"), true);
    assert.equal(navItemActive("/settings", "/bots"), false);
  });

  it("keeps the shell on the painted route instead of the pending URL", () => {
    const shell = readFileSync(new URL("../../components/grove/shell.tsx", import.meta.url), "utf8");
    assert.match(shell, /presentedPathname/);
    assert.match(shell, /useMatches/);
    assert.doesNotMatch(shell, /state\.location\.pathname/);
  });
});
