import { z } from "zod";
import type { ToolDefinition } from "../server.js";

const schema = {
  identifier: z.string().min(1).describe("A LinkedIn profile URL or vanity handle to message."),
  text: z.string().min(1).max(8000).describe("The message text to send."),
  confirm: z
    .boolean()
    .default(false)
    .describe("Set true to actually send. Leave false (default) to preview first."),
};

export const sendMessage: ToolDefinition<typeof schema> = {
  name: "send_message",
  title: "Send message",
  description:
    "Sends a LinkedIn message to a profile. Always previews first: call with confirm=false to see what would be sent, then confirm=true to send it.",
  inputSchema: schema,
  readOnlyHint: false,
  destructiveHint: false,
  async handler(args, ctx) {
    if (!args.confirm) {
      return {
        structuredContent: { applied: false, to: args.identifier, text: args.text },
        text: `**Preview — nothing sent yet**\nTo: ${args.identifier}\nMessage: ${args.text}\n\nCall again with \`confirm: true\` to send it.`,
      };
    }

    await ctx.client.sendMessage(args.identifier, args.text);
    return {
      structuredContent: { applied: true, to: args.identifier, text: args.text },
      text: `Message sent to ${args.identifier}.`,
    };
  },
};
