import type { ToolDefinition } from "../server.js";

export const getSessionStatus: ToolDefinition<Record<string, never>> = {
  name: "get_session_status",
  title: "Get session status",
  description:
    "Check whether a LinkedIn login is saved for this server, without opening a browser.",
  inputSchema: {},
  readOnlyHint: true,
  destructiveHint: false,
  async handler(_args, ctx) {
    const loggedIn = ctx.session.hasSavedLogin();
    return {
      structuredContent: { loggedIn, statePath: ctx.session.storageStatePath() },
      text: loggedIn
        ? `Signed in. Saved login state at \`${ctx.session.storageStatePath()}\`.`
        : "Not signed in. Run `linkedin-mcp --login` to sign in.",
    };
  },
};
