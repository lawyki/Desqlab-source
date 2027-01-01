// Fingers on a picture that moves and zooms: any number of touches become one exact step for each frame of the screen.
// No DOM in the first half (test/fingers.test.mjs).
//
//   createFingers()      -> down, move, up, take: { from, to, scale, n, most }. What was at `from` is now at `to`, and
//                           everything is `scale` times as large. All of it in the numbers that went in.
//   carried(view, step, aspect, lo, hi) -> the view after a step: { cx, cy, r } with places as fractions of the box
//   attachFingers(el, …) -> the touches of an element (mouse and pen stay with the tool)

export const SLOP = 7 // px one finger may tremble before it is a drag
const NEAR = 24 // px: two fingers closer than this tell nothing about a zoom
const WINDOW = 90 // ms before the release that say how fast it was
const TAP = 450 // ms

export function createFingers() {
  const pts = new Map() // in the order they came; the first two lead, others wait
  let base = null // where the leading ones were when the last step ended
  let sum = null // x' = s·x + tx: what has happened since the last take()
  let most = 0
  let moved = false
  let broken = false // a touch the system took away is no tap and has no speed
  let past = []
  let began = 0
  const now = () => {
    const [a, b] = pts.values()
    if (!a) return null
    return b ? { n: 2, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(NEAR, Math.hypot(a.x - b.x, a.y - b.y)) } : { n: 1, x: a.x, y: a.y, d: 1 }
  }
  const add = () => {
    const q = now()
    if (!q || !base) return
    const s = q.d / base.d
    sum ||= { s: 1, tx: 0, ty: 0 }
    sum = { s: sum.s * s, tx: s * sum.tx + q.x - s * base.x, ty: s * sum.ty + q.y - s * base.y }
    base = q
  }
  // the set of fingers changes: what they did until now is kept, and the new ones begin where they are
  const change = (fn) => {
    if (moved) add()
    fn()
    base = now()
  }
  const api = {
    get count() {
      return pts.size
    },
    get moved() {
      return moved
    },
    get most() {
      return most
    },
    has: (id) => pts.has(id),
    down(id, x, y, t = 0) {
      if (!pts.size) {
        sum = null
        past = []
        most = 0
        moved = broken = false
        began = t
      }
      change(() => pts.set(id, { x, y }))
      most = Math.max(most, pts.size)
      if (pts.size > 1) moved = true
    },
    move(id, x, y) {
      const p = pts.get(id)
      if (!p) return
      p.x = x
      p.y = y
      if (moved) return
      // the picture sets off from where the finger is now, without a jump
      if (Math.hypot(x - base.x, y - base.y) < SLOP) return
      moved = true
      base = now()
    },
    take(t = 0) {
      if (moved) add()
      if (!sum) return null
      const { s, tx, ty } = sum
      const to = base || api.last
      sum = null
      const step = { from: { x: (to.x - tx) / s, y: (to.y - ty) / s }, to: { x: to.x, y: to.y }, scale: s, n: pts.size, most }
      if (step.from.x === to.x && step.from.y === to.y && s === 1) return null
      past.push({ t, dx: to.x - step.from.x, dy: to.y - step.from.y, z: Math.log(s) })
      if (past.length > 40) past.shift()
      return step
    },
    // -> null while others are still down, else { tap, speed }: pixels and ln(scale) a millisecond
    up(id, t = 0, lost = false) {
      if (!pts.has(id)) return null
      if (lost) broken = true
      api.last = now()
      change(() => pts.delete(id))
      if (pts.size) return null
      const late = past.filter((p) => t - p.t < WINDOW)
      const over = late.length ? Math.max(32, t - late[0].t + 16) : 1
      const per = (k) => (broken ? 0 : late.reduce((a, p) => a + p[k], 0) / over)
      return { tap: !moved && !broken && most === 1 && t - began < TAP, speed: { x: per('dx'), y: per('dy'), zoom: per('z') }, at: api.last }
    },
    clear() {
      pts.clear()
      base = sum = null
      past = []
      moved = broken = true
    },
    last: { x: 0, y: 0 },
  }
  return api
}

// a view (its middle and half its height, y up) after a step: the place under the fingers is still under them
export function carried(v, { from, to, scale }, aspect = 1, lo = 0, hi = Infinity) {
  const r = Math.min(hi, Math.max(lo, v.r / scale))
  return {
    ...v,
    r,
    cx: v.cx + 2 * aspect * ((from.x - 0.5) * v.r - (to.x - 0.5) * r),
    cy: v.cy - 2 * ((from.y - 0.5) * v.r - (to.y - 0.5) * r),
  }
}

// how a picture goes on after the fingers have let go: dt -> { dx, dy, scale }, or null when it has come to rest
export function createDrift({ x, y, zoom }) {
  const LONG = 280 // ms: the time in which a move falls to a third
  const SHORT = 140 // and a zoom
  if (Math.hypot(x, y) < 0.12) x = y = 0
  if (Math.abs(zoom) < 5e-4) zoom = 0
  return (dt) => {
    if (Math.hypot(x, y) < 0.015 && Math.abs(zoom) < 5e-5) return null
    // (the way a falling speed covers, so it goes equally far at 60 and at 120 pictures a second)
    const a = Math.exp(-dt / LONG)
    const b = Math.exp(-dt / SHORT)
    const step = { dx: x * LONG * (1 - a), dy: y * LONG * (1 - a), scale: Math.exp(zoom * SHORT * (1 - b)) }
    x *= a
    y *= a
    zoom *= b
    return step
  }
}

// The touches of an element. Places are { x, y, w, h, touch: true } with x and y as fractions of its box.
//   start(p, e)      the first finger; may return a hold on something: { move(p, e), up(p, e), cancel() }. With `soft` it
//                    is only one once the finger moves: a tap there is still a tap
//   step(s)          once a frame: { from, to, scale, n, most, w, h }; n is 0 while it glides on by itself
//   end()            all fingers are up and nothing moves any more
//   tap(p)           at once, without waiting for a second one; doubleTap(p) comes after the tap of its first
//   hold(p, e)       one finger rested: may return a hold like start's, which has the finger from then on
//   glide            whether it goes on after the fingers have let go
// -> stop(): ends a glide
export function attachFingers(el, { start, step, end, tap, doubleTap, hold, glide = false }) {
  const F = createFingers()
  let box = null
  let held = null
  let heldAt = null // the last move of the finger that holds something
  let raf = 0
  let seen = 0 // when the last touch really happened: a busy page hears of it later
  let resting = 0
  let gliding = 0
  let caught = false // this touch stopped a glide: it is no tap
  let lastTap = null
  let pen = false
  const place = (x, y) => ({ x: (x - box.left) / box.width, y: (y - box.top) / box.height, w: box.width, h: box.height, touch: true })
  const at = (e) => place(e.clientX, e.clientY)
  const give = (s) => {
    if (!s) return
    const from = place(s.from.x, s.from.y)
    step?.({ ...s, from, to: place(s.to.x, s.to.y), w: box.width, h: box.height })
  }
  const flush = (t) => {
    if (raf) cancelAnimationFrame(raf)
    raf = 0
    if (held) {
      if (heldAt) held.move(at(heldAt), heldAt)
      heldAt = null
    } else give(F.take(t))
  }
  const soon = () => (raf ||= requestAnimationFrame(() => ((raf = 0), flush(seen))))
  let stopped = -1e9
  const halt = (e) => {
    if (!gliding) return false
    // (it runs before the touch reaches the element: a touch that stops a glide is known by the moment)
    if (e?.type === 'pointerdown') stopped = e.timeStamp
    cancelAnimationFrame(gliding)
    gliding = 0
    for (const type of ['pointerdown', 'keydown', 'wheel']) document.removeEventListener(type, halt, true)
    finish()
    return true
  }
  // (listeners on the document only while a finger is down or it glides: elements come and go)
  const away = () => document.hidden && reset()
  const finish = () => {
    document.removeEventListener('visibilitychange', away)
    end?.()
  }
  const goOn = ({ speed, at: from }) => {
    const drift = glide && !matchMedia('(prefers-reduced-motion: reduce)').matches ? createDrift(speed) : () => null
    let last = performance.now()
    let to = { ...from }
    const tick = () => {
      const t = performance.now()
      const d = el.isConnected ? drift(Math.min(50, t - last)) : null
      last = t
      if (!d) return void halt()
      const was = to
      to = { x: to.x + d.dx, y: to.y + d.dy }
      gliding = requestAnimationFrame(tick)
      give({ from: was, to, scale: d.scale, n: 0, most: 0 })
    }
    gliding = requestAnimationFrame(tick)
    // whatever is done next has the picture
    for (const type of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(type, halt, { capture: true, passive: true })
  }
  const drop = () => {
    clearTimeout(resting)
    held?.cancel()
    held = heldAt = null
  }
  const reset = () => {
    if (!F.count) return
    drop()
    F.clear()
    finish()
  }
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') {
      // a hand that rests beside the pen is no gesture
      if (e.pointerType === 'pen') reset(), (pen = true)
      return
    }
    if (pen) return
    // the first finger on the glass: whatever was still counted as down is not (Safari forgets to say so at times)
    if (e.isPrimary) reset()
    const first = !F.count
    if (first) {
      caught = stopped === e.timeStamp
      box = el.getBoundingClientRect()
    }
    // (what one finger has begun is taken back when a second one comes: it was the start of a zoom)
    else flush(e.timeStamp), drop()
    if (!box.width || !box.height) return
    F.down(e.pointerId, e.clientX, e.clientY, e.timeStamp)
    try {
      el.setPointerCapture(e.pointerId)
    } catch (err) {}
    if (!first) return
    document.addEventListener('visibilitychange', away)
    // a text field gives the focus back, and with it goes the keyboard
    if (el.tabIndex >= 0) el.focus({ preventScroll: true, focusVisible: false })
    else if (document.activeElement !== document.body) document.activeElement?.blur?.()
    held = start?.(at(e), e) || null
    if (!held && hold)
      resting = setTimeout(() => {
        if (F.count !== 1 || F.moved || held) return
        held = hold(at(e), e) || null
      }, 380)
  })
  el.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !F.has(e.pointerId)) return
    seen = e.timeStamp
    F.move(e.pointerId, e.clientX, e.clientY)
    if (F.moved) clearTimeout(resting)
    if (held && (F.moved || !held.soft)) heldAt = e
    if (heldAt || F.moved) soon()
  })
  const lift = (e) => {
    if (e.pointerType === 'pen') pen = false
    if (!F.has(e.pointerId)) return
    const lost = e.type !== 'pointerup'
    const t = e.timeStamp
    if (!lost) F.move(e.pointerId, e.clientX, e.clientY)
    flush(t)
    const done = F.up(e.pointerId, t, lost)
    if (held && !(held.soft && done?.tap)) {
      const h = held
      held = heldAt = null
      if (lost) h.cancel()
      else h.up(at(e), e)
      if (done) finish()
      return
    }
    held = heldAt = null
    if (!done) return
    clearTimeout(resting)
    if (done.tap && !caught) {
      const p = at(e)
      if (doubleTap && lastTap && t - lastTap.t < 330 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 36) {
        lastTap = null
        doubleTap(p)
      } else {
        lastTap = { t, x: e.clientX, y: e.clientY }
        tap?.(p)
      }
      return void finish()
    }
    lastTap = null
    goOn(done)
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(type, lift)
  // Where the element has all touches to itself the browser gets none of them: no magnifier, no swipe back from the
  // edge of the screen, no second round of mouse events. The last finger that leaves takes everything with it.
  el.addEventListener('touchstart', (e) => e.cancelable && getComputedStyle(el).touchAction === 'none' && e.preventDefault(), { passive: false })
  for (const type of ['touchend', 'touchcancel']) el.addEventListener(type, (e) => e.touches.length || reset(), { passive: true })
  return halt
}
