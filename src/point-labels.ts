/** Names beside points: each takes the first free place around its mark, or a number the table explains. */
import { line, text } from "./svg.js";
import { textWidth } from "./text.js";

export interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Where a name may sit from its point. `leader` joins it to the point with a line. */
export type LabelPlace = readonly [dx: number, dy: number, anchor: "start" | "end" | "middle", leader?: boolean];

export interface LabelOptions {
  places: readonly LabelPlace[];
  bounds: Box;
  /** What no name may cover. Every placed name joins it. */
  obstacles: Box[];
  /** A name's height above its baseline; it reaches `rise - 8` below. */
  rise: number;
  /** Where the number of a point without room sits. It moves left to stay inside `width`, the figure's own. */
  number: readonly [dx: number, dy: number];
  width: number;
  /** Whether something other than a box is in the way, such as a line between points. */
  blocked?: (box: Box) => boolean;
}

export function placeLabels(points: ReadonlyArray<{ id: string; label: string; x: number; y: number }>, o: LabelOptions): { svg: string; numbered: Map<string, string> } {
  const numbered = new Map<string, string>(), { bounds, obstacles } = o;
  const free = (box: Box) => box.x0 >= bounds.x0 && box.x1 <= bounds.x1 && box.y0 >= bounds.y0 && box.y1 <= bounds.y1 && !o.blocked?.(box) && !obstacles.some((other) => overlaps(other, box));
  const svg = points.map(({ id, label, x, y }) => {
    const width = textWidth(label, 12);
    for (const [dx, dy, anchor, leader] of o.places) {
      const at = x + dx, base = y + dy, x0 = anchor === "start" ? at : anchor === "end" ? at - width : at - width / 2;
      const box: Box = { x0, y0: base - o.rise, x1: x0 + width, y1: base + o.rise - 8 };
      if (!free(box)) continue;
      obstacles.push(box);
      return (leader ? line(x, y, anchor === "start" ? at - 3 : at + 3, base - 4, "tgc-leader") : "") + text(at, base, label, { cls: "tgc-ink", anchor });
    }
    const mark = String(numbered.size + 1);
    numbered.set(id, mark);
    return text(Math.min(x + o.number[0], o.width - textWidth(mark, 12, "mono")), y + o.number[1], mark, { cls: "tgc-ink tgc-num" });
  }).join("");
  return { svg, numbered };
}
