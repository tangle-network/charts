import { type CSSProperties, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GraphPositionProvider, useGraphPositions } from './graph-position'
import { GraphPlaybackProvider } from './graph-playback'
import { statusMeta } from '@tangle-network/ui/run/status-meta'
import { SegmentedControl } from '@tangle-network/ui/primitives'
import { finiteNumber, type FlowMarker, type FlowSpan, type FlowTrace, reportedCount, sumReportedCounts } from '../flow-trace.js'
import { FlowBody, ROW_HEIGHT } from './flow-waterfall-body.js'
import { SpanCard } from './flow-waterfall-card.js'
import { teamChangeTimes, usePlayback, useTraceClock } from './flow-waterfall-clock.js'
import { FailGlyph, SearchGlyph, TraceGlyph } from './flow-waterfall-icons.js'
import { PlaybackBar } from './flow-waterfall-playback.js'
import {
  quietActivity, restartCount, agentViewRows, criticalPathIds, defaultOpenFamilies, busyMs, drawnRow, costSummary, type FlowWaterfallRow, flowWaterfallRows, formatCount, formatSpanDuration, latestChange, slowestRow, spanFailed, spanRunning,
  traceAt, visibleFlowWaterfallRows,
} from './flow-waterfall-model.js'
import { HoverCard, HoverCardContent } from '@tangle-network/ui/primitives/hover-card'
import { type FlowView, segmentText } from './flow-waterfall-row.js'
import { toolLabel } from './agent-graph/naming.js'
import { type ViewWindow, useZoomWindow } from './flow-waterfall-time.js'
export type { FlowView } from './flow-waterfall-row.js'
const LANE_PAD = 12
const AGENT_ROWS = 20
const UNFOLD_ROWS = 12
const END_LABEL_GUTTER: Record<FlowView, number> = { spans: 120, agents: 176, graph: 176 }
const NAME_WIDTH: Record<FlowView, number> = { spans: 320, agents: 240, graph: 240 }
export interface FlowWaterfallProps {
  trace: FlowTrace
  /** Extend running spans between incoming snapshots. Inferred from span status by default. */
  live?: boolean
  /** Epoch-ms origin when the producer supplies one; otherwise advance from the latest snapshot. */
  startedAt?: number
  /** Accessible name also distinguishes multiple waterfalls on one page. */
  label?: string
  /** Fold all branches on first mount for large traces; search still reveals matches. */
  defaultCollapsed?: boolean
  /** `agents` shows one row per agent (the agent timeline); expanding a row opens the full span tree. */
  defaultView?: FlowView
  /** Host graph rendered by the same view control, retaining the trace clock and selection. */
  graph?: ReactNode
  /** Actions for the graph view. Keep them in the toolbar so they wrap with
   * the view control instead of covering the graph's own status filters. */
  graphControls?: ReactNode
  /** Show the shared clock when the host renders the graph at the reported playback position. */
  graphPlayback?: boolean
  /** Run-wide actions that stay available across views, such as usage and activity. */
  headerActions?: ReactNode
  /** Shared feed after the active view, kept mounted across Agents, Steps and Graph. */
  latestEvents?: ReactNode
  /** Host brand marks by span; the inspector draws kind glyphs without it. */
  renderIcon?: (span: FlowSpan) => ReactNode
  /** Scroll height of the rows; the tree is virtualized beyond it. Defaults to 20 agent rows, or 640 px of steps. `fill` grows the
   *  waterfall to its container's height (give the container one): the rows take whatever the header and key leave. */
  maxHeight?: number | 'fill'
  /** No border or radius, for a host that embeds the waterfall full-bleed in its own surface. */
  frameless?: boolean
  /** Called with the selected span when a row or bar is activated. */
  onSelect?: (span: FlowSpan) => void
  /** With onSelect, open the host reader on every activation. Keep hover previews and the current zoom. */
  externalAgentReader?: boolean
  /** Labelled instants, such as releases, drawn across the rows and as event dots on the axis; click or N/P jumps to one. */
  markers?: FlowMarker[]
  /** The time the reader moved to, in trace ms; `null` when following live or showing the whole trace. */
  onTimeChange?: (t: number | null) => void
  /** Controlled trace-relative playhead; null shows the whole retained trace or follows live. */
  position?: number | null
  /** How an agent lane reads. Every lane is a faint lifetime track with its steps in one ink. `outcome` (default): a failed lane
   *  takes the danger tint and an end mark, a running lane the live edge, a finished one stays neutral. `muted`: state on the row
   *  dot only. Identity pairs each agent name and its observed steps with a series color. */
  agentFill?: 'muted' | 'outcome' | 'identity'
  /** One line beside the title saying what the run was for, such as its goal. */
  description?: string
  /** The row the host has selected, such as the agent whose transcript is open: it lifts and, in the agent view, its peers dim.
   * A pinned card alone only highlights its row, so the rest of the run stays readable around it. */
  selectedId?: string
  /** Escape clears the host's selection, after closing any open card. */
  onDeselect?: () => void
  /** Show the stat strip (default); a page with its own stat row passes false. */
  summary?: boolean
  /** Mark the steps on the chain that gates the trace's end. */
  criticalPath?: boolean
  /** Controlled search text; pass with `onQueryChange` to keep it in the host's state, such as the URL. */
  query?: string
  onQueryChange?: (query: string) => void
  /** Controlled folded span ids; pass with `onCollapsedChange`. Overrides `defaultCollapsed`. */
  collapsed?: ReadonlySet<string>
  onCollapsedChange?: (collapsed: ReadonlySet<string>) => void
  /** Controlled time window, `null` for the whole trace; pass with `onZoomChange`. */
  zoom?: ViewWindow | null
  onZoomChange?: (zoom: ViewWindow | null) => void
  /** Replaces the built-in search match (name, model, kind, status), such as to search the host's attributes. */
  matchSpan?: (span: FlowSpan, query: string) => boolean
}
/** State the host may own: its value wins when given, and every change is reported either way. */
function useHostable<T>(value: T | undefined, onChange: ((next: T) => void) | undefined, initial: T | (() => T)) {
  const [own, setOwn] = useState(initial)
  const current = value === undefined ? own : value
  const latest = useRef(current)
  latest.current = current
  const report = useRef(onChange)
  report.current = onChange
  const controlled = value !== undefined
  const set = useCallback((next: T | ((previous: T) => T)) => {
    const resolved = typeof next === 'function' ? (next as (previous: T) => T)(latest.current) : next
    latest.current = resolved
    if (!controlled) setOwn(resolved)
    report.current?.(resolved)
  }, [controlled])
  return [current, set] as const
}
/** The inspected span and its real DOM anchor; UI owns floating geometry and hover intent. */
interface CardState { target: string; lane?: string; pinned: boolean; anchor: { contextElement: HTMLElement; getBoundingClientRect: () => DOMRect } }
/** The value at least half of several agents share, if one does. */
function usual(values: readonly (string | undefined)[]): string | undefined {
  const counts = new Map<string, number>()
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
  const [top, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? []
  return values.length > 1 && n !== undefined && n >= 2 && n * 2 >= values.length ? top : undefined
}
interface SummaryCell { name: string; value?: string; title?: string; lead?: boolean; change?: boolean }
/** What a trace counted. A cell without a value was not recorded; a recorded zero keeps its 0. */
function countCells(trace: FlowTrace, replay = false): [SummaryCell, ...SummaryCell[]] {
  const cost = costSummary(trace.costUsd, trace)
  const tokens = sumReportedCounts([trace.promptTokens, trace.completionTokens])
  const count = (name: string, value: number | undefined): SummaryCell => ({ name, value: value?.toLocaleString() })
  return [
    { name: cost.label, value: finiteNumber(trace.costUsd) === undefined && finiteNumber(trace.billedUsd) === undefined ? undefined : cost.value, title: cost.title, lead: true },
    { name: replay ? 'Tokens in finished steps' : 'Tokens', value: tokens === undefined ? undefined : formatCount(tokens), title: tokens === undefined ? undefined : `${tokens.toLocaleString()} tokens` },
    count(replay ? 'Model steps' : 'Model calls', reportedCount(trace.modelCalls)),
    count(replay ? 'Tool steps' : 'Tool calls', reportedCount(trace.toolCalls)),
    count('Errors', errorCount(trace)),
  ]
}
function errorCount(trace: FlowTrace): number | undefined {
  if (trace.errors !== undefined) return reportedCount(trace.errors)
  return trace.spans.filter(span => spanFailed(span) && span.kind !== 'pipeline').length || trace.spans.filter(spanFailed).length || undefined
}
/** The summary strip: as of the playhead while scrubbing, the producer's totals otherwise. The prominent places go to what was
 * recorded: without a cost, the newest change takes its place, and the counts nobody recorded share one line. A count that any of
 * the `totals` has keeps its cell while the playhead is before its first value, so scrubbing never moves the strip. */
function summaryCells(observed: FlowTrace, totals: readonly SummaryCell[][], replay: boolean, durationMs: number): SummaryCell[] {
  const counts = countCells(observed, replay).map((cell, index) => ({ cell, recorded: cell.value !== undefined || totals.some(cells => cells[index]!.value !== undefined) }))
  const missing = ['cost', 'tokens', 'model calls', 'tool calls', 'errors'].filter((_, index) => !counts[index]!.recorded)
  const change = counts[0]!.recorded ? undefined : latestChange(observed.spans)
  return [
    { name: 'Duration', value: formatSpanDuration(durationMs), lead: true },
    ...(change ? [{ name: `Last change at ${formatSpanDuration(change.at)}`, value: `${toolLabel(change.name)} ${change.change}`, title: `${change.name} ${change.change}`, lead: true, change: true }] : []),
    ...counts.filter(({ recorded }) => recorded).map(({ cell }) => cell),
    ...(missing.length ? [{ name: 'Not recorded', value: missing.join(', '), title: counts[0]!.recorded ? undefined : counts[0]!.cell.title }] : []),
  ]
}
const TONE_ORDER = ['failed', 'warn', 'live', 'neutral', 'ok']
/** The agent view's key: steps in ink over a lifetime track. Lanes without step telemetry are said once, only when there are any. */
function LaneLegend({ agents, identity, compact }: { agents: FlowWaterfallRow[]; identity: boolean; compact: boolean }) {
  const silent = agents.filter(row => row.own.length === 0 && !row.hasAgents).length
  return <ul className="fw-legend fw-kinds" aria-label="Key">
    <li><span className="fw-swatch-ink" aria-hidden />{identity ? compact ? 'Timed step' : 'Step by agent' : 'Step'}</li>
    <li><span className="fw-swatch-track" aria-hidden />
      {silent > 0 ? <span title="These agents reported no model or tool steps, so only their lifetime is drawn">
        {compact ? `${silent} lifetime only` : `Lifetime · ${silent} without step telemetry`}
      </span> : 'Lifetime'}
    </li>
  </ul>
}
function MarkerLegend({ markers }: { markers?: FlowMarker[] }) {
  if (!markers?.length) return null
  const kinds = [...new Set(markers.map(marker => marker.kind ?? 'event'))]
  const name = kinds.length === 1 ? `${kinds[0]![0]!.toUpperCase()}${kinds[0]!.slice(1)}` : 'Event'
  return <ul className="fw-legend fw-kinds" aria-label="Markers"><li><span className="fw-swatch-event" aria-hidden />{name} <b>{markers.length}</b></li></ul>
}
function OutcomeLegend({ agents, selected, onFilter, neutral }: { neutral: boolean; agents: FlowWaterfallRow[]; selected: string | null; onFilter: (label: string) => void }) {
  const items = new Map<string, { tone: string; ring?: boolean; count: number }>()
  for (const row of agents) {
    const outcome = row.span.outcome
    if (!outcome) { const unknown = items.get('Unknown') ?? { tone: 'neutral', ring: true, count: 0 }; unknown.count += 1; items.set('Unknown', unknown); continue }
    const item = items.get(outcome.label) ?? { tone: outcome.tone, ring: outcome.ring, count: 0 }
    item.count += 1
    items.set(outcome.label, item)
  }
  if (items.size === 0) return null
  const restarts = agents.reduce((sum, row) => sum + restartCount(row), 0)
  const failedSteps = agents.reduce((sum, row) => sum + row.own.reduce((n, mark) => n + (mark.kind === 'failed' ? mark.count : 0), 0), 0)
  return <ul className="fw-legend" aria-label="Outcomes">
    {neutral && !items.has("Unknown") && <li><button type="button" aria-pressed={selected === null} onClick={() => onFilter("__all")}><span className="fw-swatch" data-tone="0" data-outcome="neutral" data-ring aria-hidden />All outcomes <b>{agents.length}</b></button></li>}
    {[...items].sort(([a, x], [b, y]) => TONE_ORDER.indexOf(x.tone) - TONE_ORDER.indexOf(y.tone) || a.localeCompare(b)).map(([label, item]) => <li key={label}><button type="button" aria-pressed={selected === label} onClick={() => onFilter(label)}><span className="fw-swatch" data-tone="0" data-outcome={item.tone} data-ring={item.ring || undefined} aria-hidden />{label} <b>{item.count}</b></button></li>)}
    {restarts > 0 && <li><button type="button" aria-pressed={selected === "__restarts"} onClick={() => onFilter("__restarts")} title="Show agents with recorded restarts"><span className="fw-swatch-restart" aria-hidden />Restarts <b>{restarts.toLocaleString()}</b></button></li>}
    {failedSteps > 0 && <li><button type="button" aria-pressed={selected === "__errors"} onClick={() => onFilter("__errors")}><span className="fw-swatch-step" aria-hidden><FailGlyph /></span>Failed step <b>{failedSteps}</b></button></li>}
  </ul>
}
function ViewControl({ view, graph, onChange }: { view: FlowView; graph: boolean; onChange: (view: FlowView) => void }) {
  const options: { value: FlowView; label: string }[] = [{ value: 'agents', label: 'Agents' }, { value: 'spans', label: 'Steps' }]
  if (graph) options.push({ value: 'graph', label: 'Graph' })
  return <SegmentedControl className="fw-views" aria-label="Trace view" value={view} onValueChange={onChange} options={options}/>
}
/** Shared trace inspector: the agent timeline and the span waterfall over one clock.
 * Data remains producer-owned; playback, zoom and folding change presentation only. */
export function FlowWaterfall({
  trace, live, startedAt, label = 'Trace waterfall', defaultCollapsed = false, defaultView = 'spans', graph, graphControls, graphPlayback,
  headerActions, latestEvents, renderIcon, maxHeight, frameless, onSelect, externalAgentReader, markers, onTimeChange, position: positionProp, agentFill: fillProp, selectedId, onDeselect, description,
  summary: showSummary = true, criticalPath = false, query: queryProp, onQueryChange, collapsed: collapsedProp, onCollapsedChange,
  zoom: zoomProp, onZoomChange, matchSpan,
}: FlowWaterfallProps) {
  const root = useRef<HTMLElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const slider = useRef<HTMLInputElement>(null)
  const searchId = useId(), cardId = useId()
  const [requestedView, setView] = useState<FlowView>(defaultView)
  const graphPositions = useGraphPositions()
  const view = requestedView === 'graph' && graph == null ? 'agents' : requestedView
  const [query, setQuery] = useHostable(queryProp, onQueryChange, '')
  const [collapsed, setCollapsed] = useHostable<ReadonlySet<string>>(collapsedProp, onCollapsedChange, () => new Set(defaultCollapsed ? trace.spans.flatMap(span => span.parentId ? [span.parentId] : []) : []))
  const [position, setPosition] = useHostable<number | null>(positionProp, onTimeChange, null)
  const playbackControl = usePlayback(position, setPosition)
  const { playing, setPlaying, speed, setSpeed } = playbackControl
  // A graph can open a host reader without going through a timeline row.
  // Freeze replay on selection. Following a live run has no playback to pause.
  useLayoutEffect(() => {
    if (externalAgentReader && selectedId) setPlaying(false)
  }, [externalAgentReader, selectedId, setPlaying])
  const [zoom, setZoom] = useHostable<ViewWindow | null>(zoomProp, onZoomChange, null)
  const [nameWidth, setNameWidth] = useState(NAME_WIDTH[defaultView])
  const [laneWidth, setLaneWidth] = useState(0)
  const [card, setCard] = useState<CardState | null>(null)
  const hoverChange = useCallback((open: boolean) => { if (!open) setCard(current => current?.pinned ? current : null) }, [])
  const [filter, setFilter] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string>()
  const [openedStep, setOpenedStep] = useState<string>()
  const [laneElement, setLaneElement] = useState<HTMLElement | null>(null)
  const observedTotal = Number.isFinite(trace.totalMs) && trace.totalMs >= 0 ? trace.totalMs : 0
  const isLive = live ?? trace.spans.some(spanRunning)
  const agentFill = fillProp ?? 'outcome'
  const fill = maxHeight === 'fill'
  const dataEnd = useMemo(() => Math.max(observedTotal, ...trace.spans.map(span => Number.isFinite(span.endMs) ? span.endMs : 0)), [trace, observedTotal])
  const trackPx = Math.max(40, laneWidth - LANE_PAD - (root.current && root.current.clientWidth < 600 ? LANE_PAD : Math.min(END_LABEL_GUTTER[view], laneWidth * 0.3)))
  useEffect(() => {
    if (!laneElement) return
    const observer = new ResizeObserver(([entry]) => setLaneWidth(entry!.contentRect.width))
    observer.observe(laneElement)
    return () => observer.disconnect()
  }, [laneElement])
  const viewAt = useCallback((t: number): ViewWindow => zoom ?? { startMs: 0, endMs: Math.max(dataEnd, isLive ? t : 0, 1) }, [zoom, dataEnd, isLive])
  const clock = useTraceClock({
    root, slider, observedTotal: dataEnd, live: isLive, startedAt, snapshot: trace, playing, speed, position,
    onTimeChange, onPlaybackEnd: playbackControl.end, view: viewAt, trackPx,
  })
  useEffect(() => { for (const animation of root.current?.getAnimations?.({ subtree: true }) ?? []) if ('animationName' in animation && animation.animationName === 'tangle-breathe') animation.startTime = 0 }, [trace, view])
  const clockMs = clock.clockMs
  const win = viewAt(clockMs)
  const limit = Math.max(dataEnd, isLive ? clockMs : 0)
  const resolution = 2 ** Math.round(Math.log2(Math.max(1, (win.endMs - win.startMs) / Math.max(200, trackPx) * 1.5)))
  const instant = position !== null || playing ? clockMs : null
  const replaying = instant !== null
  const replay = useMemo(() => replaying ? { playing, speed } : null, [replaying, playing, speed])
  // A disconnected snapshot can end while the run is still open. Only
  // following the full trace admits results with no verified timestamp.
  const observed = useMemo(() => instant === null ? trace : traceAt(trace, instant), [trace, instant])
  // Steps can count what the producer's totals leave out. Know both before the playhead reaches them.
  const totals = useMemo(() => (replaying ? [trace, traceAt(trace, dataEnd)] : [trace]).map(whole => countCells(whole)), [replaying, trace, dataEnd])
  // During replay the aggregate is a floor, even when an individual
  // finished agent has an exact amount. Only inherit the producer's bound.
  const rows = useMemo(() => flowWaterfallRows({ ...observed, costBound: trace.costBound, totalMs: dataEnd }, resolution),
    [observed, trace.costBound, dataEnd, resolution])
  const byId = useMemo(() => new Map(rows.map(row => [row.id, row])), [rows])
  const critical = useMemo(() => criticalPathIds(rows), [rows])
  const agents = useMemo(() => {
    const pipelines = rows.filter(row => row.kind === 'pipeline')
    return pipelines.length ? pipelines : rows.filter(row => !row.parentId)
  }, [rows])
  const matchesFilter = (row: FlowWaterfallRow) => {
    switch (filter) {
      case null: return true
      case '__restarts': return restartCount(row) > 0
      case '__quiet': return quietActivity(row, clockMs).quiet
      case '__errors': return row.span.outcome?.tone === 'failed' || !row.ok || Boolean(row.counts?.failed)
      default: return (row.span.outcome?.label ?? 'Unknown') === filter
    }
  }
  const filteredAgents = useMemo(() => agents.filter(matchesFilter), [agents, filter, Math.floor(clockMs / 1000)])
  const sharedDetail = usual(agents.map(row => row.span.detail))
  const [flippedFamilies, setFlippedFamilies] = useState<ReadonlySet<string>>(new Set())
  // Teams unfold when every agent fits the rows' height (12 at least), so a tall frame shows which workers failed.
  const [bodyPx, setBodyPx] = useState(0)
  const fitRows = Math.max(UNFOLD_ROWS, Math.floor((typeof maxHeight === 'number' ? maxHeight : bodyPx) / ROW_HEIGHT.agents))
  // Rewinding can remove the active outcome and its button from the key.
  useEffect(() => { if (filter && !filteredAgents.length) setFilter(null) }, [filter, filteredAgents.length])
  const openFamilies = useMemo(() => defaultOpenFamilies(filteredAgents, filter ? Infinity : fitRows, flippedFamilies), [filteredAgents, filter, fitRows, flippedFamilies])
  const [openSteps, setOpenSteps] = useState<ReadonlySet<string>>(new Set())
  const visible = useMemo(() => view === 'agents' ? agentViewRows(filteredAgents, rows, openFamilies, filter && filter !== '__restarts' ? new Set(filteredAgents.map(row => row.id)) : openSteps) : visibleFlowWaterfallRows(rows, query, collapsed, matchSpan), [view, filteredAgents, filter, rows, openFamilies, openSteps, query, collapsed, matchSpan])
  const slowest = view === 'spans' ? slowestRow(rows, clockMs) : undefined
  const rowsHeight = typeof maxHeight === 'number' ? maxHeight : view === 'agents' ? ROW_HEIGHT.agents * AGENT_ROWS : 640
  const resized = useRef(false)
  useLayoutEffect(() => {
    if (view !== 'agents' || resized.current || !root.current) return
    let widest = 0
    for (const text of root.current.querySelectorAll<HTMLElement>('.fw-view-agents .fw-row:not(.fw-sticky-row) .fw-name-text')) {
      const label = text.closest<HTMLElement>('.fw-label'), name = text.parentElement!
      if (label) widest = Math.max(widest, name.getBoundingClientRect().right - label.getBoundingClientRect().left + text.scrollWidth - text.clientWidth)
    }
    if (widest > 0) setNameWidth(Math.max(140, Math.min(560, Math.ceil(widest) + 16)))
  }, [view, agents.length, trace])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (view === 'graph') return
      const active = document.activeElement
      const ownsFocus = root.current?.contains(active)
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f') {
        const first = Array.from(document.querySelectorAll<HTMLElement>('[data-flow-waterfall]')).find(element => element.getClientRects().length > 0)
        if (!ownsFocus && (active !== document.body || first !== root.current)) return
        event.preventDefault()
        if (view === 'agents') setView('spans')
        requestAnimationFrame(() => { search.current?.focus(); search.current?.select() })
        return
      }
      if (!ownsFocus || active instanceof HTMLInputElement || active instanceof HTMLSelectElement || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === '+' || event.key === '=') zoomBy(0.5)
      else if (event.key === '-' || event.key === '_') zoomBy(2)
      else if (event.key === '0') zoomControl.fit()
      else if (event.key === 'Escape' && (card || selectedId)) { if (card) closeCard(); onDeselect?.() }
      else if ((event.key === 'n' || event.key === 'p') && markers?.length) {
        const ats = markers.map(marker => marker.at).sort((a, b) => a - b)
        const next = event.key === 'n' ? ats.find(at => at > clockMs + 1) : [...ats].reverse().find(at => at < clockMs - 1)
        if (next !== undefined) { event.preventDefault(); scrubTo(next) }
      }
    }
    document.addEventListener('keydown', keydown)
    return () => document.removeEventListener('keydown', keydown)
  })
  const zoomControl = useZoomWindow(root, viewAt(clockMs), limit, setZoom)
  const { by: zoomBy, pan } = zoomControl
  const zoomTo = (row: FlowWaterfallRow) => { if (view === 'spans') zoomControl.to(row.span.startMs, spanRunning(row.span) ? Math.max(row.span.endMs, clockMs) : row.span.endMs) }
  const latest = useRef({ toggle: (_row: FlowWaterfallRow) => {}, pin: (_target: string, _element: HTMLElement, _x?: number) => {}, inspect: (_target: string, _element: HTMLElement, _x?: number) => {} })
  const toggleNow = (row: FlowWaterfallRow) => {
    const flip = (open: ReadonlySet<string>) => new Set(open.has(row.id) ? [...open].filter(id => id !== row.id) : [...open, row.id])
    if (row.id.startsWith('family:')) { setFlippedFamilies(flip); return }
    if (!isLive) setPlaying(false)
    if (view === 'agents') { setOpenSteps(flip); setActiveId(row.id); return }
    if (collapsed.has(row.id)) zoomTo(row)
    setCollapsed(previous => {
      const next = new Set(previous)
      if (next.has(row.id)) next.delete(row.id)
      else next.add(row.id)
      return next
    })
  }
  latest.current.toggle = toggleNow
  const toggle = useCallback((row: FlowWaterfallRow) => latest.current.toggle(row), [])
  const place = (target: string, element: HTMLElement, pinned: boolean, x?: number) => setCard({
    target, pinned,
    lane: element.matches('.fw-seg') ? element.closest<HTMLElement>('[data-span-id]')?.dataset.spanId : undefined,
    anchor: {
      contextElement: element,
      getBoundingClientRect: () => {
        const rect = element.getBoundingClientRect(), row = element.closest('.fw-row')?.getBoundingClientRect() ?? rect
        return DOMRect.fromRect({ x: (x ?? rect.left + 24) - 24, y: row.top, width: 0, height: row.height })
      },
    },
  })
  latest.current.inspect = (target, element, x) => { if (!card?.pinned) place(target, element, false, x) }
  const inspect = useCallback((target: string, element: HTMLElement, x?: number) => latest.current.inspect(target, element, x), [])
  latest.current.pin = (target, element, x) => {
    const row = byId.get(target)
    // A pinned preview below a host drawer would consume the next activation of the same row.
    const external = Boolean(externalAgentReader && onSelect && row)
    if (external) {
      setCard(null)
      // The host opens a reader for the owning agent. Return focus to the
      // step that opened it even when its parent is far above the viewport.
      element.closest<HTMLElement>('.fw-row')?.focus({ preventScroll: true })
      setOpenedStep(view === 'spans' && row?.kind !== 'pipeline' ? target : undefined)
    }
    else {
      if (card?.pinned && card.target === target) { closeCard(); return }
      place(target, element, true, x)
    }
    if (!row) return
    if (!isLive) setPlaying(false)
    onSelect?.(row.span)
    if (!external) zoomTo(row)
  }
  const pin = useCallback((target: string, element: HTMLElement, x?: number) => latest.current.pin(target, element, x), [])
  const ownerOf = (row?: FlowWaterfallRow) => {
    for (let cur = row; cur; cur = cur.parentId ? byId.get(cur.parentId) : undefined) if (cur.kind === 'pipeline') return cur
  }
  const keepStep = openedStep && view === 'spans' && selectedId &&
    ownerOf(byId.get(openedStep))?.id === selectedId && visible.some(row => row.id === openedStep)
  useLayoutEffect(() => {
    if (openedStep && !keepStep) setOpenedStep(undefined)
  }, [openedStep, keepStep])
  // A mark belongs to the row it was clicked in, even if its first step
  // also has a separate row. Keep selection and keyboard focus together.
  const cardRowId = card?.lane ?? card?.target
  const selection = keepStep ? openedStep : selectedId ?? (card?.pinned ? cardRowId : undefined)
  const closeCard = () => {
    setCard(null)
    if (cardRowId) root.current?.querySelector<HTMLElement>(`.fw-canvas [data-span-id="${CSS.escape(cardRowId)}"]`)?.focus({ preventScroll: true })
  }
  const scrubTo = (ms: number) => playbackControl.scrub(ms, clock.limitMs())
  const changes = useMemo(() => view === 'graph' && graphPlayback ? teamChangeTimes(trace.spans, dataEnd) : [],
    [view, graphPlayback, trace.spans, dataEnd])
  const stepTeam = (direction: -1 | 1) => {
    // At 300x the rendered clock label can lag the playhead by 30 seconds.
    const at = playing ? clock.positionMs() : position ?? clock.limitMs()
    let low = 0, high = changes.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (direction > 0 ? changes[mid]! <= at : changes[mid]! < at) low = mid + 1
      else high = mid
    }
    const target = changes[direction > 0 ? low : low - 1]
    if (target !== undefined) scrubTo(target)
  }
  const togglePlay = () => playbackControl.toggle(clock.positionMs(), limit)
  const errors = errorCount(observed)
  const summary = summaryCells(observed, totals, replaying, instant ?? limit)
  const busy = agents.reduce((sum, row) => sum + busyMs(row, limit), 0)
  const speedup = limit > 0 ? busy / limit : 0
  const applyFilter = (label: string) => { setFilter(previous => previous === label || label === "__all" ? null : label); setView('agents') }
  const quietAgents = agents.filter(row => quietActivity(row, clockMs).quiet).length
  const recordedErrors = observed.spans.filter(span => spanFailed(span) && span.kind !== 'pipeline')
  const errorSpans = recordedErrors.length ? recordedErrors : observed.spans.filter(spanFailed)
  const errorEnds = Array.from({ length: errors ?? 0 }, (_, index) => Number.isFinite(errorSpans[index]?.endMs) ? errorSpans[index]!.endMs : undefined)
  const done = instant === null && !isLive && !trace.spans.some(spanRunning)
  const shown = (row?: FlowWaterfallRow) => row && drawnRow(row, visible)
  const cardRow = shown(card ? byId.get(card.target) ?? visible.find(row => row.id === card.target) : undefined)
  const cardAgent = shown(ownerOf(cardRow))
  // A grouped mark and its first step share an id. Resolve against the drawn
  // lane on each update so zoom and replay never leave old totals in the card.
  const lane = card?.lane ? visible.find(row => row.id === card.lane) : undefined
  const group = lane?.own.find(mark => mark.id === card?.target && mark.count > 1)
  const moving = isLive || position !== null || playing
  const showCursor = moving || view === 'agents'
  const overviewMarks = useMemo(() => rows.filter(row => !row.parentId).flatMap(row => row.hasChildren ? row.segments : row.kind === 'pipeline' ? [] : [{ startMs: row.span.startMs, endMs: row.span.endMs, kind: row.ok ? 'tool' as const : 'failed' as const, tone: row.tone, id: row.id, count: 1, retry: false }]), [rows])
  const playback = (
    <PlaybackBar view={view} playing={playing} limit={limit} clockMs={clockMs} speed={speed} zoom={zoom} marks={overviewMarks}
      cursorAt={headerActions && instant !== null && startedAt != null ? startedAt + instant : undefined}
      teamChanges={changes.length ? {
        previous: clockMs > changes[0]! ? () => stepTeam(-1) : undefined,
        next: clockMs < changes[changes.length - 1]! ? () => stepTeam(1) : undefined,
      } : undefined}
      slider={slider} followLabel={position === null ? undefined : isLive ? 'Follow live' : 'Show full trace'}
      onTogglePlay={togglePlay} onRestart={playbackControl.restart} onSpeed={setSpeed} onScrub={scrubTo}
      onFollow={playbackControl.follow} onZoom={zoomBy} onFit={zoomControl.fit} />
  )
  return (
    <HoverCard anchor={cardRow ? card?.anchor : null} open={card?.pinned ? !!cardRow : undefined} onOpenChange={hoverChange}><section ref={root} data-flow-waterfall data-follow-live={isLive && position === null && !playing || undefined} aria-label={label} className={`fw-root fw-root-${view} fw-fill-${agentFill}`} data-selection={selectedId ? '' : undefined} data-fill={fill || undefined} data-frameless={frameless || undefined}
      style={{ '--fw-name-w': `${nameWidth}px`, '--fw-pad': `${LANE_PAD}px`, '--fw-row-h': `${ROW_HEIGHT[view]}px`, '--fw-live': `var(${statusMeta('running').token})`, '--fw-failed': `var(${statusMeta('failed').token})`, '--fw-ok': `var(${statusMeta('done').token})`, '--fw-amber': `var(${statusMeta('needs-you').token})` } as CSSProperties}>
      <header className="fw-heading" data-actions={headerActions ? '' : undefined}>
        <div className="fw-title-block">
          <div className="fw-title-line">
            <span className="fw-title-glyph" aria-hidden><TraceGlyph /></span>
            <h3 className="fw-title">{label}</h3>
            {description && <p className="fw-description" title={description}>{description}</p>}
            {view === 'agents' && !(headerActions && description != null) && <p className="fw-headline" aria-live="polite">
              {agents.length} {agents.length === 1 ? 'agent' : 'agents'}{sharedDetail ? ` · ${agents.every(row => row.span.detail === sharedDetail) ? '' : 'mostly '}${sharedDetail}` : ''}{done && speedup >= 1.05 ? ` · ${speedup.toFixed(1)}x parallel` : ''}
            </p>}
            {view !== 'graph' && quietAgents > 0 && <button type="button" className="fw-text-button fw-quiet" aria-pressed={filter === "__quiet"} onClick={() => applyFilter("__quiet")}>{quietAgents} quiet</button>}
            {isLive && instant === null && <span className="fw-state fw-state-live" data-motion="essential">Live</span>}
          </div>
          {view !== 'graph' && <div className="fw-legends" role="region" aria-label="Timeline key">
            {view === 'agents' && <LaneLegend agents={agents} compact={Boolean(headerActions)} identity={agentFill === 'identity'} />}
            <OutcomeLegend agents={agents} selected={filter} onFilter={applyFilter}
              neutral={visible.some(row => row.kind === "pipeline" && !row.span.outcome && !row.outcomes?.length)} />
            <MarkerLegend markers={markers} />
          </div>}
        </div>
        <div className="fw-tools">
          <ViewControl view={view} graph={graph != null} onChange={option => { setView(option); setNameWidth(NAME_WIDTH[option]); setCard(null) }} />
          {view === 'graph' && graphControls}
          {view === 'spans' && <div className="fw-search">
            <label htmlFor={searchId} className="fw-sr-only">Search trace</label>
            <span className="fw-search-glyph" aria-hidden><SearchGlyph /></span>
            <input ref={search} id={searchId} type="search" value={query} placeholder="Search" aria-keyshortcuts="Meta+f Control+f"
              onChange={event => setQuery(event.target.value)} onKeyDown={event => {
                if (event.key === 'Escape') { setQuery(''); event.stopPropagation() }
              }} className="fw-search-input" />
          </div>}
        </div>
        {headerActions && <div className="fw-actions">{headerActions}</div>}
      </header>
      {view !== 'graph' && showSummary && <dl className="fw-summary">
        {summary.map(({ name, value = '—', title, lead, change }) => <div key={change ? 'change' : name} data-lead={lead} className={change ? 'fw-change' : name === 'Errors' && errors ? 'fw-has-errors' : undefined}>
          <dt>{name}</dt>
          <dd className="fw-value" title={title}>{name === 'Errors' ? <button type="button" aria-pressed={filter === '__errors'} onClick={() => applyFilter('__errors')}>{value}</button> : value}</dd>
        </div>)}
      </dl>}
      {(view === 'agents' || (view === 'graph' && graphPlayback)) && playback}
      {view === 'graph' ? <div className="fw-graph"><GraphPlaybackProvider value={replay}><GraphPositionProvider value={graphPositions}>{graph}</GraphPositionProvider></GraphPlaybackProvider></div> : <>
      <FlowBody rows={visible} byId={byId} totalRows={rows.length} view={view} maxHeight={rowsHeight} fill={fill} onViewport={setBodyPx} collapsed={collapsed} searching={Boolean(query.trim())} query={query} matchSpan={matchSpan}
        pauses={observed.pauses} errorEnds={errorEnds} cursorLine={isLive || position !== null || playing} expandedIds={view === 'agents' ? new Set([...openFamilies, ...openSteps]) : undefined} startedAt={startedAt} holdHeight={isLive} slowestId={slowest?.id} criticalIds={criticalPath && view === 'spans' ? critical : undefined} activeId={activeId} selectedId={selection} focusId={cardAgent?.id ?? (view === 'agents' ? activeId : undefined)} clockMs={clockMs} window={win}
        trackPx={trackPx} showCursor={showCursor} markers={markers} zoomed={zoom !== null} renderIcon={renderIcon}
        emptyText={rows.length === 0 ? instant !== null ? 'No activity by this point.' : 'No spans yet. Waiting for trace events.' : `No matching steps for “${query}”.`}
        onToggle={toggle} onInspect={inspect} onPin={pin} onActivate={row => setActiveId(row.id)}
        onActiveChange={setActiveId} onScrub={scrubTo} onZoom={zoomBy} onPan={pan}
        nameWidth={nameWidth} onNameWidth={px => { resized.current = true; setNameWidth(Math.max(140, Math.min(560, px))) }} onTrack={setLaneElement}
        onExpandAll={rows.some(row => row.hasChildren) ? () => setCollapsed(new Set()) : undefined}
        onCollapseAll={() => setCollapsed(new Set(rows.filter(row => row.hasChildren).map(row => row.id)))} />
      {card && cardRow && <HoverCardContent role="presentation" container={root.current} side={view === 'agents' ? 'top' : 'bottom'} align="start" collisionPadding={8} className="border-0 bg-transparent p-0 shadow-none" style={{ width: `min(${view === 'agents' ? 280 : 320}px, calc(100vw - 16px))`, maxHeight: "var(--radix-hover-card-content-available-height, calc(100vh - 16px))", overflowY: "auto", zIndex: 20, padding: 0, border: 0, background: "transparent", boxShadow: "none" }} onEscapeKeyDown={event => { event.preventDefault(); closeCard() }} onInteractOutside={event => { if (event.detail.originalEvent.type !== 'pointerdown') return; const target = event.detail.originalEvent.target; if (target instanceof Element && target.closest('.fw-bar, .fw-seg')) event.preventDefault(); else setCard(null) }}>
        <SpanCard id={cardId} row={cardRow} agent={cardAgent} clockMs={clockMs} mode={card.pinned ? 'pinned' : 'hover'} onClose={closeCard} renderIcon={renderIcon} compact={view === 'agents'}
          groupLabel={group && lane && segmentText(group, lane.costBasis).label} />
      </HoverCardContent>}
      {view === 'spans' && playback}
      </>}
      {latestEvents}
    </section></HoverCard>
  )
}
