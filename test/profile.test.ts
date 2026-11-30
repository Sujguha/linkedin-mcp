import { describe, expect, it } from "vitest";
import { buildProfile } from "../src/linkedin/profile.js";
import type { PageSections } from "../src/dom/extract.js";

function page(partial: Partial<PageSections>): PageSections {
  return { lead: [], sections: {}, order: [], ...partial };
}

describe("buildProfile", () => {
  it("reads name, headline, location from the lead lines in order", () => {
    const profile = buildProfile(
      page({ lead: ["Jane Doe", "Senior Engineer at Acme", "San Francisco, CA"] }),
      "https://www.linkedin.com/in/jane-doe/",
    );

    expect(profile.name).toBe("Jane Doe");
    expect(profile.headline).toBe("Senior Engineer at Acme");
    expect(profile.location).toBe("San Francisco, CA");
    expect(profile.url).toBe("https://www.linkedin.com/in/jane-doe/");
  });

  it("maps matching sections and leaves the rest null", () => {
    const profile = buildProfile(
      page({
        lead: ["Jane Doe"],
        order: ["About", "Experience 2010-2024", "Education"],
        sections: {
          About: ["Builds things."],
          "Experience 2010-2024": ["Acme — Engineer"],
          Education: ["State University"],
        },
      }),
      "https://www.linkedin.com/in/jane-doe/",
    );

    expect(profile.about).toEqual(["Builds things."]);
    expect(profile.experience).toEqual(["Acme — Engineer"]);
    expect(profile.education).toEqual(["State University"]);
    expect(profile.skills).toBeNull();
  });

  it("falls back to the first heading as the name when there is no lead text", () => {
    // Some layouts render the person's name as the page's very first
    // heading (e.g. an <h1>) rather than as plain text before any
    // heading, leaving `lead` empty.
    const profile = buildProfile(
      page({
        lead: [],
        order: ["Jane Doe", "About"],
        sections: {
          "Jane Doe": ["Senior Engineer at Acme", "San Francisco, CA", "500+ connections"],
          About: ["Builds things."],
        },
      }),
      "https://www.linkedin.com/in/jane-doe/",
    );

    expect(profile.name).toBe("Jane Doe");
    expect(profile.headline).toBe("Senior Engineer at Acme");
    expect(profile.location).toBe("San Francisco, CA");
    expect(profile.about).toEqual(["Builds things."]);
  });

  it("filters out UI chrome (pronoun badges, verify banners, truncation) mixed into the top card and sections", () => {
    const profile = buildProfile(
      page({
        lead: [],
        order: ["Jane Doe", "About"],
        sections: {
          "Jane Doe": [
            "He/Him",
            "Verify in 2 minutes",
            "Senior Engineer at Acme",
            "San Francisco, CA",
          ],
          About: ["Builds things.", "…", "more", "Top skills"],
        },
      }),
      "https://www.linkedin.com/in/jane-doe/",
    );

    expect(profile.headline).toBe("Senior Engineer at Acme");
    expect(profile.location).toBe("San Francisco, CA");
    expect(profile.about).toEqual(["Builds things.", "Top skills"]);
  });

  it("leaves a field null when its section exists but is empty", () => {
    const profile = buildProfile(
      page({ lead: [], order: ["Skills"], sections: { Skills: [] } }),
      "https://www.linkedin.com/in/jane-doe/",
    );

    expect(profile.skills).toBeNull();
  });
});
