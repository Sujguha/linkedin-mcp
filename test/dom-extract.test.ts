import { describe, expect, it } from "vitest";
import { extractSections, findSection, mergeSections, type DomNode } from "../src/dom/extract.js";

function node(partial: Partial<DomNode> & { tag: string }): DomNode {
  // Mirrors browser/serialize.ts: h1-h6 always carry their native heading
  // level, same as the real serializer computes before extractSections
  // ever sees the tree.
  const match = /^h([1-6])$/.exec(partial.tag);
  return {
    role: null,
    headingLevel: match ? Number(match[1]) : null,
    text: "",
    children: [],
    ...partial,
  };
}

describe("extractSections", () => {
  it("collects lead text before the first heading", () => {
    const root = node({
      tag: "main",
      children: [
        node({ tag: "div", text: "Jane Doe" }),
        node({ tag: "div", text: "Senior Engineer at Acme" }),
        node({ tag: "h2", text: "About", children: [] }),
        node({ tag: "div", text: "Builds things." }),
      ],
    });

    const result = extractSections(root);
    expect(result.lead).toEqual(["Jane Doe", "Senior Engineer at Acme"]);
    expect(result.sections["About"]).toEqual(["Builds things."]);
    expect(result.order).toEqual(["About"]);
  });

  it("starts a new section on each heading and groups nested text under it", () => {
    const root = node({
      tag: "main",
      children: [
        node({ tag: "h2", text: "Experience" }),
        node({
          tag: "div",
          children: [node({ tag: "span", text: "Acme — Engineer" })],
        }),
        node({ tag: "h2", text: "Education" }),
        node({ tag: "div", text: "State University" }),
      ],
    });

    const result = extractSections(root);
    expect(result.sections["Experience"]).toEqual(["Acme — Engineer"]);
    expect(result.sections["Education"]).toEqual(["State University"]);
    expect(result.order).toEqual(["Experience", "Education"]);
  });

  it("treats role=heading as a heading boundary even without a native level", () => {
    const root = node({
      tag: "main",
      children: [
        node({ tag: "div", role: "heading", text: "Skills" }),
        node({ tag: "div", text: "TypeScript" }),
      ],
    });

    const result = extractSections(root);
    expect(result.sections["Skills"]).toEqual(["TypeScript"]);
  });

  it("reads a heading's label from nested children when it has no direct text of its own", () => {
    // A heading whose label sits in a child <span> rather than directly on
    // the heading element (a very common real-world pattern) still has to
    // register as a section boundary, not fall through as body text of
    // whatever section came before it.
    const root = node({
      tag: "main",
      children: [
        node({ tag: "h2", children: [node({ tag: "span", text: "Top skills" })] }),
        node({ tag: "div", text: "TypeScript" }),
      ],
    });

    const result = extractSections(root);
    expect(result.order).toEqual(["Top skills"]);
    expect(result.sections["Top skills"]).toEqual(["TypeScript"]);
    expect(result.lead).toEqual([]);
  });

  it("deduplicates consecutive repeated lines", () => {
    const root = node({
      tag: "main",
      children: [
        node({ tag: "h2", text: "About" }),
        node({ tag: "div", text: "Same line" }),
        node({ tag: "div", text: "Same line" }),
        node({ tag: "div", text: "Different line" }),
      ],
    });

    const result = extractSections(root);
    expect(result.sections["About"]).toEqual(["Same line", "Different line"]);
  });
});

describe("mergeSections", () => {
  it("keeps a section from whichever snapshot first captured it with content", () => {
    const early = { lead: [], sections: { Experience: ["Acme — Engineer"] }, order: ["Experience"] };
    const late = { lead: [], sections: { Experience: [], Skills: ["TypeScript"] }, order: ["Experience", "Skills"] };

    const merged = mergeSections(early, late);
    expect(merged.sections["Experience"]).toEqual(["Acme — Engineer"]);
    expect(merged.sections["Skills"]).toEqual(["TypeScript"]);
    expect(merged.order).toEqual(["Experience", "Skills"]);
  });

  it("fills in a section later if the earlier snapshot saw only an empty shell", () => {
    const early = { lead: [], sections: { Education: [] }, order: ["Education"] };
    const late = { lead: [], sections: { Education: ["State University"] }, order: ["Education"] };

    const merged = mergeSections(early, late);
    expect(merged.sections["Education"]).toEqual(["State University"]);
  });

  it("prefers the earlier lead but falls back to the later one if empty", () => {
    const withLead = mergeSections(
      { lead: ["Jane Doe"], sections: {}, order: [] },
      { lead: ["Someone Else"], sections: {}, order: [] },
    );
    expect(withLead.lead).toEqual(["Jane Doe"]);

    const withoutEarlyLead = mergeSections(
      { lead: [], sections: {}, order: [] },
      { lead: ["Jane Doe"], sections: {}, order: [] },
    );
    expect(withoutEarlyLead.lead).toEqual(["Jane Doe"]);
  });
});

describe("findSection", () => {
  it("matches a heading by predicate, case-insensitively if the predicate allows", () => {
    const page = extractSections(
      node({
        tag: "main",
        children: [node({ tag: "h2", text: "Experience" }), node({ tag: "div", text: "x" })],
      }),
    );

    expect(findSection(page, (h) => /^experience/i.test(h))).toEqual(["x"]);
    expect(findSection(page, (h) => /^education/i.test(h))).toBeNull();
  });
});
