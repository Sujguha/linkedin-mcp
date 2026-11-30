#!/usr/bin/env node
/**
 * Manual smoke test: logs what get_my_profile and get_feed would return,
 * without needing a full MCP client wired up. Run with `npm run try`.
 */
import { loadConfig } from "../src/config.js";
import { BrowserSession } from "../src/browser/session.js";
import { LinkedInClient } from "../src/linkedin/client.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const session = new BrowserSession(config);

  if (!session.hasSavedLogin()) {
    console.error("No saved login found. Run `npm run login` first.");
    process.exit(1);
  }

  const client = new LinkedInClient(session);

  console.log("=== get_my_profile ===");
  console.log(JSON.stringify(await client.myProfile(), null, 2));

  console.log("\n=== get_feed (5 posts) ===");
  console.log(JSON.stringify(await client.feed(5), null, 2));

  await session.close();
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
