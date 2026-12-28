// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import {
  generateExcerpt,
  hasMoreMarker,
  extractBeforeMore,
  stripUnwanted,
  visibleTextLength,
} from "@/lib/excerpts/ExcerptService";

describe("ExcerptService", () => {
  it("respects <!--more--> marker", () => {
    const html = "<p>Intro</p><!--more--><p>Body</p>";
    expect(hasMoreMarker(html)).toBe(true);
    expect(extractBeforeMore(html)).toContain("Intro");
    expect(extractBeforeMore(html)).not.toContain("Body");
  });

  it("drops media and iframes in excerpt", () => {
    const html = '<p>' + 'Text '.repeat(10) + '</p><img src="x"><iframe src="y"></iframe>';
    const out = generateExcerpt(html, { maxChars: 50 });
    expect(out).toMatch(/Text/);
    expect(out).not.toMatch(/img|iframe/);
  });

  it("keeps inline formatting", () => {
    const html = "<p>" + "Hello <strong>world</strong> and <code>x</code> ".repeat(3) + "</p>";
    const out = generateExcerpt(html, { maxChars: 80 });
    expect(out).toMatch(/<strong>world<\/strong>/);
    expect(out).toMatch(/<code>x<\/code>/);
  });

  it("truncates with ellipsis when needed", () => {
    const html = "<p>" + "word ".repeat(200) + "</p>";
    const out = generateExcerpt(html, { maxChars: 120 });
    expect(visibleTextLength(out)).toBeLessThan(150);
    expect(out.endsWith("…") || out.includes("…")).toBeTruthy();
  });

  it("preserves valid nested inline tags and reserves the last word when truncating", () => {
    const html = "<p>Intro text with <strong><em>extraordinary</em> phrasing</strong> and more trailing content.</p>";
    const out = generateExcerpt(html, { maxChars: 24 });
    expect(out).toBe("<p>Intro text with <strong><em>extraordinary…</em></strong></p>");
  });

  it("does not append ellipsis when HTML already fits within maxChars", () => {
    const html = "<p>Short paragraph that easily fits inside the excerpt limit.</p>";
    const out = generateExcerpt(html, { maxChars: 220 });
    expect(out).toBe(html);
  });

  it("returns empty string for too-short HTML without a more marker", () => {
    expect(generateExcerpt("<p>Too short.</p>")).toBe("");
    expect(generateExcerpt("")).toBe("");
  });

  it("flattens blockquotes, drops pre blocks, and unwraps disallowed tags", () => {
    const html = "<section><div><p>Lead text</p><blockquote>Quoted <em>line</em></blockquote><pre><code>const x = 1;</code></pre><mark>kept</mark></div></section>";
    const cleaned = stripUnwanted(html);
    expect(cleaned).not.toMatch(/<(section|div|blockquote|pre|mark)\b/i);
    expect(cleaned).toContain("<p>Lead text</p>");
    expect(cleaned).toContain("<p>Quoted line</p>");
    expect(cleaned).toContain("kept");
  });
});
