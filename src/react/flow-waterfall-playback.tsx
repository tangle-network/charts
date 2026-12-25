import type { CSSProperties, RefObject } from 'react'
import { SegmentedControl } from '@tangle-network/ui/primitives'
import { useWallClock } from './wall-clock.js'
import { ChevronGlyph, EndGlyph, FitGlyph, PauseGlyph, PlayGlyph, RestartGlyph, ZoomInGlyph, ZoomOutGlyph } from './flow-waterfall-icons.js'
import { type FlowSegment, formatSpanDuration, toneKey } from './flow-waterfall-model.js'
import type { FlowView } from './flow-waterfall-row.js'
import type { ViewWindow } from './flow-waterfall-time.js'

const SPEEDS = [0.5, 1, 1.5, 2, 4]

function elapsed(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(part => String(part).padStart(2, '0')).join(':')
}

export interface PlaybackBarProps {
  view: FlowView
  playing: boolean
  limit: number
  clockMs: number
  cursorAt?: number
  speed: number
  zoom: ViewWindow | null
  /** Whole-trace activity drawn under the scrub track. */
  marks: FlowSegment[]
  slider: RefObject<HTMLInputElement | null>
  teamChanges?: { previous?: () => void; next?: () => void }
  /** Shown while scrubbed away from the trace end. */
  followLabel?: string
  onTogglePlay: () => void
  onRestart: () => void
  onSpeed: (speed: number) => void
  onScrub: (ms: number) => void
  onFollow: () => void
  onZoom: (factor: number) => void
  onFit: () => void
}

/** Play, restart, speed, a scrub track over the trace's own activity, zoom and the legend. */
export function PlaybackBar({ view, playing, limit, clockMs, cursorAt, speed, zoom, marks, slider, teamChanges, followLabel,
  onTogglePlay, onRestart, onSpeed, onScrub, onFollow, onZoom, onFit }: PlaybackBarProps) {
  // Keep minute-scale navigation for a job that ran for hours. The clock
  // and rail retain their width as playback moves away from the end.
  const fast = limit >= 3 * 3_600_000 ? [60, 300] : limit >= 1_800_000 ? [60] : []
  const compact = view !== 'spans', clock = useWallClock()
  const stamp = cursorAt == null ? undefined : new Date(cursorAt)
  const speeds = [...(compact ? [1, 2, 4] : SPEEDS), ...fast]
  if (!speeds.includes(speed)) speeds.push(speed)
  const play = <button type="button" className="fw-round-button" aria-label={playing ? 'Pause' : 'Play'} disabled={limit === 0} onClick={onTogglePlay}>
    {playing ? <PauseGlyph /> : <PlayGlyph />}
  </button>
  return (
    <footer className={compact ? "fw-playback fw-playback-compact" : "fw-playback"} data-team-changes={teamChanges ? '' : undefined}>
      {teamChanges ? <div className="fw-team-controls" role="group" aria-label="Team playback">
        <button type="button" className="fw-icon-button" aria-label="Previous team change" title="Previous agent start or finish"
          disabled={!teamChanges.previous} onClick={teamChanges.previous}><ChevronGlyph /></button>
        {play}
        <button type="button" className="fw-icon-button" aria-label="Next team change" title="Next agent start or finish"
          disabled={!teamChanges.next} onClick={teamChanges.next}><ChevronGlyph /></button>
      </div> : play}
      <button type="button" className="fw-icon-button" aria-label="Restart" title="Replay from the start" disabled={limit === 0}
        onClick={onRestart}><RestartGlyph /></button>
      {compact && <SegmentedControl className="fw-segmented" aria-label="Playback speed" value={String(speed)}
          onValueChange={value => onSpeed(Number(value))}
          options={speeds.map(value => ({ value: String(value), label: value + 'x' }))}/>}
      {(!compact || teamChanges) && <label className="fw-speed"><span className="fw-sr-only">Playback speed</span>
          <select aria-label="Playback speed" value={speed} onChange={event => onSpeed(Number(event.target.value))}>
            {speeds.map(value => <option key={value} value={value}>{value}x</option>)}
          </select>
        </label>}
      <div className="fw-overview" style={{ '--fw-progress': `${clockMs / Math.max(1, limit) * 100}%` } as CSSProperties}>
        <div className="fw-overview-marks" aria-hidden>
          {!compact && marks.map((mark, i) => <span key={i} className={`fw-ov fw-seg-${mark.kind}`} data-tone={toneKey(mark.tone)}
            style={{ left: `${mark.startMs / Math.max(1, limit) * 100}%`, width: `${Math.max(0.15, (Math.min(mark.endMs, limit) - mark.startMs) / Math.max(1, limit) * 100)}%` }} />)}
          {!compact && zoom && <span className="fw-brush" style={{ left: `${zoom.startMs / limit * 100}%`, width: `${(zoom.endMs - zoom.startMs) / limit * 100}%` }} />}
        </div>
        <input ref={slider} aria-label="Playback position" aria-valuetext={elapsed(clockMs) + " of " + elapsed(limit)} type="range" min={0} max={Math.max(1, limit)} step="any" defaultValue={clockMs}
          disabled={limit === 0} className="fw-slider"
          onChange={event => onScrub(Number(event.target.value))} />
        <output className="fw-time" aria-label="Playback time" aria-live="off">
          {compact ? elapsed(clockMs) : formatSpanDuration(clockMs)}
          {compact && stamp && Number.isFinite(stamp.getTime()) && <time className="fw-cursor-utc" dateTime={stamp.toISOString()}>{clock(stamp)}</time>}
        </output>
      </div>
      {compact ? <button type="button" className="fw-icon-button fw-return" onClick={onFollow} disabled={!followLabel}
        aria-label={followLabel ?? 'At end of trace'} title={followLabel ?? 'At end of trace'}><EndGlyph/></button>
        : followLabel && <button type="button" className="fw-text-button" onClick={onFollow}>{followLabel}</button>}
      {!compact && <div className="fw-zoom" role="group" aria-label="Zoom">
        <button type="button" className="fw-icon-button" aria-label="Zoom out" disabled={!zoom} onClick={() => onZoom(2)}><ZoomOutGlyph /></button>
        <button type="button" className="fw-icon-button" aria-label="Zoom in" disabled={limit === 0} onClick={() => onZoom(0.5)}><ZoomInGlyph /></button>
        <button type="button" className="fw-icon-button" aria-label="Fit the whole trace" disabled={!zoom} onClick={onFit}><FitGlyph /></button>
      </div>}
    </footer>
  )
}
