import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("defaults headless to true and derives the storage path from stateDir", () => {
    const config = loadConfig({ LINKEDIN_MCP_STATE_DIR: "/tmp/example-state" });
    expect(config.headless).toBe(true);
    expect(config.stateDir).toBe("/tmp/example-state");
    expect(config.storageStatePath).toBe(path.join("/tmp/example-state", "storage-state.json"));
    expect(config.navTimeoutMs).toBe(20000);
    expect(config.browserChannel).toBe("chrome");
  });

  it("allows clearing the browser channel to use Playwright's bundled Chromium", () => {
    const config = loadConfig({
      LINKEDIN_MCP_STATE_DIR: "/tmp/example-state",
      LINKEDIN_MCP_BROWSER_CHANNEL: "",
    });
    expect(config.browserChannel).toBe("");
  });

  it("parses headless=false and a custom timeout", () => {
    const config = loadConfig({
      LINKEDIN_MCP_STATE_DIR: "/tmp/example-state",
      LINKEDIN_MCP_HEADLESS: "false",
      LINKEDIN_MCP_NAV_TIMEOUT_MS: "5000",
    });
    expect(config.headless).toBe(false);
    expect(config.navTimeoutMs).toBe(5000);
  });
});
