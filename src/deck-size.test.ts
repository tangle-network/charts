import { describe, expect, it } from "vitest";
import { textBoxesInsideMargin } from "./margin-check.js";
import { figure, fitSvg } from "./size.js";
import { svgRoot } from "./svg.js";
import {
  breakdown, comparisonIntervals, costFrontier, dotStrip, dumbbells, figureFootnote, forestRows, heatmap, histogram, isRefusal, latencyRange, metricBars, palette, phaseWaterfall,
  rankedRates, renderFigure, runCurves, scatter, sequenceRing, slope, smallMultiples, taskMatrix, timeSeries, timeline,
  type CallState, type DeckColours, type Figure, type RateRow, type Refusal, type StaticSize,
} from "./index.js";

const rate = (id: string, solved: number, usd: number | null): RateRow => ({
  id, label: `Setup ${id}`, rank: null, solved, attempts: 20, rate: solved / 20, estimate: "bootstrap",
  interval: { lower: Math.max(0, solved / 20 - 0.15), upper: Math.min(1, solved / 20 + 0.15), level: 0.95, method: "task-cluster-bootstrap" },
  tiers: null, cost: { perSolvedUsd: usd, basis: usd === null ? "unknown" : "receipts", receipts: usd === null ? null : 20 }, medianWallMs: 41000, onFront: null,
});
const rates = [rate("a", 14, 0.5), rate("b", 11, 0.22), rate("c", 6, 0.05)];
const setups = ["a", "b", "c"].map((id, i) => ({ id, label: `Setup ${id}`, rank: i + 1 }));
const tasks = ["parse a csv", "rename a symbol", "fix a failing test"];
const t0 = Date.UTC(2026, 0, 1);
const calls = (fail: number, unknown: number) => Array.from({ length: 24 }, (_, i): CallState => (i < fail ? "fail" : i < fail + unknown ? "unknown" : "pass"));
const strip = [{ id: "a", label: "Before", calls: calls(9, 1) }, { id: "b", label: "After", calls: calls(1, 2) }];

type Draw = (size: StaticSize) => Figure | Refusal;
const figures: Record<string, Draw> = {
  rankedRates: (size) => rankedRates(rates, { measure: "solve rate", ...size }),
  rankedRatesVertical: (size) => rankedRates(rates, { measure: "solve rate", orientation: "vertical", ...size }),
  costFrontier: (size) => costFrontier(rates.map((r, i) => ({ ...r, onFront: i < 2 })), { measure: "solve rate", ...size }),
  comparisonIntervals: (size) => comparisonIntervals([{ favored: "a", other: "c", pairs: 20, minimumEffect: 0.05, interval: { lower: 0.1, upper: 0.5, level: 0.95, method: "task-cluster-bootstrap" }, exactInterval: null }], setups, { measure: "solve rate", ...size }),
  taskMatrix: (size) => taskMatrix(tasks, setups, tasks.flatMap((task) => setups.map((s) => ({ task, setup: s.id, attempts: 3, solved: 2, tiers: null, mean: null, costUsd: null }))), size),
  breakdown: (size) => breakdown({ reasons: ["Timed out", "Wrong answer"], setups: [{ id: "a", label: "Setup a", n: 10 }, { id: "b", label: "Setup b", n: 10 }], counts: [{ reason: "Timed out", setup: "a", count: 2 }, { reason: "Timed out", setup: "b", count: 4 }, { reason: "Wrong answer", setup: "a", count: 1 }, { reason: "Wrong answer", setup: "b", count: 3 }], excluded: null }, { measure: "failed checks", ...size }),
  heatmap: (size) => heatmap([{ id: "x", label: "Create" }, { id: "y", label: "Resume" }], [{ id: "r", label: "Runtime", cells: [{ status: "pass", value: 2.1 }, { status: "breach", value: 7.4 }] }], { measure: "p95 latency", unit: "s", statusRule: "5 s SLO", ...size }),
  phaseWaterfall: (size) => phaseWaterfall([{ id: "p", label: "Pull the image", ms: 3000 }, { id: "q", label: "Boot", ms: 5000 }], { measure: "start time", totalMs: 10000, ...size }),
  latencyRange: (size) => latencyRange([{ id: "f", label: "Fast", p50Ms: 49, p95Ms: 57, n: 100 }, { id: "s", label: "Slow", p50Ms: 5100, p95Ms: 14000, n: 100 }], { measure: "create latency", minN: 5, ...size }),
  forestRows: (size) => forestRows([{ id: "a", label: "Field a", value: 80.57, interval: [79.57, 81.29], n: 30 }, { id: "b", label: "Field b", value: 12.6 }], { measure: "time saved", unit: "%", bar: 20, ...size }),
  runCurves: (size) => runCurves({ measure: { label: "score", unit: "%" }, axes: [{ id: "time", label: "Elapsed time", unit: "ms" }], arms: [{ id: "a", label: "Arm a" }], runs: [{ id: "1", label: "Run 1", arm: "a", versions: [{ id: "v", at: { time: 60_000 }, value: 40, known: { time: 90_000 } }] }] }, size),
  sequenceRing: (size) => sequenceRing([1, 2, 0, 1, 1, 2], { alphabet: [0, 1, 2], name: "code word", ...size }),
  metricBars: (size) => metricBars([{ id: "a", label: "Setup a", value: 0.6 }, { id: "b", label: "Setup b", value: 0.4 }], { measure: "score", unit: "", domain: [0, 1], ...size }),
  timeSeries: (size) => timeSeries([{ id: "a", label: "Setup a", points: [{ x: 0, y: 0.2 }, { x: 1, y: 0.5 }, { x: 2, y: 0.7 }] }], { x: { label: "Round", domain: [0, 2] }, y: { label: "Score", unit: "score", domain: [0, 1] }, ...size }),
  timeline: (size) => timeline([{ id: "a", label: "Planner", spans: [{ start: t0, end: t0 + 60000, state: "running" }] }, { id: "b", label: "Worker", spans: [{ start: t0 + 20000, end: t0 + 90000, state: "running" }] }], { measure: "agent activity", ...size }),
  smallMultiples: (size) => smallMultiples([{ id: "a", label: "Arm a", points: [{ x: 0, y: 0.2 }, { x: 1, y: 0.6 }] }, { id: "b", label: "Arm b", points: [{ x: 0, y: 0.3 }, { x: 1, y: 0.4 }] }], { x: { label: "Round", domain: [0, 1] }, y: { label: "Score", unit: "score", domain: [0, 1] }, shared: "both", ...size }),
};

const slide = { width: 1600, height: 900, text: { min: 18 } } as const;
const fonts = (svg: string) => [...svg.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));

describe("static figures at a target size", () => {
  for (const [name, draw] of Object.entries(figures)) {
    it(`${name} draws at 1600 x 900 with every text at least 18 px`, () => {
      const figure = draw(slide);
      if (isRefusal(figure)) throw new Error(figure.refused);
      const svg = figure.svg.wide;
      const scale = Number(/data-text-scale="([\d.]+)"/.exec(svg)?.[1]);
      expect(scale).toBeGreaterThanOrEqual(1);
      const [, height] = /^<svg[^>]* width="1600" height="(\d+)" viewBox="0 0 [\d.]+ [\d.]+"/.exec(svg) ?? [];
      expect(Number(height)).toBeGreaterThan(0);
      expect(Number(height)).toBeLessThanOrEqual(900);
      expect(figure.svg.size).toEqual({ width: 1600, height: Number(height) });
      expect(Math.min(...fonts(svg)) * scale).toBeGreaterThanOrEqual(17.99);
      expect(figure.svg.narrow).toBeNull();
    });

    it(`${name} keeps every text box inside a clear margin`, () => {
      const figure = draw(slide);
      if (isRefusal(figure)) throw new Error(figure.refused);
      expect(textBoxesInsideMargin(name, figure.svg.wide)).toBeGreaterThan(0);
    });

    it(`${name} is refused, not clipped, in a box its content cannot fit`, () => {
      const short = draw({ ...slide, height: 40 });
      expect(isRefusal(short) && short.refused).toMatch(/Figure size: the figure needs \d+ px of height/);
      const narrow = draw({ width: 300, text: { min: 18 } });
      if (isRefusal(narrow)) expect(narrow.refused).toMatch(/Figure size: the figure needs \d+ px of width/);
    });

    it(`${name} keeps its default render without a size`, () => {
      const figure = draw({});
      if (isRefusal(figure)) throw new Error(figure.refused);
      expect(figure.svg.wide).not.toContain("data-text-scale");
      if (name !== "breakdown") expect(figure.svg.narrow).not.toBeNull();
    });
  }

  it("keeps a short figure at its natural height and lets a stretchable plot use the height", () => {
    const short = figures.rankedRates!(slide);
    if (isRefusal(short)) throw new Error(short.refused);
    expect(short.svg.size!.height).toBeLessThan(500);
    const tall = figures.timeSeries!(slide);
    if (isRefusal(tall)) throw new Error(tall.refused);
    expect(tall.svg.size!.height).toBeGreaterThan(850);
    expect(tall.svg.size!.height).toBeLessThanOrEqual(900);
  });

  it("refuses a size it cannot use", () => {
    for (const size of [{ width: 100 }, { height: -1 }, { text: { min: 0 } }, { text: { min: 200 } }, { width: Number.NaN }]) {
      const figure = figures.rankedRates!(size as StaticSize);
      expect(isRefusal(figure) && figure.refused).toMatch(/^Figure size:/);
    }
  });

  it("refuses a width below the minimum with the given width and the minimum, never drawing it at 720 px", () => {
    const below = "Figure size: width 273 px is below the 300 px minimum. Draw the figure in a cell at least 300 px wide.";
    for (const [name, draw] of Object.entries(figures)) {
      for (const size of [{ width: 273 }, { width: 273, text: { min: 12 } }, { width: 273, height: 400 }]) {
        const figure = draw(size);
        expect(isRefusal(figure) && figure.refused, `${name} at ${JSON.stringify(size)}`).toBe(below);
      }
    }
    const fraction = figures.latencyRange!({ width: 299.5 });
    expect(isRefusal(fraction) && fraction.refused).toBe("Figure size: width 299.5 px is below the 300 px minimum. Draw the figure in a cell at least 300 px wide.");
    for (const [width, named] of [[Number.NaN, "NaN"], [Number.POSITIVE_INFINITY, "Infinity"], ["400", "string"]] as const) {
      const figure = figures.latencyRange!({ width } as unknown as StaticSize);
      expect(isRefusal(figure) && figure.refused).toBe(`Figure size: width must be a finite number of px, at least 300; got ${named}.`);
    }
  });

  it("refuses a narrow width that reaches fitSvg without sizeGap, so no figure path falls back to 720 px", () => {
    let drawn = 0;
    const made = figure("probe", {}, () => fitSvg({ width: 273 }, (w) => { drawn = w; return svgRoot(w, 10, ""); }));
    expect(made).toEqual({ id: "probe", refused: "Figure size: width 273 px is below the 300 px minimum. Draw the figure in a cell at least 300 px wide." });
    expect(drawn).toBe(0);
  });

  it("draws every mark and word inside its own box at every width, or refuses with the size it needs", () => {
    const rows = [{ id: "a", label: "Setup with a long name", before: 0.4, after: 0.7, unit: "share", instrument: "Nightly suite", domain: [0, 1] as [number, number] }];
    const all: Record<string, (size: StaticSize) => Figure | Refusal> = {
      ...figures,
      slope: (size) => slope(rows, { measure: "solve rate", unit: "share", domain: [0, 1], ...size }),
      dumbbells: (size) => dumbbells(rows, { measure: "solve rate", ...size }),
      histogram: (size) => histogram([{ id: "a", label: "Before", values: [1, 2, 2, 3, 9, 10], ceiling: 8 }, { id: "b", label: "After", counts: [0, 1, 2, 3, 4] }], { measure: "score", unit: "points", domain: [0, 10], bins: 5, markers: [{ at: 5, label: "Pass mark" }], ...size }),
      scatter: (size) => scatter([{ id: "a", label: "Setup a", x: 0, y: 0.2 }, { id: "b", label: "Setup with a long name", x: 10, y: 0.9 }], { x: { label: "Cost", unit: "usd", scale: "linear", domain: [0, 10] }, y: { label: "Score", unit: "share", scale: "linear", domain: [0, 1] }, ...size }),
      dotStrip: (size) => dotStrip(strip, { states: { pass: "held", fail: "invented a time", unknown: "not checked" }, ...size }),
    };
    for (const [name, draw] of Object.entries(all)) for (const width of [300, 411, 530, 640]) for (const text of [undefined, { min: 18 }]) {
      const figure = draw(text ? { width, text } : { width });
      if (isRefusal(figure)) { expect(figure.refused, name).toMatch(/needs \d+ px/); continue; }
      const svg = figure.svg.wide, box = Number(/viewBox="0 0 ([\d.]+)/.exec(svg)?.[1] ?? /^<svg[^>]* width="([\d.]+)"/.exec(svg)![1]);
      for (const [mark] of svg.matchAll(/<(?:line|rect|circle)\b[^>]*>/g)) for (const [, x] of mark.matchAll(/ (?:x|x1|x2|cx)="(-?[\d.]+)"/g)) {
        expect(Number(x), `${name} at ${width} px: ${mark}`).toBeGreaterThanOrEqual(-1.5);
        expect(Number(x), `${name} at ${width} px: ${mark}`).toBeLessThanOrEqual(box + 1.5);
      }
      expect(textBoxesInsideMargin(`${name} at ${width} px`, svg)).toBeGreaterThan(0);
    }
  });

  it("puts a call strip's name and counts over its marks where they leave the marks no room", () => {
    const made = dotStrip(strip.map((row) => ({ ...row, calls: [...row.calls].reverse() })), { states: { pass: "held", fail: "invented a time", unknown: "not checked" }, width: 300 });
    if (isRefusal(made)) throw new Error(made.refused);
    const words = [...made.svg.wide.matchAll(/<text[^>]* y="([\d.]+)"/g)].map((m) => Number(m[1])), marks = [...made.svg.wide.matchAll(/<circle[^>]* cy="([\d.]+)"/g)].map((m) => Number(m[1]));
    expect(marks).toHaveLength(38);
    for (const mark of marks) for (const word of words) expect(mark - 7 >= word || mark + 7 <= word - 10).toBe(true);
  });

  it("draws a longer bar for a higher rate in a narrow cell", () => {
    for (const size of [{ width: 300 }, { width: 530 }, { width: 640, text: { min: 18 } }]) {
      const figure = figures.rankedRates!(size);
      if (isRefusal(figure)) throw new Error(figure.refused);
      const bars = [...figure.svg.wide.matchAll(/class="tgc-bar" d="M[\d.]+ [\d.]+h([\d.]+)/g)].map((bar) => Number(bar[1]));
      expect(bars).toHaveLength(3);
      expect(bars[0]! > bars[1]! && bars[1]! > bars[2]!).toBe(true);
    }
  });

  it("keeps the render for the minimum width, a fractional width and no width", () => {
    for (const [width, root] of [[300, 300], [573.9, 573], [undefined, 720]] as const) {
      const figure = figures.latencyRange!(width === undefined ? {} : { width });
      if (isRefusal(figure)) throw new Error(figure.refused);
      expect(figure.svg.wide).toMatch(new RegExp(`^<svg[^>]* width="${root}"`));
    }
    for (const [name, draw] of Object.entries(figures)) {
      const figure = draw({ width: 300 });
      if (isRefusal(figure)) throw new Error(`${name} at 300 px: ${figure.refused}`);
    }
  });

  it("wraps labels against the target width, so a long label never passes its column", () => {
    const long = rates.map((r) => ({ ...r, label: `${r.label} with a very long descriptive model name that must wrap` }));
    const figure = rankedRates(long, { measure: "solve rate", ...slide });
    if (isRefusal(figure)) throw new Error(figure.refused);
    expect(figure.svg.wide).toContain("…");
  });
});

const colours: DeckColours = {
  ink: "#101820", inkMuted: "#55606b", grid: "#e3e6ea", rule: "#d0d5db", canvas: "#ffffff", shade: "#f1f3f5", accent: "#1f6feb",
  series: ["#1f6feb", "#d9480f", "#2b8a3e"], sequential: ["#e7f0ff", "#1f6feb"], diverging: { neg: "#c92a2a", mid: "#f1f3f5", pos: "#2b8a3e" },
  pass: "#2b8a3e", breach: "#c92a2a",
};

describe("palette", () => {
  it("emits every chart token from the hex roles", () => {
    const css = palette(colours);
    for (const token of ["ink", "ink-muted", "muted", "grid", "rule", "canvas", "shade", "accent", "pass", "breach", "diverging-neg", "diverging-mid", "diverging-pos", "tier-c", "tier-s", "series-1", "series-8", "checker-0"]) {
      expect(css).toContain(`--chart-${token}:`);
    }
    expect(css).toContain("--chart-series-4:#1f6feb");
    expect(css).toContain("--chart-tier-c:#e7f0ff");
    expect(css).toContain("--chart-tier-s:#1f6feb");
    expect(css).toContain("color-scheme:light");
    expect(palette({ ...colours, canvas: "#0b0f14" })).toContain("color-scheme:dark");
  });

  it("refuses a missing role, a non-hex value and a font stack that could inject CSS", () => {
    expect(() => palette({ ...colours, ink: undefined as unknown as string })).toThrow(/ink must be a #rgb/);
    expect(() => palette({ ...colours, accent: "url(x)" })).toThrow(/accent/);
    expect(() => palette({ ...colours, series: [] })).toThrow(/series needs/);
    expect(() => palette({ ...colours, sequential: ["#fff"] })).toThrow(/sequential needs/);
    expect(() => palette({ ...colours, fonts: { sans: "x}body{" } })).toThrow(/font stack/);
  });
});

describe("deck presentation", () => {
  const figure = (() => {
    const made = rankedRates(rates, { measure: "solve rate", ...slide, id: "deck-rates" });
    if (isRefusal(made)) throw new Error(made.refused);
    return { ...made, sources: [{ label: "Run log", href: "https://example.com/run" }] };
  })();

  it("returns one scoped style and the bare SVG, with no table, disclosure or heading", () => {
    const html = renderFigure(figure, 1, { presentation: "deck", palette: palette(colours) });
    expect(html.startsWith("<style>")).toBe(true);
    expect(html.match(/<style>/g)).toHaveLength(1);
    expect(html).toContain('<svg class="tgc-svg"');
    expect(html).toContain('data-tgc-deck="deck-rates"');
    expect(html).toContain('role="img"');
    expect(html).not.toContain("aria-hidden");
    for (const chrome of ["<table", "<details", "<figure", "<h3", "tgc-accessible-data"]) expect(html).not.toContain(chrome);
    expect(html).toContain("--chart-ink:#101820");
  });

  it("scopes every selector to its SVG and leaves out the page chrome", () => {
    const css = /<style>([\s\S]*?)<\/style>/.exec(renderFigure(figure, 1, { presentation: "deck", palette: palette(colours) }))![1]!;
    expect(css).toContain('svg[data-tgc-deck="deck-rates"] .tgc-ink{');
    expect(css).toContain('svg.tgc-svg[data-tgc-deck="deck-rates"]{');
    expect(css).not.toMatch(/\.tgc-(figure|wide|narrow|plot|table)\b/);
    expect(css).not.toContain(":root");
    for (const rule of css.split("}").map((r) => r.trim()).filter((r) => r && !r.startsWith("@") && !r.startsWith("svg[") === false)) {
      expect(rule.startsWith("svg") || rule.startsWith("@") || rule.startsWith("}")).toBe(true);
    }
  });

  it("rejects a palette that is not palette() output and an unknown presentation", () => {
    expect(() => renderFigure(figure, 1, { presentation: "deck", palette: "} body {" })).toThrow(/palette/);
    expect(() => renderFigure(figure, 1, { presentation: "slide" as "deck" })).toThrow(/unknown presentation/);
  });

  it("keeps method, n, exclusions and sources for a footer line", () => {
    const note = figureFootnote(figure);
    expect(note.method).toBe(figure.note.method);
    expect(note.sources).toEqual([{ label: "Run log", href: "https://example.com/run" }]);
    expect(note.text).toContain(figure.note.n);
    expect(note.text.endsWith("Source: Run log.")).toBe(true);
    expect(() => figureFootnote({ ...figure, sources: [{ label: "x", href: "javascript:alert(1)" }] })).toThrow(/link/);
  });
});
