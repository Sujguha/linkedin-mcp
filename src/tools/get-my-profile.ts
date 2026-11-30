import type { ToolDefinition } from "../server.js";
import { listSection } from "./report.js";

export const getMyProfile: ToolDefinition<Record<string, never>> = {
  name: "get_my_profile",
  title: "Get my profile",
  description: "Reads your own LinkedIn profile: headline, location, about, experience, education, skills.",
  inputSchema: {},
  readOnlyHint: true,
  destructiveHint: false,
  async handler(_args, ctx) {
    const profile = await ctx.client.myProfile();
    const text = [
      `## ${profile.name ?? "Your profile"}`,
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
