import { describe, expect, it } from "vitest";
import { type CurveRun, type Figure, isRefusal, type Refusal, runCurves, type RunCurvesData, type RunVersion } from "./index.js";

function drawn(figure: Figure | Refusal): Figure {
  if (isRefusal(figure)) throw new Error(figure.refused);
  return figure;
}
const data = (runs: CurveRun[], more: Partial<RunCurvesData> = {}): RunCurvesData => ({
  measure: { label: "score", unit: "", domain: [0, 1] }, axes: [{ id: "time", label: "Elapsed time", unit: "ms" }], arms: [{ id: "a", label: "Arm A" }, { id: "b", label: "Arm B" }], runs, ...more,
});
const version = (id: string, at: number, value: number | null, known?: number): RunVersion => ({ id, at: { time: at * 1000 }, value, ...(known === undefined ? {} : { known: { time: known * 1000 } }) });
const run = (id: string, versions: RunVersion[], more: Partial<CurveRun> = {}): CurveRun => ({ id, label: `Run ${id}`, arm: "a", versions, ...more });
/** The standing score column, run by run. */
const scores = (figure: Figure) => [...figure.table.matchAll(/<th scope="row">([^<]*)<\/th><td>[^<]*<\/td><td class="tgc-n">([^<]*)</g)].map((m) => `${m[1]}: ${m[2]}`);

describe("runCurves", () => {
  it("keeps the newest version's score when an older version is scored later, and best keeps the best", () => {
    const late = data([run("1", [version("old", 20, 0.9, 70), version("new", 40, 0.6, 50)])]);
    expect(scores(drawn(runCurves(late, { at: 60_000 })))).toEqual(["Run 1: 0.6"]);
    expect(scores(drawn(runCurves(late)))).toEqual(["Run 1: 0.6"]);
    expect(scores(drawn(runCurves(late, { line: "best" })))).toEqual(["Run 1: 0.9"]);
  });

  it("keeps the version saved last when two share an amount and the older one is scored later", () => {
    const axes = [{ id: "tokens", label: "Tokens", unit: "tokens" }, { id: "time", label: "Elapsed time", unit: "ms" }];
    const older: RunVersion = { id: "older", at: { time: 1, tokens: 100 }, value: 0.9, known: { tokens: 300 } }, newer: RunVersion = { id: "newer", at: { time: 2, tokens: 100 }, value: 0.6, known: { tokens: 200 } };
    for (const versions of [[older, newer], [newer, older]]) expect(scores(drawn(runCurves(data([run("1", versions)], { axes }))))).toEqual(["Run 1: 0.6"]);
    // Without a clock the recorded order decides.
    const bare = [older, newer].map((item) => ({ ...item, at: { tokens: 100 } }));
    expect(scores(drawn(runCurves(data([run("1", bare)], { axes }))))).toEqual(["Run 1: 0.6"]);
  });

  it("breaks the line at a version nobody scored instead of drawing through it", () => {
    const line = (figure: Figure) => /class="tgc-run-line" d="([^"]*)"/.exec(figure.svg.wide)![1]!;
    expect(line(drawn(runCurves(data([run("1", [version("a", 10, 0.2), version("b", 20, 0.5), version("c", 30, 0.7)])])))).match(/M/g)).toHaveLength(1);
    const gap = drawn(runCurves(data([run("1", [version("a", 10, 0.2), version("b", 20, null), version("c", 30, 0.7)])])));
    expect(line(gap).match(/M/g)).toHaveLength(2);
    expect(scores(drawn(runCurves(data([run("1", [version("a", 10, 0.2), version("b", 20, null)])]))))).toEqual(["Run 1: no score"]);
  });

  it("says when a score's arrival was not recorded instead of calling the version unscored", () => {
    const partly = data([run("1", [version("a", 60, 0.2, 120), version("b", 180, 0.9)], { end: { at: { time: 600_000 }, state: "finished" } })]);
    const known = drawn(runCurves(partly));
    expect(known.finding).toBe("At 10m, Run 1 stands at 0.2. 1 version from Run 1 has a score, but not when it became known.");
    expect(known.read).toContain("drawn only in the view with later scores");
    expect(known.table).toContain("Score not dated");
    // One bar, for the version that did wait. Nothing says that the other one waited.
    expect(/class="tgc-run-wait" d="([^"]*)"/.exec(known.svg.wide)![1]!.match(/M/g)).toHaveLength(1);
    expect(drawn(runCurves(partly, { view: "scored" })).finding).toBe("At 10m, counting scores that arrived later, Run 1 stands at 0.9.");
    const unscored = drawn(runCurves(data([run("1", [version("a", 60, 0.2, 120), version("b", 180, null)])])));
    expect(unscored.finding).toContain("1 version from Run 1 is waiting for a score.");
    expect(unscored.table).not.toContain("Score not dated");
  });

  it("does not care in which order versions arrive", () => {
    const ordered = [version("a", 10, 0.2, 15), version("b", 20, 0.5, 30), version("c", 40, 0.4, 41)];
    expect(drawn(runCurves(data([run("1", ordered)]))).svg.wide).toBe(drawn(runCurves(data([run("1", [ordered[2]!, ordered[0]!, ordered[1]!])]))).svg.wide);
  });

  it("names every way a run ended, and a run without an end as running", () => {
    const states = ["finished", "failed", "budget", "unknown"] as const;
    const figure = drawn(runCurves(data([...states.map((state, i) => run(state, [version("v", 10, 0.5)], { end: { at: { time: 20_000 + i * 1000 }, state } })), run("open", [version("v", 10, 0.5)])])));
    for (const words of ["finished", "failed", "used its whole budget", "ended, reason unknown", "running"]) expect(figure.table).toContain(`>${words}<`);
    expect(figure.read).toContain("A line with no end mark is still running.");
    expect(drawn(runCurves(data([run("1", [version("v", 10, 0.5)], { end: { at: { time: 20_000 }, state: "failed" } })]))).read).not.toContain("still running");
  });

  it("leaves out a version whose amount was not recorded, and says so", () => {
    const axes = [{ id: "time", label: "Elapsed time", unit: "ms" }, { id: "usd", label: "Spend", unit: "usd" }];
    const figure = drawn(runCurves(data([run("1", [{ id: "a", at: { time: 1000, usd: 0.5 }, value: 0.4 }, { id: "b", at: { time: 2000 }, value: 0.9 }])], { axes }), { axis: "usd" }));
    expect(figure.finding).toBe("At $0.50, Run 1 stands at 0.4.");
    expect(figure.note.exclusions).toEqual(["1 version without a recorded spend."]);
  });

  it("draws an arm's average only where it does not reveal a score early", () => {
    const averages = [{ arm: "a", axis: "time", line: "latest" as const, points: [{ at: 10_000, value: 0.3, low: 0.2, high: 0.4 }, { at: 20_000, value: 0.5, low: 0.4, high: 0.6 }] }];
    const both = data([run("1", [version("a", 10, 0.3, 30)])], { averages });
    expect(drawn(runCurves(both)).svg.wide).not.toContain("tgc-run-average");
    expect(drawn(runCurves(both, { view: "scored" })).svg.wide).toContain("tgc-run-band");
  });

  it("refuses runs it would have to guess about", () => {
    const refused = (given: RunCurvesData) => { const figure = runCurves(given); return isRefusal(figure) && figure.refused; };
    expect(refused(data([]))).toBe("No runs recorded.");
    expect(refused(data([run("1", [version("a", 20, 0.5, 10)])]))).toContain("known before it was saved");
    expect(refused(data([run("1", [version("a", 20, 0.5), version("a", 30, 0.6)])]))).toContain("duplicate version id a");
    expect(refused(data([run("1", [{ ...version("a", 20, 0.5), href: "javascript:alert(1)" }])]))).toContain("http(s)");
    expect(refused(data([run("1", [version("a", 20, 1.5)])]))).toContain("outside the score axis");
    expect(refused(data([run("1", [{ id: "a", at: { steps: 3 }, value: 0.5 }])]))).toContain("on a listed axis");
  });
});
