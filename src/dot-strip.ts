/**
 * `dotStrip`: one dot per recorded call, in call order, with its state: pass, fail or unknown.
 *
 * Each state has its own shape (a filled circle, a filled diamond, an open ring), so the strip reads without
 * colour. Each row names its counts directly in words. An unknown call is its own state, never a pass or a fail,
 * and a row with no calls is refused rather than drawn as an empty strip.
 */
import { type Drawing, figure, fitSvg, repeats, type StaticSize } from "./size.js";
import { markerPath, svgRoot, text, titled } from "./svg.js";
import { table } from "./table.js";
import { capitalize, fitLines, plural, textWidth, wrap } from "./text.js";
import { type Figure, type Refusal, type Verdict, VERDICTS as STATES } from "./types.js";

export type CallState = Verdict;

export interface CallStripRow {
  id: string;
  label: string;
  /** One state per call, in the order the calls were made. */
  calls: readonly CallState[];
}

export interface CallStripOptions extends StaticSize {
  /** What a call is, lower case: "call". */
  noun?: string;
  /** What each state means here, spoken in the counts: `{ pass: "held", fail: "invented a time" }`. */
  states?: Partial<Record<CallState, string>>;
  id?: string;
}

const GAP = 16, PITCH = 20, R = 7;

export function dotStrip(rows: CallStripRow[], o: CallStripOptions = {}): Figure | Refusal {
  return figure(o.id ?? "dot-strip", o, () => dotStripFigure(rows, o));
}

function dotStripFigure(rows: CallStripRow[], o: CallStripOptions): Drawing | string {
  const noun = o.noun ?? "call";
  if (!rows.length) return `No ${noun}s recorded.`;
  if (repeats(rows)) return "Duplicate dot strip row ids.";
  for (const row of rows) {
    if (!row.calls.length) return `${row.label}: no ${noun}s recorded.`;
    const bad = row.calls.find((c) => !STATES.includes(c));
    if (bad !== undefined) return `${row.label}: ${String(bad)} is not a state; use pass, fail or unknown.`;
  }
  const name: Record<CallState, string> = { pass: "pass", fail: "fail", unknown: "unknown", ...o.states };
  const counts = rows.map((r) => Object.fromEntries(STATES.map((s) => [s, r.calls.filter((c) => c === s).length])) as Record<CallState, number>);
  const total = rows.reduce((s, r) => s + r.calls.length, 0);
  const summary = (c: Record<CallState, number>) => STATES.map((s) => `${c[s]} ${name[s]}`).join(" · ");
  return {
    finding: `${total} ${plural(total, noun)} in ${rows.length} ${plural(rows.length, "row")}: ${summary(Object.fromEntries(STATES.map((s) => [s, counts.reduce((a, c) => a + c[s], 0)])) as Record<CallState, number>)}.`,
    lede: rows.map((r, i) => `${r.label}: ${summary(counts[i]!)}`).join("; ") + ".",
    read: `One mark per ${noun}, in the order made: a filled circle is ${name.pass}, a filled diamond ${name.fail}, an open ring ${name.unknown}.`,
    svg: { wide: fitSvg(o, (w) => draw(rows, counts, name, summary, w)), narrow: null },
    table: table(`${capitalize(noun)}s by state`, [{ label: "Row" }, ...STATES.map((s) => ({ label: capitalize(name[s]), numeric: true })), { label: "Total", numeric: true }], rows.map((r, i) => [r.label, ...STATES.map((s) => String(counts[i]![s])), String(r.calls.length)])),
    note: { method: `Each mark is one recorded ${noun}, in recorded order; states are the producer's. An unknown ${noun} is not counted as a pass or a fail.`, n: `${total} ${plural(total, noun)}.`, exclusions: [] },
  };
}

const MARK: Record<CallState, string> = { pass: "tgc-range-pass", fail: "tgc-range-breach", unknown: "tgc-open" };

function draw(rows: CallStripRow[], counts: Array<Record<CallState, number>>, name: Record<CallState, string>, summary: (c: Record<CallState, number>) => string, width: number): string {
  const size = 12;
  let labelW = Math.ceil(Math.max(...rows.map((r) => textWidth(r.label, size)))) + GAP;
  let countW = Math.ceil(Math.max(...counts.map((c) => textWidth(summary(c), size)))) + GAP;
  // Without room for five marks between them, the name and the counts stand over the marks.
  const over = width - labelW - countW < PITCH * Math.min(5, Math.max(...rows.map((r) => r.calls.length)));
  if (over) labelW = countW = 0;
  const perLine = Math.floor((width - labelW - countW) / PITCH);
  let body = "", y = 4;
  rows.forEach((r, i) => {
    const name = over ? wrap(r.label, width, size, "sans-semibold").lines : [r.label], said = over ? fitLines(summary(counts[i]!).split(" · "), width, size) : [summary(counts[i]!)];
    const head = over ? (name.length + said.length) * 16 + 4 : 0, h = head + Math.max(32, Math.ceil(r.calls.length / perLine) * PITCH + 12);
    let marks = name.map((t, k) => text(0, y + 18 + k * 16, t, { cls: "tgc-ink", weight: 600 })).join("");
    marks += said.map((t, k) => text(over ? 0 : width, y + 18 + (over ? name.length + k : k) * 16, t, { cls: "tgc-ink-muted", anchor: over ? "start" : "end" })).join("");
    r.calls.forEach((state, k) => {
      const cx = labelW + (k % perLine) * PITCH + R, cy = y + head + 14 + Math.floor(k / perLine) * PITCH;
      marks += state === "fail" ? `<path class="${MARK.fail}" d="${markerPath("diamond", cx, cy, R * 0.9)}"/>` : state === "pass" ? `<circle class="${MARK.pass}" cx="${cx}" cy="${cy}" r="${R}"/>` : `<circle class="${MARK.unknown}" cx="${cx}" cy="${cy}" r="${R - 1}"/>`;
    });
    body += titled(`${r.label}: ${summary(counts[i]!)}`, marks);
    y += h;
  });
  return svgRoot(width, y, body);
}
