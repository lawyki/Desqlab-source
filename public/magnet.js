// The pull of Desq AI's mark on a mouse that comes near. Body (leans), skin (bends) and dots (drift) have a spring each, so
// they never move as one stiff piece. At rest nothing runs. The mark can be carried, and the line to write in runs out of
// it like a tape. The arithmetic is tested in Node; only createMagnet, createTape and createShape touch the page.

export const REACH = 140
const R = 26 // of the button, in its own 52 x 52 box

// Where the body goes for a pointer (dx, dy) from its resting middle: further with the distance, until the hold gives
// way near the edge of its reach. [0, 0] when out of reach.
export function lean(dx, dy) {
  const d = Math.hypot(dx, dy)
  if (d >= REACH) return [0, 0]
  const k = 0.34 * (1 - (d / REACH) ** 3)
  return [dx * k, dy * k]
}
// How far the skin swells: not at all under the pointer, most when it is just outside
export function swell(dx, dy) {
  const d = Math.hypot(dx, dy)
  if (d >= REACH || d < 1) return [0, 0]
  const near = Math.min(Math.max((d - 12) / 40, 0), 1)
  const k = (13 * near * near * (3 - 2 * near) * (1 - (d / REACH) ** 4)) / d
  return [dx * k, dy * k]
}

// how much a point at the angle a faces the direction (x, y): 1 straight at it, 0 on the far side
const faces = (a, x, y, m) => ((1 + (Math.cos(a) * x + Math.sin(a) * y) / m) / 2) ** 3

// The outline of the button with the swell (bx, by), as an SVG path: a circle when it is zero
const N = 24
export function skin(bx, by) {
  const m = Math.hypot(bx, by)
  const pts = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI
    let x = R + (R - 0.5) * Math.cos(a)
    let y = R + (R - 0.5) * Math.sin(a)
    if (m > 0.01) {
      const w = faces(a, bx, by, m)
      const across = (Math.cos(a) * -by + Math.sin(a) * bx) / m // the waist gives what the tip takes
      const thin = -0.22 * m * across
      x += bx * w + (-by / m) * thin
      y += by * w + (bx / m) * thin
    }
    pts.push([x, y])
  }
  const at = (i) => pts[(i + N) % N]
  const c = 1 / 5.957 // makes the curve through 24 points of a circle that circle
  const f = (n) => n.toFixed(2)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < N; i++) {
    const [a, b, e, g] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${f(b[0] + (e[0] - a[0]) * c)} ${f(b[1] + (e[1] - a[1]) * c)} ${f(e[0] - (g[0] - b[0]) * c)} ${f(e[1] - (g[1] - b[1]) * c)} ${f(e[0])} ${f(e[1])}`
  }
  return d + 'Z'
}

// A point on a spring. step() moves it on by dt seconds towards (tx, ty) and says whether it is still
// moving. fine: how small a movement counts, 1 for pixels
export function spring(stiff, damp, fine = 1) {
  const s = { x: 0, y: 0, vx: 0, vy: 0 }
  s.step = (tx, ty, dt) => {
    const n = Math.max(1, Math.ceil(dt * 240)) // small steps: the same swing at 60 and at 144 frames
    const h = dt / n
    for (let i = 0; i < n; i++) {
      s.vx += ((tx - s.x) * stiff - s.vx * damp) * h
      s.vy += ((ty - s.y) * stiff - s.vy * damp) * h
      s.x += s.vx * h
      s.y += s.vy * h
    }
    if (Math.hypot(tx - s.x, ty - s.y) > 0.04 * fine || Math.hypot(s.vx, s.vy) > 0.6 * fine) return true
    s.x = tx
    s.y = ty
    s.vx = s.vy = 0
    return false
  }
  return s
}

// How a dropped mark comes to rest. at: its share of the free space from the right and the bottom, room: that space in
// pixels, v: its speed. An edge within reach takes it. (0, 0) is the bottom right corner.
const EDGE = 60
export function landing(at, room, v = { x: 0, y: 0 }) {
  const one = (share, px, speed) => {
    if (px < 1) return 0
    const d = Math.min(Math.max(share * px - speed * 0.09, 0), px)
    return d < EDGE ? 0 : px - d < EDGE ? 1 : Math.round((d / px) * 1000) / 1000
  }
  return { x: one(at.x, room.x, v.x), y: one(at.y, room.y, v.y) }
}

// line: what stays in place, with the mark at its end. off(): no pull now. calm(): the tape is out, so gently
// place(): where the mark is, { x, y } as in landing(). room(): the free space, { x, y }. still(): no motion
// soft(x, y): how much of the pull there is. drawn(x, y): it leans that far now. grab(): the mark is pressed. moved(at): it was put somewhere else, and has to be drawn there when this returns
export function createMagnet({ line, button, off, calm, still, place, room, grab, moved, soft = null, drawn = () => {} }) {
  const paths = button.querySelectorAll('.tu-skin path')
  const mid = button.querySelector('.tu-mid')
  const dots = [...button.querySelectorAll('.tu-ring circle')]
  const body = spring(210, 15)
  const carried = spring(900, 46) // in the hand: close behind the pointer
  const swollen = spring(170, 9)
  const drift = spring(120, 8.5)
  let to = [0, 0]
  let bend = [0, 0]
  let quiet = false
  let drag = null // { id, x, y: where it was pressed, min, max: how far it may go, on: it moves }
  let last = 0
  let frame = 0

  function draw() {
    button.style.translate = `${body.x.toFixed(2)}px ${body.y.toFixed(2)}px`
    const d = skin(swollen.x, swollen.y)
    for (const p of paths) p.setAttribute('d', d)
    const m = Math.hypot(drift.x, drift.y)
    const move = (node, w) => (node.style.translate = m < 0.02 ? '' : `${(drift.x * w).toFixed(2)}px ${(drift.y * w).toFixed(2)}px`)
    dots.forEach((n, i) => move(n, m < 0.02 ? 0 : 0.25 + 0.75 * faces((i * Math.PI) / 3 - Math.PI / 2, drift.x, drift.y, m)))
    move(mid, 0.5)
    drawn(body.x, body.y)
  }
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    let moving
    if (drag?.on) {
      Object.assign(carried, { x: body.x, y: body.y, vx: body.vx, vy: body.vy })
      moving = carried.step(...to, dt)
      Object.assign(body, { x: carried.x, y: carried.y, vx: carried.vx, vy: carried.vy })
    } else moving = body.step(...to, dt)
    // on the way somewhere it is a drop: drawn out behind, and the dots lag
    const fast = Math.hypot(body.vx, body.vy)
    const tail = fast > 60 ? -Math.min((fast - 60) * 0.011, 13) / fast : 0
    const skinTo = [bend[0] + body.vx * tail, bend[1] + body.vy * tail]
    const more = [swollen.step(...skinTo, dt), drift.step(...(quiet ? [0, 0] : skinTo.map((v) => v * 0.42)), dt)].some(Boolean)
    draw()
    frame = moving || more ? requestAnimationFrame(tick) : 0
  }
  function run() {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  function aim(a, b, q = false) {
    to = a
    bend = b
    quiet = q
    run()
  }
  function rest() {
    for (const s of [body, swollen, drift]) s.x = s.y = s.vx = s.vy = 0
    to = [0, 0]
    bend = [0, 0]
    draw()
  }
  const letGo = () => {
    if (!drag && (to[0] || to[1] || bend[0] || bend[1])) aim([0, 0], [0, 0])
  }
  let seen = null // where the mouse was last
  function pull(e) {
    if (e.pointerType !== 'mouse' || drag) return
    seen = e
    // most of the page is far away: nothing is measured there, nor while something is dragged
    const at = place()
    const far = (v, size, share) => Math.abs(v - (size - 46 - share * (size - 92))) > REACH + 100
    if (e.buttons || far(e.clientX, innerWidth, at.x) || far(e.clientY, innerHeight, at.y) || off() || still()) return letGo()
    const r = line.getBoundingClientRect()
    const x = e.clientX - (at.x > 0.5 ? r.left + r.height / 2 : r.right - r.height / 2)
    const y = e.clientY - (r.top + r.height / 2)
    if (Math.hypot(x, y) >= REACH) return letGo()
    const q = calm()
    const part = q ? 0.3 : soft ? soft(x, y) : 1
    aim(lean(x, y).map((v) => v * part), swell(x, y).map((v) => v * part), q) // with the tape out the ring is turned: the dots rest
  }
  window.addEventListener('pointermove', pull, { passive: true })
  document.documentElement.addEventListener('pointerleave', letGo)

  // ------------------------------------------------ carried to another place
  // the speed of the hand as it lets go, in pixels a second: none when it had stopped first
  const flung = (trail, now) => {
    const [a, b] = [trail[0], trail.at(-1)]
    if (!b || now - b[0] > 70 || b[0] - a[0] < 8) return { x: 0, y: 0 }
    const s = (b[0] - a[0]) / 1000
    return { x: (b[1] - a[1]) / s, y: (b[2] - a[2]) / s }
  }
  let swallow = false // the click at the end of a drag opens nothing
  // moves the mark's place and keeps it where it is seen, so that the spring takes it the rest of the way
  function put(at) {
    const was = place()
    const r = room()
    moved(at)
    if (still()) return rest()
    body.x += (at.x - was.x) * r.x
    body.y += (at.y - was.y) * r.y
    aim([0, 0], [0, 0])
  }
  button.addEventListener('pointerdown', (e) => {
    swallow = false
    if (e.button !== 0 || !e.isPrimary || off()) return
    grab()
    const at = place()
    const r = room()
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, slack: e.pointerType === 'mouse' ? 5 : 9, min: [(at.x - 1) * r.x, (at.y - 1) * r.y], max: [at.x * r.x, at.y * r.y], from: [body.x, body.y], trail: [] }
    button.setPointerCapture(e.pointerId)
  })
  button.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return
    const d = [e.clientX - drag.x, e.clientY - drag.y]
    if (!drag.on) {
      if (Math.hypot(...d) < drag.slack) return
      drag.on = true
      button.classList.add('carried')
    }
    drag.trail = [...drag.trail.filter((m) => e.timeStamp - m[0] < 90), [e.timeStamp, e.clientX, e.clientY]]
    to = d.map((v, i) => Math.min(Math.max(v + drag.from[i], drag.min[i]), drag.max[i]))
    bend = [0, 0]
    if (!still()) return run()
    rest()
    ;[body.x, body.y] = to = d.map((v, i) => Math.min(Math.max(v, drag.min[i]), drag.max[i]))
    draw()
  })
  button.addEventListener('lostpointercapture', (e) => {
    const d = drag
    drag = null
    button.classList.remove('carried')
    if (!d?.on) return letGo()
    swallow = true
    const at = place()
    const r = room()
    put(landing({ x: at.x - (r.x && to[0] / r.x), y: at.y - (r.y && to[1] / r.y) }, r, flung(d.trail, e.timeStamp)))
  })
  // before the button's own click
  button.addEventListener('click', (e) => {
    if (!swallow || !e.detail) return
    swallow = false
    e.stopImmediatePropagation()
  })
  // the arrow keys do the same in steps
  button.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
    if (!step || e.ctrlKey || e.metaKey || e.altKey || off()) return
    e.preventDefault()
    e.stopPropagation()
    grab()
    const at = place()
    const r = room()
    const one = (share, px, dir) => (px < 1 ? 0 : Math.min(Math.max(share + (dir * 48) / px, 0), 1))
    put({ x: one(at.x, r.x, step[0]), y: one(at.y, r.y, step[1]) })
  })
  draw()
  return {
    letGo,
    // something beside it changed under a mouse that rests: the pull is worked out again
    again: () => seen && pull(seen),
    // a push, in pixels a second: the tape shooting out and snapping in is felt in the mark
    kick(x, y = 0) {
      if (still()) return
      body.vx += x
      body.vy += y
      run()
    },
  }
}

// ---------------------------------------------------------------- the tape
// One number, how much is out, moves all of it, so it can turn back at any point. SLACK: a little extra for the swing.
export const SLACK = 14
// begins(): the dot of the wing (tutor-wing.js) it begins as and is given back as, { mid, r } from the middle of the mark,
// or null
export function createTape({ tape, print, ring, left, still, kick, begins = () => null }) {
  const s = spring(230, 21.5, 0.02) // it goes from 0 to 1, not over pixels
  let on = false
  let long = 0
  let last = 0
  let frame = 0
  let from = 0 // what is out before it begins, as a share
  let dot = null
  function draw() {
    const out = Math.max(s.x, 0)
    const hidden = Math.max((1 - out) * long + SLACK, 0)
    const way = left() ? -1 : 1 // the mark is at the left end: the tape runs to the right
    tape.style.visibility = out > 0.002 ? 'visible' : ''
    // from the dot, which is less high and clear of the mark, to its own height and into the mark
    const small = from ? Math.min(Math.max(1 - (out - from) * 3, 0), 1) : 0
    const thin = small && ((26 - dot.r) * small).toFixed(1)
    const gap = small && ((26 + dot.mid - dot.r) * small).toFixed(1)
    const [right, end] = way < 0 ? [hidden.toFixed(1), gap] : [gap, hidden.toFixed(1)]
    tape.style.clipPath = `inset(${thin}px ${right}px ${thin}px ${end}px round 26px)`
    print.style.translate = `${(way * (1 - out) * long).toFixed(1)}px 0`
    tape.style.setProperty('--in', from ? Math.min(Math.max((out - from) / (1 - from), 0), 1).toFixed(2) : 1)
    print.style.setProperty('--fast', Math.min(Math.abs(s.vx) / 5, 1).toFixed(2))
    ring.style.rotate = `${(-way * out * 120).toFixed(1)}deg` // a third of a turn: the six dots end where dots were
  }
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    const moving = s.step(on ? 1 : 0, 0, dt)
    if (!on && from && s.x <= from + 0.01) {
      s.x = s.vx = from = 0
      kick((left() ? -1 : 1) * 60)
    } else if (!on && s.x < 0) {
      s.x = s.vx = 0
      if (!still()) kick((left() ? -1 : 1) * 130) // the end snaps into the reel
    }
    draw()
    frame = moving && (on || s.x > 0) ? requestAnimationFrame(tick) : 0
  }
  return {
    share: () => s.x,
    set(v) {
      if (v === on) return
      on = v
      if (!s.x) long = tape.getBoundingClientRect().width - tape.getBoundingClientRect().height - SLACK
      dot = begins()
      from = still() || !long || !dot ? 0 : (dot.mid + dot.r - 26) / long
      if (on && s.x < from) s.x = from
      if (still()) {
        s.x = on ? 1 : 0
        s.vx = 0
        return draw()
      }
      if (on) {
        draw()
        tape.style.visibility = 'visible' // already now: a press may put the caret in it, and a tablet's keyboard comes only in the press
        kick((left() ? -1 : 1) * 90) // and pushes off when it shoots out
      }
      if (frame) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    },
  }
}

// ---------------------------------------------------------------- the window
// It comes out of the mark and goes back into it as the tape does, standing up from the page on the way. Only the clip,
// the transforms and a shadow move, over a window laid out once. panel: the box; body: what is cut; line: where the mark
// stands; out(): how much of the tape is out; left(): the mark is on the left half
const PRESS = 'cubic-bezier(0.5, 0, 0.15, 1)'
const REEL = 'cubic-bezier(0.6, 0, 0.85, 0.45)'
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
const STAND = 'cubic-bezier(0.22, 1.28, 0.36, 1)' // a little past upright, and back
export function createShape({ panel, body, shade, line, ring, out, left, still, kick }) {
  const root = panel.parentElement
  let running = []
  const box = (n) => ({ x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight })
  const cut = (t, r, b, l, round) => `inset(${t.toFixed(1)}px ${r.toFixed(1)}px ${b.toFixed(1)}px ${l.toFixed(1)}px round ${round})`
  const corner = () => getComputedStyle(body).borderTopLeftRadius
  // the shadow's box over what a cut leaves of the panel (its four sides, in px)
  const over = (clip, W, H, k = 1) => {
    const v = (/inset\(([^)]*?)(?: round|\))/.exec(clip)?.[1] || '0').trim().split(/\s+/).map(parseFloat)
    const [t, r = t, b = t, l = r] = v
    return { transformOrigin: '0 0', transform: `translate(${l}px, ${t}px) scale(${Math.max(0.01, (W - l - r) / W)}, ${Math.max(0.01, (H - t - b) / H)})`, opacity: k }
  }
  // on a phone the chat is a sheet that slides, which the style sheet does
  const off = () => still() || getComputedStyle(panel).getPropertyValue('--tu-sheet').trim() === '1'
  function stop() {
    for (const a of running) a.cancel()
    running = []
    root.classList.remove('moving')
  }
  function run(list, then) {
    root.classList.add('moving')
    running = list.filter(([n]) => n).map(([n, frames, opt]) => n.animate(frames, { fill: 'both', ...opt }))
    const mine = running
    running[0].finished.then(() => {
      if (running !== mine) return
      then?.()
      stop()
    }, () => {})
  }
  const inner = () => [...body.children].filter((n) => !n.hidden && !n.matches('.tu-head'))
  const head = () => body.querySelector('.tu-head')
  const buttons = () => [...head().querySelectorAll('.ibtn')]
  const now = () => (running.length ? getComputedStyle(body).clipPath : '')

  function play(open) {
    if (off()) return stop()
    const p = box(panel)
    const m = box(line)
    const s = m.h
    const mx = left() ? m.x : m.x + m.w - s
    const [t, r, b, l] = [m.y - p.y, p.x + p.w - mx - s, p.y + p.h - m.y - s, mx - p.x]
    const pill = `${s / 2}px`
    const full = cut(0, 0, 0, 0, corner())
    const strip = cut(t, 0, b, 0, pill)
    const seen = now()
    const stood = seen && getComputedStyle(panel).transform
    const share = Math.min(Math.max(out(), 0), 1)
    stop()
    const way = left() ? -1 : 1
    const down = `translate(0px, ${(t + s / 2 - head().offsetHeight / 2).toFixed(1)}px)`
    const gone = `translate(${way * (left() ? r : l)}px, ${(t + s / 2 - head().offsetHeight / 2).toFixed(1)}px)`
    // leaning: the edge far from the mark is further away than the mark, which does not move
    const lean = (k) => `perspective(1100px) rotateX(${((t > b ? 1 : -1) * 24 * k).toFixed(1)}deg) rotateY(${(-way * 11 * k).toFixed(1)}deg) scale(${(1 - 0.07 * k).toFixed(3)})`
    const flat = lean(0)
    const tip = seen ? 0.4 : 1 // turned round on its way: it leans less
    const transformOrigin = `${(mx - p.x + s / 2).toFixed(1)}px ${(t + s / 2).toFixed(1)}px`
    const deep = (i) => `translateY(${(t > b ? 1 : -1) * (18 + 16 * i)}px) scale(${1 - 0.025 * (i + 1)})`
    if (open) {
      const from = seen || cut(t, r * (1 - share), b, l * (1 - share), pill)
      const at = seen ? 0.12 : 0.24 * (1 - share) + 0.02
      const time = { duration: 720 }
      run([
        [body, [{ clipPath: from, easing: 'ease-out' }, { clipPath: seen ? from : strip, offset: at, easing: OUT }, { clipPath: full }], time],
        [head(), [{ transform: seen ? down : gone, easing: 'ease-out' }, { transform: down, offset: at, easing: OUT }, { transform: 'none' }], time],
        [panel, [{ transform: stood || flat, transformOrigin, easing: 'ease-out' }, { transform: stood || flat, transformOrigin, offset: at, easing: 'ease-out' }, { transform: lean(tip), transformOrigin, offset: at + 0.09, easing: STAND }, { transform: flat, transformOrigin }], time],
        [shade, [{ ...over(from, p.w, p.h, 0.5), easing: 'ease-out' }, { ...over(seen ? from : strip, p.w, p.h, 0.5), offset: at, easing: OUT }, over(full, p.w, p.h)], time],
        ...buttons().map((n) => [n, [{ opacity: 0 }, { opacity: 0, offset: at + 0.12 }, { opacity: 1, offset: Math.min(at + 0.5, 1) }, { opacity: 1 }], time]),
        ...inner().map((n, i) => [n, [{ opacity: 0, transform: deep(i) }, { opacity: 0, transform: deep(i), offset: at + 0.08, easing: OUT }, { opacity: 1, transform: 'none' }], time]),
      ])
      kick(way * 90)
      return
    }
    const time = { duration: 540 }
    const mid = 0.58
    run([
      [body, [{ clipPath: seen || full, easing: PRESS }, { clipPath: strip, offset: mid, easing: REEL }, { clipPath: cut(t, r, b, l, pill) }], time],
      [head(), [{ transform: 'none', easing: PRESS }, { transform: down, offset: mid, easing: REEL }, { transform: gone }], time],
      [panel, [{ transform: stood || flat, transformOrigin, easing: PRESS }, { transform: lean(tip), transformOrigin, offset: 0.3, easing: 'ease-in-out' }, { transform: flat, transformOrigin, offset: mid }, { transform: flat, transformOrigin }], time],
      [shade, [{ ...over(seen || full, p.w, p.h), easing: PRESS }, { ...over(strip, p.w, p.h, 0.5), offset: mid, easing: REEL }, over(cut(t, r, b, l, pill), p.w, p.h, 0)], time],
      ...buttons().map((n) => [n, [{ opacity: 1 }, { opacity: 0, offset: 0.2 }, { opacity: 0 }], time]),
      ...inner().map((n, i) => [n, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: deep(i), offset: 0.3 }, { opacity: 0, transform: deep(i) }], time]),
      [ring, [{ rotate: `${-way * 120}deg` }, { rotate: `${-way * 120}deg`, offset: mid, easing: REEL }, { rotate: '0deg' }], time],
    ], () => kick(way * 150)) // the end snaps into the reel
  }

  // another size: change() lays it out, and the window is cut to the smaller one before or after that. Its name and
  // its buttons keep to their corners on the way
  function resize(change, bigger) {
    if (off()) return change()
    stop()
    const a = box(panel)
    if (bigger) change()
    const big = bigger ? box(panel) : a
    // the smaller size is known only once it is laid out
    let small = a
    if (!bigger) {
      change()
      small = box(panel)
      root.classList.add('big')
    }
    const [x, y] = [small.x - big.x, small.y - big.y]
    const r = big.x + big.w - small.x - small.w
    const inside = cut(y, r, big.y + big.h - small.y - small.h, x, corner())
    const two = [{ clipPath: inside }, { clipPath: cut(0, 0, 0, 0, corner()) }]
    const name = [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }]
    const keys = [{ transform: `translate(${-x - r}px, 0px)` }, { transform: 'none' }]
    const dir = (f) => (bigger ? f : [...f].reverse())
    const time = { duration: bigger ? 460 : 340, easing: bigger ? OUT : PRESS }
    run([[body, dir(two), time], [shade, dir([over(inside, big.w, big.h), over('inset(0px)', big.w, big.h)]), time], [head(), dir(name), time], ...buttons().map((n) => [n, dir(keys), time]), ...inner().map((n) => [n, bigger ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], time])], () => {
      if (bigger) return
      root.classList.remove('big')
      for (const n of inner()) n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 })
    })
  }
  return { play, resize, stop }
}
