import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Tooltip, type Tip, useWidth } from './live-presentation.js'
import { clamp, dodge, HandlePlot, MIN_PLAYS, PlayAnswer, spell, word } from './play-handle.js'

/** One finished play whose goal was checked. */
export interface GoalPlay {
  label: string
  /** Hours until it reached its goal, or until it stopped without reaching it. */
  hours: number
  reached: boolean
}
export interface GoalRiverProps {
  /** Finished plays with a checked goal. Under `MIN_PLAYS` of them the chart draws nothing. */
  plays: readonly GoalPlay[]
  /** Hours the play being read has run. The handle follows it until the reader moves the handle. */
  at: number
  /** Below the picture: whose plays these are, and how many are left out. */
  note?: ReactNode
}

const HOURS = [5 / 60, 10 / 60, .25, .5, 1, 2, 3, 6, 12, 24, 48, 96, 168, 336, 720]

/** The hours the axis covers: nineteen of every twenty plays, every one that reached its goal, and the play being read. */
export function goalAxis(plays: readonly GoalPlay[], at: number) {
  const hours = plays.map(play => play.hours).sort((a, b) => a - b)
  const last = Math.max(0, ...plays.filter(play => play.reached).map(play => play.hours))
  const need = Math.max(hours[Math.floor((hours.length - 1) * .95)] ?? 0, last, at, 1 / 12) * 1.08
  // Whole units, so a play that is the oldest here does not move the axis every second.
  const unit = HOURS.find(hour => need / hour <= 24) ?? 720
  const end = Math.ceil(need / unit) * unit
  return { end, step: Math.min(HOURS.find(hour => end / hour <= 100) ?? 720, 1) }
}

/** What the picture says at one moment: of the plays still trying then, how many went on to reach their goal. */
export function goalAnswer(plays: readonly GoalPlay[], at: number) {
  const trying = plays.filter(play => play.hours > at), won = trying.filter(play => play.reached).length
  return {
    trying: trying.length, won,
    text: !trying.length ? `No play was still trying after ${spell(at)}.`
      : trying.length === 1 ? `The one play still trying after ${spell(at)} ${won ? 'reached' : 'did not reach'} its goal.`
      : `Of the ${trying.length} plays still trying after ${spell(at)}, ${word(won)} reached ${won === 1 ? 'its' : 'their'} goal.`,
  }
}

/** Will a running play reach its goal? Every finished play is a thread: it rises when it got there and falls when it stopped. */
export function GoalRiver({ plays, at, note }: GoalRiverProps) {
  const [ref, width, em] = useWidth<HTMLDivElement>(), [moved, setMoved] = useState<number | null>(null)
  const [tip, setTip] = useState<Tip | null>(null)
  const title = useId()
  const now = Math.max(0, at)
  const { end, step } = goalAxis(plays, now)
  const moment = clamp(moved ?? now, 0, end)
  const river = useMemo(() => width ? layout(plays, end, width, em) : null, [plays, end, width, em])
  const won = plays.filter(play => play.reached), last = Math.max(0, ...won.map(play => play.hours))
  const answer = goalAnswer(plays, moment)
  const labels = useRef<(SVGTextElement | null)[]>([])
  const line = river ? river.x(moment) : 0
  useLayoutEffect(() => { for (const label of labels.current) dodge(label, width - 2, line, width) }, [line, width, em, won.length, last])
  const got = won.length ? [`${won.length} reached the goal`, `none after ${spell(last)}`] : ['None reached the goal']
  if (plays.length < MIN_PLAYS) return null
  // Close to the play's own age the handle goes back to following it.
  const ask = (hours: number) => setMoved(Math.abs(hours - now) < step / 2 ? null : clamp(Math.round(hours / step) * step, 0, end))
  const by = (steps: number) => {
    if (!Number.isFinite(steps)) return setMoved(steps > 0 ? Math.floor(end / step) * step : 0)
    const from = moment / step
    setMoved(clamp(((steps > 0 ? Math.floor(from + 1e-6) : Math.ceil(from - 1e-6)) + steps) * step, 0, end))
  }
  const state = (play: GoalPlay) => play.hours <= moment ? 'past' : play.reached ? 'will' : 'live'
  return <section className="ov-plays ov-goal-river" aria-labelledby={title}>
    <PlayAnswer width={width}><p id={title} className="ov-play-lead">{answer.text}</p></PlayAnswer>
    <div ref={ref} className="ov-play-size">{river && <HandlePlot className="ov-river" label="Hours into the play" min={0} max={Number(end.toFixed(2))} value={Number(moment.toFixed(2))}
      text={moment ? spell(moment) + ' in' : 'At the start'} spoken={answer.text} x={line} foot={river.axis} width={width} height={river.height}
      onMove={px => ask(river.hours(px))} onStep={by}
      onHover={point => {
        const hit = point && river.items.reduce<{ item: Item; far: number } | null>((best, item) => {
          const far = item.leaves ? Infinity : Math.hypot(item.x - point.x, item.y - point.y)
          return far < (best?.far ?? 12) ? { item, far } : best
        }, null)?.item
        setTip(hit ? { x: hit.x + 12, y: hit.y + 12, title: hit.play.label,
          lines: [{ label: hit.play.reached ? 'Reached its goal' : 'Stopped short', value: spell(hit.play.hours) }] } : null)
      }}>
      <svg width={width} height={river.height} viewBox={`0 0 ${width} ${river.height}`} aria-hidden>
        {river.items.map((item, i) => <g key={i} data-end={item.play.reached ? 'won' : 'quit'} data-now={state(item.play)}>
          <path className="ov-river-run" d={item.run} strokeWidth={river.thick}/>
          {!item.leaves && <><path className="ov-river-turn" d={item.turn}/><circle cx={item.x} cy={item.y} r={river.dot}/></>}
        </g>)}
        {[...river.above.length > 1 ? got : [got.join(', ')], `${plays.length - won.length} stopped short`].map((words, i, all) =>
          <text key={i} ref={node => { labels.current[i] = node }} textAnchor="end" y={i === all.length - 1 ? river.below : river.above[i]}>{words}</text>)}
        {river.ticks.map(tick => <text key={tick} className="ov-play-tick" x={river.x(tick)} y={river.height - em * .3} textAnchor={tick ? 'middle' : 'start'}>{tick ? spell(tick) : 'Start'}</text>)}
      </svg>
      <Tooltip tip={tip}/>
    </HandlePlot>}</div>
    <p className="ov-play-note">Each thread is one play.{note && <> {note}</>}</p>
    <div className="ov-play-table"><table><caption>Plays by how long they had run</caption>
      <thead><tr><th>After</th><th>Still trying</th><th>Reached their goal later</th></tr></thead>
      <tbody>{(river?.ticks ?? []).map(tick => {
        const row = goalAnswer(plays, tick)
        return <tr key={tick}><th>{tick ? spell(tick) : 'The start'}</th><td>{row.trying}</td><td>{row.won}</td></tr>
      })}</tbody></table></div>
  </section>
}

interface Item { play: GoalPlay; x: number; y: number; run: string; turn: string; leaves: boolean }

/** Plays that got there lie on top, nearest the edge they leave by, so no thread crosses another on its way out. */
function layout(plays: readonly GoalPlay[], end: number, width: number, em: number) {
  const narrow = width < 480, left = 1, right = 1
  const pitch = clamp((narrow ? 110 : 140) / plays.length, .7, 5)
  const dot = narrow ? 2.4 : 3.2, wide = dot * 2 + 1.2, bend = narrow ? 18 : 34, air = narrow ? 14 : 20
  const x = (hours: number) => left + hours / end * (width - left - right)
  const side = (reached: boolean) => {
    const list = plays.filter(play => play.reached === reached).sort((a, b) => a.hours - b.hours)
    const columns = new Map<number, number>()
    const placed = list.map((play, rank) => ({ play, rank, column: Math.round(x(play.hours) / wide) })).reverse()
      .map(item => {
        const row = item.play.hours > end ? 0 : columns.get(item.column) ?? 0
        if (item.play.hours <= end) columns.set(item.column, row + 1)
        return { ...item, row, order: list.length - 1 - item.rank }
      })
    const deep = Math.max(0, ...columns.values())
    // A crowded moment closes its dots up rather than growing the picture.
    const gap = Math.min(wide, (narrow ? 64 : 84) / Math.max(1, deep))
    return { placed, gap, count: list.length, tall: deep * gap }
  }
  const up = side(true), down = side(false)
  const head = 44, line = em * 1.5
  // On a narrow picture the words at the top take two lines, so they fit on either side of the handle.
  const above = width < 660 ? [head + em, head + em + line] : [head + em]
  const start = head + line * above.length + up.tall + air, middle = start + up.count * pitch, foot = middle + down.count * pitch
  const below = foot + air + down.tall + line, axis = below + em * .7, height = Math.round(axis + em * 1.6)
  const items = [...up.placed.map(item => ({ ...item, dir: -1, gap: up.gap })), ...down.placed.map(item => ({ ...item, dir: 1, gap: down.gap }))]
    .map(({ play, column, row, order, dir, gap }): Item => {
      const lane = middle + dir * (order + .5) * pitch, leaves = play.hours > end
      const to = clamp(column * wide, dot, width - dot), from = Math.max(left, to - bend), y = dir < 0 ? start - air - row * gap : foot + air + row * gap
      const pull = (to - from) * .6
      return { play, x: to, y, leaves, run: `M${left} ${lane.toFixed(1)}H${(leaves ? width : from).toFixed(1)}`,
        turn: `M${from.toFixed(1)} ${lane.toFixed(1)}C${(from + pull).toFixed(1)} ${lane.toFixed(1)} ${(to - pull).toFixed(1)} ${y.toFixed(1)} ${to.toFixed(1)} ${y.toFixed(1)}` }
    })
  const every = HOURS.find(hour => x(hour) - left >= em * 4.6) ?? 720
  const ticks = Array.from({ length: Math.floor(end / every) + 1 }, (_, i) => i * every).filter(tick => !tick || x(tick) < width - em * 1.6)
  return { items, ticks, x, hours: (px: number) => clamp((px - left) / (width - left - right), 0, 1) * end, thick: Math.max(.6, pitch * .66), dot, above, below, axis, height }
}
