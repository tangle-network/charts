import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type Ref } from 'react'
import { Tooltip } from './live-presentation.js'

/** A controlled selection into Events.at. Indices always refer to the
 * caller's array, including when times are repeated or outside the window. */
export interface EventCursor {
  index: number
  onChange: (index: number) => void
  /** Restore keyboard focus after returning from a record. */
  ref?: Ref<HTMLDivElement>
  /** Short context to accompany the event time on hover and for screen readers. */
  describe?: (index: number) => string
  /** Keyboard shortcut for the host's action on the selected event. */
  onOpen?: (index: number) => void
}

type Point = { at: number; index: number; x: number }

export function EventSelection({ cursor, label, points, position, strip, width, time }: {
  cursor: EventCursor; label: string; points: Point[]; position: number; strip: number; width: number; time: (at: number) => string
}) {
  const [hover, setHover] = useState<{ x: number; drag: boolean }>()
  const pressed = useRef<{ x: number; drag: boolean } | null>(null)
  const previewing = hover != null
  useEffect(() => {
    if (!previewing) return
    // Hover need not have focus. Close the preview before a surrounding
    // inspector gets Escape.
    const dismiss = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        setHover(undefined)
      }
    }
    window.addEventListener('keydown', dismiss, true)
    return () => window.removeEventListener('keydown', dismiss, true)
  }, [previewing])
  const point = points[position]!
  // Events a few milliseconds apart can occupy the same pixel for hours.
  // A tap cycles that stack in time order. A drag keeps the nearest record.
  function target({ x, drag }: { x: number; drag: boolean }) {
    const hit = points.reduce((best, p, i) =>
      Math.abs(x - p.x) < Math.abs(x - points[best]!.x) ? i : best, position)
    if (drag) return hit
    const sameTick = (p: Point) => Math.abs(p.x - points[hit]!.x) < 1
    if (sameTick(point) && points[position + 1] && sameTick(points[position + 1]!)) return position + 1
    return points.findIndex(sameTick)
  }
  const describe = (i: number) => {
    const p = points[i]!
    return [time(p.at), cursor.describe?.(p.index), `${i + 1} of ${points.length}`].filter(Boolean).join(' · ')
  }
  function step(next: number) {
    const p = points[Math.max(0, Math.min(next, points.length - 1))]!
    if (p.index !== cursor.index) cursor.onChange(p.index)
  }
  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    switch (event.key) {
      case 'ArrowLeft': case 'ArrowDown': step(position - 1); break
      case 'ArrowRight': case 'ArrowUp': step(position + 1); break
      case 'Home': step(0); break
      case 'End': step(points.length - 1); break
      case 'PageUp': step(position + 10); break
      case 'PageDown': step(position - 10); break
      case 'Enter':
        if (!cursor.onOpen) return
        cursor.onOpen(point.index)
        break
      default: return
    }
    event.preventDefault()
    setHover(undefined)
  }
  const location = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return (e.clientX - box.left) * width / (box.width || width)
  }
  const preview = hover && target(hover)
  const over = preview == null ? null : points[preview]
  return <>
    <div ref={cursor.ref} role="slider" tabIndex={0} className="ov-event-cursor" aria-label={label}
      aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={position + 1} aria-valuetext={describe(position)}
      aria-keyshortcuts={cursor.onOpen ? 'Enter' : undefined}
      onKeyDown={keyDown}
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pressed.current = { x: e.clientX, drag: false }
        setHover({ x: location(e), drag: false })
      }}
      onPointerMove={e => {
        if (!e.isPrimary || (e.pointerType !== 'mouse' && !e.currentTarget.hasPointerCapture(e.pointerId))) return
        const down = pressed.current
        if (down && Math.abs(e.clientX - down.x) > 4) down.drag = true
        setHover({ x: location(e), drag: down?.drag ?? false })
      }}
      onPointerUp={e => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
        step(target({ x: location(e), drag: pressed.current?.drag ?? false }))
        pressed.current = null
        setHover(undefined)
      }}
      onPointerLeave={() => setHover(undefined)}
      onPointerCancel={() => { pressed.current = null; setHover(undefined) }}
      onBlur={() => setHover(undefined)}>
      <span style={{ left: point.x, height: strip }} />
      {over && over !== point && <span className="ov-event-preview" style={{ left: over.x, height: strip }} />}
    </div>
    <Tooltip tip={over && preview != null ? { x: over.x + 10, y: strip + 4, title: describe(preview), lines: [], outside: true } : null} />
  </>
}
