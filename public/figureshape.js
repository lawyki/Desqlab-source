// How the things of a figure (public/figure.js) are taken hold of in the Figure editor (public/figureui.js): the size
// a new one starts with, the handles each has, what dragging a handle does, turning and growing from the keyboard, and
// the seat of a body on a slope or a surface. Grid units with y up, degrees counter-clockwise. No DOM: tested in Node.

import * as F from './figure.js'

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
  angle: { a1: 0, a2: 30, r: 1 },
  arc: { r: 1, a1: 0, a2: 90 },
  circle: { r: 0.8 },
  text: { text: 'text' },
  axes: { w: 6, h: 4, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 10, ymin: 0, ymax: 10 },
  lens: { h: 3, kind: 'convex', f: 2 },
  wave: { len: 6, amp: 0.6, lambda: 2 },
}
export const START_LENGTH = { line: 3, mirror: 2, interface: 4, comp: 2, arrow: 1.5 }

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
// the bodies on an incline or a surface, with what is needed to put them back on it after it changed
export function riders(fig, id) {
  const base = seats(fig).find((s) => s.id === id)
  if (!base) return []
  return fig.items.filter((b) => b.t === 'body' && seatOf(fig, b)?.id === id).map((b) => {
    // the arrows drawn along or across the slope turn with it
    const arrows = fig.items.filter((a) => a.t === 'arrow' && a.from === b.id).flatMap((a) => {
      const off = [0, 90, 180, 270].find((k) => F.angDiff(a.dir, base.dir + k) < 0.5)
      const upright = [0, 90, 180, 270].some((k) => F.angDiff(a.dir, k) < 0.5)
      return off === undefined || upright ? [] : [{ id: a.id, off: a.dir - base.dir }]
    })
    return { id: b.id, part: onSeat(base, b.x, b.y)[0] / (base.L || 1), nrm: F.norm360(base.nrm - base.dir), arrows }
  })
}
export function reseat(fig, id, list) {
  const s = seats(fig).find((x) => x.id === id)
  if (!s) return
  const byId = byIdOf(fig)
  for (const r of list) {
    const b = byId.get(r.id)
    if (b) sit(b, s, r.part * s.L)
    // the slope turned over to the other side: what pointed away from it still does
    const flip = F.angDiff(r.nrm, F.norm360(s.nrm - s.dir)) > 1
    for (const a of r.arrows) if (byId.get(a.id)) byId.get(a.id).dir = r2(F.norm360(s.dir + (flip ? -a.off : a.off)))
  }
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
export function handlesOf(fig, it, px = 1 / 24) {
  const h = (name, p, kind = 'size') => ({ h: name, x: p[0], y: p[1], kind })
  switch (it.t) {
    case 'body': {
      const top = bodyCorner(it, 0, 1, 26 * px)
      return [...Object.entries(CORNERS).map(([k, [sx, sy]]) => h(k, bodyCorner(it, sx, sy, 6 * px))), { ...h('turn', top, 'turn'), stem: bodyCorner(it, 0, 1) }]
    }
    case 'axes':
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
    case 'line': case 'mirror': case 'interface': case 'comp':
      return [h('p1', [it.x1, it.y1], 'end'), h('p2', [it.x2, it.y2], 'end')]
    case 'wire': case 'ray':
      return it.pts.map((p, k) => h('pt' + k, p, 'end'))
    case 'data': {
      const a = fig.items.find((i) => i.id === it.axes)
      return a ? it.pts.map((p, k) => h('pt' + k, F.toFig(a, p[0], p[1]), 'end')) : []
    }
    case 'circle':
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
// Changes `it`; returns what it measures now, to write beside the pointer.
export function dragHandle(fig, it, h, p, o, free = false) {
  const step = it.t === 'comp' || it.t === 'wire' ? 1 : 0.5
  const q = free ? p.map(r2) : p.map((v) => to(v, step))
  const len = (v, s = 0.5, min = s) => Math.max(min, free ? r2(v) : to(v, s))
  switch (it.t) {
    case 'body': {
      if (h === 'turn') {
        const a = deg(Math.atan2(p[1] - o.y, p[0] - o.x)) - 90
        it.rot = r2(F.norm360(niceAngle(F.norm360(a), free)))
        return `${it.rot > 180 ? it.rot - 360 : it.rot}°`
      }
      // the opposite corner stays where it is
      const [sx, sy] = CORNERS[h]
      const [ax, ay] = bodyCorner(o, -sx, -sy)
      const [c, s] = [Math.cos(rad(o.rot || 0)), Math.sin(rad(o.rot || 0))]
      const [dx, dy] = [p[0] - ax, p[1] - ay]
      it.w = Math.min(20, len(sx * (dx * c + dy * s), 0.2, 0.4))
      it.h = Math.min(20, len(sy * (-dx * s + dy * c), 0.2, 0.4))
      const [mx, my] = [(sx * it.w) / 2, (sy * it.h) / 2]
      it.x = r2(ax + mx * c - my * s)
      it.y = r2(ay + mx * s + my * c)
      return `${it.w} × ${it.h}`
    }
    case 'axes': {
      const [sx, sy] = CORNERS[h]
      const [ax, ay] = [sx > 0 ? o.x : o.x + o.w, sy > 0 ? o.y : o.y + o.h]
      it.w = Math.min(58, len(sx * (q[0] - ax), 0.5, 2))
      it.h = Math.min(38, len(sy * (q[1] - ay), 0.5, 2))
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
      it.len = Math.min(60, len(Math.abs(dx), 0.5, 1))
      if (h === 'top') it.angle = Math.max(1, Math.min(80, niceAngle(deg(Math.atan2(p[1] - low[1], Math.max(0.01, Math.abs(dx)))), free)))
      it.x = r2(it.left ? low[0] - it.len : low[0])
      return h === 'top' ? `${it.angle}°` : `${it.len}`
    }
    case 'arrow': {
      if (h === 'tail') {
        const end = F.arrowEnd(o, new Map())
        it.x = q[0]
        it.y = q[1]
        const [dx, dy] = [end[0] - it.x, end[1] - it.y]
        it.dir = r2(F.norm360(free ? deg(Math.atan2(dy, dx)) : F.snapAngle(deg(Math.atan2(dy, dx)), fig)))
        it.len = len(Math.hypot(dx, dy))
      } else {
        const s = F.arrowStart(it, byIdOf(fig))
        const a = deg(Math.atan2(p[1] - s[1], p[0] - s[0]))
        it.dir = free ? r2(F.norm360(a)) : F.snapAngle(a, fig)
        if (h === 'tip') it.len = len(Math.hypot(p[0] - s[0], p[1] - s[1]), 0.5, free ? 0.2 : 0.5)
      }
      return `${Math.round(it.dir * 10) / 10}°, ${it.len}`
    }
    case 'line': case 'mirror': case 'interface': case 'comp': {
      const k = h === 'p1' ? 1 : 2
      it['x' + k] = q[0]
      it['y' + k] = q[1]
      const [dx, dy] = [it.x2 - it.x1, it.y2 - it.y1]
      return dx || dy ? `${Math.round(F.norm360(deg(Math.atan2(dy, dx))) * 10) / 10}°, ${r2(Math.hypot(dx, dy))}` : ''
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
    case 'circle':
      it.r = Math.min(30, len(Math.hypot(p[0] - it.x, p[1] - it.y), 0.1, 0.2))
      return `r = ${it.r}`
    case 'arc': case 'angle': {
      const a = F.norm360(deg(Math.atan2(p[1] - it.y, p[0] - it.x)))
      it[h] = free ? r2(a) : F.snapAngle(Math.round(a), fig, 3)
      it.r = Math.min(20, len(Math.hypot(p[0] - it.x, p[1] - it.y), 0.1, 0.3))
      return `${r2(F.norm360(it.a2 - it.a1))}°`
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
// way: 1 counter-clockwise, −1 clockwise. True when the thing can be turned.
export function turn(fig, it, way) {
  switch (it.t) {
    case 'arrow': {
      const list = F.snapAngles(fig)
      const cur = F.norm360(it.dir)
      it.dir = way > 0 ? list.find((a) => a > cur + 0.01) ?? list[0] : [...list].reverse().find((a) => a < cur - 0.01) ?? list.at(-1)
      return true
    }
    case 'body':
      it.rot = r2(F.norm360((it.rot || 0) + way * 15))
      return true
    case 'incline':
      it.angle = Math.max(5, Math.min(80, Math.round((it.angle + way * 5) / 5) * 5))
      return true
    case 'arc': case 'angle':
      it.a1 = r2(F.norm360(it.a1 + way * 15))
      it.a2 = r2(F.norm360(it.a2 + way * 15))
      return true
    case 'line': case 'mirror': case 'interface': case 'comp': {
      // a component keeps to the grid points, so it turns a quarter at a time, around its first end
      const c = it.t === 'comp'
      const [cx, cy] = c ? [it.x1, it.y1] : [(it.x1 + it.x2) / 2, (it.y1 + it.y2) / 2]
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
    case 'arrow': case 'wave': add('len', 0.5, 0.5); return true
    case 'incline': add('len', 0.5, 1); return true
    case 'circle': case 'arc': case 'angle': add('r', 0.1, 0.3); return true
    case 'lens': add('h', 0.5, 1); return true
    case 'body': {
      const k = it.w / it.h
      add('h', 0.2, 0.4)
      it.w = Math.max(0.4, r2(it.h * k))
      return true
    }
    case 'axes': add('w', 0.5, 2); add('h', 0.5, 2); return true
  }
  return false
}

// ---------------------------------------------------------------- moving and copying
export function shifted(o, dx, dy) {
  for (const k of ['x', 'x1', 'x2']) if (k in o) o[k] = r2(o[k] + dx)
  for (const k of ['y', 'y1', 'y2']) if (k in o) o[k] = r2(o[k] + dy)
  if (o.pts && o.t !== 'data') o.pts = o.pts.map((p) => [r2(p[0] + dx), r2(p[1] + dy)])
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
// the thing at p when nothing is right under the pointer: inside a circle, a slope or a pair of axes
export function insideOf(fig, p) {
  for (const i of [...fig.items].reverse()) {
    if (i.t === 'circle' && Math.hypot(p[0] - i.x, p[1] - i.y) <= i.r) return i.id
    if (i.t === 'incline') {
      const [t, d] = onSeat(seats({ items: [i] })[0], p[0], p[1])
      if (t >= 0 && d <= 0 && p[1] >= i.y && p[0] >= i.x && p[0] <= i.x + i.len) return i.id
    }
  }
  const a = fig.items.find((i) => i.t === 'axes' && p[0] >= i.x && p[0] <= i.x + i.w && p[1] >= i.y && p[1] <= i.y + i.h)
  return a?.id || null
}
