/** The page `charts-route-page` makes, run as a post runs it: in a sandboxed frame, with a mouse, a finger and keys.
 * tests/route-tries.json is a recorded search. PLAYS_PROOF_DIR names the output directory. */
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright'

const output = process.env.PLAYS_PROOF_DIR
assert.ok(output, 'Set PLAYS_PROOF_DIR')
mkdirSync(output, { recursive: true })
const root = new URL('..', import.meta.url).pathname, tries = root + 'tests/route-tries.json', file = output + '/route-page.html'
const make = (input, to) => [root + 'bin/route-page.mjs', input, to, '21 tries at a 32-stop route', 'A demo play: made-up stops, a real search.']
console.log(execFileSync('node', make(tries, file), { encoding: 'utf8' }).trim())
const html = readFileSync(file, 'utf8'), record = JSON.parse(readFileSync(tries, 'utf8'))
assert.doesNotMatch(html, /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|RTCPeerConnection)\b|\bimport\s*\(|<(?:iframe|embed|object|form|base)\b|localStorage|sessionStorage|indexedDB|document\.cookie|window\.open/i)
assert.doesNotMatch(html, /\b(?:src|href)\s*=\s*["']?(?:https?:)?\/\//i)
// A play that lost one score gets no page.
delete record.tries[4].score
writeFileSync(output + '/lost.json', JSON.stringify(record))
const lost = spawnSync('node', make(output + '/lost.json', output + '/lost.html'), { encoding: 'utf8' })
assert.equal(lost.status, 1); assert.match(lost.stderr, /did not keep the score of try 5/)

const host = theme => `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;background:${theme === 'dark' ? '#0b0a13' : '#eceef4'}">
<script>window.heard=[];addEventListener('message',e=>{heard.push(e.data);document.querySelector('iframe').style.height=e.data.height+'px'})</script>
<iframe title="page" sandbox="allow-scripts" style="display:block;width:100%;height:480px;border:0"></iframe>`
/** Words that overlap, are cut off, or sit under the handle. */
const faults = () => {
  const box = node => node.getBoundingClientRect(), found = [], strip = document.querySelector('.ov-route-strip'), handle = box(strip.querySelector('.ov-play-handle'))
  const meet = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 3 && b.top < a.bottom - 3
  const words = [...strip.querySelectorAll('text')], all = box(strip)
  words.forEach((a, i) => {
    const at = box(a)
    if (at.left < all.left - 1 || at.right > all.right + 1 || at.bottom > all.bottom + 2) found.push('outside: ' + a.textContent)
    if (meet(at, handle)) found.push('under the handle: ' + a.textContent)
    for (const b of words.slice(i + 1)) if (meet(at, box(b))) found.push(a.textContent + ' over ' + b.textContent)
  })
  if (handle.left < all.left - 1 || handle.right > all.right + 1) found.push('handle outside')
  const dots = [...document.querySelectorAll('.ov-route-ring circle[data-small]')], legs = [...document.querySelectorAll('.ov-route-leg')].map(leg => ['x1', 'y1', 'x2', 'y2'].map(name => Number(leg.getAttribute(name))))
  const off = dots.filter(dot => {
    const x = Number(dot.getAttribute('cx')), y = Number(dot.getAttribute('cy'))
    return legs.filter(([a, b, c, d]) => Math.abs((c - a) * (y - b) - (d - b) * (x - a)) / Math.hypot(c - a, d - b) < 2).length < 2
  })
  if (off.length) found.push(off.length + ' dots off their crossing')
  if (document.documentElement.scrollWidth > innerWidth) found.push('page scrolls sideways')
  return found
}
const browser = await chromium.launch(), wrong = []
for (const theme of ['dark', 'light']) for (const width of [640, 358]) {
  const finger = width === 358, film = theme === 'dark'
  const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, colorScheme: theme, hasTouch: finger, ...film && { recordVideo: { dir: output, size: { width, height: 800 } } } })
  const tab = await context.newPage(), asked = [], where = `${width} ${theme}`
  tab.on('pageerror', error => wrong.push(where + ': ' + error.message))
  tab.on('request', request => { if (!request.url().startsWith('data:')) asked.push(request.url()) })
  await tab.setContent(host(theme))
  await tab.locator('iframe').evaluate((node, text) => { node.srcdoc = text }, html)
  const page = tab.frameLocator('iframe'), lead = page.locator('.ov-play-lead'), handle = page.getByRole('slider'), rings = page.getByRole('button', { name: /^Undo a tangle/ })
  const shot = name => tab.locator('iframe').screenshot({ path: `${output}/route-${name}-${width}-${theme}.png` })
  const check = async step => { for (const fault of await page.locator('body').evaluate(faults)) wrong.push(`${where} ${step}: ${fault}`) }
  await rings.first().waitFor()
  await tab.waitForTimeout(400)
  await check('at rest'); await shot('rest')
  // Every saved try can be opened from the strip.
  const strip = await page.locator('.ov-route-strip').boundingBox(), seen = new Set()
  await tab.mouse.move(strip.x + strip.width - 12, strip.y + 70)
  await tab.mouse.down()
  for (let step = 24; step >= 0; step--) {
    await tab.mouse.move(strip.x + 1 + (strip.width - 2) * step / 24, strip.y + 70)
    seen.add(await handle.getAttribute('aria-valuenow')); await check('dragged')
    if (film) await tab.waitForTimeout(60)
  }
  await tab.mouse.up()
  if (seen.size < 15) wrong.push(`${where}: a drag reached only ${seen.size} tries`)
  await shot('first')
  await handle.press('End')
  // Then one move at a time, with whichever input this reader has.
  const length = async () => Number(/([\d.]+)\skm/.exec(await lead.textContent())[1])
  let now = 189.4
  for (let move = 1; await rings.count(); move++) {
    if (move > 40) { wrong.push(where + ': the route never came undone'); break }
    const ring = await rings.first().boundingBox(), x = ring.x + ring.width / 2, y = ring.y + ring.height / 2
    if (move === 2 && !finger) { await rings.first().focus(); await tab.keyboard.press('ArrowRight'); await tab.keyboard.press('Enter') }
    else if (finger) await tab.touchscreen.tap(x, y)
    else { await tab.mouse.move(x + 3, y + 2); await tab.waitForTimeout(250); if (move === 1) await shot('aim'); await tab.mouse.click(x + 3, y + 2) }
    await page.getByText(/^You /).waitFor()
    await tab.waitForTimeout(250)
    const after = await length()
    if (!(after < now)) wrong.push(`${where}: move ${move} went from ${now} to ${after} km`)
    now = after
    await check('move ' + move)
    if (move === 1) await shot('one')
  }
  await tab.mouse.move(2, 2); await tab.waitForTimeout(300); await shot('won')
  if (!/^You beat it/.test(await lead.textContent())) wrong.push(where + ': ' + await lead.textContent())
  await page.getByRole('button', { name: 'Start over' }).click()
  await page.getByText(/and you can still beat it/).waitFor()
  await page.getByRole('button', { name: 'Watch all 21 tries' }).click()
  await page.getByRole('button', { name: 'Skip to the last try' }).waitFor()
  await page.getByRole('button', { name: 'Watch all 21 tries' }).waitFor({ timeout: 10_000 })
  const heard = await tab.evaluate(() => heard)
  if (heard.some(message => Object.keys(message).sort().join() !== 'height,type' || message.type !== 'disco-resize')) wrong.push(where + ': the page told its host more than its height')
  if (asked.length) wrong.push(where + ': asked for ' + asked)
  console.log(where, 'beaten at', now, 'km; tallest', Math.max(...heard.map(message => message.height)), 'px')
  await context.close()
}
await browser.close()
assert.deepEqual(wrong, [])
