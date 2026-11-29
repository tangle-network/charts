/** Figures added after the first deck proof: each entry draws one slide-size figure from synthetic data. */
export function extraFigures({ slope, dumbbells, histogram, dotStrip, phaseWaterfall, scatter }, slide) {
  const before = [0.31, 0.45, 0.2, 0.52, 0.38, 0.6, 0.27, 0.41, 0.55, 0.33, 0.48, 0.36, 0.5, 0.29, 0.43];
  const after = [0.44, 0.47, 0.38, 0.5, 0.61, 0.72, 0.3, 0.58, 0.7, 0.35, 0.66, 0.52, 0.49, 0.41, 0.63];
  const calls = (n, fail, unknown) => Array.from({ length: n }, (_, i) => (i < fail ? "fail" : i < fail + unknown ? "unknown" : "pass"));
  const shuffled = (list) => list.map((c, i) => [c, (i * 7) % list.length]).sort((a, b) => a[1] - b[1]).map(([c]) => c);
  const sample = (n, centre, spread) => Array.from({ length: n }, (_, i) => Math.min(10, Math.max(0, centre + Math.sin(i * 2.3) * spread + Math.cos(i * 0.7) * spread / 2)));
  const points = [["Model A", 3, 1.2], ["Model B", 15, 4], ["Model C", 0.5, 0.9], ["Model D", 8, 2.2], ["Model E", 1.2, 0.6], ["Model F", 30, 12], ["Model G", 2.5, 2.4]];
  return {
    slope: () => slope(before.map((b, i) => ({ id: `s${i}`, label: `Scenario ${i + 1}`, before: b, after: after[i] })), { measure: "pass rate", unit: "ratio", domain: [0.1, 0.8], labels: { before: "Before the change", after: "After the change" }, highlight: ["s4", "s7", "s8", "s10"], ...slide }),
    dumbbells: () => dumbbells([
      { id: "d1", label: "Median latency", before: 900, after: 410, domain: [0, 1000], unit: "ms", instrument: "Request log, p50", at: "3 Nov" },
      { id: "d2", label: "Recall", before: 0.41, after: 0.7, domain: [0, 1], unit: "ratio", instrument: "Held-out set of 120", at: "9 Nov", tags: ["held out"] },
      { id: "d3", label: "Cost per call", before: 0.081, after: 0.034, domain: [0, 0.1], unit: "USD", instrument: "Billing export", at: "14 Nov" },
      { id: "d4", label: "Failed calls", before: 14, after: 3, domain: [0, 20], unit: "per day", instrument: "Error counter", at: "21 Nov" },
    ], { measure: "measured changes", ...slide }),
    histogram: () => histogram([{ id: "h1", label: "Before", values: sample(60, 4, 2.5) }, { id: "h2", label: "After", values: sample(60, 6.5, 2), ceiling: 9 }], { measure: "score", unit: "points", domain: [0, 10], bins: 10, markers: [{ at: 5, label: "Pass mark" }], ...slide }),
    "dot-strip": () => dotStrip([{ id: "t1", label: "Before the change", calls: shuffled(calls(24, 9, 1)) }, { id: "t2", label: "After the change", calls: shuffled(calls(24, 1, 2)) }], { states: { pass: "held", fail: "invented a time", unknown: "not checked" }, ...slide }),
    stages: () => phaseWaterfall([{ id: "q", label: "Our queue", ms: 300 }, { id: "p", label: "Provider network", ms: 2100 }, { id: "m", label: "Provider model", ms: 5400 }, { id: "r", label: "Our render", ms: 900 }], { measure: "request time", totalMs: 9000, highlight: ["q", "r"], highlightLabel: "Our share", ...slide }),
    scatter: () => scatter(points.map(([label, x, y], i) => ({ id: `p${i}`, label, x, y, highlight: i === 1 })), { x: { label: "List price", unit: "USD per 1M tokens", scale: "log", domain: [0.1, 100] }, y: { label: "Our cost", unit: "USD per 1M tokens", scale: "log", domain: [0.1, 100] }, diagonal: { label: "cost = list price" }, ...slide }),
  };
}
