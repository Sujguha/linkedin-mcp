import { z } from "zod";
import type { ToolDefinition } from "../server.js";

const schema = {
  text: z.string().min(1).max(3000).describe("The post text to publish to your LinkedIn feed."),
  confirm: z
    .boolean()
    .default(false)
    .describe("Set true to actually publish. Leave false (default) to preview first."),
};

export const createPost: ToolDefinition<typeof schema> = {
  name: "create_post",
  title: "Create post",
  description:
    "Publishes a post to your LinkedIn feed. Always previews first: call with confirm=false to see what would be posted, then confirm=true to publish.",
  inputSchema: schema,
  readOnlyHint: false,
  destructiveHint: false,
  async handler(args, ctx) {
    if (!args.confirm) {
      return {
        structuredContent: { applied: false, text: args.text },
        text: `**Preview — nothing posted yet**\n\n${args.text}\n\nCall again with \`confirm: true\` to publish.`,
      };
    }

    await ctx.client.createPost(args.text);
    return {
      structuredContent: { applied: true, text: args.text },
      text: "Post published.",
    };
  },
};
