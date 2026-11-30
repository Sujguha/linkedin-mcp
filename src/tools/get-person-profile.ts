import { z } from "zod";
import type { ToolDefinition } from "../server.js";
import { listSection } from "./report.js";

const schema = {
  identifier: z
    .string()
    .min(1)
    .describe("A LinkedIn profile URL or vanity handle (e.g. 'jane-doe' or '@jane-doe')."),
};

export const getPersonProfile: ToolDefinition<typeof schema> = {
  name: "get_person_profile",
  title: "Get person profile",
  description: "Reads a LinkedIn profile: headline, location, about, experience, education, skills.",
  inputSchema: schema,
  readOnlyHint: true,
  destructiveHint: false,
  async handler(args, ctx) {
    const profile = await ctx.client.personProfile(args.identifier);
    const text = [
      `## ${profile.name ?? args.identifier}`,
      profile.headline ? `_${profile.headline}_` : "",
      profile.location ? `📍 ${profile.location}` : "",
      listSection("About", profile.about),
      listSection("Experience", profile.experience),
      listSection("Education", profile.education),
      listSection("Skills", profile.skills),
      `\n[Open on LinkedIn](${profile.url})`,
    ]
      .filter(Boolean)
      .join("\n");
    return { structuredContent: { ...profile }, text };
  },
};
