import type { Page } from "playwright";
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
