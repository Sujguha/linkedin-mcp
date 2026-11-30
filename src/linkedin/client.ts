import type { Page } from "patchright";
import { extractSections, mergeSections, type PageSections } from "../dom/extract.js";
import {
  serializeMainContent,
  collectLinks,
  collectArticleTexts,
  FIND_SCROLLABLE_SCRIPT,
} from "../browser/serialize.js";
import { buildProfile, type ProfilePayload } from "./profile.js";
import { dedupeLinks, isCompanyLink, isJobLink, isProfileLink, type LinkResult } from "./results.js";
import {
  feedUrl,
  jobUrl,
  resolveCompanyUrl,
  resolveProfileUrl,
  searchCompaniesUrl,
  searchJobsUrl,
  searchPeopleUrl,
  type BrowserSession,
} from "../browser/session.js";

export interface CompanyPayload {
  name: string | null;
  tagline: string | null;
  about: string[] | null;
  url: string;
}

export interface JobPayload {
  title: string | null;
  company: string | null;
  location: string | null;
  description: string[] | null;
  url: string;
}

/**
 * Some LinkedIn URLs (notably /in/me/) do their own client-side redirect
 * right after the initial load finishes, which can destroy the execution
 * context mid-`page.evaluate`. Give the page a moment to settle and retry
 * once rather than failing the whole call.
 */
async function serializeStable(page: Page) {
  try {
    return await serializeMainContent(page);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.includes("Execution context was destroyed")) throw err;
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    return serializeMainContent(page);
  }
}

/**
 * LinkedIn's pages are client-rendered: `domcontentloaded` fires on the
 * page shell, well before the actual profile/company/job content has come
 * in over the network and been painted. Wait for a real signal that
 * content arrived (an <h1> with text — true for profile, company, and job
 * pages alike) rather than reading an empty shell. Written as a string,
 * not a function, for the same tsx/esbuild `__name` reason as serialize.ts.
 */
async function waitForHeading(page: Page): Promise<void> {
  await page
    .waitForFunction(
      `(() => {
        var h1 = document.querySelector("h1");
        return !!h1 && h1.innerText.trim().length > 0;
      })()`,
      undefined,
      { timeout: 15000 },
    )
    .catch(() => {});
}

async function scrollStep(page: Page, lastHeight: number): Promise<number> {
  const height = (await page
    .evaluate(
      `(() => {
        ${FIND_SCROLLABLE_SCRIPT}
        var el = __findScrollable();
        el.scrollTop = el.scrollHeight;
        return el.scrollHeight;
      })()`,
    )
    .catch(() => lastHeight)) as number;
  await page.waitForTimeout(600);
  return height;
}

async function scrollToTop(page: Page): Promise<void> {
  await page
    .evaluate(
      `(() => {
        ${FIND_SCROLLABLE_SCRIPT}
        window.scrollTo(0, 0);
        __findScrollable().scrollTop = 0;
      })()`,
    )
    .catch(() => {});
  await page.waitForTimeout(300);
}

/**
 * Pages with a lot of content (many profile sections, the feed) virtualize
 * far-off-screen parts away again once scrolled well past them, not just
 * lazily mount them on the way down — so reading the DOM only once, after
 * scrolling all the way to the bottom, can miss sections that already
 * mounted and un-mounted earlier in that scroll (see dom/extract.ts
 * mergeSections). Read and merge a snapshot before each scroll step
 * (including the very first, pre-scroll one) instead of just at the end.
 */
async function collectSectionsWhileScrolling(page: Page, maxSteps = 15): Promise<PageSections> {
  let merged: PageSections = { lead: [], sections: {}, order: [] };
  let lastHeight = -1;
  for (let i = 0; i <= maxSteps; i++) {
    const dom = await serializeStable(page);
    merged = mergeSections(merged, extractSections(dom));
    if (i === maxSteps) break;
    const height = await scrollStep(page, lastHeight);
    if (height === lastHeight) break;
    lastHeight = height;
  }
  await scrollToTop(page);
  return merged;
}

async function loadPage(page: Page, url: string) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await waitForHeading(page);
  return collectSectionsWhileScrolling(page);
}

export class LinkedInClient {
  constructor(private readonly session: BrowserSession) {}

  async myProfile(): Promise<ProfilePayload> {
    const page = await this.session.page();
    await page.goto("https://www.linkedin.com/in/me/", { waitUntil: "domcontentloaded" });
    // /in/me/ is a placeholder LinkedIn redirects client-side to the real
    // profile URL; without waiting for that, we can read the DOM while it's
    // still showing the (near-empty) placeholder rather than the profile.
    await page
      .waitForURL((url) => !url.pathname.startsWith("/in/me"), { timeout: 15000 })
      .catch(() => {});
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await waitForHeading(page);
    const sections = await collectSectionsWhileScrolling(page);
    const finalUrl = page.url();
    return buildProfile(sections, finalUrl);
  }

  async personProfile(identifier: string): Promise<ProfilePayload> {
    const page = await this.session.page();
    const url = resolveProfileUrl(identifier);
    const sections = await loadPage(page, url);
    return buildProfile(sections, url);
  }

  async companyProfile(identifier: string): Promise<CompanyPayload> {
    const page = await this.session.page();
    const url = resolveCompanyUrl(identifier);
    const sections = await loadPage(page, url);
    const [name = null, tagline = null] = sections.lead;
    return {
      name,
      tagline,
      about: sections.sections["About"] ?? sections.sections["Overview"] ?? null,
      url,
    };
  }

  async jobDetails(jobIdOrUrl: string): Promise<JobPayload> {
    const page = await this.session.page();
    const url = jobUrl(jobIdOrUrl);
    const sections = await loadPage(page, url);
    const [title = null, company = null, location = null] = sections.lead;
    return {
      title,
      company,
      location,
      description:
        sections.sections["About the job"] ?? sections.sections["Description"] ?? null,
      url,
    };
  }

  async searchPeople(query: string, limit = 10): Promise<LinkResult[]> {
    const page = await this.session.page();
    await page.goto(searchPeopleUrl(query), { waitUntil: "domcontentloaded" });
    const links = await collectLinks(page, /\/in\/[^/?]+\/?$/);
    return dedupeLinks(links.filter((l) => isProfileLink(l.url)), limit);
  }

  async searchCompanies(query: string, limit = 10): Promise<LinkResult[]> {
    const page = await this.session.page();
    await page.goto(searchCompaniesUrl(query), { waitUntil: "domcontentloaded" });
    const links = await collectLinks(page, /\/company\/[^/?]+\/?$/);
    return dedupeLinks(links.filter((l) => isCompanyLink(l.url)), limit);
  }

  async searchJobs(query: string, location?: string, limit = 10): Promise<LinkResult[]> {
    const page = await this.session.page();
    await page.goto(searchJobsUrl(query, location), { waitUntil: "domcontentloaded" });
    const links = await collectLinks(page, /\/jobs\/view\/\d+/);
    return dedupeLinks(links.filter((l) => isJobLink(l.url)), limit);
  }

  async feed(limit = 10): Promise<string[]> {
    const page = await this.session.page();
    await page.goto(feedUrl(), { waitUntil: "domcontentloaded" });
    // The feed is a flat stream of post cards, not a headed document, so
    // the heading-based extractSections() (built for profile/company/job
    // pages) isn't the right tool here: it ends up grouping sidebar widget
    // text (e.g. your own profile card) in with real posts. Collect each
    // post's own text block directly instead. Posts mount as they scroll
    // near the viewport and can un-mount again once scrolled well past,
    // so accumulate across scroll steps rather than reading only once.
    await page.waitForSelector('[role="article"], article', { timeout: 15000 }).catch(() => {});
    const seen = new Set<string>();
    const posts: string[] = [];
    let lastHeight = -1;
    for (let i = 0; i <= 15 && posts.length < limit; i++) {
      for (const text of await collectArticleTexts(page, limit * 3)) {
        if (seen.has(text)) continue;
        seen.add(text);
        posts.push(text);
        if (posts.length >= limit) break;
      }
      if (i === 15 || posts.length >= limit) break;
      const height = await scrollStep(page, lastHeight);
      if (height === lastHeight) break;
      lastHeight = height;
    }
    await scrollToTop(page);
    return posts;
  }

  /** Publishes a post to the feed. Callers are expected to preview before calling this. */
  async createPost(text: string): Promise<void> {
    const page = await this.session.page();
    await page.goto(feedUrl(), { waitUntil: "domcontentloaded" });

    const startPostButton = page.getByRole("button", { name: /^start a post$/i }).first();
    await startPostButton.click();

    const composer = page.getByRole("textbox").first();
    await composer.click();
    await composer.fill(text);

    const postButton = page.getByRole("button", { name: /^post$/i }).last();
    await postButton.click();
    await this.session.persist();
  }

  /** Sends a message. Callers are expected to preview before calling this. */
  async sendMessage(identifier: string, text: string): Promise<void> {
    const page = await this.session.page();
    const url = resolveProfileUrl(identifier);
    await page.goto(url, { waitUntil: "domcontentloaded" });

    const messageButton = page.getByRole("button", { name: /^message$/i }).first();
    await messageButton.click();

    const composer = page.getByRole("textbox").last();
    await composer.click();
    await composer.fill(text);

    const sendButton = page.getByRole("button", { name: /^send$/i }).last();
    await sendButton.click();
    await this.session.persist();
  }
}
