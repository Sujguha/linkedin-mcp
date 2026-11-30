import type { ToolDefinition } from "../server.js";

export const closeSession: ToolDefinition<Record<string, never>> = {
  name: "close_session",
  title: "Close browser session",
  description: "Closes the shared browser without deleting the saved login, freeing its resources.",
  inputSchema: {},
  readOnlyHint: false,
  destructiveHint: false,
  async handler(_args, ctx) {
    await ctx.session.close();
    return {
      structuredContent: { closed: true },
      text: "Browser session closed. The saved login is kept for next time.",
    };
  },
};
