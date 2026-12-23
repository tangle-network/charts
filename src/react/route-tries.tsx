import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { readRouteTries, routeLength, tangles, untangle, type Leg, type RouteRecord, type Tangle } from '../route-tries.js'
import { Tooltip, type Tip, useWidth } from './live-presentation.js'
import { clamp, HandlePlot, PlayAnswer } from './play-handle.js'

export interface RouteTriesProps extends RouteRecord {
  /** Below the picture: which play these tries come from. */
  note?: ReactNode
}
/** Spaces before a unit never wrap. */
const amount = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: value < 1000 ? 1 : 0 })
const edge = ([a, b]: Leg) => a < b ? `${a}-${b}` : `${b}-${a}`
const legs = (order: readonly number[]) => order.map((stop, i): Leg => [stop, order[(i + 1) % order.length]!])
const many = (n: number) => n === 1 ? '1 tangle' : `${n.toLocaleString('en-US')} tangles`

/** A machine's tries at a route, and the reader's own moves from where it stopped. It draws nothing unless the play kept the
 * score of every try. The reader's score is worked out here and given to nobody. */
export function RouteTries({ note, ...record }: RouteTriesProps) {
  const read = useMemo(() => readRouteTries(record), [record.stops, record.tries, record.unit])
  return 'refused' in read ? null : <Route {...read} note={note}/>
}

function Route({ stops, tries, unit, note }: RouteTriesProps) {
  const last = tries.length - 1, id = useId()
  const [ref, width, em] = useWidth<HTMLDivElement>()
  // The reader's moves follow try `base`. `at` is the step shown: a try up to `base`, and one of their moves after it.
  const [{ base, mine, at }, setState] = useState({ base: last, mine: [] as (readonly number[])[], at: last })
  const [hot, setHot] = useState(-1), [tip, setTip] = useState<Tip | null>(null), [playing, setPlaying] = useState(false)
  const [calm, setCalm] = useState(true)
  useEffect(() => setCalm(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true), [])
  const rings = useRef<(SVGGElement | null)[]>([]), again = useRef<HTMLButtonElement>(null), typed = useRef(false)
  const end = mine.length ? base + mine.length : last, own = mine.length > 0 && at > base
  const order = own ? mine[at - base - 1]! : tries[at]!.order
  const scores = useMemo(() => [...tries.slice(0, mine.length ? base + 1 : undefined).map(attempt => attempt.score), ...mine.map(route => routeLength(stops, route))], [tries, mine, base, stops])
  const found = useMemo(() => tangles(stops, order), [stops, order])
  const score = scores[at]!, final = tries[last]!.score
  const map = useMemo(() => width ? layout(stops, width) : null, [stops, width])
  const crowded = found.length > 12
  const spots = useMemo(() => {
    const at = map ? found.map(({ x, y }) => ({ x: map.x(x), y: map.y(y) })) : []
    return crowded ? at : spread(at)
  }, [map, found, crowded])

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setState(now => ({ ...now, at: Math.min(last, now.at + 1) })), 170)
    return () => clearInterval(timer)
  }, [playing, last])
  useEffect(() => { if (playing && at === last) setPlaying(false) }, [playing, at, last])
  // A key that undid a tangle took its own ring away, so the next one takes the focus.
  useEffect(() => {
    if (!typed.current) return
    typed.current = false
    const next = rings.current[clamp(hot, 0, found.length - 1)] ?? again.current
    next?.focus({ preventScroll: true })
  }, [order])

  const go = (step: number) => { setPlaying(false); setHot(-1); setState(now => ({ ...now, at: clamp(step, 0, end) })) }
  const undo = (tangle: Tangle) => {
    setPlaying(false); setTip(null)
    if (!typed.current) setHot(-1)
    setState({ base: own ? base : at, mine: [...own ? mine.slice(0, at - base) : [], untangle(order, tangle)], at: at + 1 })
  }
  const start = () => { setHot(-1); setState({ base: last, mine: [], at: last }) }
  const near = (event: { clientX: number; clientY: number; currentTarget: Element }, reach: number) => {
    const box = event.currentTarget.getBoundingClientRect(), x = event.clientX - box.left, y = event.clientY - box.top
    let best = -1, far = reach
    spots.forEach((spot, i) => { const away = Math.hypot(spot.x - x, spot.y - y); if (away < far) { far = away; best = i } })
    return best
  }
  const aim = (i: number) => {
    setHot(i)
    const spot = spots[i], tangle = found[i]
    setTip(spot && tangle ? { x: spot.x + 14, y: spot.y + 14, title: 'Undo this tangle', lines: [{ label: 'Saves', value: `${amount(tangle.saves)}\u00a0${unit}` }] } : null)
  }
  const left = many(found.length), length = `${amount(score)}\u00a0${unit}`, target = `${amount(final)}\u00a0${unit}`, beat = final - score > final * 1e-6
  const says = own
    ? beat ? found.length ? `You are at ${length}, ${amount(final - score)}\u00a0${unit} shorter than the last try.` : `You beat it: ${length}, ${amount(final - score)}\u00a0${unit} shorter than the last try.`
      : `You are at ${length}. The last try got to ${target}.`
    : at === last ? `${tries.length} tries took this route from ${amount(tries[0]!.score)}\u00a0${unit} to ${target}${found.length ? ', and you can still beat it' : ''}.`
    : `Try ${at + 1} was ${length}, with ${left}.`
  const next = !found.length ? 'No tangles are left to undo.' : own ? `${left} to go.` : `Press a ${crowded ? 'dot' : 'ring'} to undo that tangle.`
  const shown = new Set(legs(order).map(edge)), before = new Set(legs(tries[Math.min(base, at)]!.order).map(edge)), chosen = found[hot]
  const cut = new Set(chosen?.cut.map(edge))
  const strip = map && trail(scores, tries.map(attempt => attempt.score), base, mine.length, width, em)
  return <section className="ov-plays ov-route-tries" aria-labelledby={id}>
    <PlayAnswer width={width}><div aria-live={playing ? 'off' : 'polite'}><p id={id} className="ov-play-lead">{says}</p><p>{next}</p></div></PlayAnswer>
    <div ref={ref} className="ov-play-size">{map && strip && <>
      <div className="ov-route-map">
        <svg width={width} height={map.height} viewBox={`0 0 ${width} ${map.height}`} role="group" aria-label={`The route: ${length}, ${left}`}
          onPointerMove={(event: PointerEvent<SVGSVGElement>) => { if (event.pointerType === 'mouse') { const i = near(event, 40); if (i !== hot) aim(i) } }}
          onPointerLeave={() => aim(-1)} onClick={event => { const i = near(event, 44); if (found[i]) undo(found[i]!) }}>
          {legs(order).map(leg => <line key={edge(leg)} className="ov-route-leg" data-own={own && !before.has(edge(leg)) || undefined} data-cut={cut.has(edge(leg)) || undefined} {...map.line(leg)}/>)}
          {chosen?.join.filter(leg => !shown.has(edge(leg))).map(leg => <line key={'join' + edge(leg)} className="ov-route-join" {...map.line(leg)}/>)}
          {stops.map(([x, y], i) => <circle key={i} className="ov-route-stop" cx={map.x(x)} cy={map.y(y)} r={width < 480 ? 4 : 5}/>)}
          {found.map((tangle, i) => <g key={i} ref={node => { rings.current[i] = node }} role="button" tabIndex={i === Math.max(0, hot) ? 0 : -1} className="ov-route-ring"
            data-hot={i === hot || undefined} aria-label={`Undo a tangle and save ${amount(tangle.saves)}\u00a0${unit}`}
            onFocus={event => { if (event.currentTarget.matches(':focus-visible')) aim(i) }} onBlur={() => setTip(null)}
            onKeyDown={(event: KeyboardEvent) => {
              const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
              if (by) { event.preventDefault(); rings.current[(i + by + found.length) % found.length]?.focus() }
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); typed.current = true; setHot(i); undo(tangle) }
            }}>
            <circle cx={spots[i]!.x} cy={spots[i]!.y} r={crowded ? 4 : 8} data-small={crowded || undefined}/></g>)}
        </svg>
        <Tooltip tip={tip}/>
      </div>
      <HandlePlot className="ov-route-strip" label="Try" min={0} max={end} value={at} text={own ? `Move ${at - base}` : `Try ${at + 1}`} spoken={says}
        x={strip.x(at)} foot={strip.foot} width={width} height={strip.height} onMove={px => go(strip.step(px))}
        onStep={steps => go(Number.isFinite(steps) ? at + steps : steps > 0 ? end : 0)} onHover={() => {}}>
        <svg width={width} height={strip.height} viewBox={`0 0 ${width} ${strip.height}`} aria-hidden>
          {mine.length > 0 && <line className="ov-route-goal" x1={0} x2={width} y1={strip.y(final)} y2={strip.y(final)}/>}
          <path className="ov-route-machine" d={strip.machine}/>{strip.own && <path className="ov-route-own" d={strip.own}/>}
          {strip.beads.map(bead => <circle key={bead.step} className="ov-route-bead" data-own={bead.own || undefined} cx={bead.x} cy={bead.y} r={3.5}/>)}
          <text className="ov-play-tick" x={0} y={strip.words}>{strip.first} {unit}</text>
          <text className="ov-play-tick" x={width} y={strip.words} textAnchor="end">{strip.last} {unit}</text>
        </svg>
      </HandlePlot>
    </>}</div>
    {(mine.length > 0 || !calm) && <button ref={again} type="button" className="ov-route-button" onClick={() => {
      if (mine.length) return start()
      if (playing) return go(last)
      setHot(-1); setTip(null); setState({ base: last, mine: [], at: 0 }); setPlaying(true)
    }}>{mine.length ? 'Start over' : playing ? 'Skip to the last try' : `Watch all ${tries.length} tries`}</button>}
    {(note || mine.length > 0) && <p className="ov-play-note">{note}{mine.length > 0 && <> Your score is worked out on this page and goes nowhere.</>}</p>}
    <div className="ov-play-table"><table><caption>The length of each try</caption><thead><tr><th>Try</th><th>Length</th></tr></thead>
      <tbody>{tries.map((attempt, i) => <tr key={i}><th>{i + 1}</th><td>{amount(attempt.score)} {unit}</td></tr>)}</tbody></table></div>
  </section>
}

/** The stops fill the width. A flat map is drawn taller than it is, which leaves every crossing where it was. */
function layout(stops: RouteRecord['stops'], width: number) {
  const xs = stops.map(stop => stop[0]), ys = stops.map(stop => stop[1]), [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const pad = 14, height = Math.round(clamp((width - 2 * pad) * (y1 - y0) / (x1 - x0 || 1) + 2 * pad, width < 480 ? 230 : 260, 420))
  const x = (value: number) => Number((pad + (value - x0) / (x1 - x0 || 1) * (width - 2 * pad)).toFixed(1))
  const y = (value: number) => Number((height - pad - (value - y0) / (y1 - y0 || 1) * (height - 2 * pad)).toFixed(1))
  return { x, y, height, line: ([a, b]: Leg) => ({ x1: x(stops[a]![0]), y1: y(stops[a]![1]), x2: x(stops[b]![0]), y2: y(stops[b]![1]) }) }
}

/** Rings that would cover each other stand side by side. */
function spread(spots: { x: number; y: number }[]) {
  for (let i = 1; i < spots.length; i++) {
    const a = spots[i - 1]!, b = spots[i]!, middle = (a.x + b.x) / 2
    if (Math.hypot(a.x - b.x, a.y - b.y) < 20) { a.x = middle - 11; b.x = middle + 11 }
  }
  return spots
}

/** The line under the map: every try's length, and from the reader's first move a closer look at the last few and theirs. */
function trail(scores: readonly number[], all: readonly number[], base: number, moves: number, width: number, em: number) {
  const from = moves ? Math.max(0, base - 2) : 0, to = moves ? base + moves + .5 : scores.length - 1
  const seen = [...moves ? scores.slice(from) : scores, ...moves ? [all.at(-1)!] : []], low = Math.min(...seen), high = Math.max(...seen)
  const top = 50, foot = top + 54, pad = 8
  const x = (step: number) => Number((pad + clamp((step - from) / (to - from || 1), 0, 1) * (width - 2 * pad)).toFixed(1))
  const y = (score: number) => Number((foot - 8 - (score - low) / (high - low || 1) * (foot - top - 8)).toFixed(1))
  const path = (start: number, stop: number) => scores.slice(start, stop + 1).map((score, i) => `${i ? 'L' : 'M'}${x(start + i)} ${y(score)}`).join('')
  const shownTo = scores.length - 1, name = (step: number) => `${moves && step > base ? `Your move ${step - base}` : `Try ${step + 1}`}, ${amount(scores[step]!)}`
  return { x, y, foot, words: foot + em * 1.3, height: Math.round(foot + em * 1.7), machine: path(from, Math.min(base, shownTo)), own: moves ? path(base, shownTo) : null,
    step: (px: number) => Math.round(from + clamp((px - pad) / (width - 2 * pad), 0, 1) * (to - from)), first: name(from), last: name(shownTo),
    beads: scores.map((score, step) => ({ step, x: x(step), y: y(score), own: moves > 0 && step > base })).filter(bead => bead.step >= from && (scores.length < 60 || bead.own)) }
}
