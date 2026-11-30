/**
 * Generic, selector-light page scraping.
 *
 * LinkedIn's internal class names churn constantly, so rather than hardcode
 * brittle CSS selectors we walk the page by heading structure: every
 * heading (h1-h3, or an element with role="heading") starts a new named
 * section, and the text of the nodes that follow it (until the next
 * heading of the same or higher level) becomes that section's content.
 * This is coarser than a hand-tuned scraper but survives markup changes
 * much better, at the cost of occasionally grouping unrelated text.
 */

export interface DomNode {
  tag: string;
  role: string | null;
  headingLevel: number | null;
  text: string;
  children: DomNode[];
}

export interface PageSections {
  /** Text before the first heading, e.g. a name/headline block. */
  lead: string[];
  /** Heading text -> the text lines found under it. */
  sections: Record<string, string[]>;
  /** Section names in document order, for stable display. */
  order: string[];
}

function levelOf(node: DomNode): number | null {
  if (node.headingLevel !== null) return node.headingLevel;
  if (node.role === "heading") return 10; // ARIA heading without a native level
  return null;
}

export function extractSections(root: DomNode): PageSections {
  const lead: string[] = [];
  const sections: Record<string, string[]> = {};
  const order: string[] = [];

  let currentKey: string | null = null;
  let currentLevel = 0;

  function collectText(node: DomNode, into: string[]): void {
    const trimmed = node.text.trim();
    if (trimmed) into.push(trimmed);
    for (const child of node.children) collectText(child, into);
  }

  function walk(node: DomNode): void {
    const level = levelOf(node);
    if (level !== null) {
      // A heading's own label is very often wrapped in a nested <span>
      // rather than sitting directly on the heading element, so reading
      // only node.text (direct text) misses it entirely. Collect all of
      // the heading's descendant text instead, and don't walk into its
      // children afterward — there's nothing else meaningful inside a
      // heading, and doing so would re-add the label as body text.
      const headingParts: string[] = [];
      collectText(node, headingParts);
      const heading = headingParts.join(" ").trim();
      if (heading) {
        currentKey = heading;
        currentLevel = level;
        if (!(currentKey in sections)) {
          sections[currentKey] = [];
          order.push(currentKey);
        }
      }
      return;
    }

    if (node.children.length === 0) {
      const trimmed = node.text.trim();
      if (!trimmed) return;
      if (currentKey === null) {
        lead.push(trimmed);
      } else {
        sections[currentKey].push(trimmed);
      }
      return;
    }

    for (const child of node.children) walk(child);
  }

  walk(root);

  // De-duplicate consecutive identical lines (common with nested ARIA labels
  // that repeat the same visible text).
  const dedupe = (lines: string[]): string[] =>
    lines.filter((line, i) => line !== lines[i - 1]);

  return {
    lead: dedupe(lead),
    sections: Object.fromEntries(
      Object.entries(sections).map(([key, lines]) => [key, dedupe(lines)]),
    ),
    order,
  };
}

/**
 * Combines sections captured at different points in time, such as one
 * snapshot per scroll step on a page that virtualizes far-off-screen
 * content away again (mounts it, then un-mounts it once scrolled well
 * past). A section is kept from whichever snapshot first captured it with
 * actual content, since a later snapshot that no longer sees it (because
 * it has since been virtualized away) should not erase what we already
 * have.
 */
export function mergeSections(a: PageSections, b: PageSections): PageSections {
  const sections: Record<string, string[]> = { ...a.sections };
  const order = [...a.order];

  for (const key of b.order) {
    const existing = sections[key];
    if (existing === undefined) {
      sections[key] = b.sections[key];
      order.push(key);
    } else if (existing.length === 0 && b.sections[key].length > 0) {
      sections[key] = b.sections[key];
    }
  }

  return {
    lead: a.lead.length > 0 ? a.lead : b.lead,
    sections,
    order,
  };
}

export function findSection(
  page: PageSections,
  nameMatch: (heading: string) => boolean,
): string[] | null {
  const key = page.order.find(nameMatch);
  return key ? page.sections[key] : null;
}
