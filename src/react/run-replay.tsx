import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { checkerClass } from '../outcomes.js'
import { drawRuns, endWords, hasKnownTimes, placeRuns, type PlacedVersion, runAnswer, runAt, runCurvesGap, type RunCurvesData, type RunEvent, type RunLine, type RunMark, type RunModel, runRead, runStandings, type RunVersion, type RunView, scoreKnown, type CurveRun, undated } from '../run-curves.js'
import { capitalize, plural } from '../text.js'
import { useHostable, usePlayback } from './flow-waterfall-clock.js'
import { type Tip, Tooltip, useWidth } from './live-presentation.js'
import { clamp, HandlePlot, PlayAnswer } from './play-handle.js'

export interface RunReplayProps {
  /** Runs, arms, axes and scores, as the producer recorded them. Memoize it: a new object redraws every run. */
  data: RunCurvesData
  /** An axis id. Default: the first. */
  defaultAxis?: string
  defaultLine?: RunLine
  defaultView?: RunView
  /** The amount on `defaultAxis` that the runs are drawn at, to share one playhead with another view; null follows the newest
   * record. While the host holds it the reader cannot change the axis. */
  position?: number | null
  onPositionChange?: (position: number | null) => void
  /** Opens a version or an event in the host's own reader. Without it an item with an `href` is a link. */
  onOpen?: (run: CurveRun, item: RunVersion | RunEvent) => void
  /** Below the picture: where the runs come from. */
  note?: ReactNode
}

/** A whole replay takes this many seconds, however long the runs took. */
const REPLAY_SECONDS = 14
const ROWS = 12, ITEMS = 5

/** Runs that save version after version: play them from the start, compare them at one moment, and open what each one had. */
export function RunReplay(props: RunReplayProps) {
  const gap = useMemo(() => runCurvesGap(props.data), [props.data])
  return gap ? <p className="ov-refusal" role="note">{gap}</p> : <Replay {...props}/>
}

function Replay({ data, defaultAxis, defaultLine = 'latest', defaultView = 'known', position, onPositionChange, onOpen, note }: RunReplayProps) {
  const [ref, width, em] = useWidth<HTMLDivElement>(), clip = `ov-run-${useId().replace(/\W/g, '')}`
  const [chosen, setAxis] = useState(defaultAxis), [line, setLine] = useState(defaultLine), [view, setView] = useState(defaultView)
  // Null follows the newest record, so a live page keeps moving until the reader picks a moment.
  const [picked, setMoment] = useHostable<number | null>(position, onPositionChange, null)
  const playback = usePlayback(picked, setMoment, 0), { playing } = playback, held = position !== undefined
  const [focus, setFocus] = useState<{ arm?: string; run?: string; version?: string }>({})
  const [tip, setTip] = useState<Tip | null>(null), [every, setEvery] = useState(false), [table, setTable] = useState(false)
  const wanted = held ? defaultAxis : chosen, axis = data.axes.some(item => item.id === wanted) ? wanted! : data.axes[0]!.id
  const model = useMemo(() => placeRuns(data, { axis, line, view }), [data, axis, line, view])
  const drawing = useMemo(() => width ? drawRuns(model, { width, size: em, head: 44, plot: width < 480 ? 220 : 300 }) : null, [model, width, em])
  const html = useMemo(() => drawing && {
    frame: { __html: drawing.frame }, averages: { __html: drawing.averages },
    runs: { __html: model.runs.map((_, index) => drawing.marks(index)).join('') },
  }, [drawing, model])
  const chosenRuns = useMemo(() => model.runs.flatMap((run, index) => (focus.run ? run.run.id === focus.run : run.run.arm === focus.arm) ? [index] : []), [model, focus.run, focus.arm])
  const front = useMemo(() => drawing && { __html: chosenRuns.map(index => drawing.marks(index)).join('') }, [drawing, chosenRuns])
  // The recorded moments, in order. Keys visit every one, so a dense record never hides a handoff or a failure between two steps.
  const stops = useMemo(() => {
    const at = new Set([0, model.max])
    for (const run of model.runs) {
      for (const placed of run.versions) { at.add(placed.at); if (model.view === 'known' && placed.known !== null) at.add(placed.known) }
      for (const event of run.events) at.add(event.at)
      if (run.end) at.add(run.end.at)
    }
    return [...at].sort((a, b) => a - b)
  }, [model])

  const moment = clamp(picked ?? model.max, 0, model.max)
  const standings = useMemo(() => runStandings(model, moment), [model, moment]), answer = runAnswer(model, moment, standings)
  const now = useRef(moment)
  now.current = moment
  useEffect(() => {
    if (!playing) return
    // With reduced motion the replay still runs, in a few still pictures.
    const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const from = now.current / model.max
    let began: number | null = null, frame = 0
    const step = (time: number) => {
      began ??= time
      const done = from + (time - began) / (REPLAY_SECONDS * 1000)
      if (done >= 1) return playback.follow()
      setMoment(Math.max(from, calm ? Math.floor(done * 12) / 12 : done) * model.max)
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [playing, model])

  const go = (at: number) => at >= model.max ? playback.follow() : playback.scrub(Math.max(0, at), model.max)
  const by = (steps: number) => {
    const last = stops.length - 1
    if (!Number.isFinite(steps)) return go(steps > 0 ? model.max : 0)
    const here = steps > 0 ? stops.filter(stop => stop <= moment).length - 1 : stops.findIndex(stop => stop >= moment)
    // A page is ten moments, or a twentieth of a long record.
    go(stops[clamp(here + (Math.abs(steps) > 1 ? Math.sign(steps) * Math.max(10, Math.ceil(last / 20)) : steps), 0, last)]!)
  }
  const near = (point: { x: number; y: number }, reach: number) => {
    let best: RunMark | null = null, far = reach
    const edge = drawing!.x(moment) + reach
    for (const hit of drawing!.hits) {
      if (hit.x > edge) continue
      const away = Math.hypot(hit.x - point.x, hit.y - point.y) + (chosenRuns.length && !chosenRuns.includes(hit.run) ? reach / 2 : 0)
      if (away < far) { best = hit; far = away }
    }
    return best
  }
  const arms = data.arms.map((arm, index) => ({ arm, index, count: model.runs.filter(run => run.arm === index).length })).filter(item => item.count)
  const inFocus = focus.arm ? standings.filter(item => item.run.run.arm === focus.arm) : standings
  const rows = inFocus.slice(0, every && !playing ? undefined : ROWS)
  const reading = focus.run ? model.runs.find(run => run.run.id === focus.run) : undefined
  const many = data.runs.length > 1

  return <section className="ov-plays ov-run-replay" aria-label={`${capitalize(data.measure.label)} by ${model.axis.label.toLowerCase()}`}>
    <PlayAnswer width={width}><p className="ov-play-lead">{answer}</p></PlayAnswer>
    <div className="ov-run-controls">
      <button type="button" className="ov-run-play" onClick={() => playback.toggle(moment, model.max)}>
        {playing ? 'Pause' : 'Play'}</button>
      {data.axes.length > 1 && !held && <Choice label="Along" value={axis} onChange={next => { playback.follow(); setAxis(next) }} options={data.axes.map(item => [item.id, item.label])}/>}
      <Choice label="Line" value={line} onChange={next => setLine(next as RunLine)} options={[['latest', 'Newest score'], ['best', 'Best so far']]}/>
      {hasKnownTimes(data, axis) && <Choice label="Scores" value={view} onChange={next => setView(next as RunView)} options={[['known', 'As known then'], ['scored', 'With later scores']]}/>}
    </div>
    {many && <div className="ov-run-arms" role="group" aria-label="Show one arm">{arms.map(({ arm, index, count }) =>
      <button key={arm.id} type="button" aria-pressed={focus.arm === arm.id} onClick={() => setFocus(focus.arm === arm.id ? {} : { arm: arm.id })}>
        <Chip arm={index}/>{arm.label}, {count} {plural(count, 'run')}</button>)}</div>}
    <div ref={ref} className="ov-play-size">{drawing && html && <HandlePlot className="ov-run-plot" label={model.axis.label} min={0} max={Number(model.max.toFixed(4))} value={Number(moment.toFixed(4))}
      text={moment ? model.amount(moment) : 'Start'} spoken={answer} x={drawing.x(moment)} foot={drawing.foot} width={width} height={drawing.height}
      onMove={px => go(drawing.amount(px))} onStep={by}
      onPick={(point, touch) => {
        const hit = near(point, touch ? 24 : 12)
        if (!hit) return
        go(model.view === 'known' ? hit.placed.known! : hit.placed.at)
        setFocus({ run: model.runs[hit.run]!.run.id, version: hit.placed.version.id })
      }}
      onHover={point => {
        const hit = point && near(point, 12)
        setTip(hit && hit.x <= drawing.x(moment) + 1 ? { x: hit.x + 12, y: hit.y + 12, title: model.runs[hit.run]!.run.label, lines: [
          { label: hit.placed.version.label ?? hit.placed.version.id, value: model.score(hit.placed.version.value!) },
          { label: 'Saved at', value: model.amount(hit.placed.at) },
          ...hit.placed.known === null ? [] : [{ label: 'Score known at', value: model.amount(hit.placed.known) }]] } : null)
      }}>
      <svg width={width} height={drawing.height} viewBox={`0 0 ${width} ${drawing.height}`} aria-hidden>
        <defs><clipPath id={clip}><rect x="0" y="0" width={moment >= model.max ? width : drawing.x(moment)} height={drawing.height}/></clipPath></defs>
        <g dangerouslySetInnerHTML={html.frame}/>
        <g clipPath={`url(#${clip})`}>
          <g className="tgc-runs" data-faint={chosenRuns.length || drawing.averages ? '' : undefined} dangerouslySetInnerHTML={html.runs}/>
          {!chosenRuns.length && <g dangerouslySetInnerHTML={html.averages}/>}
          {front && <g dangerouslySetInnerHTML={front}/>}
        </g>
      </svg>
      <Tooltip tip={tip}/>
    </HandlePlot>}</div>
    {(reading || !many) && <Reading key={(reading ?? model.runs[0]!).run.id} model={model} run={reading ?? model.runs[0]!} at={moment} version={focus.version} onOpen={onOpen}/>}
    {many && <ol className="ov-run-rows" aria-label="Runs at this moment, best first">{rows.map(({ run, standing, waiting, undated: unknown, ended }) =>
      <li key={run.run.id}><button type="button" aria-pressed={focus.run === run.run.id} onClick={() => setFocus(focus.run === run.run.id ? {} : { run: run.run.id })}>
        <Chip arm={run.arm}/><span>{run.run.label}</span><b>{standing ? model.score(standing.version.value!) : 'No score'}</b>
        <small>{[waiting ? `${waiting} ${model.view === 'known' ? 'waiting' : 'without a score'}` : '', unknown ? `${unknown} with an undated score` : '', endWords(run, ended)].filter(Boolean).join(', ')}</small></button></li>)}</ol>}
    {inFocus.length > ROWS && !playing && <button type="button" className="ov-route-button" onClick={() => setEvery(!every)}>{every ? 'Show fewer runs' : `Show all ${inFocus.length} runs`}</button>}
    <p className="ov-play-note">{runRead(model)}{note && <> {note}</>}</p>
    <details className="ov-run-table" onToggle={event => setTable(event.currentTarget.open)}><summary>Every recorded version</summary>
      {table && <div><table><thead><tr><th>Run</th><th>Version</th><th>Saved at</th><th>{capitalize(data.measure.label)}</th><th>Score known at</th></tr></thead>
        <tbody>{model.runs.flatMap(run => run.versions.map(placed => <tr key={`${run.run.id} ${placed.version.id}`}><th scope="row">{run.run.label}</th><td>{placed.version.label ?? placed.version.id}</td><td>{model.amount(placed.at)}</td>
          <td>{placed.version.value === null ? 'No score' : model.score(placed.version.value)}</td><td>{placed.known === null ? 'Not recorded' : model.amount(placed.known)}</td></tr>))}</tbody></table></div>}
    </details>
  </section>
}

const Chip = ({ arm }: { arm: number }) => <i className={`ov-run-chip ${checkerClass(arm)}`} aria-hidden/>

function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (value: string) => void }) {
  return <label>{label} <select aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{options.map(([id, words]) => <option key={id} value={id}>{words}</option>)}</select></label>
}

/** What one run had saved by this moment, newest first, each item with its exact evidence. */
function Reading({ model, run, at, version: chosen, onOpen }: { model: RunModel; run: RunModel['runs'][number]; at: number; version?: string; onOpen?: RunReplayProps['onOpen'] }) {
  const [every, setEvery] = useState(false), { ended } = runAt(model, run, at)
  const score = (placed: PlacedVersion) => {
    const value = placed.version.value
    if (undated(model, placed)) return 'has a score, but not when it became known'
    if (!scoreKnown(model, placed, at)) return model.view === 'known' ? 'waiting for a score' : 'no score'
    if (placed.known === null) return model.score(value!)
    return placed.known > at ? `${model.score(value!)}, known only at ${model.amount(placed.known)}` : `${model.score(value!)}, known at ${model.amount(placed.known)}`
  }
  const items = [
    ...run.events.map(({ event, at: when }, index) => ({ at: when, item: event as RunVersion | RunEvent, id: `event ${index}`, name: capitalize(event.kind), words: `at ${model.amount(when)}: ${event.label}` })),
    ...run.versions.map(placed => ({ at: placed.at, item: placed.version as RunVersion | RunEvent, id: placed.version.id, name: placed.version.label ?? placed.version.id, words: `saved at ${model.amount(placed.at)}: ${score(placed)}` })),
  ].filter(entry => entry.at <= at).reverse().sort((a, b) => b.at - a.at)
  const shown = every ? items : items.slice(0, Math.max(ITEMS, items.findIndex(entry => entry.id === chosen) + 1))
  return <div className="ov-run-reading" role="group" aria-label={run.run.label}>
    <h4>{run.run.label}</h4><p>{model.data.arms[run.arm]!.label}, {endWords(run, ended)}</p>
    {items.length ? <ul>{shown.map(entry => <li key={entry.id} aria-current={entry.id === chosen || undefined}>
      <span><b>{entry.name}</b> {entry.words}</span>
      {onOpen ? <button type="button" aria-label={`Open ${entry.name}`} onClick={() => onOpen(run.run, entry.item)}>Open</button>
        : entry.item.href && <a href={entry.item.href} aria-label={`Open ${entry.name}`}>Open</a>}
    </li>)}</ul> : <p>Nothing recorded by this moment.</p>}
    {shown.length < items.length && <button type="button" className="ov-route-button" onClick={() => setEvery(true)}>Show {items.length - shown.length} earlier</button>}
  </div>
}
