/**
 * `scatter`: labelled points on two axes, each linear or log, with an optional y = x diagonal.
 *
 * Every point is named at its mark; a point whose name cannot sit beside it without covering another mark or
 * label takes a number that the table explains. A log axis needs a positive domain and positive values. A
 * point missing a coordinate or outside a domain is refused, and a diagonal needs both axes to share a unit.
 */
import { domainGap } from "./scalar.js";
import { linear, linearTicks, log, logTicks } from "./scale.js";
import { fitSvg, sized, stretch, type StaticSize } from "./size.js";
import { circle, line, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, plural, textWidth } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface ScatterPoint {
  id: string;
  label: string;
  x: number | null;
  y: number | null;
  /** The producer's emphasis: drawn filled, the others as open rings. */
  highlight?: boolean;
}

export interface ScatterAxis {
  label: string;
  unit: string;
  scale: "linear" | "log";
  domain: [number, number];
  format?: (value: number) => string;
}

export interface ScatterOptions extends StaticSize {
  x: ScatterAxis;
  y: ScatterAxis;
  /** Draw y = x. Both axes must share a unit. */
  diagonal?: { label: string };
  id?: string;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const plain = (v: number) => String(Number(v.toPrecision(3)));

export function scatter(points: ScatterPoint[], o: ScatterOptions): Figure | Refusal {
  const id = o.id ?? "scatter";
  return sized(id, o, () => scatterFigure(points, o, id));
}

function axisGap(axis: ScatterAxis, name: string): string | null {
  if (!axis?.label?.trim() || !axis.unit?.trim()) return `The ${name} axis needs a label and a unit.`;
  if (axis.scale !== "linear" && axis.scale !== "log") return `The ${name} axis scale must be linear or log.`;
  const gap = Array.isArray(axis.domain) ? domainGap(axis.domain) : "The axis needs two finite, increasing bounds.";
  if (gap) return `The ${name} axis: ${gap}`;
  return axis.scale === "log" && axis.domain[0] <= 0 ? `The ${name} axis is logarithmic and needs a positive domain.` : null;
}

function scatterFigure(points: ScatterPoint[], o: ScatterOptions, id: string): Figure | Refusal {
  const gap = axisGap(o.x, "x") ?? axisGap(o.y, "y");
  if (gap) return { id, refused: gap };
  if (!points.length) return { id, refused: "No points recorded." };
  if (new Set(points.map((p) => p.id)).size !== points.length) return { id, refused: "Duplicate point ids." };
  if (o.diagonal) {
    if (o.x.unit !== o.y.unit) return { id, refused: `A diagonal needs one unit on both axes; x is ${o.x.unit} and y is ${o.y.unit}.` };
    if (!o.diagonal.label?.trim()) return { id, refused: "A diagonal needs a label." };
    if (Math.max(o.x.domain[0], o.y.domain[0]) >= Math.min(o.x.domain[1], o.y.domain[1])) return { id, refused: "The two domains share no range, so the diagonal would not cross the plot." };
  }
  for (const p of points) {
    if (p.x === null || p.y === null || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return { id, refused: `${p.label}: both an x and a y value are required.` };
    for (const [value, axis, name] of [[p.x, o.x, "x"], [p.y, o.y, "y"]] as const) {
      if (axis.scale === "log" && value <= 0) return { id, refused: `${p.label}: ${value} cannot sit on a logarithmic ${name} axis.` };
      if (value < axis.domain[0] || value > axis.domain[1]) return { id, refused: `${p.label}: ${value} lies outside the ${axis.domain[0]} to ${axis.domain[1]} ${axis.unit} ${name} axis.` };
    }
  }
  const fx = o.x.format ?? plain, fy = o.y.format ?? plain;
  let numbered = new Map<string, string>();
  const wide = fitSvg(o, (w, h) => stretch((extra) => { const drawn = draw(points as Array<ScatterPoint & { x: number; y: number }>, o, w, extra); numbered = drawn.numbered; return drawn.svg; }, h));
  const above = points.filter((p) => p.y! > p.x!).length;
  return {
    id,
    finding: `${points.length} ${plural(points.length, "point")} of ${o.y.label.toLowerCase()} against ${o.x.label.toLowerCase()}${o.diagonal ? `; ${above} above the diagonal` : ""}.`,
    lede: `${o.x.label}: ${fx(o.x.domain[0])} to ${fx(o.x.domain[1])} ${o.x.unit}, ${o.x.scale}. ${o.y.label}: ${fy(o.y.domain[0])} to ${fy(o.y.domain[1])} ${o.y.unit}, ${o.y.scale}.`,
    read: `Each mark is one point at its recorded x and y.${o.x.scale === "log" || o.y.scale === "log" ? " A log axis gives each factor of ten the same distance." : ""}${o.diagonal ? ` The dashed line is ${o.diagonal.label}: where y equals x.` : ""}`,
    svg: { wide, narrow: null },
    table: table(`${capitalize(o.y.label)} against ${o.x.label.toLowerCase()}`, [{ label: "Point" }, ...(numbered.size ? [{ label: "Mark", numeric: true }] : []), { label: o.x.label, numeric: true }, { label: o.y.label, numeric: true }], points.map((p) => [p.label, ...(numbered.size ? [numbered.get(p.id) ?? ""] : []), `${fx(p.x!)} ${o.x.unit}`, `${fy(p.y!)} ${o.y.unit}`])),
    note: { method: `Producer-supplied coordinates on ${o.x.scale} x and ${o.y.scale} y axes with the domains shown; nothing is fitted or inferred.`, n: `${points.length} ${plural(points.length, "point")}.`, exclusions: [] },
  };
}

function draw(points: Array<ScatterPoint & { x: number; y: number }>, o: ScatterOptions, width: number, extra = 0): { svg: string; numbered: Map<string, string> } {
  const fx = o.x.format ?? plain, fy = o.y.format ?? plain, size = 12;
  const tickW = Math.max(...logOrLinear(o.y).map((t) => textWidth(fy(t), size, "mono")));
  const left = Math.ceil(tickW) + 16, right = width - 16, top = 32, bottom = top + Math.max(260, Math.round((right - left) * 0.45)) + extra;
  const mk = (a: ScatterAxis, range: [number, number]) => (a.scale === "log" ? log(a.domain, range) : linear(a.domain, range));
  const px = mk(o.x, [left, right]), py = mk(o.y, [bottom, top]);
  let out = "";
  for (const t of logOrLinear(o.y)) out += line(left, py(t), right, py(t), "tgc-gridline") + text(left - 8, py(t) + 4, fy(t), { cls: "tgc-ink-muted tgc-num", anchor: "end" });
  for (const t of logOrLinear(o.x)) out += line(px(t), top, px(t), bottom, "tgc-gridline") + text(px(t), bottom + 18, fx(t), { cls: "tgc-ink-muted tgc-num", anchor: "middle" });
  out += line(left, bottom, right, bottom, "tgc-axis") + line(left, top, left, bottom, "tgc-axis");
  out += text((left + right) / 2, bottom + 40, `${o.x.label} (${o.x.unit}${o.x.scale === "log" ? ", log" : ""})`, { cls: "tgc-ink-muted", anchor: "middle" });
  out += text(left, 12, `${o.y.label} (${o.y.unit}${o.y.scale === "log" ? ", log" : ""})`, { cls: "tgc-ink-muted" });
  const obstacles: Box[] = points.map((p) => ({ x0: px(p.x) - 8, y0: py(p.y) - 8, x1: px(p.x) + 8, y1: py(p.y) + 8 }));
  if (o.diagonal) {
    const lo = Math.max(o.x.domain[0], o.y.domain[0]), hi = Math.min(o.x.domain[1], o.y.domain[1]);
    out += line(px(lo), py(lo), px(hi), py(hi), "tgc-threshold");
    out += text(px(hi) - 6, py(hi) + 18, o.diagonal.label, { cls: "tgc-mark-label", anchor: "end" });
    obstacles.push({ x0: px(hi) - 12 - textWidth(o.diagonal.label, size), y0: py(hi) + 4, x1: px(hi), y1: py(hi) + 22 });
  }
  const bounds: Box = { x0: left - 2, y0: top - 14, x1: right + 2, y1: bottom };
  const numbered = new Map<string, string>();
  let labels = "", marks = "";
  for (const p of [...points].sort((a, b) => Number(!!a.highlight) - Number(!!b.highlight))) {
    marks += titled(`${p.label}: ${fx(p.x)} ${o.x.unit}, ${fy(p.y)} ${o.y.unit}`, circle(px(p.x), py(p.y), 7, p.highlight ? "tgc-pt-front" : "tgc-pt"));
  }
  for (const p of points) {
    const cx = px(p.x), cy = py(p.y), w = textWidth(p.label, size);
    const near: Array<[number, number, "start" | "end" | "middle"]> = [[cx + 12, cy + 4, "start"], [cx - 12, cy + 4, "end"], [cx, cy - 13, "middle"], [cx, cy + 22, "middle"], [cx + 14, cy - 18, "start"], [cx - 14, cy - 18, "end"], [cx + 14, cy + 24, "start"], [cx - 14, cy + 24, "end"]];
    let done = false;
    for (const [lx, ly, anchor] of near) {
      const x0 = anchor === "start" ? lx : anchor === "end" ? lx - w : lx - w / 2;
      const box: Box = { x0, y0: ly - 12, x1: x0 + w, y1: ly + 4 };
      if (box.x0 < bounds.x0 || box.x1 > bounds.x1 || box.y0 < bounds.y0 || box.y1 > bounds.y1 || obstacles.some((b) => overlaps(b, box))) continue;
      obstacles.push(box);
      labels += text(lx, ly, p.label, { cls: "tgc-ink", anchor });
      done = true;
      break;
    }
    if (!done) {
      const mark = String(numbered.size + 1);
      numbered.set(p.id, mark);
      labels += text(cx + 10, cy - 10, mark, { cls: "tgc-ink tgc-num" });
    }
  }
  return { svg: svgRoot(width, bottom + 50, out + marks + labels), numbered };
}

function logOrLinear(axis: ScatterAxis): number[] {
  return axis.scale === "log" ? logTicks(axis.domain[0], axis.domain[1]) : linearTicks(axis.domain[0], axis.domain[1], 5);
}
