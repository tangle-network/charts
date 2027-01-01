// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, within } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import type { RunCurvesData } from '../run-curves.js'
import { RunReplay } from './plays.js'

afterEach(cleanup)
beforeAll(() => {
  globalThis.ResizeObserver = class {
    constructor(private cb: ResizeObserverCallback) {}
    observe() { this.cb([{ contentRect: { width: 600 } } as ResizeObserverEntry], this as never) }
    unobserve() {}
    disconnect() {}
  } as never
})

const minute = 60_000
/** Relay saves first and is checked last. Persistent saves later and is checked first. */
const race: RunCurvesData = {
  measure: { label: 'score', unit: '', domain: [0, 1] },
  axes: [{ id: 'time', label: 'Elapsed time', unit: 'ms' }, { id: 'tokens', label: 'Tokens', unit: 'tokens' }],
  arms: [{ id: 'relay', label: 'Relay' }, { id: 'persistent', label: 'Persistent' }],
  runs: [
    { id: 'r', label: 'Relay 1', arm: 'relay', versions: [{ id: 'a', label: 'Version A', at: { time: 2 * minute, tokens: 50_000 }, value: .9, known: { time: 7 * minute }, href: '/evidence/a' }],
      events: [{ at: { time: minute }, kind: 'handoff', label: 'Handed to a fresh agent' }], end: { at: { time: 8 * minute, tokens: 90_000 }, state: 'finished' } },
    { id: 'p', label: 'Persistent 1', arm: 'persistent', versions: [{ id: 'b', label: 'Version B', at: { time: 4 * minute, tokens: 70_000 }, value: .8, known: { time: 5 * minute }, href: '/evidence/b' }], seen: { time: 8 * minute } },
  ],
}
const lead = (root: HTMLElement) => root.querySelector('.ov-play-lead')!.textContent

it('steps through the record as it was known, and never shows a later verdict early', () => {
  const { container, getByRole } = render(<RunReplay data={race}/>)
  const handle = getByRole('slider', { name: 'Elapsed time' })
  expect(lead(container)).toBe('At 8m, Relay 1 is ahead with 0.9.')
  fireEvent.keyDown(handle, { key: 'ArrowLeft' })
  fireEvent.keyDown(handle, { key: 'ArrowLeft' })
  expect(handle.getAttribute('aria-valuetext')).toBe('At 5m, Persistent 1 is ahead with 0.8. 1 version from Relay 1 is waiting for a score.')
  fireEvent.click(getByRole('button', { name: /^Relay 1/ }))
  const relay = within(getByRole('group', { name: 'Relay 1' }))
  expect(relay.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Version A saved at 2m: waiting for a scoreOpen', 'Handoff at 1m: Handed to a fresh agent'])
  expect(relay.getByRole('link', { name: 'Open Version A' }).getAttribute('href')).toBe('/evidence/a')
  fireEvent.change(getByRole('combobox', { name: 'Scores' }), { target: { value: 'scored' } })
  expect(lead(container)).toBe('At 5m, counting scores that arrived later, Relay 1 is ahead with 0.9.')
  expect(relay.getAllByRole('listitem')[0]!.textContent).toBe('Version A saved at 2m: 0.9, known only at 7mOpen')
})

it('lists the version saved last first when two share an amount, and keeps its score', () => {
  const versions = [{ id: 'older', at: { time: 1, tokens: 100 }, value: .9, known: { tokens: 300 } }, { id: 'newer', at: { time: 2, tokens: 100 }, value: .6, known: { tokens: 200 } }]
  const { container, getAllByRole } = render(<RunReplay data={{ ...race, runs: [{ id: 'r', label: 'Relay 1', arm: 'relay', versions }] }} defaultAxis="tokens"/>)
  expect(lead(container)).toBe('At 300 tokens, Relay 1 stands at 0.6.')
  expect(getAllByRole('listitem').map(item => item.querySelector('b')!.textContent)).toEqual(['newer', 'older'])
})

it('hands a version to the host, and offers only the view an axis recorded', () => {
  const onOpen = vi.fn()
  const { container, getByRole, queryByRole } = render(<RunReplay data={race} defaultAxis="tokens" onOpen={onOpen}/>)
  // No score says how many tokens were used when it became known, so there is no second view of it.
  expect(queryByRole('combobox', { name: 'Scores' })).toBeNull()
  expect(lead(container)).toBe('At 90K tokens, Relay 1 is ahead with 0.9.')
  fireEvent.click(getByRole('button', { name: /^Persistent 1/ }))
  fireEvent.click(getByRole('button', { name: 'Open Version B' }))
  expect(onOpen).toHaveBeenCalledWith(race.runs[1], race.runs[1]!.versions[0])
})

it('plays from the start to the newest record, and follows new records until a moment is picked', () => {
  let frame: FrameRequestCallback = () => {}
  const spy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(next => { frame = next; return 1 })
  const { container, getByRole, rerender } = render(<RunReplay data={race}/>)
  const tick = (time: number) => act(() => frame(time))
  fireEvent.click(getByRole('button', { name: 'Play' }))
  tick(0)
  expect(lead(container)).toBe('At the start, no version has a score.')
  tick(14_000 * 6 / 8)
  expect(lead(container)).toContain('At 6m, Persistent 1 is ahead')
  tick(14_001)
  expect(getByRole('button', { name: 'Play' })).toBeTruthy()
  expect(lead(container)).toContain('At 8m')
  const longer = { ...race, runs: [race.runs[0]!, { ...race.runs[1]!, seen: { time: 9 * minute } }] }
  rerender(<RunReplay data={longer}/>)
  expect(lead(container)).toContain('At 9m')
  spy.mockRestore()
})

it('steps through every recorded moment of a long record, from an end that is not a round number', () => {
  // 500 versions, and a spend whose two-hundredths do not add up to it again.
  const spend = 6.815099999999999, versions = Array.from({ length: 500 }, (_, i) => ({ id: `v${i}`, at: { usd: spend * i / 500 }, value: i / 500 }))
  const long: RunCurvesData = { measure: race.measure, axes: [{ id: 'usd', label: 'Spend', unit: 'usd' }], arms: race.arms,
    runs: [{ id: 'r', label: 'Relay 1', arm: 'relay', versions, end: { at: { usd: spend }, state: 'finished' } }] }
  const { getByRole } = render(<RunReplay data={long}/>)
  const handle = getByRole('slider', { name: 'Spend' }), now = () => Number(handle.getAttribute('aria-valuenow'))
  fireEvent.keyDown(handle, { key: 'ArrowLeft' })
  expect(now()).toBeCloseTo(spend * 499 / 500, 3)
  fireEvent.keyDown(handle, { key: 'PageUp' })
  expect(now()).toBeCloseTo(spend, 3)
  fireEvent.keyDown(handle, { key: 'PageDown' })
  expect(now()).toBeCloseTo(spend * 475 / 500, 3)
})

it('shares one playhead with its host, and keeps the axis that the playhead belongs to', () => {
  const moved = vi.fn()
  const { container, getByRole, queryByRole, rerender } = render(<RunReplay data={race} position={6 * minute} onPositionChange={moved}/>)
  expect(lead(container)).toContain('At 6m, Persistent 1 is ahead')
  expect(queryByRole('combobox', { name: 'Along' })).toBeNull()
  fireEvent.keyDown(getByRole('slider', { name: 'Elapsed time' }), { key: 'ArrowRight' })
  expect(moved).toHaveBeenLastCalledWith(7 * minute)
  expect(lead(container)).toContain('At 6m')
  rerender(<RunReplay data={race} position={null} onPositionChange={moved}/>)
  expect(lead(container)).toBe('At 8m, Relay 1 is ahead with 0.9.')
})

it('says that a version has a score when only its arrival is missing', () => {
  const [relay, persistent] = race.runs
  const { container, getByRole } = render(<RunReplay data={{ ...race, runs: [{ ...relay!, versions: [{ ...relay!.versions[0]!, known: undefined }] }, persistent!] }}/>)
  expect(lead(container)).toBe('At 8m, Persistent 1 is ahead with 0.8. 1 version from Relay 1 has a score, but not when it became known.')
  fireEvent.click(getByRole('button', { name: /^Relay 1.*1 with an undated score/ }))
  expect(within(getByRole('group', { name: 'Relay 1' })).getAllByRole('listitem')[0]!.textContent).toBe('Version A saved at 2m: has a score, but not when it became knownOpen')
})

it('says why it cannot draw', () => {
  const { getByRole } = render(<RunReplay data={{ ...race, arms: [] }}/>)
  expect(getByRole('note').textContent).toContain('arm relay is not in the list')
})
