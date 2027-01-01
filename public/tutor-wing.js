// The wing of Desq AI: away from its corner, three round dots come off the mark as the mouse comes
// near: write, take a look, quick actions. Writing comes first: at rest on the mark or on its dot, that dot becomes the
// line (createTape in magnet.js) and the two others flow into it like water. Left alone it is three dots again. In the
// corner and on a phone there is no wing.
// To take it all away again: WING = false. The mark is then back in its corner and works as before.
import { spring } from './magnet.js'

export const WING = true
// Where the mark first stands: the golden section of the free space, twice over from the right edge and once from below
export const HOME = { x: 0.056, y: 0.236 }

const NEAR = 142 // it begins to open
const OPEN = 94 // and is asked for
const mix = (a, b, k) => a + (b - a) * k
const clamp = (v, a, b) => Math.min(Math.max(v, a), b)
const f = (n) => n.toFixed(2)
const ease = (k) => k * k * (3 - 2 * k)
const part = (v, a, b) => clamp((v - a) / (b - a), 0, 1)

const R = 18 // of a dot
const MID = 61 // from the middle of the mark to that of the dot for writing, as far as the two others are
const [X, Y] = [31, 53] // from the middle of the mark to that of a drop
const LINE = 26 // half the height of the whole line
export const DOT = { mid: MID, r: R } // what the line begins as
export const POD = 92 // where what opens beside it begins

// where the two drops stand: one over the dot for writing and one under it, or both on one side near the top or bottom of the window
export function spots(y, height) {
  const room = Y + R + 8
  if (y + room > height) return { look: [-X, -Y], quick: [X * 0.5, -Y - 7] }
  if (y - room < 0) return { look: [X * 0.5, Y + 7], quick: [-X, Y] }
  return { look: [-X, -Y], quick: [-X, Y] }
}
// a drop for a wing that is open by o and has flowed into the line by r. dip: how far it has gone in
export function dropAt([x, y], o, r = 0) {
  const out = ease(part(o, 0.3, 1)) + Math.max(o - 1, 0)
  const dip = ease(part(r, 0.1, 0.8))
  const side = Math.sign(y)
  return { x: mix(x * out, -MID, dip), y: mix(y * out, side * 3, dip * dip), r: mix(mix(10, R, part(o, 0.3, 0.8)), 11, dip), side, dip }
}
const round = (x, y, r) => `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 1 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 1 ${f(-2 * r)} 0Z`
// what still holds two rounds together, thinner the further they are apart; nothing once it has torn
export function neck([x, y, r], [u, v, q], reach) {
  const d = Math.hypot(u - x, v - y)
  const wide = 0.62 * (1 - part(d, reach * 0.35, reach))
  if (d <= Math.abs(r - q) + 0.5 || wide < 0.03) return ''
  const over = d < r + q
  const a1 = over ? Math.acos(clamp((r * r + d * d - q * q) / (2 * r * d), -1, 1)) : 0
  const a2 = over ? Math.acos(clamp((q * q + d * d - r * r) / (2 * q * d), -1, 1)) : 0
  const to = Math.atan2(v - y, u - x)
  const m = Math.acos((r - q) / d)
  const h1 = a1 + (m - a1) * wide
  const h2 = Math.PI - a2 - (Math.PI - a2 - m) * wide
  const on = (cx, cy, c, a) => [cx + c * Math.cos(a), cy + c * Math.sin(a)]
  const [p, s, t, w] = [on(x, y, r, to + h1), on(u, v, q, to + h2), on(u, v, q, to - h2), on(x, y, r, to - h1)]
  const pull = Math.min(wide * 2.4, Math.hypot(p[0] - s[0], p[1] - s[1]) / (r + q)) * Math.min(1, (d * 2) / (r + q))
  const c = (from, len, a) => on(from[0], from[1], len * pull, a).map(f)
  const Q = Math.PI / 2
  return `M${p.map(f)}C${c(p, r, to + h1 - Q)} ${c(s, q, to + h2 + Q)} ${s.map(f)}L${t.map(f)}C${c(t, q, to - h2 - Q)} ${c(w, r, to - h1 + Q)} ${w.map(f)}Z`
}
// the wave they leave on the line, which runs on to its end. k: 0 to 1
export function wave(k, side) {
  const h = 8 * Math.sin(Math.PI * k)
  if (h < 0.15) return ''
  const x = -MID - 165 * k
  const w = 30 + 24 * k
  const y = side * (LINE - 12) // it begins and ends inside the line
  const top = side * (LINE - 1 + h)
  return `M${f(x - w)} ${f(y)}C${f(x - w * 0.45)} ${f(y)} ${f(x - w * 0.45)} ${f(top)} ${f(x)} ${f(top)}S${f(x + w * 0.45)} ${f(y)} ${f(x + w)} ${f(y)}Z`
}
// all of it as three paths that may lie over each other: the dot for writing, the drops, what holds them together.
// back: the line is on its way in, and the drops come out of the dot it leaves
export function outline(places, o, r = 0, k = 0, back = false) {
  const c = dropAt([-MID, 0], o)
  const dot = o > 0.32 ? round(c.x, c.y, c.r) : ''
  let drops = ''
  let held = neck([c.x, c.y, c.r], [0, 0, 22], 56)
  for (const place of Object.values(places)) {
    const d = dropAt(place, o, r)
    if (o > 0.32) drops += round(d.x, d.y, d.r)
    if (d.dip < 0.02) held += neck([d.x, d.y, d.r], [0, 0, 22], 56)
    else if (back) held += neck([d.x, d.y, d.r], [c.x, c.y, c.r], 54)
    else held += neck([d.x, d.y, d.r], [d.x - 5, d.side * 5, 21], 60) + wave(k, d.side)
  }
  return [dot, drops, held]
}

// how far it is open for a pointer at the distance d: a bud first, all of it once near enough
export const wanted = (d) => (d >= NEAR ? 0 : d <= OPEN ? 1 : 0.2 + 0.2 * (1 - (d - OPEN) / (NEAR - OPEN)))

const svg = (d) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const ICON = {
  look: svg('<path d="M1.6 8S4 3.6 8 3.6 14.4 8 14.4 8 12 12.4 8 12.4 1.6 8 1.6 8z"/><circle cx="8" cy="8" r="2"/>'),
  chat: svg('<path d="M4 3h8a2 2 0 0 1 2 2v4.2a2 2 0 0 1-2 2H7.5l-3 2.4v-2.4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M5 6h6M5 8.3h3.5"/>'),
  quick: svg('<path d="M10.9 1.9a3.8 3.8 0 0 0-3.6 5L2.6 11.6a1.4 1.4 0 0 0 2 2l4.7-4.7a3.8 3.8 0 0 0 5-3.6l-2.3.5-1.6-1.6z"/>'),
}
export const WRITE = ICON.chat // on the line too, until it has begun to run
const NAME = { look: 'Take a look', chat: 'Write', quick: 'Quick actions' }
export const wingHtml = () => `<div class="tu-wing"><svg class="tu-wskin" viewBox="-26 -26 52 52" aria-hidden="true"><g>${[2, 5, 9, 14, 20].map((w) => `<path stroke-width="${w}"/>`).join('')}</g><path/><path/><path/></svg>${Object.keys(NAME).map((k) => `<button type="button" class="tu-part" data-part="${k}"${k === 'look' ? ` title="${NAME[k]}" data-tip="up"` : ''} aria-label="${NAME[k]}">${ICON[k]}</button>`).join('')}</div>`

// box: its element. line: where the mark rests. place(): { x, y } as in magnet.js. rival(x, y): how far the other mark is. off(): no wing now. still(): no motion
// opened(): it opens all the way. press(part): chosen. over(part): pointed at for a moment ('' when left)
export function createWing({ box, line, place, rival = () => Infinity, off, still, press, over, opened }) {
  const soft = box.querySelector('g')
  const skins = box.querySelectorAll('.tu-wskin > path')
  const parts = Object.fromEntries([...box.querySelectorAll('.tu-part')].map((b) => [b.dataset.part, b]))
  const size = spring(235, 20, 0.01) // x: how far open
  const flow = spring(105, 19, 0.01) // x: how far the drops are in the line
  const wash = spring(46, 12, 0.01) // the wave on the line
  let to = 0
  let rolled = 0
  let sunk = false
  let places = spots(400, 800)
  let held = false // something of it is open beside it, or the keys are on it
  let lit = ''
  let body = [0, 0]
  let frame = 0
  let last = 0
  let near = 0 // the timer that opens it, so that a mouse on its way past does not
  let away = 0
  let dwell = 0
  let swift = 0 // when the mouse was last on its way somewhere
  const left = () => place().left ?? place().x > 0.5
  const way = () => (left() ? -1 : 1)

  function draw() {
    const w = way()
    const o = clamp(size.x, 0, 1.12)
    const r = clamp(flow.x, 0, 1)
    const seen = o > 0.004
    box.style.visibility = seen ? 'visible' : ''
    if (!seen) return
    box.style.transform = `translate(${body[0].toFixed(2)}px, ${body[1].toFixed(2)}px)`
    const k = clamp(wash.x, 0, 1)
    const shapes = outline(places, o, r, k, !rolled)
    shapes.forEach((d, i) => skins[i].setAttribute('d', d))
    // while it flows it has an edge of shade, or nothing of it is seen on white
    const flowing = part(r, 0.02, 0.2) * (1 - part(k, 0.8, 1))
    soft.style.opacity = flowing
    if (flowing) for (const p of soft.children) p.setAttribute('d', shapes[1] + shapes[2])
    soft.parentNode.style.transform = w < 0 ? 'scaleX(-1)' : ''
    for (const [k, b] of Object.entries(parts)) {
      const d = k === 'chat' ? { ...dropAt([-MID, 0], o), dip: rolled ? r : 0 } : dropAt(places[k], o, r)
      const c = part(o, 0.6, 0.95) * (1 - part(d.dip, 0.25, 0.7))
      b.style.opacity = c
      b.firstElementChild.style.opacity = 1 - part(d.dip, 0, 0.4)
      b.style.transform = `translate(${(w * d.x).toFixed(1)}px, ${d.y.toFixed(1)}px) scale(${(d.r / R).toFixed(3)})`
    }
  }
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    const more = [size.step(to, 0, dt), flow.step(sunk ? 1 : rolled, 0, dt), rolled ? wash.step(flow.x > 0.5 ? 1 : 0, 0, dt) : false].some(Boolean)
    if (size.x < 0) size.x = size.vx = 0
    // closed with the line, the drops stayed in it
    if (!to && size.x < 0.02 && !rolled) (flow.x = flow.vx = 0), (sunk = false)
    draw()
    frame = more ? requestAnimationFrame(tick) : 0
  }
  function run() {
    if (still()) {
      Object.assign(size, { x: to, vx: 0 })
      Object.assign(flow, { x: to ? rolled : 0, vx: 0 })
      wash.x = 0
      return draw()
    }
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  function open(v) {
    if (v === to) return
    if (v && !to && size.x < 0.01) {
      const r = line.getBoundingClientRect()
      places = spots(r.top + r.height / 2, innerHeight)
    }
    to = v
    if (v) sunk = false
    box.classList.toggle('on', v === 1)
    if (v === 1) opened()
    run()
  }
  function point(k) {
    clearTimeout(dwell)
    lit = k
    for (const [name, b] of Object.entries(parts)) b.classList.toggle('aimed', name === k)
    if (k !== 'look') dwell = setTimeout(settle, k === 'chat' ? 70 : k ? 130 : 190, k)
  }
  // a part answers once the mouse has come to rest on it: on the way to the eye one passes the middle
  const settle = (k) => {
    if (k && performance.now() - swift < 80) dwell = setTimeout(settle, 40, k)
    else over(k)
  }
  function shut() {
    clearTimeout(near)
    clearTimeout(away)
    clearTimeout(dwell)
    near = away = 0
    held = false
    if (lit) point('')
    clearTimeout(dwell)
    open(0)
  }
  const leave = (now) => {
    clearTimeout(near)
    near = 0
    if (!to || held || away) return
    if (now) return open(0)
    away = setTimeout(() => ((away = 0), held || open(0)), 220)
  }
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    if (Math.abs(e.movementX) + Math.abs(e.movementY) > 3) swift = performance.now()
    const at = place()
    // most of the page is far away: nothing is measured there
    const far = (v, long, share) => Math.abs(v - (long - 46 - share * (long - 92))) > NEAR + 130
    if (off() || e.buttons || far(e.clientX, innerWidth, at.x) || far(e.clientY, innerHeight, at.y)) return leave(false)
    const r = line.getBoundingClientRect()
    const x = e.clientX - (left() ? r.left + r.height / 2 : r.right - r.height / 2)
    const y = e.clientY - (r.top + r.height / 2)
    // two on one page: only the one that is nearer
    if (rival(e.clientX, e.clientY) < Math.hypot(x, y)) return leave(false)
    // open, it is measured from its own edge and holds on a little longer
    const want = to === 1 && Math.hypot(x, y) < MID + R + 40 ? 1 : wanted(Math.hypot(x, y))
    if (!want) return leave(false)
    clearTimeout(away)
    away = 0
    if (want < 1) {
      clearTimeout(near)
      near = 0
      return to === 1 ? undefined : open(want)
    }
    if (to === 1 || near) return
    if (!to) open(0.4)
    near = setTimeout(() => ((near = 0), off() || open(1)), 60)
  }, { passive: true })
  document.documentElement.addEventListener('pointerleave', () => leave(false))
  for (const [k, b] of Object.entries(parts)) {
    b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && point(k))
    b.addEventListener('pointerleave', () => point(''))
    b.addEventListener('click', () => {
      clearTimeout(dwell)
      if (flow.x < 0.5) press(k)
    })
  }
  // by keys: a part that has the focus opens it
  box.addEventListener('focusin', (e) => {
    if (!e.target.matches(':focus-visible') || off()) return
    held = true
    open(1)
    lit = ''
    point(e.target.dataset.part)
    clearTimeout(dwell)
  })
  box.addEventListener('focusout', () => {
    held = false
    point('')
    clearTimeout(dwell)
    leave(false)
  })
  return {
    shut,
    isOpen: () => to === 1,
    // the dot the line begins as and goes back to, or nothing: then it comes out of the mark
    begins: () => (to === 1 && size.x > 0.5 ? DOT : null),
    swift: () => performance.now() - swift < 80,
    hold(on) {
      held = on
      on ? open(1) : leave(false)
    },
    // the line runs out of it, or back into it
    roll(on) {
      if (rolled === Number(on)) return
      wash.x = wash.vx = 0
      if (!on && (away || !to)) {
        // the mouse has gone: it closes with the line, and the drops stay in it
        clearTimeout(away)
        away = 0
        sunk = true
        open(0)
      }
      rolled = Number(on)
      run()
    },
    // the mark leans, and the wing goes along
    follow(x, y) {
      body = [x, y]
      if (size.x > 0.004 && !frame) draw()
    },
    part: (k) => parts[k],
  }
}
