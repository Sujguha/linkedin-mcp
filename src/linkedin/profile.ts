import type { PageSections } from "../dom/extract.js";
import { findSection } from "../dom/extract.js";

export interface ProfilePayload {
  name: string | null;
  headline: string | null;
  location: string | null;
  about: string[] | null;
  experience: string[] | null;
  education: string[] | null;
  skills: string[] | null;
  url: string;
}

const SECTION_MATCHERS: Record<
  Exclude<keyof ProfilePayload, "name" | "headline" | "location" | "url">,
  (heading: string) => boolean
> = {
  about: (h) => /^about$/i.test(h),
  experience: (h) => /^experience/i.test(h),
  education: (h) => /^education/i.test(h),
  skills: (h) => /skills/i.test(h),
};

/**
 * A profile's top card mixes real content with short UI chrome (a pronoun
 * badge, a "verify your identity" banner, action buttons, "...see more"
 * truncation) that our generic heading/text walk has no way to tell apart
 * from the headline/location/about text positionally. Filter those known
 * noise shapes out everywhere, rather than assuming fixed line positions.
 */
const NOISE_LINE_PATTERNS: RegExp[] = [
  /^…+$/,
  /^\.{3}$/,
  /^more$/i,
  /^see more$/i,
  /^(he|she|they)\s*\/\s*(him|her|them)$/i,
  /^verify\b/i,
  /^(follow|connect|message|save|unfollow)$/i,
  /^show all\b/i,
];

function isNoiseLine(line: string): boolean {
  return NOISE_LINE_PATTERNS.some((pattern) => pattern.test(line.trim()));
}

function stripNoise(lines: string[] | undefined | null): string[] {
  return (lines ?? []).filter((line) => !isNoiseLine(line));
}

/**
 * Builds a structured profile from the generic section extraction.
 * `lead` is expected to hold, in order, the name, then the headline, then
 * (optionally) the location — mirroring how a profile's top card reads
 * visually, top to bottom. On some layouts the name itself is the page's
 * first heading (e.g. an <h1>) rather than plain text before any heading,
 * which leaves `lead` empty; fall back to treating the first heading as
 * the name and the start of its own section as headline/location.
 */
export function buildProfile(page: PageSections, url: string): ProfilePayload {
  let name: string | null;
  let headline: string | null;
  let location: string | null;

  if (page.lead.length > 0) {
    [name = null, headline = null, location = null] = stripNoise(page.lead);
  } else if (page.order.length > 0) {
    const [firstHeading] = page.order;
    name = firstHeading;
    [headline = null, location = null] = stripNoise(page.sections[firstHeading]);
  } else {
    name = null;
    headline = null;
    location = null;
  }

  const result: ProfilePayload = {
    name,
    headline,
    location,
    about: null,
    experience: null,
    education: null,
    skills: null,
    url,
  };

  for (const [field, matches] of Object.entries(SECTION_MATCHERS) as [
    keyof typeof SECTION_MATCHERS,
    (heading: string) => boolean,
  ][]) {
    const lines = stripNoise(findSection(page, matches));
    if (lines.length > 0) result[field] = lines;
  }

  return result;
}
