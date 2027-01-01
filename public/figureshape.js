// How the things of a figure (public/figure.js) are taken hold of in the Figure editor (public/figureui.js): the size
// a new one starts with, the handles each has, what dragging a handle does, turning and growing from the keyboard, and
// the seat of a body on a slope or a surface, triangles with angles that stay as they were set. Grid units with y up, degrees counter-clockwise. No DOM: tested in Node.

import * as F from './figure.js'
import { boxOfKey } from './figurekey.js'
import { PARTS, threeEnds } from './figureparts.js'

const r2 = (v) => Math.round(v * 100) / 100
const rad = (d) => (d * Math.PI) / 180
const deg = (r) => (r * 180) / Math.PI
const to = (v, step) => r2(Math.round(v / step) * step)
const polar = (x, y, r, a) => [x + r * Math.cos(rad(a)), y + r * Math.sin(rad(a))]
const byIdOf = (fig) => new Map(fig.items.map((i) => [i.id, i]))

// what a click makes, before anything is dragged. Small: a figure is built from several, and each can be pulled larger
export const START = {
  body: { w: 1.2, h: 0.8, rot: 0 },
  point: {},
  incline: { len: 5, angle: 30 },
  triangle: { pts: [[0, 0], [5, 0], [1.5, 3]] },
  right: { pts: [[0, 0], [4, 0], [4, 3]], lock: [0, 90, 0], ang: [0, 1, 0] },
  rect: { pts: [[0, 0], [4, 0], [4, 2.5], [0, 2.5]], rect: true },
  angle: { a1: 0, a2: 30, r: 1 },
  arc: { r: 1, a1: 0, a2: 90 },
  circle: { r: 0.8 },
  text: { text: 'text' },
  axes: { w: 6, h: 4, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 10, ymin: 0, ymax: 10 },
  lens: { h: 3, kind: 'convex', f: 2 },
  wave: { len: 6, amp: 0.6, lambda: 2 },
  pulley: { r: 0.75 },
  box: { w: 4, h: 3 },
  cylinder: { w: 3, h: 4 },
  cone: { w: 3, h: 4 },
  pyramid: { w: 4, h: 3.5 },
  sphere: { w: 3, h: 3 },
  prism: { w: 4, h: 3 },
  scale: { w: 10, min: -5, max: 5 },
  isosceles: { pts: [[0, 0], [4, 0], [2, 3.5]] },
  square: { pts: regular(4, 1.5), rect: true, reg: true },
  regular: { pts: regular(6, 1.75), reg: true },
  parallelogram: { pts: [[0, 0], [4, 0], [5, 2.5], [1, 2.5]] },
  trapezium: { pts: [[0, 0], [5, 0], [3.5, 2.5], [1, 2.5]] },
  semicircle: { r: 1.5, a1: 0, a2: 180, pie: true },
  sector: { r: 2, a1: 15, a2: 75, pie: true },
  spinning: { r: 1, a1: 300, a2: 210, ends: 1 },
  ring: { open: true },
  ...Object.fromEntries(Object.entries(PARTS).map(([k, p]) => [k, { w: p.w, h: p.h, rot: 0 }])),
}
// the corners of a regular polygon about (0, 0), standing on a side
export function regular(n, r, from = -90 - 180 / n) {
  return Array.from({ length: n }, (_, k) => polar(0, 0, r, from + (360 * k) / n).map((v) => Math.round(v * 1e4) / 1e4))
}
export const START_LENGTH = { line: 3, surface: 6, distance: 3, oneway: 3, spring: 3, mirror: 2, interface: 4, comp: 2, arrow: 1.5 }

// a new incline that is pulled flat to the side gets its length there and keeps the 30° it would have from a click
export function sloped(it, p) {
  const [x, y] = F.inclineGeom(it).low
  return p[1] - y < 0.75 ? [p[0], y + Math.abs(p[0] - x) * Math.tan(rad(30))] : p
}
// an angle in whole degrees that stops at the common ones when it is near them
export function niceAngle(a, free = false) {
  if (free) return r2(a)
  const near = Math.round(a / 15) * 15
  return Math.abs(a - near) <= 2.5 ? near : Math.round(a)
}

// ---------------------------------------------------------------- a body on a slope or a surface
// the lines a body can rest on: where they start, their direction and length, and the side the body is on
function seats(fig) {
  const out = []
  for (const i of fig.items) {
    if (i.t === 'incline') {
      const g = F.inclineGeom(i)
      out.push({ id: i.id, a: g.low, dir: g.up, nrm: g.normal, L: Math.hypot(g.top[0] - g.low[0], g.top[1] - g.low[1]) })
    } else if (i.t === 'line' && i.surface) {
      const dir = F.norm360(deg(Math.atan2(i.y2 - i.y1, i.x2 - i.x1)))
      out.push({ id: i.id, a: [i.x1, i.y1], dir, nrm: F.norm360(dir + 90), L: Math.hypot(i.x2 - i.x1, i.y2 - i.y1) })
    }
  }
  return out
}
// a point seen from a seat: along it, and away from it
const onSeat = (s, x, y) => {
  const [dx, dy] = [x - s.a[0], y - s.a[1]]
  return [dx * Math.cos(rad(s.dir)) + dy * Math.sin(rad(s.dir)), dx * Math.cos(rad(s.nrm)) + dy * Math.sin(rad(s.nrm))]
}
// upright on the seat: a slope that rises to the left tilts a body by −30°, not by 150°
const tiltOf = (s) => r2(F.norm360(s.dir > 90 && s.dir < 270 ? s.dir - 180 : s.dir))
function sit(b, s, along) {
  const half = Math.min(b.w / 2, s.L / 2)
  const t = Math.max(half, Math.min(s.L - half, along))
  const [px, py] = polar(s.a[0], s.a[1], t, s.dir)
  const [x, y] = polar(px, py, b.h / 2, s.nrm)
  return Object.assign(b, { x: r2(x), y: r2(y), rot: tiltOf(s) })
}
// the seat a body rests on now, or null
export function seatOf(fig, b) {
  for (const s of seats(fig)) {
    const [t, d] = onSeat(s, b.x, b.y)
    if (Math.abs(d - b.h / 2) < 0.06 && t > -0.1 && t < s.L + 0.1 && F.angDiff(b.rot || 0, tiltOf(s)) < 1) return { id: s.id, t }
  }
  return null
}
// puts a body on the slope or surface it was dropped near; true when there was one
export function seat(fig, b, reach = 0.6) {
  let best = null
  for (const s of seats(fig)) {
    const [t, d] = onSeat(s, b.x, b.y)
    const gap = Math.abs(d - b.h / 2)
    if (t >= 0 && t <= s.L && gap <= reach && (!best || gap < best.gap)) best = { s, t, gap }
  }
  if (!best) return false
  sit(b, best.s, to(best.t, 0.25))
  return true
}
// do the two lie exactly on each other? (a copy made in place and its original)
export function sameThing(a, b) {
  const plain = ({ id, from, axes, data, ...rest }) => JSON.stringify(rest)
  return Boolean(a && b) && a.t === b.t && plain(a) === plain(b)
}
// the bodies on an incline or a surface, with what is needed to put them back on it after it changed
export function riders(fig, id) {
  const base = seats(fig).find((s) => s.id === id)
  // a quick label at a corner goes with the corner
  const it = fig.items.find((i) => i.id === id)
  // a copy that lies on its original takes none of the original's labels along, and one beside it only what is nearer to it
  const copy = fig.items.slice(0, fig.items.indexOf(it)).some((i) => Boolean(cornersOf(i).length) && sameThing(i, it))
  const cs = copy ? [] : cornersOf(it)
  const others = cs.length ? fig.items.filter((i) => i !== it).flatMap(cornersOf) : []
  const near = !cs.length ? [] : fig.items.filter((i) => i.t === 'text' && i.m).flatMap((l) => {
    const at = cs.map((c) => Math.hypot(l.x - c[0], l.y - c[1]))
    const k = at.indexOf(Math.min(...at))
    return at[k] <= 0.95 && !others.some((c) => Math.hypot(l.x - c[0], l.y - c[1]) < at[k] - 1e-6) ? [{ id: l.id, corner: k, off: [l.x - cs[k][0], l.y - cs[k][1]] }] : []
  })
  if (!base) return near
  return near.concat(fig.items.filter((b) => F.isBody(b) && seatOf(fig, b)?.id === id).map((b) => {
    // the arrows drawn along or across the slope turn with it
    const arrows = fig.items.filter((a) => a.t === 'arrow' && a.from === b.id).flatMap((a) => {
      const off = [0, 90, 180, 270].find((k) => F.angDiff(a.dir, base.dir + k) < 0.5)
      const upright = [0, 90, 180, 270].some((k) => F.angDiff(a.dir, k) < 0.5)
      return off === undefined || upright || a.lock ? [] : [{ id: a.id, off: a.dir - base.dir }]
    })
    return { id: b.id, part: onSeat(base, b.x, b.y)[0] / (base.L || 1), nrm: F.norm360(base.nrm - base.dir), arrows }
  }))
}
export function reseat(fig, id, list) {
  const byId = byIdOf(fig)
  const cs = cornersOf(byId.get(id))
  for (const r of list) {
    const l = r.off && byId.get(r.id)
    if (l && cs[r.corner]) Object.assign(l, { x: r2(cs[r.corner][0] + r.off[0]), y: r2(cs[r.corner][1] + r.off[1]) })
  }
  const s = seats(fig).find((x) => x.id === id)
  if (!s) return
  for (const r of list) {
    if (r.off) continue
    const b = byId.get(r.id)
    if (b) sit(b, s, r.part * s.L)
    // the slope turned over to the other side: what pointed away from it still does
    const flip = F.angDiff(r.nrm, F.norm360(s.nrm - s.dir)) > 1
    for (const a of r.arrows) if (byId.get(a.id)) byId.get(a.id).dir = r2(F.norm360(s.dir + (flip ? -a.off : a.off)))
  }
}

// ---------------------------------------------------------------- triangles and other shapes with corners
const dirOf = (a, b) => deg(Math.atan2(b[1] - a[1], b[0] - a[0]))
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
const r4 = (v) => Math.round(v * 1e4) / 1e4
const put = (it, pts) => (it.pts = pts.map((p) => p.map(r4)))
export const cornersOf = (it) => (it?.t === 'poly' ? it.pts : it?.t === 'incline' ? [F.inclineGeom(it).A, F.inclineGeom(it).B, F.inclineGeom(it).C] : [])
// the corner within reach of p: { it, i, at, out: the direction away from the shape there }, or null
export function cornerNear(fig, p, reach = 0.7) {
  let best = null
  for (const it of fig.items) cornersOf(it).forEach((at, i, all) => {
    const d = dist(at, p)
    if (d <= reach && (!best || d < best.d)) best = { it, i, at, d, out: F.cornerDirs(all, i).out }
  })
  return best
}
const lockedOf = (it) => (it.lock || []).flatMap((v, i) => (v ? [i] : []))
// The places from which side ab is seen at the angle a, on the side of it where p is: the one nearest to p. A corner
// with a locked angle moves along these when it is dragged itself.
function onArc(a, b, angle, p) {
  const c = dist(a, b)
  const R = c / (2 * Math.sin(rad(angle)))
  const side = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0 ? 1 : -1
  const n = [(-side * (b[1] - a[1])) / c, (side * (b[0] - a[0])) / c]
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const m = [mid[0] + n[0] * R * Math.cos(rad(angle)), mid[1] + n[1] * R * Math.cos(rad(angle))]
  // measured from the middle of the arc, up to a little before its ends
  const half = 180 - angle
  const mean = deg(Math.atan2(n[1], n[0]))
  let t = F.norm360(dirOf(m, p) - mean)
  if (t > 180) t -= 360
  t = Math.max(-half * 0.94, Math.min(half * 0.94, t))
  return polar(m[0], m[1], R, mean + t)
}
// Makes the angle at corner i of a triangle this large, from the triangle o. What is locked stays; when all three
// would be fixed, the lock that is no right angle gives way. False when there is no such triangle.
export function setCorner(it, i, angle, o = it) {
  const pts = o.pts.map((p) => [...p])
  if (pts.length !== 3 || !(angle >= 1 && angle <= 178)) return false
  let others = lockedOf(o).filter((k) => k !== i)
  if (others.length === 2) others = [others.find((k) => Math.abs(o.lock[k] - 90) < 0.01) ?? others[0]]
  const lock = o.lock ? o.lock.map((v, k) => (others.includes(k) ? v : 0)) : undefined
  if (others.length) {
    const j = others[0]
    const m = 3 - i - j
    const all = []
    all[i] = angle
    all[j] = o.lock[j]
    all[m] = 180 - angle - all[j]
    if (all[m] < 1) return false
    // from the side between the first two corners, which stays
    const way = F.isCcw(pts) ? 1 : -1
    const L = (dist(pts[0], pts[1]) * Math.sin(rad(all[1]))) / Math.sin(rad(all[2]))
    pts[2] = polar(...pts[0], L, dirOf(pts[0], pts[1]) + way * all[0])
  } else if (i === 2) pts[2] = onArc(pts[0], pts[1], angle, pts[2])
  else {
    const j = 1 - i
    const way = (F.isCcw(pts) ? 1 : -1) * (i ? -1 : 1)
    pts[2] = polar(...pts[i], dist(pts[i], pts[2]), dirOf(pts[i], pts[j]) + way * angle)
  }
  put(it, pts)
  if (lock?.some(Boolean)) it.lock = lock
  else delete it.lock
  return true
}
export function lockCorner(it, i, on = true) {
  const lock = it.lock ? [...it.lock] : [0, 0, 0]
  lock[i] = on ? r4(F.cornerAngle(it.pts, i)) : 0
  // three locked angles would say the same thing twice
  if (lock.every(Boolean)) lock[[0, 1, 2].find((k) => k !== i && Math.abs(lock[k] - 90) > 0.01)] = 0
  if (lock.some(Boolean)) it.lock = lock
  else delete it.lock
}
function dragCorner(it, k, p, q, o, free, fig, hold) {
  const n = o.pts.length
  if (o.reg) {
    // about its middle, all sides alike
    const c = F.centreOf(o.pts)
    const R = Math.max(0.25, free ? dist(c, p) : to(dist(c, p), 0.25))
    const was = dirOf(c, o.pts[k])
    const by = free ? dirOf(c, p) - was : (Math.abs(F.angDiff(dirOf(c, p), was)) < 12 ? 0 : to(dirOf(c, p) - was, 15))
    return put(it, o.pts.map((q) => polar(...c, R, dirOf(c, q) + by)))
  }
  const grid = (v) => Math.max(0.5, free ? v : to(v, 0.5))
  const along = (a, b) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (dist(a, b) || 1)
  const pts = o.pts.map((x) => [...x])
  if (o.rect) {
    // the opposite corner stays, and so do the right angles
    const a = pts[(k + 2) % 4]
    for (const m of [(k + 1) % 4, (k + 3) % 4]) pts[m] = polar(...a, grid(along(a, o.pts[m])), dirOf(a, o.pts[m]))
    pts[k] = [0, 1].map((x) => pts[(k + 1) % 4][x] + pts[(k + 3) % 4][x] - a[x])
    return put(it, pts)
  }
  const locked = n === 3 ? lockedOf(o) : []
  if (!locked.length) pts[k] = (!free && !hold.off && fig && magnet(fig, p, { skip: hold.skip || it.id })?.at) || q
  else if (locked.length > 1) {
    // two angles fix the third: only the size is left
    const j = locked.find((x) => x !== k)
    const s = grid(along(o.pts[j], o.pts[k])) / dist(o.pts[j], o.pts[k])
    o.pts.forEach((x, m) => (pts[m] = [0, 1].map((c) => o.pts[j][c] + (x[c] - o.pts[j][c]) * s)))
  } else if (locked[0] === k) pts[k] = onArc(o.pts[(k + 1) % 3], o.pts[(k + 2) % 3], o.lock[k], p)
  else pts[k] = polar(...o.pts[locked[0]], grid(along(o.pts[locked[0]], o.pts[k])), dirOf(o.pts[locked[0]], o.pts[k]))
  // three corners on one line, or two in one place, are no triangle
  if (pts.some((x, i) => dist(x, pts[(i + 1) % n]) < 0.2) || (n === 3 && pts.some((_, i) => F.cornerAngle(pts, i) < 0.5 || F.cornerAngle(pts, i) > 179))) return
  put(it, pts)
}
const turned = (pts, a, [cx, cy] = F.centreOf(pts)) => pts.map(([x, y]) => polar(cx, cy, Math.hypot(x - cx, y - cy), deg(Math.atan2(y - cy, x - cx)) + a))
const topOf = (pts) => [F.centreOf(pts)[0], Math.max(...pts.map((p) => p[1]))]

// ---------------------------------------------------------------- places that hold a point
// The place of another thing within reach of p that a new end or corner goes to: a corner or an end, the middle of a
// side or a line, a centre. { at, kind: 'end' | 'middle' | 'centre' }, or null: then the grid holds it.
export const REACH = 0.3
// The places a thing offers, [{ name, at, kind }]. The names are stored (fig.ties, public/figureties.js): never rename one.
const SIDES = { n: [0, 1], e: [1, 0], s: [0, -1], w: [-1, 0] }
const CORNER_NAMES = ['ne', 'nw', 'sw', 'se']
export function placesOf(it) {
  const out = cornersOf(it).flatMap((c, i, cs) => {
    const next = cs[(i + 1) % cs.length]
    return [{ name: 'c' + i, at: c, kind: 'end' }, { name: 'm' + i, at: [(c[0] + next[0]) / 2, (c[1] + next[1]) / 2], kind: 'middle' }]
  })
  const add = (name, at, kind) => out.push({ name, at, kind })
  if (['line', 'spring', 'mirror', 'interface'].includes(it.t)) {
    add('p1', [it.x1, it.y1], 'end')
    add('p2', [it.x2, it.y2], 'end')
    if (it.t === 'line') add('m', [(it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2], 'middle')
  }
  if (it.t === 'point') add('o', [it.x, it.y], 'end')
  if (['circle', 'arc', 'pulley', 'body', 'part'].includes(it.t)) add('o', [it.x, it.y], 'centre')
  // where a rope leaves the wheel or hangs from the body
  if (it.t === 'pulley') for (const [k, [a, b]] of Object.entries(SIDES)) add(k, [it.x + a * it.r, it.y + b * it.r], 'end')
  // (a part that is turned over has its right side on the left)
  if (it.t === 'body' || it.t === 'part') for (const [k, [a, b]] of Object.entries(SIDES)) add(k, bodyCorner(it, it.flip ? -a : a, b), 'middle')
  if (it.t === 'body') for (const k of CORNER_NAMES) add(k, bodyCorner(it, ...CORNERS[k]), 'end')
  return out
}
// skip: the id of the thing that is moved itself, or a set of ids
export function magnet(fig, p, { skip = '', reach = REACH } = {}) {
  let best = null
  for (const it of fig.items) {
    if (skip instanceof Set ? skip.has(it.id) : it.id === skip) continue
    for (const { at, kind } of placesOf(it)) {
      // an end counts for more than a middle that is as near
      const d = dist(at, p) + (kind === 'end' ? 0 : 0.03)
      if (dist(at, p) <= reach && (!best || d < best.d)) best = { at: at.map(r4), kind, d }
    }
  }
  return best && { at: best.at, kind: best.kind }
}
// a line's length and direction, set by number: its first end stays, or the one named in `stays`
export const lineOf = (it) => ({ long: r2(dist([it.x1, it.y1], [it.x2, it.y2])), way: r2(F.norm360(dirOf([it.x1, it.y1], [it.x2, it.y2]))) })
export function setLine(it, { long, way }, stays = 'p1') {
  const was = lineOf(it)
  if (stays === 'p2') {
    const [x, y] = polar(it.x2, it.y2, -Math.max(0.1, Math.min(80, long ?? was.long)), way ?? was.way)
    return void Object.assign(it, { x1: r2(x), y1: r2(y) })
  }
  const [x, y] = polar(it.x1, it.y1, Math.max(0.1, Math.min(80, long ?? was.long)), way ?? was.way)
  it.x2 = r2(x)
  it.y2 = r2(y)
}

// ---------------------------------------------------------------- handles
const CORNERS = { ne: [1, 1], nw: [-1, 1], sw: [-1, -1], se: [1, -1] }
// a corner of a body, `out` further out so that a small body still has room to be taken in the middle
function bodyCorner(b, sx, sy, out = 0) {
  const [ux, uy] = [sx * (b.w / 2 + out), sy * (b.h / 2 + out)]
  const [c, s] = [Math.cos(rad(b.rot || 0)), Math.sin(rad(b.rot || 0))]
  return [b.x + ux * c - uy * s, b.y + ux * s + uy * c]
}
// [{ h: name, x, y, kind: 'size' | 'turn' | 'end' }]; px: one screen pixel in grid units
// a picture is stored by its lower left corner, and turns about its middle
const centred = (it) => ({ ...it, x: it.x + it.w / 2, y: it.y + it.h / 2 })
export function handlesOf(fig, it, px = 1 / 24) {
  const h = (name, p, kind = 'size') => ({ h: name, x: p[0], y: p[1], kind })
  switch (it.t) {
    case 'body': case 'part': {
      const top = bodyCorner(it, 0, 1, (it.kind === 'three' ? 40 : 26) * px)
      if (it.kind === 'three') return [...threeEnds(it).map(([x, y], i) => h('end' + i, bodyCorner(it, x, -y), 'end')), { ...h('turn', top, 'turn'), stem: bodyCorner(it, 0, 1, 22 * px) }]
      return [...Object.entries(CORNERS).map(([k, [sx, sy]]) => h(k, bodyCorner(it, sx, sy, 6 * px))), { ...h('turn', top, 'turn'), stem: bodyCorner(it, 0, 1) }]
    }
    case 'poly': {
      const [x, y] = topOf(it.pts)
      return [...it.pts.map((p, k) => h('c' + k, p, 'end')), { ...h('turn', [x, y + 34 * px], 'turn'), stem: [x, y + 8 * px] }]
    }
    case 'picture': return handlesOf(fig, { ...centred(it), t: 'body' }, px)
    case 'axes': case 'solid': case 'graph':
      return Object.entries(CORNERS).map(([k, [sx, sy]]) => h(k, [sx > 0 ? it.x + it.w : it.x, sy > 0 ? it.y + it.h : it.y]))
    case 'incline': {
      const g = F.inclineGeom(it)
      return [h('top', g.top), h('far', it.left ? g.A : g.B), h('low', g.low)]
    }
    case 'arrow': {
      const byId = byIdOf(fig)
      const tip = h('tip', F.arrowEnd(it, byId), 'end')
      return it.from && byId.get(it.from) ? [tip] : [tip, h('tail', [it.x, it.y], 'end')]
    }
    case 'line': case 'mirror': case 'interface': case 'spring': case 'comp':
      return [h('p1', [it.x1, it.y1], 'end'), h('p2', [it.x2, it.y2], 'end')]
    case 'pen': {
      if (!it.hand) return it.pts.map((p, k) => h('pt' + k, p, 'end'))
      const [x0, y0, x1, y1] = boxOf([it])
      return Object.entries(CORNERS).map(([k, [sx, sy]]) => h(k, [sx > 0 ? x1 : x0, sy > 0 ? y1 : y0]))
    }
    case 'scale':
      return [h('from', [it.x, it.y]), h('to', [it.x + it.w, it.y])]
    case 'wire': case 'ray':
      return it.pts.map((p, k) => h('pt' + k, p, 'end'))
    case 'data': {
      const a = fig.items.find((i) => i.id === it.axes)
      return a ? it.pts.map((p, k) => h('pt' + k, F.toFig(a, p[0], p[1]), 'end')) : []
    }
    case 'circle': case 'pulley':
      return [h('r', [it.x + it.r, it.y])]
    case 'arc': case 'angle':
      return [h('a1', polar(it.x, it.y, it.r, it.a1), 'end'), h('a2', polar(it.x, it.y, it.r, it.a2), 'end')]
    case 'lens':
      return [h('ht', [it.x, it.y + it.h / 2]), h('hb', [it.x, it.y - it.h / 2]), ...(it.f ? [h('f', [it.x + it.f, it.y], 'end')] : [])]
    case 'wave':
      return [h('len', [it.x + it.len, it.y]), h('crest', [it.x + it.lambda / 4, it.y + it.amp], 'end')]
  }
  return [] // a point and a text are only moved
}

// Handle h of item it is at p now. o: the item as it was when the drag began. free: no snapping (Alt).
// hold: { off: the grid only, no places of other things; skip: the ids that come along and hold nothing }.
// Changes `it`; returns what it measures now, to write beside the pointer.
export function dragHandle(fig, it, h, p, o, free = false, hold = {}) {
  const step = it.t === 'comp' || it.t === 'wire' ? 1 : 0.5
  const q = free ? p.map(r2) : p.map((v) => to(v, step))
  const len = (v, s = 0.5, min = s) => Math.max(min, free ? r2(v) : to(v, s))
  const says = (a) => F.angText(a, fig.rad)
  switch (it.t) {
    case 'poly': {
      if (h === 'turn') {
        const c = F.centreOf(o.pts)
        const a = dirOf(c, p) - 90
        const was = dirOf(o.pts[0], o.pts[1])
        // the first side stops at the common directions
        const by = free ? a : niceAngle(F.norm360(was + a)) - was
        put(it, turned(o.pts, by, c))
        return says(r2(F.norm360(was + by)))
      }
      const k = Number(h.slice(1))
      dragCorner(it, k, p, q, o, free, fig, hold)
      return it.rect ? `${r2(dist(it.pts[0], it.pts[1]))} × ${r2(dist(it.pts[1], it.pts[2]))}` : says(F.cornerAngle(it.pts, k))
    }
    case 'body': case 'part': {
      if (h === 'turn') {
        const a = deg(Math.atan2(p[1] - o.y, p[0] - o.x)) - 90
        const slope = it.kind === 'directions' && !free && fig.items.some((i) => i.t === 'incline') ? F.snapAngle(a, fig, 2.5) : null // (x and y also stop along a slope)
        it.rot = slope !== null && slope !== r2(F.norm360(a)) ? slope : r2(F.norm360(niceAngle(F.norm360(a), free)))
        return says(it.rot > 180 ? it.rot - 360 : it.rot)
      }
      // an end of the three directions: pulled along its line it sizes them, and over the middle it points the other way
      if (it.kind === 'three') {
        const i = Number(h.slice(3))
        const [x, y] = bodyCorner({ ...o, x: 0, y: 0 }, ...threeEnds(o)[i].map((v, k) => (k ? -v : v)))
        const long = ((p[0] - o.x) * x + (p[1] - o.y) * y) / (x * x + y * y)
        const k = 'r' + 'abc'[i]
        const other = Boolean(o[k]) !== long < 0
        other ? (it[k] = 1) : delete it[k]
        if (i < 2) it.w = it.h = Math.min(40, len(Math.abs(long) * o.w, free ? 0.1 : 1, 2))
        return i < 2 ? String(r2(it.w / 2)) : ''
      }
      // the opposite corner stays where it is
      const [sx, sy] = CORNERS[h]
      const [ax, ay] = bodyCorner(o, -sx, -sy)
      const [c, s] = [Math.cos(rad(o.rot || 0)), Math.sin(rad(o.rot || 0))]
      const [dx, dy] = [p[0] - ax, p[1] - ay]
      const part = it.t === 'part' && PARTS[it.kind]
      const [most, least, low] = part ? [40, 0.2, 0.1] : [20, 0.4, 0.4]
      it.w = Math.min(most, len(sx * (dx * c + dy * s), 0.2, least))
      it.h = Math.min(most, len(sy * (-dx * s + dy * c), part ? 0.1 : 0.2, low))
      // a long thin one (a pole) gets longer without getting thicker, until the hand goes well to the side
      if (part && !free && o.w >= 4 * o.h && Math.abs(sy * (-dx * s + dy * c) - o.h) < 0.6) it.h = o.h
      if (part?.keep) it.w = it.h = Math.max(it.w, it.h)
      else if (part?.ratio && !free) {
        const k = Math.min(most / Math.max(o.w, o.h), Math.max(it.w / o.w, it.h / o.h, 0.2 / o.w, 0.1 / o.h))
        Object.assign(it, { w: r2(o.w * k), h: r2(o.h * k) })
      }
      const [mx, my] = [(sx * it.w) / 2, (sy * it.h) / 2]
      it.x = r2(ax + mx * c - my * s)
      it.y = r2(ay + mx * s + my * c)
      return `${it.w} × ${it.h}`
    }
    case 'picture': case 'graph': {
      if (it.t === 'graph') free = false // a graph is never pulled out of shape
      const was = centred(o)
      if (h === 'turn') {
        const b = { ...was, t: 'body' }
        const says = dragHandle(fig, b, h, p, was, free)
        it.rot = b.rot
        return says
      }
      // it keeps its shape, and the opposite corner its place; Alt pulls it out of shape
      const [sx, sy] = CORNERS[h]
      const [ax, ay] = bodyCorner(was, -sx, -sy)
      const [c, s] = [Math.cos(rad(o.rot || 0)), Math.sin(rad(o.rot || 0))]
      const [w, hi] = [sx * ((p[0] - ax) * c + (p[1] - ay) * s), sy * ((p[1] - ay) * c - (p[0] - ax) * s)]
      const k = Math.max(w / o.w, hi / o.h, 0.5 / Math.min(o.w, o.h))
      const cut = Math.min(k, 60 / Math.max(o.w, o.h))
      Object.assign(it, free ? { w: r2(Math.max(0.5, Math.min(60, w))), h: r2(Math.max(0.5, Math.min(60, hi))) } : { w: r2(o.w * cut), h: r2(o.h * cut) })
      const [mx, my] = [(sx * it.w) / 2, (sy * it.h) / 2]
      it.x = r2(ax + mx * c - my * s - it.w / 2)
      it.y = r2(ay + mx * s + my * c - it.h / 2)
      return `${it.w} × ${it.h}`
    }
    case 'axes': case 'solid': {
      const [sx, sy] = CORNERS[h]
      const [least, wide, tall] = it.t === 'solid' ? [0.6, 40, 40] : [2, 58, 38]
      const [ax, ay] = [sx > 0 ? o.x : o.x + o.w, sy > 0 ? o.y : o.y + o.h]
      it.w = Math.min(wide, len(sx * (q[0] - ax), 0.5, least))
      it.h = Math.min(tall, len(sy * (q[1] - ay), 0.5, least))
      if (it.kind === 'sphere') it.w = it.h = Math.max(it.w, it.h)
      it.x = r2(sx > 0 ? ax : ax - it.w)
      it.y = r2(sy > 0 ? ay : ay - it.h)
      return `${it.w} × ${it.h}`
    }
    case 'incline': {
      const g = F.inclineGeom(o)
      if (h === 'low') {
        // the high side stays, the slope keeps its angle
        const far = o.left ? g.A[0] : g.B[0]
        it.len = Math.min(60, len(o.left ? q[0] - far : far - q[0], 0.5, 1))
        it.x = r2(o.left ? far : far - it.len)
        return `${it.len}`
      }
      const low = g.low
      const dx = p[0] - low[0]
      it.left = dx < 0 || undefined
      if (h === 'top' && o.lock) {
        // the angle was set by hand: the top slides along the slope
        const t = rad(o.angle)
        it.len = Math.min(60, len((Math.abs(dx) * Math.cos(t) + (p[1] - low[1]) * Math.sin(t)) * Math.cos(t), 0.5, 1))
        it.x = r2(it.left ? low[0] - it.len : low[0])
        return `${says(it.angle)}, ${it.len}`
      }
      it.len = Math.min(60, len(Math.abs(dx), 0.5, 1))
      if (h === 'top') it.angle = Math.max(1, Math.min(80, niceAngle(deg(Math.atan2(p[1] - low[1], Math.max(0.01, Math.abs(dx)))), free)))
      it.x = r2(it.left ? low[0] - it.len : low[0])
      return h === 'top' ? says(it.angle) : `${it.len}`
    }
    case 'arrow': {
      if (o.lock) {
        // the direction was set by hand: only the length changes
        const [s, end] = [F.arrowStart(o, byIdOf(fig)), F.arrowEnd(o, byIdOf(fig))]
        const [from, way] = h === 'tail' ? [end, -1] : [s, 1]
        const u = [way * Math.cos(rad(o.dir)), way * Math.sin(rad(o.dir))]
        it.len = Math.min(40, len((p[0] - from[0]) * u[0] + (p[1] - from[1]) * u[1], 0.5, 0.5))
        if (h === 'tail') Object.assign(it, { x: r2(end[0] + u[0] * it.len), y: r2(end[1] + u[1] * it.len) })
      } else if (h === 'tail') {
        const end = F.arrowEnd(o, new Map())
        ;[it.x, it.y] = hold.at || q // (on a place of another thing, or the grid)
        const [dx, dy] = [end[0] - it.x, end[1] - it.y]
        it.dir = r2(F.norm360(free ? deg(Math.atan2(dy, dx)) : F.snapAngle(deg(Math.atan2(dy, dx)), fig)))
        it.len = len(Math.hypot(dx, dy))
      } else {
        const s = F.arrowStart(it, byIdOf(fig))
        const a = deg(Math.atan2(p[1] - s[1], p[0] - s[0]))
        it.dir = free ? r2(F.norm360(a)) : F.snapAngle(a, fig)
        if (h === 'tip') it.len = len(Math.hypot(p[0] - s[0], p[1] - s[1]), 0.5, free ? 0.2 : 0.5)
      }
      return `${says(it.dir)}, ${it.len}`
    }
    case 'line': case 'mirror': case 'interface': case 'spring': case 'comp': {
      const k = h === 'p1' ? 1 : 2
      const to = it.t === 'comp' || free || hold.off ? null : magnet(fig, p, { skip: hold.skip || it.id })
      // an upright or level line stays so when its other end is off the grid (a rope from the side of a wheel)
      const far = [it['x' + (3 - k)], it['y' + (3 - k)]]
      const level = it.t === 'comp' || free ? q : q.map((v, i) => (Math.abs(p[i] - far[i]) <= 0.25 ? far[i] : v))
      ;[it['x' + k], it['y' + k]] = to ? to.at : level
      const [dx, dy] = [it.x2 - it.x1, it.y2 - it.y1]
      return dx || dy ? `${says(F.norm360(deg(Math.atan2(dy, dx))))}, ${r2(Math.hypot(dx, dy))}` : ''
    }
    case 'pen': {
      if (!it.hand) {
        it.pts[Number(h.slice(2))] = (!free && !hold.off && magnet(fig, p, { skip: it.id })?.at.map(r2)) || q
        return ''
      }
      const [x0, y0, x1, y1] = boxOf([o])
      const [sx, sy] = CORNERS[h]
      const [ax, ay] = [sx > 0 ? x0 : x1, sy > 0 ? y0 : y1]
      const [w, t] = [Math.max(0.01, x1 - x0), Math.max(0.01, y1 - y0)]
      const [kx, ky] = [Math.max(0.05, (sx * (p[0] - ax)) / w), Math.max(0.05, (sy * (p[1] - ay)) / t)]
      const k = free ? [kx, ky] : Array(2).fill(Math.max(kx, ky))
      it.pts = o.pts.map((a) => [r2(ax + (a[0] - ax) * k[0]), r2(ay + (a[1] - ay) * k[1])])
      return ''
    }
    case 'scale': {
      const end = o.x + o.w
      if (h === 'to') it.w = Math.min(58, len(p[0] - o.x, 0.5, 2))
      else {
        it.w = Math.min(58, len(end - p[0], 0.5, 2))
        it.x = r2(end - it.w)
      }
      return `${it.w}`
    }
    case 'wire': case 'ray':
      it.pts[Number(h.slice(2))] = q
      return ''
    case 'data': {
      const a = fig.items.find((i) => i.id === it.axes)
      const v = F.toData(a, p[0], p[1]).map((x) => Number(x.toPrecision(3)))
      const k = Number(h.slice(2))
      it.pts[k] = [...v, ...it.pts[k].slice(2)] // a named point keeps its name
      return `(${v[0]}, ${v[1]})`
    }
    case 'pulley':
      return `r = ${(it.r = Math.min(10, len(Math.hypot(p[0] - it.x, p[1] - it.y), 0.25, 0.3)))}`
    case 'circle':
      it.r = Math.min(30, len(Math.hypot(p[0] - it.x, p[1] - it.y), 0.1, 0.2))
      return `r = ${it.r}`
    case 'arc': case 'angle': {
      const a = F.norm360(deg(Math.atan2(p[1] - it.y, p[0] - it.x)))
      it[h] = free ? r2(a) : F.snapAngle(Math.round(a), fig, 3)
      it.r = Math.min(20, len(Math.hypot(p[0] - it.x, p[1] - it.y), 0.1, 0.3))
      return says(F.norm360(it.a2 - it.a1))
    }
    case 'lens':
      if (h === 'f') return `f = ${(it.f = Math.min(60, len(Math.abs(p[0] - it.x), 0.5)))}`
      it.h = Math.min(30, len(Math.abs(p[1] - it.y) * 2, 0.5, 1))
      return `${it.h}`
    case 'wave':
      if (h === 'len') return `${(it.len = Math.min(60, len(p[0] - it.x, 0.5, 1)))}`
      it.amp = Math.min(10, len(Math.abs(p[1] - it.y), 0.1, 0.1))
      it.lambda = Math.min(60, len((p[0] - it.x) * 4, 0.5))
      return `A = ${it.amp}, λ = ${it.lambda}`
  }
  return ''
}

// ---------------------------------------------------------------- the keyboard: [ ] turn, + − grow
// A new thing that is drawn from corner a to p fills what lies between them, in whatever direction the hand goes.
// o: the thing as a click would make it. Changes `it`; returns its size, as dragHandle does.
export function dragOut(fig, it, a, p, o, free = false) {
  const [sx, sy] = [0, 1].map((i) => (p[i] < a[i] ? -1 : 1))
  if (it.t !== 'poly') {
    const name = Object.keys(CORNERS).find((k) => CORNERS[k][0] === sx && CORNERS[k][1] === sy)
    const middle = it.t === 'part'
    const from = { ...o, x: a[0] + (middle ? (sx * o.w) / 2 : sx < 0 ? -o.w : 0), y: a[1] + (middle ? (sy * o.h) / 2 : sy < 0 ? -o.h : 0) }
    return dragHandle(fig, it, name, p, from, free)
  }
  const [x0, y0, x1, y1] = boxOf([o])
  const to1 = free ? p : p.map((v) => to(v, 0.5))
  const size = [0, 1].map((i) => Math.max(0.5, r2(Math.abs(to1[i] - a[i]))))
  if (o.reg) size.fill(Math.max(...size)) // a square
  const low = [0, 1].map((i) => a[i] - ([sx, sy][i] < 0 ? size[i] : 0))
  put(it, o.pts.map(([x, y]) => [low[0] + ((x - x0) / (x1 - x0)) * size[0], low[1] + ((y - y0) / (y1 - y0)) * size[1]]))
  return `${size[0]} × ${size[1]}`
}
// way: 1 counter-clockwise, −1 clockwise. True when the thing can be turned.
// stays: the end of a line that it turns about, else its middle
export function turn(fig, it, way, stays = '') {
  if (it.lock && it.t !== 'poly') return false
  switch (it.t) {
    case 'poly':
      put(it, turned(it.pts, way * 15))
      return true
    case 'arrow': {
      const list = F.snapAngles(fig)
      const cur = F.norm360(it.dir)
      it.dir = way > 0 ? list.find((a) => a > cur + 0.01) ?? list[0] : [...list].reverse().find((a) => a < cur - 0.01) ?? list.at(-1)
      return true
    }
    case 'pen': {
      const b = boxOf([it])
      it.pts = turned(it.pts, way * 15, [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]).map((p) => p.map(r2))
      return true
    }
    case 'body': case 'part': case 'picture':
      it.rot = r2(F.norm360((it.rot || 0) + way * 15))
      return true
    case 'incline':
      it.angle = Math.max(5, Math.min(80, Math.round((it.angle + way * 5) / 5) * 5))
      return true
    case 'arc': case 'angle':
      it.a1 = r2(F.norm360(it.a1 + way * 15))
      it.a2 = r2(F.norm360(it.a2 + way * 15))
      return true
    case 'line': case 'mirror': case 'interface': case 'spring': case 'comp': {
      // a component keeps to the grid points, so it turns a quarter at a time, around its first end
      const c = it.t === 'comp'
      const [cx, cy] = c || stays === 'p1' ? [it.x1, it.y1] : stays === 'p2' ? [it.x2, it.y2] : [(it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2]
      const [cos, sin] = c ? [0, way] : [Math.cos(rad(way * 15)), Math.sin(rad(way * 15))]
      for (const k of [1, 2]) {
        const [dx, dy] = [it['x' + k] - cx, it['y' + k] - cy]
        it['x' + k] = r2(cx + dx * cos - dy * sin)
        it['y' + k] = r2(cy + dx * sin + dy * cos)
      }
      return true
    }
  }
  return false
}
export function grow(it, way) {
  const add = (k, step, min) => (it[k] = Math.max(min, r2(it[k] + way * step)))
  switch (it.t) {
    case 'poly': {
      const c = F.centreOf(it.pts)
      const s = way > 0 ? 1.1 : 1 / 1.1
      if (Math.max(...it.pts.map((p) => dist(p, c))) * s < 0.5) return false
      put(it, it.pts.map((p) => [0, 1].map((k) => c[k] + (p[k] - c[k]) * s)))
      return true
    }
    case 'pen': {
      const b = boxOf([it])
      const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
      const s = way > 0 ? 1.1 : 1 / 1.1
      if (Math.max(b[2] - b[0], b[3] - b[1]) * s < 0.3) return false
      it.pts = it.pts.map((p) => [0, 1].map((k) => r2(c[k] + (p[k] - c[k]) * s)))
      return true
    }
    case 'picture': case 'graph': {
      const k = Math.min(60 / Math.max(it.w, it.h), way > 0 ? 1.1 : 1 / 1.1)
      if (Math.min(it.w, it.h) * k < 0.5) return false
      const { x, y } = centred(it)
      Object.assign(it, { w: r2(it.w * k), h: r2(it.h * k) })
      Object.assign(it, { x: r2(x - it.w / 2), y: r2(y - it.h / 2) })
      return true
    }
    case 'part': {
      const k = Math.min(40 / Math.max(it.w, it.h), way > 0 ? 1.1 : 1 / 1.1)
      if (Math.min(it.w, it.h) * k < 0.1 || Math.max(it.w, it.h) * k < 0.3) return false
      Object.assign(it, { w: Math.max(0.2, r2(it.w * k)), h: r2(it.h * k) })
      return true
    }
    case 'scale': add('w', 0.5, 2); return true
    case 'text':
      it.s = Math.max(8, Math.min(48, F.sizeOf(it) + way * 2))
      return true
    case 'arrow': case 'wave': add('len', 0.5, 0.5); return true
    case 'incline': add('len', 0.5, 1); return true
    case 'circle': case 'pulley': case 'arc': case 'angle': add('r', 0.1, 0.3); return true
    case 'lens': add('h', 0.5, 1); return true
    case 'body': {
      const k = it.w / it.h
      add('h', 0.2, 0.4)
      it.w = Math.max(0.4, r2(it.h * k))
      return true
    }
    case 'axes': add('w', 0.5, 2); add('h', 0.5, 2); return true
    case 'solid': add('w', 0.5, 0.6); add('h', 0.5, 0.6); return true
  }
  return false
}

// ---------------------------------------------------------------- moving and copying
export function shifted(o, dx, dy) {
  for (const k of ['x', 'x1', 'x2']) if (k in o) o[k] = r2(o[k] + dx)
  for (const k of ['y', 'y1', 'y2']) if (k in o) o[k] = r2(o[k] + dy)
  if (o.pts && o.t !== 'data') o.pts = o.pts.map((p) => (o.t === 'poly' ? [r4(p[0] + dx), r4(p[1] + dy)] : [r2(p[0] + dx), r2(p[1] + dy)]))
  return o
}
// what moves when these are dragged: points, a fitted line and a function's curve are held by their axes, and a slope carries its bodies
export function movers(fig, ids) {
  const byId = byIdOf(fig)
  const out = new Set()
  for (const id of ids) {
    const it = byId.get(id)
    if (!it) continue
    out.add(it.axes || id)
    for (const r of riders(fig, id)) out.add(r.id)
  }
  return [...out]
}
// ---------------------------------------------------------------- turning and mirroring, one thing or many
// the places that say where a thing is
function spotsOf(it) {
  if (it.pts && it.t !== 'data') return it.pts
  if ('x1' in it) return [[it.x1, it.y1], [it.x2, it.y2]]
  if (it.t === 'axes' || it.t === 'solid' || it.t === 'graph') return [[it.x, it.y], [it.x + it.w, it.y + it.h]]
  if (it.t === 'incline') return cornersOf(it)
  if (it.t === 'wave') return [[it.x, it.y], [it.x + it.len, it.y]]
  if (it.t === 'scale') return [[it.x, it.y], [it.x + it.w, it.y]]
  if (it.t === 'key') {
    const [a, b, c, d] = boxOfKey(it)
    return [[a, b], [c, d]]
  }
  if (it.t === 'part' || it.t === 'picture') return Object.values(CORNERS).map(([a, b]) => bodyCorner(it.t === 'part' ? it : centred(it), a, b))
  if (['circle', 'pulley', 'body'].includes(it.t)) {
    const [w, h] = it.r ? [it.r, it.r] : [it.w / 2, it.h / 2]
    return [[it.x - w, it.y - h], [it.x + w, it.y + h]]
  }
  if (it.t === 'arrow') return it.from ? [] : [[it.x, it.y], F.arrowEnd(it, new Map())]
  return 'x' in it ? [[it.x, it.y]] : []
}
export function boxOf(items) {
  const all = items.flatMap(spotsOf)
  if (!all.length) return null
  const [X, Y] = [0, 1].map((k) => all.map((p) => p[k]))
  return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]
}
const onGrid = (items) => items.some((i) => i.t === 'comp' || i.t === 'wire')
// what turns or is mirrored together with these: what moves with them, and for a mirror the arrows of the bodies
export function together(fig, ids, withArrows = false) {
  const out = new Set([...ids.filter((id) => fig.items.some((i) => i.id === id && i.t === 'arrow')), ...movers(fig, ids)])
  if (withArrows) for (const i of fig.items) if (out.has(i.from)) out.add(i.id)
  return [...out]
}
// the point a group turns about; circuits turn about a grid point, so that their wires still meet
export function pivotOf(items) {
  const b = boxOf(items)
  if (!b) return null
  const c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
  return onGrid(items) ? c.map(Math.round) : c
}
// how far a group turns for this wish: circuits in quarters, the rest at the common angles
export const turnStep = (items, a, free = false) => (onGrid(items) ? Math.round(a / 90) * 90 : niceAngle(a, free))
const place = (it, map) => {
  const r = it.t === 'poly' ? r4 : r2
  if (it.pts && it.t !== 'data') it.pts = it.pts.map((p) => map(p).map(r))
  else if ('x1' in it) {
    ;[it.x1, it.y1] = map([it.x1, it.y1]).map(r)
    ;[it.x2, it.y2] = map([it.x2, it.y2]).map(r)
  } else if ('x' in it) {
    // what always stands upright goes to its new place as it is
    const b = boxOf([it])
    const c = ['axes', 'solid', 'incline', 'wave', 'scale', 'picture', 'graph'].includes(it.t) ? [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] : [it.x, it.y]
    const [x, y] = map(c)
    it.x = r(it.x + x - c[0])
    it.y = r(it.y + y - c[1])
  }
}
// Turns items (copies of how they were) by a degrees about c.
export function spin(items, a, c) {
  const [cos, sin] = Math.abs(a % 90) < 1e-9 ? [Math.round(Math.cos(rad(a))), Math.round(Math.sin(rad(a)))] : [Math.cos(rad(a)), Math.sin(rad(a))]
  for (const it of items) {
    if (c) place(it, ([x, y]) => [c[0] + (x - c[0]) * cos - (y - c[1]) * sin, c[1] + (x - c[0]) * sin + (y - c[1]) * cos])
    if (['body', 'part', 'picture'].includes(it.t)) it.rot = r2(F.norm360((it.rot || 0) + a))
    if (it.t === 'arrow') it.dir = r2(F.norm360(it.dir + a))
    if (it.lp) it.lp = [it.lp[0] * cos - it.lp[1] * sin, it.lp[0] * sin + it.lp[1] * cos].map(r2)
    if ('a1' in it) for (const k of ['a1', 'a2']) it[k] = r2(F.norm360(it[k] + a))
  }
  return items
}
// a part seen in a mirror that stands at angle a: its drawing is turned over, and turned
const turnOver = (it, a) => {
  it.rot = r2(F.norm360(2 * a - (it.rot || 0) + 180))
  const k = it.kind === 'three' ? 'ra' : 'flip' // (of three directions the first points the other way)
  it[k] ? delete it[k] : (it[k] = k === 'ra' ? 1 : true)
}
// The mirror image of items (copies) in the line through p and q.
export function reflect(items, p, q) {
  const a = dirOf(p, q)
  const [c, s] = [Math.cos(rad(2 * a)), Math.sin(rad(2 * a))]
  const over = (d) => r2(F.norm360(2 * a - d))
  for (const it of items) {
    place(it, ([x, y]) => [p[0] + (x - p[0]) * c + (y - p[1]) * s, p[1] + (x - p[0]) * s - (y - p[1]) * c])
    if (it.t === 'body' || it.t === 'picture') it.rot = over(it.rot || 0) // (a picture is never turned over: its words would be lost)
    if (it.t === 'part') turnOver(it, a)
    if (it.t === 'arrow') it.dir = over(it.dir)
    if (it.lp) it.lp = [it.lp[0] * c + it.lp[1] * s, it.lp[0] * s - it.lp[1] * c].map(r2)
    if (it.t === 'arc' && it.ends) it.ends = 3 - it.ends
    if ('a1' in it) [it.a1, it.a2] = [over(it.a2), over(it.a1)]
    if (it.t === 'incline' && F.angDiff(a, 90) % 180 < 1) it.left ? delete it.left : (it.left = true)
    if (['line', 'mirror', 'interface'].includes(it.t)) [it.x1, it.y1, it.x2, it.y2] = [it.x2, it.y2, it.x1, it.y1]
  }
  return items
}
// The mirror image of items in the middle line of all of them: left to right, or (down) upside down. ties: the
// figure's, which go on holding the same places (the two ends of a line change their names).
export function flip(items, down = false, ties = []) {
  const b = boxOf(items)
  const c = b ? [b[0] + b[2], b[1] + b[3]] : [0, 0]
  // What begins on the grid is on it in the mirror too, or moving it by whole steps never brings it back to a point. Of
  // two places as near it takes the one that a second mirroring undoes.
  const k = down ? 1 : 0
  const begins = items.flatMap((it) => (it.t === 'arrow' ? (it.from ? [] : [[it.x, it.y]]) : spotsOf(it))).map((p) => p[k]).filter((v) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-6)
  if (b && begins.length && !ties.some((t) => items.some((i) => i.id === t[0] || i.id === t[2]))) {
    const v = c[k] * 2
    const tie = Math.abs(v - Math.floor(v) - 0.5) < 1e-3
    c[k] = (tie ? (c[k] > 2 * begins[0] ? Math.ceil(v) : Math.floor(v)) : Math.round(v)) / 2
  }
  const held = b ? ties.flatMap((t) => [0, 2].flatMap((k) => {
    const it = items.find((i) => i.id === t[k])
    const p = it && placesOf(it).find((x) => x.name === t[k + 1])
    return p ? [{ t, k, it, kind: p.kind, at: down ? [p.at[0], c[1] - p.at[1]] : [c[0] - p.at[0], p.at[1]] }] : []
  })) : []
  const dir = (a) => r2(F.norm360((down ? 0 : 180) - a))
  for (const it of items) {
    if (b) place(it, ([x, y]) => (down ? [x, c[1] - y] : [c[0] - x, y]))
    if (it.t === 'body' || it.t === 'picture') it.rot = r2(F.norm360(-(it.rot || 0)))
    if (it.t === 'part') turnOver(it, down ? 0 : 90)
    if (it.t === 'arc' && it.ends) it.ends = 3 - it.ends
    if (it.t === 'arrow') it.dir = dir(it.dir)
    if (it.lp) it.lp = down ? [it.lp[0], r2(-it.lp[1])] : [r2(-it.lp[0]), it.lp[1]]
    if ('a1' in it) [it.a1, it.a2] = [dir(it.a2), dir(it.a1)]
    if (it.t === 'incline' && !down) it.left ? delete it.left : (it.left = true)
    // the hatching, or each medium, stays on its own side of the line
    if (['line', 'mirror', 'interface'].includes(it.t)) [it.x1, it.y1, it.x2, it.y2] = [it.x2, it.y2, it.x1, it.y1]
  }
  for (const h of held) h.t[h.k + 1] = placesOf(h.it).filter((x) => x.kind === h.kind).sort((x, y) => dist(x.at, h.at) - dist(y.at, h.at))[0].name
  return items
}
// the thing at p when nothing is right under the pointer: inside a circle, a slope or a pair of axes
export function insideOf(fig, p) {
  for (const i of [...fig.items].reverse()) {
    if (i.t === 'poly' && F.insidePoly(i.pts, p)) return i.id
    if (['circle', 'pulley'].includes(i.t) && Math.hypot(p[0] - i.x, p[1] - i.y) <= i.r) return i.id
    if (i.t === 'part') {
      const [dx, dy, a] = [p[0] - i.x, p[1] - i.y, rad(i.rot || 0)]
      if (Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) <= i.w / 2 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) <= i.h / 2) return i.id
    }
    if (i.t === 'pen' && i.close && F.insidePoly(i.bent ? i.pts : F.along(i.pts, true), p)) return i.id
    if (i.t === 'arc' && i.pie && Math.hypot(p[0] - i.x, p[1] - i.y) <= i.r && F.norm360(dirOf([i.x, i.y], p) - i.a1) <= F.norm360(i.a2 - i.a1)) return i.id
    if (i.t === 'solid' && p[0] >= i.x && p[0] <= i.x + i.w && p[1] >= i.y && p[1] <= i.y + i.h) return i.id
    if (i.t === 'incline') {
      const [t, d] = onSeat(seats({ items: [i] })[0], p[0], p[1])
      if (t >= 0 && d <= 0 && p[1] >= i.y && p[0] >= i.x && p[0] <= i.x + i.len) return i.id
    }
  }
  const a = fig.items.find((i) => i.t === 'axes' && p[0] >= i.x && p[0] <= i.x + i.w && p[1] >= i.y && p[1] <= i.y + i.h)
  if (a) return a.id
  // a picture lies under everything, and a graph over the pictures
  return [...fig.items.filter((i) => i.t === 'picture'), ...fig.items.filter((i) => i.t === 'graph')].reverse().find((i) => {
    const [m, t] = [centred(i), rad(i.rot || 0)]
    const [dx, dy] = [p[0] - m.x, p[1] - m.y]
    return Math.abs(dx * Math.cos(t) + dy * Math.sin(t)) <= i.w / 2 && Math.abs(dy * Math.cos(t) - dx * Math.sin(t)) <= i.h / 2
  })?.id || null
}

// ---------------------------------------------------------------- constructions: what they make is an ordinary line or point
// the straight pieces of a figure: lines, sides, rays, arrows
export function segmentsOf(fig) {
  const byId = byIdOf(fig)
  return fig.items.flatMap((it) => {
    if (['line', 'mirror', 'interface'].includes(it.t)) return [{ it, a: [it.x1, it.y1], b: [it.x2, it.y2] }]
    if (it.t === 'arrow') return [{ it, a: F.arrowStart(it, byId), b: F.arrowEnd(it, byId) }]
    if (it.t === 'ray') return it.pts.slice(1).map((b, k) => ({ it, a: it.pts[k], b }))
    const cs = cornersOf(it)
    return cs.map((a, k) => ({ it, a, b: cs[(k + 1) % cs.length] }))
  }).filter((s) => dist(s.a, s.b) > 0.05)
}
// the foot of p on the line through a segment, and how far along the segment it is (0 to 1)
const footOn = ({ a, b }, p) => {
  const L = dist(a, b)
  const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (L * L)
  return { t, at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])] }
}
const farFrom = (s, p) => dist(p, footOn(s, p).t <= 0 ? s.a : footOn(s, p).t >= 1 ? s.b : footOn(s, p).at)
export function segmentNear(fig, p, reach = 0.4) {
  return segmentsOf(fig).map((s) => ({ ...s, d: farFrom(s, p) })).filter((s) => s.d <= reach).sort((s, q) => s.d - q.d)[0] || null
}
const wheelNear = (fig, p) => fig.items.filter((i) => ['circle', 'pulley'].includes(i.t)).map((i) => ({ i, d: Math.abs(dist(p, [i.x, i.y]) - i.r) })).filter(({ i, d }) => d <= 0.4 || dist(p, [i.x, i.y]) < i.r).sort((a, b) => a.d - b.d)[0]?.i
// where two straight pieces meet near p: { at, ways: the two directions away from it }
function meeting(fig, p) {
  const near = segmentsOf(fig).map((s) => ({ ...s, d: farFrom(s, p) })).filter((s) => s.d <= 0.9).sort((s, q) => s.d - q.d).slice(0, 8)
  let best = null
  near.forEach((s, i) => near.slice(i + 1).forEach((q) => {
    const [u, v] = [s, q].map((x) => [x.b[0] - x.a[0], x.b[1] - x.a[1]])
    const det = u[0] * v[1] - u[1] * v[0]
    if (Math.abs(det) < 1e-6 * dist(s.a, s.b) * dist(q.a, q.b)) return
    const t = ((q.a[0] - s.a[0]) * v[1] - (q.a[1] - s.a[1]) * v[0]) / det
    const at = [s.a[0] + t * u[0], s.a[1] + t * u[1]]
    if (dist(at, p) > 0.9 || (best && dist(at, p) >= best.d) || farFrom(s, at) > 0.06 || farFrom(q, at) > 0.06) return
    // where the lines cross, the side that was pressed
    const way = (x) => {
      const ends = [x.a, x.b].filter((e) => dist(e, at) > 0.1)
      const dirs = ends.map((e) => dirOf(at, e))
      return dirs.sort((m, n) => F.angDiff(m, dirOf(at, p)) - F.angDiff(n, dirOf(at, p)))[0]
    }
    best = { at, ways: [way(s), way(q)], d: dist(at, p) }
  }))
  return best
}
const asLine = (a, b, more = {}) => ({ t: 'line', x1: r2(a[0]), y1: r2(a[1]), x2: r2(b[0]), y2: r2(b[1]), ...more })
export const MAKES = ['midpoint', 'perp', 'para', 'bisector', 'anglebisector', 'touching', 'reflect']
// What a construction makes of the places that were pressed. -> { items } when it is done, { more: true, show: the
// piece it holds } when it needs another place, { no: why not }.
export function construct(fig, tool, pressed, sels = []) {
  const p = pressed[0]
  const q = pressed[1] && (magnet(fig, pressed[1])?.at || pressed[1].map((v) => to(v, 0.5)))
  const seg = segmentNear(fig, p)
  if (tool === 'midpoint' || tool === 'bisector') {
    const end = magnet(fig, p)
    const s = seg && !(end?.kind === 'end' && tool === 'midpoint') ? seg : pressed[1] ? { a: end?.at || p.map((v) => to(v, 0.5)), b: q } : null
    if (!s) return { more: true, at: end?.at || p.map((v) => to(v, 0.5)) }
    const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2]
    if (dist(s.a, s.b) < 0.05) return { no: 'Two different places are needed.' }
    if (tool === 'midpoint') return { items: [{ t: 'point', x: r2(m[0]), y: r2(m[1]) }] }
    const [n, half] = [dirOf(s.a, s.b) + 90, Math.max(1, Math.min(3, dist(s.a, s.b) * 0.45))]
    return { items: [asLine(polar(...m, -half, n), polar(...m, half, n))] }
  }
  if (tool === 'perp' || tool === 'para') {
    if (!seg) return { no: 'Press a line or a side first.' }
    if (!q) return { more: true, show: seg }
    const { at } = footOn(seg, q)
    if (tool === 'para') {
      const by = [q[0] - at[0], q[1] - at[1]]
      if (Math.hypot(...by) < 0.05) return { no: 'Press a place beside the line.' }
      return { items: [asLine([seg.a[0] + by[0], seg.a[1] + by[1]], [seg.b[0] + by[0], seg.b[1] + by[1]])] }
    }
    const n = dirOf(seg.a, seg.b) + 90
    return { items: [dist(at, q) > 0.2 ? asLine(at, q) : asLine(polar(...at, -1.5, n), polar(...at, 1.5, n))] }
  }
  if (tool === 'anglebisector') {
    const m = meeting(fig, p)
    if (!m) return { no: 'Press where two lines or sides meet.' }
    const [a, b] = m.ways
    const mid = F.norm360(b - a) < 180 ? a + F.norm360(b - a) / 2 : b + F.norm360(a - b) / 2
    return { items: [asLine(m.at, polar(...m.at, 3, mid))] }
  }
  if (tool === 'touching') {
    const c = wheelNear(fig, p)
    if (!c) return { no: 'Press a circle first.' }
    if (!pressed[1]) return { more: true, show: { circle: c } }
    const d = dist([c.x, c.y], pressed[1])
    const far = dist([c.x, c.y], q)
    // from a place outside there are two; at the rim there is one
    if (d > c.r + 0.35 && far > c.r) {
      const [way, open, L] = [dirOf([c.x, c.y], q), deg(Math.acos(c.r / far)), Math.sqrt(far * far - c.r * c.r)]
      return { items: [1, -1].map((s) => {
        const on = polar(c.x, c.y, c.r, way + s * open)
        const k = 1 + Math.min(1, 0.8 / L)
        return asLine(q, [q[0] + (on[0] - q[0]) * k, q[1] + (on[1] - q[1]) * k])
      }) }
    }
    const way = d < 0.05 ? 90 : niceAngle(F.norm360(dirOf([c.x, c.y], pressed[1])))
    const on = polar(c.x, c.y, c.r, way)
    const half = Math.max(1.5, c.r)
    return { items: [asLine(polar(...on, -half, way + 90), polar(...on, half, way + 90))] }
  }
  // the mirror image: of what is selected, or of the thing pressed first
  const line = seg
  if (!sels.length) return { no: 'Press what to mirror first.' }
  if (!line) return { no: 'Press the line to mirror it in.' }
  const ids = together(fig, sels, true).filter((id) => id !== line.it.id)
  if (!ids.length) return { no: 'Press the line to mirror it in.' }
  return { items: reflect(structuredClone(fig.items.filter((i) => ids.includes(i.id))), line.a, line.b) }
}
