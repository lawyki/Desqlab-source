// The things of the 3D builder and what follows from them: solids, planes, lines, curves and surfaces in space, their
// sections, nets, images and measures. Shared by the builder (public/spaceui.js), the drawing (public/spacedraw.js) and,
// through public/figure.js, by the servers and the grader. No DOM.
//
// A scene is a list. Each thing names what it hangs on by id, and only things before it, so nothing can go in a circle.
// solve(scene) turns the list into shapes in x, y and z. A place is written as
//   [1, 2, 3]            numbers
//   'p1'                 a point of the scene
//   ['b1', 4]            a corner of a solid or a polygon
//   ['b1', 'e', 3, 0.5]  a place on an edge
// and a line or a plane also as ['b1', 'e', 3] (an edge), ['b1', 'f', 2] (a face), 'x', 'y', 'z', 'xy', 'yz' or 'xz'.

import { fnOf, MAX_FORMULA, texOf } from './spaceread.js'

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const unit = (a) => mul(a, 1 / (len(a) || 1))
export const mid = (a, b) => mul(add(a, b), 0.5)
export const lerp = (a, b, t) => add(a, mul(sub(b, a), t))
const same = (a, b, e = 1e-6) => len(sub(a, b)) < e
const TAU = Math.PI * 2
const ROUND = 96
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
// any direction square to n, level where there is one
const beside = (n) => (Math.hypot(n[0], n[1]) < 1e-6 ? [1, 0, 0] : unit([-n[1], n[0], 0]))

export const REACH = 5 // a surface is drawn over -5 … 5 in x and y
export const TALL = 6 // and this far up and down
export const MAX_THINGS = 60

// a number as it is written in a drawing: decimal comma, a real minus
export const num = (v, n = 4) => (Number.isFinite(v) ? String(Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(n))).replace('-', '−').replace('.', ',') : '?')
export const coords = (p) => `(${p.map((v) => num(v)).join('; ')})`
// 36π where a number is a plain part of π, else ''
export function inPi(v) {
  const k = v / Math.PI
  for (const q of [1, 2, 3, 4, 6]) {
    const p = Math.round(k * q)
    if (p && Math.abs(k * q - p) < 1e-9 * Math.max(1, Math.abs(p)) && Math.abs(p) < 1e5) return `${p === 1 ? '' : p}π${q === 1 ? '' : `/${q}`}`
  }
  return ''
}

// ---------------------------------------------------------------- solids
// Every solid is a base in its own plane, a height and perhaps a tip, set into space by a frame: where its middle stands,
// three directions and a scale. A mirrored or turned solid only gets another frame.
export const START = {
  box: { w: 4, d: 4, h: 3 },
  prism: { r: 2, h: 4, n: 6 },
  pyramid: { w: 4, d: 4, h: 4 },
  tetra: { a: 4 },
  cylinder: { r: 2, h: 4 },
  cone: { r: 2, h: 4 },
  sphere: { r: 2 },
}
export const SOLIDS = Object.keys(START)
export const KIND = { box: 'Box', prism: 'Prism', pyramid: 'Pyramid', tetra: 'Tetrahedron', cylinder: 'Cylinder', cone: 'Cone', sphere: 'Sphere' }
const FLOOR = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], k: 1 }
const regular = (n, r) => Array.from({ length: n }, (_, i) => [r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n)])
const out = (F, p) => add(F.o, add(add(mul(F.x, F.k * p[0]), mul(F.y, F.k * p[1])), mul(F.z, F.k * p[2])))
const into = (F, p) => {
  const q = sub(p, F.o)
  return [dot(q, F.x) / F.k, dot(q, F.y) / F.k, dot(q, F.z) / F.k]
}
const turned = (F, v) => [dot(v, F.x) / F.k, dot(v, F.y) / F.k, dot(v, F.z) / F.k]

const areaOf2 = (p) => p.reduce((s, a, i) => s + a[0] * p[(i + 1) % p.length][1] - a[1] * p[(i + 1) % p.length][0], 0) / 2
const bends = (p) => p.map((a, i) => {
  const [b, c] = [p[(i + 1) % p.length], p[(i + 2) % p.length]]
  return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
})
const inside2 = (l, x, y) => {
  let c = false
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c
  return c
}

// shape: { kind, base: [[x, y]], h, tip } | { round: 'cylinder' | 'cone', r, h } | { round: 'sphere', r }
function solidOf(shape, F) {
  const s = { t: 'solid', ...shape, F }
  if (s.round) return s
  s.convex = !bends(s.base).some((v) => v < -1e-9)
  const n = s.base.length
  const low = s.base.map((p) => [...p, 0])
  const local = s.tip ? [...low, [...s.tip, s.h]] : [...low, ...low.map((p) => [p[0], p[1], s.h])]
  s.local = local
  s.pts = local.map((p) => out(F, p))
  s.faces = [low.map((_, i) => n - 1 - i)]
  s.edges = []
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    s.faces.push(s.tip ? [i, j, n] : [i, j, n + j, n + i])
    s.edges.push([i, j], [i, s.tip ? n : n + i])
    if (!s.tip) s.edges.push([n + i, n + j])
  }
  if (!s.tip) s.faces.push(low.map((_, i) => n + i))
  // a mirrored solid would be inside out
  if (dot(cross(F.x, F.y), F.z) < 0) s.faces = s.faces.map((f) => [...f].reverse())
  s.walls = s.faces.map((f) => {
    const m = normalOf(f.map((i) => s.pts[i]))
    return [m, dot(m, s.pts[f[0]])]
  })
  return s
}
// the direction a flat face looks, also of one with a corner that points inwards
export function normalOf(p) {
  let v = [0, 0, 0]
  for (let i = 1; i + 1 < p.length; i++) v = add(v, cross(sub(p[i], p[0]), sub(p[i + 1], p[0])))
  return unit(v)
}
export function areaOf(p) {
  let v = [0, 0, 0]
  for (let i = 1; i + 1 < p.length; i++) v = add(v, cross(sub(p[i], p[0]), sub(p[i + 1], p[0])))
  return len(v) / 2
}
export const ring = (F, r, z = 0, n = ROUND) => Array.from({ length: n + 1 }, (_, i) => out(F, [r * Math.cos((TAU * i) / n), r * Math.sin((TAU * i) / n), z]))
export const middleOf = (s) => (s.round ? out(s.F, [0, 0, s.round === 'sphere' ? 0 : s.h / 2]) : mul(s.pts.reduce(add), 1 / s.pts.length))
// what a place on a solid can be: its corners, for a round one the middles of its base and its top
export const cornersOf = (s) => (!s.round ? s.pts : s.round === 'sphere' ? [s.F.o] : [s.F.o, out(s.F, [0, 0, s.h])])

export function volumeOf(s) {
  const k = s.F.k ** 3
  if (s.round === 'sphere') return (4 / 3) * Math.PI * s.r ** 3 * k
  return ((s.round ? Math.PI * s.r ** 2 : areaOf2(s.base)) * s.h * k) / (s.tip || s.round === 'cone' ? 3 : 1)
}
export function surfaceOf(s) {
  const k = s.F.k ** 2
  if (s.round === 'sphere') return 4 * Math.PI * s.r ** 2 * k
  if (s.round === 'cylinder') return TAU * s.r * (s.r + s.h) * k
  if (s.round === 'cone') return Math.PI * s.r * (s.r + Math.hypot(s.r, s.h)) * k
  return s.faces.reduce((a, f) => a + areaOf(f.map((i) => s.pts[i])), 0)
}

// where the ray p + t·v runs inside a solid: [first way in, last way out] or null
export function through(s, p, v) {
  if (!s.round && s.convex) {
    let [lo, hi] = [-Infinity, Infinity]
    for (const [n, d] of s.walls) {
      const [a, b] = [dot(n, v), d - dot(n, p)]
      if (Math.abs(a) < 1e-9) {
        if (b < -1e-7) return null
      } else if (a > 0) hi = Math.min(hi, b / a)
      else lo = Math.max(lo, b / a)
      if (lo >= hi) return null
    }
    return [lo, hi]
  }
  const [o, w] = [into(s.F, p), turned(s.F, v)]
  if (s.round === 'sphere') {
    const [a, b, c] = [dot(w, w), dot(o, w), dot(o, o) - s.r ** 2]
    const D = b * b - a * c
    return D <= 0 ? null : [(-b - Math.sqrt(D)) / a, (-b + Math.sqrt(D)) / a]
  }
  const cuts = []
  if (Math.abs(w[2]) > 1e-9) cuts.push(-o[2] / w[2], (s.h - o[2]) / w[2])
  if (s.round) {
    const k = s.round === 'cone' ? s.r / s.h : 0
    const A = w[0] ** 2 + w[1] ** 2 - (k * w[2]) ** 2
    const B = o[0] * w[0] + o[1] * w[1] + k * w[2] * (s.r - k * o[2])
    const C = o[0] ** 2 + o[1] ** 2 - (s.r - k * o[2]) ** 2
    if (Math.abs(A) > 1e-12) {
      const D = B * B - A * C
      if (D > 0) cuts.push((-B - Math.sqrt(D)) / A, (-B + Math.sqrt(D)) / A)
    } else if (Math.abs(B) > 1e-12) cuts.push(-C / (2 * B))
  } else
    for (const f of s.faces.slice(1, s.base.length + 1)) {
      const q = f.map((i) => s.local[i])
      const n = cross(sub(q[1], q[0]), sub(q[2], q[0]))
      const a = dot(n, w)
      if (Math.abs(a) > 1e-9) cuts.push(dot(n, sub(q[0], o)) / a)
    }
  cuts.sort((a, b) => a - b)
  let [from, to] = [null, null]
  for (let i = 0; i + 1 < cuts.length; i++) {
    if (cuts[i + 1] - cuts[i] < 1e-9 || !within(s, add(o, mul(w, (cuts[i] + cuts[i + 1]) / 2)))) continue
    if (from === null) from = cuts[i]
    to = cuts[i + 1]
  }
  return from === null ? null : [from, to]
}
// q in the solid's own numbers
function within(s, q) {
  if (s.round === 'sphere') return len(q) < s.r
  if (q[2] < 0 || q[2] > s.h) return false
  const k = 1 - q[2] / s.h
  if (s.round) return Math.hypot(q[0], q[1]) < (s.round === 'cone' ? s.r * k : s.r)
  return s.tip ? k > 1e-9 && inside2(s.base, s.tip[0] + (q[0] - s.tip[0]) / k, s.tip[1] + (q[1] - s.tip[1]) / k) : inside2(s.base, q[0], q[1])
}
// how far outside a solid a place is, about: below zero inside. For the curves where things meet.
function depth(s, p) {
  if (!s.round) return s.walls.reduce((m, [n, d]) => Math.max(m, dot(n, p) - d), -Infinity)
  const q = into(s.F, p)
  if (s.round === 'sphere') return (len(q) - s.r) * s.F.k
  const side = Math.hypot(q[0], q[1]) - (s.round === 'cone' ? s.r * (1 - q[2] / s.h) : s.r)
  return Math.max(s.round === 'cone' ? (side * s.h) / Math.hypot(s.r, s.h) : side, -q[2], q[2] - s.h) * s.F.k
}

// ---------------------------------------------------------------- the solid unfolded: t = 0 closed, 1 flat on its floor
const turnAbout = (p, a, k, ang) => {
  const [v, c, s] = [sub(p, a), Math.cos(ang), Math.sin(ang)]
  return add(a, add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c))))
}
export const hasNet = (s) => s.round !== 'sphere' && (s.round || s.convex)
// -> { faces, lines, soft }: soft when its faces are strips of a round wall
export function netOf(s, t) {
  if (!hasNet(s)) return null
  const N = s.round ? roundNet(s, t) : flatNet(s, t)
  const set = (l) => l.map((p) => out(s.F, p))
  return { ...N, faces: N.faces.map(set), lines: N.lines.map(set) }
}
function flatNet(s, t) {
  const n = s.base.length
  const low = s.local.slice(0, n)
  const faces = [[...low].reverse()]
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const f = s.tip ? [low[i], low[j], s.local[n]] : [low[i], low[j], s.local[n + j], s.local[n + i]]
    const k = unit(sub(f[1], f[0]))
    const away = cross(k, [0, 0, 1])
    const m = sub(s.tip ? f[2] : mid(f[2], f[3]), f[0])
    const up = unit(sub(m, mul(k, dot(m, k))))
    const lay = (p) => turnAbout(p, f[0], k, t * Math.acos(clamp(dot(up, away), -1, 1)))
    faces.push(f.map(lay))
    if (!s.tip && !i) {
      const top = s.local.slice(n)
      faces.push(top.map((p) => lay(turnAbout(p, top[0], unit(sub(top[1], top[0])), t * (Math.PI / 2)))))
    }
  }
  return { faces, lines: faces.map((f) => [...f, f[0]]) }
}
function roundNet(s, t) {
  const N = 48
  const { r, h } = s
  const [low, high, strip] = [[], [], []]
  const edge = [r, 0, 0] // the wall opens at the back and lies down from here
  const place = (c, u, n, a, b, d) => add(c, add(add(mul(u, a), [0, b, 0]), mul(n, d)))
  const bottom = regular(ROUND, r).map((p) => [...p, 0])
  const closed = [...bottom, bottom[0]]
  if (s.round === 'cylinder') {
    const a = (Math.PI / 2) * (1 - t)
    const [u, n] = [[Math.cos(a), 0, Math.sin(a)], [Math.sin(a), 0, -Math.cos(a)]]
    const k = (1 - t) / r
    for (let i = 0; i <= N; i++) {
      const q = r * Math.PI * ((2 * i) / N - 1)
      const [b, d] = k < 1e-6 ? [q, 0] : [Math.sin(k * q) / k, -(1 - Math.cos(k * q)) / k]
      low.push(place(edge, u, n, 0, b, d))
      high.push(place(edge, u, n, h, b, d))
    }
    for (let i = 0; i < N; i++) strip.push([low[i], low[i + 1], high[i + 1], high[i]])
    // the lid hangs on the middle of the upper edge, square to the wall until it is laid out
    const e = place(edge, u, n, h, 0, 0)
    const w = add(mul(u, Math.cos(a)), mul(n, -Math.sin(a)))
    const lid = regular(ROUND, r).map(([c, b]) => add(e, add(mul(w, r - c), [0, b, 0])))
    return { faces: [bottom, ...strip, lid], lines: [closed, low, high, [low[0], high[0]], [low[N], high[N]], [...lid, lid[0]]], soft: true }
  }
  const L = Math.hypot(r, h)
  const a = Math.atan2(h, -r) * (1 - t)
  const [u, n] = [[Math.cos(a), 0, Math.sin(a)], [Math.sin(a), 0, -Math.cos(a)]]
  const sin = r / L + (1 - r / L) * t
  const cos = Math.sqrt(Math.max(0, 1 - sin * sin))
  const apex = add(edge, mul(u, L))
  for (let i = 0; i <= N; i++) {
    const g = Math.PI * ((2 * i) / N - 1) * (r / L / sin)
    const p = [sin * Math.cos(g), sin * Math.sin(g), -cos]
    low.push(add(apex, mul(add(add(mul(u, -(p[0] * sin - p[2] * cos)), [0, p[1], 0]), mul(n, p[0] * cos + p[2] * sin)), L)))
  }
  for (let i = 0; i < N; i++) strip.push([low[i], low[i + 1], apex])
  return { faces: [bottom, ...strip], lines: [closed, low, [low[0], apex], [low[N], apex]], soft: true }
}

// ---------------------------------------------------------------- planes
// { t: 'plane', n, d, e: [a, b, c, d] tidied, about: the places it is drawn round }
function planeFrom(n, d, about = []) {
  const L = len(n)
  return L < 1e-9 ? null : { t: 'plane', n: mul(n, 1 / L), d: d / L, e: tidy([...n, d]), about }
}
// 6x + 4y − 2z = 8 reads better as 3x + 2y − z = 4
function tidy(e) {
  const big = Math.max(...e.slice(0, 3).map(Math.abs))
  let q = e.map((v) => v / big)
  for (let k = 1; k <= 60; k++)
    if (q.every((v) => Math.abs(v * k - Math.round(v * k)) < 1e-6)) {
      q = q.map((v) => Math.round(v * k))
      break
    }
  return q.find((v) => Math.abs(v) > 1e-9) < 0 ? q.map((v) => -v || 0) : q.map((v) => v || 0)
}
export function planeText(e) {
  let s = ''
  // z = 1,5 and not 2z = 3
  const alone = e.slice(0, 3).filter((v) => Math.abs(v) > 1e-9)
  if (alone.length === 1) e = e.map((v) => v / alone[0] || 0)
  for (const [i, l] of ['x', 'y', 'z'].entries()) {
    if (Math.abs(e[i]) < 1e-9) continue
    const a = num(Math.abs(e[i]))
    s += (s ? (e[i] < 0 ? ' − ' : ' + ') : e[i] < 0 ? '−' : '') + (a === '1' ? '' : a) + l
  }
  return `${s} = ${num(e[3])}`
}
// the piece of a plane that is drawn: round what it belongs to, one side level
export function sheetOf(P) {
  const { n, d } = P
  const u = beside(n)
  const w = cross(n, u)
  let about = P.about.map((p) => sub(p, mul(n, dot(p, n) - d)))
  if (!about.length) {
    about = [mul(n, d)]
    for (let i = 0; i < 3; i++) if (Math.abs(n[i]) > 1e-9 && Math.abs(d / n[i]) <= 9) about.push([0, 1, 2].map((k) => (k === i ? d / n[i] : 0)))
  }
  const span = (l) => {
    const [a, b] = [Math.min(...l), Math.max(...l)]
    const more = Math.max(0.9, 2.5 - (b - a) / 2)
    return [a - more, b + more]
  }
  const [a, b] = span(about.map((p) => dot(p, u)))
  const [c, e] = span(about.map((p) => dot(p, w)))
  const at = (i, j) => add(mul(n, d), add(mul(u, i), mul(w, j)))
  return { pts: [at(a, c), at(b, c), at(b, e), at(a, e)], centre: at((a + b) / 2, (c + e) / 2) }
}
const footOn = (P, p) => sub(p, mul(P.n, dot(p, P.n) - P.d))

// ---------------------------------------------------------------- sections: { t: 'path', runs, closed, name, area }
const POLYGONS = ['', '', '', 'Triangle', 'Quadrilateral', 'Pentagon', 'Hexagon', 'Heptagon', 'Octagon']
export function polygonName(p) {
  if (p.length !== 4) return POLYGONS[p.length] || 'Polygon'
  const v = p.map((q, i) => sub(p[(i + 1) % 4], q))
  const par = (a, b) => len(cross(a, b)) < 1e-6 * len(a) * len(b) + 1e-9
  const [a, b] = [par(v[0], v[2]), par(v[1], v[3])]
  if (!a || !b) return a || b ? 'Trapezium' : 'Quadrilateral'
  const [square, even] = [Math.abs(dot(v[0], v[1])) < 1e-6, Math.abs(len(v[0]) - len(v[1])) < 1e-6]
  return square ? (even ? 'Square' : 'Rectangle') : even ? 'Rhombus' : 'Parallelogram'
}
const loop = (pts, more) => ({ t: 'path', runs: [[...pts, pts[0]]], closed: true, ...more })
function circleAt(c, n, r, more) {
  const u = beside(n)
  const F = { o: c, x: u, y: cross(n, u), z: n, k: 1 }
  return { t: 'path', runs: [ring(F, r)], closed: true, name: 'Circle', centre: c, n, r, area: Math.PI * r * r, length: TAU * r, ...more }
}
export function sectionOf(s, P) {
  const { n, d } = P
  if (s.round === 'sphere') {
    const h = d - dot(s.F.o, n)
    const R = s.r * s.F.k
    return Math.abs(h) >= R - 1e-9 ? null : circleAt(add(s.F.o, mul(n, h)), n, Math.sqrt(R * R - h * h))
  }
  if (!s.round && !s.convex) return bentSection(s, P)
  const hit = []
  const put = (p) => hit.some((q) => same(p, q)) || hit.push(p)
  const side = (a, b) => {
    const [p, q] = [dot(a, n) - d, dot(b, n) - d]
    if (Math.abs(p) < 1e-9) put(a)
    if (Math.abs(q) < 1e-9) put(b)
    if (p * q < -1e-18) put(lerp(a, b, p / (p - q)))
  }
  if (!s.round) {
    for (const [a, b] of s.edges) side(s.pts[a], s.pts[b])
    if (hit.length < 3) return null
    const pts = around(hit, n)
    return loop(pts, { name: polygonName(pts), corners: pts, area: areaOf(pts), n })
  }
  return roundSection(s, P)
}
const around = (hit, n) => {
  const c = mul(hit.reduce(add), 1 / hit.length)
  const u = unit(sub(hit[0], c))
  const w = cross(n, u)
  return hit.map((p) => [Math.atan2(dot(sub(p, c), w), dot(sub(p, c), u)), p]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
}
// a cylinder or a cone: along each line of its wall, and along the straight ends
function roundSection(s, P) {
  const n = turned({ ...s.F, k: 1 }, P.n) // the plane in the solid's own numbers
  const d = (P.d - dot(P.n, s.F.o)) / s.F.k
  const { r, h } = s
  const cone = s.round === 'cone'
  if (Math.abs(n[2]) > 1 - 1e-9) {
    const z = d / n[2]
    const R = cone ? r * (1 - z / h) : r
    return z < -1e-9 || z > h + 1e-9 || R < 1e-9 ? null : circleAt(out(s.F, [0, 0, z]), P.n, R * s.F.k)
  }
  const at = (N) => {
    const hit = []
    const put = (p) => hit.some((q) => same(p, q)) || hit.push(p)
    for (const [x, y] of regular(N, r)) {
      const [a, b] = [[x, y, 0], cone ? [0, 0, h] : [x, y, h]]
      const [p, q] = [dot(a, n) - d, dot(b, n) - d]
      if (p * q <= 0 && p !== q) hit.push(lerp(a, b, p / (p - q)))
    }
    // the chords of the flat ends
    const flat = Math.hypot(n[0], n[1])
    let ends = 0
    for (const z of cone ? [0] : [0, h]) {
      const c = (d - n[2] * z) / flat
      if (Math.abs(c) >= r) continue
      ends++
      const [ux, uy, e] = [n[0] / flat, n[1] / flat, Math.sqrt(r * r - c * c)]
      put([ux * c - uy * e, uy * c + ux * e, z])
      put([ux * c + uy * e, uy * c - ux * e, z])
    }
    return [hit, ends]
  }
  const [hit, ends] = at(ROUND)
  if (hit.length < 3) return null
  const pts = around(hit, n).map((p) => out(s.F, p))
  // how steep the plane is beside the wall of a cone says which conic it is
  const lean = Math.hypot(n[0], n[1]) * r - Math.abs(n[2]) * h
  const tip = cone && Math.abs(dot([0, 0, h], n) - d) < 1e-9
  const conic = !cone ? (Math.abs(n[2]) < 1e-9 ? 'Rectangle' : 'Ellipse') : tip ? 'Triangle' : Math.abs(lean) < 1e-9 * h ? 'Parabola' : lean < 0 ? 'Ellipse' : 'Hyperbola'
  const name = conic === 'Ellipse' && ends ? 'Part of an ellipse' : conic === 'Parabola' || conic === 'Hyperbola' ? `Piece of a ${conic.toLowerCase()}` : conic
  return loop(pts, { name, n: P.n, area: areaOf(around(at(720)[0], n)) * s.F.k ** 2 })
}
// a prism whose base has a corner that points inwards can fall into several pieces
function bentSection(s, { n, d }) {
  const segs = []
  for (const [k, f] of s.faces.entries()) {
    const across = cross(n, s.walls[k][0])
    if (len(across) < 1e-9) continue
    const q = f.map((i) => s.pts[i])
    const hits = []
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length]
      const [u, v] = [dot(a, n) - d, dot(b, n) - d]
      if (u > 0 !== v > 0) hits.push(lerp(a, b, u / (u - v)))
    })
    hits.sort((a, b) => dot(a, across) - dot(b, across))
    for (let i = 0; i + 1 < hits.length; i += 2) segs.push([hits[i], hits[i + 1]])
  }
  const runs = joined(segs).filter((r) => r.length > 3)
  if (!runs.length) return null
  const polys = runs.map((r) => r.slice(0, -1).filter((p, i, l) => len(cross(sub(p, l.at(i - 1)), sub(l[(i + 1) % l.length], p))) > 1e-9))
  return { t: 'path', runs: polys.map((p) => [...p, p[0]]), closed: true, n, corners: polys.flat(), name: polys.length > 1 ? `${polys.length} pieces` : polygonName(polys[0]), area: polys.reduce((a, p) => a + areaOf(p), 0) }
}
// short pieces put end to end
function joined(segs) {
  const key = (p) => p.map((v) => Math.round(v * 1e5)).join()
  const ends = new Map()
  const left = new Set(segs)
  for (const s of segs) for (const p of s) ends.set(key(p), [...(ends.get(key(p)) || []), s])
  const runs = []
  const grow = (run) => {
    for (;;) {
      const next = ends.get(key(run.at(-1)))?.find((s) => left.has(s))
      if (!next) return run
      left.delete(next)
      run.push(key(next[0]) === key(run.at(-1)) ? next[1] : next[0])
    }
  }
  for (const s of segs) {
    if (!left.delete(s)) continue
    const run = grow([...s])
    runs.push(key(run[0]) === key(run.at(-1)) ? run : grow(run.reverse()))
  }
  return runs
}

// ---------------------------------------------------------------- surfaces: a mesh of four-cornered pieces
// { t: 'mesh', pts, quads, at(p): 0 on it, box, lines }. A mesh is worked out once for a formula and a fineness.
const meshes = new Map()
const remember = (key, make) => {
  if (!meshes.has(key)) {
    if (meshes.size > 40) meshes.clear()
    meshes.set(key, make())
  }
  return meshes.get(key)
}
// the direction in which g grows fastest
const slopeOf = (g, p, h = 1e-4) => [0, 1, 2].map((k) => {
  const e = [0, 1, 2].map((i) => (i === k ? h : 0))
  return (g(add(p, e)) - g(sub(p, e))) / (2 * h)
})
const BOX = [[-REACH, REACH], [-REACH, REACH], [-TALL, TALL]]
function sheetMesh(at, nu, nv, keep = () => true) {
  const pts = []
  const quads = []
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pts.push(at(i / nu, j / nv))
  const good = pts.map((p) => p.every(Number.isFinite) && keep(p))
  const k = (i, j) => i * (nv + 1) + j
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      const q = [k(i, j), k(i + 1, j), k(i + 1, j + 1), k(i, j + 1)]
      if (q.every((v) => good[v])) quads.push(q)
    }
  return { pts, quads, k }
}
export function meshOf(M, N) {
  return remember(`${M.key}|${N}`, () => {
    const m = M.make(N)
    m.mid = m.quads.map((q) => mul(q.reduce((a, i) => add(a, m.pts[i]), [0, 0, 0]), 1 / q.length))
    m.n = m.quads.map((q, i) => (m.smooth && unit(slopeOf(M.at, m.mid[i]))) || normalOf(q.map((k) => m.pts[k])))
    return m
  })
}
// z = f(x, y), cut level at the top and the bottom
function heightMesh(f, N) {
  const m = sheetMesh((u, v) => {
    const [x, y] = [REACH * (2 * u - 1), REACH * (2 * v - 1)]
    return [x, y, f(x, y)]
  }, N, N, (p) => Math.abs(p[2]) < 1e4)
  const lines = []
  const step = Math.max(1, Math.round(N / 10))
  for (let i = 0; i <= N; i += step) for (const way of [(j) => m.k(i, j), (j) => m.k(j, i)]) lines.push(...inBox(Array.from({ length: N + 1 }, (_, j) => m.pts[way(j)])))
  // a piece that goes over the edge ends on it
  const quads = []
  for (const q of m.quads) {
    if (q.every((i) => Math.abs(m.pts[i][2]) <= TALL)) {
      quads.push(q)
      continue
    }
    addCut(m.pts, quads, q, [2])
  }
  return { pts: m.pts, quads, lines }
}
// a piece that goes over the edge of the box ends on it. axes: the ones it is cut along
function addCut(pts, quads, q, axes) {
  let p = q.map((i) => pts[i])
  for (const k of axes) for (const s of [1, -1]) p = p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length]
    const [u, v] = [BOX[k][1] - a[k] * s, BOX[k][1] - b[k] * s]
    return [...(u >= 0 ? [a] : []), ...(u * v < 0 ? [lerp(a, b, u / (u - v))] : [])]
  })
  if (p.length < 3) return
  const from = pts.push(...p) - p.length
  quads.push(p.map((_, i) => from + i))
}
function inBox(l) {
  const runs = [[]]
  for (const p of l) Number.isFinite(p[2]) && Math.abs(p[2]) <= TALL ? runs.at(-1).push(p) : runs.at(-1).length && runs.push([])
  return runs.filter((r) => r.length > 1)
}
// any equation in x, y and z: one corner in each cell that the surface goes through, joined across the cells' edges
function anyMesh(g, N) {
  // two cells more than the box, so the edge is cut and not ragged
  const step = BOX.map(([a, b]) => (b - a) / (N - 2))
  const at = (i, j, k) => [BOX[0][0] + (i - 1) * step[0], BOX[1][0] + (j - 1) * step[1], BOX[2][0] + (k - 1) * step[2]]
  const L = N + 1
  const v = new Float64Array(L ** 3)
  for (let i = 0, c = 0; i < L; i++) for (let j = 0; j < L; j++) for (let k = 0; k < L; k++, c++) v[c] = g(...at(i, j, k)) || 0
  const id = (i, j, k) => (i * L + j) * L + k
  const pts = []
  const cell = new Map()
  const EDGES = []
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) EDGES.push([a, a | b])
  const cornerOf = (i, j, k, c) => [i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1)]
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++) {
        let [sum, n] = [[0, 0, 0], 0]
        for (const [a, b] of EDGES) {
          const [p, q] = [cornerOf(i, j, k, a), cornerOf(i, j, k, b)]
          const [r, s] = [v[id(...p)], v[id(...q)]]
          if (r > 0 === s > 0 || !Number.isFinite(r + s)) continue
          sum = add(sum, lerp(at(...p), at(...q), r / (r - s)))
          n++
        }
        if (n) cell.set(id(i, j, k), pts.push(mul(sum, 1 / n)) - 1)
      }
  const quads = []
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++)
      for (let k = 0; k < N; k++) {
        const s = v[id(i, j, k)] > 0
        if (j && k && s !== v[id(i + 1, j, k)] > 0) quads.push([id(i, j, k), id(i, j - 1, k), id(i, j - 1, k - 1), id(i, j, k - 1)])
        if (i && k && s !== v[id(i, j + 1, k)] > 0) quads.push([id(i, j, k), id(i - 1, j, k), id(i - 1, j, k - 1), id(i, j, k - 1)])
        if (i && j && s !== v[id(i, j, k + 1)] > 0) quads.push([id(i, j, k), id(i - 1, j, k), id(i - 1, j - 1, k), id(i, j - 1, k)])
      }
  const lines = [-4, -2, 0, 2, 4].flatMap((z) => joined(levelOf((x, y) => g(x, y, z), 40)).map((r) => r.map(([x, y]) => [x, y, z])))
  const cut = []
  for (const q of quads.map((l) => l.map((c) => cell.get(c)))) {
    if (q.includes(undefined)) continue
    if (q.every((i) => pts[i].every((v, k) => Math.abs(v) <= BOX[k][1]))) cut.push(q)
    else addCut(pts, cut, q, [0, 1, 2])
  }
  return { pts, quads: cut, lines, smooth: true }
}
// where g(x, y) = 0, as short pieces
function levelOf(g, N) {
  const st = (2 * REACH) / N
  const v = Array.from({ length: N + 1 }, (_, i) => Array.from({ length: N + 1 }, (_, j) => g(-REACH + i * st, -REACH + j * st)))
  const segs = []
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]
      const hit = []
      for (let k = 0; k < 4; k++) {
        const [a, b] = [q[k], q[(k + 1) % 4]]
        const [p, r] = [v[a[0]][a[1]], v[b[0]][b[1]]]
        if (p < 0 === r < 0 || !Number.isFinite(p + r)) continue
        // always worked out from the same end, so the next cell gets the very same place
        const [c, e, s] = a[0] + a[1] < b[0] + b[1] ? [a, b, p / (p - r)] : [b, a, r / (r - p)]
        hit.push([-REACH + (c[0] + (e[0] - c[0]) * s) * st, -REACH + (c[1] + (e[1] - c[1]) * s) * st, 0])
      }
      for (let k = 0; k + 1 < hit.length; k += 2) segs.push([hit[k], hit[k + 1]])
    }
  return segs
}
function surfaceFrom(it) {
  if (it.f) {
    const f = fnOf(it.f, 'xyz')
    return f && { t: 'mesh', key: `f|${it.f}`, f, at: (p) => p[2] - f(p[0], p[1]), box: BOX, make: (N) => heightMesh(f, N) }
  }
  const [l, r] = String(it.eq).split('=').map((q) => fnOf(q))
  if (!l || !r) return null
  const g = (x, y, z) => l(x, y, z) - r(x, y, z)
  return { t: 'mesh', key: `e|${it.eq}`, at: (p) => g(...p), box: BOX, make: (N) => anyMesh(g, N > 40 ? 40 : Math.min(N, 24)) }
}
// the curve y = f(x) turned round the x or the y axis, a: how much of the whole turn
function turnedFrom({ f: src, axis = 'x', from, to, a = 1 }) {
  const f = fnOf(src, 'x')
  if (!f || !(to > from)) return null
  const whole = a > 0.999
  const x = axis === 'x'
  const put = (u, g) => (x ? [u, f(u) * Math.cos(g), f(u) * Math.sin(g)] : [u * Math.cos(g), f(u), u * Math.sin(g)])
  const big = Math.min(40, Math.max(...Array.from({ length: 41 }, (_, i) => Math.abs(f(from + ((to - from) * i) / 40)) || 0), 0.1))
  const far = Math.max(Math.abs(from), Math.abs(to))
  const at = (p) => {
    if (x) return p[0] < from || p[0] > to ? NaN : Math.hypot(p[1], p[2]) - Math.abs(f(p[0]))
    const r = Math.hypot(p[0], p[2])
    return r < Math.max(0, from) || r > far ? NaN : p[1] - f(r)
  }
  // is a place on the part that has been turned so far?
  const on = (p) => whole || ((Math.atan2(p[2], x ? p[1] : p[0]) + (x && f(p[0]) < 0 ? Math.PI : 0) + 2 * TAU) % TAU) <= TAU * a
  const profile = Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60)
  const lines = [profile.map((u) => put(u, 0))]
  if (!whole) lines.push(profile.map((u) => put(u, TAU * a)))
  for (const u of [from, to]) lines.push(Array.from({ length: 73 }, (_, i) => put(u, (TAU * a * i) / 72)))
  return {
    t: 'mesh', key: `t|${src}|${axis}|${from}|${to}|${a.toFixed(3)}`, at, on, box: x ? [[from, to], [-big, big], [-big, big]] : [[-far, far], [-big, big], [-far, far]],
    turned: true, whole, axis, edges: lines.map((l) => l.filter((p) => p.every(Number.isFinite))).filter((l) => l.length > 1),
    volume: whole && x ? Math.PI * area1((u) => f(u) ** 2, from, to) : null,
    make: (N) => ({ ...sheetMesh((u, v) => put(from + (to - from) * u, TAU * a * v), Math.max(8, Math.round(N * 0.7)), Math.max(4, Math.ceil(N * 1.2 * a)), (p) => len(p) < 60), lines: [] }),
  }
}
// Simpson's rule
function area1(f, a, b, n = 400) {
  let s = f(a) + f(b)
  for (let i = 1; i < n; i++) s += f(a + ((b - a) * i) / n) * (i % 2 ? 4 : 2)
  return (s * (b - a)) / n / 3
}

// ---------------------------------------------------------------- where two things meet
const triangles = (pts, quads) => quads.flatMap((q) => q.slice(2).map((c, i) => [pts[q[0]], pts[q[i + 1]], pts[c]]))
// a solid's skin in small pieces
function skinOf(s, N = 26) {
  const F = s.F
  const grid = (at, nu, nv) => {
    const m = sheetMesh(at, nu, nv)
    return triangles(m.pts, m.quads)
  }
  if (!s.round) return s.faces.flatMap((f) => {
    const p = f.map((i) => s.pts[i])
    return p.slice(2).flatMap((c, i) => grid((u, v) => add(p[0], add(mul(sub(p[i + 1], p[0]), u * (1 - v)), mul(sub(c, p[0]), u * v))), N, N))
  })
  if (s.round === 'sphere') return grid((u, v) => out(F, [s.r * Math.sin(Math.PI * u) * Math.cos(TAU * v), s.r * Math.sin(Math.PI * u) * Math.sin(TAU * v), s.r * Math.cos(Math.PI * u)]), 40, 80)
  const wall = grid((u, v) => out(F, [s.r * (s.round === 'cone' ? 1 - u : 1) * Math.cos(TAU * v), s.r * (s.round === 'cone' ? 1 - u : 1) * Math.sin(TAU * v), s.h * u]), 32, 80)
  const end = (z) => grid((u, v) => out(F, [s.r * u * Math.cos(TAU * v), s.r * u * Math.sin(TAU * v), z]), 20, 80)
  return [...wall, ...end(0), ...(s.round === 'cone' ? [] : end(s.h))]
}
function zeroOn(tri, g) {
  const segs = []
  for (const t of tri) {
    const v = t.map(g)
    if (!v.every(Number.isFinite)) continue
    const hit = []
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3
      if (v[i] > 0 === v[j] > 0) continue
      const flip = t[i][0] - t[j][0] || t[i][1] - t[j][1] || t[i][2] - t[j][2]
      hit.push(flip < 0 ? lerp(t[i], t[j], v[i] / (v[i] - v[j])) : lerp(t[j], t[i], v[j] / (v[j] - v[i])))
    }
    if (hit.length === 2 && !same(...hit, 1e-9)) segs.push(hit)
  }
  return segs
}
// two solids with flat faces: exactly, face by face
function flatMeet(a, b) {
  const segs = []
  const clip = (s, k, p, v, span) => {
    const f = s.faces[k].map((i) => s.pts[i])
    f.forEach((q, i) => {
      const n = cross(sub(f[(i + 1) % f.length], q), s.walls[k][0]) // looks out of the face
      const [x, y] = [dot(n, v), dot(n, sub(q, p))]
      if (Math.abs(x) < 1e-12) y < -1e-9 && (span[1] = -Infinity)
      else if (x > 0) span[1] = Math.min(span[1], y / x)
      else span[0] = Math.max(span[0], y / x)
    })
  }
  for (const [i, [n, d]] of a.walls.entries())
    for (const [j, [m, e]] of b.walls.entries()) {
      const l = crossing({ n, d }, { n: m, d: e })
      if (!l) continue
      const span = [-Infinity, Infinity]
      clip(a, i, l.p, l.v, span)
      clip(b, j, l.p, l.v, span)
      if (span[1] - span[0] > 1e-9) segs.push(span.map((t) => add(l.p, mul(l.v, t))))
    }
  return segs
}
const crossing = (A, B) => {
  const v = cross(A.n, B.n)
  const q = dot(v, v)
  return q < 1e-12 ? null : { p: mul(add(mul(cross(B.n, v), A.d), mul(cross(v, A.n), B.d)), 1 / q), v: unit(v) }
}
const curves = new Map()
function meetOf(a, b, key) {
  if (a.t === 'solid' && b.t === 'solid' && a.round === 'sphere' && b.round === 'sphere') {
    const [v, R, r] = [sub(b.F.o, a.F.o), a.r * a.F.k, b.r * b.F.k]
    const D = len(v)
    const x = (D * D + R * R - r * r) / (2 * D)
    return D && Math.abs(x) < R ? circleAt(add(a.F.o, mul(unit(v), x)), unit(v), Math.sqrt(R * R - x * x)) : null
  }
  if (curves.has(key)) return curves.get(key)
  const g = (s) => (s.t === 'mesh' ? s.at : (p) => depth(s, p))
  const skin = (s) => {
    if (s.t === 'solid') return skinOf(s)
    const m = meshOf(s, 60)
    return triangles(m.pts, m.quads)
  }
  const first = b.t === 'mesh' && a.t !== 'mesh' ? b : a
  const runs = joined(a.t === 'solid' && b.t === 'solid' && !a.round && !b.round ? flatMeet(a, b) : zeroOn(skin(first), g(first === a ? b : a)))
  const m = runs.length ? { t: 'path', runs, name: 'Curve' } : null
  if (curves.size > 40) curves.clear()
  curves.set(key, m)
  return m
}
export const canMeet = (a, b) => [a, b].every((s) => s.t === 'mesh' || (s.t === 'solid' && (s.round || s.convex)))
// the places where a line goes through a thing, in its own order
export function piercings(l, s) {
  const v = sub(l.b, l.a)
  const on = (t) => (l.kind === 'line' || t > -1e-9) && (l.kind === 'line' || l.kind === 'ray' || t < 1 + 1e-9)
  let ts = []
  if (s.t === 'plane') {
    const k = dot(s.n, v)
    if (Math.abs(k) > 1e-9 * len(v)) ts = [(s.d - dot(s.n, l.a)) / k]
  }
  if (s.t === 'solid') ts = through(s, l.a, v) || []
  if (s.t === 'line') {
    const c = closest(l, s, true)
    if (c && same(c[0], c[1], 1e-6)) return [c[0]]
  }
  if (s.t === 'mesh') {
    const [N, R] = [240, 24 / len(v)]
    const at = (t) => s.at(add(l.a, mul(v, t)))
    let was = at(-R)
    for (let i = 1; i <= N && ts.length < 6; i++) {
      const [lo, hi] = [R * ((2 * (i - 1)) / N - 1), R * ((2 * i) / N - 1)]
      const now = at(hi)
      if (was <= 0 !== now <= 0 && Number.isFinite(was + now)) {
        let [a, b] = [lo, hi]
        for (let k = 0; k < 40; k++) at((a + b) / 2) <= 0 === was <= 0 ? (a = (a + b) / 2) : (b = (a + b) / 2)
        ts.push((a + b) / 2)
      }
      was = now
    }
  }
  return ts.filter(on).map((t) => add(l.a, mul(v, t)))
}

// ---------------------------------------------------------------- distances and angles
// the two places where a pair comes closest. ends: a segment counts only as far as it is drawn
function closest(a, b, ends = false) {
  if (a.t === 'point') {
    if (b.t === 'point') return [a.p, b.p]
    if (b.t === 'plane') return [a.p, footOn(b, a.p)]
    const v = sub(b.b, b.a)
    return [a.p, add(b.a, mul(v, dot(sub(a.p, b.a), v) / dot(v, v)))]
  }
  if (b.t === 'point') return closest(b, a).reverse()
  if (a.t === 'plane') {
    if (b.t === 'line') return closest(b, a).reverse()
    return len(cross(a.n, b.n)) < 1e-7 ? [mul(a.n, a.d), footOn(b, mul(a.n, a.d))] : null
  }
  if (b.t === 'plane') return Math.abs(dot(unit(sub(a.b, a.a)), b.n)) < 1e-7 ? [mid(a.a, a.b), footOn(b, mid(a.a, a.b))] : null
  const [u, v, w] = [sub(a.b, a.a), sub(b.b, b.a), sub(a.a, b.a)]
  const [uu, uv, vv, uw, vw] = [dot(u, u), dot(u, v), dot(v, v), dot(u, w), dot(v, w)]
  const D = uu * vv - uv * uv
  if (D < 1e-10 * uu * vv) return ends ? null : [a.a, add(b.a, mul(v, vw / vv))]
  const [s, t] = [(uv * vw - vv * uw) / D, (uu * vw - uv * uw) / D]
  const on = (l, k) => l.kind === 'line' || (k > -1e-9 && (l.kind === 'ray' || k < 1 + 1e-9))
  return ends && (!on(a, s) || !on(b, t)) ? null : [add(a.a, mul(u, s)), add(b.a, mul(v, t))]
}
// between two lines, two planes, or a line and a plane: { v, a, b, deg }, the smaller angle, drawn from v towards a and b
function angleBetween(a, b) {
  const way = (l) => unit(sub(l.b, l.a))
  const near = (u, v) => (dot(u, v) < 0 ? mul(v, -1) : v)
  let [v, p, q] = [null, null, null]
  if (a.t === 'line' && b.t === 'line') {
    v = closest(a, b)[0]
    p = way(a)
    q = near(p, way(b))
    // where two lines share an end, the arc lies between them as they are drawn
    for (const [m, n] of [[a.a, a.b], [a.b, a.a]]) for (const [r, s] of [[b.a, b.b], [b.b, b.a]]) if (same(m, r)) [v, p, q] = [m, unit(sub(n, m)), unit(sub(s, r))]
  } else if (a.t === 'plane' && b.t === 'plane') {
    const l = crossing(a, b)
    if (!l) return null
    const about = [...a.about, ...b.about]
    const m = about.length ? mul(about.reduce(add), 1 / about.length) : l.p
    v = add(l.p, mul(l.v, dot(sub(m, l.p), l.v)))
    // from the edge into each of the two faces, where they are drawn
    const side = (P) => {
      const w = cross(l.v, P.n)
      return P.about.length && dot(sub(mul(P.about.reduce(add), 1 / P.about.length), v), w) < 0 ? mul(w, -1) : w
    }
    p = side(a)
    q = a.face && b.face ? side(b) : near(p, side(b))
  } else {
    const [l, P] = a.t === 'line' ? [a, b] : [b, a]
    const w = way(l)
    const k = dot(w, P.n)
    if (Math.abs(k) < 1e-9) return null
    v = add(l.a, mul(sub(l.b, l.a), (P.d - dot(P.n, l.a)) / dot(P.n, sub(l.b, l.a))))
    p = same(v, l.b) ? mul(w, -1) : w
    if (dot(p, P.n) * (dot(P.n, mid(l.a, l.b)) - P.d) < 0) p = mul(p, -1)
    const flat = sub(p, mul(P.n, dot(p, P.n)))
    q = len(flat) < 1e-9 ? beside(P.n) : unit(flat)
  }
  return { v, a: p, b: q, deg: degrees(p, q) }
}
const degrees = (a, b) => (Math.acos(clamp(dot(a, b) / len(a) / len(b), -1, 1)) * 180) / Math.PI

// ---------------------------------------------------------------- images
// a mirror, a turn, a shift or an enlargement as a function of places
function moverOf(G, it) {
  const v = it.v
  if (it.by === 'plane') {
    const P = G.thing(it.to)
    return P?.t === 'plane' && { at: (p) => sub(p, mul(P.n, 2 * (dot(p, P.n) - P.d))), k: 1 }
  }
  if (it.by === 'point' || it.by === 'scale') {
    const c = G.place(it.to)
    const k = it.by === 'point' ? -1 : v
    return c && { at: (p) => add(c, mul(sub(p, c), k)), k }
  }
  if (it.by === 'line') {
    const l = G.thing(it.to)
    const w = l?.t === 'line' && unit(sub(l.b, l.a))
    return w && { at: (p) => turnAbout(p, l.a, w, (v * Math.PI) / 180), k: 1 }
  }
  const l = G.thing(it.to)
  return l?.t === 'line' && { at: (p) => add(p, sub(l.b, l.a)), k: 1 }
}
function imageOf(s, m) {
  if (!s || !m) return null
  const way = (v) => sub(m.at(v), m.at([0, 0, 0]))
  if (s.t === 'point') return { ...s, p: m.at(s.p) }
  if (s.t === 'line') return { ...s, a: m.at(s.a), b: m.at(s.b) }
  if (s.t === 'plane') {
    const n = unit(way(s.n))
    return { ...planeFrom(n, dot(n, m.at(mul(s.n, s.d))), s.about.map(m.at)) }
  }
  if (s.t === 'solid') {
    const { F, round, r, h, base, tip } = s
    const G = { o: m.at(F.o), x: unit(way(F.x)), y: unit(way(F.y)), z: unit(way(F.z)), k: F.k * Math.abs(m.k) }
    return { ...solidOf(round ? { round, r, h } : { base, h, tip }, G), kind: s.kind, names: s.names?.map((n) => `${n}'`) }
  }
  if (s.t === 'path') {
    const k = Math.abs(m.k)
    return { ...s, runs: s.runs.map((l) => l.map(m.at)), corners: s.corners?.map(m.at), centre: s.centre && m.at(s.centre), n: s.n && unit(way(s.n)), r: s.r * k, area: s.area * k * k, length: s.length * k }
  }
  return null
}

// ---------------------------------------------------------------- circles and conics
function through3([a, b, c]) {
  const n = cross(sub(b, a), sub(c, a))
  if (len(n) < 1e-9) return null
  const [u, v] = [sub(b, a), sub(c, a)]
  const o = add(a, mul(add(mul(cross(n, u), dot(v, v)), mul(cross(v, n), dot(u, u))), 1 / (2 * dot(n, n))))
  return { o, n: unit(n), r: len(sub(a, o)) }
}
function arcThrough(p) {
  const c = through3(p)
  if (!c) return null
  const u = unit(sub(p[0], c.o))
  const w = cross(c.n, u)
  const end = (Math.atan2(dot(sub(p[2], c.o), w), dot(sub(p[2], c.o), u)) + TAU) % TAU
  const run = Array.from({ length: 65 }, (_, i) => add(c.o, add(mul(u, c.r * Math.cos((end * i) / 64)), mul(w, c.r * Math.sin((end * i) / 64)))))
  return { t: 'path', runs: [run], name: 'Arc', centre: c.o, n: c.n, r: c.r, deg: (end * 180) / Math.PI, length: c.r * end }
}
// an ellipse and a hyperbola from two foci and a place on them, a parabola from its focus and two places of its directrix
function conicOf(kind, [p, q, r]) {
  if (kind === 'parabola') {
    const v = unit(sub(r, q))
    const foot = add(q, mul(v, dot(sub(p, q), v)))
    const u = sub(p, foot)
    const f = len(u) / 2
    if (f < 1e-9 || same(q, r)) return null
    const T = Math.min(4 * f + 3, 8)
    return { t: 'path', name: 'Parabola', runs: [Array.from({ length: 81 }, (_, i) => T * (i / 40 - 1)).map((t) => add(mid(p, foot), add(mul(v, t), mul(unit(u), (t * t) / (4 * f)))))], n: unit(cross(v, u)), foci: [p], line: [q, r] }
  }
  const o = mid(p, q)
  const c = len(sub(q, p)) / 2
  const n = cross(sub(q, p), sub(r, p))
  const u = c > 1e-9 ? unit(sub(q, p)) : unit(sub(r, p))
  const N = len(n) > 1e-9 ? unit(n) : [0, 0, 1]
  const w = cross(N, u)
  const at = (x, y) => add(o, add(mul(u, x), mul(w, y)))
  const [d, e] = [len(sub(r, p)), len(sub(r, q))]
  const a = (kind === 'ellipse' ? d + e : Math.abs(d - e)) / 2
  if (kind === 'ellipse') {
    const b = Math.sqrt(Math.max(0, a * a - c * c))
    return b < 1e-6 ? null : { t: 'path', name: 'Ellipse', closed: true, runs: [Array.from({ length: ROUND + 1 }, (_, i) => at(a * Math.cos((TAU * i) / ROUND), b * Math.sin((TAU * i) / ROUND)))], n: N, foci: [p, q], a, b, area: Math.PI * a * b }
  }
  const b = Math.sqrt(Math.max(0, c * c - a * a))
  if (a < 1e-6 || b < 1e-6) return null
  const T = Math.asinh(Math.min(5, 2.2 * b + 1) / b)
  const branch = (s) => Array.from({ length: 49 }, (_, i) => T * (i / 24 - 1)).map((t) => at(s * a * Math.cosh(t), b * Math.sinh(t)))
  return { t: 'path', name: 'Hyperbola', runs: [branch(1), branch(-1)], n: N, foci: [p, q], a, b }
}

// ---------------------------------------------------------------- the scene as shapes
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
const PLANES = { xy: [0, 0, 1], yz: [1, 0, 0], xz: [0, 1, 0] }
export const isAxis = (r) => typeof r === 'string' && r in AXES
export const isLevel = (r) => typeof r === 'string' && r in PLANES
const flatEnough = (p) => {
  const n = normalOf(p)
  return p.every((q) => Math.abs(dot(sub(q, p[0]), n)) < 1e-6)
}

// -> a Map from id to shape (null where nothing is left of a thing), with place(ref) and thing(ref)
export function solve(scene) {
  const G = new Map()
  G.place = (r) => {
    if (Array.isArray(r) && typeof r[0] === 'number') return r
    if (typeof r === 'string') return G.get(r)?.t === 'point' ? G.get(r).p : null
    const s = G.get(r?.[0])
    if (!s) return null
    if (r[1] === 'e') {
      const e = edgeOf(s, r[2])
      return e && lerp(...e, r[3] ?? 0.5)
    }
    return spotsOf(s)[r[1]] || null
  }
  G.thing = (r) => {
    if (typeof r === 'string') {
      if (AXES[r]) return { t: 'line', a: [0, 0, 0], b: AXES[r], kind: 'line' }
      if (PLANES[r]) return { t: 'plane', n: PLANES[r], d: 0, e: [...PLANES[r], 0], about: [] }
      return G.get(r) || null
    }
    const s = G.get(r?.[0])
    if (s && r[1] === 'e' && r[3] === undefined) {
      const e = edgeOf(s, r[2])
      return e && { t: 'line', a: e[0], b: e[1], kind: 'segment' }
    }
    if (s && r[1] === 'f') return faceOf(s, r[2])
    const p = G.place(r)
    return p && { t: 'point', p }
  }
  for (const it of scene) {
    let s = null
    try {
      s = shapeOf(G, it)
    } catch {} // half of a scene is better than none
    if (s?.t === 'solid' && it.names) s.names = it.names
    G.set(it.id, s || null)
  }
  // a plane is drawn as large as what it cuts
  for (const it of scene) if (it.t === 'cut') {
    const [s, P] = [G.get(it.of), G.thing(it.plane)]
    if (!s || !P?.about || typeof it.plane !== 'string') continue
    P.about = [...P.about, ...(s.t === 'solid' ? (s.round ? roundEnds(s) : s.pts) : [[-3, -3], [3, -3], [3, 3], [-3, 3]].map(([x, y]) => [x, y, P.d * P.n[2]]))]
  }
  return G
}
const roundEnds = (s) => (s.round === 'sphere' ? [1, -1].flatMap((k) => ['x', 'y', 'z'].map((a) => add(s.F.o, mul(s.F[a], k * s.r * s.F.k)))) : [...ring(s.F, s.r, 0, 8), ...(s.round === 'cone' ? [out(s.F, [0, 0, s.h])] : ring(s.F, s.r, s.h, 8))])
// the places a thing has of its own: corners, ends, the centre of a circle
export const spotsOf = (s) => (s.t === 'solid' ? cornersOf(s) : s.t === 'line' ? [s.a, s.b] : s.corners || (s.centre ? [s.centre] : []))
export const edgesOf = (s) => (s.t === 'line' ? 1 : s.t === 'path' ? (s.corners ? s.corners.length - (s.closed ? 0 : 1) : 0) : s.edges?.length || 0)
export const edgeOf = (s, k) => {
  if (s.t === 'line') return k ? null : [s.a, s.b]
  if (s.t === 'path') return s.corners?.[k] && (s.closed || k + 1 < s.corners.length) ? [s.corners[k], s.corners[(k + 1) % s.corners.length]] : null
  return s.edges?.[k] ? s.edges[k].map((i) => s.pts[i]) : null
}
export function faceOf(s, k) {
  if (s.round && s.round !== 'sphere' && (k === 0 || (k === 1 && s.round === 'cylinder'))) {
    const p = ring(s.F, s.r, k * s.h, 8)
    return { ...planeFrom(s.F.z, dot(s.F.z, p[0]), p), face: true }
  }
  const f = s.faces?.[k]?.map((i) => s.pts[i])
  return f ? { ...planeFrom(normalOf(f), dot(normalOf(f), f[0]), f), face: true } : s.t === 'path' && s.n && s.corners && k === 0 ? { ...planeFrom(s.n, dot(s.n, s.corners[0]), s.corners), face: true } : null
}

function shapeOf(G, it) {
  const at = () => {
    const l = it.pts.map(G.place)
    return l.every(Boolean) ? l : null
  }
  switch (it.t) {
    case 'point': {
      const p = it.of ? it.of.map(G.place) : null
      if (it.meet) {
        const [l, s] = it.meet.map(G.thing)
        const q = l?.t === 'line' && s && piercings(l, s)[it.i || 0]
        return q && { t: 'point', p: q }
      }
      const q = p ? p.every(Boolean) && mid(...p) : it.on ? G.place(it.on) : it.p
      return q && { t: 'point', p: q }
    }
    case 'segment':
    case 'ray':
    case 'vector':
    case 'line': {
      if (!it.by) {
        const p = at()
        return p && !same(...p) && { t: 'line', a: p[0], b: p[1], kind: it.t }
      }
      if (it.by === 'meet') {
        const [A, B] = it.of.map(G.thing)
        const l = A?.t === 'plane' && B?.t === 'plane' && crossing(A, B)
        if (!l) return null
        const about = [...A.about, ...B.about]
        const m = about.length ? dot(sub(mul(about.reduce(add), 1 / about.length), l.p), l.v) : 0
        return { t: 'line', a: add(l.p, mul(l.v, m - 1)), b: add(l.p, mul(l.v, m + 1)), kind: 'line' }
      }
      const [p, s] = [G.place(it.at), G.thing(it.to)]
      if (!p || !s) return null
      if (it.by === 'par') return s.t === 'line' ? { t: 'line', a: p, b: add(p, unit(sub(s.b, s.a))), kind: 'line' } : null
      const f = closest({ t: 'point', p }, s)[1]
      if (s.t === 'plane') return { t: 'line', a: same(p, f) ? p : f, b: same(p, f) ? add(p, s.n) : p, kind: 'line', foot: f }
      return s.t === 'line' && !same(p, f) ? { t: 'line', a: f, b: p, kind: 'line', foot: f } : null
    }
    case 'plane': {
      if (it.eq) return planeFrom(it.eq.slice(0, 3), it.eq[3])
      if (it.by === 'half') {
        const p = at()
        const n = p && sub(p[1], p[0])
        return p && planeFrom(n, dot(n, mid(...p)), [mid(...p)])
      }
      if (it.pts) {
        const p = at()
        const n = p && cross(sub(p[1], p[0]), sub(p[2], p[0]))
        return p && planeFrom(n, dot(n, p[0]), p)
      }
      const [s, p] = [G.thing(it.to), G.place(it.at)]
      if (!s || !p) return null
      if (it.by === 'par') return s.t === 'plane' ? planeFrom(s.n, dot(s.n, p), [p, ...s.about.map((q) => footOn({ n: s.n, d: dot(s.n, p) }, q))]) : null
      if (it.by === 'perp') return s.t === 'line' ? planeFrom(sub(s.b, s.a), dot(sub(s.b, s.a), p), [p]) : null
      // tangent to a ball or a surface, at the place on it that lies nearest
      if (s.t === 'solid' && s.round === 'sphere') {
        const n = unit(sub(p, s.F.o))
        const q = add(s.F.o, mul(n, s.r * s.F.k))
        return { ...planeFrom(n, dot(n, q), [q]), touch: q }
      }
      if (s.t !== 'mesh') return null
      const q = s.f ? [p[0], p[1], s.f(p[0], p[1])] : p
      const n = slopeOf(s.at, q)
      return n.every(Number.isFinite) && len(n) > 1e-6 ? { ...planeFrom(n, dot(n, q), [q]), touch: q } : null
    }
    case 'solid':
      return builtSolid(G, it)
    case 'surface':
      return surfaceFrom(it)
    case 'turn':
      return turnedFrom(it)
    case 'cut': {
      const [s, P] = [G.get(it.of), G.thing(it.plane)]
      if (!s || P?.t !== 'plane') return null
      if (s.t === 'solid') return sectionOf(s, P)
      return s.t === 'mesh' ? meshCut(s, P) : null
    }
    case 'meet': {
      const [a, b] = it.of.map((id) => G.get(id))
      const key = a && b && JSON.stringify([a, b].map((s) => s.key || [s.round, s.r, s.h, s.F, s.pts]))
      return a && b && canMeet(a, b) ? meetOf(a, b, key) : null
    }
    case 'poly': {
      const p = at()
      if (!p) return null
      const flat = p.length > 2 && flatEnough(p)
      const closed = !it.open
      const run = closed ? [...p, p[0]] : p
      return { t: 'path', runs: [run], closed, corners: p, flat, name: closed ? polygonName(p) : 'Path', ...(closed && flat && { area: areaOf(p), n: normalOf(p) }), length: run.slice(1).reduce((s, q, i) => s + len(sub(q, run[i])), 0) }
    }
    case 'circle': {
      const p = at()
      if (!p) return null
      if (p.length === 3) {
        const c = through3(p)
        return c && circleAt(c.o, c.n, c.r)
      }
      const n = AXES[it.n] || AXES.z
      const v = sub(p[1], p[0])
      const r = len(sub(v, mul(n, dot(v, n))))
      return r > 1e-6 ? circleAt(p[0], n, r) : null
    }
    case 'arc':
      return at() && arcThrough(at())
    case 'conic':
      return at() && conicOf(it.kind, at())
    case 'curve': {
      const f = it.f.map((s) => fnOf(s, 't'))
      if (!f.every(Boolean) || !(it.to > it.from)) return null
      const l = Array.from({ length: 241 }, (_, i) => it.from + ((it.to - it.from) * i) / 240).map((t) => f.map((g) => g(t)))
      const runs = [[]]
      for (const p of l) p.every((v) => Number.isFinite(v) && Math.abs(v) < 40) ? runs.at(-1).push(p) : runs.at(-1).length && runs.push([])
      return runs.some((r) => r.length > 1) ? { t: 'path', name: 'Curve', runs: runs.filter((r) => r.length > 1) } : null
    }
    case 'image':
      return imageOf(G.get(it.of), moverOf(G, it))
    case 'angle': {
      if (it.of) {
        const [a, b] = it.of.map(G.thing)
        const g = a && b && angleBetween(a, b)
        return g && { t: 'angle', ...g }
      }
      const p = at()
      const [a, b] = p ? [sub(p[0], p[1]), sub(p[2], p[1])] : []
      return p && len(a) && len(b) ? { t: 'angle', v: p[1], a: unit(a), b: unit(b), deg: degrees(a, b), r: Math.min(len(a), len(b)) / 3 } : null
    }
    case 'gap': {
      const [a, b] = it.of.map(G.thing)
      const c = a && b && closest(a, b)
      return c && { t: 'line', a: c[0], b: c[1], kind: 'segment', gap: true }
    }
    case 'text': {
      const p = G.place(it.at)
      return p && { t: 'text', p }
    }
  }
  return null
}
function builtSolid(G, it) {
  if (it.kind !== 'raise') {
    const F = { ...FLOOR, o: it.at }
    const S = (shape) => ({ ...solidOf(shape, F), kind: it.kind })
    if (it.kind === 'sphere') return S({ round: 'sphere', r: it.r })
    if (it.kind === 'cylinder' || it.kind === 'cone') return S({ round: it.kind, r: it.r, h: it.h })
    if (it.kind === 'tetra') return S({ base: regular(3, it.a / Math.sqrt(3)), h: it.a * Math.sqrt(2 / 3), tip: [0, 0] })
    const [a, b] = [it.w / 2, it.d / 2]
    const base = it.w ? [[a, -b], [a, b], [-a, b], [-a, -b]] : regular(it.n, it.r)
    return S({ base, h: it.h, tip: it.kind === 'pyramid' ? [0, 0] : null })
  }
  // a polygon or a circle pulled out of its plane, straight or to a tip
  const s = G.get(it.of)
  if (s?.t !== 'path' || !s.n || !s.closed || !(s.corners || s.r)) return null
  const up = s.n[2] < -1e-9 || (Math.abs(s.n[2]) < 1e-9 && s.n[0] + s.n[1] < 0) ? mul(s.n, -1) : s.n
  const z = it.h < 0 ? mul(up, -1) : up
  const h = Math.abs(it.h)
  const x = s.corners ? unit(sub(s.corners[1], s.corners[0])) : beside(z)
  const o = s.corners ? s.corners[0] : s.centre
  const F = { o, x, y: cross(z, x), z, k: 1 }
  if (!s.corners) return { ...solidOf({ round: it.tip ? 'cone' : 'cylinder', r: s.r, h }, F), kind: it.tip ? 'cone' : 'cylinder' }
  let base = s.corners.map((p) => into(F, p).slice(0, 2))
  if (areaOf2(base) < 0) base = base.reverse()
  return { ...solidOf({ base, h, tip: it.tip ? heartOf(base) : null }, F), kind: it.tip ? 'pyramid' : 'prism' }
}
// the centre of mass of a flat shape
function heartOf(p) {
  let [x, y] = [0, 0]
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]
    const k = a[0] * b[1] - a[1] * b[0]
    x += (a[0] + b[0]) * k
    y += (a[1] + b[1]) * k
  })
  const A = areaOf2(p) * 6
  return [x / A, y / A]
}
// a plane through a surface
function meshCut(s, P) {
  const key = `${s.key}|${P.n}|${P.d}`
  if (!curves.has(key)) {
    let segs
    if (s.f) {
      segs = levelOf((x, y) => P.n[0] * x + P.n[1] * y + P.n[2] * s.f(x, y) - P.d, 72).map((q) => q.map(([x, y]) => [x, y, s.f(x, y)])).filter((q) => q.every((p) => Math.abs(p[2]) <= TALL))
    } else {
      const m = meshOf(s, 60)
      segs = zeroOn(triangles(m.pts, m.quads), (p) => dot(p, P.n) - P.d)
    }
    if (curves.size > 40) curves.clear()
    curves.set(key, segs.length ? { t: 'path', name: 'Curve', runs: joined(segs) } : null)
  }
  return curves.get(key)
}

// ---------------------------------------------------------------- cleaning: what comes from an address or a file
const ID = /^[A-Za-z][A-Za-z0-9]{0,7}$/
const LIMIT = 200
const n4 = (v, lo = -LIMIT, hi = LIMIT) => {
  const x = v === null || v === '' || typeof v === 'boolean' ? NaN : Number(v)
  return Number.isFinite(x) ? Math.round(clamp(x, lo, hi) * 1e6) / 1e6 : null
}
const size = (v, dflt) => n4(v, 0.01, 100) || dflt
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max)
const formula = (s, names) => (typeof s === 'string' && s.length <= MAX_FORMULA && fnOf(s, names) ? s : null)
const COSTLY = { surface: 4, turn: 4, meet: 6, curve: 8, solid: 30, meshcut: 8 } // each takes real work, and anyone can ask for a picture
export const COLORS = ['ink', 'blue', 'red', 'green', 'violet', 'orange', 'teal']

// any list -> a list made only of the known fields. A thing whose support is missing goes too.
export function cleanScene(list) {
  if (!Array.isArray(list)) return []
  const made = new Map()
  const count = {}
  const place = (r) => {
    if (typeof r === 'string') return made.has(r) ? r : null
    if (!Array.isArray(r)) return null
    if (typeof r[0] === 'number' || r[0] === null) {
      const p = [0, 1, 2].map((k) => n4(r[k]))
      return p.includes(null) ? null : p
    }
    if (!made.has(r[0])) return null
    if (r[1] === 'e') return n4(r[2], 0, 99) === null ? null : [r[0], 'e', Math.round(n4(r[2], 0, 99)), n4(r[3] ?? 0.5, 0, 1) ?? 0.5]
    return n4(r[1], 0, 99) === null ? null : [r[0], Math.round(n4(r[1], 0, 99))]
  }
  const thing = (r) => {
    if (isAxis(r) || isLevel(r)) return r
    if (Array.isArray(r) && made.has(r[0]) && ((r[1] === 'e' && r.length === 3) || r[1] === 'f')) return n4(r[2], 0, 99) === null ? null : [r[0], r[1], Math.round(n4(r[2], 0, 99))]
    return place(r)
  }
  const all = (l, n, how = place) => {
    const q = Array.isArray(l) && l.length === n ? l.map(how) : []
    return q.length && !q.includes(null) ? q : null
  }
  const known = (id) => (typeof id === 'string' && made.has(id) ? id : null)
  for (const raw of list.slice(0, MAX_THINGS)) {
    if (!raw || typeof raw !== 'object' || !ID.test(raw.id) || made.has(raw.id) || isAxis(raw.id) || isLevel(raw.id)) continue
    const it = fields(raw, { place, thing, all, known })
    if (!it) continue
    const kind = it.t === 'cut' && ['surface', 'turn'].includes(made.get(it.of)?.t) ? 'meshcut' : it.t
    count[kind] = (count[kind] || 0) + 1
    if (count[kind] > (COSTLY[kind] || MAX_THINGS)) continue
    const o = { id: raw.id, t: raw.t, ...it }
    if (text(raw.name, 24)) o.name = text(raw.name, 24)
    if (Number.isInteger(raw.c) && raw.c >= 0 && raw.c < COLORS.length) o.c = raw.c
    for (const k of ['off', 'm', 'xyz', 'steps', 'dash']) if (raw[k]) o[k] = true
    made.set(raw.id, o)
  }
  return [...made.values()]
}
const LINES = ['segment', 'line', 'ray', 'vector']
function fields(raw, { place, thing, all, known }) {
  const t = raw.t
  const it = (o) => (Object.values(o).some((v) => v === null) ? null : { t, ...o })
  if (t === 'point') {
    if (raw.of) return it({ of: all(raw.of, 2) })
    if (raw.meet) return it({ meet: all(raw.meet, 2, thing), i: Math.round(n4(raw.i ?? 0, 0, 9) ?? 0) })
    if (raw.on) return Array.isArray(raw.on) && typeof raw.on[0] === 'string' ? it({ on: place(raw.on) }) : null
    const p = Array.isArray(raw.p) ? place(raw.p.map(Number)) : null
    return p && it({ p, ...(raw.drop && { drop: true }) })
  }
  if (LINES.includes(t)) {
    if (!raw.by) return it({ pts: all(raw.pts, 2) })
    if (t !== 'line') return null
    if (raw.by === 'meet') return it({ by: 'meet', of: all(raw.of, 2, thing) })
    return ['par', 'perp'].includes(raw.by) ? it({ by: raw.by, to: thing(raw.to), at: place(raw.at) }) : null
  }
  switch (t) {
    case 'plane': {
      if (raw.by === 'half') return it({ by: 'half', pts: all(raw.pts, 2) })
      if (raw.pts) return it({ pts: all(raw.pts, 3) })
      if (raw.by) return ['par', 'perp', 'tan'].includes(raw.by) ? it({ by: raw.by, to: thing(raw.to), at: place(raw.at) }) : null
      const e = Array.isArray(raw.eq) ? [0, 1, 2, 3].map((k) => (Number.isFinite(Number(raw.eq[k])) ? clamp(Number(raw.eq[k]), -1e4, 1e4) : null)) : [null]
      return e.includes(null) || Math.hypot(e[0], e[1], e[2]) < 1e-6 ? null : it({ eq: e })
    }
    case 'solid': {
      const o = { kind: raw.kind }
      if (raw.kind === 'raise') Object.assign(o, { of: known(raw.of), h: n4(raw.h, -100, 100) || 3 }, raw.tip && { tip: true })
      else {
        const s = Object.hasOwn(START, raw.kind) && START[raw.kind]
        const at = Array.isArray(raw.at) ? place(raw.at.map(Number)) : null
        if (!s || !at) return null
        o.at = at
        const round = raw.kind === 'pyramid' && raw.n !== undefined ? { r: 2, h: 4, n: 4 } : s
        for (const k of Object.keys(round)) o[k] = k === 'n' ? Math.round(n4(raw.n, 3, 12) ?? round.n) : size(raw[k], round[k])
      }
      if (n4(raw.open, 0, 1)) o.open = n4(raw.open, 0, 1)
      if (Array.isArray(raw.names)) o.names = raw.names.slice(0, 24).map((n) => text(n, 8))
      return it(o)
    }
    case 'surface':
      return raw.eq ? it({ eq: typeof raw.eq === 'string' && raw.eq.split('=').length === 2 && raw.eq.split('=').every((q) => formula(q, 'xyz')) ? raw.eq : null }) : it({ f: formula(raw.f, 'xyz') })
    case 'turn':
      return it({ f: formula(raw.f, 'x'), axis: raw.axis === 'y' ? 'y' : 'x', from: n4(raw.from, -20, 20), to: n4(raw.to, -20, 20), a: n4(raw.a ?? 1, 0.01, 1) })
    case 'cut':
      return it({ of: known(raw.of), plane: thing(raw.plane) })
    case 'meet':
      return it({ of: all(raw.of, 2, known) })
    case 'poly': {
      const n = Array.isArray(raw.pts) ? raw.pts.length : 0
      return n >= (raw.open ? 2 : 3) && n <= 12 ? it({ pts: all(raw.pts, n), ...(raw.open && { open: true }) }) : null
    }
    case 'circle':
      return it({ pts: all(raw.pts, raw.pts?.length === 3 ? 3 : 2), ...(raw.pts?.length === 3 ? {} : { n: isAxis(raw.n) ? raw.n : 'z' }) })
    case 'arc':
      return it({ pts: all(raw.pts, 3) })
    case 'conic':
      return it({ kind: ['ellipse', 'hyperbola', 'parabola'].includes(raw.kind) ? raw.kind : null, pts: all(raw.pts, 3) })
    case 'curve':
      return Array.isArray(raw.f) && raw.f.length === 3 && raw.f.every((s) => formula(s, 't')) ? it({ f: raw.f, from: n4(raw.from), to: n4(raw.to) }) : null
    case 'image': {
      const by = ['plane', 'point', 'line', 'shift', 'scale'].includes(raw.by) ? raw.by : null
      const v = by === 'line' ? n4(raw.v ?? 180, -360, 360) : by === 'scale' ? n4(raw.v ?? 2, -20, 20) || null : undefined
      return it({ of: known(raw.of), by, to: by === 'point' || by === 'scale' ? place(raw.to) : thing(raw.to), ...(v !== undefined && { v }) })
    }
    case 'angle':
      return raw.of ? it({ of: all(raw.of, 2, thing) }) : it({ pts: all(raw.pts, 3) })
    case 'gap':
      return it({ of: all(raw.of, 2, thing) })
    case 'text':
      return it({ at: place(raw.at), s: text(raw.s, 80) || null })
  }
  return null
}

// ---------------------------------------------------------------- in words, for the grader
export const TITLES = { point: 'Point', segment: 'Segment', line: 'Line', ray: 'Ray', vector: 'Vector', plane: 'Plane', surface: 'Surface', turn: 'Turned curve', cut: 'Section', meet: 'Where they meet', poly: 'Polygon', circle: 'Circle', arc: 'Arc', curve: 'Curve', angle: 'Angle', gap: 'Distance', text: 'Text' }
export function titleOf(it, s) {
  if (it.t === 'solid' || s?.t === 'solid') {
    if (it.kind === 'box' && it.w === it.d && it.w === it.h) return 'Cube'
    return KIND[s?.kind || it.kind] || 'Solid'
  }
  if (it.t === 'poly') return it.open ? 'Path' : 'Polygon'
  if (it.t === 'conic') return it.kind[0].toUpperCase() + it.kind.slice(1)
  if (it.t === 'image') return s?.t === 'line' ? TITLES[s.kind] : s?.t === 'path' ? s.name : s?.t === 'plane' ? 'Plane' : 'Point'
  return TITLES[it.t] || 'Drawing'
}
// a place or a thing by its name, else by its numbers
export function nameOf(scene, G, r) {
  if (isAxis(r)) return `the ${r} axis`
  if (isLevel(r)) return `the ${r} plane`
  const it = scene.find((i) => i.id === (typeof r === 'string' ? r : r[0]))
  const own = (s) => `the ${titleOf(it, s).toLowerCase()}${it.name ? ` ${it.name}` : ''}`
  if (typeof r === 'string') return it?.t === 'point' || G.get(r)?.t === 'point' ? it.name || coords(G.get(r)?.p || [NaN, NaN, NaN]) : own(G.get(r))
  const s = it && G.get(it.id)
  if (!s) return coords(G.place(r) || [NaN, NaN, NaN])
  const names = (l) => (s.names && l.every((i) => s.names[i]) ? l.map((i) => s.names[i]).join('') : l.map((i) => coords((s.pts || s.corners)[i])).join(', '))
  if (r[1] === 'f') return s.round || !s.faces ? `${r[2] ? 'the top' : 'the base'} of ${own(s)}` : `the face ${names([...s.faces[r[2]]])} of ${own(s)}`
  if (r[1] === 'e' && r[3] === undefined) return s.edges ? `the edge ${names(s.edges[r[2]])}` : `a side of ${own(s)}`
  return (r[1] !== 'e' && s.names?.[r[1]]) || coords(G.place(r) || [NaN, NaN, NaN])
}
export function sizesOf(it, s) {
  const k = s?.F?.k || 1
  if (it.t === 'solid' && it.kind !== 'raise') {
    if (it.kind === 'tetra') return `edge ${num(it.a)}`
    const l = it.w ? [`base ${num(it.w)} × ${num(it.d)}`] : s.round ? [`radius ${num(it.r)}`] : [`regular base with ${it.n} sides, its corners ${num(it.r)} from the middle`]
    return [...l, ...(it.h ? [`height ${num(it.h)}`] : [])].join(', ')
  }
  const l = s.round ? [`radius ${num(s.r * k)}`] : [`base with ${s.base.length} sides, area ${num(areaOf2(s.base) * k * k)}`]
  return [...l, ...(s.h ? [`height ${num(s.h * k)}`] : [])].join(', ')
}
const HOW = { plane: 'mirrored in', point: 'mirrored in the point', line: 'turned round', shift: 'shifted by', scale: 'enlarged from' }
export function describeScene(list) {
  const scene = cleanScene(list)
  const G = solve(scene)
  const name = (r) => nameOf(scene, G, r)
  const say = []
  for (const it of scene) {
    const s = G.get(it.id)
    if (it.off || !s) continue
    const own = `${titleOf(it, s)}${it.name ? ` ${it.name}` : ''}`
    const add1 = (l) => say.push(l)
    if (it.t === 'image') {
      const how = it.by === 'line' ? ` by ${num(it.v)}°` : it.by === 'scale' ? `, ${num(it.v)} times` : ''
      const what = s.t === 'point' ? coords(s.p) : s.t === 'line' ? `${coords(s.a)} to ${coords(s.b)}` : s.t === 'plane' ? planeText(s.e) : s.t === 'solid' ? `with corners ${cornersOf(s).slice(0, 12).map(coords).join(', ')}` : s.corners ? `with corners ${s.corners.map(coords).join(', ')}` : s.centre ? `with centre ${coords(s.centre)}, radius ${num(s.r)}` : ''
      add1(`${own}: ${name(it.of)} ${HOW[it.by]} ${name(it.to)}${how}: ${what}`)
    } else if (s.t === 'point') add1(`${own} ${coords(s.p)}${it.of ? `, the midpoint of ${it.of.map(name).join(' and ')}` : it.meet ? `, where ${name(it.meet[0])} meets ${name(it.meet[1])}` : it.on ? `, on ${name([it.on[0], 'x'].slice(0, 1)[0])}` : ''}`)
    else if (s.t === 'solid') {
      const names = it.names && !s.round ? `, corners ${s.pts.map((p, i) => `${it.names[i] || ''} ${coords(p)}`.trim()).join(', ')}` : ''
      add1(`${own}: ${sizesOf(it, s)}, ${s.round === 'sphere' ? `centre ${coords(s.F.o)}` : it.kind === 'raise' ? `standing on ${name(it.of)}` : `middle of the base ${coords(it.at)}`}${names}${it.open ? `, drawn as a net (${Math.round(it.open * 100)} % open)` : ''}${it.m ? `. Written beside it: V = ${num(volumeOf(s))}, A = ${num(surfaceOf(s))}` : ''}`)
    } else if (it.t === 'gap') add1(`Distance from ${name(it.of[0])} to ${name(it.of[1])}: ${num(len(sub(s.b, s.a)))}`)
    else if (s.t === 'line') {
      const how = it.by === 'meet' ? `where ${name(it.of[0])} meets ${name(it.of[1])}, through ${coords(s.a)} along ${coords(sub(s.b, s.a))}` : it.by ? `through ${name(it.at)}, ${it.by === 'par' ? 'parallel' : 'perpendicular'} to ${name(it.to)}` : `${it.t === 'line' ? 'through' : 'from'} ${name(it.pts[0])} ${it.t === 'line' ? 'and' : it.t === 'ray' ? 'through' : 'to'} ${name(it.pts[1])}`
      add1(`${own} ${how}${it.t === 'vector' ? `, components ${coords(sub(s.b, s.a))}` : ''}${it.m ? `, length written: ${num(len(sub(s.b, s.a)))}` : ''}`)
    } else if (s.t === 'angle') add1(`Angle ${it.of ? `between ${it.of.map(name).join(' and ')}` : `at ${name(it.pts[1])}, from ${name(it.pts[0])} to ${name(it.pts[2])}`}: ${num(s.deg)}°`)
    else if (s.t === 'plane') add1(`${own} ${planeText(s.e)}${it.by === 'half' ? `, halfway between ${it.pts.map(name).join(' and ')} and perpendicular to the line through them` : it.pts ? ` through ${it.pts.map(name).join(', ')}` : it.by ? `, ${{ par: 'parallel to', perp: 'perpendicular to', tan: 'tangent to' }[it.by]} ${name(it.to)} at ${coords(s.touch || G.place(it.at))}` : ''}`)
    else if (it.t === 'surface') add1(`Surface ${it.f ? `z = ${texOf(it.f)}` : texOf(it.eq)}`)
    else if (it.t === 'turn') add1(`The curve y = ${texOf(it.f)}, ${num(it.from)} ≤ x ≤ ${num(it.to)}, turned ${s.whole ? '' : `${num(it.a * 360)}° `}round the ${it.axis} axis${it.m && s.volume ? `. Volume written: ${num(s.volume)}` : ''}`)
    else if (it.t === 'cut') add1(`Section of ${name(it.of)} by ${name(it.plane)}${s.corners ? `: ${s.name.toLowerCase()} with corners ${s.corners.map(coords).join(', ')}` : s.name === 'Curve' ? ', a curve' : `: ${s.name.toLowerCase()}`}${it.m && s.area ? `, area written: ${num(s.area)}` : ''}`)
    else if (it.t === 'meet') add1(`The curve where ${name(it.of[0])} and ${name(it.of[1])} meet`)
    else if (it.t === 'curve') add1(`${own} (${it.f.map(texOf).join('; ')}), ${num(it.from)} ≤ t ≤ ${num(it.to)}`)
    else if (it.t === 'text') add1(`The words “${it.s}” at ${coords(s.p)}`)
    else if (s.t === 'path') add1(`${own}${s.corners ? ` with corners ${s.corners.map((p, i) => (typeof it.pts[i] === 'string' ? `${name(it.pts[i])} ` : '') + coords(p)).join(', ')}` : s.centre ? `: centre ${coords(s.centre)}, radius ${num(s.r)}, in the plane square to ${coords(s.n.map((v) => Math.round(v * 1e4) / 1e4))}${s.deg ? `, ${num(s.deg)}°` : ''}` : s.foci ? `: ${s.foci.length > 1 ? 'foci' : 'focus'} ${s.foci.map(coords).join(' and ')}${s.line ? `, directrix through ${s.line.map(coords).join(' and ')}` : `, half axes ${num(s.a)} and ${num(s.b)}`}` : ''}${it.m && s.area ? `, area written: ${num(s.area)}` : ''}`)
  }
  return say
}
