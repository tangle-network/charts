/** One finished play's saved route tries as a single HTML file a reader can carry on from. It needs no network, storage or
 * account, so it runs in a sandboxed frame. Node only: it reads the page's script and styles from this package. */
import { readFileSync } from 'node:fs'
import { readRouteTries } from './route-tries.js'

const policy = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:"
const escape = (text: string) => text.replace(/[&<>"]/g, mark => `&#${mark.charCodeAt(0)};`)
const part = (name: string) => readFileSync(new URL(`./react/${name}`, import.meta.url), 'utf8')

/** `value` is the play's own file, `{ stops, tries: [{ order, score }], unit }`. A play that lost any score is refused. */
export function routePage(value: unknown, { title, note }: { title: string; note?: string }): { html: string } | { refused: string } {
  if (!title.trim()) return { refused: 'Give the page a title.' }
  const record = readRouteTries(value)
  if ('refused' in record) return record
  // Only what the picture needs leaves the play's file.
  const tries = record.tries.map(({ order, score }) => ({ order, score }))
  const data = JSON.stringify({ stops: record.stops, tries, unit: record.unit, note }).replaceAll('<', '\\u003c')
  return { html: `<!doctype html>
<html lang="en" data-theme="dark"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title><style>${part('route-page.css')}</style></head>
<body><main></main><script type="application/json" id="tries">${data}</script><script>${part('route-page.client.js')}</script></body></html>
` }
}
