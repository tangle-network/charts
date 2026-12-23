#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs'
import { routePage } from '../dist/route-page.js'

const [input, output, title, note] = process.argv.slice(2)
if (!input || !output || !title) {
  console.error('charts-route-page <tries.json> <page.html> <title> [note]\ntries.json is { "stops": [[x, y]], "tries": [{ "order": [0, 1], "score": 12.3 }], "unit": "km" }')
  process.exit(2)
}
const page = routePage(JSON.parse(readFileSync(input, 'utf8')), { title, note })
if ('refused' in page) { console.error(page.refused); process.exit(1) }
writeFileSync(output, page.html)
console.log(`${output}: ${Math.ceil(Buffer.byteLength(page.html) / 1024)} KB`)
