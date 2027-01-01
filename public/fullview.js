// Full screen, for everything that opens over the whole window. The full screen is a layer of our own over the page. The
// browser's is only an extra with a mouse: Safari on an iPad ends it at a swipe down and warns about typing in it, and no
// page can stop that. While a layer is held, the page behind it stands still and a swipe from the edge doesn't go Back.
//   const release = hold(layer, { native, close })
// native: ask for the browser's full screen too. close(): that one was left with Esc, which on a computer leaves both.

const EDGE = 22 // px from the side of the screen where a browser begins its swipe to the page before
const SLOP = 10

// Fingers lead here: phones and tablets, an iPad with a keyboard and trackpad included (it calls itself a Mac).
export const touchFirst = (nav = navigator, media = (q) => matchMedia(q).matches) => media('(pointer: coarse)') || (nav.maxTouchPoints > 1 && /Mac|iP(ad|hone|od)/.test(nav.platform || ''))

// The caret goes there, and on a touch screen the keyboard stays away until a finger asks for it.
export function quietly(el) {
  if (touchFirst() && el.isContentEditable && document.activeElement !== el && !el.inputMode) {
    el.inputMode = 'none'
    el.addEventListener('pointerdown', () => {
      el.removeAttribute('inputmode')
      if (document.activeElement === el) el.blur() // the tap itself brings it back, with the keyboard
    }, { once: true, capture: true })
  }
  el.focus({ preventScroll: true })
}

const held = []
const top = () => held.at(-1)
let mouse = true // what was used last
let fingers = 0
let late = false
let press = null // a finger that went down at the edge: its click is made here

// what under the finger can still go the way it moves
function scrolls(el) {
  for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    if (el.matches('input, textarea, select')) return true
    const long = el.scrollHeight > el.clientHeight + 1
    const wide = el.scrollWidth > el.clientWidth + 1
    if (!long && !wide) continue
    const s = getComputedStyle(el)
    if ((long && /auto|scroll/.test(s.overflowY)) || (wide && /auto|scroll/.test(s.overflowX))) return true
  }
  return false
}
const nav = () => globalThis.navigation
export const atEdge = (x, width, back = nav()?.canGoBack !== false, forward = nav()?.canGoForward !== false) => (back && x < EDGE) || (forward && x > width - EDGE)

function down(e) {
  press = null
  fingers = e.touches.length
  if (e.touches.length !== 1 || !e.cancelable) return
  const t = e.touches[0]
  if (!atEdge(t.clientX, innerWidth) || e.target.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return
  e.preventDefault()
  press = { target: e.target, x: t.clientX, y: t.clientY }
}
function along(e) {
  const t = e.touches[0]
  if (press && Math.hypot(t.clientX - press.x, t.clientY - press.y) > SLOP) press = null
  if (e.cancelable && !scrolls(e.target)) e.preventDefault()
}
function up(e) {
  const p = press
  press = null
  fingers = e.touches.length
  if (!fingers && late) fit()
  if (!p || e.type !== 'touchend' || !p.target.isConnected) return
  p.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: p.x, clientY: p.y, view: window }))
}
const last = (e) => (mouse = e.pointerType !== 'touch')
const typed = () => (mouse = true)

// The keyboard of a tablet lies over the page and pushes a fixed layer out of sight: the layer takes the part that is left.
function fit() {
  const v = globalThis.visualViewport
  const h = top()
  if (!v || !h || !touchFirst()) return
  if (fingers) return (late = true) // not while a finger holds something in it
  late = false
  const short = innerHeight - v.height > 120 && v.scale < 1.01
  if (!short && !h.short) return
  h.short = short
  h.layer.classList.toggle('kb-short', short)
  Object.assign(h.layer.style, short ? { top: `${v.offsetTop}px`, height: `${v.height}px`, bottom: 'auto' } : { top: '', height: '', bottom: '' })
}
const left = () => {
  const h = top()
  if (document.fullscreenElement || !h?.native) return
  h.native = false
  if (mouse) h.close?.()
}

function listen(on) {
  const f = on ? 'addEventListener' : 'removeEventListener'
  document[f]('touchstart', down, { capture: true, passive: false })
  document[f]('touchmove', along, { capture: true, passive: false })
  document[f]('touchend', up, true)
  document[f]('touchcancel', up, true)
  document[f]('pointerdown', last, true)
  document[f]('keydown', typed, true)
  document[f]('fullscreenchange', left)
  globalThis.visualViewport?.[f]('resize', fit)
  globalThis.visualViewport?.[f]('scroll', fit)
  document.documentElement.classList.toggle('full-held', on)
}

export function hold(layer, { native = false, close } = {}) {
  const h = { layer, close, native: false, short: false }
  if (!held.length) listen(true)
  held.push(h)
  layer.classList.add('full-layer')
  if (native && !touchFirst() && !document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().then(
      () => (held.includes(h) ? (h.native = true) : document.exitFullscreen?.().catch(() => {})),
      () => {},
    )
  }
  fit()
  return () => {
    const i = held.indexOf(h)
    if (i < 0) return
    held.splice(i, 1)
    if (h.native && document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    h.native = false
    layer.classList.remove('full-layer', 'kb-short')
    if (h.short) Object.assign(layer.style, { top: '', height: '', bottom: '' })
    if (held.length) fit()
    else (press = null), (fingers = 0), listen(false)
  }
}
