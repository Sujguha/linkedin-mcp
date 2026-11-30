import type { Page } from "playwright";
import type { DomNode } from "../dom/extract.js";

/**
 * Runs inside the page (via page.evaluate) and walks `document.body` into
 * a plain DomNode tree that `extractSections` can process outside the
 * browser. Kept deliberately generic (headings + visible text), see
 * dom/extract.ts for why.
 */
export async function serializeMainContent(page: Page): Promise<DomNode> {
  return page.evaluate(() => {
    function levelOf(el: Element): number | null {
      const m = /^H([1-6])$/.exec(el.tagName);
      return m ? Number(m[1]) : null;
    }

    function isVisible(el: Element): boolean {
      const style = window.getComputedStyle(el);
      return style.display !== "none" && style.visibility !== "hidden";
    }

    function build(el: Element): { tag: string; role: string | null; headingLevel: number | null; text: string; children: unknown[] } {
      const children: unknown[] = [];
      let ownText = "";
      for (const child of Array.from(el.childNodes)) {
        if (child.nodeType === Node.TEXT_NODE) {
          ownText += " " + (child.textContent ?? "");
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const childEl = child as Element;
          if (!isVisible(childEl)) continue;
          if (childEl.tagName === "SCRIPT" || childEl.tagName === "STYLE") continue;
          children.push(build(childEl));
        }
      }
      return {
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute("role"),
        headingLevel: levelOf(el),
        text: ownText.trim(),
        children,
      };
    }

    const main = document.querySelector("main") ?? document.body;
    return build(main) as unknown as DomNode;
  });
}

export async function collectLinks(
  page: Page,
  hrefPattern: RegExp,
): Promise<{ text: string; url: string }[]> {
  return page.evaluate((patternSource) => {
    const pattern = new RegExp(patternSource);
    return Array.from(document.querySelectorAll("a[href]"))
      .map((a) => ({ text: (a.textContent ?? "").trim(), url: (a as HTMLAnchorElement).href }))
      .filter((link) => pattern.test(link.url));
  }, hrefPattern.source);
}
