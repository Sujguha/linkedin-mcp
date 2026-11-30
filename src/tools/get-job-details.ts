import { z } from "zod";
import type { ToolDefinition } from "../server.js";
import { listSection } from "./report.js";

const schema = {
  jobIdOrUrl: z.string().min(1).describe("A job ID or full LinkedIn job URL."),
};

export const getJobDetails: ToolDefinition<typeof schema> = {
  name: "get_job_details",
  title: "Get job details",
  description: "Reads a job posting's title, company, location, and description.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const job = await ctx.client.jobDetails(args.jobIdOrUrl);
    const text = [
      `## ${job.title ?? "Job posting"}`,
      [job.company, job.location].filter(Boolean).join(" · "),
      listSection("Description", job.description),
      `\n[Open on LinkedIn](${job.url})`,
    ]
      .filter(Boolean)
      .join("\n");
    return { structuredContent: { ...job }, text };
  },
};
