#!/usr/bin/env node
/**
 * Renders every static figure at slide size (1600 x 900, 18 px text floor) with the deck presentation, one
 * self-contained HTML page per figure, and prints their names. Needs `npm run build`. Synthetic data only.
 * Usage: node scripts/deck-proof.mjs <outDir>
 *   then screenshot each page at a 1600 x 900 viewport (see scripts/deck-proof-shots.sh).
 */
import fs from "node:fs";
import path from "node:path";
import * as charts from "../dist/index.js";
import { extraFigures } from "./deck-proof-extra.mjs";

const { rankedRates, costFrontier, comparisonIntervals, taskMatrix, breakdown, heatmap, phaseWaterfall, latencyRange, metricBars, timeSeries, timeline, smallMultiples, isRefusal, renderFigure, palette } = charts;
const out = path.resolve(process.argv[2] ?? "deck-proof");
fs.mkdirSync(out, { recursive: true });

const colours = {
  ink: "#14202b", inkMuted: "#4f5b66", grid: "#dfe3e8", rule: "#c9cfd6", canvas: "#ffffff", shade: "#eef1f4", accent: "#1f5fd0",
  series: ["#1f5fd0", "#c2410c", "#15803d", "#7c3aed", "#0e7490", "#b91c1c", "#a16207", "#475569"],
  sequential: ["#dbeafe", "#1d4ed8"], diverging: { neg: "#b91c1c", mid: "#eef1f4", pos: "#15803d" }, pass: "#15803d", breach: "#b91c1c",
  fonts: { sans: "Inter, system-ui, sans-serif", mono: "ui-monospace, Menlo, monospace" },
};

const rate = (id, solved, usd) => ({
  id, label: `Setup ${id.toUpperCase()}`, rank: null, solved, attempts: 20, rate: solved / 20, estimate: "bootstrap",
  interval: { lower: Math.max(0, solved / 20 - 0.15), upper: Math.min(1, solved / 20 + 0.15), level: 0.95, method: "task-cluster-bootstrap" },
  tiers: null, cost: { perSolvedUsd: usd, basis: usd === null ? "unknown" : "receipts", receipts: usd === null ? null : 20 }, medianWallMs: 41000, onFront: null,
});
const rates = [rate("a", 14, 0.5), rate("b", 11, 0.22), rate("c", 6, 0.05), rate("d", 9, 0.12)];
const setups = ["a", "b", "c", "d"].map((id, i) => ({ id, label: `Setup ${id.toUpperCase()}`, rank: i + 1 }));
const tasks = ["Parse a CSV file", "Rename a symbol across modules", "Fix a failing test", "Add a retry to the client"];
const t0 = Date.UTC(2026, 0, 1);
const slide = { width: 1600, height: 900, text: { min: 18 } };

const figures = {
  "ranked-rates": () => rankedRates(rates, { measure: "solve rate", ...slide }),
  "ranked-rates-vertical": () => rankedRates(rates, { measure: "solve rate", orientation: "vertical", ...slide }),
  "cost-frontier": () => costFrontier(rates.map((r, i) => ({ ...r, onFront: i !== 3 && i !== 0 })), { measure: "solve rate", ...slide }),
  "comparison-intervals": () => comparisonIntervals([{ favored: "a", other: "c", pairs: 20, minimumEffect: 0.05, interval: { lower: 0.1, upper: 0.5, level: 0.95, method: "task-cluster-bootstrap" }, exactInterval: null }, { favored: "b", other: "d", pairs: 20, minimumEffect: 0.05, interval: { lower: -0.1, upper: 0.25, level: 0.95, method: "task-cluster-bootstrap" }, exactInterval: null }], setups, { measure: "solve rate", ...slide }),
  "task-matrix": () => taskMatrix(tasks, setups, tasks.flatMap((task, i) => setups.map((s, j) => ({ task, setup: s.id, attempts: 3, solved: (i + j) % 4, tiers: null, mean: null, costUsd: null }))), slide),
  breakdown: () => breakdown({ reasons: ["Timed out", "Wrong answer", "Crashed"], setups: [{ id: "a", label: "Setup A", n: 10 }, { id: "b", label: "Setup B", n: 10 }, { id: "c", label: "Setup C", n: 10 }], counts: [["Timed out", "a", 2], ["Timed out", "b", 4], ["Timed out", "c", 1], ["Wrong answer", "a", 1], ["Wrong answer", "b", 3], ["Wrong answer", "c", 5], ["Crashed", "a", 0], ["Crashed", "b", 1], ["Crashed", "c", 2]].map(([reason, setup, count]) => ({ reason, setup, count })), excluded: null }, { measure: "failed checks", ...slide }),
  heatmap: () => heatmap([{ id: "x", label: "Create" }, { id: "y", label: "Resume" }, { id: "z", label: "Fork" }], [{ id: "r", label: "Runtime one", cells: [{ status: "pass", value: 2.1 }, { status: "breach", value: 7.4 }, { status: "no-data", value: null }] }, { id: "s", label: "Runtime two", cells: [{ status: "pass", value: 1.2 }, { status: "pass", value: 3.3 }, { status: "breach", value: 5.6 }] }], { measure: "p95 latency", unit: "s", statusRule: "5 s SLO", ...slide }),
  "phase-waterfall": () => phaseWaterfall([{ id: "p", label: "Pull the image", ms: 3000 }, { id: "q", label: "Boot the guest", ms: 5000 }, { id: "u", label: "Unlabelled work", ms: 1200, kind: "unaccounted" }, { id: "w", label: "Warm the cache", ms: 800 }], { measure: "start time", totalMs: 12000, ...slide }),
  "latency-range": () => latencyRange([{ id: "f", label: "Fast path", p50Ms: 49, p95Ms: 57, n: 100 }, { id: "m", label: "Median path", p50Ms: 640, p95Ms: 1900, n: 100 }, { id: "s", label: "Slow path", p50Ms: 5100, p95Ms: 14000, n: 100 }], { measure: "create latency", minN: 5, sloMs: 5000, ...slide }),
  "metric-bars": () => metricBars([{ id: "a", label: "Setup A", value: 0.62 }, { id: "b", label: "Setup B", value: 0.41 }, { id: "c", label: "Setup C", value: 0.2 }], { measure: "score", unit: "", domain: [0, 1], ...slide }),
  "time-series": () => timeSeries([{ id: "a", label: "Setup A", points: [{ x: 0, y: 0.2 }, { x: 1, y: 0.45 }, { x: 2, y: 0.6 }, { x: 3, y: 0.72 }] }, { id: "b", label: "Setup B", points: [{ x: 0, y: 0.3 }, { x: 1, y: 0.35 }, { x: 2, y: 0.5 }, { x: 3, y: 0.52 }] }], { x: { label: "Round", domain: [0, 3] }, y: { label: "Score", unit: "score", domain: [0, 1] }, ...slide }),
  timeline: () => timeline([{ id: "a", label: "Planner", spans: [{ start: t0, end: t0 + 60000, state: "running" }] }, { id: "b", label: "Worker one", parent: "a", spans: [{ start: t0 + 20000, end: t0 + 90000, state: "running" }] }, { id: "c", label: "Worker two", parent: "a", spans: [{ start: t0 + 30000, end: t0 + 70000, state: "running" }] }], { measure: "agent activity", ...slide }),
  "small-multiples": () => smallMultiples([{ id: "a", label: "Arm A", points: [{ x: 0, y: 0.2 }, { x: 1, y: 0.6 }, { x: 2, y: 0.7 }] }, { id: "b", label: "Arm B", points: [{ x: 0, y: 0.3 }, { x: 1, y: 0.4 }, { x: 2, y: 0.45 }] }, { id: "c", label: "Arm C", points: [{ x: 0, y: 0.1 }, { x: 1, y: 0.2 }, { x: 2, y: 0.5 }] }], { x: { label: "Round", domain: [0, 2] }, y: { label: "Score", unit: "score", domain: [0, 1] }, shared: "both", ...slide }),
  ...extraFigures(charts, slide),
};

const css = `html,body{margin:0;background:#fff}.slide{width:1600px;height:900px;box-sizing:border-box;padding:0;overflow:hidden;background:var(--chart-canvas)}`;
const names = [];
for (const [name, make] of Object.entries(figures)) {
  const figure = make();
  if (isRefusal(figure)) { console.error(`${name}: refused: ${figure.refused}`); process.exitCode = 1; continue; }
  const html = `<!doctype html><meta charset="utf-8"><title>${name}</title><style>${css}:root{${palette(colours)}}</style><div class="slide">${renderFigure(figure, 1, { presentation: "deck", palette: palette(colours), scope: name })}</div>`;
  fs.writeFileSync(path.join(out, `${name}.html`), html);
  names.push(name);
}
console.log(names.join("\n"));
