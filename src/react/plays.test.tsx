// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { CostThrows, costAnswer, GoalRiver, goalAnswer, MIN_PLAYS, type CostPlay, type GoalPlay } from './plays.js'

afterEach(cleanup)
beforeAll(() => {
  globalThis.ResizeObserver = class {
    constructor(private cb: ResizeObserverCallback) {}
    observe() { this.cb([{ contentRect: { width: 600 } } as ResizeObserverEntry], this as never) }
    unobserve() {}
    disconnect() {}
  } as never
})

const costs = (n: number): CostPlay[] => Array.from({ length: n }, (_, i) => ({ label: `Play ${i + 1}`, usd: i + 1, hours: 1, reached: i % 2 === 0 }))
const goals = (n: number): GoalPlay[] => Array.from({ length: n }, (_, i) => ({ label: `Play ${i + 1}`, hours: (i + 1) / 10, reached: i % 4 === 0 }))
/** The same words with ordinary spaces. */
const plain = (text: string | null) => text?.replaceAll('\u00a0', ' ')

it('counts only plays that cost more than this one has, and saves down to the limit', () => {
  // $11 to $20 got past $10; $18, $19 and $20 pass $17.
  expect(costAnswer(costs(20), 17, 10)).toEqual({
    ahead: 10, stopped: 3, saved: 6, won: 1,
    text: 'A $17 limit would have stopped 3 of the 10 plays that got this far.',
    effect: 'Stopping them there would have saved $6.', loss: 'One of them reached its goal.',
  })
  expect(costAnswer(costs(20), 18, undefined, 'budget').text).toBe('An $18 budget would have stopped 2 of the 20 plays.')
  expect(costAnswer(costs(20), 40, 19)).toMatchObject({ text: 'A $40 limit would not have stopped the one play that got this far.', effect: null })
  expect(costAnswer(costs(20), 40, 30)).toMatchObject({ text: 'None of the 20 plays cost more than $30.', effect: null, loss: null })
})

it('never counts an unchecked goal as lost or as missed', () => {
  const plays = costs(20).map(play => play.usd === 19 ? { ...play, reached: null } : play)
  expect(costAnswer(plays, 17)).toMatchObject({ stopped: 3, won: 0, loss: 'Of the 2 with a checked goal, none reached it.' })
  expect(costAnswer(plays.map(play => ({ ...play, reached: undefined })), 17).loss).toBeNull()
})

it('says how many plays still trying at a moment went on to reach their goal', () => {
  // 1.1 h to 2 h are still trying at 1 h; 1.3 h and 1.7 h of them got there.
  expect(plain(goalAnswer(goals(20), 1).text)).toBe('Of the 10 plays still trying after 1 h, two reached their goal.')
  expect(plain(goalAnswer(goals(20), 1.95).text)).toBe('The one play still trying after 1 h 57 min did not reach its goal.')
  expect(plain(goalAnswer(goals(20), 9).text)).toBe('No play was still trying after 9 h.')
})

it('draws nothing from too few plays', () => {
  const { container, rerender } = render(<GoalRiver plays={goals(MIN_PLAYS - 1)} at={1}/>)
  expect(container.innerHTML).toBe('')
  rerender(<CostThrows plays={costs(MIN_PLAYS - 1)} cap={5} onCap={() => {}}/>)
  expect(container.innerHTML).toBe('')
})

it('follows the running play until a key moves the handle, and speaks the whole reading', () => {
  const { getByRole, rerender } = render(<GoalRiver plays={goals(20)} at={1}/>)
  const handle = getByRole('slider', { name: 'Hours into the play' })
  expect(plain(handle.textContent)).toBe('1 h in')
  rerender(<GoalRiver plays={goals(20)} at={1.25}/>)
  expect(plain(handle.getAttribute('aria-valuetext'))).toBe('Of the 8 plays still trying after 1 h 15 min, two reached their goal.')
  fireEvent.keyDown(handle, { key: 'Home' })
  expect(plain(handle.getAttribute('aria-valuetext'))).toContain('Of the 20 plays')
  rerender(<GoalRiver plays={goals(20)} at={1.5}/>)
  expect(handle.textContent).toBe('At the start')
})

it('asks for a limit without going under the lowest one, and leaves the change to the caller', () => {
  const asked: number[] = []
  function Dialog() {
    const [cap, setCap] = useState(7.5)
    return <CostThrows plays={costs(40)} cap={cap} min={7.5} spent={4} onCap={usd => { asked.push(usd); setCap(usd) }}/>
  }
  const handle = render(<Dialog/>).getByRole('slider', { name: 'Limit in dollars' })
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft', 'Home', 'End']) fireEvent.keyDown(handle, { key })
  expect(asked).toEqual([8, 9, 8, 7.5, 50])
})

it('has room for the limit it opens on and for one typed past the axis, and never moves under a drag', () => {
  const cheap = costs(40).map(play => ({ ...play, usd: play.usd / 20 }))
  const { getByRole, rerender } = render(<CostThrows plays={cheap} cap={20} onCap={() => {}}/>)
  const top = () => Number(getByRole('slider').getAttribute('aria-valuemax'))
  expect(top()).toBe(30)
  rerender(<CostThrows plays={cheap} cap={30} onCap={() => {}}/>)
  expect(top()).toBe(30)
  rerender(<CostThrows plays={cheap} cap={60} onCap={() => {}}/>)
  expect(top()).toBe(100)
})
