/**
 * Runs that save version after version, drawn on one resource axis: what each run's submitted work scored as it used
 * time, tokens or money. A score can arrive long after its version was saved, so there are two views. `known` places a
 * score where it became known, and never shows a verdict before that; `scored` places it where the version was saved
 * and says that it counts later scores. The producer owns every score, amount and average.
 */
import { formatCompact, formatUnit } from "./format.js";
import { checkerClass } from "./outcomes.js";
import { durationTicks, linear, linearTicks } from "./scale.js";
import { fitSvg, isSized, sized, type StaticSize } from "./size.js";
import { circle, line, markerPath, NARROW, svgRoot, text } from "./svg.js";
import { table } from "./table.js";
import { capitalize, esc, listJoin, plural, textWidth } from "./text.js";
import type { Figure, Refusal } from "./types.js";

/** An amount used on each axis, by axis id. An axis that is missing was not recorded, and the item is not drawn on it. */
export type RunAmounts = Readonly<Record<string, number>>;

export interface RunAxis {
  id: string;
  /** What is used up: "Elapsed time". */
  label: string;
  /** `ms`, `tokens`, `usd`, or any word that follows the number. */
  unit: string;
}

/** One saved version of a run's work. */
export interface RunVersion {
  id: string;
  label?: string;
  /** What the run had used when it saved this version. */
  at: RunAmounts;
  /** The recorded score; null when nobody has scored the version. */
  value: number | null;
  /** What the run had used when the score became known. Leave it out when that was not recorded. */
  known?: RunAmounts;
  /** The exact saved version or its check: an http(s), root-relative or fragment link. */
  href?: string;
}

export interface RunEvent {
  at: RunAmounts;
  /** What happened, in a word: "handoff", "compaction", "restart". `failure` is drawn as a cross. */
  kind: string;
  label: string;
  href?: string;
}

/** `budget` ran out of its own limit. A run without an end is still running. */
export type RunEndState = "finished" | "failed" | "budget" | "unknown";

export interface CurveRun {
  id: string;
  label: string;
  /** The arm this run repeats. */
  arm: string;
  versions: readonly RunVersion[];
  events?: readonly RunEvent[];
  end?: { at: RunAmounts; state: RunEndState };
  /** For a run that is still going: what it had used when it was last read. Its line reaches this far. */
  seen?: RunAmounts;
}

/** An arm's average, computed by the producer for one axis and one line. It counts every score, so only the `scored` view draws it. */
export interface RunAverage {
  arm: string;
  axis: string;
  line: RunLine;
  points: ReadonlyArray<{ at: number; value: number; low?: number; high?: number }>;
}

export interface RunCurvesData {
  measure: { label: string; unit: string; lowerIsBetter?: boolean; domain?: [number, number] };
  axes: readonly RunAxis[];
  arms: ReadonlyArray<{ id: string; label: string }>;
  runs: readonly CurveRun[];
  averages?: readonly RunAverage[];
}

/** `latest` follows the newest scored version, also downwards; `best` holds the best score so far. */
export type RunLine = "latest" | "best";
export type RunView = "known" | "scored";

export interface RunCurvesOptions extends StaticSize {
  /** An axis id. Default: the first. */
  axis?: string;
  line?: RunLine;
  /** Default: `known` when any score says when it became known. */
  view?: RunView;
  /** Draw the runs up to this amount. Default: everything recorded. */
  at?: number;
  id?: string;
}

const LINK = /^(https?:\/\/|\/(?!\/)|#)/;
const amount = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
const twice = (ids: readonly string[]) => ids.find((id, i) => ids.indexOf(id) !== i);

/** Why the runs cannot be drawn, or null. */
export function runCurvesGap(data: RunCurvesData): string | null {
  const { measure, axes, arms, runs } = data;
  if (!measure?.label?.trim()) return "Run curves need the name of what was measured.";
  if (measure.domain && !(measure.domain.every(Number.isFinite) && measure.domain[0] < measure.domain[1])) return "The score axis must be two increasing bounds.";
  if (!axes.length) return "Run curves need at least one axis.";
  if (!runs.length) return "No runs recorded.";
  const lists: ReadonlyArray<readonly [string, ReadonlyArray<{ id: string }>]> = [["axis", axes], ["arm", arms], ["run", runs]];
  for (const [noun, list] of lists) {
    const ids = list.map((item) => item.id);
    if (new Set(ids).size !== ids.length) return `Duplicate ${noun} id ${twice(ids)}.`;
  }
  const axisIds = axes.map((axis) => axis.id), armIds = new Set(arms.map((arm) => arm.id));
  const bad = (amounts: RunAmounts | undefined) => Object.entries(amounts ?? {}).some(([id, value]) => !axisIds.includes(id) || !amount(value));
  const unsafe = (href: string | undefined) => href !== undefined && (/[\u0000-\u0020\u007f\\]/.test(href) || !LINK.test(href));
  for (const run of runs) {
    if (!armIds.has(run.arm)) return `${run.label}: arm ${run.arm} is not in the list of arms.`;
    if (new Set(run.versions.map((version) => version.id)).size !== run.versions.length) return `${run.label}: duplicate version id ${twice(run.versions.map((version) => version.id))}.`;
    if (bad(run.end?.at) || bad(run.seen) || run.events?.some((event) => bad(event.at))) return `${run.label}: every amount must be zero or more on a listed axis.`;
    for (const version of run.versions) {
      const name = `${run.label}, ${version.label ?? version.id}`;
      if (bad(version.at) || bad(version.known)) return `${name}: every amount must be zero or more on a listed axis.`;
      if (version.value !== null && !Number.isFinite(version.value)) return `${name}: the score is not a finite number.`;
      if (version.value !== null && measure.domain && (version.value < measure.domain[0] || version.value > measure.domain[1])) return `${name}: the score is outside the score axis.`;
      const early = axisIds.find((id) => version.at[id] !== undefined && version.known?.[id] !== undefined && version.known[id]! < version.at[id]!);
      if (early) return `${name}: its score was known before it was saved.`;
      if (unsafe(version.href)) return `${name}: needs an http(s), root-relative or fragment link.`;
    }
    const event = run.events?.find((item) => unsafe(item.href));
    if (event) return `${run.label}, ${event.label}: needs an http(s), root-relative or fragment link.`;
  }
  for (const average of data.averages ?? []) {
    if (!armIds.has(average.arm) || !axisIds.includes(average.axis)) return "An average names an arm or axis that is not listed.";
    if (average.points.some((point, i) => !amount(point.at) || !Number.isFinite(point.value) || (i > 0 && point.at <= average.points[i - 1]!.at))) return "An average needs increasing amounts and finite values.";
    if (average.points.some((point) => (point.low === undefined) !== (point.high === undefined) || (point.low !== undefined && !(point.low <= point.value && point.value <= point.high!)))) return "An average's band must hold its value.";
  }
  return null;
}

export interface PlacedVersion { version: RunVersion; at: number; known: number | null }
/** The run's standing score from `x` on; `placed` is null where the newest version has no score. */
interface Step { x: number; placed: PlacedVersion | null }
export interface PlacedRun {
  run: CurveRun;
  arm: number;
  versions: PlacedVersion[];
  steps: Step[];
  events: Array<{ event: RunEvent; at: number }>;
  end: { at: number; state: RunEndState } | null;
  /** The last amount this run recorded. */
  last: number;
}
/** Runs placed on one axis, in one view. Everything that follows a playhead reads from here. */
export interface RunModel {
  data: RunCurvesData;
  axis: RunAxis;
  line: RunLine;
  view: RunView;
  /** Whether any score says when it became known. Without one there is only one view. */
  dated: boolean;
  runs: PlacedRun[];
  max: number;
  domain: [number, number];
  /** Versions left out because their amount on this axis was not recorded. */
  unplaced: number;
  score: (value: number) => string;
  amount: (value: number) => string;
}

/** Whether some score on `axis` says when it became known. */
export const hasKnownTimes = (data: RunCurvesData, axis: string) => data.runs.some((run) => run.versions.some((version) => version.known?.[axis] !== undefined));

export function placeRuns(data: RunCurvesData, o: Pick<RunCurvesOptions, "axis" | "line" | "view">): RunModel {
  const axis = data.axes.find((item) => item.id === o.axis) ?? data.axes[0]!;
  const dated = hasKnownTimes(data, axis.id), view = dated ? o.view ?? "known" : "scored", best = o.line === "best";
  const sign = data.measure.lowerIsBetter ? -1 : 1;
  // Two items can share an amount on this axis. The clock then says which came first, then the other axes, then the recorded order.
  const clocks = [axis, ...data.axes.filter((item) => item.unit === "ms"), ...data.axes].map((item) => item.id);
  const oldestFirst = <T extends { at: RunAmounts }>(items: readonly T[]) => {
    const placed = items.filter((item) => item.at[axis.id] !== undefined), ids = clocks.filter((id) => placed.every((item) => item.at[id] !== undefined));
    return placed.sort((a, b) => ids.reduce((order, id) => order || a.at[id]! - b.at[id]!, 0));
  };
  let unplaced = 0;
  const runs = data.runs.map((run): PlacedRun => {
    const versions = oldestFirst(run.versions).map((version): PlacedVersion => ({ version, at: version.at[axis.id]!, known: version.known?.[axis.id] ?? null }));
    unplaced += run.versions.length - versions.length;
    const arrivals = view === "scored" ? versions.map((placed, order) => ({ x: placed.at, placed, order }))
      : versions.map((placed, order) => ({ x: placed.known!, placed, order })).filter(({ placed }) => placed.version.value !== null && placed.known !== null).sort((a, b) => a.x - b.x);
    const steps: Step[] = [];
    let held: PlacedVersion | null = null, newest = -1;
    for (const { x, placed, order } of arrivals) {
      const { value } = placed.version;
      if (best ? value === null || (held && sign * value <= sign * held.version.value!) : order < newest) continue;
      if (value !== null) { held = placed; newest = order; }
      const step = { x, placed: value === null ? null : placed };
      if (steps.at(-1)?.x === x) steps[steps.length - 1] = step; else steps.push(step);
    }
    const events = oldestFirst(run.events ?? []).map((event) => ({ event, at: event.at[axis.id]! }));
    const ended = run.end?.at[axis.id];
    const last = Math.max(0, ended ?? 0, run.seen?.[axis.id] ?? 0, ...versions.flatMap((placed) => [placed.at, ...(view === "known" && placed.known !== null ? [placed.known] : [])]), ...events.map((event) => event.at));
    return { run, arm: data.arms.findIndex((arm) => arm.id === run.arm), versions, steps, events, end: run.end && ended !== undefined ? { at: ended, state: run.end.state } : null, last };
  });
  const averages = shownAverages(data, axis.id, o.line ?? "latest", view);
  const values = [...runs.flatMap((run) => run.versions.flatMap((placed) => placed.version.value ?? [])), ...averages.flatMap((average) => average.points.flatMap((point) => [point.value, point.low ?? point.value, point.high ?? point.value]))];
  const low = values.reduce((a, b) => Math.min(a, b), Infinity), high = values.reduce((a, b) => Math.max(a, b), -Infinity), pad = (high - low) * 0.08 || Math.abs(high) * 0.1 || 1;
  return {
    data, axis, line: o.line ?? "latest", view, dated, runs, unplaced,
    max: [...runs.map((run) => run.last), ...averages.flatMap((average) => average.points.map((point) => point.at))].reduce((a, b) => Math.max(a, b), 0) || 1,
    domain: data.measure.domain ?? (values.length ? [low - pad, high + pad] : [0, 1]),
    score: formatUnit(data.measure.unit), amount: formatUnit(axis.unit),
  };
}

const shownAverages = (data: RunCurvesData, axis: string, by: RunLine, view: RunView) => (view === "scored" ? data.averages ?? [] : []).filter((average) => average.axis === axis && average.line === by);

/** A recorded score that does not say when it became known. The `known` view can neither draw it nor call it waiting. */
export const undated = (model: RunModel, placed: PlacedVersion) => model.view === "known" && placed.version.value !== null && placed.known === null;

/** Where one run stands at `at`. A version whose score is not known yet counts as waiting, whether or not one arrives later. */
export function runAt(model: RunModel, run: PlacedRun, at: number) {
  let low = 0, high = run.steps.length;
  while (low < high) { const middle = (low + high) >> 1; if (run.steps[middle]!.x <= at) low = middle + 1; else high = middle; }
  const standing = low ? run.steps[low - 1]!.placed : null;
  let waiting = 0, unknown = 0;
  for (const placed of run.versions) if (placed.at <= at && !scoreKnown(model, placed, at)) { if (undated(model, placed)) unknown++; else waiting++; }
  return { standing, waiting, undated: unknown, ended: run.end && run.end.at <= at ? run.end.state : null };
}
/** Whether a version's score may be shown at `at` in this view. */
export const scoreKnown = (model: RunModel, placed: PlacedVersion, at: number) => placed.version.value !== null && (model.view === "scored" ? placed.at <= at : placed.known !== null && placed.known <= at);

/** Every run with its standing at `at`, best first; runs without a score follow in input order. */
export function runStandings(model: RunModel, at: number) {
  const sign = model.data.measure.lowerIsBetter ? 1 : -1;
  return model.runs.map((run, index) => ({ run, index, ...runAt(model, run, at) }))
    .sort((a, b) => a.standing && b.standing ? sign * (a.standing.version.value! - b.standing.version.value!) || a.index - b.index : a.standing ? -1 : b.standing ? 1 : a.index - b.index);
}

/** The picture at one moment, in words. */
export function runAnswer(model: RunModel, at: number, standings = runStandings(model, at)): string {
  const scored = standings.filter((item) => item.standing), when = at ? `At ${model.amount(at)}` : "At the start";
  const counted = (pick: "waiting" | "undated", one: string, many: string) => {
    const runs = standings.filter((item) => item[pick]), count = runs.reduce((sum, item) => sum + item[pick], 0);
    return count ? ` ${count} ${plural(count, "version")} ${runs.length > 3 ? `in ${runs.length} runs` : `from ${listJoin(runs.map((item) => item.run.run.label))}`} ${count === 1 ? one : many}.` : "";
  };
  const later = model.dated && model.view === "scored" ? ", counting scores that arrived later" : "";
  let lead = `${when}${later}, no version has a score.`;
  if (scored.length) {
    const top = scored[0]!.standing!.version.value!, level = scored.filter((item) => item.standing!.version.value === top);
    const names = level.length > 3 ? `${level.length} runs` : listJoin(level.map((item) => item.run.run.label));
    lead = `${when}${later}, ${names} ${level.length > 1 ? "are level at" : standings.length > 1 ? "is ahead with" : "stands at"} ${model.score(top)}.`;
  }
  return lead + (model.view === "known" ? counted("waiting", "is waiting for a score", "are waiting for a score") : counted("waiting", "has no score", "have no score"))
    + counted("undated", "has a score, but not when it became known", "have scores, but not when they became known");
}

const END_WORDS: Record<RunEndState, string> = { finished: "finished", failed: "failed", budget: "used its whole budget", unknown: "ended, reason unknown" };
export const endWords = (run: PlacedRun, ended: RunEndState | null) => (ended ? END_WORDS[ended] : run.run.end && !run.end ? "end not recorded on this axis" : "running");

/** How to read the marks that this drawing uses, and no others. */
export function runRead(model: RunModel): string {
  const states = new Set(model.runs.flatMap((run) => run.end?.state ?? [])), events = model.runs.flatMap((run) => run.events.map((item) => item.event.kind));
  const ends = ([["finished", "a filled circle finished"], ["failed", "a cross failed"], ["budget", "a bar used its whole budget"], ["unknown", "an open circle ended for an unknown reason"]] as const).filter(([state]) => states.has(state)).map(([, words]) => words);
  return [
    model.line === "best" ? "Each line holds its run's best score so far." : "Each line holds the score of its run's newest scored version.",
    "Every dot is a scored version.",
    !model.dated ? "When each score became known was not recorded, so a score sits where its version was saved."
      : model.view === "known" ? "A score appears when it became known. The bars under the plot run from saving a version to its score."
        : "A score sits where its version was saved, also when it arrived later.",
    model.runs.some((run) => run.versions.some((placed) => undated(model, placed))) ? "A score that does not say when it became known is drawn only in the view with later scores." : "",
    ends.length ? `At the end of a line, ${listJoin(ends)}.` : "",
    model.runs.some((run) => !run.run.end) ? "A line with no end mark is still running." : "",
    events.some((kind) => kind !== "failure") ? "A diamond is a recorded event." : "",
    events.includes("failure") ? "A small cross on a line is a failure." : "",
    shownAverages(model.data, model.axis.id, model.line, model.view).length ? "The thick line is the arm's average and the band its recorded interval." : "",
    model.unplaced ? `${model.unplaced} ${plural(model.unplaced, "version")} ${model.unplaced === 1 ? "has" : "have"} no recorded ${model.axis.label.toLowerCase()} and ${model.unplaced === 1 ? "is" : "are"} not drawn.` : "",
  ].filter(Boolean).join(" ");
}

export interface RunMark { run: number; placed: PlacedVersion; x: number; y: number }
export interface RunDrawing {
  width: number;
  height: number;
  /** The bottom of the last row above the axis. */
  foot: number;
  x: (amount: number) => number;
  amount: (x: number) => number;
  /** Axes, grid and words: everything that does not follow a playhead. */
  frame: string;
  averages: string;
  /** One run's marks, to clip at a playhead. */
  marks: (run: number) => string;
  /** Every scored version, where it is drawn. */
  hits: RunMark[];
}

const r1 = (value: number) => Math.round(value * 10) / 10;
const cross = (x: number, y: number, r: number) => `M${r1(x - r)} ${r1(y - r)}l${2 * r} ${2 * r}m0 ${-2 * r}l${-2 * r} ${2 * r}`;

/** The geometry of every run at one width. It does not depend on the playhead, so a replay only moves a clip. */
export function drawRuns(model: RunModel, o: { width: number; size: number; head: number; plot: number }): RunDrawing {
  const { width, size, head } = o, dense = model.runs.length > 60;
  const yTicks = linearTicks(model.domain[0], model.domain[1], 4);
  const gutter = Math.ceil(Math.max(0, ...yTicks.map((tick) => textWidth(model.score(tick), size, "mono")))) + 10;
  const top = head + size, bottom = top + o.plot, right = width - 8;
  const x = linear([0, model.max], [gutter, right]), y = linear(model.domain, [bottom, top]);
  const arms = model.data.arms.map((_, index) => index).filter((index) => model.view === "known" && model.runs.some((run) => run.arm === index));
  const strip = arms.length ? bottom + 8 : bottom, foot = strip + arms.length * 9 + (arms.length ? 2 : 0);

  let frame = yTicks.map((tick) => line(gutter, y(tick), right, y(tick), "tgc-gridline") + text(gutter - 8, y(tick) + size * 0.35, model.score(tick), { size, cls: "tgc-ink-muted tgc-num", anchor: "end" })).join("");
  // Under the axis, where the playhead's line never crosses it.
  if (arms.length) frame += text(gutter, foot + size * 2 + 14, "Bars: waiting for a score", { size, cls: "tgc-ink-muted" });
  const tickText = model.axis.unit === "tokens" ? formatCompact : model.amount;
  const xTicks = (model.axis.unit === "ms" ? durationTicks : (max: number, count: number) => linearTicks(0, max, count))(model.max, Math.max(2, Math.floor((right - gutter) / (size * 8))));
  let edge = -Infinity;
  for (const tick of xTicks) {
    const label = tick ? tickText(tick) : "0", half = textWidth(label, size, "mono") / 2, at = Math.min(Math.max(x(tick), gutter + half - 6), width - half);
    if (at - half < edge + size) continue;
    edge = at + half;
    frame += line(x(tick), foot, x(tick), foot + 5, "tgc-axis") + text(at, foot + size + 8, label, { size, cls: "tgc-ink-muted tgc-num", anchor: "middle" });
  }
  frame += line(gutter, foot, right, foot, "tgc-axis") + text(right, foot + size * 2 + 14, model.axis.label, { size, cls: "tgc-ink-muted", anchor: "end" });

  const heightAt = (run: PlacedRun, at: number) => { const { standing } = runAt(model, run, at); return standing ? y(standing.version.value!) : bottom; };
  const placeX = (placed: PlacedVersion) => x(model.view === "known" ? placed.known! : placed.at);
  const shown = (run: PlacedRun) => run.versions.filter((placed) => placed.version.value !== null && (model.view === "scored" || placed.known !== null));
  const marks = (index: number) => {
    const run = model.runs[index]!;
    let path = "";
    run.steps.forEach((step, i) => {
      if (!step.placed) return;
      const from = x(step.x), level = y(step.placed.version.value!), joined = run.steps[i - 1]?.placed;
      path += `${joined ? "V" : `M${r1(from)} `}${r1(level)}H${r1(x(run.steps[i + 1]?.x ?? Math.max(step.x, run.last)))}`;
    });
    const dots = shown(run).map((placed) => `M${r1(placeX(placed))} ${r1(y(placed.version.value!))}h0`).join("");
    const waits = arms.length ? run.versions.filter((placed) => !undated(model, placed)).map((placed) => { const from = r1(x(placed.at)), lane = strip + arms.indexOf(run.arm) * 9 + 5; return `M${from} ${lane}H${Math.max(from + 2, r1(x(placed.known ?? Math.max(run.last, placed.at))))}`; }).join("") : "";
    const diamonds = run.events.filter((item) => item.event.kind !== "failure").map((item) => markerPath("diamond", x(item.at), heightAt(run, item.at), 4)).join("");
    const failures = run.events.filter((item) => item.event.kind === "failure").map((item) => cross(x(item.at), heightAt(run, item.at), 3)).join("");
    let end = "";
    if (run.end) {
      const at = x(run.end.at), level = heightAt(run, run.end.at);
      end = run.end.state === "failed" ? `<path class="tgc-run-stop" d="${cross(at, level, 5)}"/>` : run.end.state === "budget" ? line(at, level - 7, at, level + 7, "tgc-run-stop")
        : circle(at, level, 4.5, run.end.state === "finished" ? "tgc-run-done" : "tgc-run-open");
    }
    const d = (cls: string, value: string) => (value ? `<path class="${cls}" d="${value}"/>` : "");
    return `<g class="tgc-run ${checkerClass(run.arm)}"${dense ? ' data-dense=""' : ""}>${d("tgc-run-wait", waits)}${d("tgc-run-line", path)}${d("tgc-run-dots", dots)}${d("tgc-run-event", diamonds)}${d("tgc-run-stop", failures)}${end}</g>`;
  };
  const averages = shownAverages(model.data, model.axis.id, model.line, model.view).map((average) => {
    const at = (pick: (point: RunAverage["points"][number]) => number) => average.points.map((point) => `${r1(x(point.at))} ${r1(y(pick(point)))}`);
    const banded = average.points.length > 1 && average.points.every((point) => point.low !== undefined);
    return `<g class="tgc-run ${checkerClass(model.data.arms.findIndex((arm) => arm.id === average.arm))}">${banded ? `<path class="tgc-run-band" d="M${at((point) => point.high!).join("L")}L${at((point) => point.low!).reverse().join("L")}z"/>` : ""}<path class="tgc-run-average" d="M${at((point) => point.value).join("L")}"/></g>`;
  }).join("");
  return {
    width, height: Math.ceil(foot + size * 2 + 20), foot, x, amount: (px) => Math.max(0, Math.min(model.max, ((px - gutter) / (right - gutter)) * model.max)), frame, averages, marks,
    hits: model.runs.flatMap((run, index) => shown(run).map((placed) => ({ run: index, placed, x: placeX(placed), y: y(placed.version.value!) }))),
  };
}

/** Repeated runs of several arms on one resource axis, drawn as steps with their waiting scores, events and ends. */
export function runCurves(data: RunCurvesData, o: RunCurvesOptions = {}): Figure | Refusal {
  const id = o.id ?? "run-curves";
  return sized(id, o, (): Figure | Refusal => {
    const gap = runCurvesGap(data);
    if (gap) return { id, refused: gap };
    if (o.axis !== undefined && !data.axes.some((axis) => axis.id === o.axis)) return { id, refused: `There is no ${o.axis} axis.` };
    if (o.at !== undefined && !amount(o.at)) return { id, refused: "The moment to draw must be zero or more." };
    const model = placeRuns(data, o), at = Math.min(o.at ?? model.max, model.max);
    if (!model.runs.some((run) => run.versions.length)) return { id, refused: `No version has a recorded ${model.axis.label.toLowerCase()}.` };
    const standings = runStandings(model, at), unknown = standings.some((item) => item.undated), named = data.arms.map((arm, index) => ({ arm, index, runs: model.runs.filter((run) => run.arm === index).length })).filter((item) => item.runs);
    const clip = `tgc-clip-${id.replace(/[^\w-]/g, "-")}`;
    const draw = (width: number, height?: number) => {
      const size = 12;
      let legend = "", left = 0, lane = size;
      for (const { arm, index, runs } of named) {
        const words = `${arm.label}, ${runs} ${plural(runs, "run")}`, wide = textWidth(words, size) + 34;
        if (left && left + wide > width) { left = 0; lane += size + 8; }
        legend += `<g class="tgc-run ${checkerClass(index)}">${line(left, lane - 4, left + 14, lane - 4, "tgc-run-line")}</g>${text(left + 20, lane, words, { size })}`;
        left += wide;
      }
      const plot = drawRuns(model, { width, size, head: lane + 4, plot: height === undefined ? (width < 480 ? 200 : 260) : Math.max(120, height - lane - 120) });
      const own = `${clip}-${Math.round(width)}`, lines = model.runs.map((_, index) => plot.marks(index)).join("");
      return svgRoot(width, plot.height, `<defs><clipPath id="${esc(own)}"><rect x="0" y="0" width="${r1(at >= model.max ? width : plot.x(at))}" height="${plot.height}"/></clipPath></defs>${legend}${plot.frame}<g clip-path="url(#${esc(own)})"><g class="tgc-runs"${plot.averages ? ' data-faint=""' : ""}>${lines}</g>${plot.averages}</g>`);
    };
    const wide = fitSvg(o, draw);
    return {
      id,
      finding: runAnswer(model, at, standings),
      lede: `${data.runs.length} ${plural(data.runs.length, "run")} of ${listJoin(named.map((item) => item.arm.label))}, by ${model.axis.label.toLowerCase()}.`,
      read: runRead(model),
      svg: { wide, narrow: isSized(o) ? null : draw(NARROW) },
      table: table(`${capitalize(data.measure.label)} at ${model.amount(at)}`, [{ label: "Run" }, { label: "Arm" }, { label: capitalize(data.measure.label), numeric: true }, { label: "Version" }, { label: "Saved at", numeric: true }, { label: "Without a score", numeric: true }, ...(unknown ? [{ label: "Score not dated", numeric: true }] : []), { label: "State" }],
        standings.map(({ run, standing, waiting, undated: count, ended }) => [run.run.label, data.arms[run.arm]!.label, standing ? model.score(standing.version.value!) : "no score", standing ? standing.version.label ?? standing.version.id : "–", standing ? model.amount(standing.at) : "–", String(waiting), ...(unknown ? [String(count)] : []), endWords(run, ended)])),
      note: { method: "Recorded versions and scores. Nothing is estimated between them: a line holds the last score until the next one.", n: `${data.runs.length} ${plural(data.runs.length, "run")}, ${data.runs.reduce((sum, run) => sum + run.versions.length, 0)} versions.`, exclusions: model.unplaced ? [`${model.unplaced} ${plural(model.unplaced, "version")} without a recorded ${model.axis.label.toLowerCase()}.`] : [] },
    };
  });
}
