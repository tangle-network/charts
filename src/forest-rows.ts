/** Measured estimates on one axis: a dot, its recorded 95% interval and, beside each row, whether it meets a registered bar. */
import { formatSpanDuration } from "./format.js";
import { type Band, drawRows, type PlotRow, type RowColumn } from "./rows.js";
import { fitSvg, isSized, sized, type StaticSize } from "./size.js";
import { NARROW } from "./svg.js";
import { table } from "./table.js";
import { capitalize, listJoin, plural } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface ForestRow {
  id: string;
  label: string;
  /** The point estimate, in the figure's unit. */
  value: number;
  /** The producer's 95% confidence interval. Without one the row draws its point only and says so. */
  interval?: Band | null;
  n?: number;
  /** Recorded facts shown on hover, one `key: value` line each. */
  facts?: readonly string[];
}

export interface ForestRowsOptions extends StaticSize {
  measure: string;
  /** `%`, `x` and `ms` have their own format; any other unit follows its number, and an empty one leaves it plain. */
  unit: string;
  /** The value each row is held to, drawn as a dashed line. */
  bar?: number;
  /** Whether an estimate meets the bar from below. Default false. */
  lowerIsBetter?: boolean;
  /** The axis. Default: from zero to the largest value, and 0 to 100 for percentages inside it. */
  domain?: [number, number];
  /** Measurements left out, each with its reason. */
  excluded?: string[];
  id?: string;
}

const number = (value: number) => value !== 0 && Math.abs(value) < 0.01 ? String(Number(value.toPrecision(2))) : value.toLocaleString("en-US", { maximumFractionDigits: 2 });

function formatIn(unit: string): (value: number) => string {
  if (unit === "ms") return (value) => value < 0 ? `-${formatSpanDuration(-value)}` : formatSpanDuration(value);
  if (unit === "%" || unit === "x") return (value) => `${number(value)}${unit}`;
  return (value) => unit ? `${number(value)} ${unit}` : number(value);
}

export function forestRows(rows: ForestRow[], o: ForestRowsOptions): Figure | Refusal {
  return sized(o.id ?? "forest-rows", o, () => forestRowsFigure(rows, o));
}

function forestRowsFigure(rows: ForestRow[], o: ForestRowsOptions): Figure | Refusal {
  const id = o.id ?? "forest-rows", { bar } = o, lower = o.lowerIsBetter ?? false;
  if (!rows.length) return { id, refused: "No estimates recorded." };
  if (!o.measure?.trim()) return { id, refused: "Forest rows need the name of what was measured." };
  if (new Set(rows.map((r) => r.id)).size !== rows.length) return { id, refused: "Duplicate forest row ids." };
  if (bar !== undefined && !Number.isFinite(bar)) return { id, refused: "The bar must be a finite value." };
  for (const r of rows) {
    if (!Number.isFinite(r.value)) return { id, refused: `${r.label}: the estimate is not a finite value.` };
    if (r.n !== undefined && (!Number.isInteger(r.n) || r.n < 1)) return { id, refused: `${r.label}: n must be a whole number of at least 1.` };
    if (r.interval && !(r.interval.every(Number.isFinite) && r.interval[0] <= r.value && r.value <= r.interval[1])) return { id, refused: `${r.label}: an interval must hold its estimate.` };
  }
  const values = [...rows.flatMap((r) => [r.value, ...(r.interval ?? [])]), ...(bar === undefined ? [] : [bar])];
  const low = Math.min(0, ...values), high = Math.max(0, ...values);
  const [min, max] = o.domain ?? (o.unit === "%" && low === 0 && high <= 100 ? [0, 100] : [low * 1.05, high * 1.05 || (low < 0 ? 0 : 1)]);
  if (!(Number.isFinite(min) && Number.isFinite(max) && min < max) || values.some((value) => value < min || value > max)) return { id, refused: "The axis must be two increasing bounds around every estimate, interval and bar." };

  const format = formatIn(o.unit);
  const meets = (r: ForestRow) => (lower ? r.value <= bar! : r.value >= bar!);
  const verdict = (r: ForestRow) => (meets(r) ? "meets" : "misses");
  const crosses = (r: ForestRow) => bar !== undefined && !!r.interval && r.interval[0] < bar && bar < r.interval[1];
  const range = (r: ForestRow) => (r.interval ? `${format(r.interval[0])} to ${format(r.interval[1])}` : "no interval");
  const count = (r: ForestRow) => (r.n === undefined ? "not recorded" : r.n.toLocaleString("en-US"));
  const counted = rows.some((r) => r.n !== undefined);
  const plotted = rows.map((r): PlotRow => ({
    id: r.id, label: r.label, value: r.value, spread: null, ...(r.interval ? { valueBand: r.interval } : {}),
    ...(bar === undefined ? {} : { status: meets(r) ? "pass" as const : "breach" as const }),
    facts: [r.label, `Estimate: ${format(r.value)}`, `95% interval: ${range(r)}`, ...(bar === undefined ? [] : [`Bar ${format(bar)}: ${verdict(r)}${crosses(r) ? ", interval crosses it" : ""}`]), ...(r.n === undefined ? [] : [`Samples: ${count(r)}`]), ...(r.facts ?? [])],
  }));
  // A phone keeps the estimate and its verdict beside a plot wide enough to read. The interval stays drawn, and in the table.
  const draw = (width: number) => {
    const columns: RowColumn[] = [{ head: "Estimate", strong: true, cells: rows.map((r) => format(r.value)) }];
    if (width >= 480) columns.push({ head: "95% interval", cells: rows.map(range) });
    if (bar !== undefined) columns.push({ head: `Bar ${format(bar)}`, cells: rows.map(verdict) });
    if (counted && width >= 480) columns.push({ head: "n", cells: rows.map((r) => (r.n === undefined ? "–" : count(r))) });
    return drawRows(plotted, { measure: o.measure, scale: "linear", min, max, format, columns, ...(bar === undefined ? {} : { threshold: bar }) }, width);
  };
  const bare = rows.filter((r) => !r.interval), open = rows.filter(crosses);
  return {
    id,
    finding: bar === undefined ? `${capitalize(o.measure)}: ${rows.length} ${plural(rows.length, "estimate")} from ${format(Math.min(...rows.map((r) => r.value)))} to ${format(Math.max(...rows.map((r) => r.value)))}.`
      : `${rows.filter(meets).length} of ${rows.length} ${plural(rows.length, "estimate")} ${rows.length === 1 ? "meets" : "meet"} the ${format(bar)} bar for ${o.measure}.`,
    lede: [
      bar === undefined ? "" : `${lower ? "Lower" : "Higher"} is better.`,
      open.length ? `The interval of ${listJoin(open.map((r) => r.label))} crosses the bar, so the measurement does not settle it.` : "",
      bare.length ? `No interval was recorded for ${listJoin(bare.map((r) => r.label))}.` : "Every estimate has its interval.",
    ].filter(Boolean).join(" "),
    read: `The dot is the estimate and the band its recorded 95% confidence interval.${bar === undefined ? "" : " The dashed line is the bar."} Input order is preserved.`,
    svg: { wide: fitSvg(o, draw), narrow: isSized(o) ? null : draw(NARROW), interactive: true },
    table: table(capitalize(o.measure), [{ label: "Measurement" }, { label: "Estimate", numeric: true }, { label: "95% interval", numeric: true }, ...(bar === undefined ? [] : [{ label: `Bar ${format(bar)}` }]), ...(counted ? [{ label: "n", numeric: true }] : [])],
      rows.map((r) => [r.label, format(r.value), range(r), ...(bar === undefined ? [] : [`${verdict(r)}${crosses(r) ? ", interval crosses the bar" : ""}`]), ...(counted ? [count(r)] : [])])),
    note: { method: `Recorded estimates; the producer supplies each interval.${bar === undefined ? "" : " The estimate alone decides whether a row meets the bar."}`, n: counted ? "Sample counts are recorded per row." : "No sample counts recorded.", exclusions: o.excluded ?? [] },
  };
}
