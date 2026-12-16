import type { layoutVersionGraph } from './version-graph.js'

type Layout = ReturnType<typeof layoutVersionGraph>
type Edge = Layout['edges'][number]

export function describe(prefix: string, titles?: string[]) {
  if (!titles?.length) return
  const names = titles.slice(0, 3).map(title => title.length > 80 ? title.slice(0, 79) + '…' : title)
  if (titles.length > names.length) names.push((titles.length - names.length) + ' more')
  return prefix + ' ' + names.join(', ')
}

/** Follow each branch down to its parent. Open a spare track for an additional
 * parent, and return tracks to the pool only when they reach the joining dot.
 * A branch never crosses an unrelated dot on the way to an older row. */
export function branchTracks({ rows, edges }: Layout) {
  const outgoing = rows.map((): Edge[] => [])
  const incoming = rows.map((): Edge[] => [])
  for (const edge of edges) {
    outgoing[edge.fromRow]!.push(edge)
    incoming[edge.toRow]!.push(edge)
  }

  const tracks = new Map<Edge, number>()
  const busy = new Set<number>()
  let count = 1
  function available() {
    let col = 0
    while (busy.has(col)) col++
    count = Math.max(count, col + 1)
    return col
  }
  const columns = rows.map(({ row }) => {
    const arriving = incoming[row]!.map(edge => tracks.get(edge)!)
    const col = arriving.length ? Math.min(...arriving) : available()
    for (const used of arriving) busy.delete(used)
    for (const [i, edge] of outgoing[row]!.entries()) {
      const track = i === 0 ? col : available()
      tracks.set(edge, track)
      busy.add(track)
    }
    return col
  })
  return { columns, tracks, count, incoming, outgoing }
}

/** Round both ends of a split or join. Leave the middle of the track free
 * for a vertical segment, even for an edge between adjacent rows. */
export function branchPath(start: number, top: number, track: number, end: number, bottom: number) {
  const bend = Math.min(26, (bottom - top) / 2)
  let d = `M${start},${top}`
  if (start !== track) d += ` C${start},${top + bend * .65} ${track},${top + bend * .35} ${track},${top + bend}`
  if (track === end) return d + ` V${bottom}`
  return d + ` V${bottom - bend} C${track},${bottom - bend * .35} ${end},${bottom - bend * .65} ${end},${bottom}`
}
