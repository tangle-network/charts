/**
 * `dumbbells`: before and after per row, each row on its own scale.
 *
 * Rows measure different things in different units, so no scale is shared and no comparison across rows is
 * implied. A row names its instrument; a row without one, an endpoint that is missing or outside the row's
 * domain, or a missing unit is refused.
 */
import { domainGap } from "./scalar.js";
import { fitSvg, sized, type StaticSize } from "./size.js";
import { circle, line, polyline, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, plural, textWidth, wrap } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface DumbbellRow {
  id: string;
  label: string;
  /** The recorded value before and after the change. */
  before: number | null;
  after: number | null;
  /** This row's own axis; both endpoints must lie inside it. */
  domain: [number, number];
  unit: string;
  /** What measured the row's values: a test, a log query, a meter. Required. */
  instrument: string;
  /** When the pair was recorded, shown on a date column when any row has one. */
  at?: string;
  tags?: readonly string[];
  formatValue?: (value: number) => string;
}

export interface DumbbellsOptions extends StaticSize {
  /** What the rows record, lower case: "measured changes". */
  measure: string;
  id?: string;
}

const GAP = 16;
const plain = (v: number) => String(Number(v.toPrecision(3)));

export function dumbbells(rows: DumbbellRow[], o: DumbbellsOptions): Figure | Refusal {
  const id = o.id ?? "dumbbells";
  return sized(id, o, () => dumbbellsFigure(rows, o, id));
}

function dumbbellsFigure(rows: DumbbellRow[], o: DumbbellsOptions, id: string): Figure | Refusal {
  if (!o.measure?.trim()) return { id, refused: "Dumbbells need a measure." };
  if (!rows.length) return { id, refused: `No ${o.measure} recorded.` };
  if (new Set(rows.map((r) => r.id)).size !== rows.length) return { id, refused: "Duplicate dumbbell row ids." };
  for (const row of rows) {
    if (!row.instrument?.trim()) return { id, refused: `${row.label}: no instrument is named; a before and after pair without one is not drawn.` };
    if (!row.unit?.trim()) return { id, refused: `${row.label}: no unit is recorded.` };
    const gap = Array.isArray(row.domain) ? domainGap(row.domain) : "The axis needs two finite, increasing bounds.";
    if (gap) return { id, refused: `${row.label}: ${gap}` };
    if (row.before === null || row.after === null || !Number.isFinite(row.before) || !Number.isFinite(row.after)) return { id, refused: `${row.label}: both the before and the after value are required.` };
    for (const value of [row.before, row.after]) if (value < row.domain[0] || value > row.domain[1]) return { id, refused: `${row.label}: ${value} lies outside its ${row.domain[0]} to ${row.domain[1]} ${row.unit} axis.` };
  }
  const data = rows.map((r) => ({ ...r, before: r.before!, after: r.after!, fmt: r.formatValue ?? plain }));
  const rose = data.filter((r) => r.after > r.before).length, fell = data.filter((r) => r.after < r.before).length;
  return {
    id,
    finding: `${data.length} ${o.measure}: ${rose} rose, ${fell} fell, ${data.length - rose - fell} unchanged, each on its own scale.`,
    lede: `Every row names its instrument; values are not comparable across rows.`,
    read: "An open ring is the before value and a filled dot the after value, joined by a line on that row's own axis, whose bounds are printed at its ends.",
    svg: { wide: fitSvg(o, (w) => draw(data, w)), narrow: null },
    table: table(capitalize(o.measure), [{ label: "Row" }, ...(data.some((r) => r.at) ? [{ label: "Recorded" }] : []), { label: "Before", numeric: true }, { label: "After", numeric: true }, { label: "Unit" }, { label: "Instrument" }],
      data.map((r) => [r.label, ...(data.some((x) => x.at) ? [r.at ?? ""] : []), r.fmt(r.before), r.fmt(r.after), r.unit, r.instrument])),
    note: { method: "Producer-supplied before and after values, each row on its own axis with its own unit and instrument. No rank, test or cross-row comparison is inferred.", n: `${data.length} ${plural(data.length, "pair")}.`, exclusions: [] },
  };
}

function draw(rows: Array<DumbbellRow & { before: number; after: number; fmt: (v: number) => string }>, width: number): string {
  const size = 12, dated = rows.some((r) => r.at);
  const atW = dated ? Math.max(...rows.map((r) => textWidth(r.at ?? "", size))) + GAP : 0;
  const nameW = Math.min(width * 0.36, Math.max(...rows.flatMap((r) => [textWidth([r.label, ...(r.tags ?? [])].join(" · "), size), textWidth(r.instrument, size)])));
  const valueW = Math.max(...rows.map((r) => textWidth(`${r.fmt(r.before)} → ${r.fmt(r.after)} ${r.unit}`, size, "mono")));
  const x0 = atW + nameW + 2 * GAP, x1 = Math.max(x0 + 120, width - valueW - GAP), rowH = 48;
  let body = "";
  rows.forEach((r, i) => {
    const y = 6 + i * rowH, mid = y + 16;
    const px = (v: number) => x0 + ((v - r.domain[0]) / (r.domain[1] - r.domain[0])) * (x1 - x0);
    const name = wrap([r.label, ...(r.tags ?? [])].join(" · "), nameW, size, "sans", 1).lines[0]!;
    const instrument = wrap(r.instrument, nameW, size, "sans", 1).lines[0]!;
    let marks = "";
    if (dated) marks += text(0, y + 20, r.at ?? "", { cls: "tgc-ink-muted tgc-num" });
    marks += text(atW, y + 14, name, { cls: "tgc-ink", weight: 600 }) + text(atW, y + 32, instrument, { cls: "tgc-ink-muted" });
    marks += line(x0, mid, x1, mid, "tgc-gridline");
    marks += text(x0, y + 40, `${r.fmt(r.domain[0])}`, { cls: "tgc-ink-muted tgc-num" }) + text(x1, y + 40, `${r.fmt(r.domain[1])} ${r.unit}`, { cls: "tgc-ink-muted tgc-num", anchor: "end" });
    marks += polyline([[px(r.before), mid], [px(r.after), mid]], "tgc-series-line tgc-checker-other");
    marks += circle(px(r.before), mid, 7, "tgc-pt") + circle(px(r.after), mid, 7, "tgc-pt-front");
    marks += text(x1 + GAP, mid + 4, `${r.fmt(r.before)} → ${r.fmt(r.after)} ${r.unit}`, { cls: "tgc-ink tgc-num" });
    body += titled(`${r.label}: ${r.fmt(r.before)} to ${r.fmt(r.after)} ${r.unit}, measured by ${r.instrument}`, marks);
    if (i < rows.length - 1) body += line(0, y + rowH - 4, width, y + rowH - 4, "tgc-rule");
  });
  return svgRoot(width, rows.length * rowH + 8, body);
}
