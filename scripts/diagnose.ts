#!/usr/bin/env node
/**
 * Prints what headings and feed-candidate elements actually exist on the
 * profile and feed pages, after the same navigation/wait/scroll steps the
 * real client uses. Run with `npm run diagnose` when get_my_profile /
 * get_feed come back empty and it's unclear why — this gives ground truth
 * instead of guessing at page structure from the extracted output alone.
 */
import { loadConfig } from "../src/config.js";
import { BrowserSession } from "../src/browser/session.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const session = new BrowserSession(config);

  if (!session.hasSavedLogin()) {
    console.error("No saved login found. Run `npm run login` first.");
    process.exit(1);
  }

  const page = await session.page();

  console.log("=== Profile page ===");
  await page.goto("https://www.linkedin.com/in/me/", { waitUntil: "domcontentloaded" });
  await page
    .waitForURL((url) => !url.pathname.startsWith("/in/me"), { timeout: 15000 })
    .catch(() => {});
  await page.waitForLoadState("domcontentloaded").catch(() => {});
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

  console.log("URL:", page.url());

  let lastHeight = -1;
  for (let i = 0; i < 15; i++) {
    await page.evaluate("window.scrollBy(0, document.body.scrollHeight)").catch(() => {});
    await page.waitForTimeout(600);
    const height = (await page.evaluate("document.body.scrollHeight").catch(() => lastHeight)) as number;
    if (height === lastHeight) break;
    lastHeight = height;
  }
  console.log("Final document.body.scrollHeight:", lastHeight);

  const headings = await page.evaluate(`
    Array.prototype.slice.call(document.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]"))
      .map(function (el) {
        return {
          tag: el.tagName.toLowerCase(),
          role: el.getAttribute("role"),
          ariaLevel: el.getAttribute("aria-level"),
          text: (el.innerText || "").trim().slice(0, 80),
        };
      })
      .filter(function (h) { return h.text.length > 0; })
  `);
  console.log("Headings found on profile page:");
  console.log(JSON.stringify(headings, null, 2));

  const sectionIds = await page.evaluate(`
    Array.prototype.slice.call(document.querySelectorAll("section[id], div[id]"))
      .map(function (el) { return el.id; })
      .filter(function (id) { return /experience|education|skill/i.test(id); })
  `);
  console.log("Elements with an id mentioning experience/education/skill:", sectionIds);

  console.log("\n=== Feed page ===");
  await page.goto("https://www.linkedin.com/feed/", { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3000);
  const feedCounts = await page.evaluate(`
    ({
      articleRole: document.querySelectorAll('[role="article"]').length,
      articleTag: document.querySelectorAll("article").length,
      feedRole: document.querySelectorAll('[role="feed"]').length,
      mainChildren: (document.querySelector("main") || document.body).children.length,
    })
  `);
  console.log("Feed element counts:", feedCounts);

  await session.close();
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
