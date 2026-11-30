import fs from "node:fs";
import path from "node:path";
import { chromium, type Browser, type BrowserContext, type Page } from "patchright";
import type { Config } from "../config.js";
import { logInfo } from "../log.js";

const LINKEDIN_BASE = "https://www.linkedin.com";

export class LoginRequiredError extends Error {
  constructor() {
    super("Not signed in to LinkedIn. Run the login flow first.");
    this.name = "LoginRequiredError";
  }
}

/**
 * Owns one shared Chromium context for the whole server process, backed by
 * a Playwright storage-state file so a signed-in session survives restarts.
 * Every tool call reuses the same context; nothing here ever reads or
 * stores the account's password, only the cookies LinkedIn itself issues
 * after the person signs in through the real LinkedIn login page.
 */
export class BrowserSession {
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;

  constructor(private readonly config: Config) {}

  hasSavedLogin(): boolean {
    return fs.existsSync(this.config.storageStatePath);
  }

  async login(): Promise<{ loggedIn: boolean }> {
    fs.mkdirSync(this.config.stateDir, { recursive: true });
    const browser = await chromium.launch({
      headless: false,
      channel: this.config.browserChannel || undefined,
    });
    try {
      const context = await browser.newContext({
        viewport: { width: 1600, height: 1000 },
        ...(this.hasSavedLogin() ? { storageState: this.config.storageStatePath } : {}),
      });
      const page = await context.newPage();
      await page.goto(`${LINKEDIN_BASE}/login`, { waitUntil: "domcontentloaded" });
      logInfo(
        "Waiting for sign-in to complete in the opened browser window (including any 2FA/verification step)...",
      );
      await this.waitForAuthCookie(context, 5 * 60 * 1000);
      await context.storageState({ path: this.config.storageStatePath });
      return { loggedIn: true };
    } finally {
      await browser.close();
    }
  }

  /**
   * Leaving the /login URL isn't enough: LinkedIn's 2FA/checkpoint pages
   * also live outside /login, so a URL-only check declares success before
   * verification actually finishes. `li_at` is the cookie LinkedIn itself
   * only sets once an account is fully authenticated, so we poll for that
   * instead — it naturally keeps waiting through any 2FA step.
   */
  private async waitForAuthCookie(context: BrowserContext, timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const cookies = await context.cookies(LINKEDIN_BASE);
      if (cookies.some((c) => c.name === "li_at")) return;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    throw new Error(
      "Timed out waiting for LinkedIn sign-in to complete (including any 2FA step).",
    );
  }

  private async ensureContext(): Promise<BrowserContext> {
    if (this.context) return this.context;
    if (!this.hasSavedLogin()) throw new LoginRequiredError();

    this.browser = await chromium.launch({
      headless: this.config.headless,
      channel: this.config.browserChannel || undefined,
    });
    this.context = await this.browser.newContext({
      storageState: this.config.storageStatePath,
      viewport: { width: 1600, height: 1000 },
    });
    this.context.setDefaultNavigationTimeout(this.config.navTimeoutMs);
    return this.context;
  }

  async page(): Promise<Page> {
    const context = await this.ensureContext();
    const existing = context.pages()[0];
    return existing ?? context.newPage();
  }

  async persist(): Promise<void> {
    if (this.context) {
      await this.context.storageState({ path: this.config.storageStatePath });
    }
  }

  async close(): Promise<void> {
    await this.context?.close();
    await this.browser?.close();
    this.context = null;
    this.browser = null;
  }

  stateDir(): string {
    return this.config.stateDir;
  }

  storageStatePath(): string {
    return this.config.storageStatePath;
  }
}

export function resolveProfileUrl(identifier: string): string {
  if (identifier.startsWith("http")) return identifier;
  const handle = identifier.replace(/^@/, "").trim();
  return `${LINKEDIN_BASE}/in/${encodeURIComponent(handle)}/`;
}

export function resolveCompanyUrl(identifier: string): string {
  if (identifier.startsWith("http")) return identifier;
  const handle = identifier.replace(/^@/, "").trim();
  return `${LINKEDIN_BASE}/company/${encodeURIComponent(handle)}/`;
}

export function searchPeopleUrl(query: string): string {
  return `${LINKEDIN_BASE}/search/results/people/?keywords=${encodeURIComponent(query)}`;
}

export function searchCompaniesUrl(query: string): string {
  return `${LINKEDIN_BASE}/search/results/companies/?keywords=${encodeURIComponent(query)}`;
}

export function searchJobsUrl(query: string, location?: string): string {
  const params = new URLSearchParams({ keywords: query });
  if (location) params.set("location", location);
  return `${LINKEDIN_BASE}/jobs/search/?${params.toString()}`;
}

export function jobUrl(jobId: string): string {
  if (jobId.startsWith("http")) return jobId;
  return `${LINKEDIN_BASE}/jobs/view/${encodeURIComponent(jobId)}/`;
}

export function feedUrl(): string {
  return `${LINKEDIN_BASE}/feed/`;
}

export const stateFileName = () => path.basename(LINKEDIN_BASE);
