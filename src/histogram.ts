/**
 * `histogram`: the distribution of recorded values, one row per condition, on shared bins and a shared count scale.
 *
 * A row supplies raw `values` (binned here over the domain) or pre-binned `counts`, never both. A value outside the
 * domain, a count that is not a whole number, a count list that does not match the bins or an empty row is refused.
 * Markers (a ceiling, a target) are the producer's lines and must lie inside the domain.
 */
import { domainGap } from "./scalar.js";
import { fitSvg, sized, stretch, type StaticSize } from "./size.js";
import { linear, linearTicks } from "./scale.js";
import { line, rect, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, plural, textWidth } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface HistogramRow {
  id: string;
  label: string;
  /** Raw observations, binned over the domain. */
  values?: readonly number[];
  /** Counts already binned, one per bin. */
  counts?: readonly number[];
  /** A recorded ceiling for this row, drawn as a dashed line. */
  ceiling?: number;
}

export interface HistogramMarker { at: number; label: string }

export interface HistogramOptions extends StaticSize {
  /** What a value is, lower case: "score". */
  measure: string;
  unit: string;
  domain: [number, number];
  /** Equal-width bins over the domain, 1 to 200. */
  bins: number;
  /** Producer lines shared by every row, such as a pass mark. */
  markers?: readonly HistogramMarker[];
  formatValue?: (value: number) => string;
  id?: string;
}

const GAP = 16;

export function histogram(rows: HistogramRow[], o: HistogramOptions): Figure | Refusal {
  const id = o.id ?? "histogram";
  return sized(id, o, () => histogramFigure(rows, o, id));
}

function histogramFigure(rows: HistogramRow[], o: HistogramOptions, id: string): Figure | Refusal {
  const gap = domainGap(o.domain);
  if (gap) return { id, refused: gap };
  if (!o.measure?.trim() || !o.unit?.trim()) return { id, refused: "A histogram needs a measure and a unit." };
  if (!Number.isInteger(o.bins) || o.bins < 1 || o.bins > 200) return { id, refused: "Bins must be a whole number from 1 to 200." };
  if (!rows.length) return { id, refused: `No ${o.measure} recorded.` };
  if (new Set(rows.map((r) => r.id)).size !== rows.length) return { id, refused: "Duplicate histogram row ids." };
  const [lo, hi] = o.domain, inside = (v: number) => Number.isFinite(v) && v >= lo && v <= hi;
  for (const m of o.markers ?? []) if (!inside(m.at) || !m.label?.trim()) return { id, refused: `Marker ${m.label || "(unnamed)"} needs a label and a position inside the ${lo} to ${hi} axis.` };
  const binned: Array<{ row: HistogramRow; counts: number[]; n: number }> = [];
  for (const row of rows) {
    if ((row.values === undefined) === (row.counts === undefined)) return { id, refused: `${row.label}: give either values or counts, not both and not neither.` };
    let counts: number[];
    if (row.values) {
      counts = new Array<number>(o.bins).fill(0);
      for (const v of row.values) {
        if (!inside(v)) return { id, refused: `${row.label}: ${v} lies outside the ${lo} to ${hi} ${o.unit} axis.` };
        counts[Math.min(o.bins - 1, Math.floor(((v - lo) / (hi - lo)) * o.bins))]!++;
      }
    } else {
      if (row.counts!.length !== o.bins) return { id, refused: `${row.label}: ${row.counts!.length} counts for ${o.bins} bins.` };
      if (row.counts!.some((c) => !Number.isInteger(c) || c < 0)) return { id, refused: `${row.label}: counts must be whole numbers of at least 0.` };
      counts = [...row.counts!];
    }
    const n = counts.reduce((s, c) => s + c, 0);
    if (n === 0) return { id, refused: `${row.label}: no observations.` };
    if (row.ceiling !== undefined && !inside(row.ceiling)) return { id, refused: `${row.label}: ceiling ${row.ceiling} lies outside the axis.` };
    binned.push({ row, counts, n });
  }
  const fmt = o.formatValue ?? ((v: number) => String(Number(v.toPrecision(3))));
  const edges = (i: number) => fmt(lo + ((hi - lo) * i) / o.bins);
  const total = binned.reduce((s, b) => s + b.n, 0), tallest = Math.max(...binned.flatMap((b) => b.counts));
  return {
    id,
    finding: `${total} ${o.measure} ${plural(total, "observation")} in ${binned.length} ${plural(binned.length, "row")}, ${o.bins} equal bins from ${fmt(lo)} to ${fmt(hi)} ${o.unit}.`,
    lede: binned.map((b) => `${b.row.label}: n=${b.n}`).join("; ") + ".",
    read: "Bar height is the count in a bin; every row shares the bins and the count scale, so heights compare across rows. Dashed lines are the producer's markers and ceilings.",
    svg: { wide: fitSvg(o, (w, h) => stretch((extra) => draw(binned, o, w, fmt, tallest, extra), h)), narrow: null },
    table: table(`${capitalize(o.measure)} by bin`, [{ label: "Bin" }, ...binned.map((b) => ({ label: b.row.label, numeric: true }))], Array.from({ length: o.bins }, (_, i) => [`${edges(i)} to ${edges(i + 1)}`, ...binned.map((b) => String(b.counts[i]))])),
    note: { method: `Equal-width bins over ${fmt(lo)} to ${fmt(hi)} ${o.unit}; a value on a bin edge falls in the upper bin, and the top edge in the last. Every row shares one count scale (0 to ${tallest}).`, n: `${total} observations in ${binned.length} ${plural(binned.length, "row")}.`, exclusions: [] },
  };
}

function draw(rows: Array<{ row: HistogramRow; counts: number[]; n: number }>, o: HistogramOptions, width: number, fmt: (v: number) => string, tallest: number, extra = 0): string {
  const size = 12, left = Math.ceil(Math.min(width * 0.22, Math.max(...rows.map((b) => textWidth(b.row.label, size))))) + GAP, right = width - GAP;
  const x = linear(o.domain, [left, right]), bw = (right - left) / o.bins, headH = o.markers?.length ? 22 : 4, plotH = 72 + Math.floor(extra / rows.length), rowH = plotH + 26;
  let body = "";
  for (const m of o.markers ?? []) body += text(x(m.at), 14, m.label, { cls: "tgc-ink", anchor: x(m.at) > (left + right) / 2 ? "end" : "start" });
  rows.forEach((b, i) => {
    const y = headH + i * rowH, base = y + plotH + 4;
    let marks = text(0, y + 18, b.row.label, { cls: "tgc-ink", weight: 600 }) + text(0, y + 36, `n=${b.n}`, { cls: "tgc-ink-muted tgc-num" });
    marks += line(left, base, right, base, "tgc-axis");
    b.counts.forEach((c, k) => {
      const h = (c / tallest) * plotH;
      marks += rect(left + k * bw + 1, base - h, Math.max(1, bw - 2), h, "tgc-bar");
      if (c === Math.max(...b.counts) && c > 0) marks += text(left + k * bw + bw / 2, base - h - 4, String(c), { cls: "tgc-ink tgc-num", anchor: "middle" });
    });
    for (const at of [...(o.markers ?? []).map((m) => m.at), ...(b.row.ceiling !== undefined ? [b.row.ceiling] : [])]) marks += line(x(at), y, x(at), base, "tgc-threshold");
    if (b.row.ceiling !== undefined) marks += text(x(b.row.ceiling) + (x(b.row.ceiling) > (left + right) / 2 ? -6 : 6), y + 8, `ceiling ${fmt(b.row.ceiling)}`, { cls: "tgc-ink-muted", anchor: x(b.row.ceiling) > (left + right) / 2 ? "end" : "start" });
    body += titled(`${b.row.label}: ${b.n} observations, tallest bin ${Math.max(...b.counts)}`, marks);
  });
  const axisY = headH + rows.length * rowH;
  for (const t of linearTicks(o.domain[0], o.domain[1], Math.max(3, Math.floor((right - left) / 110)))) {
    body += line(x(t), axisY - 22, x(t), axisY - 18, "tgc-axis") + text(x(t), axisY - 2, fmt(t), { cls: "tgc-ink-muted tgc-num", anchor: "middle" });
  }
  body += text(right, axisY + 18, `${o.unit}, ${o.bins} bins, one count scale`, { cls: "tgc-ink-muted", anchor: "end" });
  return svgRoot(width, axisY + 26, body);
}
