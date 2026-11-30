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

  const FIND_SCROLLABLE_SCRIPT = `
function __findScrollable() {
  var best = document.scrollingElement || document.documentElement;
  var bestDelta = best.scrollHeight - best.clientHeight;
  var all = document.querySelectorAll("*");
  for (var i = 0; i < all.length; i++) {
    var el = all[i];
    var cs = window.getComputedStyle(el);
    if (cs.overflowY !== "auto" && cs.overflowY !== "scroll") continue;
    var delta = el.scrollHeight - el.clientHeight;
    if (delta > bestDelta) {
      bestDelta = delta;
      best = el;
    }
  }
  return best;
}
`;

  const containerInfo = await page.evaluate(`(() => {
    ${FIND_SCROLLABLE_SCRIPT}
    var el = __findScrollable();
    return {
      tag: el.tagName.toLowerCase(),
      isDocumentElement: el === document.documentElement,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
    };
  })()`);
  console.log("Detected scroll container (before scrolling):", containerInfo);

  const TRACE_SCRIPT = `(() => {
    ${FIND_SCROLLABLE_SCRIPT}
    var el = __findScrollable();
    var headings = Array.prototype.slice.call(document.querySelectorAll("h1,h2,h3,h4,h5,h6,[role=heading]"));
    function labelOf(h) { return (h.innerText || "").trim(); }
    var hasExperience = headings.some(function (h) { return /^experience/i.test(labelOf(h)); });
    var hasEducation = headings.some(function (h) { return /^education/i.test(labelOf(h)); });
    var expContainer = document.getElementById("profileCardsExperienceOnlysujoy-g-transformation");
    return {
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      hasExperienceHeading: hasExperience,
      hasEducationHeading: hasEducation,
      experienceContainerExists: !!expContainer,
      experienceContainerText: expContainer ? (expContainer.innerText || "").trim().slice(0, 120) : null,
      experienceContainerChildCount: expContainer ? expContainer.children.length : null,
    };
  })()`;

  console.log("Step 0 (before any scroll):", await page.evaluate(TRACE_SCRIPT));

  let lastHeight = -1;
  for (let i = 0; i < 15; i++) {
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
    console.log(`Step ${i + 1}:`, await page.evaluate(TRACE_SCRIPT));
    if (height === lastHeight) break;
    lastHeight = height;
  }
  console.log("Final scroll container height:", lastHeight);
  console.log("document.body.scrollHeight (for comparison):", await page.evaluate("document.body.scrollHeight"));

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

  const FEED_TRACE_SCRIPT = `(() => {
    ${FIND_SCROLLABLE_SCRIPT}
    var el = __findScrollable();
    return {
      scrollTop: el.scrollTop,
      scrollHeight: el.scrollHeight,
      articleRole: document.querySelectorAll('[role="article"]').length,
      articleTag: document.querySelectorAll("article").length,
      feedRole: document.querySelectorAll('[role="feed"]').length,
      mainChildren: (document.querySelector("main") || document.body).children.length,
      bodyChildCount: document.body.children.length,
    };
  })()`;

  console.log("Feed step 0 (before any scroll):", await page.evaluate(FEED_TRACE_SCRIPT));

  let feedLastHeight = -1;
  for (let i = 0; i < 10; i++) {
    const height = (await page
      .evaluate(
        `(() => {
          ${FIND_SCROLLABLE_SCRIPT}
          var el = __findScrollable();
          el.scrollTop = el.scrollHeight;
          return el.scrollHeight;
        })()`,
      )
      .catch(() => feedLastHeight)) as number;
    await page.waitForTimeout(600);
    console.log(`Feed step ${i + 1}:`, await page.evaluate(FEED_TRACE_SCRIPT));
    if (height === feedLastHeight) break;
    feedLastHeight = height;
  }

  const bodyTopTags = await page.evaluate(`
    Array.prototype.slice.call(document.body.children).map(function (el) {
      return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + " (" + el.children.length + " children)";
    })
  `);
  console.log("Top-level children of <body>:", bodyTopTags);

  await session.close();
}

main().catch((err) => {
  console.error("Failed:", err);
  process.exit(1);
});
