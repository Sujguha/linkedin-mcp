import { z } from "zod";
import type { ToolDefinition } from "../server.js";
import { linkList } from "./report.js";

const schema = {
  query: z.string().min(1).describe("Job keywords, e.g. a title or skill."),
  location: z.string().optional().describe("Optional location filter, e.g. 'Remote' or a city name."),
  limit: z.number().int().min(1).max(25).default(10).describe("Maximum number of results."),
};

export const searchJobs: ToolDefinition<typeof schema> = {
  name: "search_jobs",
  title: "Search jobs",
  description: "Finds job postings on LinkedIn by keyword and optional location.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const results = await ctx.client.searchJobs(args.query, args.location, args.limit);
    return {
      structuredContent: { query: args.query, location: args.location ?? null, results },
      text: linkList(`Jobs matching "${args.query}"${args.location ? ` in ${args.location}` : ""}`, results),
    };
  },
};
