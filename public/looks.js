// The looks of the pictures in the visualizers and Lens. One picture, three looks:
//   Paper    the exam paper: calm colours, the set in ink, the far field fades into the page (light)
//   Night    true black and a burning edge: the dark look, and the home of the fractals
//   Lattice  the brand's dot lattice: a showcase look, only for posters (Save as PNG)
// The look follows the app: light is Paper, dark is Night. One may pick the other one for now; the next switch of
// the theme takes the pictures along again, unless the look is locked (Settings, ⌘K). The numbers behind a picture
// stay the same, so a switch only recolours.
//
//   getLook() -> 'paper' | 'night'      setLook(look)      onLook(fn) -> off()   (called for every change of look)
//   lookLocked(), lockLook(on)          lookSwitch() -> element, Paper · Night
//   NIGHT: the colours of the Night look, for drawing on a canvas
//   latticePicture({ S, sample, ... }) -> a canvas drawn as dots on the lattice
import { holdScroll } from './holdscroll.js'

const KEY = 'desq-viz-look' // a look picked by hand, with the theme it was picked in: 'night@light'
export const LOCK_KEY = 'desq-viz-look-lock' // the look that stays, whatever the theme: 'paper' or 'night'
export const LOOKS = ['paper', 'night']
const NAMES = { paper: 'Paper', night: 'Night' }

export const NIGHT = { dark: true, ink: '#eef2f7', ink2: '#b9c3ce', muted: '#8d99a6', panel: '#000000', bg: '#0a0b0d', first: '#7fb3ec', second: '#f2c35e', font: "'Inter', system-ui, sans-serif", math: "'STIX Two Text', Georgia, serif" }

const read = (key) => {
  try {
    return localStorage.getItem(key) || ''
  } catch (e) {
    return ''
  }
}
const write = (key, v) => {
  try {
    if (v) localStorage.setItem(key, v)
    else localStorage.removeItem(key)
  } catch (e) {}
}
const theme = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light')
const ofTheme = () => (theme() === 'dark' ? 'night' : 'paper')
export const lookLocked = () => LOOKS.includes(read(LOCK_KEY))
export function getLook() {
  const lock = read(LOCK_KEY)
  if (LOOKS.includes(lock)) return lock
  const [pick, at] = read(KEY).split('@')
  return LOOKS.includes(pick) && at === theme() ? pick : ofTheme()
}
const listeners = new Set()
let told = null
const tell = () => {
  const now = getLook()
  if (now === told) return
  told = now
  listeners.forEach((fn) => fn(now))
}
export function setLook(look) {
  if (!LOOKS.includes(look)) return
  if (lookLocked()) write(LOCK_KEY, look)
  else write(KEY, look === ofTheme() ? '' : `${look}@${theme()}`)
  tell()
}
export function lockLook(on) {
  const now = getLook()
  write(LOCK_KEY, on ? now : '')
  if (!on) setLook(ofTheme())
}
export function onLook(fn) {
  watch()
  listeners.add(fn)
  return () => listeners.delete(fn)
}
// a switch of the theme ends a look picked by hand
let watching = false
function watch() {
  if (watching) return
  watching = true
  told = getLook()
  let was = theme()
  new MutationObserver(() => {
    if (theme() === was) return
    was = theme()
    write(KEY, '')
    tell()
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
}

// Paper · Night, as a small segmented control
export function lookSwitch({ label = 'Look of the pictures' } = {}) {
  const el = document.createElement('div')
  el.className = 'seg viz-look'
  el.setAttribute('role', 'group')
  el.setAttribute('aria-label', label)
  el.innerHTML = LOOKS.map((l) => `<button type="button" data-look-pick="${l}">${NAMES[l]}</button>`).join('')
  const paint = () => el.querySelectorAll('[data-look-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lookPick === getLook())))
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-look-pick]')
    if (b) setLook(b.dataset.lookPick)
  })
  onLook(paint)
  paint()
  return el
}

// ---------------------------------------------------------------- Lattice: a picture drawn as dots
// sample(x, y) gets the middle of a lattice cell in pixels and returns { r: radius in pixels (0: none), c: [r, g, b],
// a: opacity } or null. The ground is the tinted band of the brand, with the faint lattice under it.
export const BAND = '#eaf1f8'
export function latticePicture({ S = 1200, pitch = 20, sample, ground = BAND }) {
  const cv = document.createElement('canvas')
  cv.width = cv.height = S
  const ctx = cv.getContext('2d')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, S, S)
  for (let y = pitch / 2; y < S; y += pitch)
    for (let x = pitch / 2; x < S; x += pitch) {
      const d = sample(x, y)
      if (!d || !(d.r > 0)) continue
      ctx.globalAlpha = d.a ?? 1
      ctx.fillStyle = `rgb(${d.c[0]}, ${d.c[1]}, ${d.c[2]})`
      ctx.beginPath()
      ctx.arc(x, y, d.r, 0, 2 * Math.PI)
      ctx.fill()
    }
  ctx.globalAlpha = 1
  return cv
}
// the wordmark in a corner of a poster
export function posterMark(ctx, S, k = 2) {
  ctx.save()
  ctx.font = `600 ${15 * k}px 'Space Grotesk', 'Inter', system-ui, sans-serif`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'alphabetic'
  const x = S - 22 * k
  const y = S - 20 * k
  const lab = ctx.measureText('lab').width
  ctx.fillStyle = '#56626e'
  ctx.fillText('lab', x, y)
  ctx.fillStyle = '#0d1721'
  ctx.fillText('Desq', x - lab, y)
  ctx.restore()
}

// a small menu under a button: Save as PNG › Paper, Night or Lattice. on: the one that is chosen now, in a menu of states
export function pickMenu(btn, items, pick, on = null) {
  document.querySelector('.viz-menu')?.remove()
  const m = document.createElement('div')
  m.className = 'viz-menu'
  m.setAttribute('role', 'menu')
  holdScroll(m)
  m.innerHTML = items.map(([id, name, note]) => `<button type="button" role="${on ? 'menuitemradio' : 'menuitem'}"${on ? ` aria-checked="${id === on}"` : ''} data-pick="${id}"><b>${name}</b><span>${note}</span></button>`).join('')
  const r = btn.getBoundingClientRect()
  m.style.left = `${Math.max(8, Math.min(window.innerWidth - 248, r.right - 240))}px`
  const below = r.bottom + 6
  m.style.top = `${below}px`
  document.body.appendChild(m)
  if (below + m.offsetHeight > window.innerHeight - 8) m.style.top = `${Math.max(8, r.top - 6 - m.offsetHeight)}px`
  const close = () => {
    m.remove()
    document.removeEventListener('pointerdown', away, true)
    document.removeEventListener('keydown', key, true)
  }
  const away = (e) => {
    if (!m.contains(e.target) && e.target !== btn) close()
  }
  const key = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      btn.focus()
    }
  }
  m.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pick]')
    if (!b) return
    close()
    pick(b.dataset.pick)
  })
  setTimeout(() => {
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('keydown', key, true)
  })
  ;(m.querySelector('[aria-checked="true"]') || m.querySelector('button'))?.focus()
  return m
}
export const SAVE_LOOKS = [
  ['paper', 'Paper', 'Light, for answers and print'],
  ['night', 'Night', 'True black, for showing'],
  ['lattice', 'Lattice poster', 'The picture in brand dots'],
]

// the sharp picture comes in over the quick one in a short fade (no wipe, no jump); done() when it is up
export function fadeIn(ctx, src, W, H, done, isCurrent = () => true) {
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const under = document.createElement('canvas')
  under.width = W
  under.height = H
  under.getContext('2d').drawImage(ctx.canvas, 0, 0)
  if (reduce) {
    ctx.drawImage(src, 0, 0)
    return done()
  }
  const t0 = performance.now()
  const D = 160
  const step = () => {
    if (!isCurrent()) return
    const t = Math.min(1, (performance.now() - t0) / D)
    ctx.globalAlpha = 1
    ctx.drawImage(under, 0, 0)
    ctx.globalAlpha = 1 - (1 - t) ** 2
    ctx.drawImage(src, 0, 0)
    ctx.globalAlpha = 1
    if (t < 1) requestAnimationFrame(step)
    else done()
  }
  step()
}
