/** A route search's saved tries: what a play must have kept, and the one move a reader can make on them. */
export type Stop = readonly [x: number, y: number]
export interface RouteTry {
  /** Every stop once, in the order they are visited. The route ends where it starts. */
  order: readonly number[]
  /** The length the play recorded for it, in the stops' own unit. */
  score: number
}
export interface RouteRecord { stops: readonly Stop[]; tries: readonly RouteTry[]; unit?: string }

/** Where two legs cross. Undoing it runs the stretch between them backwards, which is always shorter. */
export interface Tangle {
  from: number; to: number; x: number; y: number; saves: number
  /** The two legs that cross, and the two that replace them, as pairs of stops. */
  cut: readonly [Leg, Leg]; join: readonly [Leg, Leg]
}
export type Leg = readonly [number, number]

const span = (a: Stop, b: Stop) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const routeLength = (stops: readonly Stop[], order: readonly number[]) =>
  order.reduce((sum, stop, i) => sum + span(stops[stop]!, stops[order[(i + 1) % order.length]!]!), 0)

/** Every crossing in a route, from left to right. */
export function tangles(stops: readonly Stop[], order: readonly number[]): Tangle[] {
  const n = order.length, found: Tangle[] = []
  const side = (a: Stop, b: Stop, c: Stop) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (!i && j === n - 1) continue
    const [a, b, c, d] = [order[i]!, order[i + 1]!, order[j]!, order[(j + 1) % n]!], [A, B, C, E] = [stops[a]!, stops[b]!, stops[c]!, stops[d]!]
    const p = side(A, B, C), q = side(A, B, E)
    if (p * q >= 0 || side(C, E, A) * side(C, E, B) >= 0) continue
    const part = p / (p - q)
    found.push({ from: i + 1, to: j + 1, x: C[0] + (E[0] - C[0]) * part, y: C[1] + (E[1] - C[1]) * part,
      saves: span(A, B) + span(C, E) - span(A, C) - span(B, E), cut: [[a, b], [c, d]], join: [[a, c], [b, d]] })
  }
  return found.sort((a, b) => a.x - b.x || a.y - b.y)
}
export const untangle = (order: readonly number[], { from, to }: Pick<Tangle, 'from' | 'to'>) =>
  [...order.slice(0, from), ...order.slice(from, to).reverse(), ...order.slice(to)]

/** The saved tries, or in plain words why a reader cannot carry on from them. A play that lost a score, or scored its
 * routes some other way than their length, cannot be compared with the reader's own moves. */
export function readRouteTries(value: unknown): RouteRecord | { refused: string } {
  const refuse = (refused: string) => ({ refused })
  const { stops, tries, unit } = (value ?? {}) as Record<string, unknown>
  const number = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
  if (!Array.isArray(stops) || stops.length < 4 || stops.length > 500 || !stops.every(stop => Array.isArray(stop) && stop.length === 2 && stop.every(number)))
    return refuse('This play kept no map of 4 to 500 stops.')
  if (!Array.isArray(tries) || tries.length < 2 || tries.length > 1000) return refuse('This play kept fewer than two tries, or more than 1,000.')
  if (unit !== undefined && (typeof unit !== 'string' || !/^\S.{0,11}$/.test(unit))) return refuse('Name the unit in at most 12 characters.')
  for (const [i, attempt] of tries.entries()) {
    const { order, score } = (attempt ?? {}) as Partial<RouteTry>
    if (!number(score) || score <= 0) return refuse(`This play did not keep the score of try ${i + 1}.`)
    if (!Array.isArray(order) || order.length !== stops.length || new Set(order).size !== stops.length || !order.every(stop => Number.isInteger(stop) && stop >= 0 && stop < stops.length))
      return refuse(`Try ${i + 1} does not visit every stop once.`)
    const long = routeLength(stops as Stop[], order)
    if (Math.abs(long - score) > Math.max(.01, long * .001)) return refuse(`Try ${i + 1} was scored ${score}, but its route measures ${long.toFixed(2)}.`)
  }
  return { stops: stops as Stop[], tries: tries as RouteTry[], ...(unit !== undefined && { unit: unit as string }) }
}
