// Shapes drawn on the z-plane of Two planes, and where a function carries them. No DOM (vizui.js draws them and has
// the tools). Tests: test/shapes.test.mjs.
//
// A shape is a plain object that is never changed in place, only replaced (what is worked out about it is kept by it):
//   { k: 'circle', c, x, y, r }      centre and radius            c: the number of its colour
//   { k: 'rect', c, x, y, w, h }     lower left corner and sides
//   { k: 'line', c, x, y, u, v }     from x + iy to u + iv
//   { k: 'free', c, p: [x, y, x, y, …], shut }   a stroke drawn by hand; shut: its end meets its start

export const COLOURS = 3
export const MOST = 40
const MOST_POINTS = 700

const hyp = Math.hypot
const lerp = (a, b, t) => a + (b - a) * t
const corners = (s) => [[s.x, s.y], [s.x + s.w, s.y], [s.x + s.w, s.y + s.h], [s.x, s.y + s.h]]
export const closed = (s) => s.k === 'circle' || s.k === 'rect' || (s.k === 'free' && s.shut)
const count = (s) => s.p.length / 2 + (s.shut ? 1 : 0)

// the point of the outline at t, 0 to 1
export function at(s, t) {
  if (s.k === 'circle') return [s.x + s.r * Math.cos(2 * Math.PI * t), s.y + s.r * Math.sin(2 * Math.PI * t)]
  if (s.k === 'line') return [lerp(s.x, s.u, t), lerp(s.y, s.v, t)]
  const n = s.k === 'rect' ? 5 : count(s)
  const f = Math.min(t, 1) * (n - 1)
  const j = Math.min(n - 2, Math.floor(f))
  const pt = s.k === 'rect' ? (i) => corners(s)[i % 4] : (i) => { const m = i % (s.p.length / 2); return [s.p[2 * m], s.p[2 * m + 1]] }
  if (n < 2) return pt(0)
  const a = pt(j)
  const b = pt(j + 1)
  return [lerp(a[0], b[0], f - j), lerp(a[1], b[1], f - j)]
}

// where the outline is looked at first: every corner and every point drawn is among them
function places(s) {
  const n = s.k === 'circle' ? 240 : s.k === 'rect' ? 240 : s.k === 'line' ? 160 : (count(s) - 1) * Math.max(1, Math.ceil(200 / Math.max(1, count(s) - 1)))
  return Float64Array.from({ length: n + 1 }, (_, j) => j / n)
}

// The outline and its picture under fn, for a view of the w-plane: { n, x, y, u, v, cut }. Where the picture of two
// neighbours is far apart, the piece between them is looked at more closely, until it is short on screen. What stays
// apart however close one looks is a jump (a branch cut, a pole): cut[j] = 1 says that nothing joins j − 1 and j.
const LEVELS = 16
const POINTS = 9000
export function image(s, fn, view) {
  let t = places(s)
  const evaluate = (ts) => {
    const n = ts.length
    const o = { t: ts, x: new Float64Array(n), y: new Float64Array(n), u: new Float64Array(n), v: new Float64Array(n) }
    for (let j = 0; j < n; j++) [o.x[j], o.y[j]] = at(s, ts[j])
    fn.many(o.x, o.y, n, o.u, o.v)
    return o
  }
  const far = (o, j) => Math.max(0, hyp(o.u[j] - view.cx, o.v[j] - view.cy) - 2 * view.r)
  const good = (o, j) => Number.isFinite(o.u[j]) && Number.isFinite(o.v[j])
  // out of sight the pieces may be long
  const apart = (o, j) => {
    const a = good(o, j - 1)
    const b = good(o, j)
    if (!a || !b) return a !== b
    return hyp(o.u[j] - o.u[j - 1], o.v[j] - o.v[j - 1]) > 0.02 * view.r + 0.1 * Math.min(far(o, j - 1), far(o, j))
  }
  let o = evaluate(t)
  for (let level = 0; level < LEVELS; level++) {
    const bad = []
    for (let j = 1; j < o.t.length; j++) if (apart(o, j)) bad.push(j)
    if (!bad.length || o.t.length + bad.length > POINTS) break
    const more = evaluate(Float64Array.from(bad, (j) => (o.t[j - 1] + o.t[j]) / 2))
    const n = o.t.length + bad.length
    const next = { t: new Float64Array(n), x: new Float64Array(n), y: new Float64Array(n), u: new Float64Array(n), v: new Float64Array(n) }
    for (let j = 0, i = 0, b = 0; j < o.t.length; j++) {
      if (bad[b] === j) {
        for (const key in next) next[key][i] = more[key][b]
        b++
        i++
      }
      for (const key in next) next[key][i] = o[key][j]
      i++
    }
    o = next
  }
  const cut = new Uint8Array(o.t.length)
  for (let j = 1; j < cut.length; j++) cut[j] = apart(o, j) || !good(o, j) || !good(o, j - 1) ? 1 : 0
  return { n: o.t.length, x: o.x, y: o.y, u: o.u, v: o.v, cut }
}

export function inside(s, x, y) {
  if (s.k === 'circle') return hyp(x - s.x, y - s.y) <= s.r
  if (s.k === 'rect') return x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h
  if (!closed(s)) return false
  let on = false
  const n = s.p.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = s.p[2 * i + 1]
    const yj = s.p[2 * j + 1]
    if (yi > y !== yj > y && x < ((s.p[2 * j] - s.p[2 * i]) * (y - yi)) / (yj - yi) + s.p[2 * i]) on = !on
  }
  return on
}

// the point of the outline nearest to (x, y): { x, y, d }
export function nearest(s, x, y) {
  if (s.k === 'circle') {
    const d = hyp(x - s.x, y - s.y)
    const a = d > 0 ? [(x - s.x) / d, (y - s.y) / d] : [1, 0]
    return { x: s.x + s.r * a[0], y: s.y + s.r * a[1], d: Math.abs(d - s.r) }
  }
  const n = s.k === 'line' ? 2 : s.k === 'rect' ? 5 : count(s)
  let best = { x: 0, y: 0, d: Infinity }
  for (let j = 1; j < Math.max(2, n); j++) {
    const a = at(s, n < 2 ? 0 : (j - 1) / (n - 1))
    const b = at(s, n < 2 ? 0 : j / (n - 1))
    const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
    const q = l > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l)) : 0
    const px = lerp(a[0], b[0], q)
    const py = lerp(a[1], b[1], q)
    const d = hyp(x - px, y - py)
    if (d < best.d) best = { x: px, y: py, d }
  }
  return best
}

export function box(s) {
  if (s.k === 'circle') return [s.x - s.r, s.y - s.r, s.x + s.r, s.y + s.r]
  if (s.k === 'rect') return [s.x, s.y, s.x + s.w, s.y + s.h]
  const p = s.k === 'line' ? [s.x, s.y, s.u, s.v] : s.p
  let [a, b, c, d] = [Infinity, Infinity, -Infinity, -Infinity]
  for (let j = 0; j < p.length; j += 2) {
    a = Math.min(a, p[j])
    c = Math.max(c, p[j])
    b = Math.min(b, p[j + 1])
    d = Math.max(d, p[j + 1])
  }
  return [a, b, c, d]
}

// the places a shape is sized by
export function handles(s) {
  if (s.k === 'circle') return [[s.x + s.r, s.y]]
  if (s.k === 'rect') return corners(s)
  if (s.k === 'line') return [[s.x, s.y], [s.u, s.v]]
  return []
}

// What a press at (x, y) takes hold of: { i, grip } or null. grip: 'move', 'size' (the edge of a circle), or the number
// of a handle. tol: how near counts. Edges come before insides, and of insides the smallest.
export function hit(list, x, y, tol) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].k === 'circle') continue
    const h = handles(list[i]).findIndex((p) => hyp(p[0] - x, p[1] - y) <= 1.3 * tol)
    if (h >= 0) return { i, grip: h }
  }
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i]
    if (s.k === 'circle' && s.r < 2 * tol && inside(s, x, y)) continue // (a tiny one is moved, not sized)
    if (nearest(s, x, y).d <= tol) return { i, grip: s.k === 'circle' ? 'size' : 'move' }
  }
  const area = (s) => { const b = box(s); return (b[2] - b[0]) * (b[3] - b[1]) }
  let best = null
  for (let i = list.length - 1; i >= 0; i--) if (inside(list[i], x, y) && (!best || area(list[i]) < area(list[best.i]))) best = { i, grip: 'move' }
  return best
}

// ---- making and changing. snap: { g, tol }: a coordinate within tol of a line of the grid goes onto it
export const onto = (v, snap) => {
  if (!snap) return v
  const q = +(Math.round(v / snap.g) * snap.g).toPrecision(12)
  return Math.abs(q - v) <= snap.tol ? q : v
}
// a new shape pulled from a to b (already on the grid where they should be); even: a square
export function pulled(k, c, a, b, snap, even = false) {
  if (k === 'circle') return { k, c, x: a[0], y: a[1], r: onto(hyp(b[0] - a[0], b[1] - a[1]), snap) }
  if (k === 'line') return { k, c, x: a[0], y: a[1], u: b[0], v: b[1] }
  let w = b[0] - a[0]
  let h = b[1] - a[1]
  if (even) {
    const m = Math.max(Math.abs(w), Math.abs(h))
    w = w < 0 ? -m : m
    h = h < 0 ? -m : m
  }
  return { k: 'rect', c, x: Math.min(a[0], a[0] + w), y: Math.min(a[1], a[1] + h), w: Math.abs(w), h: Math.abs(h) }
}
// one put down with a press alone, with the point in its middle; G: the distance of the marks
export function placed(k, c, a, G) {
  if (k === 'circle') return { k, c, x: a[0], y: a[1], r: G / 2 }
  if (k === 'line') return { k, c, x: a[0] - G / 2, y: a[1], u: a[0] + G / 2, v: a[1] }
  return { k: 'rect', c, x: a[0] - G / 2, y: a[1] - G / 2, w: G, h: G }
}
export function moved(s, dx, dy, snap) {
  if (s.k === 'free') return { ...s, p: s.p.map((v, j) => v + (j % 2 ? dy : dx)) }
  const x = onto(s.x + dx, snap)
  const y = onto(s.y + dy, snap)
  return s.k === 'line' ? { ...s, x, y, u: s.u + x - s.x, v: s.v + y - s.y } : { ...s, x, y }
}
// a handle or the edge pulled to (x, y)
export function sized(s, grip, x, y, snap, even = false) {
  if (s.k === 'circle') return { ...s, r: onto(hyp(x - s.x, y - s.y), snap) }
  const b = [onto(x, snap), onto(y, snap)]
  if (s.k === 'line') return grip === 0 ? { ...s, x: b[0], y: b[1] } : { ...s, u: b[0], v: b[1] }
  return pulled('rect', s.c, corners(s)[(grip + 2) % 4], b, snap, even)
}
// larger or smaller about its middle
export function scaled(s, f) {
  const b = box(s)
  const mx = (b[0] + b[2]) / 2
  const my = (b[1] + b[3]) / 2
  if (s.k === 'circle') return { ...s, r: s.r * f }
  if (s.k === 'rect') return { ...s, x: mx + (s.x - mx) * f, y: my + (s.y - my) * f, w: s.w * f, h: s.h * f }
  if (s.k === 'line') return { ...s, x: mx + (s.x - mx) * f, y: my + (s.y - my) * f, u: mx + (s.u - mx) * f, v: my + (s.v - my) * f }
  return { ...s, p: s.p.map((v, j) => (j % 2 ? my + (v - my) * f : mx + (v - mx) * f)) }
}
// a stroke by hand, once the pen is up: its ends are joined when they nearly meet; null when it is only a dot
export function stroke(c, p, tol) {
  let long = 0
  for (let j = 2; j < p.length; j += 2) long += hyp(p[j] - p[j - 2], p[j + 1] - p[j - 1])
  if (p.length < 4 || long < tol / 2) return null
  let q = p
  while (q.length / 2 > MOST_POINTS) q = q.filter((_, j) => Math.floor(j / 2) % 2 === 0 || j >= q.length - 2)
  const gap = hyp(p[0] - p[p.length - 2], p[1] - p[p.length - 1])
  return { k: 'free', c, p: q, shut: gap <= tol && long > 4 * tol }
}

// what a shape is, in LaTeX ('' for a stroke). num(v), complex(x, y): how numbers are written
export function named(s, num, complex) {
  if (s.k === 'line') return `${complex(s.x, s.y)} \\to ${complex(s.u, s.v)}`
  if (s.k === 'rect') return `${num(s.x)} ≤ \\operatorname{Re} z ≤ ${num(s.x + s.w)}, \\; ${num(s.y)} ≤ \\operatorname{Im} z ≤ ${num(s.y + s.h)}`
  if (s.k !== 'circle') return ''
  const zero = (v) => num(v) === num(0) || num(v) === num(-0)
  if (zero(s.x) && zero(s.y)) return `|z| = ${num(s.r)}`
  if (zero(s.y)) return `|z ${s.x < 0 ? '+' : '-'} ${num(Math.abs(s.x))}| = ${num(s.r)}`
  return `|z - (${complex(s.x, s.y)})| = ${num(s.r)}`
}

// what was kept from another visit: only what is really a shape
export function clean(list) {
  if (!Array.isArray(list)) return []
  const fine = (v) => typeof v === 'number' && Number.isFinite(v)
  return list.slice(0, MOST).flatMap((s) => {
    if (!s || typeof s !== 'object') return []
    const c = Math.abs(Math.trunc(+s.c || 0)) % COLOURS
    if (s.k === 'free') {
      if (!Array.isArray(s.p) || s.p.length < 4 || s.p.length % 2 || s.p.length > 4 * MOST_POINTS || !s.p.every(fine)) return []
      return [{ k: 'free', c, p: s.p.slice(), shut: s.shut === true }]
    }
    const keys = s.k === 'circle' ? ['x', 'y', 'r'] : s.k === 'rect' ? ['x', 'y', 'w', 'h'] : s.k === 'line' ? ['x', 'y', 'u', 'v'] : null
    if (!keys || !keys.every((key) => fine(s[key]))) return []
    if (s.k === 'circle' && !(s.r > 0)) return []
    if (s.k === 'rect' && !(s.w > 0 && s.h > 0)) return []
    return [{ k: s.k, c, ...Object.fromEntries(keys.map((key) => [key, s[key]])) }]
  })
}
// for keeping: a stroke's points with as many digits as can be seen
export const packed = (list) => list.map((s) => (s.k === 'free' ? { ...s, p: s.p.map((v) => +v.toPrecision(7)) } : s))
