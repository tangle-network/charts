## 5.0.0

Three React components are gone, with a few constants. That is the whole break: no package or app that we know of imported them, so your own code needs no change. If you also use `@tangle-network/sandbox-ui` or `@tangle-network/agent-app`, stay on 4.0.x until their next versions accept charts 5. If you do import one, stay on 4.0.x. Everything else keeps its name and its output.

| Removed from `react` | Use instead |
| --- | --- |
| `BenchmarkComparison`, `BenchmarkComparisonProps`, `BenchmarkRow` | `timeSeries` in a `FigureView` for the curves, `costFrontier` or `scatter` for score against cost |
| `FlowComparison`, `FlowComparisonProps`, `FlowComparisonGroup`, `FlowComparisonLink` | `dumbbells` or `slope` for before and after; stay on 4.0.x for the bands |
| `Histogram` | `histogram(rows, { counts … })` in a `FigureView` |
| `DEFAULT_SPARKLINE_*` | `Sparkline` has the same defaults |
| `sparklinePointsAttribute` | your own helper; `Sparkline` draws the line itself |
| the CSS classes `tgc-flow`, `tgc-flow-from` and `tgc-flow-to` | none; only `FlowComparison` used them |

## 4.0.84

- A narrow `rankedRates` draws its bars again. With cost and run time beside the rate, a figure below about 530 px drew no bars at all, and its whiskers and percent axis ran backwards. Where the bars have less than 96 px, it now puts each setup's name, bar and facts under each other, as on a phone. That is below 624 px with cost and run time, and below 440 px without them. `comparisonIntervals` does the same below 400 px, and `taskMatrix` puts one setup on a row below 424 px, where its marks and task names ran into the next one.
- A `slope` or `dumbbells` figure in a cell too narrow for its plot is refused with the width it needs. It used to run past the edge. Without `text` or `height` it is drawn at that width. The same now holds for `breakdown` when its columns are narrower than their counts.
- `dotStrip` puts a row's name and counts over its marks where they leave less room than five marks. In a narrow cell the marks ran down the page one or two at a time, or over the counts.
- No words leave a narrow figure: the axis labels of `comparisonIntervals`, `costFrontier`, `scatter` and `histogram` move inside or take a second line, and a long name in `slope` ends with an ellipsis. The full name stays in the table and on hover. In `comparisonIntervals`, the last axis label can move by a few pixels in the phone render too.

## 4.0.83

- Nothing changes in what a figure shows. The static figures now share one way to refuse, size and pair their wide and phone renders, one scale for linear, log and clock axes, one routine that places names beside points, one rate bar, one whisker and one hover item. They each carried their own copy before.

## 4.0.82

- `runCurves` and `RunReplay` keep the newest version's score when two versions were saved at the same token count or spend. The older one took over when its score arrived later. The time of saving now decides, then the recorded order, and `RunReplay` lists the newest of them first.
- `forestRows` and `latencyRange` no longer let long numbers push the plot aside, which could draw a larger value to the left of a smaller one. Where the numbers leave no room, columns give way, n first and the estimate (or p50) last. All of them stay in the table and on hover. A sized figure that still has no room for its plot is refused with the width it needs.
- `sequenceRing` keeps its key inside the drawing: a track's name moves under its count where there is no room beside it, and the key sits beside the ring only where both fit. A box narrower than the ring is refused with the width it needs.
- The details of an agent show the words of each recent call in full. A long task or answer was cut off at the edge of the window.

## 4.0.81

- `RunReplay` (from `react/plays`) plays runs that save version after version, along time, tokens or spend. Scrub or press Play, compare every run at one moment, and open the exact version behind a dot. A score appears when it became known, so a version that is still waiting for its check never shows a later verdict. A second view places every score where its version was saved and says so. A score whose arrival was not recorded is named as such. Pass `position` and `onPositionChange` to share one playhead with a trace.
- `runCurves` draws the same runs as a static figure with a table: newest or best score so far, recorded events, how each run ended, and averages with bands that the producer supplies.
- Units: `usd` and `tokens` work in `forestRows` too.

## 4.0.80

- `forestRows` draws measured estimates with their recorded 95% intervals against a registered bar, in any unit: percent, times, milliseconds or your own. Each row says whether it meets the bar, and the text names the rows whose interval crosses it.
- `sequenceRing` draws an ordered sequence of small whole numbers, such as a checked code word, with one track and one count per symbol.

## 4.0.79

- On an agent graph, the line from an agent to a team it started reads "Agent 0 started 3 agents" to a screen reader. It used to read "Agent 0 started Agent 0 team", which named the same agent twice and never said how many started.
- The strip above a trace's Steps and Agents leads with what was recorded. Without a cost, the last change takes that place ("Build started"), and what nobody recorded is named once at the end instead of filling the strip with dashes. A recorded zero stays a zero, and the strip keeps its cells while you scrub.
- The key under the Hub names only the lines it draws. A run with no recorded calls says "Started" where it used to list four kinds of call, or nothing.
- The Hub's details say each thing once: the task, then the result or the last action, each with room for its whole text.

## 4.0.78

- `react/agent-graph.css` no longer sets anything on the page. The graph uses the page's own text sizes, corners and fonts, and Brand's where the page has none.

## 4.0.77

- An agent graph and a waterfall show clock times on the reader's own clock, like the chat beside them. A page drawn on a server says UTC until it's live. `BehaviorStrip` stays in UTC.
- Charts saved as a page of their own, and the hero picture, use Brand 1.31.42's text colours.

## 4.0.76

- `DayBars` takes `picked`, the bar a press chose. The other bars fade, and a screen reader hears which one is pressed.
- The bars that `onOpen` makes pressable say what they add up to, and assistive tech can reach them. The plot called itself an image, which hides the buttons inside it, and the shortened date under a bar was part of its button without being part of its name.

## 4.0.75

- `react/live.css` no longer holds a `:has()` on a bare `svg`, which a site's build may refuse. A `FlowComparison` still fades its other flows while you point at one.

## 4.0.74

- The names and times in a `Gantt` grow with the page's letters, as its rows already did: a chart set at 20px writes them at 15px. On a page set at 16px or less they keep the size they had.
- On a wide `Gantt` each name lines up with the middle of its bar. On a narrow one a bar is a little thinner, so it no longer runs into the name below it.
- A wide `Gantt` shows three times instead of five where five would touch, and leaves room for a lane's `count` beside its name.

## 4.0.73

- A page from `charts-route-page` no longer trips a host's scan for secrets. React's list of input types read as a password.

## 4.0.72

- On a crowded agent graph a long name takes two lines where it used to be cut to one. Names that would still be cut to the same words show the part that differs. Hover or open an agent for its full name.
- In a short row the line under a running agent's name says what it is doing. It used to spend that line on the time.

## 4.0.71

- During playback a message on the agent graph stays lit for about a second of the reader's time at any speed, then fades. At 300x it used to flash for a few milliseconds. Motion plays while a recording plays and stops when it is paused. Reduced motion still turns it off.
- A graph call can be a `message`. It goes one way: its arrow keeps pointing at the agent that received it, and it never turns back as an answer.

## 4.0.70

- `RouteTries` shows a route search's saved tries and lets a reader carry on where it stopped, one crossing at a time. `charts-route-page` writes it as a single HTML file that needs no network. A play that did not keep the score of every try is refused.

## 4.0.69

- `CostThrows` no longer draws its half-way bracket through the words beside it. On a narrow picture the words stand alone under the middle play.

## 4.0.68

- `CostThrows` always has room for the limit it opens on, so a $20 limit beside plays that cost $2 stands at $20 and can still be raised. A limit typed past the axis widens it. The picture also stays still when a drag makes its answer longer.

## 4.0.67

- `GoalRiver` and `CostThrows` set one running play beside its owner's finished ones: how many that lasted this long reached their goal, and what a spending limit would have saved and lost. Drag the handle, tap, or use the arrow keys. Under 20 finished plays they draw nothing. They load from `@tangle-network/charts/react/plays`.

## 4.0.66

- Compare configuration trajectories and cost per run with one filterable legend, recorded sample counts and uncertainty. Static reports can show both plots without controls.

## 4.0.65

- Apps using UI 12 can install Charts alongside the shared product logos. UI 11 remains supported.

## 4.0.63

- A static figure given a `width` below 300 px is refused with both numbers (`Figure size: width 273 px is below the 300 px minimum. Draw the figure in a cell at least 300 px wide.`). The 300 px floor now has one owner (`MIN_WIDTH`), and no internal path rounds a narrow width up to the 720 px render, which a page would then scale down until its labels are unreadable. A width that is not a finite number names what was given. Widths of 300 px and more, and no width, draw as before.

## 4.0.62

- Keep the agent count, quiet filter and live indicator readable beside timeline actions. On narrow screens the status wraps within the space available.

## 4.0.61

- Open a waterfall step by selecting its name, including on narrow screens. Enter and Space use the same selection. The disclosure arrow still expands or collapses the group.

## 4.0.60

- Keep the complete outline of branch labels visible with larger interface fonts. Beside a wide fork, a second label moves below the identifier so readers can still distinguish them on phones.

## 4.0.59

- Branch graphs can keep the end of an identifier visible when space is tight. Set `preserveEnd` on a label to keep a file extension, revision number or account suffix in view.

## 4.0.58

- Version history highlights the whole row under the pointer, including on light backgrounds. Selecting a row or moving focus with the keyboard keeps a distinct marker.

## 4.0.57

- In branch histories, short labels keep their space beside long ones. Hover a shortened label to read it in full.

## 4.0.56

- Opt into `VersionGraph layout="branches"` for Git-style forks and joins. Separate paths meet at the original row, then free their columns. Hover or focus a row to trace its immediate connections. The dot and row share one selection target.

## 4.0.55

- In Hub, Tree and Grid, the agent reporting a new event lights up briefly. Forward playback follows the same recorded times. Pausing and rewinding leave the graph still.
- Hover or focus an agent to read its latest recorded action and time. Touch and keyboard activation still open the host’s reader directly.

## 4.0.54

- The agent view's narrow end-label rule reads the row's `data-activity` instead of `:has(.fw-quiet)`. Lightning CSS merged it with the cost-basis rule into one `:is()` subject, which agent-container's scoped `:has()` check refused, so its Sandbox web build failed with 4.0.52 and 4.0.53. The styles are unchanged.

## 4.0.53

- On phones the live time marker clears the last digit of durations and prices.
- An empty timeline centers its waiting message inside the first row, above the playback controls.
- When a run finishes, the graph preserves the selected branch at the reader’s zoom. Lists keep the same row visible as tool activity gives way to results.
- A paused graph shows the last recorded action on open agents and keeps activity indicators still. An estimated pipeline end no longer reveals final usage at an unverified time.
- Keep the tree’s pan and zoom and each list’s scroll position when switching layouts or returning from the timeline. Changing the team or canvas size still frames the new view.
- Select the running count in Tree, Grid or Hub to find the sessions open at the displayed time. Highlights clear when the last match disappears.
- `AgentGraph` accepts `renderAgentSeat` for the harness and model alongside the agent’s own identity. The default is plain text. Both presentations retain the accessible names and prices.

## 4.0.52

- `Events` accepts an optional cursor. Pick a point by touch or mouse and use the arrow keys to reach each record, including records that share a timestamp. Enter opens the selected record when the host provides an action.

## 4.0.51

- The flow waterfall's compact layout keeps its `:has()` rule apart from the cost-basis rule. Vite's minifier had merged the pair into one `:is()` selector, which host checks for scoped `:has()` refuse (since 4.0.48, #164).

## 4.0.50

- In the agent grid, screen readers and card tooltips identify who assigned each worker, including workers with identical names on different teams.

## 4.0.49

- The agent timeline centers a single icon on narrow steps. Wider steps show whole labels as space permits. Screen readers get the step name, duration and recorded price even when the text does not fit.
- Hovering over a group of steps or pinning it shows how many steps it contains and how much time the whole group spans.
- Closing a pinned step returns keyboard focus to its agent row. The accessible name includes failed and retried states.
- Embedded timelines now leave the same space below the clock as full-height timelines so the playhead stays clear of time labels.

## 4.0.48

- The live team graph keeps the tool icons mounted as agents switch tasks. The latest activity list reads its update interval when the theme changes instead of measuring styles again during a burst.

## 4.0.47

- In the team tree, hovering over a worker keeps the zoom and fit buttons clickable, including after a resize.
- When you move between agents with the arrow keys, Tab reaches the new agent’s details. Escape returns to that agent.

## 4.0.46

- Stepping back through a team recording keeps related workers together. Small panes show named rows when a fitted tree would make names hard to read. Past requests no longer offer a reply.
- In the team tree, a screen reader announces who assigned each worker on desktop as well as on a phone. The relationship comes from a recorded delegation.
- An agent that is still working shows its total so far as a minimum ("≥"), including when replay stops between its priced steps. Finished agents keep their exact amounts.

## 4.0.45

- Agent graphs and timelines distinguish list prices from billed amounts. A partial reading rounds down so its displayed minimum never exceeds the recorded amount.
- In Graph, step between recorded team changes. Large trees group related workers together and keep the lead and fold control separate.
- Comparison bars accept formatted values. Narrow flow diagrams stack names and counts to keep three-digit transfers readable.

## 4.0.44

- `FlowComparison` shows how counts move between two sets of groups. Each band uses the same scale on both sides, with accessible counts and optional emphasis for new or changed items.

## 4.0.43

- In left-to-right trees with message inspection, each direction of a conversation gets its own route and count. Small teams keep all their agents visible.
- Waterfall and version graph rows read motion timing from the mounted chart. Selecting an agent or moving the cursor no longer measures those CSS tokens on every render.

## 4.0.42

- Trace views and playback speeds use the same segmented control as graph layouts. Tab enters each group on the current selection. Arrow keys, Home and End change it without moving the replay position. The graph labels a single agent in the singular.

## 4.0.41

- A time-aware graph can opt into `graphPlayback` to keep the timeline's play, pause, speed, scrub and return controls. Opening an external agent reader pauses replay at the inspected moment. Live feeds keep following the run.

## 4.0.40

- A timeline can open a host agent reader on every click, Enter or Space. With `externalAgentReader` and `onSelect`, inspecting a span keeps the current zoom and clears the hover preview.

## 4.0.39

- Compare an individual horizontal bar with a labeled reference value. The tick and its text use the same scale and formatter as the measurements.

## 4.0.38

- Pick out restarts on a separate amber track and filter to the affected agents. Long recordings offer 60× and 300× playback with an elapsed clock.
- Replaying an earlier point keeps future workers, results and final charges out of the timeline. The key wraps on narrow screens so every outcome is reachable.
- Hub arranges agents around the center of the available space. Constrained panes use shorter captions to keep agent names and status marks visible. The legend appears when there are calls to explain.
- Wide trees open on the selected agent or the lead at readable scale. Phone lists name the agent that assigned each task when a spawn was recorded.
- Graphs can hand selection to a host reader without opening a second popover. The waterfall toolbar keeps layout controls and host actions beside the view switch. The UTC axis has room for both time labels and event markers when the chart fills its container.
- Cards separate names from status, show recorded work when available, and mark lower bounds on cost.

## 4.0.37

- Agent graphs can open a directional conversation from a connection or its keyboard-accessible badge. Timestamped messages highlight their route on arrival. Declared routes can be marked as planned.

## 4.0.36

- Phase waterfalls fit intermediate workspace columns and phone cards. The elapsed-time axis leaves room between labels, with 14 px phase names and values. Width-aware figure callbacks can opt into their measured container with `fitContainer`.

## 4.0.34

- `StackedBarChart` fits a container narrower than its drawing (a phone card) instead of scrolling sideways: it measures the container and draws at that width with narrower bars, so the newest bars stay on screen and labels keep their drawn size. It used to keep a 400px minimum width, so on a 390px phone the chart scrolled with the latest days hidden past the edge and its labels shrank to about 6px. Containers as wide as the drawing render as before.

## 4.0.33

- New static figures, each at slide size with the 4.0.32 size options and refusing what it cannot draw honestly: `slope` (before and after per row on one axis, mean ticks, producer-chosen highlight), `dumbbells` (before and after per row, each on its own axis, instrument required), `histogram` (shared bins and count scale, markers and per-row ceilings) and `dotStrip` (one pass, fail or unknown mark per call), and `scatter` (linear or log axes, direct labels, optional y = x diagonal).
- `phaseWaterfall` takes `highlight` (phase ids) and `highlightLabel`: highlighted phases are drawn in the accent, the rest muted, with a share row of the highlighted total against the whole.

## 4.0.32

- Static figures draw to a target box for slides: `width`, `height` and `text: { min }` on `rankedRates`, `costFrontier`, `comparisonIntervals`, `taskMatrix`, `breakdown`, `heatmap`, `phaseWaterfall`, `latencyRange`, `metricBars`, `timeSeries`, `timeline` and `smallMultiples`. Layout and label wrapping run at the scaled logical width, so text is at least `min` px; a figure that cannot fit the box is refused with the size it needs. `height` is a maximum: a shorter figure keeps its natural height, reported as `figure.svg.size`, and stretchable plots fill the box. Sized figures keep an 8 px inner margin. Without these options a figure renders as in 4.0.31.
- `palette(colours)` emits the `--chart-*` overrides from a plain object of hex roles.
- `renderFigure(figure, n, { presentation: "deck", palette?, scope? })` returns the bare SVG with one scoped `<style>`; `figureFootnote(figure)` keeps method, n, exclusions and sources for a footer line.

## 4.0.31

- `FlowWaterfall` with `startedAt` (epoch ms of trace time 0) adds a row of absolute UTC wall-clock ticks (`HH:MMZ`) under the relative axis ticks, one label per minute, so a bar ties to the UTC stamps a host shows elsewhere. Without `startedAt` the axis is unchanged.

## 4.0.30

- `AgentGraph` spawn edges read their agents' labels to screen readers ("Planner started Agent 0 team"), falling back to an id only for an agent without a label, instead of React Flow's default "Edge from <id> to <id>".

## 4.0.29

- Hosting an agent topology preserves Space activation on the page’s own buttons and disclosures. The read-only tree supports pointer dragging and keyboard navigation between agents.

## 4.0.28

- `renderHero(hero, { id, frame?, mark? })` draws a post's hero art from a few numbers the post states, as deterministic SVG in Brand's knot colours on the dark field: `floor` (measured values standing on a floor at the smallest, then the requests that fall short of it, each refused at the floor), `lanes` (request lanes routed across fewer providers) and `trace` (a run that checks each step; a failed check loops back once in amber, and a stop ends the run). The band is 1200 x 400 with its subject in the central 700 x 300, so any box from 7:4 to 4:1 shows all of it (390 x 220 on a phone); `frame: "og"` draws the same art as a 1200 x 630 social card with an optional mark. No text, bitmap, script or CSS, so it rasterizes the same everywhere; a card stays under 12 KB at its input limits with the longest alt, before the mark. Columns are drawn at their exact value, a floor under a tenth of the largest value is refused as unreadable, and every colour comes from or is derived from Brand and `figure.css`. Input it cannot draw honestly (a short request at or above the floor, a stop before the last step, as many providers as lanes) is refused.

## 4.0.27

- A figure takes optional provenance: `status` (`measured`, `captured` or `illustrative`), `period`, `unit` and `sources: { label, href }[]`. Every presentation prints them, `panel` and `FigureView` included: a scope line (status tag, period, unit) above the plot and the source links at the end of the caption. A source link that is not http(s), root-relative or a fragment is refused. A figure without these fields renders byte for byte as in 4.0.26.
- `figure.css` reads ok, quota and the current checker from Brand's `--chart-category-3`, `-2` and `-1`, keeping the same values as fallbacks for pages without Brand.

## 4.0.26

- An agent's name or subtitle clamped to two lines (hub nodes, tree and grid cards, live cards) carries a title with the whole text it shows, parent included ("root / name"), so a long name stays readable on hover.

## 4.0.25

- A whole claim (`wholeClaims`) breaks inside a token longer than its card, such as a path or a URL, instead of running past the card's edge uncut; live and recorded cards alike.

## 4.0.24

- Honor native reduced motion for live Waterfall, tree, grid and hub indicators; keep the static running state and live data updates. Normal motion retains its live pulse.

## 4.0.23

- Share AgentFacts and its tool-row cap across inspectors. Keep overflow tool counts and failures readable.
- Use the UI owner’s delegated HoverCard policy and scoped CSS time reader; bundle shared bar styles in both documented stylesheets.
- Keep release-marker links clickable through the decorative crosshair.

## 4.0.21

- `AgentGraph` takes `layout="grid"`: every agent's card at once in reading order (root first, then each spawn subtree by start time), no edges, no camera, no React Flow or ELK; a run of a hundred agents scrolls like a list and a status update never moves a card. The cards are the tree's, so the grid, the tree and the hub share one node model; arrow keys move across the grid as drawn. `gridOrder` is exported for hosts that list agents in the same order.
- Live cards print the agent's harness before its model ("opencode · glm-5.3 · high"), as the recorded cards already did.
- The tree's caption ("130 agents", "1 failed", "1 need you", "2 quiet") is one `StatusCaption`, shared with the grid.

## 4.0.19

- Hover keeps every agent name readable. Selected peers retain opaque marks with quieter ink, rather than faded text or marks.
- Lifetime tracks are thin and distinct from solid activity; failed and live tracks retain their semantic inks. Browser proof checks visible text and graphical contrast in both themes.

## 4.0.18

- Meter steps distinguish a check that ran without a verdict from one that has not run.

- Successful leaf teams enter folded through their existing team control. Failed teams stay open, and selecting a folded member still opens its team. The initial fold is not reapplied during streaming.
- A settled live-card tree opens with shorter cards and full-width names; cost moves below the name. Initial card dimensions remain stable through stream updates.

## 4.0.17
- A folded team row is quiet when any of its agents is: it carries `data-activity="quiet"`, the Quiet badge and "1 quiet" on its second line, as "2 failed" does (4.0.15 merged the members' activity, so a busy sibling hid a quiet agent).

## 4.0.16

- `AgentGraph` tree: pressing a state control ("1 failed", "1 need you", "1 quiet") opens those agents' teams and frames them, or scrolls the phone list to the first; 4.0.15 dimmed the rest with the lit card off screen (caught by the tangle-tools Topology adoption test).
- Entry reads at 0.8-1x: a tree that fits is centered; one too big starts at its top and centers only the axis that fits, so the root is in view and the canvas is not half empty. Team grids narrow to fit only in the top-down layout.
- Live cards keep the host's agent mark (`renderAgentMark`) beside the state glyph, and the hub's phone list dims the agents a state control leaves unlit.

## 4.0.15

The release admitter moves 1.x+ releases by patch unless they break, so the run-page work below ships as 4.0.15 (the v4.1.0 tag was refused and never published).

Run page, round s-tier (Drew: "the colors in the waterfall are awful", "hella text forward chrome", "GIVE COMPONENTS THE PROPER SPACE").

- `FlowWaterfall` agents view: every lane is a faint lifetime track with its model and tool steps in one neutral ink; no per-agent hues and no hatching. A failed lane takes Brand's danger tint and an end mark, a running lane the accent live edge, a finished lane stays neutral. Lanes without step telemetry are just the track, said once in the key ("Lifetime · N without step telemetry"). `agentFill` is `'outcome'` (default) or `'muted'`; `'agent'` is removed.
- The agent rows carry one line, the name; only a team adds "3 agents · 2 failed". The status word, model and "Tool calls: N" lines are gone, as is the header's duplicate "N of M failed" button (the key's Failed filter remains).
- The hover card is three lines: the agent and its state glyph; time · cost · model; the failure reason in danger ink, the team summary, or the last step. It never prints the producer's `facts` (a docked card still does). `renderAgentDetail` is removed: the conversation belongs to the host's inspector.
- A cost that totals descendants (a team, or an agent priced only through its children) reads "Σ $1.05" in the end label and the card; an agent's own cost prints bare.
- `maxHeight="fill"` grows the waterfall to its container (give it a height); in the agents view rows take the spare height up to 56 px, and teams unfold when every agent fits (12 rows at least). `frameless` drops the border and radius for full-bleed hosts.
- Phone axis: at most three whole-unit ticks, none clipped at the end.
- Tool names read as words everywhere (`mcp__agent-runtime-coordination__submit_result` → "submit result"), via `toolLabel` in `react/agent-graph`.
- `LatestEvents` is one compact row: name, humanized event, age.
- `AgentGraph`: failed nodes print `result ?? turn` and never "Failure cause not recorded"; one "8 failed" control (and "need you", "quiet") lights those agents instead of a chip per agent; unknown stats ("— tools", "— calls/min", "— cost", "$0.00", "Identity not recorded") are omitted. Tree cards are compact (state glyph, full name over two lines, cost only when above zero, the reason when failed), the tree fits the canvas on entry at reading size, and the minimap is gone. The hover card is three lines in the canvas corner across from the hovered node. `renderAgentDetail` is removed.

## 4.0.14

- `CountHeatmap` draws each visible tool column in its own categorical series colour, marked under its header, so equal counts in different tools stay distinct; a collapsed "N more" group and the magnitude key use the neutral tone. An explicit `color` still paints every column in that one colour. `LIVE_SERIES` carries all eight Brand series colours (`--chart-series-1..8`), as `FlowWaterfall` lanes do.

## 4.0.13

- `latencyRange` rows draw p50 and p95 with their 95% confidence bands (`p50Band`, `p95Band`) and print both with n; hover carries the rest. The options added for a competitor board in 4.0.12 are gone: `compareMs`, `extra`, `ranked`, `highlight` and `heads`, and `metricBars` no longer has `orientation: "rows"`.
- `presentation: "panel"` draws a figure in a dashboard cell at a measured `width`, swapped to its narrow render by the viewport.
- `metricBars` prints a `detail` line under a column's name, and a column's value clears its whisker.
- `timeSeries` takes `dense`: a shorter plot, no axis titles and a one-line legend for a dashboard cell.
- A figure draws at any measured `width` from 300 px. A harness may have a name and no mark. Intervals may name `student-t` or `binomial-ranks`.
- Row and column tooltips share one layout: a bold title, then `key: value` lines aligned.

## 4.0.12

- `latencyRange` is the benchmark board: `ranked`, `highlight`, `identities`, `heads`, `width`, `scale: "linear"`, `compareMs`, `extra` and `facts`; `sloMs` is optional and `p95Ms` may be null. Every row is a hover and focus target.
- `metricBars` gains `orientation: "rows"`, drawn by the same rows.
- Figures keep their surface colours on Brand-themed pages: `--chart-canvas` falls back to the page surface, so tooltips and open marks no longer render black.

## 4.0.11

- `BehaviorStrip`: agents by time window on one canvas (three hues for reading, writing and verifying, textures for sub-classes, the serious colour for looping, a neutral ladder for thinking, running and uncalibrated classes), release markers, message ticks, a windowed row set past 40, a keyboard cursor and the shared tooltip.
- `DotStrip`: one row per metric and one dot per entity with producer-marked outliers in the serious colour, a max label per row and keyboard focus per dot.
- `AgentGraphActivity` gains `testing`, `messaging`, `reviewing` and `looping`; live cards show the activity chip, and `activityCalibrated: false` draws it in the neutral step with the badge.
- `ChartMark` gains the kind `candidate` (a hollow diamond with an `age`) for unmerged release candidates in `Lines` and `timeSeries`.

## 4.0.10

- A row rolls up cost only when a span under it is priced: an agent whose tool steps carry no cost and whose own model work went unpriced (a Codex worker that recorded no tokens) shows no cost, never "$0.00".

## 4.0.9

- The agent hover card's one line of facts names the producer's recorded tool-call count (the span's "Tool calls" fact) before the steps on display, so a bounded step tail never reads as the whole run.

## 4.0.8

- Waterfall: every agent lane takes its own categorical colour (the root and lanes past the fifth no longer fall back to grey), and hovering a row holds and highlights it (#109).
- Topology: the minimum zoom is the fit ratio for live and settled graphs, Fit View frames every agent, and the hover card lists the agent's latest stream rows (#110).
- A docked SpanCard is content inside its host surface, with no frame of its own (#107).

## 4.0.1

Keep recorded completed and stopped outcomes visible in topology cards, including the phone overview.

## 4.0.0

- React charts use the shared UI package directly, including one run clock for graph age and quiet-time readers. Install the UI peer named by package.json when using React charts; static Figures remain independent of React and UI. This replaces the bundled UI copy and preserves fixed replay. Agent status uses canonical UI RunStatus (`done` replaces `succeeded`); import the shared clock from UI/hooks.

## 3.0.3

Expose the existing strict reported-count boundary and sum from the public entrypoint so retained record consumers share the same unknown and measured-zero semantics.

## 2.0.9

Authoritative facts also drive model identity and duration/cost labels; opaque values do not compete in numeric superlatives. Mixed family identity and opaque token/cost aggregates remain unknown; full numeric family measurements retain their totals and lower bounds. Long phone metadata clips with its full value retained in the title and card.

## 2.0.20

- Give host-activated time-series points accessible button semantics and shared nearest-mark hover/click and keyboard activation through FigureView, preserving the original point index when hit circles overlap. Passive inspection stays unchanged.

## 2.0.8

Agent lanes use authoritative Model calls and Tool calls facts as opaque values, preserving explicit unknowns and measured zero when displayed steps are sampled. Families retain their agent/failure summaries and numeric token/cost rollups; synthetic family cards now open from the visible family row and keep opaque counts and percentiles unknown instead of aggregating display samples.

## 2.0.7

Explicit host facts replace same-label inferred card metrics, case-insensitively. Full-stream counts, tokens, latency and explicit unknowns remain authoritative when the displayed history is bounded or coalesced. Additional host rows retain their labels and order.

## 2.0.6

Keep long agent names on their own phone line, with status and duration/cost below and work bars underneath. Preserve the full metric card, failure and quiet evidence, compact Key and desktop layout. Phone rows remain virtualized at the measured height.

## 2.0.5

Keep timeline and graph content before the shared recent-events feed, compress summary and playback controls, and keep the running Key swatch still. Status labels use the shared UI glyphs; Quiet remains an activity observation. Work swatches name their actual example rows. Failed-agent end labels and the error rug identify recorded ends, never an inferred failure instant or cause. Public APIs and measured totals are unchanged.

## 2.0.4

- Keep desktop playback time beside the mini scrubber in its own sized column, so long durations stay readable. Preserve the phone's single-line time above its track.

## 2.0.3

- Under reduced motion, keep the Live badge text still while its 6px dot alone breathes. Preserve the essential row dots without animating whole labels.

## 2.0.2

- Enforce the identity palette's exact lightness and chroma bounds, with rendered status-distance and contrast checks. Correct light cyan and the fifth family slot before publishing this version.

- Keep failed-span evidence on its own source: use explicit Failure facts, label other output as recorded output, and never substitute an agent's unrelated output. Missing detail remains explicit.
- Retain known Running/Done phone labels. Compare leaf agents only and keep scoped, neutral comparison badges in the label area.

## 2.0.1

- Optional graph and latestEvents slots compose one Agents/Steps/Graph control. Graph switches retain the owner clock and controlled selection; the shared header feed remains mounted.

- Explain bar family color and work shade with actual displayed-agent model/tool examples and the same waiting hatch.
- Give Duration and Cost the primary number role; keep other metrics on a compact line so phone agent rows lead sooner. Unknown values remain a dash and measured zero remains zero.

## 2.0.0

- Center intermediate phone axis labels so four ticks remain separated on long traces; keep the scrubber time on one line inside its track.

- Token totals are optional. Callers reading `FlowTrace.promptTokens` or `completionTokens` must handle unknown values. Omit unreported totals; numeric zero remains measured zero.
- Preserve unknown usage through OTLP construction, aggregation and playback. Guard invalid counts, avoid pricing unreported usage as zero, and keep aggregate usage from counting twice.

## 1.0.2

- Quiet requires recorded event timestamps; missing history stays unknown and simultaneous events retain zero cadence gaps.

- Keep waterfall identity colours and bar-label contrast separated from Brand 1.31.1 status colours across fill modes.
- Show canonical status dots when a trace omits custom outcomes, retain Failed and Needs you labels on phones, and mark the Key disclosure with a chevron.

# @tangle-network/charts

## 1.0.1

- The waterfall locates errors on an axis rug and opens matching agents and steps from its Errors and outcome filters. Its header reports failed-agent and quiet-agent counts. Unreported error times stay explicitly unlocated.
- `FlowSpan.activityAt` accepts trace-relative activity timestamps. Quiet agents retain their identity, name the silence and hatch their inactive tail. Running marks share Brand's opacity-only ambient breath, including under reduced motion.
- Below a 600px container width, rows stack name and duration above an 8px full-width lane; the axis has four ticks and the legend opens from Key. Cards and controls use Brand radii and motion roles. Model and tool segments use consistent lightness in both themes.
- Run labels, colors and failure glyphs consume ui's canonical status metadata at build time without adding a UI runtime dependency. `toolGlyph` is available from the React entrypoint for downstream event views.

## 1.0.0

- First stable release, the same code as 0.21.25. Later compatible changes ship as patch releases ([release versioning](https://github.com/tangle-network/agent-runtime/blob/main/docs/release-versioning.md)).

## 0.21.25

- With the muted fill (`agentFill="muted"`), an agent's dot keeps its outcome's colour. The muted fill retoned every element with a tone, so in 0.21.23 a Shipped agent's dot drew grey beside a green Shipped key.

## 0.21.24

- Nothing in the static figures or the live charts reads below 14px. The figure's note references, reading line, data table, data summary and notes were 12px (`figure.css`). The live charts' axis labels, bar values and meter text were 12px monospace (`live.css`); they are now 14px in the host's sans with tabular digits, as the design bar asks ("mono is for ids"). The dot-map tooltip was 12px. The 10-27 judges found `.tgc-table` and `.tgc-notes` at 12px in the served Discovery stylesheet, and the Fleet page's bar values and meter text use `live.css`.

## 0.21.23

- The hover card never leaves the viewport. It is capped at 60% of the viewport's height (a pinned card scrolls inside), and when neither side of its mark holds it whole it shifts up until its last row is in view. On the served 25b Timeline the card ran past the bottom edge and cut its last row (10-27 judges).
- One running hue. A new outcome tone, `live`, draws a running agent's dot, lane and key in `--fw-live` (the accent unless the host sets it), the same ink as the Live and Running pills. A host no longer has to borrow `warn` (amber) for a running agent, so amber stays for what needs attention.
- An outcome can be a ring (`FlowOutcome.ring`): the dot, the key and the card draw a hollow ring in the tone, so two outcomes on one tone read apart (Done beside Shipped). A running agent with an outcome dot no longer also shows a spinner, which on 22a sat beside a green Shipped dot and contradicted it.
- Amber is for attention only. Slowest and Costliest badges are neutral outlined pills, the muted fill no longer retones the slowest lane amber, a restart notch is the failure ink (the run overview's ✕), and a retried step's chip is grey.
- One vocabulary: "Model call", "Model calls" and "Model latency" everywhere (the key already said Model call; the card, the agent subtitles and the stat strip said LLM). Thousands print as K, as every host prints them ("41.6K out", not "41.6k").
- The card's tokens stack one value a line (in, out, cached), so no line starts on a separator ("· 3.8M cached").
- The axis dots and their dashed lines get a key: "Release 4" (the markers' kind, or Event when they mix).
- The agent count and parallel speedup share the title's line, and the green check beside them is gone, so the lanes start one row higher.

## 0.21.22

- In the agent timeline, the whole connectors between agents draw only for the agent under the pointer, pinned or focused. At rest, a spawn is a short elbow into its child, and a return is not drawn. On a 55-agent run, root's spawns no longer draw dozens of full-height lines through every lane (Drew 10-26: "lines inconsistent"; the 10-27 judges: "the main source of clutter").
- A card above its mark stays inside the chart. It is placed by its measured height, so it no longer rises over the page's header and tabs.
- Nothing in the waterfall or the live charts (`live.css`: legends, keys, tooltips, notes) reads below 14px. Agent subtitles, axis ticks, end durations, badges, the legend and the card's table were 12px.

## 0.21.21

- Bars carry identity, dots carry outcome. The agent hues are an identity ring at one lightness and a moderate chroma (OKLCH L 0.55 light, 0.70 dark, C 0.11): blue, violet, pink, cyan and slate after the neutral root. Brand's icon-strength teal and lime are gone from the lanes, so no lane outshouts another or reads as a status. Blind round 29 judges said the saturated teal, pink and violet "compete" and lime and pink long bars read olive and maroon.
- An agent's dot shows its outcome only; an agent without a recorded outcome gets a hollow ring instead of its lane hue. The outcome key's entries are 8px circles that match the dots.
- A merged step's count chip shows only beside the tool name it counts, and the folded family's `+N` badge is gone: the family's second line already says how many agents it holds.
- Dark theme: model and tool steps become light pastels at OKLCH L 0.82 and 0.64, up from 0.72 and 0.46, with dark ink. Round 27's pastel dark fills scored 39/252; round 29's judges read the darker 0.46 tool step as muddy.
- Browser proof: every filled agent dot's colour must appear in the outcome key.

## 0.21.20

- With per-agent hues, a step's kind is a fixed lightness on its agent's hue, the same for every hue: model OKLCH L 0.50 on light and 0.72 on dark, tool 0.80 and 0.46, chroma capped at 0.10 (a neutral stays neutral). Model is always the stronger step against the surface, so dark tool steps no longer read lighter than model steps against the key. The key's swatches use the same lightnesses. Label ink flips with the fill and holds 4.5:1.
- The browser proof fails when one agent's model and tool steps differ by less than 0.18 OKLab L, or when the tool step is the stronger one.

## 0.21.19

- In-bar step labels show each part (icon, tool name, count chip, duration, cost) whole or not at all: a part that does not fit wraps out of the one-line label box, so a label never reads "b…" and never paints past its step (blind round 28). The label sits 6px in from both ends.
- Label ink holds 4.5:1 on its fill: light text on the darker model step and a near-black of the agent's hue on the lighter tool step in light theme. The browser proof measures every shown label's contrast and fails under 4.5:1.

## 0.21.18

- Agent view: every step labels itself inside its bar, as trace viewers do: its tool's icon and name, a count chip when merged steps share a tool (`bash` ×9), then its duration and cost. A narrowing step drops its cost, then its duration, then its name and chip, then its icon. A failed model turn keeps the model icon and no tool name. `FlowSegment.costUsd` carries the merged steps' cost.
- Fail and retry marks inside a bar are filled red and amber chips. A folded family shows a `+N` chip beside its name. Spawn elbows rest at 80% strength with a wider curve.
- The model and the outcome that at least half the agents share are said once, by the header ("mostly glm-5.3" when not all) and the outcome key; a row names its own only when it differs.
- Light theme: solid step segments sit one step softer. With per-agent hues the slowest agent keeps its own hue and carries the amber Slowest pill instead of an amber-brown bar.

## 0.21.17

- `@tangle-network/charts/react` exports `flowWaterfallRows`, `criticalPathIds` and the `FlowWaterfallRow` type, so a host that summarizes a trace beside FlowWaterfall (slowest step, costliest subtree, the critical path) reads the same rows and roll-ups the chart draws instead of keeping a second tree.

## 0.21.16

- The trace paints Brand roles only: text, card, hairline (`--hsl-border`), in-card well, chart grid and rule, the status inks, and Brand's categorical tones for agent hues (blue, teal, pink, violet, lime; the root is the chart's muted grey). Its own hex palettes and their fallbacks are gone, and radii and shadows are Brand's. A host loads Brand's `tokens.css` or `legacy-light.css`; agent-app and Discovery already do.
- The hover card is a table of what the row recorded, each value with its unit: model, duration, tokens in, out and cached, LLM latency (median, and p95 from ten calls), cost, LLM calls, tool calls by tool, failed steps, and retries and restarts. It shows every host fact, not the first three, and skips one the table already states. `FlowSpan.cachedTokens` is new; `otlpFlowTrace` fills it from the GenAI cache-read attributes.
- The card opens at the pointer instead of the mark's start, and on the side of its row that fits the viewport; a tall card no longer runs off the top of the page.
- Phone (below 900 px): each agent is a name strip over its bar. The duration and badges sit at the strip's right end, never on the bar or across a connector, and the strip hides the gridlines, pause bands and elbows behind it. Below 480 px the strip holds only the name and duration.
- A selection recedes its peers' bars only. Their names keep the muted ink at full opacity; fading whole cells dropped them to 2.2:1 and let pause bands and connectors show through the text.
- A pause is a faint band behind the rows and a hatched strip on the axis that names its length and reason on hover and focus. The length chips covered the hour ticks.
- An agent's second line says "LLM calls", as the summary strip and card do, so a host's own "Turns" fact no longer contradicts it, and its parts drop whole when the line is full ("48 …" no longer shows). Failed calls count as calls of their kind.
- A row's hover and selected tint is one variable, so its end label and stacked name paint the same plane instead of a white chip on the selected band.
- "Thinking thinking · 50ms" reads "Thinking · 50ms".

## 0.21.15

- Per-agent hues are saturated inside the bar: model and tool steps are a darker and a lighter step of the agent's full hue, at least 3:1 against the card; waiting stays the only pale fill (blind round 26: muted bars blurred together).
- A failed turn keeps its agent's saturated hue with a thin red edge, instead of a pale fill that made a mostly-failed run read washed out.
- A family's "N failed" counts members whose recorded outcome failed (status only when there is no outcome), so it agrees with the outcome legend.
- An agent without an outcome no longer reads a bare "done"; its second line shows only its turns and tool calls.
- A subtitle no longer vanishes when the host's mark leads it: only the text and tool count wrap, so the text always keeps its line.
- The browser proof checks that the agent-view card floats beside its row; it still asserted the docked card 0.21.12 removed.
- A merged run of tool steps that share one tool names itself in the bar ("bash ×9"); a single step shows its full name with an ellipsis. Before, only single steps were named, so every wide segment on a real run, a merged one, showed nothing.

## 0.21.14

- While searching, rows that matched by themselves are marked `data-search="match"` and their names are bold. Ancestors shown only for context are marked `"context"` and recede.
- When the host changes `selectedId`, for example by stepping through search matches, the row scrolls into view without taking focus.
- `criticalPath` builds each child list in place instead of copying it for every child, so a span with thousands of children no longer costs quadratic time.

## 0.21.13

- `FlowWaterfall` can leave its search text, folded spans and time window to the host: `query`/`onQueryChange`, `collapsed`/`onCollapsedChange` and `zoom`/`onZoomChange`. A page can now keep that view in its URL so a link reopens it. Without these props nothing changes.
- `criticalPath` marks the chain of steps that decides when the trace ends: from each root, follow the latest-ending child down to a leaf, and take the root whose chain ends last. Each step on it gets `data-critical`, an accent edge under its bar and "critical path" in its accessible label.
- `matchSpan` replaces the built-in search match, such as so a host can search span attributes.
- `FlowWaterfallWindow` is exported for typing `zoom`.

## 0.21.11

- `agentFill` defaults to `agent`: each agent or family keeps its own muted hue across dot, bar and handoffs, with model and tool steps as darker and lighter shades of it. The outcome stays on the row dot, amber marks the slowest agent and red stays for failure (blind round 25: two global step hues made agents blur together). `muted` and `outcome` keep the global step colors.
- The agent palette drops its orange for a green, so amber means only the slowest.
- A tool step's in-bar name ends with an ellipsis rather than clipping mid-letter.
- With per-agent hues the key shows step kind as shade (darker model call, lighter tool call), matching the bars.

## 0.21.10

- Agent view: a step's kind owns its color inside the bar (model indigo, tool cyan, strong in light and dark); the agent's outcome stays on its lane tint, dot and end label (blind round 24: green and grey bars looked alike).
- The bar-type key joins the outcome legend in the header row, so one band leads the chart instead of three.
- Family rows are named by their role; the count is in their second line ("6 agents · 5 failed").
- Event lines across the rows are faint; their dots and labels stay on the axis.
- Row subtitles are 13 px.
- A segment's tooltip names its step (with "+N more" when merged); a single tool step names itself inside the bar when it is wide enough.
- The Waiting key swatch is the flat fill the bars use.

## 0.21.9

- The agents-view scrubber is a thin neutral track with its round handle; played to the end it no longer paints a full-width blue bar (blind round 23).
- An agent's waiting time is a flat faint fill under its step segments, not long hatching.
- Every agent row keeps the chevron gutter, so names line up whether or not a row opens.
- A subtitle that does not fit drops its tool count whole instead of cutting it ("12 turns · 7 to…").

## 0.21.8

- A pause's length label sits on the time axis over its band, not over the first row, where it covered the root's end label.

## 0.21.7

- Agent lanes are a tint of their color; model and tool segments and the status dot keep full saturation (blind round 22: full-length saturated slabs).
- With outcome fill, a family row takes its members' shared outcome and is neutral when they differ, never a hue of its own.
- Pause labels thin out where they would overlap; a hidden one's length and reason stay on its band's tooltip.
- Tabular figures apply to numeric cells only, so names keep proportional hyphens ("v6-battery", not "v6 - battery").

## 0.21.6

- `agentFill` defaults to `outcome` when agents carry outcomes, so bars match the outcome legend; `muted` only when none do.
- Slowest and Costliest rank agents only, never a family row (its bar is its members' extent, its cost their sum) or an opened step.
- Agent rows drop the alert glyph: the second line says the agent failed and its bar marks the failed turn.
- A pause band's label is its length alone and may run past a narrow band; the reason is its tooltip.
- The agents view names events on the axis only; labels over the rows collided with end labels.
- Families open only when every agent fits in 12 rows.
- The playhead shows as a round knob on a filled track; the cursor line draws only while scrubbing or playing, not while following live, where it crossed running bars' labels.

## 0.21.5

- `agentFill` gains `muted`, now the default: every agent bar in one quiet tone, the slowest agent in amber, failure in red and the outcome on the row dot, so color only means state (blind A/B against reference trace UIs, 10-26). `agent` keeps a hue per agent.
- Agent view: families (`role ×N`) start open when every agent fits the 20-row body, so a run lists each agent and its steps; bigger runs still fold them, and a click flips either way.
- End labels never run past the lane: a duration, cost and Slowest/Costliest badge that would be cut at the right edge slides back over its bar's tail. Labels sit on the surface, so connectors and event lines stop at them instead of striking through the cost.
- Event lines draw behind the rows, with the gridlines; their labels stay on top.
- A pause band's label leads with its length ("45.0 min Paused: …"), so a narrow band keeps the number when the reason is cut. Hosts can drop the duration from `FlowPause.label`.

## 0.21.4

- Agent view: a host's `renderIcon` mark leads the row's second line instead of taking a third line that overflowed the 40 px row into the next agent's name.

## 0.21.3

- A live trace's body fits its rows and grows as rows arrive instead of holding the full height, so a short live run leaves no empty band under its last row. It still never shrinks while live.

## 0.21.2

- Agent view: the Slowest badge ranks only agents with a parent; the root spans the whole run by construction and always won (hard-code audit D16).

## 0.21.1

- `FlowPause.detail`: the full reason shows on hover and focus of the band's label, so the band prints only a few words.
- Clicking the event you jumped to lets go of it, and clicking a pinned mark again closes its card, so no re-click is a no-op.
- `FlowSpan.costBound`: a span's cost can be a floor; spans inherit a trace's `costBound: 'lower'`, so per-agent and family costs from the same rule as the run print "≥" in end labels and cards.

## 0.21.0

- `Gap` (react): one reading against its target band, and an optional stretch band, on a log or linear scale. A measured value is a dot; a bound is an open arrow pointing where the true value lies. A dashed span runs to the nearest target edge, and every mark has a tooltip. For a metric's distance from its paper number, as in a bar strip.

## 0.20.3

- The card of a member of a folded family takes the family's hue, so its dot matches the lane.
- Connectors draw under the rows, so end labels and Slowest/Costliest badges sit above them.

## 0.20.2

- Agent rows count their turns and tool calls from the spans, not the merged display marks, so the counts no longer change with zoom; a trace without `toolCalls` keeps the dash during playback (both from Codex review on #30).
- Agent view: three or more consecutive steps of one kind and name fold into one row ("15 model calls"), each step a mark in its bar. Tool steps carry a generic identity glyph by name (terminal, file, pencil, lens, globe, branch). The playhead stays in sight at rest. End labels sit above connectors. The card's dot takes the lane's drawn hue. The Cost tile is left out when no cost source exists. Light bars carry the full hue (tool steps 62%).
- Event track: the event a reader jumps to keeps its label up on the axis and its dot reads pressed, so the jump says where it went.
- `FlowTrace.costBound: 'lower' | 'upper'` marks `costUsd` as a floor ("≥") or a ceiling ("≤"); it replaces 0.20.1's `costUpperBound` flag, which `otlpFlowTrace` now writes as `costBound: 'upper'`.
- `FlowTrace.toolCalls` is optional: absent shows a dash with its reason, never "0". `summary={false}` drops the stat strip for a page with its own stat row.
- Agent view: one faint curved elbow per spawn at rest, in the agent's hue, at full strength for the agent under the pointer, pinned or focused.
- Agent view: the kind key sits directly above the lanes.
- Agent view: agents sharing a role (a name that differs only by a trailing counter) fold into one family row, `memscale-engineer ×6`, whose bar carries every member's work in its member's hue; its chevron or a click opens the members beneath it.
- Agent view: every agent row has a second line saying how it ended and how much it did (`failed · 3 turns · 412 tool calls`; a family: `6 agents · 4 failed`), after the model when agents differ.
- Agent view: the turn that ended a failed agent carries the failure glyph inside the bar, and retries keep theirs.
- Agent view: an agent's chevron opens its own steps (turns and tool calls) nested beneath it, with their icons, end labels and a summary line, instead of switching to the steps view.
- Agent view: every top-level row takes the next hue slot, so no two families share a hue; dark fills carry 94% of the hue; spawn elbows rest at 60%.
- Agent view: a family row keeps one hue, its members alternating shades of it, and its end label shows the family's duration and cost (a floor, "≥", when some members recorded none).
- Agent view: the card docks under the lanes instead of covering the plot; the scrubber track shows its progress.
- Cards: a zero-length step gets no step line.
- Agent view: when every agent runs the same model, the headline names it once and the rows leave it out.
- Agent view: a failed turn draws like any turn and the warning by the name is muted; the agent's failure shows once, by its name and its end label.
- Live: the body keeps its full height as agents arrive, so the page below does not shift.
- Light theme: bars carry 88% of the agent hue (tool steps 46%).
- `live.css`: meter key values use weight 600, so live charts keep to the 400/600 pair.
- Demo harness: live replay sums run totals from the calls finished so far; the motion recording is captured in its own folder.

## 0.20.1

- `HBars`: every bar answers a hover with its label and value, or the row's own `title` (from disco-evolve-play's #28).
- `live.css` sizes are px on the 12/14 type scale with 4 px gaps instead of em, so hosts no longer pin them in their own scopes.
- `otlpFlowTrace` sets `costUpperBound` when no priced call splits cached from fresh input (cli-bridge), and the strip shows the list cost as "≤$x" with the reason, instead of "≈".
- Agent view: a key names each mark (Model call, Tool call, Waiting, Handoff, Failed turn), listing only kinds the run has.
- Agent view: a failed turn keeps its failed outline without a × glyph; one warning mark by the agent's name says it failed (blind judges: "red x's everywhere").
- `description` puts one line beside the title, such as the run's goal, so the view opens on what the run was for.
- Light theme: bars carry 58% of the agent hue (tool steps 30%).
- Card titles wrap between words, never at a hyphen.

## 0.20.0

### Minor Changes

- The agent view shows the same stat strip as the steps view (Duration, Cost, Tokens, LLM calls, Tool calls, Errors); its headline keeps only the agent count and parallel speedup. Its end-label gutter is 176 px so a badge fits beside the duration.
- Zoom-to-span on click zooms at most 8x, so pinning a sub-second step on a day-long trace keeps its neighbours in view.
- The view toggle's shown option is disabled (a state, not a control), so clicking it is never a dead click.
- `FlowTrace.pauses` draws a labelled hatched band across every row for an interval when nothing ran ("Paused 4h40m: host guard cancelled workers"), never blank space. `FlowSpan.marks` puts moments on a bar, such as a restart (an amber notch), without changing the span's state or outcome.
- Light theme: bar fills carry 42% of the agent hue (was 24%), tool steps 22% (was 12%), outlines the full hue, so agents stay distinct on white.
- Bars take their agent's hue by default (`agentFill="agent"`); steps and handoff elbows share it, and the outcome moves to the row dot, the legend and the crash glyph. Pass `agentFill="outcome"` for the previous fill.
- Motion: arriving bars grow from their start and their rows unfold in a 20 ms stagger (first paint, live spans, an unfolded branch); a bar that finishes settles and lands its end label; live bars grow with the clock. Keyed to the row set, so scrolling never replays it; `prefers-reduced-motion` turns it off.
- `selectedId` and `onDeselect`: the host's selection (such as the agent whose transcript is open) lifts its row with an accent edge and dims its peers in the agent view; a pinned card only highlights its row; Escape closes the card and clears the selection.
- Bars, segments and end labels sit 8 px from the row edge on the 4 px grid: 24 px agent bars in 40 px rows, 20 px step bars in 36 px rows, phone lanes at 20 px under the name.
- Time travel hooks: `onTimeChange(t | null)` reports the time the reader moved to (`null` while following live or showing the whole trace). Markers also draw as event dots on the axis; clicking one, or pressing N or P, moves the cursor to the next or previous event. `FlowMarker` adds `kind`, `href` and the `warn` tone.
- Cost is never "Unknown" when partly known. `otlpFlowTrace` reports the priced floor with `costCoverage` (`{ priced, total }`) instead of dropping the total when one call lacks a price; the waterfall shows `≥$4.12` with "38 of 41 model calls priced". `FlowTrace.billedUsd` shows the real charge beside a list price ("≈$4.12 · $0.00 billed"). A value with no source at all shows "—", and its tooltip names the missing source.
- `otlpFlowTrace` counts a turn span marked `cli_bridge.usage.scope = sum_of_children` (cli-bridge per-call usage) for display only: totals, prices and the model-call count come from its call spans, so tokens are not counted twice.
- The span card leaves out Cost and token cells nobody recorded (no "Unknown" or dash), and shows the span's `facts` cells, so a host can show billed amounts or partial counts there.
- In the agent view a click on an agent's row (its name or empty track) selects it and calls `onSelect`, as a bar click does; before, only the bar or Enter did.
- The agent view prints each agent's duration and cost at its bar end and marks the slowest agent and the costliest (when two or more are priced), as the Steps view does for steps.
- In the agent view, the waiting time between an agent's steps is hatched in its outcome tone, under the thinking (full tone) and tool (dim tone) segments.
- FigureView type sits on the 12/14/18/32 scale with weights 400/600 (lede 15 to 14 px, read line 13 to 12 px, finding weight 650 to 600, plot numbers 15 to 14 px), line heights on the 4 px grid, and table cells pad 8 px.
- SVG chart text is never below 12 px: axis ticks, point badges, target and verdict-key labels, event labels, heatmap heads, and phone lane labels move from 10 or 11 px to 12 px (latency-range row labels to 12/14), measured at the size they draw so collision and wrap logic stay exact.
- The waterfall follows the host's light or dark theme (`data-theme` or the `light`/`dark` class) rather than the OS, so a light page on a dark OS no longer shows dark-theme muted text (2.4:1). Bars center by `top` instead of a negative margin.
- The agent timeline fits a 17-agent run in a 945 px viewport: 40 px rows (name and a one-line subtitle), with play, speed and the time axis above the lanes.
- `agentFill: 'agent'` colors each agent bar by the agent's own hue, with the outcome on the row dot and the legend; the default `'outcome'` keeps outcome fill.
- A card opened on a segment inside an agent bar shows the agent's duration, facts and cost, then the segment as one line ("Tool call · 4m 31s").
- The outcome legend keeps one order on every page: ok, warn, failed, then neutral tones.
- The agent card's title wraps to two lines, and the card's sentence line shows only what the span did (`output`).

## 0.19.0

### Minor Changes

- `FlowSpan.facts` (up to three `{ label, value }`) adds host facts, such as releases or commits, as cells in the span card.
- The agent view shows each agent's `detail` as a muted subtitle under its name.
- Agent-view handoff connectors rest at 30% opacity; the hovered, pinned or focused agent's connectors draw at full strength.
- A hover card no longer takes the pointer, so it never covers the next bar: every bar opens its card (only a pinned card is interactive).

## 0.18.2

### Patch Changes

- The agent card shows the agent's outcome label as its status pill (in the outcome's color), the agent span's `detail` (such as the outcome sentence, harness and model) under the name, and a Started cell. The sentence line shows what the span did and is left out rather than repeating the agent's name.

## 0.18.1

### Patch Changes

- Stacked agent names (below 900 px) sit above the handoff connectors: rows place by `top` there, so a row is no longer its own stacking context, and the name, dot and alert share one surface-colored backing.
- The outcome legend adds a "Failed step" key with its count when an agent's marks include failed steps, so a failed step inside a finished agent no longer reads as a failed agent.

## 0.18.0

### Minor Changes

- `FlowSpan.outcome` (`FlowOutcome`: `{ tone: 'ok' | 'neutral' | 'failed' | 'warn', label }`) is the host's verdict on an agent, such as shipped or crashed. It colors that agent's lane (dot, bar and marks), and the header draws one legend item per label with its count.
- An agent bar with no child marks takes its lane color instead of a neutral grey, so a trace of bare agent spans still says which bar is whose.
- The agent view shows 20 rows before it scrolls (`maxHeight` still overrides; steps keep 640 px).
- Marker labels thin out where they would collide (every line stays) and flip to the left of their line at the right edge.

## 0.17.1

### Patch Changes

- The agent view fits long runs: its label column fits the longest agent name, capped at 28% of the width (was a fixed 240 px up to 42%), and below 900 px each agent's name sits on its own line above a full-width lane, so nothing truncates on a phone or tablet.
- The agent view's card is a compact tooltip: the agent and its outcome, two or three recorded values (time, tokens, cost) and one sentence. The mark under the pointer lifts.
- FlowWaterfall type uses four sizes (12, 14, 18 px) and two weights (400, 600); its padding, margins and gaps sit on the 4 px grid.

## 0.17.0

### Minor Changes

- `FlowWaterfall` takes `onSelect(span)`, called when a row is opened or a bar is pinned, so a host can open its own drill-down; the built-in behavior still runs.
- `FlowWaterfall` takes `markers`: labelled instants (`{ at, label, tone }`, `FlowMarker`) drawn as dashed lines across the rows on the trace clock, such as releases.

## 0.16.0

### Minor Changes

- `FlowWaterfall` gains the agent timeline (`defaultView="agents"`): one row per agent, elbow handoffs out and back, hatched waiting, retry and failure glyphs, and the measured speedup over sequential. Expanding an agent opens the span view.
- The span view virtualizes (5,000 spans scroll at 58+ fps), pins ancestors, labels bars with duration and recorded cost, shows a span card on hover (pinned on click), zooms by wheel, keys and buttons, zooms to a narrow span on select, and carries a scrub track over the whole trace. Growth and playback move bars through CSS variables, without React renders per frame.
- `otlpFlowTrace` and `parseOtlpJsonl` read the `traces convert` OTLP-JSONL contract for every harness, joining agents in separate traces on their spawn calls; `catalogPrice` prices model calls from a model catalog at runtime, labelled list price.
- `FlowSpan` adds optional `detail`, `icon`, `costUsd`, `promptTokens`, `completionTokens`, `input`, `output`, `retryOf` and `handoffTo`; `FlowTrace` adds `costBasis`. Existing traces render unchanged in meaning; the summary now formats durations as `7m 11s` and token totals as `754.4k` with the exact count in the title.

## 0.15.1

### Patch Changes

- A time axis never repeats a label: of two ticks that format the same (two times on one day under a day format), the first stands. The Discovery play climb printed "Oct 20 Oct 20 Oct 20".
- A point label whose neighbours take both sides, as on a dense run of releases, is placed above its point before it is dropped, so the first and last releases of a flat line keep their names.

## 0.14.0

### Minor Changes

- `Events` draws recorded instants (restarts, deploys) on one time axis: a tick per event in the window, evenly spaced axis labels, and each tick titled with its time on hover. The admin portal drew this strip by hand.

## 0.13.0

### Minor Changes

- `Spark` honors any positive `max`, so a per-minute error rate of 0.02 fills the row instead of lying flat under a floor of 1; the default stays 1 for shares. With `label` it is an image with that name, and hovering reads the nearest point through `format` and an optional `time` formatter, with a dot on the line.

## 0.12.2

### Patch Changes

- `Lines` titles its crosshair tooltip with the caller's `axis` formatter when one is given, so the tooltip and the time axis read the same clock; it printed UTC `MM-DD HH:MM` beside a local `04:30 PM` axis.

## 0.12.1

### Patch Changes

- `StackedBarChart` axis ticks are round numbers: the axis runs to the tightest top reachable in three to six steps of 1, 2, 2.5 or 5 times a power of ten, so a `$0.0028` peak reads `$0`, `$0.001`, `$0.002`, `$0.003` instead of `$0.0021` and `$0.00070`. Dense bucket labels stay horizontal and every Nth one is drawn so none overlap; the rotated labels fell outside the 32px bottom margin.

## 0.12.0

### Minor Changes

- One palette with fixed meanings. `ok` attempts are the status green (they were blue, the current checker's hue), `lost` is cyan (it was green), and `other` has its own grey beside `aborted`'s. Checker hues are blue (current), magenta, cyan and violet, none of them a status colour: a play's first checker was green, so 17c's 29 failing magnetar-rust rows read as passes. `ENDING_ORDER` and `ENDING_COLORS` name how a run ended (solved green, not solved slate, died red, stalled amber, cancelled grey, live blue, never started hatched) for every view that colours runs. The palette check passes in both themes.
- A failing verdict recorded without a value is a neutral ring in the strip under the plot, not an outline in its checker's hue.
- Rulings never merge into one rule with a `(+1)` label: each ruling made or kept a check, so each keeps its own rule and label. Group bracket labels are drawn over event rules, so a rule no longer strikes through a run's span (`10-19 03:2.7Z`).

## 0.11.0

### Minor Changes

- `unitDotLayout` packs one dot per item in a rectangle per group, the rectangles a squarified treemap sized by count, and React `DotMap` draws thousands of such dots (or a semantic map's points) on one canvas with wheel and pinch zoom, drag to pan, keyboard steps, grid hit tests and one fill per colour. A lens is a palette index per point, so recolouring needs no new layout. `DOT_MAP_CATEGORIES` names the first three categorical hues and a neutral "other".

## 0.10.0

### Minor Changes

- Figures can be drawn at their container's width. `timeSeries`, `smallMultiples` and `timeline` take `width` (at least 720, the default) for the wide render, and React `FigureView` takes a function `(width) => Figure` that it calls with its measured width in 32 px steps. `TimelineView` draws this way. On a 1,300 px page a release climb or an agent timeline keeps its 11-12 px labels and marks instead of being scaled up 1.8× from 720 px, and a 660 px panel no longer falls back to the phone render because its figure was fixed at 720.
- `timeSeries` takes `legend: false` to leave out the series legend when the caller names its series itself, such as a checker legend above the plot. The verdict key stays.

## 0.9.1

### Patch Changes

- `timeSeries` sizes its y gutter to fit the strip name, so a long `y.strip` such as `undecided / unscored` is no longer cut off at the left edge. A strip name too long for the phone chart is refused, the same way an over-long y label is.

## 0.9.0

### Minor Changes

- A point can carry what a release check recorded, not only a value: `verdict` (a pass is filled, a fail outlined, an undecided verdict dashed), `count` (`×n`), `firstAt` and `lastAt` (hover and table), `comparable` (`*` when false, `?` when unknown), a status `glyph` (`check` for a solve, `cross` for a failing candidate), its own `marker` shape and a short `label` such as `9/15`. A point with a verdict and no value goes in a strip under the plot (`y.strip` names it) and is never drawn at a height. Badges are placed after every mark and skipped where they would cover one; a key under the legend names the forms the data uses, with `markers` naming the shapes (`{ circle: "check", diamond: "gate" }`).
- `timeSeries` takes `y.scale: "log"`, recorded `y.targets` (a shaded target band or a dashed stretch band, a line when `from` equals `to`) and caller-named `y.ticks`, such as check stages. `x.categories` makes x ordinal: weighted columns, several points per column spread across it, every full-width column labelled (turned 40° when level labels do not fit), and band bounds that name a category cover its column.
- Bands gain `group`, a labelled bracket above the plot with a rule at each inner edge (a group may cover one position). An `event` mark whose `source` is `gap` stays off the data and takes a label row only after every other mark.
- A row's `colorIndex` draws it in a fixed checker hue (0 is the current checker; past the fourth it is muted), and its dash follows the same index.
- `smallMultiples` panels take `scale`, `targets` (named in a key under the panel title) and, on a shared x axis, their own `unit` and `format`; the figure takes `x.categories`, `columns`, `connect: false` and `markers`.
- `TickOutcome` gains `lost`, a turn the platform lost without a kill. Attempt outcomes and checkers have one palette, exported as `OUTCOME_ORDER`, `OUTCOME_COLORS`, `checkerColor` and `CHECKER_HUES`, and defined once in `figure.css` as `light-dark()` pairs that follow the page's `color-scheme`. Both pass the dataviz palette validator on the light surface and on #161616 (`node scripts/palette-check.mjs <validate_palette.js>`). Timeline ticks take the outcome palette.

## 0.8.0

### Minor Changes

- `timeline` draws an agent tree over time. Lanes take `parent` and `depth` and draw under their parents with connectors; `ticks` draw each recorded attempt coloured by outcome (`ok`, `quota`, `rate-limit`, `oom`, `refused`, `aborted`, `other`) with ok and failed counts at the lane's end; `detail` carries the caller's hover facts; `collapsed` folds subtrees, and React `TimelineView` wires the fold toggles.
- The `timeline` window defaults to the extent of the data, not a later deadline; marks past the window are named at its edge with their distance, and bands are clipped. Marks with a `lane` draw on that lane only.
- Marks gain `release`, `steer`, `ruling` and `wake` kinds with head shapes, a `verdict` colour and a `source`; bands gain `blocked` for system-wide walls such as a quota window.
- Axis and mark labels no longer overlap at 720 or 358 px on `timeline` and `timeSeries`: measured clock steps on `timeline`, evenly spread recorded positions on `timeSeries`, and mark labels in rows above the data, merged where marks share a place. `timeSeries` moves its plot down by the label rows it uses; x positions are unchanged.

## 0.7.0

### Minor Changes

- Add an optional caller-owned `description` on `StackedBarChart` buckets, appended to the bar name, the single live readout and the pointer tooltip, so consumers announce values the chart cannot derive (such as request counts) without a second live region.

## 0.6.0

### Minor Changes

- Add recorded `marks` and `bands` to static `timeSeries` and React `Lines`, listed in the table and under the plot.
- Add the static `timeline` figure and multi-span `lanes`, `marks` and `now` on React `Gantt`; open spans run to `now`.
- Add `segments` on React `Meter`; hatch the untraced remainder and `phaseWaterfall`'s unaccounted leaves.
- Add the static `smallMultiples` figure with hatched no-data panels and early-end marks, and React `FigureView` to embed any static figure.
- Give series a second channel: dashes and marker shapes on static `timeSeries` and React `Lines`.

## 0.4.0

### Minor Changes

- 74c372e: Add reusable React renderers and CSS for live operational charts, with caller-owned labels, colors, links, and actions.

## 0.3.1

### Patch Changes

- e012234: The canonical surface ladder is GTM's. Dark is indigo-lifted (`#0a0a14` canvas, `#191826` card, `#221f33` nested, `#2c2942` overlay, `#2a293d` hairline); light is a cool `#eceef3` canvas with white paper, `#f1f2f7` wells and a `#c7c6d6` hairline; light syntax uses GTM's palette. Every product on the default theme now renders GTM's surfaces without restating them, and `tangle-dark` repeats the new spine. Ink stays achromatic and surfaces stay below 0.1 chroma, so the accent still signals interaction. Charts regenerates its CSS from the new tokens.

## 0.3.0

### Minor Changes

- e019ec2: Extract Intelligence's waterfall timing, axis and row primitives for use by trace viewers and recorded runs. Preserve timestamp offsets, clipped-span markers, and caller-owned hierarchy, selection and failure semantics.

## 0.2.0

### Minor Changes

- 9e54159: Add the isolated, optional React entrypoint with the Agent App extent sparkline and the stabilized Platform stacked-bar renderer. Preserve the dependency-free static root and figure.css; leave application data mapping, aggregation, currency and portal tooltips outside Charts.

### Patch Changes

- a8e787f: Size trajectory axis gutters from their formatted labels so units remain visible on phones.
- 4fc2643: Refuse formatted trajectory labels that leave no room for a valid phone x axis.

## 0.1.13

### Patch Changes

- c0ac043: Make plot presentation labels at least 14px and numeric axes 15px, retain readable phone SVG dimensions with keyboard scrolling, and reserve wide-chart gutters for enlarged labels. Existing report and chart presentation outputs remain unchanged.

## 0.1.12

### Patch Changes

- 01a2deb: Add plot presentation without visible method or data controls, retaining complete accessible tables and larger vertical-axis tick labels. Existing report and chart presentation outputs remain unchanged.

## 0.1.11

### Patch Changes

- 7fc069e: Add input-ordered scalar bars and recorded trajectories with explicit domains, observation counts and missing-value gaps. Reuse vertical rate geometry without changing existing rate figures or inferring ranks, intervals or scores.

## 0.1.10

### Patch Changes

- bb7d7de: Add a vertical rate chart with explicit model and harness identities, a full percentage axis, and hover and keyboard details. Add a chart-first figure presentation with supporting data and method in a closed disclosure. Default report plots and interpretation stay unchanged.

## 0.1.9

### Patch Changes

- ec66e0e: Show the cost-per-pass range, identify estimated costs, and explain the required improvement in comparison findings.

## 0.1.8

### Patch Changes

- 7c17f1d: Describe supported effects as pairwise comparisons and identify the shared tasks passed by every setup.

## 0.1.7

### Patch Changes

- d7c1194: Label comparison intervals as the oriented difference, so an unsupported registered direction does not read as a winner.
  Place the pair count below wrapped comparison labels on phones, so the labels remain readable.
  Keep the zero reference inside each phone plot instead of crossing its label.

## 0.1.6

### Patch Changes

- 3b323a4: Label rate interval counts as attempts instead of implying an independent sample size.

## 0.1.5

### Patch Changes

- 859a51a: Allow unranked rate figures to retain explicit input order with neutral findings.

## 0.1.4

### Patch Changes

- 1ce585f: Preserve unmeasured and flagged attempts in non-tier task matrices.
  Show those counts in the accessible table and refuse overlapping observation counts.

## 0.1.3

### Patch Changes

- 720de9a: Normalize the shared neutral palette and regenerate standalone chart tokens so charts follow the palette. Make user message cards wrap in narrow layouts.

## 0.1.2

### Patch Changes

- dc84d1c: Update every dependency to its latest release and build with tsdown on TypeScript 7.
  `@tangle-network/ui` now accepts `@nanostores/react` 2 as a peer, moves to lucide-react 1 and marked 18, and drops the unused `react-pdf` and `@radix-ui/react-toast` dependencies.
  Export paths are unchanged; internal chunk file names differ.

## 0.1.1

### Patch Changes

- c5984db: Keep task-clustered bootstrap marks within the producer's bootstrap estimate class while retaining Wilson uncertainty on eligible descriptive rates.
  Identify omitted intervals and show unknown costs as unknown.
  Include interval method and sample size in chart data tables and point descriptions.
  Refuse malformed source counts and intervals, and suppress unsupported rank claims.
