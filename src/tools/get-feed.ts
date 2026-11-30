import { z } from "zod";
import type { ToolDefinition } from "../server.js";

const schema = {
  limit: z.number().int().min(1).max(25).default(10).describe("Maximum number of posts to return."),
};

export const getFeed: ToolDefinition<typeof schema> = {
  name: "get_feed",
  title: "Get home feed",
  description: "Reads recent post snippets from your LinkedIn home feed.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const posts = await ctx.client.feed(args.limit);
    return {
      structuredContent: { posts },
      text:
        posts.length === 0
          ? "_No feed content found._"
          : `**Recent feed posts**\n${posts.map((p) => `- ${p}`).join("\n")}`,
    };
  },
};
