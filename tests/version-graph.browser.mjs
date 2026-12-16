/** Actual HTTP and fresh-package version history, carrying Discovery's retained merge fixture. */
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const output = process.env.CHARTS_PROOF_DIR
assert.ok(output, 'Retain version graph proof outside the checkout')
await mkdir(output, { recursive: true })
const server = spawn(process.execPath, ['tests/fixtures/charts-browser-smoke.mjs', ...process.argv.slice(2)], { stdio: ['ignore','pipe','pipe'] })
const logs = [], checks = []
server.stdout.on('data', bytes => logs.push(String(bytes))); server.stderr.on('data', bytes => logs.push(String(bytes)))
let base
let browser, page
try {
 const deadline = Date.now() + 120000
 while (true) {
  const ready = logs.join('').split('\n').slice(0, -1).find(line => line.startsWith('{"consumer":'))
    if (ready) { base = JSON.parse(ready).url; break }
  assert.ok(Date.now()<deadline && server.exitCode===null, logs.join(''))
  await new Promise(resolve=>setTimeout(resolve,250))
 }
 browser = await chromium.launch({ headless:true })
 for (const theme of ['light','dark']) for (const width of [1512,390]) {
  const began=Date.now(), context=await browser.newContext({viewport:{width,height:982},colorScheme:theme,recordVideo:{dir:output,size:{width,height:982}}})
  page=await context.newPage(); const errors=[]
  page.on('pageerror', error=>errors.push(error.message))
  await page.goto(`${base}/?id=versions&globals=agent-${theme}`)
  const chart=page.locator('.tgc-version-graph')
  await chart.locator('button[data-node="e"]').waitFor()
  assert.deepEqual(await chart.locator('path').evaluateAll(paths=>paths.map(path=>`${path.dataset.from}>${path.dataset.to}`).sort()),['a>1','b>1','c>1','c>b','d>a','e>c','e>d'])
  const columns=await chart.locator('circle').evaluateAll(dots=>dots.map(dot=>Number(dot.getAttribute('cx'))))
  assert.equal(columns[0],columns[2]); assert.equal(columns[1],columns[4]); assert.ok(columns[3]>columns[1]&&columns[1]>columns[0])
  await chart.getByRole('button').first().focus(); await page.keyboard.press('Enter')
  assert.equal(await page.getByLabel('Selected commit').innerText(),'e')
  assert.match(await chart.innerText(),/pages v1 ★ picked by rule · not checked/)
  assert.notEqual(await chart.locator('.vg-chip.tone-neutral').first().evaluate(element => getComputedStyle(element).boxShadow), 'none', 'neutral recorded outcomes retain their visible boundary in the public stylesheet')
  await page.getByLabel('Lane',{exact:true}).selectOption('editor')
  assert.deepEqual(await chart.locator('button[data-node]').evaluateAll(rows=>rows.map(row=>row.dataset.node)),['d','a'])
  assert.deepEqual(await chart.locator('path').evaluateAll(paths=>paths.map(path=>`${path.dataset.from}>${path.dataset.to}`)),['d>a'])
  await page.getByLabel('Lane',{exact:true}).selectOption('writes')
  assert.deepEqual(await chart.locator('button[data-node]').evaluateAll(rows=>rows.map(row=>row.dataset.node)),['d','b','a','1'])
  await page.getByLabel('Lane',{exact:true}).selectOption('all')
  await page.screenshot({path:`${output}/versions-${width}-${theme}.png`})
  const toggle = page.getByRole('button',{name:'Toggle branches'})
  await toggle.click()
  const fork = chart.locator('[data-node="c"]')
  // Compare the empty right padding, away from the animated branches.
  // A raised paint can resolve to the same white as the surrounding page.
  const row = await fork.boundingBox()
  const swatch = () => page.screenshot({clip: {
    x: Math.floor(row.x + row.width) - 6, y: Math.floor(row.y + row.height / 2) - 2, width: 4, height: 4,
  }})
  const rest = await swatch()
  const chosen = await page.getByLabel('Selected commit').innerText()
  await fork.hover()
  await page.waitForFunction(() => document.querySelectorAll('.vg-lines path.hot').length === 3)
  assert.notDeepEqual(await swatch(), rest, 'the hovered row stands out on the reader surface')
  assert.deepEqual(await fork.boundingBox(), row, 'hover leaves the row in place')
  assert.equal(await page.getByLabel('Selected commit').innerText(), chosen)
  assert.equal(await chart.locator('path.hot').count(), 3)
  await page.mouse.move(0, 0)
  assert.deepEqual(await swatch(), rest, 'leaving the row clears its preview')
  await fork.focus()
  assert.match(await fork.getAttribute('aria-description'), /seed.*root: spawn finance.*integrate editor/)
  assert.equal(await chart.locator('path.hot').count(), 3)
  const tracks = await chart.locator('circle').evaluateAll(dots=>dots.map(dot=>Number(dot.getAttribute('cx'))))
  assert.ok(tracks[1]-tracks[0]>=12 && tracks[3]-tracks[1]>=12,'forks stay separate until their shared source')
  const editorJoin = chart.locator('path[data-from="a"][data-to="1"]')
  assert.match(await editorJoin.getAttribute('d'), / V[\d.]+ C/, 'join bends beside its target')
  const dot = await chart.locator('circle').nth(1).boundingBox()
  await page.mouse.click(dot.x+dot.width/2,dot.y+dot.height/2)
  assert.equal(await page.getByLabel('Selected commit').innerText(),'d')
  assert.equal(await chart.locator('path.hot').count(), 2)
  assert.ok(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth))
  const tags=await chart.locator('[data-node="e"] .vg-tags').evaluate(el=>{
   const row=el.getBoundingClientRect()
   return [...el.children].map(chip=>{
    const rect=chip.getBoundingClientRect()
    return {inside:rect.left>=row.left-1&&rect.right<=row.right+1&&rect.width>18,
     clipped:chip.scrollWidth>chip.clientWidth+1,hover:chip.title,text:chip.textContent}
   })
  })
  assert.equal(tags.length,3)
  assert.ok(tags.every(t=>t.inside),'each branch label has space on screen')
  assert.equal(tags[0].clipped,false,'short label fits next to long ones')
  assert.ok(tags.every(t=>!t.clipped||t.hover===t.text),'a shortened label can be read in full')
  await page.screenshot({path:`${output}/branches-${width}-${theme}.png`})
  if (width===390) {
   const more=page.getByRole('button',{name:'Toggle follow-ups'})
   await more.click()
   await page.setViewportSize({width:320,height:982})
   await chart.locator('[data-node="sibling-11"]').waitFor()
   await page.waitForFunction(()=>document.querySelector('.vg-lines').getBoundingClientRect().width<180)
   const people=await chart.locator('.vg-split').evaluateAll(chips=>chips.map(chip=>{
    const suffix=chip.lastElementChild.getBoundingClientRect()
    return {end:chip.lastElementChild.textContent, full:chip.textContent, hover:chip.title,
     visible:suffix.width>0&&suffix.right<=chip.getBoundingClientRect().right+1,
     clipped:chip.firstElementChild.scrollWidth>chip.firstElementChild.clientWidth}
   }))
   assert.equal(new Set(people.map(person=>person.end)).size,12)
   assert.ok(people.every(person=>person.visible&&person.clipped&&person.full===person.hover))
   const labelBounds = await chart.locator('.vg-tags').evaluateAll(rows=>rows.flatMap(row=>{
    const band=row.getBoundingClientRect()
    return Array.from(row.children,child=>{
     const label=child.getBoundingClientRect()
     return label.top>=band.top&&label.bottom<=band.bottom&&label.right<=band.right+1
    })
   }))
   assert.ok(labelBounds.length===13&&labelBounds.every(Boolean),'the entire label including its outline fits in the row')
   const pair=await chart.locator('[data-node="sibling-0"] .vg-chip').evaluateAll(chips=>chips.map(chip=>{
    const box=chip.getBoundingClientRect()
    return {top:box.top,bottom:box.bottom,width:box.width}
   }))
   assert.equal(pair.length,2)
   assert.ok(pair[1].top>=pair[0].bottom&&pair[1].width>80,'the second label gets its own line beside a wide fork')
   const dots=await chart.locator('circle').evaluateAll(nodes=>nodes.map(el=>[el.cx.baseVal.value,el.r.baseVal.value]))
   for(let i=1;i<12;i++) assert.ok(dots[i][0]-dots[i-1][0]>=dots[i][1]*2+2,'siblings have separate paths')
   await chart.locator('[data-node="1"]').focus()
   assert.match(await chart.locator('[data-node="1"]').getAttribute('aria-description'), /9 more/)
   assert.ok(await chart.evaluate(el=>el.scrollWidth<=el.clientWidth))
   await page.screenshot({path:`${output}/followups-320-${theme}.png`})
   await more.click()
   await page.setViewportSize({width,height:982})
  }
  await toggle.click()
  await page.getByRole('button',{name:'Load retained history',exact:true}).click()
  await chart.locator('[data-node="commit-0"]').waitFor()
  const title = chart.locator('[data-node="commit-0"] .vg-title')
  const bounds = await title.evaluate(node => ({clipped:node.scrollWidth>node.clientWidth,overflow:getComputedStyle(node).textOverflow,size:parseFloat(getComputedStyle(node).fontSize),title:node.title,text:node.textContent,right:node.closest('.vg-row').getBoundingClientRect().right,paneRight:node.closest('.vg-scroll').getBoundingClientRect().right}))
  assert.equal(bounds.title,bounds.text,'ellipsis retains the complete commit title')
  assert.ok(bounds.size>=13,'commit labels retain the readable type floor')
  assert.ok(bounds.right<=bounds.paneRight+1,'29 lanes and metadata fit inside the phone pane')
  if(width===390) {assert.equal(bounds.clipped,true);assert.equal(bounds.overflow,'ellipsis')}
  await page.screenshot({path:`${output}/versions-retained-${width}-${theme}.png`})
  assert.ok(await chart.locator('li').count()<100,'205 commits render a bounded row window')
  await chart.locator('[data-node="commit-0"]').focus(); await page.keyboard.press('End')
  await chart.locator('[data-node="commit-204"]').waitFor()
  await page.keyboard.press('Enter')
  assert.equal(await page.getByLabel('Selected commit').innerText(),'commit-204')
  await page.keyboard.press('Home'); await chart.locator('[data-node="commit-0"]').waitFor(); await page.keyboard.press('Enter')
  // Reading through Playwright after the click can miss an entire short
  // transition on a busy runner. Sample the real motion as the row arrives.
  const entry = await chart.evaluateHandle(graph => {
    const samples = []
    const watch = new MutationObserver(() => {
      const element = graph.querySelector('[data-node="new"]')
      if (!element) return
      const active = element.getAnimations().map(animation => ({ state: animation.playState, duration: animation.effect.getTiming().duration, frames: animation.effect.getKeyframes().map(frame => frame.opacity) }))
      if (active.length) {
        samples.push(...active)
        watch.disconnect()
      }
    })
    watch.observe(graph, { childList: true, subtree: true, attributes: true })
    return samples
  })
  await page.getByRole('button',{name:'Receive new commit',exact:true}).click()
  const arrival = chart.locator('[data-node="new"]')
  await arrival.waitFor()
  const animations = await entry.jsonValue()
  await entry.dispose()
  assert.ok(animations.some(animation => animation.state === 'running' && animation.duration > 0 && animation.frames[0] === '0' && animation.frames.at(-1) === '1'), 'new recorded commits use the existing Brand arrival motion')
  assert.equal(await page.getByLabel('Selected commit').innerText(),'commit-0','a live commit preserves reader selection')
  await page.getByRole('button',{name:'Select oldest',exact:true}).click()
  await chart.locator('[data-node="commit-204"]').waitFor()
  assert.ok(await chart.locator('li').count()<100)
  await chart.locator('[data-node="commit-204"]').focus(); await page.keyboard.press('Home')
  await arrival.waitFor()
  assert.equal(await arrival.evaluate(element => element.getAnimations().length), 0, 'virtual recycling alone cannot replay arrival')
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload()
  await page.getByRole('button',{name:'Receive new commit',exact:true}).click()
  await chart.locator('[data-node="new"]').waitFor()
  assert.equal(await chart.locator('[data-node="new"]').evaluate(element => element.getAnimations().length), 0, 'reduced motion preserves the new commit without animation')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.deepEqual(errors,[])
  await page.waitForTimeout(Math.max(0,10100-(Date.now()-began)))
  await context.close(); checks.push({theme,width,recordedEdges:7,windowedCommits:205,result:'PASS'})
 }
} catch(error) {
 if(page&&!page.isClosed()) {await page.screenshot({path:`${output}/failure.png`,fullPage:true});await writeFile(`${output}/failure.json`,JSON.stringify({error:String(error),text:await page.locator('body').innerText()},null,2))}
 throw error
} finally {await browser?.close();server.kill('SIGTERM');await writeFile(`${output}/consumer.log`,logs.join(''));await writeFile(`${output}/checks.json`,JSON.stringify(checks,null,2))}
