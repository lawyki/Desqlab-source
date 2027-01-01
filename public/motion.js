// What several parts of Desq share when something moves (the curves are in motion.css):
//   follow(box)     its parts make room by gliding when one of them grows, comes or goes
//   lands(el)       something new comes in, once
//   flies(el, rect) a window grows out of what was pressed; fliesHome: it goes back into its place in the answer
//   fades(el)       what is taken away fades, and can't be pressed any more
//   giveWay(box)    the same for the one change that comes next
//   travel(doc)     the highlight of a row of tabs or tools goes to the one that was pressed
//   sweep(ring, a, b)   the points come in: the dial fills from a % to b %
// Layout changes at once and only pictures move, by transform and opacity: nothing waits, and a press lands where the
// thing already is. Nothing of it is left at rest.
export const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
export const still = () => document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches

// A part that folds by its own transition moves the others itself, frame by frame
const folds = (box) => box.getAnimations({ subtree: true }).some((a) => /grid|height|width/.test(a.transitionProperty || '') && a.playState === 'running')
const isPart = (el) => !el.matches('.dq-mark, [aria-hidden="true"]') // a mark on its way has its own movement
let calmTill = 0
// the hand presses or lets go on the paper: what changes beside it is there at once, or the stroke loses frames to it
export const hush = (ms = 300) => (calmTill = performance.now() + ms)
const hushed = () => performance.now() < calmTill
const MANY = 80 // more parts than that change places at once

// end: the box stands on its lower edge, so what is over a new part goes up. key(el): who a part is, where it is made anew
// each time. quiet: how long nothing is looked at, while the window itself still opens
export function follow(box, { ms = 280, arrive = true, end = false, key = (el) => el, quiet = 0, now = false } = {}) {
  if (!box || !globalThis.ResizeObserver) return () => {}
  // measured from the box, or a box inside another would count the same way twice
  const placesOf = () => {
    const map = new Map()
    if (!box.offsetParent || box.childElementCount > MANY) return map
    const zero = (box.offsetParent && box.firstElementChild?.offsetParent === box ? 0 : box.offsetTop) + (end ? box.offsetHeight : 0)
    for (const el of box.children) if (isPart(el) && el.offsetHeight) map.set(key(el), { el, y: el.offsetTop - zero })
    return map
  }
  let last = now ? placesOf() : new Map() // the observer tells the first places by itself: asked here, the window is laid out once more
  let wide = now ? box.offsetWidth : 0
  const look = () => {
    const was = last
    const w = box.offsetWidth
    last = placesOf()
    const same = end || Math.abs(w - wide) < 1
    wide = w
    if (!was.size || !same || hushed() || still() || folds(box)) return
    for (const [k, { el, y }] of last) {
      const old = was.get(k)
      if (!old) {
        if (arrive) lands(el, { ms, y: end ? 8 : -8 })
      } else if (Math.abs(old.y - y) > 1.5) {
        glides(el, 0, old.y - y, ms)
      }
    }
  }
  const sizes = new ResizeObserver(look) // after layout and before the picture: nothing is measured twice
  const seen = new WeakSet()
  const watch = () => {
    for (const el of box.children) if (isPart(el) && !seen.has(el)) seen.add(el), sizes.observe(el)
  }
  const parts = new MutationObserver(watch)
  const start = () => {
    parts.observe(box, { childList: true })
    watch()
    sizes.observe(box)
  }
  const later = quiet ? setTimeout(() => box.isConnected && start(), quiet) : start()
  return () => (clearTimeout(later), sizes.disconnect(), parts.disconnect())
}
// something new comes in once, a few pixels from where it stays; seen: it was in sight already and only moves
export function lands(el, { ms = 260, x = 0, y = -8, seen = false } = {}) {
  if (!el?.animate || still()) return null
  if (!seen) el.animate([{ opacity: 0 }, {}], { duration: ms, easing: OUT })
  return glides(el, x, y, ms)
}
// From x, y to where it stands. By `translate`, beside whatever transform it has, and never with composite: 'add', which
// the browser works out on the page's own thread for every frame. A way that still goes on is ended, and its rest is added.
const ways = new WeakMap() // el: [its way, from x, from y]
function glides(el, x, y, ms) {
  const [old, ox, oy] = ways.get(el) || []
  const rest = old?.playState === 'running' ? 1 - (old.effect.getComputedTiming().progress ?? 1) : 0
  const from = [x + rest * (ox || 0), y + rest * (oy || 0)]
  old?.cancel()
  const way = el.animate({ translate: [`${from[0]}px ${from[1]}px`, '0 0'] }, { duration: ms, easing: OUT })
  ways.set(el, [way, ...from])
  return way
}
// and what is taken away goes in a moment: it can't be pressed any more (look for it with :not([inert]))
export function fades(el, ms = 130) {
  if (still() || !el.offsetWidth) return el.remove()
  el.inert = true
  el.animate([{}, { opacity: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' }).onfinish = () => el.remove()
}
// A window grows out of what was pressed, and goes back into its place on the page
export function flies(el, rect, away, after) {
  const r = el.getBoundingClientRect()
  if (still() || !rect?.width || !r.width || rect.bottom < 0 || rect.top > innerHeight) return after?.()
  const small = { transform: `translate(${rect.left - r.left}px, ${rect.top - r.top}px) scale(${rect.width / r.width}, ${rect.height / r.height})`, opacity: away ? 0.3 : 0 }
  const full = { transform: 'none', opacity: 1 }
  const w = el.animate(away ? [full, small] : [small, full], { duration: away ? 320 : 380, easing: away ? 'cubic-bezier(0.5, 0, 0.3, 1)' : 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: away ? 'forwards' : 'none' })
  w.onfinish = () => after?.()
}
// and what lies behind it fades on the way
export function goesTo(el, rect, gone) {
  el.parentNode.classList.add('home')
  flies(el, rect, true, gone)
  if (!still()) el.parentNode?.animate({ opacity: [1, 0] }, { duration: 320, easing: 'cubic-bezier(0.7, 0, 0.8, 0.5)', fill: 'forwards' })
}
const WAIT = 300 // ms: a new picture comes from the server
// A drawing is done: its picture stands in the answer a moment later, and the window lands on it. src: a part of its
// address. The page takes the drawing in and shows it first: what is asked or begun beside that work costs frames.
export function fliesHome(el, src, gone) {
  if (still()) return setTimeout(gone, 160)
  el.parentNode.classList.add('home') // it stays in sight until it leaves. The builders put it there together with `closing`, or that one begins first
  const begun = performance.now() // by the clock: a quick screen has more frames in the same wait
  const look = () => {
    const img = [...document.querySelectorAll('.editor-host img')].find((i) => i.getAttribute('src')?.includes(src))
    const r = img?.complete && img.getBoundingClientRect()
    if (r && r.width > 12 && r.height > 12) return goesTo(el, r, gone)
    if (performance.now() - begun > WAIT) return fades(el.parentNode)
    requestAnimationFrame(look)
  }
  globalThis.requestIdleCallback ? requestIdleCallback(look, { timeout: 160 }) : setTimeout(look, 50)
}
export function giveWay(box, opts) {
  if (still()) return
  const stop = follow(box, { arrive: false, now: true, ...opts })
  setTimeout(stop, 700)
}
// A closed part of a page (guidelines, details) opens: what is under it goes down instead of jumping
function opens(doc) {
  doc.addEventListener('click', (e) => {
    const d = e.target.closest?.('summary')?.parentElement
    if (!d || still()) return
    for (let box = d.parentElement, k = 0; box && k < 4 && !box.matches('main, .tab-body > *, body'); box = box.parentElement, k++) giveWay(box)
    if (d.matches('.tab-body *')) giveWay(d.closest('.tab-body'))
    if (d.open) return
    d.addEventListener('toggle', () => {
      if (d.open) for (const el of d.children) if (el.tagName !== 'SUMMARY') lands(el, { ms: 280 })
    }, { once: true })
  }, true)
}

// ---------------------------------------------------------------- the highlight
// [the row, the one in it that is on]. The mark is a copy of its look on a layer under the words; it is there only while
// it travels.
const ROWS = '.tabs, .cas-tabs, .cs-modes, .fig-seg, .gr-seg, .cas-ops, .pal-seg, .seg, .seg-switch' // not a builder's tools: a line is drawn right after the press, and it lost frames
const ON = ['aria-pressed', 'aria-selected', 'aria-checked']
const running = new WeakMap() // row: the mark on its way
function go(row, from, to) {
  if (!from.isConnected) return
  // all that is written stands before or after all that is read: each time in between the browser lays out the page again
  to.classList.add('dq-lands') // no fading in of its own, or its look can't be read
  const old = running.get(row)
  const a = (old?.mark || from).getBoundingClientRect()
  const b = to.getBoundingClientRect()
  if (!a.width || !b.width || Math.hypot(a.left - b.left, a.top - b.top) < 4) return old?.end(), to.classList.remove('dq-lands')
  const { borderRadius, background, boxShadow } = getComputedStyle(to)
  const place = getComputedStyle(row).position
  const r = row.getBoundingClientRect()
  const zero = [r.left + row.clientLeft - row.scrollLeft, r.top + row.clientTop - row.scrollTop] // of what is laid out in the row
  old?.end()
  to.classList.add('dq-lands')
  const mark = row.ownerDocument.createElement('i')
  mark.className = 'dq-mark'
  mark.setAttribute('aria-hidden', 'true')
  Object.assign(mark.style, { width: `${b.width}px`, height: `${b.height}px`, borderRadius, background, boxShadow, translate: `${b.left - zero[0]}px ${b.top - zero[1]}px` })
  const [pos, iso] = [row.style.position, row.style.isolation]
  if (place === 'static') row.style.position = 'relative'
  row.style.isolation = 'isolate'
  row.append(mark)
  to.classList.add('dq-bare')
  const end = () => {
    if (running.get(row)?.mark !== mark) return
    running.delete(row)
    mark.remove()
    to.classList.remove('dq-bare')
    row.style.position = pos
    row.style.isolation = iso
    requestAnimationFrame(() => to.classList.remove('dq-lands'))
  }
  running.set(row, { mark, end })
  const way = mark.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transform: 'none' }], { duration: 340, easing: OUT })
  way.onfinish = way.oncancel = end
}
export function travel(doc) {
  opens(doc)
  new MutationObserver((list) => {
    if (still() || hushed()) return
    const rows = new Map()
    for (const m of list) {
      const row = m.target.closest(ROWS)
      if (!row || row.closest('.palette') /* glides by itself */) continue
      const x = rows.get(row) || rows.set(row, {}).get(row)
      const on = m.target.getAttribute(m.attributeName) === 'true'
      if (on && m.oldValue !== 'true') x.to = m.target
      else if (!on && m.oldValue === 'true') x.from ||= m.target
    }
    for (const [row, { from, to }] of rows) if (from && to && from !== to) go(row, from, to)
  }).observe(doc, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ON })
}

// ---------------------------------------------------------------- the dial of a grading
// Two halves of the empty dial lie over the full one and turn away, one after the other. The colour is never drawn again.
export function sweep(ring, a, b, ms = 900) {
  if (still() || !ring || b <= a) return
  const cover = (side) => {
    const el = ring.ownerDocument.createElement('i')
    el.className = `dq-half ${side}`
    el.append(ring.ownerDocument.createElement('i'))
    ring.prepend(el)
    return el
  }
  ring.classList.add('dq-sweeps')
  const halves = [cover('r'), cover('l')]
  // where the edge of the colour is at each moment: quick at first, then it settles
  const N = 24
  const edge = Array.from({ length: N + 1 }, (_, k) => a + (b - a) * (1 - (1 - k / N) ** 3))
  const turns = [(p) => Math.min(180, p * 3.6), (p) => Math.max(0, p * 3.6 - 180)]
  halves.forEach((h, k) => {
    const way = h.firstChild.animate(edge.map((p) => ({ transform: `rotate(${turns[k](p)}deg)` })), { duration: ms, fill: 'both' })
    way.onfinish = way.oncancel = () => (h.remove(), k && ring.classList.remove('dq-sweeps'))
  })
}
