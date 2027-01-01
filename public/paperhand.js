// Fingers on the paper of a builder (graphui.js, figureui.js). One finger is the tool, as the mouse is. Two always move
// and zoom the paper, exactly: what was under them stays under them, and what the first one had begun is taken back. The
// tool's own listeners never hear of the second finger. A pencil draws while the hand rests on the glass. The steps
// are counted in fingers.js.
//   papers(el, { cancel, view, end, still, inks })
// cancel(): take back what the finger has begun; view({ from, to, scale }): one step of the paper, in pixels of el;
// end({ x, y }): the hand is gone, with its speed in px a ms; still(ev): one finger has rested; inks(): the tool draws
// by hand.

import { createDrift, createFingers } from './fingers.js'

const REST = 420 // ms
const SLOP = 9 // px a finger rolls while it presses
export const slop = (ev) => (ev.pointerType === 'mouse' ? 4 : ev.pointerType === 'pen' ? 5 : SLOP)

// the speed at the end of a list of [time, x, y], from its last tenth of a second; a hand that waited has none
export function speedOf(track, now) {
  const near = track.filter(([t]) => now - t < 100)
  const [a, b] = [near[0], near.at(-1)]
  if (near.length < 2 || now - b[0] > 40 || b[0] - a[0] < 8) return { x: 0, y: 0 }
  return { x: (b[1] - a[1]) / (b[0] - a[0]), y: (b[2] - a[2]) / (b[0] - a[0]) }
}

export function papers(el, { cancel, view, end = () => {}, still = null, inks = () => false }) {
  const hand = createFingers()
  const pts = new Map() // the fingers that count
  const out = new Set() // the ones that don't: a palm, a third finger
  let mode = '' // '': none, 'one': the tool has it, 'view': the paper moves
  let first = null
  let raf = 0
  let rest = 0
  let pencil = false // it is down
  let pencilAt = -1e9
  let hasPencil = false
  const at = (ev) => {
    const r = el.getBoundingClientRect()
    return [ev.clientX - r.left, ev.clientY - r.top]
  }
  const mine = (ev) => ev.stopImmediatePropagation()
  const step = () => {
    cancelAnimationFrame(raf)
    raf = 0
    const s = mode === 'view' && hand.take(performance.now())
    if (s) view({ from: [s.from.x, s.from.y], to: [s.to.x, s.to.y], scale: s.scale })
  }
  const toView = () => {
    mode = 'view'
    clearTimeout(rest)
    for (const [id, p] of pts) if (!hand.has(id)) hand.down(id, ...p, performance.now())
  }
  const drop = () => {
    clearTimeout(rest)
    if (mode === 'one') cancel()
    else if (mode === 'view') end({ x: 0, y: 0, zoom: 0 })
    mode = ''
    hand.clear()
    pts.forEach((_, id) => out.add(id))
    pts.clear()
  }
  function down(ev) {
    if (ev.pointerType === 'mouse') return
    if (ev.pointerType === 'pen') {
      hasPencil = pencil = true
      return drop() // the palm was there first
    }
    if (pencil || performance.now() - pencilAt < 400) return out.add(ev.pointerId), mine(ev)
    if (pts.size >= 2) return out.add(ev.pointerId), mine(ev)
    if (pts.size === 1) {
      // the side of the hand, on a line that is well under way
      if (mode === 'one' && inks() && performance.now() - first.t > 350 && first.far > 30) return out.add(ev.pointerId), mine(ev)
      if (mode === 'one') cancel()
    }
    pts.set(ev.pointerId, at(ev))
    if (pts.size === 2 || (hasPencil && inks())) {
      mine(ev)
      ev.preventDefault()
      try {
        for (const id of pts.keys()) el.setPointerCapture(id)
      } catch {}
      return toView()
    }
    mode = 'one'
    first = { t: performance.now(), x: ev.clientX, y: ev.clientY, far: 0 }
    clearTimeout(rest)
    if (still) rest = setTimeout(() => mode === 'one' && first.far < SLOP && still(ev), REST)
  }
  function move(ev) {
    if (ev.pointerType === 'mouse') return
    if (out.has(ev.pointerId)) return mine(ev)
    if (!pts.has(ev.pointerId)) return
    pts.set(ev.pointerId, at(ev))
    if (mode === 'view') {
      mine(ev)
      hand.move(ev.pointerId, ...at(ev))
      raf ||= requestAnimationFrame(step)
    } else first.far = Math.max(first.far, Math.hypot(ev.clientX - first.x, ev.clientY - first.y))
  }
  function up(ev) {
    if (ev.pointerType === 'pen') pencil = false, pencilAt = performance.now()
    if (out.delete(ev.pointerId)) return mine(ev)
    if (!pts.has(ev.pointerId)) return
    clearTimeout(rest)
    if (mode === 'view') {
      mine(ev)
      if (ev.type === 'pointerup') hand.move(ev.pointerId, ...at(ev))
      step()
      pts.delete(ev.pointerId)
      // (the finger that is left goes on moving the paper)
      const done = hand.up(ev.pointerId, performance.now(), ev.type !== 'pointerup')
      if (pts.size) return
      mode = ''
      return end(done?.speed || { x: 0, y: 0, zoom: 0 })
    }
    pts.delete(ev.pointerId)
    mode = ''
  }
  el.addEventListener('pointerdown', down, true)
  el.addEventListener('pointermove', move, true)
  el.addEventListener('pointerup', up, true)
  el.addEventListener('pointercancel', up, true)
  return { viewing: () => mode === 'view' }
}

// The paper slides on after a flick and comes to rest: go(dx, dy) once a frame. Returns the way to stop it.
export function flick({ x, y }, go, done = () => {}) {
  if (Math.hypot(x, y) < 0.2 || matchMedia('(prefers-reduced-motion: reduce)').matches) return done(), () => {}
  const drift = createDrift({ x, y, zoom: 0 })
  let last = performance.now()
  let raf = requestAnimationFrame(function on(t) {
    const d = drift(Math.min(50, Math.max(0, t - last)))
    last = t
    if (!d) return done()
    raf = requestAnimationFrame(on)
    go(d.dx, d.dy)
  })
  return () => cancelAnimationFrame(raf)
}

// What lies under the finger, seen in a glass above it. paint(box, x, y, size): put the picture round (x, y) into box.
const SIZE = 116
export function glass(host) {
  const box = document.createElement('div')
  box.className = 'dq-glass'
  box.setAttribute('aria-hidden', 'true')
  box.innerHTML = '<div></div>'
  host.append(box)
  return {
    show(x, y, paint) {
      const [W, H] = [host.clientWidth, host.clientHeight]
      // over the finger; at the top of the paper beside it
      const over = y > SIZE + 46
      const gx = over ? x - SIZE / 2 : x < W / 2 ? x + 54 : x - SIZE - 54
      const gy = over ? y - SIZE - 40 : y - SIZE / 2
      box.style.transform = `translate(${Math.round(Math.max(6, Math.min(W - SIZE - 6, gx)))}px, ${Math.round(Math.max(6, Math.min(H - SIZE - 6, gy)))}px)`
      paint(box.firstChild, x, y, SIZE)
      box.classList.add('on')
    },
    hide: () => box.classList.remove('on'),
  }
}
