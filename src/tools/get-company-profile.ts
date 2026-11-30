import { z } from "zod";
import type { ToolDefinition } from "../server.js";
import { listSection } from "./report.js";

const schema = {
  identifier: z
    .string()
    .min(1)
    .describe("A LinkedIn company URL or slug (e.g. 'acme-corp')."),
};

export const getCompanyProfile: ToolDefinition<typeof schema> = {
  name: "get_company_profile",
  title: "Get company profile",
  description: "Reads a company's LinkedIn page: name, tagline, and about section.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const company = await ctx.client.companyProfile(args.identifier);
    const text = [
      `## ${company.name ?? args.identifier}`,
      company.tagline ? `_${company.tagline}_` : "",
      listSection("About", company.about),
      `\n[Open on LinkedIn](${company.url})`,
    ]
      .filter(Boolean)
      .join("\n");
    return { structuredContent: { ...company }, text };
  },
};
