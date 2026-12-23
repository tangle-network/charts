// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { RouteTries } from './react/plays.js'
import { readRouteTries, routeLength, tangles, untangle, type RouteRecord } from './route-tries.js'

afterEach(cleanup)
beforeAll(() => {
  globalThis.ResizeObserver = class {
    constructor(private cb: ResizeObserverCallback) {}
    observe() { this.cb([{ contentRect: { width: 600 } } as ResizeObserverEntry], this as never) }
    unobserve() {}
    disconnect() {}
  } as never
})
/** A recorded search: 32 stops, 21 tries, 769.14 km down to 189.36 km. */
const recorded = JSON.parse(readFileSync('tests/route-tries.json', 'utf8')) as RouteRecord
const last = recorded.tries.at(-1)!

it('finds each crossing once, and undoing it saves what it says', () => {
  const stops = [[0, 0], [1, 1], [1, 0], [0, 1]] as const, [tangle, ...more] = tangles(stops, [0, 1, 2, 3])
  expect(more).toEqual([])
  expect(tangle).toMatchObject({ x: .5, y: .5, cut: [[0, 1], [2, 3]], join: [[0, 2], [1, 3]] })
  expect(untangle([0, 1, 2, 3], tangle!)).toEqual([0, 2, 1, 3])
  expect(tangle!.saves).toBeCloseTo(2 * Math.SQRT2 - 2)
  for (const { order } of recorded.tries) for (const tangle of tangles(recorded.stops, order)) {
    expect(tangle.saves).toBeGreaterThan(0)
    expect(routeLength(recorded.stops, order) - routeLength(recorded.stops, untangle(order, tangle))).toBeCloseTo(tangle.saves)
  }
})

it('reads only a play that kept every try and a score that is its length', () => {
  const change = (index: number, over: object) => ({ ...recorded, tries: recorded.tries.map((attempt, i) => i === index ? { ...attempt, ...over } : attempt) })
  expect(readRouteTries(recorded)).toEqual(recorded)
  expect(readRouteTries(change(3, { score: undefined }))).toEqual({ refused: 'This play did not keep the score of try 4.' })
  expect(readRouteTries(change(20, { score: 150 }))).toEqual({ refused: 'Try 21 was scored 150, but its route measures 189.36.' })
  expect(readRouteTries(change(0, { order: last.order.slice(1) }))).toEqual({ refused: 'Try 1 does not visit every stop once.' })
  expect(readRouteTries({ ...recorded, unit: undefined })).toEqual({ refused: 'This play did not say what its scores are measured in.' })
  expect(readRouteTries({ ...recorded, tries: [last] })).toHaveProperty('refused')
  expect(readRouteTries(null)).toHaveProperty('refused')
  expect(render(<RouteTries {...change(3, { score: null }) as RouteRecord}/>).container.innerHTML).toBe('')
})

it('lets a reader carry on from the last try, and starts over', () => {
  render(<RouteTries {...recorded}/>)
  screen.getByText('21 tries took this route from 769.1 km to 189.4 km, and you can still beat it.')
  const rings = () => screen.queryAllByRole('button', { name: /^Undo a tangle/ })
  let score = last.score, left = rings().length
  expect(left).toBe(tangles(recorded.stops, last.order).length)
  for (let move = 0; rings().length && move < 50; move++) {
    fireEvent.keyDown(rings()[0]!, { key: 'Enter' })
    const now = Number(/([\d.]+)\skm/.exec(document.querySelector('.ov-play-lead')!.textContent!)![1])
    expect(now).toBeLessThan(score + .05)
    score = now
  }
  expect(rings()).toHaveLength(0)
  expect(score).toBeLessThan(last.score)
  screen.getByText(/^You beat it: /)
  screen.getByText('Your score is worked out on this page and goes nowhere.')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Start over' }))
  fireEvent.click(screen.getByRole('button', { name: 'Start over' }))
  expect(rings()).toHaveLength(left)
  // An earlier try can be picked up too.
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'Home' })
  screen.getByText(/^Try 1 was 769.1 km, with \d+ tangles\.$/)
})
