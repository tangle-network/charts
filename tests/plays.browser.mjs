/** GoalRiver, CostThrows and RunReplay in a real browser: layout at three widths and both themes, mouse, finger, keys and pictures.
 * Synthetic plays only. PLAYS_PROOF_DIR names the output directory. */
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { build } from 'esbuild'
import { chromium } from 'playwright'

const output = process.env.PLAYS_PROOF_DIR
assert.ok(output, 'Set PLAYS_PROOF_DIR')
mkdirSync(output, { recursive: true })
const require = createRequire(import.meta.url), root = new URL('..', import.meta.url).pathname
const fixture = `
import { createRoot } from 'react-dom/client'
import { useState } from 'react'
import { CostThrows, GoalRiver, RunReplay } from './src/react/plays.ts'
const q = new URLSearchParams(location.hash.slice(1)), n = Number(q.get('n') || 60)
let seed = 7; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
const plays = Array.from({ length: n }, (_, i) => { const hours = .08 + 5 * random() ** 3, usd = .4 + 46 * random() ** 2.4 * (i % 19 ? 1 : 5), reached = random() < .34
  return { label: 'Synthetic play ' + (i + 1), hours: reached ? hours * .6 : hours, usd: Number(usd.toFixed(2)), agents: 1 + Math.floor(random() * 9), reached: i % 9 ? reached : null } })
const same = q.has('same') ? plays.map(play => ({ ...play, usd: .01 + play.usd / 5000, reached: q.has('lost') ? false : play.reached })) : plays
const spent = q.has('spent') ? Number(q.get('spent')) : undefined
const minute = 60_000, arms = ['Solo', 'Relay', 'Persistent'].map(label => ({ id: label, label }))
const replay = { measure: { label: 'solve rate', unit: '%' }, arms, axes: [{ id: 'time', label: 'Elapsed time', unit: 'ms' }, { id: 'tokens', label: 'Tokens', unit: 'tokens' }], runs: Array.from({ length: n }, (_, i) => {
  let time = 0, tokens = 0, value = 20 + 10 * random(); const { label, id } = arms[i % 3], state = [undefined, 'finished', 'failed', 'budget', 'unknown'][i % 5]
  const versions = Array.from({ length: 6 + i % 7 }, (_, k) => { time += minute * (1 + 8 * random()); tokens += 2e4 + 9e4 * random(); value = Math.min(98, Math.max(0, value + 14 * random() - 3))
    return { id: 'v' + k, label: 'Version ' + (k + 1), at: { time, tokens }, value: random() < .1 ? null : value, known: { time: time + 12 * minute * random(), tokens }, href: '#' + i + '-' + k } })
  return { id: 'run' + i, label: label + ' ' + (Math.floor(i / 3) + 1), arm: id, versions, events: id === 'Relay' ? [{ at: { time: time / 2, tokens: tokens / 2 }, kind: 'handoff', label: 'Handed to a fresh agent' }] : [], ...state ? { end: { at: { time: time + 5 * minute, tokens }, state } } : { seen: { time: time + 5 * minute, tokens } } }
}) }
function App() { const min = q.has('min') ? Number(q.get('min')) : undefined, [cap, setCap] = useState(Number(q.get('cap') || 20))
  return <main>{q.has('runs') ? <RunReplay data={replay} defaultAxis={q.get('axis') || undefined} note="Synthetic runs."/> : q.has('river') ? <GoalRiver plays={same.map(play => ({ ...play, reached: !!play.reached }))} at={Number(q.get('at') || 1)} note="4 of your plays had no checked goal."/>
    : <CostThrows plays={same} cap={cap} onCap={setCap} min={min} spent={spent} noun="budget" note="One had no complete cost and is left out."/>}</main> }
createRoot(document.getElementById('root')).render(<App/>)`
const { outputFiles } = await build({ stdin: { contents: fixture, resolveDir: root, loader: 'tsx' }, bundle: true, write: false, jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' } })
const css = [root + 'src/figure.css', require.resolve('@tangle-network/brand/styles/tokens.css'), root + 'src/react/live.css', root + 'src/react/plays.css'].map(path => readFileSync(path, 'utf8').replace(/@import[^;]+;/g, '')).join('\n')
const page = theme => `<!doctype html><html lang="en" data-theme="${theme}"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}
html{color-scheme:${theme}}body{margin:0;background:var(--bg-card);color:var(--text-primary);font:16px/1.5 Inter,Arial,sans-serif}main{padding:16px;max-width:1040px}</style><div id="root"></div><script>${outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></html>`

/** Words that overlap each other, leave the picture, or are crossed by the handle's line. */
const faults = () => {
  const box = node => node.getBoundingClientRect(), found = [], plot = document.querySelector('.ov-play-plot'), all = box(plot)
  const texts = [...plot.querySelectorAll('text')].filter(node => node.textContent && getComputedStyle(node).display !== 'none')
  const line = box(plot.querySelector('.ov-play-line')), handle = box(plot.querySelector('.ov-play-handle'))
  const mark = plot.querySelector('.ov-throw-half')
  const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3
  texts.forEach((a, i) => {
    const at = box(a)
    if (at.left < all.left - 1 || at.right > all.right + 1 || at.bottom > all.bottom + 2) found.push('outside: ' + a.textContent)
    if (meet(at, line)) found.push('crossed: ' + a.textContent)
    if (mark && box(mark).right > at.left && box(mark).left < at.right && box(mark).top < at.bottom && box(mark).bottom > at.top) found.push('a line through: ' + a.textContent)
    if (meet(at, handle)) found.push('under the handle: ' + a.textContent)
    for (const b of texts.slice(i + 1)) if (meet(at, box(b))) found.push(a.textContent + ' over ' + b.textContent)
  })
  if (handle.left < all.left - 1 || handle.right > all.right + 1) found.push('handle outside')
  if (document.documentElement.scrollWidth > innerWidth) found.push('page scrolls sideways')
  return found
}
const cases = {
  river: 'river&at=1', 'river-few': 'river&n=20&at=.2', 'river-many': 'river&n=200&at=.7', 'river-none': 'river&same&lost&n=24&at=2', 'river-old': 'river&at=9',
  cost: 'spent=9.4&min=15&cap=15', 'cost-early': 'spent=.3&min=5&cap=10', 'cost-late': 'spent=70&min=90&cap=100', 'cost-all': 'n=140&cap=20', 'cost-same': 'same&n=180&cap=.01', 'cost-room': 'cap=400&min=1', 'cost-few': 'n=20&spent=2&min=10&cap=20',
  runs: 'runs&n=18', 'runs-tokens': 'runs&n=18&axis=tokens', 'runs-thousand': 'runs&n=1000',
}
const browser = await chromium.launch(), wrong = []
for (const theme of ['dark', 'light']) for (const width of [1040, 560, 358]) {
  const context = await browser.newContext({ viewport: { width: width + 32, height: 900 }, deviceScaleFactor: 2, colorScheme: theme, hasTouch: width === 358, reducedMotion: 'reduce' })
  const tab = await context.newPage()
  tab.on('pageerror', error => wrong.push(error.message))
  for (const [name, hash] of Object.entries(cases)) {
    await tab.goto('about:blank#' + hash)
    await tab.setContent(page(theme))
    await tab.locator('.ov-play-handle').waitFor()
    await tab.screenshot({ path: `${output}/${name}-${width}-${theme}.png`, fullPage: true })
    const plot = await tab.locator('.ov-play-plot').boundingBox(), handle = tab.getByRole('slider')
    const where = `${name} ${width} ${theme}`, seen = new Set(await tab.evaluate(faults))
    // Words are checked at every place the handle can be dragged to, and the picture may not move under it.
    await tab.mouse.move(plot.x + 2, plot.y + 80)
    await tab.mouse.down()
    let tall = 0
    for (let step = 0; step <= 24; step++) {
      await tab.mouse.move(plot.x + 1 + (plot.width - 2) * step / 24, plot.y + 80)
      for (const fault of await tab.evaluate(faults)) seen.add(fault)
      tall = Math.max(tall, (await tab.locator('.ov-play-plot').boundingBox()).y - plot.y)
    }
    await tab.mouse.up()
    for (const fault of seen) wrong.push(`${where}: ${fault}`)
    if (tall > 30) wrong.push(`${where}: the picture moved ${Math.round(tall)}px during a drag`)
    if (name === 'runs') {
      await tab.getByRole('list', { name: 'Runs at this moment, best first' }).getByRole('button').first().click()
      await tab.screenshot({ path: `${output}/runs-open-${width}-${theme}.png`, fullPage: true })
      if (!await tab.getByRole('link', { name: 'Open Version 1', exact: true }).count() && !await tab.getByRole('button', { name: /^Show \d+ earlier$/ }).count()) wrong.push(where + ': an open run does not link its versions')
      await handle.focus()
    }
    const before = await handle.getAttribute('aria-valuenow')
    await tab.keyboard.press('ArrowLeft')
    if (await handle.getAttribute('aria-valuenow') === before) wrong.push(where + ': a key does not move the handle a drag just left')
  }
  if (width === 358) {
    await tab.goto('about:blank#river&at=1'); await tab.setContent(page(theme))
    const handle = tab.getByRole('slider'), plot = await tab.locator('.ov-play-plot').boundingBox(), before = await handle.textContent()
    await tab.touchscreen.tap(plot.x + plot.width * .7, plot.y + 120)
    if (await handle.textContent() === before) wrong.push('a tap does not move the handle')
  }
  await context.close()
}
await browser.close()
assert.deepEqual(wrong, [])
