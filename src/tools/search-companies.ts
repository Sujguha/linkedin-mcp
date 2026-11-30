import { z } from "zod";
import type { ToolDefinition } from "../server.js";
import { linkList } from "./report.js";

const schema = {
  query: z.string().min(1).describe("Keywords to search companies by, e.g. a name or industry."),
  limit: z.number().int().min(1).max(25).default(10).describe("Maximum number of results."),
};

export const searchCompanies: ToolDefinition<typeof schema> = {
  name: "search_companies",
  title: "Search companies",
  description: "Finds companies on LinkedIn by keyword and returns links to their pages.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const results = await ctx.client.searchCompanies(args.query, args.limit);
    return {
      structuredContent: { query: args.query, results },
      text: linkList(`Companies matching "${args.query}"`, results),
    };
  },
};
