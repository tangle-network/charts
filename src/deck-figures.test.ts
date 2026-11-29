import { describe, expect, it } from "vitest";
import { textBoxesInsideMargin } from "./margin-check.js";
import { dotStrip, dumbbells, histogram, isRefusal, phaseWaterfall, scatter, slope, type DumbbellRow, type Figure, type Refusal, type StaticSize } from "./index.js";

const refusal = (result: Figure | Refusal): string => {
  if (!isRefusal(result)) throw new Error("expected a refusal");
  return result.refused;
};
const figure = (result: Figure | Refusal): Figure => {
  if (isRefusal(result)) throw new Error(result.refused);
  return result;
};
const slide: StaticSize = { width: 1600, height: 900, text: { min: 18 } };
const floorOk = (f: Figure) => {
  expect(textBoxesInsideMargin("figure", f.svg.wide)).toBeGreaterThan(0);
  expect(f.svg.size!.width).toBe(1600);
  expect(f.svg.size!.height).toBeLessThanOrEqual(900);
  const scale = Number(/data-text-scale="([\d.]+)"/.exec(f.svg.wide)?.[1]);
  const sizes = [...f.svg.wide.matchAll(/font-size="([\d.]+)"/g)].map((m) => Number(m[1]));
  expect(Math.min(...sizes) * scale).toBeGreaterThanOrEqual(17.99);
  expect(f.svg.wide).toMatch(/ width="1600" height="\d+" /);
};

const slopeRows = Array.from({ length: 15 }, (_, i) => ({ id: `r${i}`, label: `Scenario ${i + 1}`, before: 0.2 + (i % 5) * 0.1, after: 0.3 + ((i * 3) % 7) * 0.08 }));
const slopeOptions = { measure: "pass rate", unit: "ratio", domain: [0, 1] as [number, number] };

describe("slope", () => {
  it("draws 15 rows at slide size with mean ticks and a producer highlight", () => {
    const f = figure(slope(slopeRows, { ...slopeOptions, highlight: ["r2", "r9"], ...slide }));
    floorOk(f);
    expect(f.svg.wide).toContain("tgc-tick");
    expect(f.svg.wide.match(/tgc-checker-other/g)!.length).toBeGreaterThan(20);
    expect(f.finding).toMatch(/^Mean pass rate moved from/);
  });
  it("ties every label to its own dot with a leader, including the labels moved to keep their pitch", () => {
    const f = figure(slope(slopeRows, { ...slopeOptions, ...slide }));
    const groups = [...f.svg.wide.matchAll(/<g><title>([^<]*)<\/title>([\s\S]*?)<\/g>/g)].filter((g) => /^Scenario \d+: /.test(g[1]!));
    expect(groups).toHaveLength(15);
    let displaced = 0;
    for (const [, title, inner] of groups) {
      const leaders = [...inner!.matchAll(/<line class="tgc-leader" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"\/>/g)].map((m) => m.slice(1).map(Number));
      const dots = [...inner!.matchAll(/<circle class="tgc-series-point[^"]*" cx="([\d.-]+)" cy="([\d.-]+)"/g)].map((m) => m.slice(1).map(Number));
      expect(leaders, title).toHaveLength(2);
      expect(dots, title).toHaveLength(2);
      leaders.forEach(([, y1, x2, y2], k) => {
        expect(x2, `${title}: leader ${k} ends at its dot`).toBeCloseTo(dots[k]![0]!, 1);
        expect(y2, `${title}: leader ${k} ends at its dot`).toBeCloseTo(dots[k]![1]!, 1);
        if (Math.abs(y1! - y2!) > 3) displaced++;
      });
      // The leader leaves from the label's own line of text.
      const label = [...inner!.matchAll(/<text[^>]* y="([\d.-]+)"[^>]*>([^<]*)<\/text>/g)].map((m) => [Number(m[1]), m[2]] as const);
      expect(label.some(([y, t]) => t === title!.split(":")[0] && Math.abs(y - 4 - leaders[0]![1]!) < 0.02), title).toBe(true);
    }
    expect(displaced).toBeGreaterThan(0);
  });
  it("uses the height it is given for the value axis and refuses labels that cannot fit", () => {
    const tall = figure(slope(slopeRows, { ...slopeOptions, ...slide }));
    expect(tall.svg.size!.height).toBeGreaterThan(850);
    const crowded = Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, label: `Row ${i}`, before: 0.5, after: 0.6 }));
    expect(refusal(slope(crowded, { ...slopeOptions, ...slide, height: 300 }))).toMatch(/px of height/);
  });
  it("refuses a missing endpoint, a mixed unit, a value outside the axis and a highlight it does not hold", () => {
    expect(refusal(slope([{ id: "a", label: "A", before: 0.1, after: null }], slopeOptions))).toMatch(/both a before and an after/);
    expect(refusal(slope([{ id: "a", label: "A", before: 0.1, after: 0.2, unit: "ms" }], slopeOptions))).toMatch(/unit ms differs from ratio/);
    expect(refusal(slope([{ id: "a", label: "A", before: 0.1, after: 1.2 }], slopeOptions))).toMatch(/outside/);
    expect(refusal(slope(slopeRows, { ...slopeOptions, highlight: ["nope"] }))).toMatch(/not recorded: nope/);
    expect(refusal(slope([], slopeOptions))).toMatch(/No pass rate/);
    expect(refusal(slope(slopeRows, { ...slopeOptions, domain: [1, 0] }))).toMatch(/increasing/);
    expect(refusal(slope([slopeRows[0]!, slopeRows[0]!], slopeOptions))).toMatch(/Duplicate/);
  });
});

const bell = (overrides: Partial<DumbbellRow> = {}): DumbbellRow => ({ id: "a", label: "Median latency", before: 900, after: 400, domain: [0, 1000], unit: "ms", instrument: "Request log, p50", ...overrides });

describe("dumbbells", () => {
  it("draws each row on its own scale with its instrument and a date column", () => {
    const f = figure(dumbbells([bell({ at: "3 Nov" }), bell({ id: "b", label: "Recall", before: 0.4, after: 0.7, domain: [0, 1], unit: "ratio", instrument: "Held-out set", at: "9 Nov", tags: ["held out"] })], { measure: "measured changes", ...slide }));
    floorOk(f);
    expect(f.svg.wide).toContain("Request log, p50");
    expect(f.table).toContain("Instrument");
    expect(f.lede).toMatch(/not comparable across rows/);
  });
  it("refuses a missing instrument, endpoint or unit and a value outside the row's own scale", () => {
    const o = { measure: "measured changes" };
    expect(refusal(dumbbells([bell({ instrument: " " })], o))).toMatch(/no instrument/);
    expect(refusal(dumbbells([bell({ after: null })], o))).toMatch(/both the before and the after/);
    expect(refusal(dumbbells([bell({ unit: "" })], o))).toMatch(/no unit/);
    expect(refusal(dumbbells([bell({ after: 1200 })], o))).toMatch(/outside its 0 to 1000 ms axis/);
    expect(refusal(dumbbells([bell({ domain: [5, 5] })], o))).toMatch(/increasing/);
    expect(refusal(dumbbells([], o))).toMatch(/No measured changes/);
  });
});

const histOptions = { measure: "score", unit: "points", domain: [0, 10] as [number, number], bins: 5 };

describe("histogram", () => {
  it("bins raw values on a shared scale, with markers and a ceiling, at slide size", () => {
    const f = figure(histogram([{ id: "a", label: "Before", values: [1, 2, 2, 3, 9, 10], ceiling: 8 }, { id: "b", label: "After", counts: [0, 1, 2, 3, 4] }], { ...histOptions, markers: [{ at: 5, label: "Pass mark" }], ...slide }));
    floorOk(f);
    expect(f.table).toContain("8 to 10");
    expect(f.svg.wide).toContain("ceiling 8");
    expect(f.note.method).toContain("one count scale (0 to 4)");
  });
  it("puts the top edge in the last bin", () => {
    const f = figure(histogram([{ id: "a", label: "A", values: [10] }], histOptions));
    expect(f.table).toMatch(/8 to 10<\/th><td class="tgc-n">1</);
  });
  it("refuses values outside the domain, bad counts, both or neither input, bad bins and markers off the axis", () => {
    expect(refusal(histogram([{ id: "a", label: "A", values: [11] }], histOptions))).toMatch(/outside/);
    expect(refusal(histogram([{ id: "a", label: "A", counts: [1, 2] }], histOptions))).toMatch(/2 counts for 5 bins/);
    expect(refusal(histogram([{ id: "a", label: "A", counts: [1, 2, 3, 4, 1.5] }], histOptions))).toMatch(/whole numbers/);
    expect(refusal(histogram([{ id: "a", label: "A" }], histOptions))).toMatch(/either values or counts/);
    expect(refusal(histogram([{ id: "a", label: "A", values: [1], counts: [1, 0, 0, 0, 0] }], histOptions))).toMatch(/either values or counts/);
    expect(refusal(histogram([{ id: "a", label: "A", values: [] }], histOptions))).toMatch(/no observations/);
    expect(refusal(histogram([{ id: "a", label: "A", values: [1] }], { ...histOptions, bins: 0 }))).toMatch(/Bins/);
    expect(refusal(histogram([{ id: "a", label: "A", values: [1] }], { ...histOptions, markers: [{ at: 12, label: "x" }] }))).toMatch(/Marker/);
    expect(refusal(histogram([{ id: "a", label: "A", values: [1], ceiling: 99 }], histOptions))).toMatch(/ceiling/);
  });
});

describe("dotStrip", () => {
  const calls = (n: number, fail: number, unknown: number) => Array.from({ length: n }, (_, i) => (i < fail ? "fail" : i < fail + unknown ? "unknown" : "pass")) as Array<"pass" | "fail" | "unknown">;
  it("draws one mark per call with a distinct shape per state and names the counts in words", () => {
    const f = figure(dotStrip([{ id: "a", label: "Before", calls: calls(24, 9, 1) }, { id: "b", label: "After", calls: calls(24, 1, 2) }], { states: { pass: "held", fail: "invented a time", unknown: "not checked" }, ...slide }));
    floorOk(f);
    expect(f.svg.wide.match(/tgc-range-pass/g)).toHaveLength(14 + 21);
    expect(f.svg.wide.match(/tgc-range-breach/g)).toHaveLength(10);
    expect(f.svg.wide.match(/class="tgc-open"/g)).toHaveLength(3);
    expect(f.svg.wide).toContain("14 held · 9 invented a time · 1 not checked");
  });
  it("refuses an unknown state, an empty row and duplicate ids", () => {
    expect(refusal(dotStrip([{ id: "a", label: "A", calls: ["pass", "maybe" as "pass"] }]))).toMatch(/maybe is not a state/);
    expect(refusal(dotStrip([{ id: "a", label: "A", calls: [] }]))).toMatch(/no calls recorded/);
    expect(refusal(dotStrip([]))).toMatch(/No calls/);
    expect(refusal(dotStrip([{ id: "a", label: "A", calls: ["pass"] }, { id: "a", label: "B", calls: ["pass"] }]))).toMatch(/Duplicate/);
  });
});

describe("phaseWaterfall highlight", () => {
  const phases = [{ id: "a", label: "Ours: queue", ms: 800 }, { id: "b", label: "Provider", ms: 6000 }, { id: "c", label: "Ours: render", ms: 1200 }];
  it("accents the highlighted subset and adds its share row", () => {
    const f = figure(phaseWaterfall(phases, { measure: "request time", totalMs: 10000, highlight: ["a", "c"], highlightLabel: "Our share", ...slide }));
    floorOk(f);
    expect(f.lede).toContain("Our share: 2.00 s of 10.00 s (20%)");
    expect(f.svg.wide).toContain("tgc-span-muted");
    expect(f.svg.wide).toContain("Our share: 20%");
  });
  it("labels axis ticks at their real position when the total is not a multiple of four seconds", () => {
    expect(figure(phaseWaterfall(phases, { measure: "request time", totalMs: 9000 })).svg.wide).toContain(">2.25 s<");
  });
  it("leaves a waterfall without a highlight unchanged", () => {
    expect(figure(phaseWaterfall(phases, { measure: "request time", totalMs: 10000 })).svg.wide).not.toContain("tgc-span-muted");
  });
  it("refuses a highlight naming a phase that is not there", () => {
    expect(refusal(phaseWaterfall(phases, { measure: "request time", totalMs: 10000, highlight: ["z"] }))).toMatch(/not recorded: z/);
    expect(refusal(phaseWaterfall(phases, { measure: "request time", totalMs: 10000, highlight: ["a", "a"] }))).toMatch(/Duplicate highlighted/);
  });
});

const axis = (scale: "linear" | "log", domain: [number, number]) => ({ label: scale === "log" ? "List price" : "Our cost", unit: "USD per 1M tokens", scale, domain });
const pts = [{ id: "a", label: "Model A", x: 3, y: 1.2 }, { id: "b", label: "Model B", x: 15, y: 4, highlight: true }, { id: "c", label: "Model C", x: 0.5, y: 0.9 }];

describe("scatter", () => {
  it("draws log-log points with every label direct and a diagonal, at slide size", () => {
    const f = figure(scatter(pts, { x: axis("log", [0.1, 100]), y: axis("log", [0.1, 100]), diagonal: { label: "cost = list price" }, ...slide }));
    floorOk(f);
    for (const p of pts) expect(f.svg.wide).toContain(p.label);
    expect(f.svg.wide).toContain("cost = list price");
    expect(f.svg.wide).toContain("tgc-pt-front");
  });
  it("numbers a point whose name has no room, and the table explains the number", () => {
    const crowded = Array.from({ length: 24 }, (_, i) => ({ id: `p${i}`, label: `A rather long point name ${i}`, x: 1 + (i % 3) * 0.02, y: 1 + (i % 4) * 0.02 }));
    const f = figure(scatter(crowded, { x: axis("linear", [0, 2]), y: axis("linear", [0, 2]) }));
    expect(f.table).toContain("Mark");
  });
  it("refuses non-positive log values, a point outside the axis, a missing coordinate, mixed units under a diagonal and bad axes", () => {
    const linear = axis("linear", [0, 10]);
    expect(refusal(scatter([{ id: "a", label: "A", x: 0, y: 1 }], { x: axis("log", [0.1, 10]), y: linear }))).toMatch(/cannot sit on a logarithmic x axis|outside/);
    expect(refusal(scatter([{ id: "a", label: "A", x: 11, y: 1 }], { x: linear, y: linear }))).toMatch(/outside the 0 to 10/);
    expect(refusal(scatter([{ id: "a", label: "A", x: 1, y: null }], { x: linear, y: linear }))).toMatch(/both an x and a y/);
    expect(refusal(scatter(pts, { x: axis("log", [0.1, 100]), y: { ...axis("log", [0.1, 100]), unit: "ms" }, diagonal: { label: "y = x" } }))).toMatch(/one unit on both axes/);
    expect(refusal(scatter(pts, { x: axis("log", [0, 100]), y: linear }))).toMatch(/needs a positive domain/);
    expect(refusal(scatter(pts, { x: axis("log", [0.1, 1]), y: axis("log", [10, 100]), diagonal: { label: "y = x" } }))).toMatch(/share no range/);
    expect(refusal(scatter([], { x: linear, y: linear }))).toMatch(/No points/);
  });
});
