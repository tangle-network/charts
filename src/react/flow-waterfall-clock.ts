import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FlowSpan } from '../flow-trace.js'
import type { ViewWindow } from './flow-waterfall-time.js'

/** The graph changes when an identified agent starts or finishes. An open
 * span's observed end advances with the snapshot and is not a finish. */
export function teamChangeTimes(spans: readonly FlowSpan[], limit: number) {
  const times = new Set<number>()
  for (const { kind, id, startMs, endMs, status, approx } of spans) {
    if (kind !== 'pipeline' || !id || !Number.isFinite(startMs) || startMs < 0 || startMs > limit) continue
    times.add(startMs)
    const finished = status === 'done' || status === 'failed' || status === 'stopped'
    if (finished && !approx && Number.isFinite(endMs) && endMs >= startMs && endMs <= limit) times.add(endMs)
  }
  // Restart and the return button already reach the two ends.
  const sorted = [...times].sort((a, b) => a - b)
  return sorted.some(t => t > 0 && t < limit) ? sorted : []
}

export interface TraceClockInput {
  root: RefObject<HTMLElement | null>
  slider: RefObject<HTMLInputElement | null>
  /** Observed trace end; live traces advance past it until the next snapshot. */
  observedTotal: number
  live: boolean
  startedAt?: number
  /** Snapshot identity; a new snapshot re-anchors live time. */
  snapshot: unknown
  playing: boolean
  speed: number
  /** Null follows the trace end (live) or shows it whole (recorded). */
  position: number | null
  onPlaybackEnd: (positionMs: number | null) => void
  onTimeChange?: (positionMs: number) => void
  /** The visible window for a clock value; null zoom fits the trace. */
  view: (clockMs: number) => ViewWindow
  /** Timeline width in px available to bars. */
  trackPx: number
}

export interface TraceClock {
  /** Clock value at React's cadence (10 Hz while moving), for labels and totals. */
  clockMs: number
  /** Latest live end, read synchronously by playback and scrub handlers. */
  limitMs: () => number
  /** Playback position at frame cadence, for pause. */
  positionMs: () => number
}

const TEXT_INTERVAL_MS = 100

/** Drives the trace clock. Bars, the cursor and the axis read CSS variables written here every frame,
 * so live growth and playback cost no React render per frame; text updates at 10 Hz. */
export function useTraceClock(input: TraceClockInput): TraceClock {
  const { root, slider, observedTotal, live, snapshot, playing, position, view, trackPx } = input
  const [clockMs, setClockMs] = useState(position ?? observedTotal)
  const receivedAt = useRef(Date.now())
  const playhead = useRef(position ?? observedTotal)
  const geometry = useRef<Partial<Record<'--fw-t' | '--fw-v0' | '--fw-k', number>>>({})
  const latest = useRef(input)
  latest.current = input

  useEffect(() => { receivedAt.current = Date.now() }, [snapshot])
  const liveNow = () => {
    const { observedTotal: total, startedAt: origin, live: isLive } = latest.current
    if (!isLive) return total
    return Math.max(total, origin === undefined ? total + Date.now() - receivedAt.current : Date.now() - origin)
  }

  const paint = (t: number, limit = liveNow()) => {
    if (!root.current) return
    const { startMs, endMs } = latest.current.view(t)
    const k = Math.max(1e-9, latest.current.trackPx / Math.max(1, endMs - startMs))
    const following = latest.current.live && !latest.current.playing && latest.current.position === null
    for (const [name, value, scale] of [['--fw-t', t, k], ['--fw-v0', startMs, k], ['--fw-k', k, endMs - startMs]] as const) {
      const distance = Math.abs(value - (geometry.current[name] ?? NaN)) * scale
      if (following && Number.isFinite(distance) && distance < .25) continue
      root.current.style.setProperty(name, String(value)); geometry.current[name] = value
    }
    if (slider.current) { slider.current.max = String(Math.max(1, limit, t)); slider.current.value = String(t) }
  }

  useLayoutEffect(() => {
    if (position === clockMs) return
    if (position === null && playing) latest.current.onPlaybackEnd(null)
    playhead.current = position ?? (live ? liveNow() : observedTotal)
    paint(playhead.current); setClockMs(playhead.current)
  }, [position])
  useLayoutEffect(() => {
    if (!live && !playing) {
      const t = position ?? observedTotal
      paint(t)
      setClockMs(t)
      return
    }
    paint(playing ? playhead.current : position ?? liveNow())
    let frame = 0
    let last = performance.now()
    let lastText = 0
    const step = (now: number) => {
      const delta = Math.max(0, now - last)
      last = now
      let t: number
      const limit = liveNow()
      if (playing) {
        playhead.current = Math.min(limit, playhead.current + delta * latest.current.speed)
        t = playhead.current
        if (t >= limit && !latest.current.live) {
          paint(t, limit)
          setClockMs(t)
          latest.current.onPlaybackEnd(t)
          return
        }
      } else t = latest.current.position ?? limit
      paint(t, limit)
      if (now - lastText >= TEXT_INTERVAL_MS) { lastText = now; setClockMs(t); if (latest.current.playing) latest.current.onTimeChange?.(t) }
      frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
    // Fixed marks update with data; following live only repaints perceptible geometry drift.
  }, [live, playing, observedTotal, view, trackPx])

  return { clockMs, limitMs: liveNow, positionMs: () => playhead.current }
}

/** State the host may own: its value wins when given, and every change is reported either way. */
export function useHostable<T>(value: T | undefined, onChange: ((next: T) => void) | undefined, initial: T | (() => T)) {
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

/** Playback commands share one policy across buttons, scrubbing and keyboard actions. `slack` is how close to the end counts as
 * the end, in the position's own unit. */
export function usePlayback(position: number | null, setPosition: (value: number | null) => void, slack = 1) {
  const [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1)
  return { playing, setPlaying, speed, setSpeed,
    end: (at: number | null) => { setPlaying(false); if (at !== null) setPosition(at) },
    scrub: (at: number, limit: number) => { setPlaying(false); setPosition(Math.min(at, limit)) },
    toggle: (at: number, limit: number) => { if (playing) { setPosition(at); setPlaying(false) } else { if (position === null || position >= limit - slack) setPosition(0); setPlaying(true) } },
    restart: () => { setPosition(0); setPlaying(false) }, follow: () => { setPosition(null); setPlaying(false) },
  }
}
