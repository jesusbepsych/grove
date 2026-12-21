import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { isPublishedConnectorHost } from "./client.server.ts";

describe("published connector hosts", () => {
  it("recognizes Grok Build and grok.me app hosts", () => {
    assert.equal(isPublishedConnectorHost("grove-d9c0.apps.grok.bot"), true);
    assert.equal(isPublishedConnectorHost("demo.grok.me"), true);
    assert.equal(isPublishedConnectorHost("127.0.0.1"), false);
    assert.equal(isPublishedConnectorHost(null), false);
  });
});
