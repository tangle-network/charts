/** A count-preserving alluvial diagram for two ordered sets of groups. */
export type FlowComparisonGroup = { id: string; label: string }
export type FlowComparisonLink = {
  from: string
  to: string
  count: number
  tone?: 'muted' | 'accent' | 'positive'
}
export type FlowComparisonProps = {
  label: string
  sources: readonly FlowComparisonGroup[]
  destinations: readonly FlowComparisonGroup[]
  links: readonly FlowComparisonLink[]
  emptyLabel?: string
}

type Lane = FlowComparisonGroup & { count: number; size: number; center: number; cursor: number }

function lanes(groups: readonly FlowComparisonGroup[], counts: number[], unit: number) {
  const rows: Lane[] = groups.map((group, i) => ({
    ...group, count: counts[i], size: Math.max(28, unit * counts[i]), center: 0, cursor: 0,
  }))
  return { rows, height: rows.reduce((sum, row) => sum + row.size, 0) + 10 * (rows.length - 1) }
}

function place(side: ReturnType<typeof lanes>, height: number, unit: number) {
  const slack = height - side.height
  const gap = 10 + slack / Math.max(1, side.rows.length - 1)
  let y = side.rows.length === 1 ? slack / 2 : 0
  for (const row of side.rows) {
    row.center = y + row.size / 2
    row.cursor = row.center - unit * row.count / 2
    y += row.size + gap
  }
}

function Labels({ rows, right = false }: { rows: Lane[]; right?: boolean }) {
  return <div aria-hidden="true" className={right ? 'tgc-flow-to' : 'tgc-flow-from'}>
    {rows.map(row => <span key={row.id} style={{ top: row.center }} title={row.label}>
      <span>{row.label}</span><b>{row.count}</b>
    </span>)}
  </div>
}

export function FlowComparison({ label, sources, destinations, links, emptyLabel = 'No flows recorded' }: FlowComparisonProps) {
  const source = new Map(sources.map((group, i) => [group.id, i]))
  const dest = new Map(destinations.map((group, i) => [group.id, i]))
  const total = links.reduce((sum, link) => sum + link.count, 0)
  // Dropping a bad edge would corrupt both totals and every remaining width.
  if (source.size !== sources.length || dest.size !== destinations.length ||
    !Number.isSafeInteger(total) || links.some(link => !Number.isSafeInteger(link.count) ||
      link.count < 0 || !source.has(link.from) || !dest.has(link.to)))
    return <p className="ov-empty" role="status">{label} — inconsistent flow data</p>
  if (total === 0) return <p className="ov-empty">{emptyLabel}</p>

  const incoming = destinations.map(() => 0)
  const outgoing = sources.map(() => 0)
  const edges = links.filter(link => link.count > 0).map(link => {
    const i = source.get(link.from)!
    const j = dest.get(link.to)!
    outgoing[i] += link.count
    incoming[j] += link.count
    return { ...link, i, j }
  }).sort((a, b) => a.i - b.i || a.j - b.j)
  const unit = Math.min(24, 84 / total)
  const left = lanes(sources, outgoing, unit)
  const right = lanes(destinations, incoming, unit)
  // Reserve one full band and label gutters for the other groups. Stable
  // group sets keep the same height even when most items move into a single row.
  const height = Math.max(112, 84 + 38 * (Math.max(sources.length, destinations.length) - 1))
  place(left, height, unit)
  place(right, height, unit)
  // Within each source, stack by destination. Within each destination the
  // same iteration already visits sources in order. Neither end can overlap.
  const bands = edges.map(({ i, j, count, tone = 'accent' }) => {
    const a = left.rows[i], b = right.rows[j]
    const y = a.cursor, z = b.cursor
    a.cursor += count * unit
    b.cursor += count * unit
    return {
      description: a.label + ' → ' + b.label + ' × ' + count, tone, y, z, height: count * unit,
      path: 'M0 ' + y + 'C46 ' + y + ' 54 ' + z + ' 100 ' + z +
        'V' + b.cursor + 'C54 ' + b.cursor + ' 46 ' + a.cursor + ' 0 ' + a.cursor + 'Z',
    }
  })
  return <div className="tgc-flow" role="img" style={{ height }}
    aria-label={[label, ...bands.map(band => band.description)].join('. ')}>
    <Labels rows={left.rows}/>
    <svg viewBox={'0 0 100 ' + height} preserveAspectRatio="none" width="100%" height={height} aria-hidden="true">
      {bands.map(({ description, path, tone, y, z, height: h }, i) =>
        <g key={i} data-tone={tone}>
          <title>{description}</title>
          <path d={path} vectorEffect="non-scaling-stroke"/>
          <rect x="0" y={y} height={h} width="1.8"/>
          <rect x="98.2" y={z} height={h} width="1.8"/>
        </g>)}
    </svg>
    <Labels rows={right.rows} right/>
  </div>
}
