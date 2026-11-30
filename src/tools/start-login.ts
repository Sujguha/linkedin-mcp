import type { ToolDefinition } from "../server.js";

export const startLogin: ToolDefinition<Record<string, never>> = {
  name: "start_login",
  title: "Start LinkedIn login",
  description:
    "Opens a visible browser window on the machine running this server so you can sign in to LinkedIn yourself. Saves the resulting session for later tool calls. Prefer running `linkedin-mcp --login` from a terminal instead when possible, since this call blocks until you finish signing in (up to 5 minutes).",
  inputSchema: {},
  readOnlyHint: false,
  destructiveHint: false,
  async handler(_args, ctx) {
    const result = await ctx.session.login();
    return {
      structuredContent: result,
      text: result.loggedIn
        ? "Signed in and saved the session."
        : "Login did not complete.",
    };
  },
};
