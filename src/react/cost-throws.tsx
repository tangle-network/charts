import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Tooltip, type Tip, useWidth } from './live-presentation.js'
import { clamp, dodge, HandlePlot, MIN_PLAYS, nice, PlayAnswer, spell, word } from './play-handle.js'

/** One finished play and what it cost in the same terms as the limit being chosen. */
export interface CostPlay {
  label: string
  usd: number
  hours: number
  agents?: number
  /** Whether it reached its goal; leave out when that was never checked. */
  reached?: boolean | null
}
export interface CostThrowsProps {
  /** Finished plays with a complete cost. Under `MIN_PLAYS` of them the chart draws nothing. */
  plays: readonly CostPlay[]
  /** The limit being considered, held by the caller. */
  cap: number
  onCap: (usd: number) => void
  /** The lowest limit the handle can ask for. */
  min?: number
  /** What the play being decided about has cost so far. Only plays that cost more than this are counted. */
  spent?: number
  /** The product's word for the limit. */
  noun?: string
  /** Below the picture: whose plays these are, and how many are left out. */
  note?: ReactNode
}

export const money = (usd: number) => usd > 0 && usd < .005 ? 'under $0.01'
  : '$' + usd.toLocaleString('en-US', usd >= 100 || Number.isInteger(usd) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const article = (amount: string) => /^\$(?:8|1[18](?![\d])|1[18],)/.test(amount) ? 'An' : 'A'
const middle = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b), n = sorted.length
  return n % 2 ? sorted[(n - 1) / 2]! : (sorted[n / 2 - 1]! + sorted[n / 2]!) / 2
}

/** The dollars the axis covers, and the handle's step on it. `cap` is a limit it must have room to raise. */
export function costAxis(plays: readonly CostPlay[], min = 0, spent = 0, cap = 0) {
  const costs = plays.map(play => play.usd).sort((a, b) => a - b)
  const end = nice(Math.max(costs[Math.floor((costs.length - 1) * .95)] ?? 0, spent * 1.5, min * 1.5, cap * 1.5, .05), [1, 1.5, 2, 3, 5, 7.5, 10])
  return { end, step: Math.max(.01, nice(end / 60)) }
}

/** What a limit would have done to the plays that got at least this far. "Saved" stops each one exactly at the limit. */
export function costAnswer(plays: readonly CostPlay[], cap: number, spent?: number, noun = 'limit') {
  const ahead = spent === undefined ? plays : plays.filter(play => play.usd > spent)
  const over = ahead.filter(play => play.usd > cap)
  const saved = over.reduce((sum, play) => sum + play.usd - cap, 0)
  const checked = over.filter(play => play.reached != null), won = checked.filter(play => play.reached).length
  const far = spent === undefined ? '' : ' that got this far', limit = `${article(money(cap))} ${money(cap)} ${noun}`
  const text = !ahead.length ? `None of the ${plays.length} plays cost more than ${money(spent!)}.`
    : ahead.length === 1 ? `${limit} would ${over.length ? '' : 'not '}have stopped the one play${far}.`
    : `${limit} would have stopped ${over.length || 'none'} of the ${ahead.length} plays${far}.`
  const effect = over.length ? `Stopping ${over.length === 1 ? 'it' : 'them'} there would have saved ${money(saved)}.` : null
  const loss = !checked.length ? null
    : checked.length < over.length ? `Of the ${checked.length} with a checked goal, ${word(won)} reached it.`
    : over.length === 1 ? `It ${won ? 'reached' : 'did not reach'} its goal.`
    : `${word(won).replace(/^./, letter => letter.toUpperCase())} of them reached ${won === 1 ? 'its' : 'their'} goal.`
  return { ahead: ahead.length, stopped: over.length, saved, won, text, effect, loss }
}

/** What would a limit save, and what would it lose? Every finished play is thrown from $0 and lands on what it cost. */
export function CostThrows({ plays, cap, onCap, min = 0, spent, noun = 'limit', note }: CostThrowsProps) {
  const [ref, width, em] = useWidth<HTMLDivElement>(), [tip, setTip] = useState<Tip | null>(null), [hot, setHot] = useState(-1)
  const id = useId(), clip = id.replace(/\W/g, '')
  // The axis has room for the limit it opened on, or it would move under the handle. A limit typed past it opens it again.
  const [reach, setReach] = useState(cap)
  const { end, step } = useMemo(() => costAxis(plays, min, spent, reach), [plays, min, spent, reach])
  if (cap > end) setReach(cap)
  const shape = useMemo(() => width ? layout(plays, end, width, em, spent) : null, [plays, end, width, em, spent])
  const answer = costAnswer(plays, cap, spent, noun)
  const line = shape ? shape.x(Math.min(cap, end)) : 0
  const ballLabel = useRef<SVGTextElement>(null)
  useLayoutEffect(() => {
    const node = ballLabel.current, ball = shape?.ball
    if (!node || !ball) return
    const wide = node.getComputedTextLength?.() ?? 0
    dodge(node, ball.x - 14 >= wide ? ball.x - 14 : ball.x + 14 + wide, line, width)
  }, [shape, line, width])
  if (plays.length < MIN_PLAYS) return null
  const lowest = min || step
  const ask = (usd: number) => onCap(usd < lowest + step / 2 ? lowest : Number(clamp(Math.round(usd / step) * step, lowest, end).toFixed(2)))
  const by = (steps: number) => {
    if (!Number.isFinite(steps)) return onCap(steps > 0 ? end : lowest)
    const from = cap / step
    onCap(Number(clamp(((steps > 0 ? Math.floor(from + 1e-6) : Math.ceil(from - 1e-6)) + steps) * step, lowest, end).toFixed(2)))
  }
  const early = (play: CostPlay) => spent !== undefined && play.usd <= spent
  const arcs = shape && plays.map((play, i) => <path key={i} d={shape.arcs[i]} pathLength={1} data-early={early(play) || undefined}
    data-won={play.reached || undefined} data-hot={i === hot || undefined}/>)
  return <section className="ov-plays ov-cost-throws" aria-labelledby={id}>
    <PlayAnswer width={width} longest={<Answer {...costAnswer(plays, lowest, spent, noun)}/>}><Answer id={id} {...answer}/></PlayAnswer>
    <div ref={ref} className="ov-play-size">{shape && <HandlePlot className="ov-throws" label={`${noun[0]!.toUpperCase()}${noun.slice(1)} in dollars`} min={lowest} max={end} value={cap}
      text={money(cap)} spoken={[answer.text, answer.effect, answer.loss].filter(Boolean).join(' ')} x={line} foot={shape.ground} width={width} height={shape.height}
      onMove={px => ask(shape.usd(px))} onStep={by}
      onHover={point => {
        let best = -1, far = 12
        if (point) shape.dots.forEach((dot, i) => {
          const away = dot ? Math.hypot(dot.x - point.x, dot.y - point.y) : Infinity
          if (away < far) { far = away; best = i }
        })
        if (best === hot) return
        setHot(best)
        const play = plays[best], dot = shape.dots[best]
        setTip(play && dot ? { x: dot.x + 12, y: dot.y + 12, title: play.label, lines: [
          { label: 'Cost', value: money(play.usd) }, { label: 'Ran', value: spell(play.hours) },
          ...play.agents ? [{ label: 'Agents', value: String(play.agents) }] : [],
          ...play.reached != null ? [{ label: 'Goal', value: play.reached ? 'Reached' : 'Not reached' }] : [],
        ] } : null)
      }}>
      <svg width={width} height={shape.height} viewBox={`0 0 ${width} ${shape.height}`} aria-hidden>
        <defs><clipPath id={clip + 'a'}><rect width={line} height={shape.height}/></clipPath>
          <clipPath id={clip + 'b'}><rect x={line} width={Math.max(0, width - line)} height={shape.height}/></clipPath></defs>
        <g className="ov-throw-arcs" clipPath={`url(#${clip}a)`}>{arcs}</g>
        <g className="ov-throw-arcs" data-gone clipPath={`url(#${clip}b)`}>{arcs}</g>
        <line className="ov-throw-ground" x1={0} x2={width} y1={shape.ground} y2={shape.ground}/>
        {plays.map((play, i) => shape.dots[i] && <circle key={i} className="ov-throw-dot" cx={shape.dots[i]!.x} cy={shape.dots[i]!.y} r={shape.dot}
          data-gone={play.usd > cap || undefined} data-won={play.reached || undefined} data-early={early(play) || undefined}/>)}
        {shape.half !== null && <>
          {shape.bracket && <path className="ov-throw-half" d={`M${shape.x(0)} ${shape.row - em * .7}v5H${shape.x(shape.half)}v-5`}/>}
          {shape.ball && <path className="ov-throw-aim" d={shape.ball.aim}/>}
          <text y={shape.row} x={shape.halfAt}>{shape.halfWords}</text></>}
        {shape.beyondWords && <text y={shape.beyondRow} x={width} textAnchor="end">{shape.beyondWords}</text>}
        {shape.ball && <><path className="ov-throw-trail" d={shape.ball.trail}/><circle className="ov-throw-ball" cx={shape.ball.x} cy={shape.ball.y} r={em * .45}/>
          <text ref={ballLabel} x={shape.ball.x - 14} y={shape.ball.y - em * .5} textAnchor="end">This play</text></>}
        {shape.ticks.map(tick => <text key={tick} className="ov-play-tick" x={shape.x(tick)} y={shape.height - em * .3} textAnchor={!tick ? 'start' : tick === end ? 'end' : 'middle'}>{money(tick)}</text>)}
      </svg>
      <Tooltip tip={tip}/>
    </HandlePlot>}</div>
    <p className="ov-play-note">Each arc is one play, landing on what it cost. Higher arcs ran longer.{note && <> {note}</>}</p>
    <div className="ov-play-table"><table><caption>What each {noun} would have done</caption>
      <thead><tr><th>{noun}</th><th>Plays stopped</th><th>Saved</th><th>Stopped plays that reached their goal</th></tr></thead>
      <tbody>{(shape?.ticks ?? []).filter(tick => tick >= Math.max(lowest, spent ?? 0)).map(tick => {
        const row = costAnswer(plays, tick, spent, noun)
        return <tr key={tick}><th>{money(tick)}</th><td>{row.stopped} of {row.ahead}</td><td>{money(row.saved)}</td><td>{row.won}</td></tr>
      })}</tbody></table></div>
  </section>
}

function Answer({ id, text, effect, loss, won }: { id?: string } & ReturnType<typeof costAnswer>) {
  // The ring is the key to the picture's rings: it stays on the line of the word it stands beside.
  const first = loss?.split(' ')[0] ?? ''
  return <><p id={id} className="ov-play-lead">{text}</p>
    {effect && <p>{effect}{loss && <> <span className="ov-throw-lost">{won > 0 && <i className="ov-throw-ring" aria-hidden/>}{first}</span>{loss.slice(first.length)}</>}</p>}</>
}

/** A square root gives the many cheap plays room beside the few dear ones. */
function layout(plays: readonly CostPlay[], end: number, width: number, em: number, spent?: number) {
  const narrow = width < 480, left = 1, right = 1, dot = narrow ? 2.4 : 3, wide = dot * 2 + 1
  const x = (usd: number) => left + Math.sqrt(Math.max(0, usd) / end) * (width - left - right)
  const longest = Math.max(...plays.map(play => play.hours), .01)
  const columns = new Map<number, number>()
  const cells = plays.map(play => {
    if (play.usd > end) return null
    const column = Math.round(x(play.usd) / wide), row = columns.get(column) ?? 0
    columns.set(column, row + 1)
    return { column, row }
  })
  const deepest = Math.max(1, ...columns.values())
  // Many plays at one price close their dots up rather than growing the picture.
  const gap = Math.min(wide, (narrow ? 72 : 90) / deepest), deep = deepest * gap
  const top = 52, ground = top + clamp(width * .32, 120, 240)
  const arcs = plays.map(play => {
    const a = x(0), b = x(play.usd), rise = (ground - top) * (play.hours / longest) ** .55
    return `M${a} ${ground}Q${((a + b) / 2).toFixed(1)} ${(ground - 2 * rise).toFixed(1)} ${b.toFixed(1)} ${ground}`
  })
  const ahead = spent === undefined ? plays : plays.filter(play => play.usd > spent)
  // The middle of four plays is not a tendency.
  const typical = ahead.length >= 5 ? middle(ahead.map(play => play.usd)) : null
  const half = typical !== null && typical <= end ? typical : null
  const beyond = plays.filter(play => play.usd > end).length, halfWords = half !== null && `Half of them cost under ${money(half)}`
  const beyondWords = beyond > 0 && `${beyond} cost over ${money(end)}`
  // Generous letters, so two notes that might meet take a row each.
  const letters = (words: string | false) => words ? words.length * em * .56 : 0
  // The bracket needs its words past its end. Without that room the words stand alone, under the middle play.
  const bracket = half !== null && spent === undefined && x(half) + 8 + letters(halfWords) <= width
  const halfAt = half === null ? 0 : bracket ? x(half) + 8 : clamp(x(half) - letters(halfWords) / 2, 0, Math.max(0, width - letters(halfWords)))
  const rows = halfWords && beyondWords && halfAt + letters(halfWords) + 16 > width - letters(beyondWords) ? 2 : 1
  const row = ground + deep + em * 1.7, height = Math.round(row + em * (rows * 1.5 + .5))
  let ball: { x: number; y: number; trail: string; aim: string } | null = null
  if (spent !== undefined) {
    const from = x(0), bx = x(Math.min(spent, end)), y = ground - (ground - top) * .6, to = half === null ? bx : x(half)
    ball = { x: bx, y, trail: `M${from} ${ground}Q${(from + bx) / 2} ${y} ${bx} ${y}`, aim: half === null ? '' : `M${bx} ${y}Q${(bx + to) / 2} ${y} ${to} ${ground}` }
  }
  // From the dear end down, so the wide part of the axis carries the round numbers.
  const ticks = [end]
  for (let ten = 10 ** Math.floor(Math.log10(end)); ten >= .01; ten = Number((ten / 10).toPrecision(1))) for (const n of [5, 2, 1]) {
    const tick = Number((n * ten).toPrecision(1)), room = x(ticks[0]!) - x(tick)
    if (tick < end && room >= em * (ticks.length > 1 ? 3.4 : 3.8) && x(tick) - x(0) >= em * 2.4) ticks.unshift(tick)
  }
  ticks.unshift(0)
  return { x, usd: (px: number) => clamp((px - left) / (width - left - right), 0, 1) ** 2 * end, arcs, half, bracket, halfAt, halfWords, beyondWords, beyondRow: row + (rows - 1) * em * 1.5, ball, ticks, ground, row, height, dot,
    dots: cells.map(cell => cell && { x: clamp(cell.column * wide, dot, width - dot), y: ground + dot + 6 + cell.row * gap }) }
}
