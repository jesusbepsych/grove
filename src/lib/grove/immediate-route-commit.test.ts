import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { installImmediateRouteCommit, type ImmediateCommitRouter } from "./immediate-route-commit.ts";

describe("immediate route commit", () => {
  it("runs the route commit in the same turn and keeps the router acknowledgement", async () => {
    const router: ImmediateCommitRouter = {
      startTransition: async () => false,
      _rendered: [],
    };
    installImmediateRouteCommit(router);

    let ran = false;
    const pending = router.startTransition(() => {
      ran = true;
    }, ["next-match"]);
    assert.equal(ran, true);
    assert.equal((router._rendered?.[0] as unknown[] | undefined)?.[0], "next-match");

    router._rendered?.[1]?.(true);
    assert.equal(await pending, true);
  });

  it("does not wrap startTransition twice", () => {
    const router: ImmediateCommitRouter = {
      startTransition: async () => false,
    };
    installImmediateRouteCommit(router);
    const first = router.startTransition;
    installImmediateRouteCommit(router);
    assert.equal(router.startTransition, first);
  });

  it("keeps the immediate commit if the router tries to restore startTransition", async () => {
    const router: ImmediateCommitRouter = {
      startTransition: async () => false,
    };
    installImmediateRouteCommit(router);
    router.startTransition = async () => false;
    let ran = false;
    await Promise.race([
      router.startTransition(() => {
        ran = true;
      }),
      Promise.resolve(),
    ]);
    assert.equal(ran, true);
  });

  it("is installed from the root route so tab switches use it", () => {
    const root = readFileSync(new URL("../../routes/__root.tsx", import.meta.url), "utf8");
    assert.match(root, /installImmediateRouteCommit/);
  });
});
