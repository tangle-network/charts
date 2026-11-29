/**
 * `slope`: one line per row from its before value to its after value on one shared axis.
 *
 * The producer chooses which rows to highlight; the library decides no status. Mean ticks mark the unweighted
 * mean of each side. A row without both endpoints, a value outside the domain or a unit that differs from the
 * figure's is refused, never drawn as zero.
 */
import { domainGap } from "./scalar.js";
import { fitSvg, sized, stretch, type StaticSize } from "./size.js";
import { circle, line, polyline, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, plural, textWidth } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface SlopeRow {
  id: string;
  label: string;
  before: number | null;
  after: number | null;
  /** The row's unit; when set it must equal the figure's. */
  unit?: string;
}

export interface SlopeOptions extends StaticSize {
  /** What the values measure, lower case: "solve rate". */
  measure: string;
  unit: string;
  /** The shared axis. Out-of-domain values are refused rather than clipped. */
  domain: [number, number];
  /** Column names. Default: Before and After. */
  labels?: { before: string; after: string };
  /** Row ids the producer highlights; the other rows are drawn muted. */
  highlight?: readonly string[];
  formatValue?: (value: number) => string;
  id?: string;
}

const GAP = 16;
/** Room between a label and its axis for the leader that joins them. */
const LEAD = 30;

export function slope(rows: SlopeRow[], o: SlopeOptions): Figure | Refusal {
  const id = o.id ?? "slope";
  return sized(id, o, () => slopeFigure(rows, o, id));
}

function slopeFigure(rows: SlopeRow[], o: SlopeOptions, id: string): Figure | Refusal {
  const gap = domainGap(o.domain);
  if (gap) return { id, refused: gap };
  if (!o.measure?.trim() || !o.unit?.trim()) return { id, refused: "A slope needs a measure and a unit." };
  if (!rows.length) return { id, refused: `No ${o.measure} rows recorded.` };
  if (new Set(rows.map((r) => r.id)).size !== rows.length) return { id, refused: "Duplicate slope row ids." };
  for (const row of rows) {
    if (row.before === null || row.after === null || !Number.isFinite(row.before) || !Number.isFinite(row.after)) return { id, refused: `${row.label}: a slope needs both a before and an after value.` };
    if (row.unit !== undefined && row.unit !== o.unit) return { id, refused: `${row.label}: unit ${row.unit} differs from ${o.unit}; one slope axis holds one unit.` };
    for (const value of [row.before, row.after]) if (value < o.domain[0] || value > o.domain[1]) return { id, refused: `${row.label}: ${value} lies outside the ${o.domain[0]} to ${o.domain[1]} axis.` };
  }
  const missing = (o.highlight ?? []).filter((h) => !rows.some((r) => r.id === h));
  if (missing.length) return { id, refused: `Highlighted ${plural(missing.length, "row")} not recorded: ${missing.join(", ")}.` };
  const fmt = o.formatValue ?? ((v: number) => String(Number(v.toPrecision(3))));
  const names = o.labels ?? { before: "Before", after: "After" };
  const marked = new Set(o.highlight ?? []);
  const data = rows.map((r) => ({ ...r, before: r.before!, after: r.after!, on: marked.has(r.id) }));
  const mean = (pick: (r: (typeof data)[number]) => number) => data.reduce((s, r) => s + pick(r), 0) / data.length;
  const meanBefore = mean((r) => r.before), meanAfter = mean((r) => r.after);
  const rose = data.filter((r) => r.after > r.before).length, fell = data.filter((r) => r.after < r.before).length;
  const widest = data.reduce((a, r) => (r.after - r.before > a.after - a.before ? r : a), data[0]!);
  const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmt(Math.abs(v))}`;
  return {
    id,
    finding: `Mean ${o.measure} moved from ${fmt(meanBefore)} to ${fmt(meanAfter)} ${o.unit} across ${data.length} ${plural(data.length, "row")}: ${rose} rose, ${fell} fell, ${data.length - rose - fell} unchanged.`,
    lede: `The largest rise is ${widest.label}, ${fmt(widest.before)} to ${fmt(widest.after)} ${o.unit}.`,
    read: `Each line joins one row's ${names.before.toLowerCase()} value to its ${names.after.toLowerCase()} value on one shared axis. Ticks mark each side's mean. ${marked.size ? "Accent lines are the rows the producer highlighted." : ""}`.trim(),
    svg: { wide: fitSvg(o, (w, h) => stretch((extra) => draw(data, o, w, names, fmt, signed, meanBefore, meanAfter, extra), h)), narrow: null },
    table: table(`${capitalize(o.measure)}, ${names.before.toLowerCase()} and ${names.after.toLowerCase()}`, [{ label: "Row" }, { label: names.before, numeric: true }, { label: names.after, numeric: true }, { label: "Change", numeric: true }], data.map((r) => [r.label, fmt(r.before), fmt(r.after), signed(r.after - r.before)])),
    note: { method: `Producer-supplied ${names.before.toLowerCase()} and ${names.after.toLowerCase()} values on one ${o.unit} axis from ${fmt(o.domain[0])} to ${fmt(o.domain[1])}. Ticks are unweighted means. Highlights are the producer's; no test or interval is inferred.`, n: `${data.length} ${plural(data.length, "row")}.`, exclusions: [] },
  };
}

function draw(rows: Array<SlopeRow & { before: number; after: number; on: boolean }>, o: SlopeOptions, width: number, names: { before: string; after: string }, fmt: (v: number) => string, signed: (v: number) => string, meanBefore: number, meanAfter: number, extra = 0): string {
  const size = 12, minGap = size * 1.3;
  const nameW = Math.min(width * 0.3, Math.max(...rows.map((r) => textWidth(r.label, size))));
  const leftValueW = Math.max(...rows.map((r) => textWidth(fmt(r.before), size, "mono")));
  const rightW = Math.max(...rows.map((r) => textWidth(`${fmt(r.after)}  ${signed(r.after - r.before)}`, size, "mono")));
  const x0 = Math.ceil(nameW + leftValueW + GAP + LEAD + 8), x1 = Math.max(x0 + 120, width - rightW - LEAD - GAP);
  const top = 46, plotH = Math.max(300, Math.round(rows.length * minGap * 1.6)) + extra, bottom = top + plotH;
  const y = (v: number) => bottom - ((v - o.domain[0]) / (o.domain[1] - o.domain[0])) * plotH;
  // Labels keep a minimum pitch: spread the crowded ones about their lines' ends.
  const spread = (ends: number[]) => {
    const order = ends.map((v, i) => [y(v), i] as const).sort((a, b) => a[0] - b[0]);
    const at = order.map(([v]) => v);
    for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i]!, at[i - 1]! + minGap);
    const over = at[at.length - 1]! - (bottom + 4);
    if (over > 0) for (let i = at.length - 1; i >= 0; i--) at[i] = Math.min(at[i]!, bottom + 4 - (at.length - 1 - i) * minGap);
    const out: number[] = [];
    order.forEach(([, i], k) => { out[i] = at[k]!; });
    return out;
  };
  const leftY = spread(rows.map((r) => r.before)), rightY = spread(rows.map((r) => r.after));
  let body = "";
  body += text(x0, 16, names.before, { cls: "tgc-ink", anchor: "middle", weight: 600 }) + text(x0, 34, `mean ${fmt(meanBefore)}`, { cls: "tgc-ink-muted tgc-num", anchor: "middle" });
  body += text(x1, 16, names.after, { cls: "tgc-ink", anchor: "middle", weight: 600 }) + text(x1, 34, `mean ${fmt(meanAfter)}`, { cls: "tgc-ink-muted tgc-num", anchor: "middle" });
  body += line(x0, top, x0, bottom, "tgc-axis") + line(x1, top, x1, bottom, "tgc-axis");
  const ordered = [...rows.keys()].sort((a, b) => Number(rows[a]!.on) - Number(rows[b]!.on));
  for (const i of ordered) {
    const r = rows[i]!, muted = o.highlight?.length ? !r.on : false, series = muted ? " tgc-checker-other" : "";
    const label = `${r.label}: ${fmt(r.before)} to ${fmt(r.after)} ${o.unit}`;
    let marks = polyline([[x0, y(r.before)], [x1, y(r.after)]], `tgc-series-line${series}`);
    marks += circle(x0, y(r.before), 5, `tgc-series-point${series}`) + circle(x1, y(r.after), 5, `tgc-series-point${series}`);
    const cls = muted ? "tgc-ink-muted" : "tgc-ink";
    // A label moved off its dot to keep its pitch stays tied to it by a leader that ends at the dot.
    const xl = x0 - LEAD, xr = x1 + LEAD;
    marks += line(xl + 4, leftY[i]!, x0, y(r.before), "tgc-leader") + line(xr - 4, rightY[i]!, x1, y(r.after), "tgc-leader");
    marks += text(xl - leftValueW - 8, leftY[i]! + 4, r.label, { cls, anchor: "end", ...(r.on ? { weight: 600 as const } : {}) });
    marks += text(xl, leftY[i]! + 4, fmt(r.before), { cls: `${cls} tgc-num`, anchor: "end" });
    marks += text(xr, rightY[i]! + 4, `${fmt(r.after)}  ${signed(r.after - r.before)}`, { cls: `${cls} tgc-num` });
    body += titled(label, marks);
  }
  for (const [x, m] of [[x0, meanBefore], [x1, meanAfter]] as const) body += line(x - 9, y(m), x + 9, y(m), "tgc-tick");
  body += text((x0 + x1) / 2, bottom + 24, `${fmt(o.domain[0])} to ${fmt(o.domain[1])} ${o.unit}, one axis`, { cls: "tgc-ink-muted", anchor: "middle" });
  return svgRoot(width, bottom + 32, body);
}
