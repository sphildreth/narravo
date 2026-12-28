// SPDX-License-Identifier: Apache-2.0
import { JSDOM } from "jsdom";

export type ExcerptOptions = {
  maxChars?: number; // default 220
  ellipsis?: string; // default "…"
  allowTags?: string[]; // default ["a","em","strong","code","span","b","i","u"]
  dropBlockCode?: boolean; // default true (drop <pre>)
};

const DEFAULTS: Required<ExcerptOptions> = {
  maxChars: 220,
  ellipsis: "…",
  allowTags: ["a", "em", "strong", "code", "span", "b", "i", "u"],
  dropBlockCode: true,
};

const MORE_RE = /<!--\s*more\s*-->/i;

export function hasMoreMarker(html: string): boolean {
  return MORE_RE.test(html ?? "");
}

export function extractBeforeMore(html: string): string {
  const s = html ?? "";
  const m = s.search(MORE_RE);
  return m >= 0 ? s.slice(0, m) : s;
}

/**
 * Remove unwanted/unsafe elements for excerpts while keeping inline formatting.
 * - Drops media and heavy/unsafe blocks entirely.
 * - Optionally drops <pre> blocks (block code), keeps inline <code>.
 * - Flattens blockquotes to plain paragraphs to avoid large nesting.
 */
export function stripUnwanted(html: string, opts?: ExcerptOptions): string {
  const o = { ...DEFAULTS, ...(opts || {}) } satisfies Required<ExcerptOptions>;
  const dom = new JSDOM(`<!DOCTYPE html><html><body>${html ?? ""}</body></html>`);
  const { document } = dom.window;

  const drop =
    "img,video,audio,iframe,script,style,svg,canvas,form,noscript,object,embed,figure";
  for (const el of document.body.querySelectorAll(drop)) {
    el.remove();
  }

  if (o.dropBlockCode) {
    for (const el of document.body.querySelectorAll("pre")) {
      el.remove();
    }
  }

  // Convert blockquotes to simple paragraphs containing their text content
  for (const el of Array.from(document.body.querySelectorAll("blockquote")).reverse()) {
    if (!el.isConnected) continue;
    const p = document.createElement("p");
    p.textContent = el.textContent ?? "";
    el.replaceWith(p);
  }

  // Remove empty paragraphs
  for (const el of document.body.querySelectorAll("p")) {
    if (!(el.textContent ?? "").trim()) {
      el.remove();
    }
  }

  // Optionally strip tags not in allowlist while keeping their text
  const allowed = new Set(o.allowTags.map((t) => t.toLowerCase()));
  const keepBlocks = new Set(["p", "span", "em", "strong", "b", "i", "u", "code", "a"]);
  for (const el of Array.from(document.body.querySelectorAll("*")).reverse()) {
    const name = el.tagName.toLowerCase();
    if (!keepBlocks.has(name) && !allowed.has(name)) {
      el.replaceWith(...Array.from(el.childNodes));
    }
  }

  return document.body.innerHTML;
}

export function visibleTextLength(html: string): number {
  const text = JSDOM.fragment(html ?? "").textContent ?? "";
  return text.replace(/\s+/g, " ").trim().length;
}

/**
 * HTML-safe truncation that preserves valid tag nesting by operating on DOM text nodes.
 */
function truncateHtmlSafe(
  html: string,
  opts: { length: number; ellipsis: string; reserveLastWord?: boolean }
): string {
  const dom = new JSDOM(`<!DOCTYPE html><html><body>${html}</body></html>`);
  const { document, NodeFilter } = dom.window;
  const { body } = document;

  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    textNodes.push(current as Text);
    current = walker.nextNode();
  }

  let used = 0;
  for (let i = 0; i < textNodes.length; i++) {
    const node = textNodes[i]!;
    const text = node.data;
    if (used + text.length <= opts.length) {
      used += text.length;
      continue;
    }

    let cut = opts.length - used;
    if (
      opts.reserveLastWord &&
      cut > 0 &&
      cut < text.length &&
      !/\s/.test(text[cut]!) &&
      !/\s/.test(text[cut - 1]!)
    ) {
      const nextSpace = /\s/.exec(text.slice(cut));
      cut = nextSpace ? cut + nextSpace.index : text.length;
    }

    const hasLaterText = textNodes.slice(i + 1).some((n) => n.data.length > 0);
    const truncated = cut < text.length || hasLaterText;
    node.data = truncated ? text.slice(0, cut).trimEnd() + opts.ellipsis : text.slice(0, cut);

    let cursor: Node | null = node;
    while (cursor && cursor !== body) {
      while (cursor.nextSibling) {
        cursor.parentNode?.removeChild(cursor.nextSibling);
      }
      cursor = cursor.parentNode;
    }
    break;
  }

  return body.innerHTML;
}

export function generateExcerpt(inputHtml: string, opts?: ExcerptOptions): string {
  const o = { ...DEFAULTS, ...(opts || {}) } satisfies Required<ExcerptOptions>;

  if (!inputHtml || typeof inputHtml !== "string") return "";

  const baseHtml = hasMoreMarker(inputHtml)
    ? extractBeforeMore(inputHtml)
    : inputHtml;

  const cleaned = stripUnwanted(baseHtml, o);

  // Choose a focus area: prefer the first meaningful paragraph (>= 30 visible chars)
  let focusHtml = cleaned;
  try {
    const dom = new JSDOM(`<!DOCTYPE html><html><body>${cleaned}</body></html>`);
    const paragraphs = Array.from(dom.window.document.body.querySelectorAll("p"));
    const candidate = paragraphs.find((el) => {
      const len = (el.textContent ?? "").replace(/\s+/g, " ").trim().length;
      return len >= 30;
    });
    if (candidate) {
      focusHtml = candidate.outerHTML;
    } else if (paragraphs[0]) {
      focusHtml = paragraphs[0].outerHTML;
    }
  } catch {
    // fall back to cleaned as-is
  }

  // Perform HTML-safe truncation; DOM serialization ensures tags are not broken.
  const truncated = truncateHtmlSafe(focusHtml, {
    length: o.maxChars,
    ellipsis: o.ellipsis,
    reserveLastWord: true,
  });

  // Normalize whitespace post-truncation
  const normalized = truncated.replace(/\s+/g, " ").trim();

  // Too-short excerpts should be considered empty unless there was an explicit more marker
  const outLen = visibleTextLength(normalized);
  if (outLen < 30 && !hasMoreMarker(inputHtml)) return "";

  return normalized;
}
