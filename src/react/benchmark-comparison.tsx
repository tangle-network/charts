/** One producer-owned result and an independent recorded trajectory per configuration. */
import { useMemo, useState } from 'react'
import { logValueGap } from '../axis.js'
import { formatCost } from '../format.js'
import { checkerClass, checkerColor } from '../outcomes.js'
import { domainGap, observationLabel, scalarGap, scalarIntervalLabel, scalarLabel } from '../scalar.js'
import { MARKER_SHAPES, markerPath } from '../svg.js'
import { pointsGap, timeSeries, type TimePoint, type TimeSeriesOptions } from '../time-series.js'
import { isRefusal, type CostBasis, type Interval } from '../types.js'
import { FigureView } from './figure-view.js'

export interface BenchmarkRow {
  id: string
  label: string
  points: readonly TimePoint[]
  /** Recorded summary. The chart never substitutes the last point. */
  result: number | null
  n: number | null
  interval?: Interval | null
  costPerRunUsd?: number | null
  costBasis?: CostBasis
}

export interface BenchmarkComparisonProps extends Pick<TimeSeriesOptions, 'x' | 'y' | 'formatX' | 'formatY'> {
  rows: readonly BenchmarkRow[]
  /** Fixed USD per run scale for the optional second plot. */
  costDomain?: [number, number]
  sampleUnit?: string
  /** Render the legend without controls in static reports. */
  readOnly?: boolean
  label?: string
}

function invalid({ rows, x, y, costDomain, sampleUnit = 'runs' }: BenchmarkComparisonProps) {
  const axes = domainGap(x.domain) ?? domainGap(y.domain) ?? (costDomain && domainGap(costDomain))
  if (axes) return axes
  if (costDomain && costDomain[0] < 0) return 'Cost per run needs a nonnegative domain.'
  if (new Set(rows.map(row => row.id)).size !== rows.length) return 'Duplicate configuration ids.'
  for (const row of rows) {
    if (!row.id.trim() || !row.label.trim()) return 'Each configuration needs an id and a label.'
    const gap = scalarGap(row.result, row.interval, { count: row.n, label: sampleUnit }, y.domain)
      ?? logValueGap(row.result, y.scale) ?? logValueGap(row.interval?.lower ?? null, y.scale)
    if (gap) return row.label + ': ' + gap
    const points = pointsGap(row.label, row.points, x, y.domain, y.scale)
    if (points) return points
    const cost = row.costPerRunUsd
    if (cost != null && (!Number.isFinite(cost) || cost < 0 || (costDomain && (cost < costDomain[0] || cost > costDomain[1]))))
      return row.label + ': cost per run must be finite, nonnegative and inside the cost domain.'
  }
}

function costLabel(row: BenchmarkRow) {
  if (row.costPerRunUsd == null) return 'Cost unavailable'
  const basis = row.costBasis === 'receipts' ? 'billed' : row.costBasis === 'estimated' ? 'estimated' : 'basis unknown'
  return formatCost(row.costPerRunUsd) + ' per run · ' + basis
}

export function BenchmarkComparison(props: BenchmarkComparisonProps) {
  const { rows, x, y, formatX, formatY, costDomain, sampleUnit = 'runs', readOnly, label = 'Benchmark comparison' } = props
  const [hidden, setHidden] = useState<string[]>([])
  const visible = useMemo(() => rows.map((row, colorIndex) => ({ ...row, colorIndex }))
    .filter(row => readOnly || !hidden.includes(row.id)), [rows, hidden, readOnly])
  const trajectories = useMemo(() => {
    const series = visible.map(({ id, label, colorIndex, points }) => ({ id, label, colorIndex, points: [...points] }))
    return (width: number) => timeSeries(series, { x, y, formatX, formatY, width, legend: false, crosshair: true })
  }, [visible, x, y, formatX, formatY])
  // One point per configuration means no connecting lines, with the same whiskers,
  // marker identity, keyboard inspection and data table as the trajectory view.
  const costs = useMemo(() => {
    const points = visible.flatMap(row => row.result == null || row.costPerRunUsd == null ||
      (row.costBasis !== 'receipts' && row.costBasis !== 'estimated') ? [] : [{
        id: row.id, label: row.label, colorIndex: row.colorIndex, points: [{
          x: row.costPerRunUsd, y: row.result, interval: row.interval, annotation: costLabel(row),
          observations: { count: row.n, label: sampleUnit },
        }],
      }])
    if (!costDomain || !points.length) return null
    return (width: number) => {
      const figure = timeSeries(points, { id: 'benchmark-cost', x: { label: 'Cost per run (USD)', domain: costDomain },
        y, formatY, width, legend: false })
      if (isRefusal(figure)) return figure
      return { ...figure, read: 'Each point pairs a reported result with a cost per run. Whiskers show recorded intervals.',
        note: { ...figure.note, exclusions: points.length === visible.length ? [] : ['Configurations missing a result, cost or cost basis are omitted.'] } }
    }
  }, [visible, costDomain, y, formatY, sampleUnit])

  const gap = invalid(props)
  if (gap) return <p role="note" className="ov-refusal">{gap}</p>
  if (!rows.length) return <p role="status">No configurations recorded.</p>
  const Entry = readOnly ? 'div' : 'label'
  const showCost = costDomain || rows.some(row => row.costPerRunUsd != null)
  return <section className="tgc-figure tgc-figure-chart" aria-label={label}>
    <div role="group" aria-label="Configurations" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,210px),1fr))', gap: '8px 20px', marginBottom: 18 }}>
      {rows.map((row, index) => {
        const checked = readOnly || !hidden.includes(row.id)
        const color = checkerColor(index)
        return <Entry key={row.id} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '3px 8px',
          alignContent: 'start', paddingBlock: 10, borderTop: '2px solid ' + (checked ? color : 'var(--chart-rule)'),
          color: checked ? 'var(--chart-ink)' : 'var(--chart-ink-muted)', fontSize: 14, lineHeight: 1.45,
          cursor: readOnly ? undefined : 'pointer', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums' }}>
          {readOnly ? <svg width="16" height="20" aria-hidden="true" className={checkerClass(index)}>
            <path className="tgc-series-key" d={markerPath(MARKER_SHAPES[index % MARKER_SHAPES.length]!, 8, 10, 6)} />
          </svg> : <input type="checkbox" aria-label={row.label} checked={checked}
            style={{ width: 16, height: 16, accentColor: color, margin: '2px 0' }}
            onChange={() => setHidden(old => checked ? [...old, row.id] : old.filter(id => id !== row.id))} />}
          <strong>{row.label}</strong>
          <span style={{ gridColumn: 2 }}>
            <b style={{ fontSize: 18 }}>{row.result == null ? 'No result' : scalarLabel(row.result, y.unit, formatY)}</b>
            {' · '}{observationLabel({ count: row.n, label: sampleUnit })}
            <span style={{ display: 'block' }}>{row.interval ? scalarIntervalLabel(row.interval, y.unit, formatY) : 'Interval unavailable'}</span>
            {showCost && <span style={{ display: 'block' }}>{costLabel(row)}</span>}
          </span>
        </Entry>
      })}
    </div>
    {!visible.length ? <p role="status">Select a configuration to see its results.</p> :
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,420px),1fr))', gap: 20 }}>
        <div style={{ minWidth: 0 }}><FigureView figure={trajectories} fitContainer /></div>
        {costDomain && <div style={{ minWidth: 0 }}>{costs ? <FigureView figure={costs} fitContainer /> :
          <p role="status">No selected result has a cost and known basis.</p>}</div>}
      </div>}
  </section>
}
