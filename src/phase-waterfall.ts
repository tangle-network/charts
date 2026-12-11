/** Static cumulative timing from ordered, disjoint producer phases. */
import { fitSvg, isSized, sized, type StaticSize } from "./size.js";
import { hatch, line, NARROW, rect, svgRoot, text, titled, WIDE } from "./svg.js";
import { table } from "./table.js";
import { capitalize, plural, textWidth, wrap } from "./text.js";
import type { Figure, Refusal } from "./types.js";

export interface WaterfallPhase { id: string; label: string; ms: number; kind?: "measured" | "unaccounted" }
export interface PhaseWaterfallOptions extends StaticSize {
  measure: string;
  totalMs: number;
  id?: string;
  /** Phase ids the producer singles out, such as "our share of the whole": drawn in the accent, the rest muted, with a share row under the phases. */
  highlight?: readonly string[];
  /** Names the highlighted subset in its share row. Default: Highlighted. */
  highlightLabel?: string;
}

export function phaseWaterfall(phases: WaterfallPhase[], o: PhaseWaterfallOptions): Figure | Refusal {
  return sized(o.id ?? "phase-waterfall", o, () => phaseWaterfallFigure(phases, o));
}

function phaseWaterfallFigure(phases: WaterfallPhase[], o: PhaseWaterfallOptions): Figure | Refusal {
  const id = o.id ?? "phase-waterfall";
  if (!phases.length) return { id, refused: "No phases recorded." };
  if (!o.measure?.trim() || !Number.isFinite(o.totalMs) || o.totalMs <= 0) return { id, refused: "A waterfall needs a measure and positive total time." };
  if (new Set(phases.map(p => p.id)).size !== phases.length) return { id, refused: "Duplicate phase ids." };
  if (phases.some(p => p.id === "__unaccounted")) return { id, refused: "Phase id __unaccounted is reserved." };
  for (const phase of phases) {
    if (!Number.isFinite(phase.ms) || phase.ms < 0) return { id, refused: `${phase.label}: invalid duration.` };
    if (phase.kind !== undefined && phase.kind !== "measured" && phase.kind !== "unaccounted") return { id, refused: `${phase.label}: unknown phase kind.` };
  }
  const known = new Set(phases.map(p => p.id));
  const unknownHighlight = (o.highlight ?? []).filter(h => !known.has(h));
  if (unknownHighlight.length) return { id, refused: `Highlighted phases not recorded: ${unknownHighlight.join(", ")}.` };
  if (o.highlight?.length && new Set(o.highlight).size !== o.highlight.length) return { id, refused: "Duplicate highlighted phase ids." };
  const accounted = phases.reduce((s, p) => s + p.ms, 0);
  if (accounted > o.totalMs + 0.001) return { id, refused: `Phase durations ${accounted} ms exceed the reported total ${o.totalMs} ms; phases may overlap.` };
  const unassigned = Math.max(0, o.totalMs - accounted);
  const namedUnaccounted = phases.filter(p => p.kind === "unaccounted").reduce((s, p) => s + p.ms, 0);
  const fmt = (ms: number) => `${(ms / 1000).toFixed(2)} s`;
  const short = (ms: number) => ms < 1000 ? `${Number(ms.toPrecision(3))} ms` : fmt(ms);
  const largest = phases.reduce((a, p) => p.ms > a.ms ? p : a, phases[0]!);
  const all = unassigned > 0.001 ? [...phases, { id: "__unaccounted", label: "Unassigned remainder", ms: unassigned, kind: "unaccounted" as const }] : phases;
  const marked = new Set(o.highlight ?? []);
  const share = phases.filter(p => marked.has(p.id)).reduce((s, p) => s + p.ms, 0);
  const shareLabel = o.highlightLabel?.trim() || "Highlighted";
  const highlight = marked.size ? { ids: marked, ms: share, label: shareLabel } : null;
  let cumulative = 0;
  const rows = all.map(p => { const start = cumulative; cumulative += p.ms; return { ...p, start }; });
  return {
    id,
    finding: largest.kind === "unaccounted"
      ? `${capitalize(largest.label)} is the largest leaf, but its work is unaccounted: ${fmt(largest.ms)} of ${fmt(o.totalMs)}.`
      : `${capitalize(largest.label)} takes the longest recorded phase: ${fmt(largest.ms)} of ${fmt(o.totalMs)}.`,
    lede: `${fmt(accounted)} in ${phases.length} ordered ${plural(phases.length, "leaf")}; ${fmt(namedUnaccounted)} producer-labelled unaccounted and ${fmt(unassigned)} unassigned remainder.${highlight ? ` ${shareLabel}: ${fmt(share)} of ${fmt(o.totalMs)} (${Number((share / o.totalMs * 100).toPrecision(2))}%).` : ""}`,
    read: "Each bar begins where the previous phase ends. Hatched bars are producer-labelled unaccounted leaves or the unassigned remainder; zero phases remain listed without a positive bar.",
    svg: { wide: fitSvg(o, (w) => draw(rows, o.totalMs, w, short, highlight)), narrow: isSized(o) ? null : draw(rows, o.totalMs, NARROW, short, highlight) },
    table: table(`${capitalize(o.measure)} by phase`, [{ label: "Phase" }, { label: "Duration", numeric: true }, { label: "Cumulative", numeric: true }, { label: "Kind" }], rows.map(p => [p.label, short(p.ms), fmt(p.start + p.ms), p.kind === "unaccounted" ? "unaccounted" : "measured"])),
    note: { method: "Ordered disjoint leaf durations as supplied by the producer; no overlap or critical-path inference. Hatching marks producer-labelled unaccounted leaves and the calculated remainder; the table names which is which.", n: `${phases.length} phases, ${fmt(o.totalMs)} reported total.`, exclusions: [] },
  };
}

function draw(rows: Array<WaterfallPhase & { start: number }>, total: number, width: number, short: (ms: number) => string, highlight: { ids: ReadonlySet<string>; ms: number; label: string } | null): string {
  const stacked = width < 570;
  const typeSize = 14;
  const valueWidth = Math.max(...rows.map(row => textWidth(short(row.ms), typeSize, "mono")),
    highlight ? textWidth(short(highlight.ms), typeSize, "mono") : 0);
  const right = Math.ceil(valueWidth) + 12, left = stacked ? 6 : 175;
  const plotW = width - left - right, rowH = stacked ? 47 : 31, top = 31;
  const tick = (fraction: number) => `${Number((total * fraction / 1000).toFixed(2))} s`;
  const labelWidth = Math.max(...[0, .25, .5, .75, 1].map(f => textWidth(tick(f), typeSize, "mono")));
  // Edge labels point into the plot; leave the space for a full edge label and half of its neighbour.
  const divisions = plotW / 4 >= labelWidth * 1.5 + 10 ? 4 : plotW / 2 >= labelWidth * 1.5 + 10 ? 2 : 1;
  let body = "";
  for (let i = 0; i <= divisions; i++) {
    const fraction = i / divisions, x = left + plotW * fraction;
    body += line(x, top - 4, x, top + rows.length * rowH, "tgc-gridline");
    body += text(x, 17, tick(fraction), { size: typeSize, cls: "tgc-ink-muted tgc-num", anchor: i === 0 ? "start" : i === divisions ? "end" : "middle" });
  }
  rows.forEach((p, i) => {
    const y = top + i * rowH, start = left + p.start / total * plotW, w = p.ms / total * plotW;
    const label = wrap(p.label, stacked ? width - 12 : left - 6, typeSize, "sans", 1);
    body += titled(p.label, text(stacked ? 6 : 2, y + (stacked ? 15 : 19), label.lines[0]!, { size: typeSize, cls: p.id === "__unaccounted" ? "tgc-ink-muted" : "tgc-ink" }));
    const barY = y + (stacked ? 23 : 7), barW = Math.max(p.ms > 0 ? 1 : 0, w);
    const bar = p.kind === "unaccounted" ? hatch(start, barY, barW, 13, "tgc-waterfall-unaccounted") : rect(start, barY, barW, 13, highlight && !highlight.ids.has(p.id) ? "tgc-span-muted" : "tgc-waterfall-bar", 'rx="2"');
    body += titled(`${p.label}: ${short(p.ms)}; cumulative ${((p.start + p.ms) / 1000).toFixed(2)} s`, bar);
    body += text(width - 2, barY + 11, short(p.ms), { size: typeSize, cls: "tgc-ink tgc-num", anchor: "end" });
  });
  if (highlight) {
    const y = top + rows.length * rowH + 8, barY = y + (stacked ? 23 : 7), shareW = highlight.ms / total * plotW;
    body += line(0, y - 4, width, y - 4, "tgc-rule");
    body += text(stacked ? 6 : 2, y + (stacked ? 15 : 19), `${highlight.label}: ${Number((highlight.ms / total * 100).toPrecision(2))}%`, { size: typeSize, weight: 600 });
    body += rect(left, barY, plotW, 13, "tgc-hatch-bg", 'rx="2"') + rect(left, barY, shareW, 13, "tgc-waterfall-bar", 'rx="2"');
    body += text(width - 2, barY + 11, short(highlight.ms), { size: typeSize, cls: "tgc-ink tgc-num", anchor: "end" });
    return svgRoot(width, y + rowH + 2, body);
  }
  return svgRoot(width, top + rows.length * rowH + 2, body);
}
