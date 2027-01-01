/**
 * SVG marks. Every mark carries a class and `figure.css` maps classes to the
 * `--chart-*` tokens, so a render holds no colour and follows the page theme.
 * Geometry stays in attributes, so an SVG shown without the stylesheet keeps
 * its layout.
 */

import { esc, textWidth } from "./text.js";

/** Stable native groups share geometry and attributes with the static serializer. */
export type SvgPart = string | { key: string; attributes: Record<string, string | number | boolean | undefined>; body: string };
export function svgPart(part: SvgPart): string {
  if (typeof part === "string") return part;
  const attributes = Object.entries(part.attributes).filter(([, value]) => value !== undefined).map(([key, value]) => ` ${key === "tabIndex" ? "tabindex" : key}="${esc(String(value))}"`).join("");
  return `<g${attributes}>${part.body}</g>`;
}

export const WIDE = 720;
export const NARROW = 358;
/**
 * The narrowest `width` a figure draws at. A caller's narrower width is refused (`sizeGap`), never drawn at 720 px
 * and scaled down into the cell, which would shrink every label below its set size.
 */
export const MIN_WIDTH = 300;

const r2 = (n: number) => Math.round(n * 100) / 100;

export function svgRoot(width: number, height: number, inner: string): string {
  const h = Math.ceil(height);
  return `<svg class="tgc-svg" xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}" viewBox="0 0 ${width} ${h}" aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** A horizontal bar anchored at `x`, square at the baseline, 4 px round at the data end. */
export function hbar(x: number, y: number, w: number, h: number, cls: string): string {
  if (w <= 0) return "";
  const r = Math.min(4, h / 2, w);
  return `<path class="${cls}" d="M${r2(x)} ${r2(y)}h${r2(w - r)}a${r} ${r} 0 0 1 ${r} ${r}v${r2(h - 2 * r)}a${r} ${r} 0 0 1 -${r} ${r}h-${r2(w - r)}z"/>`;
}

export function rect(x: number, y: number, w: number, h: number, cls: string, extra = ""): string {
  if (w <= 0 || h <= 0) return "";
  return `<rect class="${cls}" x="${r2(x)}" y="${r2(y)}" width="${r2(w)}" height="${r2(h)}"${extra ? ` ${extra}` : ""}/>`;
}

/**
 * 45° hatch lines clipped to a rectangle, as one path `d`. Pure geometry with
 * no pattern id, so a hatch survives duplicate SVGs on one page and hidden
 * wide/narrow renders. Shared with the React renderers.
 */
export function hatchPath(x: number, y: number, w: number, h: number, step = 6): string {
  if (!(w > 0) || !(h > 0)) return "";
  let d = "";
  for (let k = step / 2; k < w + h; k += step) {
    const x0 = Math.max(0, k - h), x1 = Math.min(w, k);
    d += `M${r2(x + x0)} ${r2(y + k - x0)}L${r2(x + x1)} ${r2(y + k - x1)}`;
  }
  return d;
}

/** A hatched rectangle: a neutral wash plus hatch lines. Missing data is hatched, never drawn as zero. */
export function hatch(x: number, y: number, w: number, h: number, cls: string): string {
  if (w <= 0 || h <= 0) return "";
  return `<g class="${cls}" data-hatched="true">${rect(x, y, w, h, "tgc-hatch-bg")}<path class="tgc-hatch" d="${hatchPath(x, y, w, h)}"/></g>`;
}

export function line(x1: number, y1: number, x2: number, y2: number, cls: string, attributes = ""): string {
  return `<line class="${cls}" x1="${r2(x1)}" y1="${r2(y1)}" x2="${r2(x2)}" y2="${r2(y2)}"${attributes ? ` ${attributes}` : ""}/>`;
}

/** A recorded interval from `from` to `to` with a cap of `cap` px to each side. */
export function whisker(at: number, from: number, to: number, cap: number, direction: "across" | "up"): string {
  const mark = (along0: number, side0: number, along1: number, side1: number) => direction === "across" ? line(along0, side0, along1, side1, "tgc-whisker") : line(side0, along0, side1, along1, "tgc-whisker");
  return mark(from, at, to, at) + mark(from, at - cap, from, at + cap) + mark(to, at - cap, to, at + cap);
}

export function circle(cx: number, cy: number, r: number, cls: string): string {
  return `<circle class="${cls}" cx="${r2(cx)}" cy="${r2(cy)}" r="${r}"/>`;
}

/** Point shapes: the second channel that keeps series distinct without colour. */
export type MarkerShape = "circle" | "square" | "triangle" | "diamond";
export const MARKER_SHAPES: readonly MarkerShape[] = ["circle", "square", "triangle", "diamond"];

/** A marker outline as a path `d`, centred on (cx, cy) with radius-like size `r`. Shared with the React renderers. */
export function markerPath(shape: MarkerShape, cx: number, cy: number, r: number): string {
  const [x, y] = [r2(cx), r2(cy)];
  if (shape === "square") { const s = r2(r * 0.9); return `M${r2(x - s)} ${r2(y - s)}h${r2(2 * s)}v${r2(2 * s)}h${r2(-2 * s)}z`; }
  if (shape === "triangle") { const s = r2(r * 1.2); return `M${x} ${r2(y - s)}L${r2(x + s)} ${r2(y + s * 0.8)}L${r2(x - s)} ${r2(y + s * 0.8)}z`; }
  if (shape === "diamond") { const s = r2(r * 1.3); return `M${x} ${r2(y - s)}L${r2(x + s)} ${y}L${x} ${r2(y + s)}L${r2(x - s)} ${y}z`; }
  return `M${r2(x - r)} ${y}a${r} ${r} 0 1 0 ${r2(2 * r)} 0a${r} ${r} 0 1 0 ${r2(-2 * r)} 0`;
}

export function polyline(points: Array<[number, number]>, cls: string): string {
  return `<polyline class="${cls}" points="${points.map(([x, y]) => `${r2(x)},${r2(y)}`).join(" ")}"/>`;
}

export interface TextOptions {
  size?: number;
  cls?: string;
  anchor?: "start" | "middle" | "end";
  weight?: 400 | 600;
}

export function text(x: number, y: number, value: string, o: TextOptions = {}): string {
  const anchor = o.anchor && o.anchor !== "start" ? ` text-anchor="${o.anchor}"` : "";
  const weight = o.weight === 600 ? ` font-weight="600"` : "";
  return `<text class="${o.cls ?? "tgc-ink"}" x="${r2(x)}" y="${r2(y)}" font-size="${o.size ?? 12}"${anchor}${weight}>${esc(value)}</text>`;
}

/** Muted text centred on `x`, moved only as far as it takes to stay between 0 and `width`. */
export function centred(x: number, y: number, value: string, width: number, cls = "tgc-ink-muted tgc-num"): string {
  const half = textWidth(value, 12, cls.includes("tgc-num") ? "mono" : "sans") / 2;
  return text(Math.max(half, Math.min(x, width - half)), y, value, { cls, anchor: "middle" });
}

/** The tooltip width that keeps every fact on one line. */
export function tipWidth(facts: readonly string[]): number {
  return Math.ceil(Math.max(...facts.map((fact) => textWidth(fact, 12, "mono")))) + 36;
}

/**
 * One hoverable and focusable item of a figure, its tooltip and the rule that shows it, without script. `root` names
 * the figure's class and `item` the item's; the tooltip is `<item>-tip`.
 */
export function hoverItem(root: string, item: string, index: number, facts: readonly string[], marks: string, tip: { x: number; y: number; width: number }): { item: string; tip: string; rule: string } {
  const own = `.${item}[data-column="${index}"]`, shown = `[data-tip="${index}"]`;
  return {
    item: `<g class="${item}" data-column="${index}" tabindex="0" role="img" aria-label="${esc(facts.join(" · "))}">${marks}</g>`,
    tip: tipBox(facts, tip.x, tip.y, tip.width, `class="${item}-tip" data-tip="${index}"`),
    rule: `.${root}:has(${own}:hover) ${shown},.${root}:not(:has(.${item}:hover)):has(${own}:focus-visible) ${shown}{opacity:1}`,
  };
}

/** A hover tooltip: the first line is its title, and each `key: value` line aligns its value right. */
export function tipBox(facts: readonly string[], x: number, y: number, width: number, attributes: string): string {
  let body = "";
  facts.forEach((fact, i) => {
    const at = y + 21 + i * 18, split = fact.indexOf(": ");
    body += split < 0 || i === 0
      ? text(x + 10, at, fact, { size: 12, ...(i === 0 ? { weight: 600 as const } : {}), cls: "tgc-tip-ink" })
      : text(x + 10, at, fact.slice(0, split), { size: 12, cls: "tgc-tip-key" }) + text(x + width - 10, at, fact.slice(split + 2), { size: 12, cls: "tgc-tip-ink tgc-num", anchor: "end" });
  });
  return `<g ${attributes} aria-hidden="true">${rect(x, y, width, facts.length * 18 + 14, "tgc-tip-bg", 'rx="8"')}${body}</g>`;
}

/** A group whose `<title>` is the hover text for everything inside it. */
export function titled(title: string, inner: string, attributes = ""): string {
  return `<g${attributes ? ` ${attributes}` : ""}><title>${esc(title)}</title>${inner}</g>`;
}
