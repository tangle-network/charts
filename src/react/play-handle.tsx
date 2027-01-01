/** What `GoalRiver` and `CostThrows` share: the reader's handle over a picture of finished plays, and its words. */
import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'

/** Fewer finished plays than this say more about chance than about the next play, so neither chart draws. */
export const MIN_PLAYS = 20

export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
const small = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
export const word = (n: number) => small[n] ?? n.toLocaleString('en-US')

/** The first of 1, 2 or 5 times a power of ten that is at least `value`. */
export function nice(value: number, steps = [1, 2, 5, 10]) {
  const ten = 10 ** Math.floor(Math.log10(value))
  return Number((steps.find(step => step * ten >= value * .999999)! * ten).toPrecision(6))
}

/** "45 min", "2 h 40 min", "3 d 4 h", with spaces that never wrap. */
export function spell(hours: number) {
  const minutes = Math.round(hours * 60)
  if (minutes < 1) return 'under 1\u00a0min'
  const pair = (big: number, a: string, rest: number, b: string) => `${big}\u00a0${a}${rest ? `\u00a0${rest}\u00a0${b}` : ''}`
  if (minutes < 60) return `${minutes}\u00a0min`
  if (minutes < 48 * 60) return pair(Math.floor(minutes / 60), 'h', minutes % 60, 'min')
  const whole = Math.round(hours)
  return pair(Math.floor(whole / 24), 'd', whole % 24, 'h')
}

/** Keeps an end-anchored label off the handle's line: it stays at `home` until the line would cross it. */
export function dodge(node: SVGTextElement | null, home: number, line: number, width: number) {
  if (!node) return
  // jsdom has no text metrics.
  const wide = node.getComputedTextLength?.() ?? 0
  const crossed = line > home - wide - 12 && line < home + 12
  node.setAttribute('x', String(!crossed ? home : line - 12 - wide >= 0 ? line - 12 : Math.min(width, line + 12 + wide)))
}

/** Drag anywhere on the picture, or use the arrow keys on the handle. A finger moving up or down still scrolls the page. */
export function HandlePlot({ label, min, max, value, text, spoken, x, foot, width, height, className, onMove, onPick, onStep, onHover, children }: {
  label: string; min: number; max: number; value: number
  /** On the handle. */
  text: string
  /** The whole reading at this position, for a screen reader. */
  spoken: string
  x: number; foot: number; width: number; height: number; className: string
  /** A pointer asked for this x. */
  onMove: (x: number) => void
  /** A press or tap that stayed in one place, after its `onMove`. */
  onPick?: (point: { x: number; y: number }, touch: boolean) => void
  /** Keys: one step, a page (10), or either end. */
  onStep: (steps: number) => void
  onHover: (point: { x: number; y: number } | null) => void
  children: ReactNode
}) {
  const handle = useRef<HTMLDivElement>(null)
  const held = useRef<{ from: number; moving: boolean } | null>(null)
  useLayoutEffect(() => {
    const node = handle.current
    if (node) node.style.left = clamp(x - node.offsetWidth / 2, 0, Math.max(0, width - node.offsetWidth)) + 'px'
  }, [x, width, text])
  const at = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }
  const take = (event: PointerEvent<HTMLDivElement>) => {
    held.current!.moving = true
    event.currentTarget.setPointerCapture?.(event.pointerId)
    handle.current?.focus({ preventScroll: true })
    onHover(null)
  }
  const keys: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10, Home: -Infinity, End: Infinity }
  return <div className={`ov-play-plot ${className}`} style={{ height }}
    // A press would otherwise move focus off the handle it just moved, and the arrow keys with it.
    onMouseDown={event => event.preventDefault()}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return
      held.current = { from: event.clientX, moving: false }
      if (event.pointerType === 'touch') return
      take(event)
      onMove(at(event).x)
    }}
    onPointerMove={event => {
      const press = held.current
      if (!press) { if (event.pointerType !== 'touch') onHover(at(event)); return }
      if (!press.moving && Math.abs(event.clientX - press.from) > 5) take(event)
      if (press.moving) onMove(at(event).x)
    }}
    onPointerUp={event => {
      const press = held.current
      held.current = null
      if (!press) return
      onMove(at(event).x)
      if (Math.abs(event.clientX - press.from) <= 5) onPick?.(at(event), event.pointerType === 'touch')
    }}
    onPointerCancel={() => { held.current = null }}
    onPointerLeave={() => onHover(null)}>
    {children}
    <i className="ov-play-line" aria-hidden style={{ left: x, height: foot - 18 }}/>
    <div ref={handle} role="slider" tabIndex={0} className="ov-play-handle" aria-label={label}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={spoken}
      onKeyDown={(event: KeyboardEvent) => {
        const steps = keys[event.key]
        if (steps === undefined || event.altKey || event.ctrlKey || event.metaKey) return
        event.preventDefault()
        onStep(steps)
      }}>
      <svg viewBox="0 0 6 10" aria-hidden><path d="M5 1L1 5l4 4"/></svg>{text}<svg viewBox="0 0 6 10" aria-hidden><path d="M1 1l4 4-4 4"/></svg>
    </div>
  </div>
}

/** The answer above its picture. It keeps room for the longest one, and its height only grows at one width, so the picture
 * never moves under a drag. */
export function PlayAnswer({ children, longest, width }: { children: ReactNode; longest?: ReactNode; width: number }) {
  const ref = useRef<HTMLDivElement>(null), seen = useRef({ width: 0, tall: 0 })
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    if (seen.current.width !== width) { seen.current = { width, tall: 0 }; node.style.minHeight = '' }
    if (node.offsetHeight > seen.current.tall) { seen.current.tall = node.offsetHeight; node.style.minHeight = node.offsetHeight + 'px' }
  })
  return <div ref={ref} className="ov-play-answer"><div>{children}</div>{longest && <div className="ov-play-room" aria-hidden>{longest}</div>}</div>
}
