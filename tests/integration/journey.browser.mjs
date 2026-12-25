/** Actual HTTP packed-consumer proof for Discovery's shared overview timeline. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const output = process.env.CHARTS_PROOF_DIR
assert.ok(output, 'CHARTS_PROOF_DIR must retain the evidence outside the gate cache')
await mkdir(output, { recursive: true })
const server = spawn(process.execPath, ['tests/fixtures/charts-browser-smoke.mjs', ...process.argv.slice(2)], { stdio: ['ignore', 'pipe', 'pipe'] })
const logs = []
for (const stream of [server.stdout, server.stderr]) stream.on('data', bytes => logs.push(String(bytes)))
let base
let browser, observedPage, activeCase
const checks = []
const motionChecks = []
async function proveNativeMotion(page, width, theme) {
  for (const [name, route, scope] of [
    ['waterfall', 'live-names', '.fw-root'],
    ['grid', 'topology&large=1&layout=grid', '.agent-graph'],
    ['tree', 'topology&large=1', '.agent-graph'],
    ['hub', 'topology&large=1&layout=hub', '.ag-root'],
    ['timeline', 'journey&agents=100', '.ov-gantt'],
  ]) {
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto(`${base}/?id=${route}&globals=agent-${theme}`)
    await page.locator(scope).waitFor()
    const state = () => page.evaluate(scope => {
      const root = document.querySelector(scope)
      return {
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        loops: root.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity).map(animation => ({
          name: animation.animationName ?? 'Web Animation', target: animation.effect.target?.getAttribute('class'),
        })),
        indicators: [...root.querySelectorAll('[data-motion="essential"], .fw-spinner, [data-open] rect')].map(node => ({
          name: getComputedStyle(node).animationName, before: getComputedStyle(node, '::before').animationName,
        })),
      }
    }, scope)
    // A tree draws its cards after its caption, whose own running mark already pulses.
    await page.locator(scope).locator('[data-motion="essential"], .fw-spinner, [data-open] rect').first().waitFor({ state: 'attached' })
    await page.waitForFunction(scope => document.querySelector(scope).getAnimations({ subtree: true }).some(animation => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity), scope)
    const normal = await state()
    assert.equal(normal.reduced, false)
    assert.ok(normal.loops.length > 0 && normal.indicators.some(mark => mark.name !== 'none' || mark.before !== 'none'), `${name}: normal live indicators breathe`)
    await page.screenshot({ path: `${output}/motion-${name}-${width}-${theme}-normal.png` })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.waitForFunction(scope => matchMedia('(prefers-reduced-motion: reduce)').matches && !document.querySelector(scope).getAnimations({ subtree: true }).some(animation => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity), scope)
    const reduced = await state()
    assert.equal(reduced.reduced, true)
    assert.deepEqual(reduced.loops, [], `${name}: native reduced motion removes every loop`)
    assert.equal(reduced.indicators.length, normal.indicators.length, `${name}: indicators remain mounted`)
    const counter = name === 'waterfall' ? ['main[data-live-update]', 'data-live-update'] : name === 'timeline' ? ['[data-lane="agent-3"] [data-open] rect', 'width'] : ['output[aria-label="Stream update"]', null]
    const before = await page.locator(counter[0]).evaluate((node, attribute) => attribute ? node.getAttribute(attribute) : node.textContent, counter[1])
    await page.waitForFunction(({ counter, before }) => { const node = document.querySelector(counter[0]); return (counter[1] ? node.getAttribute(counter[1]) : node.textContent) !== before }, { counter, before })
    if (name === 'waterfall') {
      const clock = await page.getByLabel('Playback position').getAttribute('max')
      await page.waitForFunction(clock => document.querySelector('input[aria-label="Playback position"]').max !== clock, clock)
    }
    await page.screenshot({ path: `${output}/motion-${name}-${width}-${theme}-reduced.png` })
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.waitForFunction(scope => document.querySelector(scope).getAnimations({ subtree: true }).some(animation => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity), scope)
    const restored = await state()
    assert.equal(restored.reduced, false)
    assert.ok(restored.loops.length > 0, `${name}: the native preference alone controls looping`)
    motionChecks.push({ name, width, theme, normal, reduced, restored, dataBefore: before, result: 'PASS' })
    await writeFile(`${output}/motion-checks.json`, JSON.stringify(motionChecks, null, 2))
  }
  // The existing 100-agent SVG/row/marker/keyboard journey also runs under the native reduced preference.
  await page.emulateMedia({ reducedMotion: 'reduce' })
}
try {
  const deadline = Date.now() + 120000
  while (true) {
    const ready = logs.join('').split('\n').slice(0, -1).find(line => line.startsWith('{"consumer":'))
    if (ready) { base = JSON.parse(ready).url; break }
    assert.ok(Date.now() < deadline && server.exitCode === null, logs.join(''))
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  browser = await chromium.launch({ headless: true })
  for (const agents of [100, 124, 1000]) for (const theme of ['light', 'dark']) for (const width of [1512, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 982 }, locale: 'en-US', timezoneId: 'Asia/Tokyo', colorScheme: theme, recordVideo: { dir: output, size: { width, height: 982 } } })
    const page = await context.newPage(), errors = []
    observedPage=page; activeCase={agents,theme,width}
    const currentStyle = (selector, property) => page.evaluate(({selector, property}) => getComputedStyle(document.querySelector(selector))[property], {selector, property})
    page.on('pageerror', error => errors.push(error.message))
    if (agents === 100) {
      await proveNativeMotion(page, width, theme)
      await page.goto(`${base}/?id=agent-facts&globals=agent-${theme}`)
      await page.getByText('413', { exact: true }).waitFor()
      assert.equal(await page.locator('link[href="/live.css"]').count(), 0, 'the documented Waterfall stylesheet alone styles facts')
      assert.equal(await page.locator('.ov-hbars').evaluate(node => getComputedStyle(node).display), 'grid')
      assert.equal(await page.locator('.ov-hbars > li').count(), 5, 'one tool cap leaves four bars and the aggregate')
      const rest = page.locator('.ov-hbars-more')
      await rest.focus()
      assert.match(await rest.getAttribute('title'), /recorded_tool_4: 3[\s\S]*recorded_tool_5: 2[\s\S]*recorded_tool_6: 1 · 1 failed/)
      await page.screenshot({ path: `${output}/shared-facts-${width}-${theme}.png` })
      await page.goto(`${base}/?id=live-names&globals=agent-${theme}`)
      const bar = page.locator('.fw-seg').first()
      await bar.waitFor()
      await page.evaluate(() => { window.hoverAt = null; window.openedAt = null; document.addEventListener('pointerover', () => { window.hoverAt ??= performance.now() }, { once: true }); const observer = new MutationObserver(() => { if (document.querySelector('.fw-card')?.getBoundingClientRect().width) { window.openedAt ??= performance.now(); observer.disconnect() } }); observer.observe(document.body, { subtree: true, childList: true, attributes: true }) })
      await bar.hover()
      await page.locator('.fw-card').waitFor()
      const timing = await page.evaluate(() => ({ elapsed: window.openedAt - window.hoverAt, token: parseFloat(getComputedStyle(document.querySelector('.fw-root')).getPropertyValue('--duration-fast')) }))
      assert.ok(timing.elapsed >= timing.token - 20, `live hover honors the shared token: ${JSON.stringify(timing)}`)
      await page.screenshot({ path: `${output}/live-hover-${width}-${theme}.png` })
      await page.keyboard.press('Escape')
      await page.locator('.fw-card').waitFor({ state: 'hidden' })
      await page.waitForTimeout(500)
      assert.equal(await page.locator('.fw-card').count(), 0, 'Escape stays closed during live clock renders')
    }
    await page.goto(`${base}/?id=journey&globals=agent-${theme}&agents=${agents}`)
    await page.locator('[data-lane="agent-0"]').waitFor()
    await page.evaluate(() => {
      window.__timelineInput=[]
      for(const type of ['mousemove','mouseout','mouseleave','scroll','focusin']) document.addEventListener(type,event=> {
        const record=()=>{const target=event.target instanceof Element?event.target:null;window.__timelineInput.push({time:performance.now(),type,target:target?.getAttribute('class'),lane:target?.closest('[data-lane]')?.getAttribute('data-lane'),related:event.relatedTarget instanceof Element?event.relatedTarget.tagName:null,x:event.clientX,y:event.clientY,hit:event.clientX===undefined?null:document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-lane]')?.getAttribute('data-lane'),focused:document.activeElement?.getAttribute('data-lane'),scrollTop:document.querySelector('.ov-gantt-scroll')?.scrollTop,tip:document.querySelector('.ov-tip')?.textContent??null});if(window.__timelineInput.length>500)window.__timelineInput.splice(100,1)}
        queueMicrotask(record);requestAnimationFrame(record)
      },true)
    })
    assert.equal(await page.locator('.ov-gantt').evaluate(node => { const parent = node.parentElement, css = getComputedStyle(parent); return Math.abs(node.clientWidth - (parent.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight))) <= 1 && getComputedStyle(node).marginTop === '0px' }), true, 'a live plot fills its host without report margins')
    assert.ok(await page.locator('[data-lane]').count() < 40, `${agents} lanes render a bounded window`)
    assert.deepEqual(await page.locator('.ov-step-state').allTextContents(), ['Pass', 'Stuck', 'Unchecked'])
    assert.ok((await page.locator('[data-lane=agent-0] .ov-gantt-count').textContent()).includes('190'))
    await page.getByRole('button', { name: 'Agent 0', exact: true }).click()
    await page.locator('[data-lane=agent-0] .ov-gantt-end').waitFor()
    assert.equal(await page.locator('[data-lane=agent-0] .ov-gantt-end').count(), 1, 'only the latest span has an unambiguous end reading')
    assert.ok(!(await page.locator('[data-lane=agent-0] .ov-gantt-end title').textContent()).startsWith('30s'), 'array order cannot select an older span')
    assert.equal(await page.evaluate(() => { const node = document.querySelector('[data-lane=agent-0] .ov-gantt-end'); return Boolean(node && node.parentElement.lastElementChild === node) }), true, 'later spans cannot paint over the end reading')
    assert.ok((await page.locator('[data-lane=agent-0] .ov-gantt-end title').textContent()).includes('≥$12,345.67'))
    const labels = await page.locator('.ov-gantt > svg [data-labelled]').evaluateAll(nodes => nodes.map(node => ({show:node.dataset.labelled, text:getComputedStyle(node.querySelector('text')).display})))
    assert.ok(labels.filter(label => label.show === 'true').length > 1, 'more than just the best release is named')
    assert.ok(labels.some(label => label.show === 'false' && label.text === 'none'), 'dense release labels are sparse: '+JSON.stringify({agents,theme,width,labels}))
    assert.equal(await page.locator('.ov-gantt > svg [data-labelled][aria-label="rc18"]').getAttribute('data-labelled'), 'true', 'the selected late release keeps a label in the crowded header')
    const hidden = page.locator('.ov-gantt > svg [data-labelled=false]').first(), hiddenId = await hidden.getAttribute('data-mark-id'), hiddenText = '[data-mark-id='+JSON.stringify(hiddenId)+'] text'
    await hidden.hover()
    assert.notEqual(await currentStyle(hiddenText, 'display'), 'none', 'a release reveals its name on hover')
    await hidden.focus()
    assert.notEqual(await currentStyle(hiddenText, 'display'), 'none', 'keyboard focus reveals a release name')
    const repeated = page.locator('.ov-gantt > svg [data-mark-id][aria-label="repeat"]').last()
    await repeated.focus()
    const recordedMarkId = await repeated.getAttribute('data-mark-id'), originalMark = await repeated.elementHandle()
    const clockWidth = await page.locator('[data-lane=agent-3] [data-open] rect').getAttribute('width')
    await page.waitForFunction(previous => document.querySelector('[data-lane=agent-3] [data-open] rect')?.getAttribute('width') !== previous, clockWidth)
    assert.equal(await originalMark.evaluate(node => node.isConnected && node === document.activeElement), true, 'a live clock keeps the original native mark focused')
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('data-mark-id')), recordedMarkId, 'a live clock update preserves the later recorded mark when labels repeat')
    await originalMark.dispose()
    await page.mouse.move(1, 1)
    await page.getByRole('button', { name: 'Agent 0', exact: true }).press('End')
    await page.getByRole('button', { name: `Agent ${agents - 1}`, exact: true }).waitFor()
    await page.waitForFunction(name => document.querySelector('.ov-tip')?.textContent?.startsWith(name), 'Agent '+(agents-1), {timeout:10000})
    assert.equal(await page.getByRole('button', { name: 'Agent '+(agents-1), exact: true }).evaluate(node => node === document.activeElement), true, 'offscreen keyboard navigation focuses its recorded destination before any hover')
    await page.getByRole('button', { name: `Agent ${agents - 1}`, exact: true }).press('Enter')
    assert.equal(await page.getByRole('button', { name: `Agent ${agents - 1}`, exact: true }).getAttribute('aria-pressed'), 'true')
    await page.getByRole('button', { name: `Agent ${agents - 1}`, exact: true }).hover()
    await page.locator('.ov-tip').waitFor()
    const hoveredClock = await page.locator('[data-lane="agent-'+(agents-1)+'"] [data-open] rect').getAttribute('width')
    await page.waitForFunction(({id,before}) => document.querySelector('[data-lane="'+id+'"] [data-open] rect')?.getAttribute('width') !== before, {id:'agent-'+(agents-1),before:hoveredClock})
    await page.locator('.ov-tip').waitFor()
    const tooltip = await page.locator('.ov-tip').boundingBox(), plot = await page.locator('.ov-gantt').boundingBox()
    assert.ok(tooltip.y >= plot.y && tooltip.y + tooltip.height <= plot.y + plot.height, 'A late virtual row tooltip stays beside the visible row')
    await page.locator('.ov-gantt-scroll').evaluate(el => { el.scrollTop -= 20 })
    await page.locator('.ov-tip').waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: `Agent ${agents - 1}`, exact: true }).press('Home')
    await page.getByRole('button', { name: 'Agent 0', exact: true }).waitFor()
    await page.waitForFunction(() => document.querySelector('.ov-tip')?.textContent?.startsWith('Agent 0'), undefined, {timeout:10000})
    const plotWidth = Number(await page.locator('.ov-gantt > svg').getAttribute('width'))
    await page.setViewportSize({ width: width === 390 ? 900 : 700, height: 982 })
    await page.waitForFunction(previous => Number(document.querySelector('.ov-gantt > svg')?.getAttribute('width')) !== previous, plotWidth)
    assert.ok(await page.locator('[data-lane]').count() < 40, 'resize preserves bounded rendering')
    assert.equal(await page.getByRole('button', { name: 'Agent 0', exact: true }).evaluate(node => node === document.activeElement), true, 'resize preserves the focused lane')
    await page.setViewportSize({ width, height: 982 })
    await page.waitForFunction(previous => Number(document.querySelector('.ov-gantt > svg')?.getAttribute('width')) === previous, plotWidth)
    const before = await page.locator('[data-lane="agent-3"] [data-open] rect').getAttribute('width')
    await page.screenshot({ path: `${output}/journey-${agents}-${width}-${theme}.png` })
    await page.waitForFunction(previous => { const bar = document.querySelector('[data-lane="agent-3"] [data-open] rect'); return bar && bar.getAttribute('width') !== previous }, before, { timeout: 10000 })
    assert.equal(await page.locator('[data-best] circle').count(), 1)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    assert.equal(await currentStyle('[data-lane="agent-3"] [data-open] rect', 'animationName'), 'none')
    assert.notEqual(await currentStyle('svg[role="group"] .ov-mark-deadline', 'strokeDasharray'), 'none')
    await page.goto(`${base}/?id=journey&globals=agent-${theme}&ancestor=1`)
    await page.locator('.ov-axis').first().waitFor()
    assert.equal(await currentStyle('.ov-axis', 'fill'), 'rgb(17, 109, 91)')
    assert.equal(await currentStyle('.ov-mark-label', 'fill'), 'rgb(32, 67, 120)')
    if (agents === 100 && theme === 'light' && width === 1512) {
      const prior = await page.locator('.ov-mark-label').first().elementHandle()
      await page.waitForFunction(node => !node.isConnected, prior)
      assert.deepEqual(await prior.evaluate(node => ({connected:node.isConnected,fill:getComputedStyle(node).fill})), {connected:false,fill:''}, 'a detached snapshot handle reproduces the earlier empty-style observation')
      assert.equal(await currentStyle('.ov-mark-label', 'fill'), 'rgb(32, 67, 120)', 'an atomic current-DOM reading preserves the exact ancestor color contract')
      await prior.dispose()
    }
    if (agents === 100) {
      await page.goto(`${base}/?id=timeline-tree`)
      const fold = page.getByRole('button', { name: 'Fold Recorded lead', exact: true })
      await fold.focus()
      await fold.press('Enter')
      const unfold = page.getByRole('button', { name: 'Unfold Recorded lead', exact: true })
      assert.equal(await page.locator('[data-lane="worker"]').count(), 0)
      assert.equal(await unfold.evaluate(node => node === document.activeElement), true)
      assert.ok((await page.locator('[data-lane="lead"] title').first().textContent()).includes('1 ok, 1 failed'))
      await unfold.press('Space')
      await page.locator('[data-lane="worker"]').waitFor()
      assert.equal(await fold.evaluate(node => node === document.activeElement), true)
      await page.getByText('Data and method', { exact: true }).click()
      assert.ok((await page.locator('table').first().textContent()).includes('Recorded worker'))
      const response=await page.request.get(`${base}/formatter-proof.json`), formatting=await response.json()
      assert.equal(response.status(),200)
      assert.deepEqual(formatting.formatted,['$0.00','$1e-20','$1e-10','$0.003','$1.20','—','—','—'])
      assert.equal('refused' in formatting.figure,false)
      for(const price of ['$1e-20','$1e-10','$1.20'])assert.ok(formatting.figure.table.includes(price),'the actual static cost figure preserves '+price)
      assert.ok(!formatting.figure.svg.wide.includes('>$0<'),'nonzero cost ticks retain their magnitude')
      await page.goto(`${base}/?id=clock-precision&globals=agent-${theme}`)
      await page.locator('.fw-axis-track .fw-tick').first().waitFor()
      const clockLabels=await page.locator('.fw-axis-track .fw-tick').allTextContents()
      assert.ok(clockLabels.length >= (width < 600 ? 2 : 3), 'phone ticks reserve the final label width: '+JSON.stringify(clockLabels))
      assert.equal(new Set(clockLabels).size,clockLabels.length,'distinct zoomed axis positions have distinct labels: '+JSON.stringify(clockLabels))
      if(width===1512)for(const tick of ['10.2s','10.4s','10.6s'])assert.ok(clockLabels.includes(tick),tick+' remains readable in the actual zoomed waterfall')
      const utc=page.locator('.fw-axis-track .fw-tick-utc')
      assert.deepEqual((await utc.allTextContents()).map(label=>label.replace(/\s/g,' ')),['11:04 PM','11:05 PM'],'startedAt labels the axis on the reader\'s clock, one per minute')
      const relativeBox=await page.locator('.fw-axis-track .fw-tick').first().boundingBox(), utcBox=await utc.first().boundingBox()
      assert.ok(await utc.last().isVisible()&&utcBox.y>=relativeBox.y+relativeBox.height-1,'the clock row sits visibly under the relative ticks: '+JSON.stringify({relativeBox,utcBox}))
      assert.ok(Math.abs(utcBox.x-relativeBox.x)<=1,'the first clock label lines up with its relative tick: '+JSON.stringify({relativeBox,utcBox}))
      await page.goto(`${base}/?id=controlled-position&globals=agent-${theme}`)
      const playhead = page.getByRole('slider', {name:'Playback position'})
      await playhead.waitFor()
      await page.getByRole('button',{name:'Read cited instant',exact:true}).click()
      await page.waitForFunction(()=>document.querySelector('.fw-slider')?.value==='3000')
      await playhead.focus(); await page.keyboard.press('Home')
      await page.waitForFunction(()=>document.querySelector('[data-retained-position]')?.textContent==='0')
      await page.evaluate(()=>{window.__fwTimeSamples=[];window.__fwWallStart=performance.now()})
      await page.getByRole('button',{name:'Play',exact:true}).click()
      await page.waitForTimeout(2100)
      const timing=await page.evaluate(()=>({wallMs:performance.now()-window.__fwWallStart,reports:window.__fwTimeSamples.filter(sample=>typeof sample.trace==='number')}))
      assert.ok(timing.reports.length>=16&&timing.reports.length<=25,'controlled echo preserves the original10Hz React cadence: '+JSON.stringify(timing))
      assert.ok(timing.reports.every(sample=>sample.trace>=0), 'the first RAF timestamp never moves playback before its start: '+JSON.stringify(timing))
      const progress=timing.reports.at(-1).trace
      assert.ok(progress/timing.wallMs>=.85&&progress/timing.wallMs<=1.15,'controlled1x playback preserves real elapsed time: '+JSON.stringify(timing))
      console.log('controlled-clock-metrics',JSON.stringify({theme,width,...timing}))
      await page.waitForFunction(()=>Number(document.querySelector('[data-retained-position]')?.textContent)>1000)
      await page.getByRole('button',{name:'Pause',exact:true}).click()
      const paused = Number(await page.locator('[data-retained-position]').textContent())
      assert.ok(paused>=1000&&paused<11000,'shared playback reports retained time without a second host clock')
      await page.getByRole('button',{name:'Show full record',exact:true}).click()
      await page.waitForFunction(()=>document.querySelector('.fw-slider')?.value==='11000')
      await page.goto(`${base}/?id=controlled-position&outcomes&globals=agent-${theme}`)
      const key = page.getByRole('region', { name: 'Timeline key' })
      await key.waitFor()
      assert.ok(await key.evaluate(element => element.scrollWidth <= element.clientWidth + 1), 'every filter fits without a hidden horizontal scroll')
      const outcomes = page.getByRole('list', { name: 'Outcomes' })
      await page.getByRole('button', { name: 'Read cited instant' }).click()
      await page.locator('[data-span-id="lead"][data-running]').first().waitFor()
      assert.equal(await page.locator('[data-span-id="child"]').count(), 0, 'later spawns cannot be inspected')
      assert.doesNotMatch(await outcomes.innerText(), /Crashed|Failed step|Done|Restarts/)
      assert.doesNotMatch(await page.locator('.fw-root').innerText(), /17[.]20|13[.]80|Reviewer|The build failed/)
      const views = page.getByRole('radiogroup', { name: 'Trace view' })
      const view = views.getByRole('radio', { checked: true })
      await view.press('End')
      assert.equal(await view.innerText(), 'Graph')
      assert.equal(await view.evaluate(el => el === document.activeElement), true)
      assert.equal(await playhead.inputValue(), '3000')
      assert.equal(await page.getByRole('button', { name: 'Inspect Reviewer' }).count(), 0)
      const controls = page.locator('.fw-playback')
      if (width < 600) {
        // Beside the team controls a phone offers the speeds as a list.
        const speed = controls.getByRole('combobox', { name: 'Playback speed' })
        for (const value of ['2', '1']) { await speed.selectOption(value); assert.equal(await speed.inputValue(), value) }
      } else {
        const speed = controls.getByRole('radio', { checked: true })
        await speed.press('ArrowRight')
        assert.equal(await speed.innerText(), '2x')
        assert.equal(await speed.evaluate(el => el === document.activeElement), true)
        await speed.press('Home')
        assert.equal(await speed.innerText(), '1x')
      }
      assert.equal(await playhead.inputValue(), '3000')
      assert.ok(await controls.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'graph playback fits the available width')
      await playhead.fill('6500')
      await page.getByRole('button', { name: 'Inspect Reviewer' }).waitFor()
      await controls.getByRole('button', { name: 'Play', exact: true }).click()
      await page.waitForFunction(() => Number(document.querySelector('[data-retained-position]').textContent) > 6500)
      await page.getByRole('button', { name: 'Inspect Reviewer' }).click()
      await controls.getByRole('button', { name: 'Play', exact: true }).waitFor()
      const inspected = await playhead.inputValue()
      assert.ok(Number(inspected) > 6500 && Number(inspected) < 11000, 'opening the reader stops the replay')
      await page.getByRole('radio', { name: 'Agents', exact: true }).click()
      assert.equal(await playhead.inputValue(), inspected, 'the timeline retains the inspected graph position')
      await page.getByRole('button', { name: 'Show full record' }).click()
      await page.locator('[data-span-id="child"]').first().waitFor()
      assert.match(await outcomes.innerText(), /Crashed/)
      const restart = outcomes.getByRole('button', { name: 'Restarts 1' })
      await restart.click()
      assert.equal(await page.locator('[data-span-id="child"]').count(), 0)
      assert.equal(await page.locator('[data-mark="restart"]').count(), 1)
      await restart.click()
      await page.locator('[data-span-id="child"]').first().waitFor()
      assert.match(await page.locator('.fw-root').innerText(), /17[.]20/)
      const leadRow = page.locator('.fw-agent-row[data-span-id="lead"]')
      const name = leadRow.locator('.fw-name-text')
      await name.click()
      await name.click()
      await leadRow.press('Enter')
      await leadRow.press('Space')
      assert.deepEqual(await page.evaluate(() => window.__fwSelected), ['lead', 'lead', 'lead', 'lead'],
        'each activation reaches the host reader, even when reopening the same agent')
      await page.mouse.move(1, 1)
      await page.locator('.fw-card').waitFor({ state: 'hidden' })
      for (const live of [false, true]) {
        await page.goto(`${base}/?id=controlled-position${live ? '-live' : ''}&globals=agent-${theme}`)
        const cursor = page.getByRole('slider', {name:'Playback position'})
        await cursor.focus(); await page.keyboard.press('Home')
        await page.getByRole('button',{name:'Play',exact:true}).click()
        await page.waitForFunction(()=>Number(document.querySelector('[data-retained-position]')?.textContent)>0)
        await page.getByRole('button',{name:'Show full record',exact:true}).click()
        await page.waitForTimeout(250)
        assert.equal(await page.locator('[data-retained-position]').textContent(),'null',`${live ? 'live follow' : 'full retained record'} stays selected after active playback`)
        assert.equal(await page.getByRole('button',{name:'Play',exact:true}).count(),1,'external follow stops replay')
        if (live) assert.equal(await page.locator('[data-flow-waterfall]').getAttribute('data-follow-live'),'true')
        else assert.equal(await cursor.inputValue(),'11000')
        await page.getByRole('button',{name:'Play',exact:true}).click()
        await page.waitForFunction(()=>Number(document.querySelector('[data-retained-position]')?.textContent)>0)
        await page.getByRole('button',{name:'Pause',exact:true}).click()
      }
      await page.goto(`${base}/?id=palette-contracts&globals=agent-${theme}`)
      const target=page.locator('.ov-gap-target');await target.waitFor()
      const role=await page.locator('[data-semantic-reference]').evaluate(node=>{const s=getComputedStyle(node);return {pass:s.color,surface:s.backgroundColor,border:s.borderTopColor}})
      assert.equal(await target.evaluate(node=>getComputedStyle(node).stroke),role.pass,'Gap resolves the published Brand success role without private aliases')
      assert.equal(await page.locator('.ov-gap-stretch').evaluate(node=>getComputedStyle(node).stroke),role.pass)
      const canvas=page.getByRole('img',{name:'Recorded points',exact:true});await canvas.waitFor();await page.waitForFunction(()=>document.querySelector('.tgc-dot-map canvas')?.hasAttribute('data-frame-ms'));const area=await canvas.boundingBox();assert.ok(area)
      await canvas.hover({position:{x:area.width/2,y:area.height/2}})
      await page.getByText('Recorded dot',{exact:true}).waitFor()
      assert.equal(await page.locator('.tgc-dot-map-tip').evaluate(node=>getComputedStyle(node).backgroundColor),role.surface,'DotMap tooltip has a real Brand surface')
      assert.equal(await page.locator('.tgc-dot-map-tip').evaluate(node=>getComputedStyle(node).color),await page.locator('[data-tip-text-reference]').evaluate(node=>getComputedStyle(node).color))



    }
    assert.deepEqual(errors, [])
    await context.close()
    await page.video().saveAs(`${output}/journey-${agents}-${width}-${theme}.webm`)
    checks.push({ theme, width, result: 'PASS', agents })
  }
} finally {
  if(observedPage && !observedPage.isClosed()) await writeFile(`${output}/input-at-failure.json`,JSON.stringify({case:activeCase,...await observedPage.evaluate(()=>({events:window.__timelineInput??[],tip:document.querySelector('.ov-tip')?.outerHTML??null,focus:document.activeElement?.outerHTML?.slice(0,300),scrollTop:document.querySelector('.ov-gantt-scroll')?.scrollTop}))},null,2))
  await Promise.all((browser?.contexts() ?? []).map(context => context.close())); await browser?.close()
  server.kill('SIGTERM')
  await writeFile(`${output}/consumer.log`, logs.join(''))
  await writeFile(`${output}/checks.json`, JSON.stringify(checks, null, 2))
}
