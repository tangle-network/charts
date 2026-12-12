import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { spanRunning } from './flow-waterfall-model.js'
import { tokenMilliseconds, useMotionAllowed } from './agent-graph/run-ui-state.js'
import type { FlowSpan } from '../flow-trace.js'

export interface RowMotion { enter?: number; settle?: boolean }

interface MotionFrame {
  running: Map<string, boolean>
  active: Map<string, RowMotion & { until: number }>
  next: number
}

export function useRowMotion(rows: readonly { id: string; span?: FlowSpan }[], surface: RefObject<HTMLElement | null>): ReadonlyMap<string, RowMotion> {
  const allowed = useMotionAllowed()
  const timing = useRef({ hold: 0, stagger: 0 })
  const previous = useRef<MotionFrame | null>(null)
  const [expiry, setExpiry] = useState(0)

  // Resolve scoped CSS on the mounted surface. Selection, playback and stream
  // ticks must not insert style probes or force layout during React render.
  useEffect(() => {
    const element = surface.current
    if (!element || !allowed) return
    timing.current = {
      hold: tokenMilliseconds('--duration-arrive', element) + tokenMilliseconds('--duration-stream', element),
      stagger: tokenMilliseconds('--stagger-step', element),
    }
  }, [surface, allowed])

  const frame = useMemo(() => {
    const now = Date.now()
    const { hold, stagger } = timing.current
    const prior = previous.current
    const running: MotionFrame['running'] = new Map()
    const active: MotionFrame['active'] = new Map()
    let next = Infinity, order = 0
    for (const row of rows) {
      const isRunning = !!row.span && spanRunning(row.span)
      running.set(row.id, isRunning)
      if (!allowed) continue
      let entry = prior?.active.get(row.id)
      if (!prior?.running.has(row.id)) {
        entry = { enter: Math.min(order++, 4) * stagger, until: now + hold + 4 * stagger }
      } else if (prior.running.get(row.id) && !isRunning) {
        entry = { settle: true, until: now + hold }
      }
      if (entry && (!prior || entry.until > now)) {
        active.set(row.id, entry)
        next = Math.min(next, entry.until)
      }
    }
    return { running, active, next }
  }, [rows, expiry, allowed])

  // A render abandoned by React must not consume the next arrival.
  useLayoutEffect(() => { previous.current = frame }, [frame])
  useEffect(() => {
    if (!Number.isFinite(frame.next)) return
    const timer = setTimeout(() => setExpiry(value => value + 1), Math.max(0, frame.next - Date.now()))
    return () => clearTimeout(timer)
  }, [frame.next, expiry])

  return frame.active
}
