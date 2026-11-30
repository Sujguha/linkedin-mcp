import { describe, expect, it } from "vitest";
import { dedupeLinks, isCompanyLink, isJobLink, isProfileLink } from "../src/linkedin/results.js";

describe("dedupeLinks", () => {
  it("drops links with empty text and de-duplicates by URL ignoring query params", () => {
    const result = dedupeLinks(
      [
        { text: "", url: "https://www.linkedin.com/in/jane-doe/" },
        { text: "Jane Doe", url: "https://www.linkedin.com/in/jane-doe/?x=1" },
        { text: "Jane Doe (again)", url: "https://www.linkedin.com/in/jane-doe/" },
        { text: "John Smith", url: "https://www.linkedin.com/in/john-smith/" },
      ],
      10,
    );

    expect(result).toEqual([
      { text: "Jane Doe", url: "https://www.linkedin.com/in/jane-doe/" },
      { text: "John Smith", url: "https://www.linkedin.com/in/john-smith/" },
    ]);
  });

  it("respects the limit", () => {
    const result = dedupeLinks(
      [
        { text: "A", url: "https://www.linkedin.com/in/a/" },
        { text: "B", url: "https://www.linkedin.com/in/b/" },
        { text: "C", url: "https://www.linkedin.com/in/c/" },
      ],
      2,
    );
    expect(result).toHaveLength(2);
  });
});

describe("link classifiers", () => {
  it("recognizes profile, company, and job links", () => {
    expect(isProfileLink("https://www.linkedin.com/in/jane-doe/")).toBe(true);
    expect(isProfileLink("https://www.linkedin.com/company/acme/")).toBe(false);

    expect(isCompanyLink("https://www.linkedin.com/company/acme/")).toBe(true);
    expect(isCompanyLink("https://www.linkedin.com/in/jane-doe/")).toBe(false);

    expect(isJobLink("https://www.linkedin.com/jobs/view/123456/")).toBe(true);
    expect(isJobLink("https://www.linkedin.com/jobs/search/")).toBe(false);
  });
});
