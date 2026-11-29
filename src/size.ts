/**
 * Target-size drawing for slides and posters.
 *
 * A figure drawn for a fixed box states its outer `width` and `height` and a text floor
 * (`text: { min: 18 }`). The figure is laid out in logical units whose scale is the smallest text
 * the figure sets divided into the floor: labels wrap, values are placed and rows are spaced
 * against `width / scale`, with every gap, row pitch and mark growing with the text. The root
 * `<svg>` then spans exactly `width` px with a `viewBox` of the logical size, so no text can
 * overflow its label column and no CSS font size is needed. A figure whose content needs more
 * room than the box is refused, never clipped or shrunk below the floor.
 */

import { WIDE, wideWidth } from "./svg.js";
import type { Refusal } from "./types.js";

/** The box a static figure draws into. Without `text` or `height` a figure keeps its default render. */
export interface StaticSize {
  /** The wide render's outer width in px (at least 300). A figure with a `text` floor or `height` defaults to 720. */
  width?: number;
  /** The outer height in px. The figure is refused when its content is taller at the text floor; a shorter figure is top-aligned in it. */
  height?: number;
  /** `min` is the smallest rendered text in px, 18 for a projected slide. */
  text?: { min: number };
}

/** Thrown inside a draw to refuse a figure; `sized` turns it into a `Refusal`. */
class SizeRefusal extends Error {}

const LIMIT = "Figure size";

/** The reason a size cannot be drawn, or null. */
export function sizeGap(o: StaticSize): string | null {
  if (o.width !== undefined && !(Number.isFinite(o.width) && o.width >= 300)) return `${LIMIT}: width must be a number of at least 300 px.`;
  if (o.height !== undefined && !(Number.isFinite(o.height) && o.height > 0)) return `${LIMIT}: height must be a positive number of px.`;
  if (o.text !== undefined && !(Number.isFinite(o.text.min) && o.text.min >= 1 && o.text.min <= 96)) return `${LIMIT}: text.min must be a number from 1 to 96 px.`;
  return null;
}

/** True when a figure is drawn to a target box rather than at its default size. */
export const isSized = (o: StaticSize): boolean => o.text !== undefined || o.height !== undefined;

const FONT_SIZE = /font-size="([\d.]+)"/g;
const ROOT = /^<svg\b([^>]*)>/;
const attribute = (tag: string, name: string): string | undefined => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];

/** The smallest `font-size` attribute in a drawn SVG; null when it sets none. */
export function smallestText(svg: string): number | null {
  let min: number | null = null;
  for (const match of svg.matchAll(FONT_SIZE)) {
    const size = Number(match[1]);
    if (min === null || size < min) min = size;
  }
  return min;
}

/**
 * The wide SVG for `o`. `draw` takes a width in logical px and returns the figure's `<svg>`.
 * Unsized, that is the figure's default render at `o.width` (or 720). Sized, `draw` runs once at the
 * box width to find its smallest text, then again at `width / scale`; a content overflow throws
 * a refusal that `sized` turns into a `Refusal`.
 */
export function fitSvg(o: StaticSize, draw: (width: number) => string): string {
  if (!isSized(o)) return draw(wideWidth(o.width));
  const width = o.width ?? WIDE;
  const floor = o.text?.min ?? 0;
  // The text floor sets the scale, and the scale sets the logical width a figure wraps against, which can
  // change which text sizes it uses: iterate to the fixed point.
  let scale = 1;
  let svg = draw(width);
  let probe = smallestText(svg);
  for (let pass = 0; pass < 4 && floor > 0 && probe !== null; pass++) {
    const next = Math.max(1, floor / probe);
    if (Math.abs(next - scale) < 1e-6) break;
    scale = next;
    svg = draw(width / scale);
    probe = smallestText(svg);
  }
  const logical = width / scale;
  if (floor > 0 && probe !== null && probe * scale < floor - 0.01) throw new SizeRefusal(`${LIMIT}: the text floor of ${floor} px did not settle.`);
  const root = ROOT.exec(svg);
  const drawnWidth = Number(root && attribute(root[1]!, "width")), drawnHeight = Number(root && attribute(root[1]!, "height"));
  if (!root || !(drawnWidth > 0) || !(drawnHeight > 0)) throw new Error("fitSvg: a figure drew no sized <svg> root.");
  const shown = Number((probe ?? 0) * scale).toFixed(0);
  if (drawnWidth > logical + 0.5) throw new SizeRefusal(`${LIMIT}: the figure needs ${Math.ceil(drawnWidth * scale)} px of width at ${shown} px text, and ${width} px was given.`);
  const contentHeight = drawnHeight * scale;
  if (o.height !== undefined && contentHeight > o.height + 0.5) throw new SizeRefusal(`${LIMIT}: the figure needs ${Math.ceil(contentHeight)} px of height at ${shown} px text, and ${o.height} px was given.`);
  const outerHeight = o.height ?? Math.ceil(contentHeight);
  const logicalHeight = Math.round((outerHeight / scale) * 100) / 100, logicalWidth = Math.round(logical * 100) / 100;
  // The figure's own size, viewBox and inline style give way to the target box; its other attributes stay.
  const kept = root[1]!.replace(/\s(?:width|height|viewBox|style)="[^"]*"/g, "");
  const head = `<svg${kept} width="${width}" height="${outerHeight}" viewBox="0 0 ${logicalWidth} ${logicalHeight}" data-text-scale="${Math.round(scale * 1000) / 1000}">`;
  return head + svg.slice(root[0].length);
}

/** Runs a figure body that calls `fitSvg`: an unusable size or a content overflow is a `Refusal`, never a thrown error. */
export function sized<T>(id: string, o: StaticSize, body: () => T): T | Refusal {
  const gap = sizeGap(o);
  if (gap) return { id, refused: gap };
  try {
    return body();
  } catch (error) {
    if (error instanceof SizeRefusal) return { id, refused: error.message };
    throw error;
  }
}
