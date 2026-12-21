import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  connectorCallsArePreview,
  isDeployedConnectorRuntime,
  isPublishedConnectorHost,
  resolveConnectorPublicHost,
  resolveGateAppDataBase,
} from "./client.server.ts";

const saved = {
  GROK_PROJECT_ID: process.env.GROK_PROJECT_ID,
  CURSOR_APP_ID: process.env.CURSOR_APP_ID,
  VERCEL: process.env.VERCEL,
  NODE_ENV: process.env.NODE_ENV,
};

afterEach(() => {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("published connector hosts", () => {
  it("recognizes Grok Build and grok.me app hosts", () => {
    assert.equal(isPublishedConnectorHost("grove-d9c0.apps.grok.bot"), true);
    assert.equal(isPublishedConnectorHost("demo.grok.me"), true);
    assert.equal(isPublishedConnectorHost("127.0.0.1"), false);
    assert.equal(isPublishedConnectorHost(null), false);
  });

  it("recovers the public app host when the proxy rewrites Host to Vercel", () => {
    assert.equal(
      resolveConnectorPublicHost({
        forwardedHost: "grove-d9c0.vercel.app",
        host: "grove-d9c0.vercel.app",
        origin: "https://grove-d9c0.apps.grok.bot",
      }),
      "grove-d9c0.apps.grok.bot",
    );
    assert.equal(
      resolveConnectorPublicHost({
        publicHostname: "grove-d9c0.apps.grok.bot",
        forwardedHost: "grove-d9c0.vercel.app",
      }),
      "grove-d9c0.apps.grok.bot",
    );
    assert.equal(
      resolveConnectorPublicHost({
        forwardedHost: "grove-d9c0.vercel.app",
        host: "127.0.0.1",
      }),
      null,
    );
  });

  it("does not treat a production deploy as a preview token wait", () => {
    delete process.env.GROK_PROJECT_ID;
    delete process.env.CURSOR_APP_ID;
    delete process.env.VERCEL;
    process.env.NODE_ENV = "production";
    assert.equal(isDeployedConnectorRuntime(), true);
    assert.equal(connectorCallsArePreview(), false);
    assert.equal(resolveGateAppDataBase(), "https://connectors.grok.me");
  });
});
