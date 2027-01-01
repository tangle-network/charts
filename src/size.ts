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

import { MIN_WIDTH, NARROW, WIDE } from "./svg.js";
import type { Figure, Refusal } from "./types.js";

/** The box a static figure draws into. Without `text` or `height` a figure keeps its default render. */
export interface StaticSize {
  /** The wide render's outer width in px, at least 300; a narrower width is refused. Without it a figure draws at 720. */
  width?: number;
  /** The most height in px the figure may use. It is refused when its content is taller at the text floor; a shorter figure keeps its natural height (see `svg.size`), and one whose plot can grow fills it. */
  height?: number;
  /** `min` is the smallest rendered text in px, 18 for a projected slide. */
  text?: { min: number };
}

/** Thrown inside a draw to refuse a figure; `figure` turns it into a `Refusal`. */
class SizeRefusal extends Error {}

const LIMIT = "Figure size";

/**
 * The reason a caller's `width` cannot be drawn, or null. A width below the minimum is refused with both numbers rather
 * than drawn at 720 px: a 720 px figure scaled into a 273 px cell sets its 12 px labels at under 5 px.
 */
function widthGap(width: number | undefined): string | null {
  if (width === undefined) return null;
  if (typeof width !== "number" || !Number.isFinite(width)) {
    const given = typeof width === "number" ? String(width) : typeof width;
    return `${LIMIT}: width must be a finite number of px, at least ${MIN_WIDTH}; got ${given}.`;
  }
  if (width < MIN_WIDTH) return `${LIMIT}: width ${width} px is below the ${MIN_WIDTH} px minimum. Draw the figure in a cell at least ${MIN_WIDTH} px wide.`;
  return null;
}

/** The reason a size cannot be drawn, or null. */
export function sizeGap(o: StaticSize): string | null {
  const width = widthGap(o.width);
  if (width) return width;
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

/** Clear space kept inside every sized figure, in output px, so no glyph or mark touches the edge. */
export const MARGIN = 8;

const rootHeight = (svg: string): number => Number(attribute(ROOT.exec(svg)?.[1] ?? "", "height"));

/**
 * Lets a figure whose plot can grow use spare height. `draw(width, extra)` returns the figure's `<svg>` with `extra`
 * logical px added to its plot; the result takes the height the box leaves (logical px), or undefined when none is set.
 * The figure keeps its natural height when that already fills or passes it.
 */
export const stretch = (draw: (width: number, extra: number) => string) => (width: number, avail?: number): string => {
  const natural = draw(width, 0);
  if (avail === undefined) return natural;
  const height = rootHeight(natural);
  return height < avail ? draw(width, Math.floor(avail - height)) : natural;
};

/**
 * The wide SVG for `o`. `draw` takes a width in logical px and the height left for it (logical px, undefined
 * when the box sets none) and returns the figure's `<svg>`. Unsized, that is the figure's default render at
 * `o.width` in whole px (or 720). Sized, `draw` runs at the box width less the margin to find its smallest text, then
 * again at the scaled width until the text floor settles. The result is the figure's natural height, never padded to
 * the box (read it from `svg.size`); a width below the minimum or a content overflow throws a refusal that `figure`
 * turns into a `Refusal`.
 */
export function fitSvg(o: StaticSize, draw: (width: number, height?: number) => string): string {
  const gap = widthGap(o.width);
  if (gap) throw new SizeRefusal(gap);
  if (!isSized(o)) return draw(o.width === undefined ? WIDE : Math.floor(o.width));
  const width = o.width ?? WIDE;
  const floor = o.text?.min ?? 0;
  // The text floor sets the scale, and the scale sets the logical width a figure wraps against, which can
  // change which text sizes it uses: iterate to the fixed point.
  const drawAt = (scale: number) => draw((width - 2 * MARGIN) / scale, o.height === undefined ? undefined : (o.height - 2 * MARGIN) / scale);
  let scale = 1;
  let svg = drawAt(scale);
  let probe = smallestText(svg);
  for (let pass = 0; pass < 4 && floor > 0 && probe !== null; pass++) {
    const next = Math.max(1, floor / probe);
    if (Math.abs(next - scale) < 1e-6) break;
    scale = next;
    svg = drawAt(scale);
    probe = smallestText(svg);
  }
  if (floor > 0 && probe !== null && probe * scale < floor - 0.01) throw new SizeRefusal(`${LIMIT}: the text floor of ${floor} px did not settle.`);
  const root = ROOT.exec(svg);
  const drawnWidth = Number(root && attribute(root[1]!, "width")), drawnHeight = Number(root && attribute(root[1]!, "height"));
  if (!root || !(drawnWidth > 0) || !(drawnHeight > 0)) throw new Error("fitSvg: a figure drew no sized <svg> root.");
  const shown = Number((probe ?? 0) * scale).toFixed(0);
  const inner = (width - 2 * MARGIN) / scale;
  if (drawnWidth > inner + 0.5) throw new SizeRefusal(`${LIMIT}: the figure needs ${Math.ceil(drawnWidth * scale + 2 * MARGIN)} px of width at ${shown} px text, and ${width} px was given.`);
  const contentHeight = drawnHeight * scale + 2 * MARGIN;
  if (o.height !== undefined && contentHeight > o.height + 0.5) throw new SizeRefusal(`${LIMIT}: the figure needs ${Math.ceil(contentHeight)} px of height at ${shown} px text, and ${o.height} px was given.`);
  const outerHeight = o.height === undefined ? Math.ceil(contentHeight) : Math.min(o.height, Math.ceil(contentHeight));
  const round = (n: number) => Math.round(n * 100) / 100;
  const margin = round(MARGIN / scale);
  // The figure's own size, viewBox and inline style give way to the target box; its other attributes stay.
  const kept = root[1]!.replace(/\s(?:width|height|viewBox|style)="[^"]*"/g, "");
  const body = svg.slice(root[0].length, svg.lastIndexOf("</svg>"));
  return `<svg${kept} width="${width}" height="${outerHeight}" viewBox="0 0 ${round(width / scale)} ${round(outerHeight / scale)}" data-text-scale="${Math.round(scale * 1000) / 1000}"><g transform="translate(${margin} ${margin})">${body}</g></svg>`;
}

/** What a figure draws: everything but its id. A body returns this, or the sentence that says why it cannot draw. */
export type Drawing = Omit<Figure, "id">;

/** The one way a figure is made: an unusable size, a refused input or a content overflow is a `Refusal`, never a thrown error. */
export function figure(id: string, o: StaticSize, body: () => Drawing | string): Figure | Refusal {
  try {
    const made = sizeGap(o) ?? body();
    if (typeof made === "string") return { id, refused: made };
    // A sized figure reports the box it used, so a slide layout can centre or align it.
    if (isSized(o)) {
      const tag = ROOT.exec(made.svg.wide)?.[1] ?? "";
      made.svg.size = { width: Number(attribute(tag, "width")), height: Number(attribute(tag, "height")) };
    }
    return { id, ...made };
  } catch (error) {
    if (error instanceof SizeRefusal) return { id, refused: error.message };
    throw error;
  }
}

/** The wide and the phone render of one drawing. A sized figure has no phone render. */
export const renders = (o: StaticSize, draw: (width: number, height?: number) => string, phone = () => draw(NARROW)): { wide: string; narrow: string | null } =>
  ({ wide: fitSvg(o, draw), narrow: isSized(o) ? null : phone() });

/** Whether two rows share an id, so neither could be told from the other. */
export const repeats = (rows: readonly { id: string }[]): boolean => new Set(rows.map((row) => row.id)).size !== rows.length;
