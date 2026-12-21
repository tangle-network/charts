// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BenchmarkComparison, type BenchmarkComparisonProps, type BenchmarkRow } from './benchmark-comparison.js'

const rows: BenchmarkRow[] = [
  { id: 'a', label: 'Baseline', result: 0, n: 5, points: [{ x: 1, y: 6 }, { x: 2, y: null }, { x: 3, y: 3 }],
    costPerRunUsd: 0, costBasis: 'receipts' },
  { id: 'b', label: 'Candidate', result: 62, n: 9, interval: { lower: 49, upper: 78, level: .95, method: 'student-t' },
    points: [{ x: 1, y: 35 }, { x: 3, y: 84, observations: { count: 7, label: 'runs' } }],
    costPerRunUsd: 1.5, costBasis: 'estimated' },
]
const props: BenchmarkComparisonProps = {
  x: { label: 'Day', domain: [1, 3] }, y: { label: 'Score', unit: 'pts', domain: [0, 100] },
  costDomain: [0, 2], rows,
}
beforeEach(() => { vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }) })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('BenchmarkComparison', () => {
  it('keeps the reported summary separate from the last point and preserves the sample behind each', () => {
    const { container } = render(<BenchmarkComparison {...props} />)
    const [history, costs] = container.querySelectorAll('figure')
    expect(history.querySelectorAll('[data-series="a"]')).toHaveLength(0)
    expect(history.querySelector('.tgc-series-observation[aria-label*="84 pts"]')?.getAttribute('aria-label')).toContain('7 runs')
    expect(costs.querySelectorAll('.tgc-series-observation')).toHaveLength(2)
    expect(costs.querySelectorAll('.tgc-series-line')).toHaveLength(0)
    const point = costs.querySelector('.tgc-series-observation[aria-label*="62 pts"]')?.getAttribute('aria-label')
    expect(point).toContain('9 runs')
    expect(point).toContain('95%')
    expect(point).toContain('estimated')
    expect(costs.querySelectorAll('.tgc-whisker')).toHaveLength(3)
    expect(costs.querySelector('.tgc-series-observation[aria-label*="0 pts"]')?.getAttribute('aria-label')).toContain('billed')
  })

  it('filters both views while preserving series identity and the cost domain', () => {
    const { container } = render(<BenchmarkComparison {...props} />)
    const before = container.querySelector('[data-figure="benchmark-cost"] .tgc-checker-1 .tgc-series-hit')!.getAttribute('cx')
    const toggle = screen.getByRole('checkbox', { name: 'Baseline' })
    fireEvent.click(toggle)
    for (const plot of container.querySelectorAll('figure')) {
      expect(plot.textContent).not.toContain('Baseline')
      expect(plot.querySelector('.tgc-checker-1')).toBeTruthy()
    }
    expect(container.querySelector('[data-figure="benchmark-cost"] .tgc-checker-1 .tgc-series-hit')!.getAttribute('cx')).toBe(before)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Candidate' }))
    expect(screen.getByRole('status').textContent).toContain('Select a configuration')
    fireEvent.click(toggle)
    expect(container.querySelectorAll('figure')).toHaveLength(2)
  })

  it('retains unpriced and unmeasured rows without manufacturing cost dots', () => {
    const { container } = render(<BenchmarkComparison {...props} rows={[
      { ...rows[0], costPerRunUsd: null }, { ...rows[1], costBasis: 'unknown' },
      { id: 'c', label: 'Pending', result: null, n: 0, points: [], costPerRunUsd: 2, costBasis: 'receipts' },
    ]} />)
    expect(container.querySelector('[data-figure="benchmark-cost"]')).toBeNull()
    expect(screen.getByText('Cost unavailable')).toBeTruthy()
    expect(screen.getByText('No result')).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'Configurations' })).getByText('0 pts')).toBeTruthy()
    expect(screen.getByText(/basis unknown/)).toBeTruthy()
  })

  it('refuses duplicate ids, ungrounded values, invalid bounds and negative costs', () => {
    for (const invalid of [{ id: 'a' }, { n: 0 }, { interval: { ...rows[1].interval!, method: null } }, { costPerRunUsd: -1 }]) {
      const html = renderToStaticMarkup(<BenchmarkComparison {...props} rows={[rows[0], { ...rows[1], ...invalid }]} />)
      expect(html).toContain('role="note"')
      expect(html).not.toContain('<figure')
    }
  })

  it('can render a static trajectory without cost controls or an invented interval', () => {
    const html = renderToStaticMarkup(<BenchmarkComparison {...props} readOnly sampleUnit="tasks" costDomain={undefined}
      rows={[{ ...rows[0], label: '<Reference>', costPerRunUsd: undefined, n: null }]} />)
    expect(html).toContain('&lt;Reference&gt;')
    expect(html).toContain('unknown tasks')
    expect(html).toContain('Interval unavailable')
    expect(html).not.toContain('checkbox')
    expect(html).not.toContain('Cost per run')
    expect(html).toContain('data-figure="time-series"')
  })
})
