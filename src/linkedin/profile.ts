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
  skills: (h) => /^skills/i.test(h),
};

/**
 * Builds a structured profile from the generic section extraction.
 * `lead` is expected to hold, in order, the name, then the headline, then
 * (optionally) the location — mirroring how a profile's top card reads
 * visually, top to bottom.
 */
export function buildProfile(page: PageSections, url: string): ProfilePayload {
  const [name = null, headline = null, location = null] = page.lead;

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
    const lines = findSection(page, matches);
    if (lines && lines.length > 0) result[field] = lines;
  }

  return result;
}
