import { z } from "zod";
import type { ToolDefinition } from "../server.js";
import { linkList } from "./report.js";

const schema = {
  query: z.string().min(1).describe("Keywords to search people by, e.g. a name, title, or company."),
  limit: z.number().int().min(1).max(25).default(10).describe("Maximum number of results."),
};

export const searchPeople: ToolDefinition<typeof schema> = {
  name: "search_people",
  title: "Search people",
  description: "Finds people on LinkedIn by keyword and returns links to their profiles.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const results = await ctx.client.searchPeople(args.query, args.limit);
    return {
      structuredContent: { query: args.query, results },
      text: linkList(`People matching "${args.query}"`, results),
    };
  },
};
