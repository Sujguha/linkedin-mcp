export interface LinkResult {
  text: string;
  url: string;
}

/**
 * LinkedIn's search/results pages are lists of cards, each anchored by a
 * link to a profile/company/job. We extract those from the raw link list
 * the browser layer gathers (see browser/session.ts `collectLinks`) rather
 * than from the heading-based PageSections, since result cards rarely use
 * real headings.
 */
export function dedupeLinks(links: LinkResult[], limit: number): LinkResult[] {
  const seen = new Set<string>();
  const out: LinkResult[] = [];
  for (const link of links) {
    const key = link.url.split("?")[0];
    if (!link.text.trim() || seen.has(key)) continue;
    seen.add(key);
    out.push({ text: link.text.trim(), url: key });
    if (out.length >= limit) break;
  }
  return out;
}

export function isProfileLink(url: string): boolean {
  return /\/in\/[^/]+\/?$/.test(url);
}

export function isCompanyLink(url: string): boolean {
  return /\/company\/[^/]+\/?$/.test(url);
}

export function isJobLink(url: string): boolean {
  return /\/jobs\/view\/\d+/.test(url);
}
