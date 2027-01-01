# @tangle-network/charts

React charts use the shared UI package named in `package.json`; install that peer for graph and React views. Static Figures remain usable without React or UI. Agent graph status uses UI's canonical `RunStatus`; normalize external status strings with `runStatus` at the host boundary.

Benchmark figures as static SVG and HTML tables, plus optional React timing primitives.

The React entry also exports `DayBars`, `Events`, `HBars`, `Histogram`, `Lines`, `Meter`, `Spark`, `Gantt`, `BehaviorStrip` and `DotStrip` for live operational pages. Import `@tangle-network/charts/react/live.css` for their layout with Brand tokens loaded. Use `--chart-live-*` properties to customize their semantic roles. Data, state colors, destination links, labels and interpretation remain with the caller. `DayBars` accepts an `onOpen(index)` action with keyboard activation.

`Events` draws one tick for each recorded time in its window. Pass `cursor={{ index, onChange, describe, onOpen }}` for a single keyboard stop. All indices refer to the original `at` array. Keep the selected index in the window. If it falls outside, the plot stays static until you select a visible record. Use `describe(index)` to name a record and `mark(index)` on the chart to give exceptional events a colored dot.

Tap a tick repeatedly to cycle through records that land within one pixel of it. Drag to select the nearest record. Arrow keys move in time order and visit each record. Home and End jump to the edges. Provide visible buttons for adjacent records and for opening the selection. Pass the open action as `onOpen` for the Enter shortcut.

A row in `HBars` can include `reference: { label: "Target", value: 15 }`. The chart draws a tick on that row and prints the target below it. The default scale includes valid nonnegative references. With a fixed `max`, an off-scale reference keeps its label without a misleading tick at the edge.

`VersionGraph` and `layoutVersionGraph` from `@tangle-network/charts/react` render version histories with lane and merge geometry, controlled selection, filtering, keyboard navigation and bounded rows. Import `react/live.css` and Brand tokens as above. Producers supply commit identities, parents, lane labels and scored chips; Charts preserves those facts and owns drawing, arrival motion and reduced-motion behavior.

For branch labels that differ at the end, supply the full `label` and the number of trailing characters to keep visible in `preserveEnd`. A second-line chip with `preserveEnd: 8` can keep a dot and seven account digits in view as the pane narrows. The browser still receives the full label for selection and hover.

Use `layout="branches"` when several histories can merge or share an ancestor. Place each child above its parents. Each fork keeps a separate path to the common ancestor. Hover or focus any row to see its connections. Select with a click, tap, Enter or Space. The default `layout="lanes"` keeps a fixed column per lane. In either mode the optional `shown` filter reconnects paths across filtered rows. For direct citations, omit inaccessible rows and their links from the model before rendering.

`FlowWaterfall` from `@tangle-network/charts/react` is the shared live trace inspector: an agent timeline (one row per agent, elbow handoffs, hatched waiting) and a virtualized span waterfall over one clock. It owns hierarchy layout, folding, search, playback, zoom, span cards and running-span growth. Producers own identity, `parentId`, explicit `status` and observed totals. Import `@tangle-network/charts/react/flow-waterfall.css`; its `fw-*` classes and six-field summary support hosts without a Tailwind build. Every color, radius and shadow in it is a Brand role (text, card, hairline, well, chart grid, status inks, the categorical tones for agents), so the host loads `@tangle-network/brand` `tokens.css` (or `legacy-light.css`) and sets its theme; the stylesheet has no color of its own. The React-free root exports the `FlowSpan` and `FlowTrace` types.

`FlowWaterfall` accepts optional `graph` and `latestEvents` React nodes. Supplying `graph` adds Graph to its existing Agents/Steps view control, including `defaultView="graph"`. The trace clock and controlled selection survive switches. Pass `graphPlayback` when the host uses `position` and `onTimeChange` to reconstruct the graph at each instant. The same clock, speed and scrubber remain available. Static graphs have no playback controls by default. While it plays, a hub graph holds each call lit for about a second of the reader's time, whatever the speed. Give messages between agents the call kind `message`: they go one way and never return as an answer. `latestEvents` stays mounted across views. With `startedAt` (epoch ms of trace time 0) the axis adds a row of ticks on the reader's clock (one per minute) under its relative ticks.

When `onSelect` opens your own agent reader, pass `externalAgentReader` to both `FlowWaterfall` and `AgentGraph`. Pointer and keyboard activation can reopen the same agent immediately. The waterfall keeps hover previews and preserves your zoom while you inspect a span.

Five figures cover the decisions a benchmark reader makes:

| Figure | Question |
|---|---|
| `rankedRates` | Which setup solves most, and how uncertain is each rate? |
| `costFrontier` | Which setup gives the most solves per dollar? |
| `comparisonIntervals` | Is each step in the order real? |
| `taskMatrix` | Where does each setup succeed and fail? |
| `breakdown` | Why do attempts fail? |

Operational timings also have three static figures: `heatmap` for complete recorded matrices with producer supplied pass, breach and no-data states; `latencyRange` for p50 dots, p95 bars, a supplied SLO and a minimum observation count; and `phaseWaterfall` for ordered, disjoint phase durations with unaccounted wall time shown explicitly. They return the same `Figure | Refusal` contract.

```ts
import { heatmap, latencyRange, phaseWaterfall } from "@tangle-network/charts";

heatmap(paths, harnesses.map(h => ({
  id: h.id, label: h.label,
  cells: paths.map(p => ({ status: h[p.id].status === "blocked" ? "no-data" : h[p.id].status,
    value: h[p.id].p95Ms === null ? null : h[p.id].p95Ms / 1000 })),
})), { measure: "p95 latency", unit: "s", statusRule: "5 s SLO" });

latencyRange([{ id: "pi", label: "pi", p50Ms: 3572, p95Ms: 4102, n: 9 }],
  { measure: "cold create", sloMs: 5000, minN: 5 });

phaseWaterfall([{ id: "route", label: "Route", ms: 5 }, { id: "restore", label: "Restore", ms: 9500 }],
  { measure: "create", totalMs: 30398 });
```

`latencyRange` draws one row per measure: a p50 dot, a p95 diamond, each with its recorded 95% confidence band (`p50Band`, `p95Band`), both numbers and n on the row, and every other fact on hover. `metricBars` draws recorded scores as columns; identities put a model and harness mark under each. Render either with `renderFigure(figure, n, { presentation: "panel" })` and a measured `width` to fill a dashboard cell.

The producer maps its own blocked or absent states to `no-data`; Charts never assigns a status from a value. `latencyRange` refuses any row below `minN`; when the producer omits those rows, pass their reasons in `excluded` so the note names them. `phaseWaterfall` refuses phases whose sum exceeds the reported total because overlapping spans cannot be drawn as a cumulative waterfall. Its input order is retained, including zero-duration phases. The producer marks known unaccounted leaves with `kind: "unaccounted"`; Charts also marks any difference between their sum and `totalMs`.

Charts owns presentation and interaction; producers own interpretation and status. The library never derives failure or running state from metadata values.
Ranks, intervals, frontier membership, estimate labels and pass counts come from the producer: a board record, a VerticalBench report or an agent-eval lens.
A figure function returns a `Refusal` in place of a figure it cannot draw honestly, for example a bar over too few units, an interval that names no method, or a frontier the producer did not compute.

The producer's `estimate` controls rate marks: `descriptive` draws a rate bar and may show a named Wilson score interval when that estimate meets the producer's unit threshold.
Task-clustered bootstrap intervals require a `bootstrap` estimate.
Intervals without support are marked as not drawn in the data table and note.
Cost-per-pass figures print `unknown` for missing, zero, or unproven cost; zero passes print `no pass`.
A matrix preserves an observed zero cost as $0 and omits a null cost.
Rank numbers require every row to carry both a rank and a `bootstrap` estimate.
For an unranked descriptive report, `rankedRates` accepts `order: "input"` to retain the producer's row order and make no ranking claim.
The default keeps supported ranks or sorts unranked rows by observed rate.
Malformed rates, intervals, matrix counts, and breakdown counts return a refusal instead of a misleading mark.
Unmeasured and flagged matrix attempts keep distinct marks and table counts, even without tier grades.
An interval whisker is omitted when its bounds exclude the row's rate.

The static root has no runtime dependencies and uses no DOM, so it runs in a Worker, a build step or a browser. The separate opt-in `@tangle-network/charts/react` entrypoint requires React; it is never re-exported by the root.

`AgentGraph` lives at `@tangle-network/charts/react/agent-graph`, with its stylesheet at `@tangle-network/charts/react/agent-graph.css`. It draws agent trees and tool-call hubs, keeps controlled selection across live updates, and pages the attention list on phones. Install the optional `react-dom`, `@xyflow/react` and `elkjs` peers when using the topology entry. The host loads Brand tokens and its theme, as for `FlowWaterfall`. Hosts supply identity through `renderAgentMark`, `renderToolMark` and `renderEventIcon`; Charts owns geometry, cards, metrics, activity and interaction. Sandbox UI supplies its model/provider marks around this same renderer. Shared formatting, state, motion and lazy-boundary helpers are available from `@tangle-network/charts/react/agent-graph/presentation` for that composition. The ordinary React entry and static root keep their existing dependency boundaries.

Pass each agent’s `events` oldest first with stable IDs and epoch milliseconds in `at`. A live update lights only the reporting card. The first snapshot, repeated snapshots and older observations are silent. When several observations arrive in one paint they share a light. A later `lastActivityAt` can signal activity outside a bounded tail. For replay, pass `live={false}` with the playhead in `now` and only the events known at that time. The light follows forward crossings, stays still on rewind and respects reduced motion. Hover or focus a card for the recorded event and time. Activation still goes to `onSelect`.

Use the optional `renderAgentSeat(agent)` to show a compact harness and model with their marks. It shares the identity line in the tree and grid, and appears in agent details. Keep the visible names and omit interactive elements. Omit the renderer or return `null` for plain text. The running count highlights open sessions at the graph's current time. A session can be both running and quiet.

## Use

```ts
import { isRefusal, rankedRates, renderFigure, renderNotes, renderRefusals } from "@tangle-network/charts";
import "@tangle-network/charts/figure.css";

const fig = rankedRates(rows, { measure: "solve rate", passTier: "B" });
const html = isRefusal(fig) ? renderRefusals([fig]) : renderFigure(fig, 1) + renderNotes([fig]);
```

Each figure returns:

- `finding`, `lede` and `read`: sentences generated from the input. No function accepts heading text.
- `svg.wide` (720 px) and `svg.narrow` (358 px, or `null` when the table is the phone view).
- `table`: an HTML table with every number the plot shows.
- `note`: the method, the n and every exclusion, rendered by `renderNotes`.

The producer may attach provenance to a returned figure; every presentation (report, chart, plot, panel and `FigureView`) prints what is present and omits the rest:

- `status`: `"measured"`, `"captured"` (copied from a record) or `"illustrative"` (not data; its tag is dashed).
- `period` and `unit`: when the values were observed and what the marks count. With `status` they form the scope line above the plot.
- `sources`: `{ label, href }[]`, the links that end the caption, such as the run record and `#note-1`. An `href` is http(s), root-relative or a fragment; anything else is refused.

```ts
const html = renderFigure({ ...fig, status: "measured", period: "1–7 Nov 2026", unit: "solve rate", sources: [{ label: "Board record", href: "https://example.com/board.json" }, { label: "Method", href: "#note-1" }] }, 1);
```

### Comparing two assignments

Use `FlowComparison` when each item has one source and one destination. Both columns use the same count scale. Groups stay in the supplied order, including empty groups. Supply a separate source for arrivals. Give links their meaning in the host's caption and use an adjacent table when item identities matter.

```tsx
import { FlowComparison } from '@tangle-network/charts/react'
import '@tangle-network/charts/react/live.css'

const groups = [{ id: 'a', label: 'Ada' }, { id: 'b', label: 'Ben' }];
<FlowComparison label="Gifts before and after the seventh arrival"
  sources={[...groups, { id: 'in', label: 'New' }]}
  destinations={groups}
  links={[
    { from: 'a', to: 'b', count: 3 },
    { from: 'b', to: 'b', count: 3, tone: 'muted' },
    { from: 'in', to: 'a', count: 1, tone: 'positive' },
  ]} />
```

Use short group labels and nonnegative integer counts. Duplicate group IDs in a column, missing endpoints and invalid counts produce a visible error so a partial diagram cannot stand in for the data. The accessible name includes every nonempty link and count.

## Colour

Marks carry classes, and `figure.css` maps them to the `--chart-*` tokens in `@tangle-network/brand` tokens.css.
A render contains no colour value, so it follows the page theme.
A document without brand tokens (a PDF, a sandboxed iframe) embeds `chartTokensCss` and `figureCss` in a `<style>` element.
`chartTokensCss` is light by default, dark under `prefers-color-scheme: dark` or `data-theme="dark"`, and light in print.

One accent marks the measure a reader decides on.
One muted grey marks everything secondary.
An indigo ramp marks App Grade tiers C, B, A and S; F is an outline.
Identity is carried by direct labels, never by hue.

## Develop

Local Beelink gate (set `TOUCHED_INTEGRATION_TEST` to the touched integration test file; the gate installs with npm ci from package-lock.json): `beelink-gate auto https://github.com/tangle-network/charts.git "$(git rev-parse HEAD)" -- sh -c 'npm run typecheck && npm exec -- vitest run "$1"' _ "${TOUCHED_INTEGRATION_TEST:?set touched integration test path}"`.

```sh
npm ci
npm run gen:css       # after editing src/figure.css or Brand tokens
npm run typecheck
npm test
npm run build         # fails when src/css.generated.ts is stale
```

## Release

Versions publish from this repository's release workflow through npm trusted publishing. Merge the verified change, then push a `vX.Y.Z` tag matching `package.json`; the workflow runs frozen install, typecheck, tests, build, and `npm publish --provenance`.

### Compare benchmark configurations

Use `BenchmarkComparison` from `@tangle-network/charts/react` with Brand tokens and `@tangle-network/charts/figure.css`. Each checkbox filters both plots. The cost view uses a single point per configuration, so it retains the same marker, confidence whiskers and keyboard inspection without joining configurations. Set `readOnly` for static reports. Both figures include a data table.

```tsx
import { BenchmarkComparison, type BenchmarkRow } from "@tangle-network/charts/react"
import "@tangle-network/charts/figure.css"

function Progress({ rows }: { rows: BenchmarkRow[] }) {
  return <BenchmarkComparison rows={rows}
    x={{ label: "Day", domain: [1, 90] }}
    y={{ label: "Score", unit: "points", domain: [0, 100] }}
    costDomain={[0, 8]} sampleUnit="runs" />
}
```

Supply a stable `id`, a `label`, ordered `points` in the existing `TimePoint` format, a separate `result` and sample count `n` for each configuration. Use null for a missing result or unknown count. A null trajectory value breaks the line. Point observations and intervals belong to that point. The optional row `interval` describes only the reported result and needs its recorded method and level.

Give the plots fixed domains across filters. Omit `costDomain` to skip the second plot. Supply `costPerRunUsd` and `costBasis` per row. Only recorded results paired with a known cost and a basis of `receipts` or `estimated` appear on the cost plot. Estimated amounts are labelled. Missing costs stay visible in the legend when comparing costs. The component does not compute ranks, averages, prices or confidence intervals.

### Compare gains and losses

For a categorical comparison, import `HBars` from `@tangle-network/charts/react` and load `@tangle-network/charts/react/live.css`. Pass `signedDomain` to align every bar on the same zero. Negative values extend to the left. When showing a few rows, compute the bounds from the full result so the scale stays the same when someone opens the rest.

```tsx
const values = rows.map(row => row.value)
const bounds = [Math.min(0, ...values), Math.max(0, ...values)] as const
return <HBars rows={rows} signedDomain={bounds} limit={5} />
```

The bounds must be finite and include zero and every measurement. Otherwise the chart shows the values alone. A reference outside the bounds keeps its label. Small readings retain their values even when their bars are narrower than a pixel. Use a row's `valueLabel` to preserve the precision of the original text. With no `signedDomain`, the existing `max` and compact formatting still apply.

### Chart-first vertical rates

`rankedRates(rows, { measure: 'pass rate', orientation: 'vertical', order: 'input', identities })` draws vertical bars on a full 0–100% axis.
`order: 'input'` keeps unranked producer order; omit it to keep the existing ordering behavior.
Optional `identities` maps setup IDs to `model` and `harness` marks, each with an explicit `{ label, src }`.
Images must use same-origin absolute paths or HTTPS URLs; the library never infers a provider from a model name.
Hover or focus a column to read its actual count, eligible interval, known cost and run time.
Zero has no positive bar, and ineligible estimates keep their count without a bar.

Use `renderFigure(figure, noteNumber, { presentation: 'chart' })` for a chart-first surface.
The plot fills its container; data, reading instructions and method stay in a closed disclosure.
The default report presentation, underlying table and note links remain available.
Many columns keep a readable minimum width and scroll horizontally.

### Recorded scalar values and histories

`metricBars` draws continuous scores or counts on an explicit zero-based axis.
It preserves input order and draws no rank.
A known zero has no positive bar; a null value prints `not measured`.
Observation counts use the caller's explicit unit.

```ts
import { isRefusal, metricBars, renderFigure, renderRefusals } from "@tangle-network/charts";

const figure = metricBars([
  { id: "a", label: "Setup A", value: 0, observations: { count: 13, label: "tasks" } },
  { id: "b", label: "Setup B", value: null, observations: { count: 0, label: "tasks" } },
], { measure: "mean composite score", unit: "score", domain: [0, 1] });
const html = isRefusal(figure) ? renderRefusals([figure]) : renderFigure(figure, 1, { presentation: "chart" });
```

`timeSeries` draws recorded scalar values at finite positions in order; equal positions, such as two runs recorded at one time, share a place and are never shifted.
The caller includes every configured position, with null for a missing observation.
Null breaks the line; the library never interpolates a missing value.
`secondary: true` de-emphasises a series beside a primary in the same `colorIndex`, such as a max beside its p50.
`crosshair: true` draws a vertical rule at the point whose tip shows. `selectable: true` gives valued points button semantics for host-owned click and Enter/Space actions; `data-point` numbers valued points across rows in input order. React `FigureView` accepts `onPointSelect(index)` to open producer-owned details; it shares nearest-mark hover/click selection when hit areas overlap, with Enter/Space for focused marks.
A host with its own pointer rule, such as nearest point within 48 px, sets `data-near` on that `[data-point]` group to show its tip, and sets `pointer-events: none` on `.tgc-series-observation` so hover does not show a second one; keyboard focus still shows each tip.

```ts
import { isRefusal, renderFigure, renderRefusals, timeSeries } from "@tangle-network/charts";

const figure = timeSeries([{ id: "a", label: "Setup A", points: [
  { x: 1, y: 0, observations: { count: 13, label: "tasks" } },
  { x: 2, y: null, observations: { count: 0, label: "tasks" } },
  { x: 3, y: 0.5, observations: { count: 5, label: "tasks" } },
] }], { x: { label: "shot", domain: [1, 3] }, y: { label: "mean composite score", unit: "score", domain: [0, 1] } });
const html = isRefusal(figure) ? renderRefusals([figure]) : renderFigure(figure, 1, { presentation: "chart" });
```

Both examples show behavior controls, not benchmark results.
Both functions refuse out-of-domain values, invalid intervals and measured values with zero observations.
Intervals arrive with their recorded bounds, confidence level and method; neither function computes them.
Optional annotations carry independent recorded facts, such as all checks passing.
Hover or focus a mark for its value, observation count, interval and annotation.
The data table retains missing positions and full labels.

### Run events, lanes, parts of a whole and small multiples

A run page draws recorded events, never inferred ones. Every addition below has a static form (`Figure | Refusal`, no DOM) and a React form, takes its colours from Brand tokens through `var()`, and hatches missing data instead of drawing zero.

| Need | Static | React |
|---|---|---|
| Vertical events (first pass, deadline, died, release, steer, ruling, wake) and shaded spans (after pass, idle, no data, blocked) | `timeSeries(rows, { ..., marks, bands })` | `<Lines marks bands>` |
| Lanes of spans with marks; an open span runs to `now` | `timeline(lanes, { measure, now, marks })` | `<Gantt lanes now marks>` |
| An agent tree over time: lanes under their parents, attempt ticks with ok and failed counts, walls across every lane, folding by subtree | `timeline(lanes, { measure, start, now, marks, bands, collapsed })` | `<TimelineView lanes options defaultCollapsed>` |
| Part of a whole with untraced time hatched | `phaseWaterfall` (unaccounted leaves and the remainder are hatched) | `<Meter total segments>` |
| One panel per arm on shared axes, with no-data panels and early ends | `smallMultiples(panels, { x, y, shared })` | `<FigureView figure>` |
| Series that stay distinct without colour | later series add a dash and a marker shape | `series[].dash`, `series[].marker` |

```ts
type ChartMark = { at: number; label: string; kind: "pass" | "deadline" | "died" | "event" | "release" | "steer" | "ruling" | "wake";
  verdict?: "pass" | "fail" | "unknown"; source?: string; lane?: string };
type ChartBand = { from: number; to: number; label: string; kind: "after-pass" | "idle" | "missing" | "blocked" };
type TimelineLane = { id: string; label: string; spans: Array<{ start: number; end: number | null; state: string; note?: string }>;
  parent?: string; depth?: number; ticks?: TimelineTick[]; detail?: string[] };
type TimelineTick = { at: number; outcome: "ok" | "quota" | "lost" | "rate-limit" | "oom" | "refused" | "aborted" | "other"; note?: string };
type MultiplePanel = { id: string; label: string; unit?: string; domain?: [number, number]; points?: TimePoint[];
  missing?: { why: string; detail?: string }; end?: { at: number; kind: ChartMark["kind"]; label?: string }; marks?: ChartMark[] };
type MeterSegment = { label: string; value: number | null; color?: string; kind?: "measured" | "untraced"; pattern?: "hatched" };
```

Mark kinds differ by stroke as well as colour: pass is solid, deadline dashed, died ends in a cross, and other events are dotted.
A release carries a diamond head, a steer a triangle, a ruling a square and a wake a circle; releases, steers and wakes stop at the plot's edge so frequent events never wall off the data, and a ruling crosses it.
A recorded `verdict` colours a mark (pass and fail take the status tones, unknown the muted tone), and a `source`, such as the operator or the keeper, follows its label.
Mark labels take up to three rows above the data, placed by measured width so none overlap; marks of one kind and verdict at one place share a rule and a label (`rc17 (+18)`), and a label with no room is left to the hover and the table.
A `blocked` band is a system-wide wall, such as a quota window: a breach wash across every lane under a solid top edge.
Marks and bands appear in the figure's table (`Recorded events by …`) and, for React, in a text list under the plot.
`timeSeries` and `smallMultiples` refuse marks or bands outside the x domain, and `timeline` names them at its edge instead (below); React components throw `RangeError` for marks or bands they cannot place, as `StackedBarChart` does.
Axis labels never overlap at 720 or 358 px: `timeSeries` labels recorded positions spread evenly across the plot, and `timeline` uses the smallest clock step (1 min to 7 days) whose labels fit, naming the date at midnight.

`timeline` refuses an open span without `now`, a span, tick or `now` outside a supplied `start`/`end` window and reversed times. States named in `hatch` (default `missing`, `untraced`) are hatched; states in `muted` (default `idle`) use the muted tone.
The window defaults to the extent of the data (spans, ticks and `now`), so a run that ended early is not drawn out to its deadline: a mark past the window, such as the deadline, is named at the edge it falls past with its distance (`Deadline +21.9 h →`), listed in the note, and not drawn; bands are clipped to the window.
Pass `start` (the run's start) to show time before the first span.

Lanes form a tree through `parent`: each lane is drawn under its parent with a connector, siblings and roots keep their input order, and `depth` defaults to the parent's depth plus one. A stated depth that disagrees with the parent, a parent that is not a lane and a parent chain that loops are refused.
`ticks` are recorded attempts, such as driver turns, at the time each ended: ok ticks rise above the bar and failed ticks drop below it in their outcome's colour from the shared outcome palette (below), and the lane ends with its counts, `21✓ 250✗`. A lane without `ticks` shows no counts; an empty `ticks` shows `0✓ 0✗`. Ticks of one outcome within 2 px are drawn as one, with the count and the commonest `note` in its hover. An unknown outcome is refused.
A mark with a `lane` is drawn on that lane only (a steer to one agent, a wake of the root) instead of across every lane; a lane that is not in the figure is refused.
`detail` is the caller's facts about a lane (profile, model, status, attempts, cost, top error), one hover line each on the lane's label and every span, and a column of the lanes table.
`collapsed` folds the named lanes' subtrees: descendants are hidden, the label gains `+N`, and the folded lane's ticks and counts total its subtree. Passing `collapsed`, even empty, makes each parent lane's label a fold toggle (`data-toggle`, a button with `aria-expanded`); `TimelineView` keeps the fold state and wires the toggles to a click, Enter or Space, returning focus to the toggle.
`Gantt` keeps its single-span `rows` input and producer lane order; `lanes` uses the same prepared plot as `timeline`. The React adapter owns selection, focus and bounded row visibility; report tables are generated only for reports. The live stylesheet includes the shared figure rules.

`Meter` with `segments` draws each recorded part of `total`; the remainder no segment accounts for is hatched and labelled `untraced` (rename it with `untraced`). A null segment is listed as `not recorded` and takes no width; a missing total hatches the whole track. Parts that sum past the total throw. Recorded zero remains zero; an unknown total is never inferred from the parts.

`scaleMax` is a finite positive comparative axis maximum, at least `total`: `<Meter total={4} scaleMax={10} segments={[{label: "Work", value: 3}, {label: "Idle", value: 1, pattern: "hatched"}]} compact />` fills 40% of the track with no untraced remainder. The unused comparative scale stays plain; percentages still refer to the recorded total. `pattern: "hatched"` textures a measured segment without changing its meaning to untraced. `compact` puts the track and formatted total (or used value) on one row; `text` overrides that visible count. Hover or keyboard focus opens the shared top-layer readout above clipped or transformed rows, with the full recorded summary and segment values, including unknowns; Escape dismisses it. Default used/total, segmented keys and step layouts retain their existing presentation. Only the compact readout is a tab stop.

`smallMultiples` draws one panel per arm. A `missing` panel is hatched and reads `no data: <why>`; an `end` stops the line at a mark of its kind. It refuses mixed units, values outside the shared domain, points after an end and a missing panel that also carries data. `shared: "x"` keeps one x domain and requires each panel's own y `domain`. The lede counts `n of m <noun>s have data`.

`TimelineView` is `FigureView` around `timeline(lanes, { ...options, collapsed })`; `defaultCollapsed` names the lanes folded on first render.

`FigureView` embeds any static `Figure | Refusal` in React: the wide render in containers of 720 px or more, the phone render (or the table, when a figure has none) below that, and the data, reading and method in a closed disclosure. A refusal renders as its sentence. Import `figure.css` for its styles.

`node scripts/capture-run-page.mjs [dir]` (after `npm run build`) captures each addition at 1440 px light and 390 px dark; the reviewed images are `docs/screenshots/run-page-*.png`.

`Lines` accepts named `ticks: [{value, label}]` and per-series `interpolation: "step"`. A dot series may provide `label(t, index)`, `href(t, index)` and `highlight(t, index)` for distinct, keyboard-accessible observations (including equal timestamps). New points use Brand arrival motion; reduced motion stays still. Producers own release identity and best selection. `strip: {label, series?, points: [{at, id, label, href?}]}` places unscored observations below the numeric plot. Use the same series name and point id when an observation gains a score to retain keyboard focus; missing values never occupy zero.

### Release checks: the climb and the bar

A play's page asks how close its releases are to the check and to the goal's bar. `timeSeries` and `smallMultiples` draw it from the producer's recorded rows; Charts decides no verdict, comparability or checker.

```ts
const climb = timeSeries(rows, {
  x: { label: "release", domain: [-0.5, 16.5], categories: tags.map((tag, at) => ({ at, label: tag })) },
  y: { label: "check progress", unit: "", domain: [-0.05, 1.06], strip: "no score",
    ticks: [...stages.map((label, i) => ({ at: i / stages.length, label })), { at: 1, label: "SOLVED" }] },
  bands: [{ from: 0, to: 16, label: "18b · 5 published, 7 withheld", kind: "group" }],
  marks: [{ at: 9.5, label: "10.5 h", kind: "event", source: "gap" }, { at: 13.47, label: "v4 · operator amendment 20:52Z", kind: "ruling" }],
  markers: { circle: "check", diamond: "gate" },
});
// rows: one per checker (and run), `colorIndex` 0 for the current checker; points such as
// { x: 13, y: 1, verdict: "pass", glyph: "check", marker: "circle", count: 3, firstAt, lastAt, annotation: line }
// { x: 15, y: null, verdict: "unknown", marker: "diamond", label: "6/15", count: 12 }   → the strip, never a height
```

| Field | Drawn as |
|---|---|
| `verdict` | `pass` filled, `fail` outlined, `unknown` dashed; with `y: null`, a square in the strip under the plot (hatched when unknown) |
| `count`, `firstAt`, `lastAt` | `×n` beside the mark; first and last times in the hover and the table |
| `comparable` | `false` outlined with `*`, `null` outlined with `?` |
| `glyph` | `✓` (`check`) or `✕` (`cross`), the only marks in the status tones |
| `marker`, `label` | the mark's shape, named by the figure's `markers`; a short direct label such as `9/15` |
| `y.scale`, `y.targets`, `y.ticks` | log10 y; target bands (dashed when `stretch`); caller-named gridlines |
| `x.categories` | an ordinal axis of weighted columns; points sharing a column are spread across it |
| `colorIndex` (row) | the checker palette, 0 current; dashes follow the index |

The bar panels share the climb's columns: `smallMultiples(panels, { shared: "x", x: { label, domain, categories }, columns: 2, connect: false, markers })`, each panel with its own `unit`, `format`, `scale: "log"`, `domain` and `targets`. `docs/fixtures/magnetar-play.json` holds the Magnetar play's real 17c, 18b and 19b rows in these shapes (`docs/fixtures/export-magnetar-play.mjs` exports them on the Lab host), and `src/run-page-figures.test.ts` draws them.

Attempt outcomes, checkers and run endings have one palette in every view. Green, red and amber are status colours and mean one thing everywhere: an `ok` attempt and a solved run are green, a run that died is red, a stalled run and a rate-limited attempt are amber. `OUTCOME_ORDER` is the stack order (ok, quota, lost, rate-limit, oom, refused, aborted, other; an open attempt is hatched, never an outcome); `OUTCOME_COLORS[outcome]`, `checkerColor(index)` and `ENDING_COLORS[ending]` return the `var(--chart-outcome-*)`, `var(--chart-checker-*)` and `var(--chart-ending-*)` tokens `figure.css` defines as `light-dark()` pairs, so they follow the page's `color-scheme`. Aborted and other are two distinct greys and always carry a label. Checker hues (blue for the current checker, then magenta, cyan and violet) avoid the status colours, so a checker's colour never reads as a verdict; a failing verdict without a value is a neutral ring in the strip. `ENDING_ORDER` is solved, not solved, died, stalled, cancelled, live, never started. `node scripts/palette-check.mjs <dataviz validate_palette.js>` checks both palettes, adjacent pairs in order, on the light surface and on #161616.

| Play page figure | 1440 light | 390 dark |
|---|---|---|
| Climb | ![climb](docs/screenshots/run-page-play-climb-1440-light.png) | ![climb phone](docs/screenshots/run-page-play-climb-390-dark.png) |
| Against the bar | ![bar](docs/screenshots/run-page-play-bar-1440-light.png) | ![bar phone](docs/screenshots/run-page-play-bar-390-dark.png) |

### Plots without visible report controls

Use `renderFigure(figure, noteNumber, { presentation: "plot" })` to show the responsive plot alone.
The complete data table remains available to assistive technology.
This presentation has no visible finding, method text, disclosure or table control.
Vertical plot axes use larger tick labels.
The existing report and chart presentations keep their output and paper behavior.

Plot presentation uses labels of at least 14px and numeric axes of 15px.
Dedicated phone SVGs retain their intended width inside a keyboard-accessible scroll region.
Wide plots reserve side gutters so enlarged labels remain visible.
These typography rules do not apply to report or chart presentation.

### Figures for slides: size, palette and the deck presentation

Every static figure draws at a target box. Pass `width`, `height` and a text floor:

```ts
const figure = rankedRates(rows, { measure: "solve rate", width: 1600, height: 900, text: { min: 18 } });
```

The figure is laid out in logical units whose scale is the text floor divided by the smallest text the figure sets, so labels wrap, rows space and marks grow against `width / scale`; the root `<svg>` is `width` px wide with a `viewBox` of the logical size and carries `data-text-scale`. Every sized figure keeps an 8 px clear margin inside the SVG, so no glyph sits against its edge. Layout is never rescaled by CSS, so no label can overflow its column. A figure whose content needs more width or height at the floor is refused with the size it needs (`Figure size: the figure needs 1180 px of height at 18 px text, and 900 px was given.`), never clipped or shrunk below the floor. `height` is a maximum: a shorter figure is returned at its natural height, read from `figure.svg.size` (`{ width, height }`) so the slide layout can centre or align it, and a figure whose plot can grow (`timeSeries`, and `slope`, `histogram` and `scatter`) uses the spare height. A sized figure has no phone render (`svg.narrow` is null). Without `text` or `height`, a figure keeps its default render; `width` alone sets the wide render's width as before. A `width` below 300 px is refused with both numbers (`Figure size: width 273 px is below the 300 px minimum.`), never drawn at 720 px and scaled down into a narrower cell.

`palette(colours)` turns a plain object of hex roles (`ink`, `inkMuted`, `grid`, `rule`, `canvas`, `shade`, `accent`, a `series` list, a `sequential` ramp, `diverging` neg/mid/pos, `pass`, `breach`, optional `muted` and `fonts`) into the `--chart-*` declarations as one string, and throws on a missing role or a non-hex value. Charts knows no brand-profile schema: a deck engine maps its profile to this object.

`renderFigure(figure, 1, { presentation: "deck", palette: palette(colours), scope: "slide-4-fig" })` returns one `<style>` holding every mark rule scoped to that SVG, then the bare SVG (`role="img"`, labelled by the finding and lede). It has no heading, table or disclosure. Give each figure on a page a distinct `scope` (default: the figure id). `figureFootnote(figure)` returns `{ method, n, exclusions, sources, text }` for the slide's footer line. Embed the fonts yourself; `palette({ fonts })` names the stacks.

### Estimates against a bar, and an ordered sequence

`forestRows(rows, { measure, unit, bar?, lowerIsBetter?, domain?, excluded? })` draws measured estimates on one axis: a dot, its recorded 95% interval and, when a bar is registered, whether the estimate meets it. Rows are `{ id, label, value, interval?, n?, facts? }`. `%`, `x`, `ms`, `usd` and `tokens` have their own format; any other unit follows its number. The estimate alone decides "meets" or "misses", and the lede names every row whose interval crosses the bar. A row without an interval draws its point and says so. Percentages use 0 to 100, every other axis includes zero, and `domain` sets it otherwise. Where long numbers would squeeze the plot, columns give way, n first and the estimate last, and stay in the table. It refuses an interval that does not hold its estimate and an axis that would cut a value.

```ts
forestRows([
  { id: "rescue", label: "Rescue field", value: 80.57, interval: [79.57, 81.29], n: 30 },
  { id: "aggregate", label: "Private aggregate", value: 12.6, interval: [8.4, 16.76], n: 30 },
], { measure: "cut in full proving time", unit: "%", bar: 20 });
```

`sequenceRing(values, { alphabet, name })` draws an ordered sequence of small whole numbers, such as a checked code word, clockwise from the top with one track per symbol, its length in the middle and the count of every symbol beside it. Zero takes a dashed track between the others. The table holds the counts as text. It refuses an empty sequence and any entry outside the alphabet. An alphabet has at most 12 symbols.

### Figures that explain a change: slope, dumbbells, histogram, dot strip, scatter and stage shares

Each takes the size options above and returns a `Refusal` instead of a figure it cannot draw honestly.

- `slope(rows, { measure, unit, domain, labels?, highlight? })`: rows `{ id, label, before, after }` on one shared axis with a mean tick per side. The producer names the highlighted rows; the library decides no status. A missing endpoint, a row unit that differs from the figure's, or a value outside the domain is refused.
- `dumbbells(rows, { measure })`: rows `{ id, label, before, after, domain, unit, instrument, at?, tags? }`, one axis per row, so nothing is comparable across rows. A row without an `instrument`, a unit, both endpoints, or an endpoint inside its own domain is refused.
- `histogram(rows, { measure, unit, domain, bins, markers? })`: rows carry raw `values` or pre-binned `counts`. Rows share bins and one count scale. Values outside the domain, counts that do not match the bins, an empty row and markers off the axis are refused.
- `dotStrip(rows, { states?, noun? })`: rows `{ id, label, calls: ("pass" | "fail" | "unknown")[] }`, one mark per call in call order (circle, diamond, open ring) with the counts spelled out at the row's end, or over the marks in a narrow cell; there is no legend. An unknown call is never counted as pass or fail.
- `scatter(points, { x, y, diagonal? })`: axes `{ label, unit, scale: "linear" | "log", domain }`. Points are named at the mark, or numbered with a table column when there is no room. Log axes need positive domains and values; a diagonal needs one unit on both axes.
- `phaseWaterfall(phases, { highlight, highlightLabel })` marks a subset of phases (for example the part of the wait that is yours) in the accent, mutes the rest, and adds a share row against the whole.

Run `npm run build && node scripts/deck-proof.mjs out && node scripts/deck-proof-shots.mjs out out/png` to render every figure at 1600 x 900.

### Post hero art

`renderHero(hero, { id })` returns the band of art that sits under a post's title, drawn from numbers the post states, so a reader can name the post's idea from the art alone.

```ts
import { renderHero } from "@tangle-network/charts";

const svg = renderHero(
  { motif: "floor", alt: "Six measured runs stand on a floor at the smallest; four requested budgets fall short of it.", values: [31211, 32296, 47365, 47965, 48253, 62616], below: [2000, 8000, 12000, 20000] },
  { id: "hero-budget-floor" },
);
```

| Motif | Input | Draws |
|---|---|---|
| `floor` | `values` (1-12), optional `below` (0-8, each under the floor) | Measured bars on a floor at the smallest value, then the `below` bars that fall short of it, each refused at the floor. A floor under a tenth of the largest value is refused, since it cannot be seen |
| `lanes` | `inputs` (2-24), `outputs` (1-6, fewer than inputs) | Request lanes weaving into a few providers |
| `trace` | `steps`: `pass`, `retry` or `stop` (2-10; `stop` only last) | A run with a check after each step; a failed check (`retry`) is amber and loops back once; `stop` halts the run |

The band is 1200 x 400 with its subject in the central 700 x 300, cropped with `xMidYMid slice`: a box from 7:4 to 4:1 (width to height) shows all of it, such as 390 x 220 on a phone and up to 1600 x 400 on a desktop.
`{ frame: "og", mark }` draws the same art as a 1200 x 630 social card, with mark markup (such as Brand's knot, about 56 px tall) at (56, 526). The mark is inserted as is, not sanitized, so pass only markup you wrote. Rasterize the card at build time.
The `alt` becomes the SVG's title, so write what the art shows. Nothing moves, so reduced motion needs nothing.
A hero ships only when blind readers shown the art alone match it to its post's title in at least 15 of 16 trials and name the post's idea in free text in at least 3 of 4.

## Optional React renderers

```tsx
import { useState } from "react";
import { Sparkline, StackedBarChart } from "@tangle-network/charts/react";

export function RecordedUnits() {
  const [selectedBucketId, onSelectionChange] = useState<string | null>(null);
  return <>
    <Sparkline label="Completion delta" values={[-2, 0, null, 3]} format={String} />
    <StackedBarChart
      label="Recorded units"
      series={[{ id: "a", label: "Series A", color: "var(--chart-accent)" }]}
      buckets={[
        { id: "first", label: "First window", total: 3, segments: [{ seriesId: "a", value: 3 }] },
        { id: "missing", label: "Second window", total: null, segments: [{ seriesId: "a", value: null }] },
      ]}
      maxValue={10}
      formatValue={(value) => `${value} units`}
      selectedBucketId={selectedBucketId}
      onSelectionChange={onSelectionChange}
    />
  </>;
}
```

Install React 18 or 19 in the consuming app. It is an **optional peer** so static-only consumers need neither React nor its types. The build bundles canonical `statusMeta` and `RunStatusIcon` from `@tangle-network/ui/run`; consumers need no UI-package runtime dependency. The renderers need no generated stylesheet; `figure.css` remains exclusively the unchanged static-figure stylesheet. Supply application font/color styles and readable series colors. Apps with server/client component boundaries mark their interactive wrapper as a client component.

**Different scales, on purpose.** `Sparkline` ports Agent App's observed-extent scale; it does not implicitly include zero. Equal readings sit at mid-height, a single reading is a point, null/nonfinite samples retain their sample index and break the line, and finite negative readings are supported. Width/height props control its viewBox. Its accessible name describes the count, gaps, range and direction; the SVG description contains each sample's formatted value. It is not animated and has no selection interaction. The default `en-US` formatter retains Agent App's two-decimal behavior; pass `format={String}` or a domain-specific formatter when exact precision is important.

`StackedBarChart` always uses the caller's **explicit `[0, maxValue]` domain**. It accepts already-grouped buckets with unique IDs, labels, supplied totals and ordered segments referencing declared series IDs. It never fetches, sorts, groups, calculates billed amounts, chooses a currency, maps products/categories, or invents a maximum. Input bucket order is the sample axis, not an inferred date axis; supply every intended bucket, including gaps. Omitted segments are not synthesized as zero.

A null/nonfinite total or segment makes the whole stack a gap rather than a misleading complete bar. The known values remain in the readout and data table. Zero remains measured zero and draws no positive segment. As in the handoff, positive subpixel segments have a one-pixel visual minimum; their reported values and the total are not changed. Negative or out-of-domain finite values, duplicate/unknown identities, and inconsistent complete totals throw `RangeError` rather than clamp or silently aggregate. Nonnegative stacks do not model credits or diverging signed stacks. The existing static `Refusal` API is unchanged; it is not repurposed as React component state.

Selection is controlled by bucket ID. Hover, focus, click, Enter, Space and touch activation select rather than toggle; mouse leave, blur and Escape dismiss. A removed selected ID shows no stale readout, and reordering never selects another bucket by index. The stabilized SVG keeps full-height hit targets and highlights the actual stack. A named keyboard-scrollable region contains its fluid SVG with a 400px minimum. A cursor-adjacent tooltip repeats the selected values for mouse and pen users. It flips at viewport edges and uses a native manual popover to escape transformed or clipped panels. Browsers without popover support use a fixed-position fallback, which a transformed ancestor can constrain. The selected breakdown remains in flow and live-announced; every bucket also carries its formatted values in its accessible name, and a native “View data” disclosure contains the full table. No Tailwind build or hover-only tooltip is required to read the values.

**Provenance and extraction boundary.** Sparkline comes from `tangle-network/agent-app`, `src/web-react/sparkline.tsx` and its tests at `a8947683a050394d13848bb7e4cbbe7cf08d208e`. Stacked SVG rendering and select-never-toggle regressions come from merged ADC [PR #8746](https://github.com/tangle-network/agent-dev-container/pull/8746), `products/platform/web/src/client/components/UsageChartSvg.tsx` and `UsageChart.test.tsx` at `a1c3958fd73a3894d4515f9dc476dae9ace30ce0`. Platform's aggregation, currency/product/category functions, legend composition and portal-tooltip positioning are **not** copied. The persistent readout and native pointer popover avoid a new React DOM peer. This is not a new universal usage-chart API, a zero-baseline replacement for SpendCard's sparkline, or a consumer migration; Platform and Agent App are not edited.

### Thousands of dots: `DotMap` and `unitDotLayout`

`unitDotLayout(groups, width, height)` places one dot per item in a rectangle per group, the rectangles a squarified treemap sized by count, so a fleet of 6,000 runs reads as its groups first and its items second with no item hidden in an aggregate. It returns the rectangles, every item's `x, y` (interleaved, groups in input order) and a radius per item from its group's cell.

`DotMap` draws those positions, or a semantic map's `x, y`, on one canvas: wheel or pinch zooms about the pointer, drag pans, a click selects, double-click or `0` fits, and `+ - ←→↑↓` work from the keyboard. Colours are palette indexes (`colors: Uint8Array` into `palette`, CSS colours or custom properties), so a lens change repaints without a new layout; `dimmed` greys filtered points, `radii` may vary per point (a dot sized by its run's hours inside its cell), and `labels` name clusters without overlapping. Hit tests use a uniform grid, one path is filled per colour, and the canvas records its last frame's draw time in `data-frame-ms`. The caller owns hover text (`describe`), selection, the legend and the details.

### Runs over time, tokens or spend: `runCurves` and `RunReplay`

Use these for runs that save version after version: several strategies on one task, repeated agents, an optimizer's trials. `runCurves(data, options)` returns a `Figure` or a refusal; `RunReplay` from `react/plays` plays the same record.

```tsx
import { RunReplay } from '@tangle-network/charts/react/plays'
import '@tangle-network/charts/figure.css'
import '@tangle-network/charts/react/live.css'
import '@tangle-network/charts/react/plays.css'

<RunReplay data={{
  measure: { label: 'score', unit: '', domain: [0, 1] },
  axes: [{ id: 'time', label: 'Elapsed time', unit: 'ms' }, { id: 'tokens', label: 'Tokens', unit: 'tokens' }],
  arms: [{ id: 'relay', label: 'Relay' }, { id: 'persistent', label: 'Persistent' }],
  runs: [
    { id: 'r1', label: 'Relay 1', arm: 'relay', end: { at: { time: 480_000, tokens: 90_000 }, state: 'finished' },
      versions: [{ id: 'a', label: 'Version A', at: { time: 120_000, tokens: 50_000 }, value: 0.9, known: { time: 420_000 }, href: '/evidence/a' }] },
    { id: 'p1', label: 'Persistent 1', arm: 'persistent', seen: { time: 480_000 },
      versions: [{ id: 'b', label: 'Version B', at: { time: 240_000, tokens: 70_000 }, value: 0.8, known: { time: 300_000 }, href: '/evidence/b' }] },
  ],
}}/>
```

- **When a score counts.** `at` is what the run had used when it saved a version, `known` when its score arrived. The default view, `known`, places a score where it became known and shows a bar while a version waits. A score that arrived without a `known` is counted in the text as such and drawn only in the other view. Above, Persistent is ahead at 6 minutes and Relay's version is waiting. The `scored` view places scores where the versions were saved, and its text says that it counts scores that arrived later. Without any `known` on an axis there is only the second view, and the text says why.
- **Lines.** `latest` follows the newest scored version, also downwards. `best` holds the best score so far. Lines are steps: nothing is drawn between two scores. In the `scored` view a version with `value: null` breaks the newest line; in the `known` view it counts as waiting.
- **Ends.** `finished`, `failed`, `budget` and `unknown` each have their own mark. A run without an `end` is still running, and `seen` says how far it was last read.
- **Events.** `{ at, kind, label, href? }` marks a handoff, a compaction, a restart or a `failure` on the run's line.
- **Averages.** Pass `averages` with their bands for one axis and one line. Charts never computes them, and draws them only in the `scored` view because they count every score.
- **Missing amounts.** A version without an amount on the chosen axis is left out of that axis and counted in the text.
- **Reading.** Drag the handle, press Play or use the arrow keys, which visit every recorded moment. PageUp and PageDown move ten of them, or a twentieth of a long record. Press a dot, or a run in the ranked list, to see what that run had by then. Each version opens its `href`, or calls `onOpen(run, item)`.
- **One playhead for two views.** Pass `position` and `onPositionChange` to share the moment with a `FlowWaterfall`, which takes `position` and `onTimeChange`. `position` is an amount on `defaultAxis`, and `null` follows the newest record. The reader cannot change the axis while you hold the position.

Arms beyond the fourth share one muted colour. Links may be `http(s)`, root-relative or fragments; anything else is refused. The data is the producer's: leave out an `href` that a reader may not open.

### One play beside the finished ones: `GoalRiver` and `CostThrows`

```tsx
import { CostThrows, GoalRiver } from '@tangle-network/charts/react/plays'
import '@tangle-network/charts/react/live.css'
import '@tangle-network/charts/react/plays.css'

<GoalRiver plays={[{ label, hours, reached }]} at={hoursThisPlayHasRun} note="4 of your plays had no checked goal." />
<CostThrows plays={[{ label, usd, hours, agents, reached }]} cap={draft} min={currentLimit} spent={soFar} onCap={setDraft} noun="budget" />
```

`GoalRiver` draws each finished play as a thread that rises when it reached its goal and falls when it stopped, and says how many of those still trying at the handle got there. Its handle follows `at` until the reader moves it. `CostThrows` lands each finished play on what it cost and says how many a limit would have stopped, what that saves when each stops exactly at the limit, and how many of them reached their goal. It never changes anything: `onCap` reports the limit asked for, and the caller owns the change.

Leave a play out when its goal was never checked (`GoalRiver`) or its cost is incomplete (`CostThrows`), and say how many in `note`. With fewer than `MIN_PLAYS` (20) plays both draw nothing. Text takes the host's size and family. `--chart-live-play`, `--chart-live-handle`, `--chart-live-on-handle` and `--chart-live-surface` set the plays, the handle, its words and the plane behind.

`PLAYS_PROOF_DIR=<dir> node tests/plays.browser.mjs` drags the handle across both charts at three widths in both themes, and fails when words meet, leave the picture or sit under the handle.

### A route a reader can beat: `RouteTries` and `charts-route-page`

```tsx
import { RouteTries } from '@tangle-network/charts/react/plays'

<RouteTries stops={[[x, y]]} tries={[{ order, score }]} unit="km" note="A demo play: made-up stops, a real search." />
```

`RouteTries` draws a search's saved tries at a closed route and lets a reader carry on from any of them. Where two legs cross stands a ring, and pressing it runs the stretch between them backwards, which is always shorter. The reader's own length is worked out in the page. It is never stored, sent or passed to the caller. Every try must have kept its order and its score, and the score must be the route's length. Otherwise it draws nothing, and `readRouteTries` says why.

`charts-route-page tries.json page.html "Title" ["Note"]` writes the same chart as one HTML file with no network, storage or outside links, for a sandboxed frame. `tries.json` is `{ stops, tries, unit }`. A file that lost a score is refused. `routePage` from `@tangle-network/charts/route-page` does the same in Node. In a frame the page posts `{ type: 'disco-resize', height }` to its parent, and nothing else.

`PLAYS_PROOF_DIR=<dir> node tests/route-page.browser.mjs` plays a recorded route to the end by mouse, finger and keys.

### Behavior over time: `BehaviorStrip`, `DotStrip`, activities and candidates

`BehaviorStrip` draws every agent's behavior in every window of a run on one canvas: `rows: [{ id, label, windows: (category | null)[] }]` in the producer's (tree) order, `windowMs` and `startedAt` (epoch ms of window 0), `markers: [{ at, label, verdict? }]` as dashed release rules named with their verdict, `events: [{ rowId, at, label? }]` as message ticks on a row, `calibration: { [category]: { calibrated, auc?, ci?, n? } }`, controlled `selected: { rowId, windowIndex }` with `onSelect(rowId, windowIndex)`, `renderRowLabel(row)` and `live` (new windows append at a fixed cell width, so earlier cells never move). Three hues read as reading, writing and verifying (Brand's `--chart-category-1..3`, the storyboard's validated pairs), textures tell sub-classes apart (hatch for reviewing, process files and building; dots for integrating), looping alone takes the serious status colour, and thinking, running and idle climb a neutral ladder. With a `calibration` table, a category it does not mark calibrated draws at neutral step 3 with an `uncalibrated` badge in the key; without one the strip asserts nothing. The key is always drawn and text stays in text roles. `BEHAVIOR_CATEGORIES` is the storyboard's table; an unknown category draws as neutral step 3 named by itself. Rows past 40 are windowed as `CountHeatmap` windows its rows; the canvas draws only mounted rows and records its last frame in `data-frame-ms`. Keyboard: each row is a tab stop named by its top three categories in minutes (`behaviorRowLabel`), `←`/`→` move the window cursor, `Home`/`End` jump to the ends, `↑`/`↓` move rows, `Enter` selects; hover and the cursor open the shared tooltip with the window's clock, behavior, messages and release.

`DotStrip` draws one row per metric and one dot per entity on a `0..max` axis: `rows: [{ id, label, dots: [{ id, label, value, outlier?, note? }], max?, format? }]`. An outlier is the producer's `outlier: true` on a recorded value and nothing else (`dotStripRows` is the model); it draws larger, in the serious colour with a surface ring. Each row ends with `max <value>` or `unknown on every entity`; a null value is listed and never placed. Dots are tab stops with hover and focus tooltips, `onSelect(rowId, dotId)` on click, Enter or Space, and the key is always drawn.

`AgentGraphActivity` adds `testing`, `messaging`, `reviewing` and `looping`; a live card shows the activity as a chip with its icon and label (`AGENT_ACTIVITIES`), looping in the serious colour, and `activityCalibrated: false` draws the chip in the neutral step with an `uncalibrated` badge. `ChartMark` adds the kind `candidate`: an unmerged release candidate, a hollow diamond on a dotted stem, named with its producer-formatted `age` (`KEEP #2871 · 3 h`) in the plot, the event list and the table; `Lines` and `timeSeries` accept it as any other kind.

`node tests/behavior-strip-browser-proof.mjs` (after `npm run build`) is the packed browser proof: 100 rows × 288 windows and run e's real 43 rows (`docs/fixtures/observation-run-e.json`, from the observation storyboard, with the held-out calibration table of policy `dl-ui-behavior-windows@1`) in both themes at 1512 and 390 px, the keyboard cursor and row focus across the window boundary, the live append, the 13 producer-marked outliers, the candidates and the activity chips, then fps, p95 frame time and frames over 50 ms at idle and under wheel scrolling; `BEHAVIOR_STRIP_EVIDENCE` names its output directory.

### React and package-boundary checks

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The package-boundary test builds and packs Charts, installs the tarball in an OS-temporary consumer with a normal offline npm install (no peer-omission flags), asserts React/React DOM/React types cannot resolve, and executes the static root without DOM globals. It compares root exports, static SVG/tables, Refusals, report/chart/plot HTML and CSS with the untouched source implementation, then compiles a static-only consumer with `lib: ["ES2022"]`, `types: []` and `skipLibCheck: false`. Only afterward does it supply the installed React peer/types to verify the packed React runtime and declarations. It runs under `npm test`.

The [viewport and keyboard proof](tests/integration/journey.browser.mjs) covers100,124and1000 lanes in both themes and widths, real stylesheet imports, native focus through clock updates, dense marker hover, End/Home navigation and folded historical records.

The retained [packed-browser fixture](tests/fixtures/charts-browser-smoke.mjs), ported from brand, and its [browser proof](scripts/charts-browser-proof.mjs) check Chromium at 1100px and 390px, keyboard selection, emulated touch, light/dark Brand tokens, reduced motion, and top-layer positioning inside a transformed, paint-contained panel. It passes with React 18 and React 19; the React 18 consumer also compiles the packed declarations with React 18 types. Physical touch hardware and screen-reader audio remain unchecked.

### Figure browser proof

`node scripts/render-figures.mjs` writes a comparison page from the retained fixtures and approved speed reference. `node scripts/capture-figures.mjs` uses Playwright Chromium to capture all three figures at phone and desktop widths in light and dark themes. The reviewed images are in [`docs/screenshots`](docs/screenshots).

## Live trace waterfall

```tsx
import { FlowWaterfall } from '@tangle-network/charts/react';
import { catalogPrice, otlpFlowTrace, parseOtlpJsonl } from '@tangle-network/charts';
import '@tangle-network/charts/react/flow-waterfall.css';

// The one input contract: OTLP-JSONL from `traces convert <ref> --out spans.otlp.jsonl`.
const { spans } = parseOtlpJsonl(text);
// List prices come from the price owner at runtime (the Router's /v1/models), never a copied table.
const trace = otlpFlowTrace(spans, { price: catalogPrice(await (await fetch(catalogUrl)).json()) });
<FlowWaterfall trace={trace} live={running} defaultView="agents" renderIcon={brandMark} />;
```

Set `costBasis` on the trace and on each `AgentGraphNode` that reports `costUsd`. Use `"list"` for a model catalog estimate and `"billed"` for a charge. Set `costBound: "lower"` when the price covers only some calls. The graph adds values only when every agent reports a valid amount on the same basis. Omit unknown amounts. Keep a budget balance on its own billing record.

`defaultView="agents"` opens the agent timeline: one row per agent with its model, thinking and tool marks, hatched waiting while it delegates, elbow connectors to each agent it spawned and back, retry and failure glyphs, and a headline with the measured speedup over sequential (agent busy time over wall time). Expanding an agent opens the span view with that agent unfolded. The span view virtualizes rows (5,000 spans scroll at 58+ fps in headless Chromium), pins ancestors while their children scroll, and labels each bar with its duration and recorded cost. Hover shows a span card. Select a step name or bar to pin its card and zoom the axis to a span too narrow to read. Use Enter or Space to select a focused step. The disclosure arrow expands or collapses a group. `onSelect(span)` hears each opened row and pinned bar, so a host can open its own drill-down; `markers={[{ at, label, tone }]}` draws labelled instants, such as releases, across the rows. Give an agent span an `outcome` (`{ tone, label }`) and its lane takes the outcome color and the header a legend. `detail` becomes the agent's subtitle. The card is a table of what the row recorded, every value with its unit: model, duration, tokens in, out and cached (the span's `promptTokens`, `completionTokens` and `cachedTokens`, else the sum of its children's), LLM latency (median and p95 of its model calls), cost, LLM calls, tool calls by tool (the name before " · "), failed steps, and retries and restarts (`retryOf`, `marks` of kind `restart`); a value nobody recorded is left out. `facts` (`[{ label, value }]`) supplies authoritative host rows: a matching label replaces the inferred metric, case-insensitively, including explicit unknown or zero values; additional labels append. The last explicit value wins for a repeated label. Agent lane summaries also use `Model calls` and `Tool calls` facts verbatim (`Model calls: 413`), including unknowns and zero; no count is parsed from a formatted fact. Model/Provider identity and Ran for/Cost end labels also honor facts verbatim; full values remain in the card and label title when phone metadata clips. Opaque duration/cost facts do not compete in numeric superlatives. Family lanes summarize agent and failure counts. Synthetic family cards show `Not recorded` for model identity, model/tool counts, model latency, failures or retries when any member supplies that authoritative fact: formatted counts and percentiles cannot be aggregated. Family tokens become unknown if a member supplies a Tokens fact without its own numeric usage. Cost rollups use full numeric span prices when a member supplies a Cost fact; partial known prices retain their lower bound, and an entirely opaque price is Not recorded. Strings and percentiles are never parsed or summed. The card opens at the pointer, above or below its row, whichever side fits the viewport. `onTimeChange` reports where the reader scrubbed (null when live), and markers double as an event track (click, N or P to jump). A partly priced trace shows its floor and coverage (`costCoverage`), and `billedUsd` shows the real charge beside the list price. Ctrl/Cmd+wheel or `+`/`-`/`0` zoom, Shift+wheel pans, the scrub track under the controls shows the whole trace, and arrow keys walk the tree.

Live views append spans as they arrive: `traces watch <id|run-dir> --format jsonl --spans` emits a `traces.stream.span` event per new or changed span, and `otlpFlowTrace` keeps the last span per `span_id`. Running agent spans grow to the clock between deltas without React renders. `activityAt` supplies trace-relative event times and `medianEventGapMs` preserves producer cadence before tail truncation; without it, child-step activity supplies the samples. Silence beyond five minutes and three median event gaps hatches the tail and names the quiet duration. The Errors filter expands matching agents and steps; its rug locates each error, marking unreported times separately. Containers below 600px use stacked 52px rows and a Key disclosure. Search supports Cmd/Ctrl+F and keeps ancestor context. Token totals are optional: omit unknown counts, retain measured zero, and guard optional token fields when reading a trace. Missing, partial and nonfinite usage displays a dash, including during playback. Missing cost and authoritative LLM counts stay Unknown; a cost priced from a catalog is labelled list price. Invalid intervals retain a per-row `—` timing mark. The static phase waterfall remains a separate chart for disjoint phases.

`scripts/flow-waterfall-demo.mjs` serves the demo routes (reference-shaped fixtures, recorded runs, a synthetic load trace and OTLP files from `FW_DATA_DIR`); `scripts/flow-waterfall-capture.mjs` captures frames, hover cards, fps, first paint and recordings, and with `FW_LIVE_RELAY` records a live session through `scripts/flow-waterfall-live-relay.mjs` with every span's event-to-pixel time.

**Provenance.** FlowWaterfall and its recorded Discovery fixture move from agent-app #1267/#1273 at `78a3e8f7fd9bf93b23afa8290db6d721db544237`; the independent implementation copied no paid reference assets. [Fixture provenance](docs/fixtures/discovery-waterfall-provenance.md) records measured timing, observed token totals and unknowns. `trace-release.json` and `trace-incident.json` are invented fixtures shaped like the design references (agent counts, durations and states), with original text. The historical [baseline](docs/fixtures/live-playback-rates-baseline.json) and [fixed](docs/fixtures/live-playback-rates-fixed.json) rate measurements are retained. The packed public consumer proof measures all five rates against actual browser wall time during live growth, with ±15% acceptance, using React 18 and 19 at 1100px and 390px.

```sh
npm run build
CHARTS_REACT_VERSION=18 CHARTS_PROOF_DIR=/tmp/charts-react18 node scripts/charts-browser-proof.mjs --record
CHARTS_REACT_VERSION=19 CHARTS_PROOF_DIR=/tmp/charts-react19 node scripts/charts-browser-proof.mjs --record
```

Consumers: agent-record adapts record provenance; agent-app supplies application trace producers; Creative consumes both. Intelligence already uses the row/axis primitives with its controlled virtualized tree. Tangle Website’s `RecordedRunWaterfall` uses the Header/Row primitives; Blueprint Agent’s execution timeline is a separately owned follow-up. Keep these existing primitives exported. Agent-record’s earlier agent-app dependency increased its installed graph from 134 to 256 package versions (tangle-tools #1674); adopting the lower chart owner removes that framework dependency, with the actual new graph measured by the deployment owner.


Record duration, clock, compact counts, USD and UTC helpers are re-exported from `@tangle-network/ui/utils/format`. The pure formatter leaf is bundled into static figures and declarations, so a static-only consumer needs neither UI nor React. React clocks remain external to preserve their single physical binding.

Topology metrics, Hub details and waterfall cards use UI's shared HoverCard/Popover intent, positioning and focus lifecycle. Delegated DOM and measured pointer anchors preserve the original row/keyboard semantics; local portal containers retain theme variables without copying computed styles. Waterfall playback and zoom commands live with their clock/window owners, including cancellation when a reader unmounts.
