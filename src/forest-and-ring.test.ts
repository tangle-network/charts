import { describe, expect, it } from "vitest";
import { forestRows, isRefusal, sequenceRing, type Figure, type ForestRow, type Refusal } from "./index.js";

function drawn(figure: Figure | Refusal): Figure {
  if (isRefusal(figure)) throw new Error(figure.refused);
  return figure;
}
const refused = (figure: Figure | Refusal) => isRefusal(figure) && figure.refused;
const savings: ForestRow[] = [
  { id: "rescue", label: "Rescue field", value: 80.57, interval: [79.57, 81.29], n: 30 },
  { id: "aggregate", label: "Private aggregate", value: 19, interval: [14, 23] },
  { id: "once", label: "Measured once", value: 12.6 },
];
/** Horizontal centre of each estimate's dot, in row order. */
const dots = (svg: string) => [...svg.matchAll(/<circle class="tgc-row-mark" cx="([\d.]+)"[^>]* r="4"/g)].map((m) => Number(m[1]));

describe("forestRows", () => {
  it("says which estimates meet the bar, what the interval leaves open and what has no interval", () => {
    const figure = drawn(forestRows(savings, { measure: "cut in proving time", unit: "%", bar: 20 }));
    expect(figure.finding).toBe("1 of 3 estimates meet the 20% bar for cut in proving time.");
    expect(figure.lede).toContain("The interval of Private aggregate crosses the bar");
    expect(figure.lede).toContain("No interval was recorded for Measured once.");
    for (const fact of ["80.57%", "79.57% to 81.29%", "misses, interval crosses the bar", "no interval"]) expect(figure.table).toContain(fact);
    expect(figure.svg.wide.match(/tgc-row-band/g)).toHaveLength(2);
    expect(figure.svg.wide).toContain("tgc-threshold");
    expect(figure.svg.narrow).toContain("misses");
  });

  it("turns the verdict round when lower is better", () => {
    const figure = drawn(forestRows(savings, { measure: "error", unit: "%", bar: 20, lowerIsBetter: true }));
    expect(figure.finding).toContain("2 of 3 estimates");
  });

  it("places percentages on 0 to 100 and keeps negative values on the axis", () => {
    const [full, half, none] = dots(drawn(forestRows([100, 50, 0].map((value) => ({ id: String(value), label: String(value), value })), { measure: "share", unit: "%" })).svg.wide) as [number, number, number];
    expect(Math.abs(full - half - (half - none))).toBeLessThan(0.5);
    const [loss, even, gain] = dots(drawn(forestRows([-4, 0, 4].map((value) => ({ id: String(value), label: String(value), value })), { measure: "gain", unit: "points" })).svg.wide) as [number, number, number];
    expect(loss).toBeLessThan(even);
    expect(Math.abs(even - loss - (gain - even))).toBeLessThan(0.5);
  });

  it("writes each unit its own way and draws no bar column without a bar", () => {
    const one = (value: number, unit: string) => drawn(forestRows([{ id: "a", label: "A", value }], { measure: "speed", unit })).table;
    expect(one(2.5, "x")).toContain("2.5x");
    expect(one(1500, "ms")).toContain("1.5s");
    expect(one(12, "gates")).toContain("12 gates");
    expect(one(0.0042, "")).toContain("0.0042");
    expect(one(3, "")).not.toContain("Bar");
  });

  it("refuses an estimate outside its interval, an axis that cuts a value and an empty list", () => {
    const o = { measure: "speed", unit: "x" };
    expect(refused(forestRows([{ id: "a", label: "A", value: 5, interval: [6, 7] }], o))).toContain("must hold its estimate");
    expect(refused(forestRows([{ id: "a", label: "A", value: 5 }], { ...o, domain: [0, 4] }))).toContain("axis");
    expect(refused(forestRows([{ id: "a", label: "A", value: Number.NaN }], o))).toContain("finite");
    expect(refused(forestRows([], o))).toBe("No estimates recorded.");
  });
});

describe("sequenceRing", () => {
  it("draws every entry in order and counts every symbol of the alphabet, also one that never occurs", () => {
    const figure = drawn(sequenceRing([1, 2, 1, 1], { alphabet: [0, 1, 2], name: "code word" }));
    expect([...figure.svg.wide.matchAll(/<title>(Entry [^<]*)<\/title>/g)].map((m) => m[1])).toEqual(["Entry 1: 1", "Entry 2: 2", "Entry 3: 1", "Entry 4: 1"]);
    expect(figure.lede).toBe("4 entries: 0 equal to 0, 3 equal to 1, 1 equal to 2.");
    expect(figure.svg.narrow).toContain('width="358"');
  });

  it("refuses an empty sequence, an entry outside the alphabet and a repeated symbol", () => {
    expect(refused(sequenceRing([], { alphabet: [0, 1], name: "code word" }))).toBe("The code word has no entries.");
    expect(refused(sequenceRing([0, 3], { alphabet: [0, 1], name: "code word" }))).toContain("Entry 2 of the code word is 3");
    expect(refused(sequenceRing([0], { alphabet: [0, 0], name: "code word" }))).toContain("distinct");
  });
});
