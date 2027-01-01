// The frame of a graph in the answer: around what is drawn, from zero when nothing is negative, with whole steps at its
// ends. While a graph is drawn the paper is moved and zoomed freely, and that view is nobody's choice of a frame. An end
// that was typed (axes.set) stays. The same graph framed again gives the same frame. No DOM.
import * as F from './figure.js'
import { spanOf } from './cases.js'
import { outline } from './planecurve.js'
import { closedAt, formAt, hidden } from './graphgeo.js'
import { isCurved, reach } from './graphforms.js'

const p6 = (v) => Number(v.toPrecision(12)) + 0
const ENDS = [['xmin', 'xmax', 'sx'], ['ymin', 'ymax', 'sy']]

// what is drawn, in the axes' numbers: xs, ys; fns: functions { at, lo, hi } to be followed over the frame
function drawn(f, a) {
  const of = (t) => f.items.filter((i) => i.t === t && i.axes === a.id)
  const [xs, ys] = [[], []]
  const put = (p) => p && p.every(Number.isFinite) && (xs.push(p[0]), ys.push(p[1]))
  const fns = []
  const edge = {} // the sides of the view that a curve or an area of an equation runs out of
  const past = [false, false] // something goes on past what was set, to the left and to the right
  const data = of('data')[0]
  data?.pts.forEach(put)
  for (const q of of('picture')) put([q.x, q.y]), put([q.x + q.w, q.y + q.h])
  if (data?.join && data.pts.length > 1) {
    const T = F.throughOf(data)
    if (T) fns.push({ at: T.at, lo: T.lo, hi: T.hi })
  }
  for (const c of of('curve')) {
    const r = c.off ? null : F.curveOf(c, a)
    if (r?.plane) {
      const view = { x0: a.xmin, x1: a.xmax, y0: a.ymin, y1: a.ymax, w: 400, h: 400 }
      const { lines, fill } = outline(r.plane, view, c)
      for (const l of [...lines.map((q) => q.pts), ...fill]) for (const [k, p] of l.entries()) if (k % 3 === 0 || k === l.length - 1) {
        // what runs out of the view goes on: the view ends where it did
        if (p[0] <= a.xmin) edge.xmin = true
        else if (p[0] >= a.xmax) edge.xmax = true
        if (p[1] <= a.ymin) edge.ymin = true
        else if (p[1] >= a.ymax) edge.ymax = true
        put(p)
      }
    } else if (r?.turn) {
      // over what is seen of its own axis, a little less at its open ends: the frame stays then, and does not grow each time
      const rim = 0.06 * (a.ymax - a.ymin)
      const [lo, hi] = [Math.max(a.ymin + rim, c.from ?? -Infinity), Math.min(a.ymax - rim, c.to ?? Infinity)]
      for (let i = 0; i <= 40 && hi > lo; i++) if (((x) => x >= a.xmin && x <= a.xmax)(r.turn(lo + ((hi - lo) * i) / 40))) put([r.turn(lo + ((hi - lo) * i) / 40), lo + ((hi - lo) * i) / 40])
    } else if (r?.vertical != null) xs.push(r.vertical)
    else if (r) {
      const [lo, hi] = spanOf(r.at)
      fns.push({ at: r.at, lo: Math.max(lo, c.from ?? -Infinity), hi: Math.min(hi, c.to ?? Infinity) })
    }
  }
  for (const q of [...of('area'), ...of('tangent')]) xs.push(...[q.from, q.to, q.x].filter(Number.isFinite))
  for (const geo of of('geo')) {
    const places = F.geoPlaces(geo, f)
    const graphs = F.graphsIn(geo, f)
    places.forEach((p, i) => hidden(geo.nodes[i], geo.nodes) || put(p))
    for (const s of geo.shapes) {
      const o = places[s.n[0]]
      if (['line', 'perp', 'par', 'half', 'bis'].includes(s.k)) past.fill(true)
      else if (s.k === 'ray' && o && places[s.n[1]]) past[places[s.n[1]][0] < o[0] ? 0 : 1] = true
      if (s.k === 'pen') for (let i = 0; i < s.p.length; i += 2) put([s.p[i], s.p[i + 1]])
      if (!o) continue
      if (isCurved(s)) {
        const form = formAt(s, places)
        if (form) reach(form).forEach(put)
        if (form?.conic && form.conic !== 'ell') past.fill(true)
      }
      if (s.k === 'area') closedAt(geo, places, o, graphs, a, s.w)?.outline?.forEach(put)
      // (words go to the right of their place)
      if (s.k === 'text') xs.push(o[0] + ((s.l.length * 7) / (a.w * F.UNIT)) * Math.max(...xs.map(Math.abs)))
    }
  }
  const fit = of('fit')[0]
  const T = fit && F.throughOf(fit)
  if (T) {
    fns.push({ at: T.at, lo: T.lo, hi: T.hi, fit: true })
    past[0] ||= T.lo === -Infinity
    past[1] ||= T.hi === Infinity
  }
  return { xs, ys, fns, past, edge }
}

// The two ends of an axis around vs. stepAt(how long it is): its squares; low, high: ends that stay as they are; zero: zero belongs to it
function around(vs, [lo, hi], stepAt, zero, low, high) {
  let [min, max] = [Math.min(...vs), Math.max(...vs)]
  if (zero) (min = Math.min(min, 0)), (max = Math.max(max, 0))
  if (low) min = lo
  if (high) max = hi
  // a single place says nothing about a scale
  if (!(max - min > 1e-9 * Math.max(Math.abs(max), Math.abs(min)))) return [lo, hi]
  const wide = max - min
  const stays = (end, v, s) => {
    const gap = Math.abs(end - v) / wide
    return gap >= 0.03 && gap <= 0.35 && Math.abs(end / s - Math.round(end / s)) < 1e-6
  }
  let [l, h] = [min, max]
  let s = stepAt(wide)
  for (let i = 0; i < 4; i++) {
    l = low || (zero && min === 0) ? min : lo < min && stays(lo, min, s) ? lo : Math.floor((min - 0.05 * wide) / s + 1e-6) * s
    h = high || (zero && max === 0) ? max : hi > max && stays(hi, max, s) ? hi : Math.ceil((max + 0.05 * wide) / s - 1e-6) * s
    const next = stepAt(h - l)
    if (next === s) break
    s = next
  }
  // room alone never takes an axis across zero
  if (!low && min >= 0) l = Math.max(l, 0)
  if (!high && max <= 0) h = Math.min(h, 0)
  return [p6(l), p6(h)]
}

// A function without an end fills any view. Where something happens on it: zeros, turning points and crossings, as far as
// they were seen. A wave has them all the way: then the middle is enough.
function happens(fns, a) {
  const n = 960
  const xs = Array.from({ length: n + 1 }, (_, i) => a.xmin + ((a.xmax - a.xmin) * i) / n)
  const all = fns.map((c) => xs.map((x) => (x >= c.lo && x <= c.hi ? c.at(x) : NaN)))
  const out = []
  const zeros = (ys, value) => {
    for (let i = 0; i < n; i++) if (ys[i] === 0 ? ys[i + 1] !== 0 && ys[i - 1] !== 0 : ys[i] * ys[i + 1] < 0) out.push([xs[i], value[i]])
  }
  all.forEach((ys, k) => {
    // where a function jumps from one side to the other, as 1/(x-1) does, it has no zero
    const at = fns[k].at
    const jumps = (i) => {
      let [l, h] = [xs[i], xs[i + 1]]
      for (let n = 0; n < 24; n++) {
        const m = (l + h) / 2
        at(m) * ys[i] > 0 ? (l = m) : (h = m)
      }
      return !(Math.abs(at(l)) <= Math.abs(ys[i]) || Math.abs(at(h)) <= Math.abs(ys[i + 1]))
    }
    const torn = ys.map((y, i) => y * ys[i + 1] < 0 && (!Number.isFinite(y * ys[i + 1]) || jumps(i)))
    // (exactly 0: the tiny height of the sample beside it once passed for all that happens, and the frame was that thin)
    zeros(ys.map((y, i) => (torn[i] ? NaN : y)), ys.map(() => 0))
    for (let i = 1; i < n; i++) if (!torn[i - 1] && !torn[i] && (ys[i] - ys[i - 1]) * (ys[i + 1] - ys[i]) < 0) out.push([xs[i], ys[i]])
    for (const other of all.slice(k + 1)) zeros(ys.map((y, i) => y - other[i]), ys)
  })
  const real = out.filter((p) => p.every(Number.isFinite))
  return real.length > 12 ? real.sort((p, q) => Math.abs(p[0]) - Math.abs(q[0])).slice(0, 5) : real
}
// A view is somebody's choice when what is there fills this much of it. A wider one was only the room to draw in.
const FILLS = 0.25

// f: a figure as clean() gives it, its axes with the view it was drawn in -> { xmin, xmax, ymin, ymax, sx, sy }
// plain: the grapher that solves nothing, so the frame may not tell where something happens
export function frameOf(f, { plain = false } = {}) {
  let now = null
  // (what a function reaches depends on the frame: until nothing changes, so that framing it again changes nothing)
  for (let i = 0; i < 6; i++) {
    const next = once(f, plain)
    if (now && [...ENDS.flat()].every((k) => next[k] === now[k])) break
    now = next
    f = { ...f, items: f.items.map((it) => (it.t === 'axes' ? { ...it, sx: undefined, sy: undefined, ...now } : it)) }
  }
  return now
}
function once(f, plain) {
  const a = f.items.find((i) => i.t === 'axes' && i.graph)
  const { xs, ys, fns, past, edge } = drawn(f, a)
  const set = new Set(a.set || [])
  const out = { ...a }
  const has = (lo, hi) => a[lo] <= 0 && a[hi] >= 0
  const place = ([lo, hi, own], vs, low = false, high = false) => {
    const steps = (b) => (wide) => F.stepFor(b, own[1], wide)
    const zero = has(lo, hi) && !(set.has(lo) && a[lo] > 0) && !(set.has(hi) && a[hi] < 0)
    ;[out[lo], out[hi]] = around(vs, [a[lo], a[hi]], steps(a), zero, low || set.has(lo), high || set.has(hi))
    if (out[own] && ((out[hi] - out[lo]) / out[own] > 40 || (out[hi] - out[lo]) / out[own] < 2)) {
      delete out[own]
      ;[out[lo], out[hi]] = around(vs, [a[lo], a[hi]], steps({ ...a, [own]: 0 }), zero, low || set.has(lo), high || set.has(hi))
    }
  }

  // across: a function that has no end goes on to the edge that was seen, when the view was close to what is drawn.
  // From far away it goes on a little past where something happens. Time begins at zero when nothing is before it.
  const on = fns.filter((c) => !c.fit && c.lo < a.xmax && c.hi > a.xmin)
  const across = [...xs, ...fns.flatMap((c) => [c.lo, c.hi]).filter(Number.isFinite)]
  let [low, high] = [on.some((c) => c.lo === -Infinity), on.some((c) => c.hi === Infinity)]
  const marks = plain || !(low || high) ? [] : happens(on, a)
  const time = /^t(?![a-z])/i.test(a.xl || '') && has('xmin', 'xmax') && !set.has('xmin') && !across.some((x) => x < 0)
  const core = [...across, ...marks.map((p) => p[0]).filter((x) => !time || x >= 0), ...(time ? [0] : [])]
  let far = false
  if (low || high) {
    const [min, max] = [Math.min(...core), Math.max(...core)]
    const more = max - min
    const [from, to] = [time ? 0 : min - 0.35 * more, max + 0.35 * more]
    if (more > 0 && to - from < FILLS * (a.xmax - a.xmin)) {
      far = true
      if (low) (low = false), across.push(from)
      if (high) (high = false), across.push(to)
    }
    if (time && low) (low = false), across.push(0)
  }
  if ((past[0] || past[1]) && across.length) {
    // a fit, or a drawn line without an end, is seen on both sides of the places it goes through
    const [min, max] = [Math.min(...across), Math.max(...across)]
    const near = (gap) => gap >= 0.1 * (max - min) && gap <= 0.6 * (max - min)
    if (past[0] && near(min - a.xmin)) low = true
    else if (past[0] && !low) across.push(min - (max - min) / 4)
    if (past[1] && near(a.xmax - max)) high = true
    else if (past[1] && !high) across.push(max + (max - min) / 4)
  }
  low ||= edge.xmin
  high ||= edge.xmax
  if (low) across.push(a.xmin)
  if (high) across.push(a.xmax)
  if (across.length) place(ENDS[0], across, low && Math.min(...across) === a.xmin, high && Math.max(...across) === a.xmax)

  // up: what the functions reach within that, as far as it was seen when they have no end
  const up = [...ys]
  let [floor, roof] = [false, false]
  const open = []
  for (const c of fns) {
    const [lo, hi] = [Math.max(out.xmin, c.lo), Math.min(out.xmax, c.hi)]
    if (!(hi > lo)) continue
    const all = Array.from({ length: 241 }, (_, i) => c.at(lo + ((hi - lo) * i) / 240)).filter(Number.isFinite)
    const seen = all.filter((y) => y >= a.ymin && y <= a.ymax)
    const sorted = [...all].sort((p, q) => p - q)
    const [q1, q3] = [0.15, 0.85].map((k) => sorted[Math.floor(sorted.length * k)])
    const ended = c.lo > -Infinity && c.hi < Infinity && sorted.length && sorted.at(-1) - sorted[0] <= 8 * (q3 - q1 || Infinity)
    if (ended) up.push(sorted[0], sorted.at(-1))
    else if (sorted.length) open.push({ all, seen, sorted, cut: c.lo > -Infinity || c.hi < Infinity })
  }
  const zero = has('ymin', 'ymax') ? [0] : []
  const near = [...up, ...marks.filter((p) => p[0] >= out.xmin && p[0] <= out.xmax).map((p) => p[1]), ...zero]
  const most = [...near, ...open.flatMap(({ sorted }) => [0.12, 0.88].map((k) => sorted[Math.floor((sorted.length - 1) * k)]))]
  const spread = (vs) => Math.max(...vs) - Math.min(...vs)
  const seenFrom = a.ymax - a.ymin
  if (open.length && !fns.some((c) => c.fit) && spread(most) > 0 && (far || (spread(most) < FILLS * seenFrom && !open.some(({ seen }) => seen.length && spread(seen) > 0.5 * seenFrom)))) {
    // from far away: all of it, or without the ends that run off
    const by = near.length && spread(near) > 0 ? near : most
    const [min, max] = [Math.min(...by), Math.max(...by)]
    const ends = [min, max, ...open.flatMap(({ sorted }) => [sorted[0], sorted.at(-1)])]
    const more = max - min
    up.push(...(spread(ends) <= 2 * (max - min) ? ends : [Math.max(Math.min(...ends), min - more), Math.min(Math.max(...ends), max + more)]))
  } else for (const { all, seen, sorted, cut } of open) {
    // one that has an end somewhere is shown whole when little of it was out of sight
    const whole = [sorted[0], sorted.at(-1)]
    if ((cut || !seen.length) && spread([...whole, a.ymin, a.ymax]) <= 1.6 * seenFrom) up.push(...whole)
    if (!seen.length) continue
    up.push(Math.min(...seen), Math.max(...seen))
    if (seen.length < all.length) (floor ||= all.some((y) => y < a.ymin)), (roof ||= all.some((y) => y > a.ymax))
  }
  // a wave or a throw that is seen in part is shown up to where it turns, when that is near
  if (open.some(({ seen }) => seen.length)) for (const [x, y] of marks) if (x >= out.xmin && x <= out.xmax && (y < a.ymin || y > a.ymax) && spread([y, a.ymin, a.ymax]) <= 1.6 * seenFrom) up.push(y)
  floor ||= edge.ymin
  roof ||= edge.ymax
  if (floor) up.push(a.ymin)
  if (roof) up.push(a.ymax)
  if (up.length) place(ENDS[1], up, floor && Math.min(...up) === a.ymin, roof && Math.max(...up) === a.ymax)

  // with one scale on both axes a flat graph gets more of the other axis, or its picture would be a strip
  if (a.eq) {
    const [dx, dy] = [out.xmax - out.xmin, out.ymax - out.ymin]
    const [lo, hi, more] = dy < dx / 3 ? ['ymin', 'ymax', dx / 3 - dy] : ['xmin', 'xmax', dy / 3 - dx]
    if (more > 1e-9 * dx) {
      const s = F.stepFor({ ...a, sx: 0, sy: 0 }, lo[0], out[hi] - out[lo] + more) / 2
      const both = out[lo] && out[hi]
      if (out[hi] || !out[lo]) out[hi] = set.has(hi) ? out[hi] : p6(Math.ceil((out[hi] + (both ? more / 2 : more)) / s - 1e-6) * s)
      if (out[lo]) out[lo] = set.has(lo) ? out[lo] : p6(Math.floor((out[lo] - (both ? more / 2 : more)) / s + 1e-6) * s)
    }
  }
  return Object.fromEntries(ENDS.flat().filter((k) => out[k] !== undefined).map((k) => [k, out[k]]))
}

// A graph in the answer whose numbers changed (F.followSet): `was` before, `now` after. What happened in sight (zeros, turning
// points, crossings) is in sight again, looked for from farther and farther away. Ends that somebody chose stay, and a
// graph on which nothing happens keeps its frame. plain: the grapher that solves nothing, nothing is looked for there.
export function reframed(was, now, { plain = false } = {}) {
  const at = (f) => f.items.find((i) => i.t === 'axes' && i.graph)
  if (plain || !at(was) || !at(now)) return now
  const over = (f, ends) => ({ ...f, items: f.items.map((i) => (i === at(f) ? { ...i, ...ends } : i)) })
  const marks = (f) => {
    const a = at(f)
    const on = drawn(f, a).fns.filter((c) => !c.fit)
    return on.length ? happens(on, a).filter(([, y]) => y >= a.ymin && y <= a.ymax) : []
  }
  const had = marks(was)
  if (!had.length) return now
  const a = at(now)
  const set = new Set(a.set || [])
  // the view as many times as wide and as high, with whole steps at its ends
  const view = (kx, ky) => over(now, { sx: undefined, sy: undefined, ...Object.fromEntries(ENDS.flatMap(([lo, hi], i) => {
    const k = i ? ky : kx
    const s = F.stepFor({ ...a, sx: 0, sy: 0 }, lo[0], (a[hi] - a[lo]) * k)
    return [lo, hi].map((e) => [e, set.has(e) || k === 1 ? a[e] : p6(Math[e === lo ? 'floor' : 'ceil']((a[e] * k) / s - 1e-6 * (e === lo ? -1 : 1)) * s)])
  })) })
  // how many times as far the last of them is; a frame that they still fill well enough stays
  const grown = (ps, i) => {
    const [from, to] = [had, ps].map((list) => Math.max(...list.map((p) => Math.abs(p[i]))))
    const end = Math.max(Math.abs(a[ENDS[i][0]]), Math.abs(a[ENDS[i][1]]))
    return !(from > 0 && to > 0) || (to <= 0.97 * end && to >= 0.7 * from) ? 1 : to / from
  }
  for (const k of [1, 2, 4, 8, 16, 32, 64]) {
    const here = marks(view(k, k * k))
    if (here.length < had.length) continue
    // the frame grows as what stands in it did
    const close = view(grown(here, 0), grown(here, 1))
    const next = over(close, frameOf(close))
    if (marks(next).length >= had.length) return next
  }
  return now
}

// The ends of the axes that were cut (or typed) in a graph `was` and still hold in `now`: not where something new was
// drawn past them, and not where the view shows nothing on their other side. -> { xmin: 0, … }
export function cutEnds(was, now) {
  const axes = (f) => f.items.find((i) => i.t === 'axes')
  const places = (f) => f.items.flatMap((i) => (i.t === 'data' ? i.pts : i.t === 'geo' ? [...i.nodes, ...i.shapes.flatMap((s) => (s.k === 'pen' ? Array.from({ length: s.p.length / 2 }, (_, k) => [s.p[2 * k], s.p[2 * k + 1]]) : []))] : []))
  const [a, b] = [axes(was), axes(now)]
  const old = new Set(places(was).map((p) => `${p6(p[0])} ${p6(p[1])}`))
  const fresh = places(now).filter((p) => !old.has(`${p6(p[0])} ${p6(p[1])}`))
  const out = {}
  for (const k of a.set || []) {
    const [axis, low] = [k[0] === 'x' ? 0 : 1, k.endsWith('min')]
    const other = b[k[0] + (low ? 'max' : 'min')]
    if ((low ? other > a[k] : other < a[k]) && fresh.every((p) => (low ? p[axis] >= a[k] : p[axis] <= a[k]))) out[k] = a[k]
  }
  return out
}
