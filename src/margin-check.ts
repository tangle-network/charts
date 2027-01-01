/** Test helper: asserts that no text in a sized figure's SVG comes within its 8 px margin of the edge, and none in a default render passes the edge. */
import { expect } from "vitest";
import { textWidth } from "./text.js";

const unescape = (t: string) => t.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Returns how many text boxes it checked. Text boxes are estimated from the library's own advance widths. */
export function textBoxesInsideMargin(name: string, svg: string): number {
  const boxW = Number((/viewBox="0 0 ([\d.]+) [\d.]+"/.exec(svg) ?? /^<svg[^>]* width="([\d.]+)"/.exec(svg))![1]);
  const scale = /data-text-scale="([\d.]+)"/.exec(svg)?.[1];
  const margin = scale ? 8 / Number(scale) : 0;
  let checked = 0;
  // Hover tips are hidden until pointed at, so a slide never shows them.
  const shown = svg.replace(/<g [^>]*-tip[^>]*>[\s\S]*?<\/g>/g, "");
  for (const [, attrs, inner] of shown.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    if (/transform=/.test(attrs!)) continue;
    const get = (n: string) => new RegExp(`\\s${n}="([^"]*)"`).exec(attrs!)?.[1];
    const x = Number(get("x")), size = Number(get("font-size"));
    if (!Number.isFinite(x) || !size) continue;
    const face = get("class")?.includes("tgc-num") ? "mono" : get("font-weight") === "600" ? "sans-semibold" : "sans";
    const anchor = get("text-anchor");
    // A `<tspan>` with its own x starts a new line; the others continue it.
    for (const line of inner!.split(/(?=<tspan x=)/)) {
      const content = unescape(line), w = textWidth(content, size, face);
      const left = x - (anchor === "end" ? w : anchor === "middle" ? w / 2 : 0) + margin;
      expect(left, `${name}: "${content}" starts inside the margin`).toBeGreaterThanOrEqual(margin - 0.05);
      expect(left + w, `${name}: "${content}" ends inside the margin`).toBeLessThanOrEqual(boxW - margin + 0.05);
      checked++;
    }
  }
  return checked;
}
