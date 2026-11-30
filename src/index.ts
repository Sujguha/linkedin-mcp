#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createServer } from "./server.js";
import { BrowserSession } from "./browser/session.js";
import { logError, logInfo } from "./log.js";

async function main(): Promise<void> {
  const config = loadConfig();

  if (process.argv.includes("--login")) {
    const session = new BrowserSession(config);
    const result = await session.login();
    logInfo(result.loggedIn ? "Login saved." : "Login was not completed.");
    process.exit(result.loggedIn ? 0 : 1);
  }

  const server = createServer(config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  logInfo("linkedin-mcp server running on stdio.");
}

main().catch((err) => {
  logError("Fatal error", err);
  process.exit(1);
});
