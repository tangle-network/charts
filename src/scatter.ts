/**
 * `scatter`: labelled points on two axes, each linear or log, with an optional y = x diagonal.
 *
 * Every point is named at its mark; a point whose name cannot sit beside it without covering another mark or
 * label takes a number that the table explains. A log axis needs a positive domain and positive values. A
 * point missing a coordinate or outside a domain is refused, and a diagonal needs both axes to share a unit.
 */
import { plainValue } from "./format.js";
import { type Box, placeLabels } from "./point-labels.js";
import { domainGap } from "./scalar.js";
import { scale, ticks, type YScale } from "./scale.js";
import { type Drawing, figure, fitSvg, repeats, type StaticSize, stretch } from "./size.js";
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
  scale: YScale;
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

/** Beside the mark, above it, below it, then at each corner. */
const PLACES = [[12, 4, "start"], [-12, 4, "end"], [0, -13, "middle"], [0, 22, "middle"], [14, -18, "start"], [-14, -18, "end"], [14, 24, "start"], [-14, 24, "end"]] as const;

export function scatter(points: ScatterPoint[], o: ScatterOptions): Figure | Refusal {
  return figure(o.id ?? "scatter", o, () => scatterFigure(points, o));
}

function axisGap(axis: ScatterAxis, name: string): string | null {
  if (!axis?.label?.trim() || !axis.unit?.trim()) return `The ${name} axis needs a label and a unit.`;
  if (axis.scale !== "linear" && axis.scale !== "log") return `The ${name} axis scale must be linear or log.`;
  const gap = Array.isArray(axis.domain) ? domainGap(axis.domain) : "The axis needs two finite, increasing bounds.";
  if (gap) return `The ${name} axis: ${gap}`;
  return axis.scale === "log" && axis.domain[0] <= 0 ? `The ${name} axis is logarithmic and needs a positive domain.` : null;
}

function scatterFigure(points: ScatterPoint[], o: ScatterOptions): Drawing | string {
  const gap = axisGap(o.x, "x") ?? axisGap(o.y, "y");
  if (gap) return gap;
  if (!points.length) return "No points recorded.";
  if (repeats(points)) return "Duplicate point ids.";
  if (o.diagonal) {
    if (o.x.unit !== o.y.unit) return `A diagonal needs one unit on both axes; x is ${o.x.unit} and y is ${o.y.unit}.`;
    if (!o.diagonal.label?.trim()) return "A diagonal needs a label.";
    if (Math.max(o.x.domain[0], o.y.domain[0]) >= Math.min(o.x.domain[1], o.y.domain[1])) return "The two domains share no range, so the diagonal would not cross the plot.";
  }
  for (const p of points) {
    if (p.x === null || p.y === null || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return `${p.label}: both an x and a y value are required.`;
    for (const [value, axis, name] of [[p.x, o.x, "x"], [p.y, o.y, "y"]] as const) {
      if (axis.scale === "log" && value <= 0) return `${p.label}: ${value} cannot sit on a logarithmic ${name} axis.`;
      if (value < axis.domain[0] || value > axis.domain[1]) return `${p.label}: ${value} lies outside the ${axis.domain[0]} to ${axis.domain[1]} ${axis.unit} ${name} axis.`;
    }
  }
  const fx = o.x.format ?? plainValue, fy = o.y.format ?? plainValue;
  let numbered = new Map<string, string>();
  const wide = fitSvg(o, stretch((w, extra) => { const drawn = draw(points as Array<ScatterPoint & { x: number; y: number }>, o, w, extra); numbered = drawn.numbered; return drawn.svg; }));
  const above = points.filter((p) => p.y! > p.x!).length;
  return {
    finding: `${points.length} ${plural(points.length, "point")} of ${o.y.label.toLowerCase()} against ${o.x.label.toLowerCase()}${o.diagonal ? `; ${above} above the diagonal` : ""}.`,
    lede: `${o.x.label}: ${fx(o.x.domain[0])} to ${fx(o.x.domain[1])} ${o.x.unit}, ${o.x.scale}. ${o.y.label}: ${fy(o.y.domain[0])} to ${fy(o.y.domain[1])} ${o.y.unit}, ${o.y.scale}.`,
    read: `Each mark is one point at its recorded x and y.${o.x.scale === "log" || o.y.scale === "log" ? " A log axis gives each factor of ten the same distance." : ""}${o.diagonal ? ` The dashed line is ${o.diagonal.label}: where y equals x.` : ""}`,
    svg: { wide, narrow: null },
    table: table(`${capitalize(o.y.label)} against ${o.x.label.toLowerCase()}`, [{ label: "Point" }, ...(numbered.size ? [{ label: "Mark", numeric: true }] : []), { label: o.x.label, numeric: true }, { label: o.y.label, numeric: true }], points.map((p) => [p.label, ...(numbered.size ? [numbered.get(p.id) ?? ""] : []), `${fx(p.x!)} ${o.x.unit}`, `${fy(p.y!)} ${o.y.unit}`])),
    note: { method: `Producer-supplied coordinates on ${o.x.scale} x and ${o.y.scale} y axes with the domains shown; nothing is fitted or inferred.`, n: `${points.length} ${plural(points.length, "point")}.`, exclusions: [] },
  };
}

function draw(points: Array<ScatterPoint & { x: number; y: number }>, o: ScatterOptions, width: number, extra: number): { svg: string; numbered: Map<string, string> } {
  const fx = o.x.format ?? plainValue, fy = o.y.format ?? plainValue, size = 12;
  const xTicks = ticks(o.x.domain, 5, o.x.scale), yTicks = ticks(o.y.domain, 5, o.y.scale);
  const tickW = Math.max(...yTicks.map((t) => textWidth(fy(t), size, "mono")));
  const left = Math.ceil(tickW) + 16, right = width - 16, top = 32, bottom = top + Math.max(260, Math.round((right - left) * 0.45)) + extra;
  const px = scale(o.x.domain, [left, right], o.x.scale), py = scale(o.y.domain, [bottom, top], o.y.scale);
  let out = "";
  for (const t of yTicks) out += line(left, py(t), right, py(t), "tgc-gridline") + text(left - 8, py(t) + 4, fy(t), { cls: "tgc-ink-muted tgc-num", anchor: "end" });
  for (const t of xTicks) out += line(px(t), top, px(t), bottom, "tgc-gridline") + text(px(t), bottom + 18, fx(t), { cls: "tgc-ink-muted tgc-num", anchor: "middle" });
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
  const labels = placeLabels(points.map((p) => ({ id: p.id, label: p.label, x: px(p.x), y: py(p.y) })), { places: PLACES, bounds: { x0: left - 2, y0: top - 14, x1: right + 2, y1: bottom }, obstacles, rise: 12, number: [10, -10] });
  let marks = "";
  for (const p of [...points].sort((a, b) => Number(!!a.highlight) - Number(!!b.highlight))) {
    marks += titled(`${p.label}: ${fx(p.x)} ${o.x.unit}, ${fy(p.y)} ${o.y.unit}`, circle(px(p.x), py(p.y), 7, p.highlight ? "tgc-pt-front" : "tgc-pt"));
  }
  return { svg: svgRoot(width, bottom + 50, out + marks + labels.svg), numbered: labels.numbered };
}
