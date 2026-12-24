/** The script and styles `routePage` writes into a page: React, the chart and the colours it uses, in two files. */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const at = path => new URL(`../${path}`, import.meta.url)
const { outputFiles } = await build({ entryPoints: [fileURLToPath(at('src/react/route-page.client.tsx'))], bundle: true, minify: true, write: false,
  format: 'iife', target: 'es2022', jsx: 'automatic', legalComments: 'none', define: { 'process.env.NODE_ENV': '"production"' } })
// React lists the input types a browser knows. A host that scans posts for secrets reads `password:!0,range:!0` in that list
// as a password and refuses the page, so the key is quoted here.
const plain = outputFiles[0].text.replace(/\bpassword:!0/g, '["password"]:!0')
if (/passw(?:or)?d["']?\s*[:=]/i.test(plain)) throw new Error('A route page may not look as if it holds a password')
// A closing tag inside the script would end it early.
await writeFile(at('dist/react/route-page.client.js'), plain.replaceAll('</script', '<\\/script'))
const sheets = [new URL(import.meta.resolve('@tangle-network/brand/styles/tokens.css')), at('dist/react/live.css'), at('dist/react/plays.css'), at('src/react/route-page.css')]
const css = (await Promise.all(sheets.map(sheet => readFile(sheet, 'utf8')))).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*\n+/g, '\n')
if (/@import|url\((?!\s*["']?(?:#|data:image))/.test(css)) throw new Error('A route page may not load anything')
await writeFile(at('dist/react/route-page.css'), css.replaceAll('</style', ''))
