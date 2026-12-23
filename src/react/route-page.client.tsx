/** The script inside a page made by `routePage`. It draws the tries written into that page and asks for nothing else. */
import { createRoot } from 'react-dom/client'
import { RouteTries } from './route-tries.js'

const light = matchMedia('(prefers-color-scheme: light)'), page = document.documentElement
const theme = () => { page.dataset.theme = light.matches ? 'light' : 'dark' }
theme(); light.addEventListener('change', theme)
const { note, ...record } = JSON.parse(document.getElementById('tries')!.textContent!)
const main = document.querySelector('main')!
createRoot(main).render(<RouteTries {...record} note={note}/>)
// A page in a frame cannot set its own height, so it tells the frame's owner. Nothing about the reader's moves is in it.
new ResizeObserver(() => parent.postMessage({ type: 'disco-resize', height: Math.ceil(main.getBoundingClientRect().height) }, '*')).observe(main)
