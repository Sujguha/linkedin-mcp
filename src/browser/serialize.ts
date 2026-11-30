import type { Page } from "patchright";
import type { DomNode } from "../dom/extract.js";

/**
 * The in-page scripts below are written as plain JS strings, not as
 * TypeScript functions passed to page.evaluate(fn). When run under `tsx`,
 * esbuild's dev transform wraps compiled functions with calls to a
 * `__name()` helper that only exists in our module scope; Playwright
 * serializes a function reference by sending just its own source text to
 * the browser, so that helper call throws `__name is not defined` there.
 * A literal string is never parsed as code by our own build step, so it
 * reaches the page untouched — this works the same way whether the server
 * is run via `tsx` (dev) or the compiled `tsc` output (production).
 */

const SERIALIZE_MAIN_CONTENT_SCRIPT = `
(() => {
  function levelOf(el) {
    var m = /^H([1-6])$/.exec(el.tagName);
    return m ? Number(m[1]) : null;
  }
  function isVisible(el) {
    var style = window.getComputedStyle(el);
    return style.display !== "none" && style.visibility !== "hidden";
  }
  function build(el) {
    var children = [];
    var ownText = "";
    var childNodes = Array.prototype.slice.call(el.childNodes);
    for (var i = 0; i < childNodes.length; i++) {
      var child = childNodes[i];
      if (child.nodeType === Node.TEXT_NODE) {
        ownText += " " + (child.textContent || "");
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        if (!isVisible(child)) continue;
        if (child.tagName === "SCRIPT" || child.tagName === "STYLE") continue;
        children.push(build(child));
      }
    }
    return {
      tag: el.tagName.toLowerCase(),
      role: el.getAttribute("role"),
      headingLevel: levelOf(el),
      text: ownText.trim(),
      children: children,
    };
  }
  var main = document.querySelector("main") || document.body;
  return build(main);
})()
`;

/**
 * Walks `document.body` into a plain DomNode tree that `extractSections`
 * can process outside the browser. Kept deliberately generic (headings +
 * visible text), see dom/extract.ts for why.
 */
export async function serializeMainContent(page: Page): Promise<DomNode> {
  return page.evaluate(SERIALIZE_MAIN_CONTENT_SCRIPT) as Promise<DomNode>;
}

export async function collectLinks(
  page: Page,
  hrefPattern: RegExp,
): Promise<{ text: string; url: string }[]> {
  const script = `
(() => {
  var pattern = new RegExp(${JSON.stringify(hrefPattern.source)});
  var anchors = Array.prototype.slice.call(document.querySelectorAll("a[href]"));
  return anchors
    .map(function (a) {
      return { text: (a.textContent || "").trim(), url: a.href };
    })
    .filter(function (link) {
      return pattern.test(link.url);
    });
})()
`;
  return page.evaluate(script) as Promise<{ text: string; url: string }[]>;
}

/**
 * For streams of cards (e.g. a feed) rather than a headed document: collect
 * each card's own text directly, instead of trying to group text under
 * headings (extractSections), which has no boundary to work with on a page
 * like this and ends up swallowing sidebar widgets. Tries `role="article"`
 * first (the standard ARIA pattern for a feed item), then falls back to
 * the direct children of a `role="feed"` container (ARIA's pattern for the
 * scrollable list itself, for sites that mark up the container but not
 * each card) in case the former finds nothing.
 */
export async function collectArticleTexts(page: Page, limit: number): Promise<string[]> {
  const script = `
(() => {
  var nodes = Array.prototype.slice.call(document.querySelectorAll('[role="article"], article'));
  if (nodes.length === 0) {
    var feeds = Array.prototype.slice.call(document.querySelectorAll('[role="feed"]'));
    for (var f = 0; f < feeds.length; f++) {
      nodes = nodes.concat(Array.prototype.slice.call(feeds[f].children));
    }
  }
  var seen = {};
  var out = [];
  for (var i = 0; i < nodes.length && out.length < ${Number(limit)}; i++) {
    var text = (nodes[i].innerText || "").trim();
    if (!text || seen[text]) continue;
    seen[text] = true;
    out.push(text);
  }
  return out;
})()
`;
  return page.evaluate(script) as Promise<string[]>;
}
