// Shapes and markings drawn on a graph (the graph builder's tools): a construction in the axes' own numbers, so it
// moves, zooms and stretches with the paper. No DOM: the figure's picture (public/figure.js) and the
// builder's paper (public/graphpaper.js) draw the same `parts`, and the grader reads `describeGeo`.
//
// { nodes, shapes }. A node is [x, y, name, kind, a, b, c]: free without a kind, else it hangs on something:
//   p  a measured point, its index            c  a curve, its id (x is kept, y follows)
//   m  the middle of the nodes a and b        o  the outline of shape a, at b (along it, or an angle in radians)
//   x  where the shapes a and b meet, the c-th place
//   r  the node a mirrored in the line b (-1 the horizontal axis, -2 the vertical one)      h  in the node b
//   v  the node a moved by the vector b      q  the x of a and the y of b
//   g  where a tangent from the node a touches the circle b, the c-th place
//   t  the node a turned round the node b by c degrees     e  the node a taken c times as far from the node b
//   w  from the node a in the direction b (radians), c away: a length that was typed      s  beside the node a, by b and c
//   f  the foot of the node a on the line through b and c  b  the middle of three nodes     y  the center of the shape a
//   i  where the curve a meets b (a shape's number or another curve's id), nearest to where it stood; c: how far to look
//   j  one step from the node a along the curve or shape b, so that a tangent or a normal has its direction
// x and y always hold where it stood last, so a node whose hold is taken away stays where it is.
// A shape is { k, n: its nodes, c: color, d: dashed, f: filled, m: measured, l: its text, q: equal marks, o: the other
// angle or the other part of an arc, e: an arc is closed at its center (1) or straight across (2), p: what the pen drew,
// w: from where to where an area went when it stood last, h: a point that does not belong (a ring), or an angle or an arc
// with an arrow at its end }. The round ones and the conics are public/graphforms.js.
// `half` stands on the middle of its two nodes, square to them; `bis` halves the angle at its second node.
// `span` is a width with arrows, across or up (o), as high or as far as its second node; `band` is the strip between its two
// nodes, upright or lying (o); `brace` goes from node to node, on the other side with o; `note` is words at its second node
// with an arrow to the first. An `area` is the closed place around its one node, between whatever encloses it (public/grapharea.js).

import { placeAt } from './grapharea.js'
import { raised } from './minitex.js'
import * as Q from './graphforms.js'

export const KINDS = ['seg', 'line', 'ray', 'vec', 'poly', 'rect', 'circle', 'angle', 'perp', 'par', 'dot', 'steps', 'guides', 'text', 'pen', 'area', 'half', 'bis', 'way', 'gap', 'span', 'band', 'brace', 'note', ...Q.ROUNDS.slice(1), ...Q.CONICS]
// what a, b and c of a kind are: n a node, s a shape, l a shape or an axis, u a number, w which of several, k a curve's id,
// z a curve's id or a shape
const HOLDS = { m: 'nn', o: 'su', x: 'ssw', r: 'nl', h: 'nn', v: 'ns', q: 'nn', g: 'nsw', t: 'nnu', e: 'nnu', w: 'nuu', s: 'nuu', f: 'nnn', b: 'nnn', y: 's', i: 'kzu', j: 'nzu' }
const isShape = (t, v) => t === 's' || (t === 'l' && v >= 0) || (t === 'z' && typeof v === 'number')
const each = (q, what) => [...(HOLDS[q[3]] || '')].flatMap((t, i) => (t === what || (what === 's' && isShape(t, q[4 + i])) ? [q[4 + i]] : []))
// the curves a node hangs on
export const curvesOf = (q) => (q[3] === 'c' ? [q[4]] : [...(HOLDS[q[3]] || '')].flatMap((t, i) => (t === 'k' || (t === 'z' && typeof q[4 + i] === 'string') ? [q[4 + i]] : [])))
// a node with the nodes and shapes it hangs on given new numbers
export const renumbered = (q, node, shape) => (HOLDS[q[3]] ? q.map((v, i) => { const t = i > 3 && HOLDS[q[3]][i - 4]; return t === 'n' ? node(v) : i > 3 && isShape(t, v) ? shape(v) : v }) : q)
// is its place worked out from others, so that it can't be dragged by itself?
export const follows = (q) => Boolean(q[3]) && !['c', 'o', 'w'].includes(q[3])
// helps to say a direction and is never seen
export const hidden = (q, nodes = [], deep = 8) => q[3] === 's' || q[3] === 'j' || (['r', 'h', 'v', 't', 'e'].includes(q[3]) && deep > 0 && Boolean(nodes[q[4]]) && hidden(nodes[q[4]], nodes, deep - 1))
export const MAX_CROSSINGS = 24 // of curves: each one is searched for
const COUNT = { area: 1, half: 2, bis: 3, seg: 2, line: 2, ray: 2, vec: 2, rect: 2, circle: 2, angle: 3, perp: 3, par: 3, dot: 1, steps: 2, guides: 1, text: 1, pen: 0, way: 2, gap: 2, span: 2, band: 2, brace: 2, note: 2, comp: 3, three: 3, inc: 3, semi: 2, arc: 3, arc3: 3, ell: 3, hyp: 3, para: 3, con5: 5 }
export const MAX_NODES = 120
export const MAX_SHAPES = 60 // without the pen's
export const MAX_STROKES = 500
export const MAX_CORNERS = 12
export const MAX_PEN = 12000 // numbers of all pen strokes together; their address is full long before (packPen, thinned)
export const WORDED = ['text', 'note'] // nothing without their words
export const canTip = (s) => s.k === 'dot' || s.k === 'angle' || (Q.isArc(s) && !s.e)
const LINES = ['seg', 'line', 'ray', 'vec', 'perp', 'par', 'half', 'bis']
export const isLine = (s) => LINES.includes(s?.k)
export const takes = (kind) => COUNT[kind] ?? 3

// What can be written beside a shape: `m` is one of these letters, or true for the first of them
const LINE_SAYS = ['k', 'q']
const RING_SAYS = ['r', 'd', 'c', 'a', 'q']
const ARC_SAYS = ['r', 'c', 'g', 'a']
export const SAYS = {
  line: LINE_SAYS, ray: LINE_SAYS, seg: ['l', 'k', 'q'], perp: LINE_SAYS, par: LINE_SAYS, half: LINE_SAYS, bis: LINE_SAYS, vec: ['l'], way: ['l'], gap: ['l'],
  circle: RING_SAYS, comp: RING_SAYS, three: RING_SAYS, inc: RING_SAYS, semi: ARC_SAYS, arc: ARC_SAYS, arc3: ARC_SAYS, ell: ['a', 'q'], hyp: ['q'], para: ['q'], con5: ['q', 'a'],
}
export const saysOf = (s) => (s.m === true ? SAYS[s.k]?.[0] : s.m)

const p6 = (v) => Number(Number(v).toPrecision(6))
export const p10 = (v) => Number(Number(v).toPrecision(10)) + 0 // angles: with six digits a level tangent is not level
const good = (p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])
const deg = (r) => (r * 180) / Math.PI

export function cleanGeo(raw, str) {
  const at = (v) => Number.isInteger(v) && v >= 0 && v < MAX_NODES
  const all = (Array.isArray(raw?.nodes) ? raw.nodes : []).slice(0, MAX_NODES)
  if (all.some((q) => !Array.isArray(q) || !Number.isFinite(q[0]) || !Number.isFinite(q[1]) || Math.abs(q[0]) > 1e12 || Math.abs(q[1]) > 1e12)) return null
  const shapesIn = (Array.isArray(raw.shapes) ? raw.shapes : []).flatMap((s) => (typeof s === 'string' ? s.split('.', MAX_STROKES).map(unpackPen) : [s])).slice(0, MAX_SHAPES + MAX_STROKES)
  const shape = (v) => Number.isInteger(v) && v >= 0 && v < shapesIn.length
  let searched = 0
  const nodes = all.map((q) => {
    const [, , , kind, a, b, c] = q
    const node = [p6(q[0]), p6(q[1])]
    const name = str(q[2], 12)
    const holds = {
      p: () => at(a) && [a],
      c: () => str(a, 12) && [str(a, 12)],
    }
    const fine = { n: (v) => at(v) && v < all.length, s: shape, l: (v) => shape(v) || v === -1 || v === -2, u: Number.isFinite, w: () => true, k: (v) => Boolean(str(v, 12)), z: (v) => (typeof v === 'string' ? Boolean(str(v, 12)) : shape(v)) }
    const by = Object.hasOwn(HOLDS, String(kind)) ? [...HOLDS[kind]] : null
    const kept = (t, v) => (t === 'u' ? p10(v) : t === 'w' ? ([1, 2, 3].includes(v) ? v : 0) : typeof v === 'string' ? str(v, 12) : v)
    const hold = kind === 'i' && ++searched > MAX_CROSSINGS ? null : by ? by.every((t, i) => fine[t]([a, b, c][i])) && by.map((t, i) => kept(t, [a, b, c][i])) : Object.hasOwn(holds, String(kind)) && holds[kind]()
    if (hold) node.push(name || '', kind, ...hold)
    else if (name) node.push(name)
    return node
  })
  let [ink, drawn] = [0, 0]
  const shapes = shapesIn.map((s) => {
    if (!KINDS.includes(s?.k) || (s.k !== 'pen' && ++drawn > MAX_SHAPES)) return null
    const n = Array.isArray(s.n) ? s.n.slice(0, MAX_CORNERS) : []
    if (n.some((i) => !at(i) || i >= nodes.length) || (s.k === 'poly' ? n.length < 3 : s.k === 'way' ? n.length < 2 : n.length !== COUNT[s.k])) return null
    const out = { k: s.k, n }
    if (Number.isInteger(s.c) && s.c > 0 && s.c < 7) out.c = s.c
    for (const k of ['d', 'f', 'm', 'o']) if (s[k]) out[k] = true
    if (SAYS[s.k]?.includes(s.m)) out.m = s.m
    if (Q.isArc(s) && [1, 2].includes(s.e)) out.e = s.e
    if (s.h && canTip(s)) out.h = true
    if ([1, 2, 3].includes(s.q)) out.q = s.q
    const l = str(s.l, WORDED.includes(s.k) ? 120 : 40)
    if (l) out.l = l
    if (WORDED.includes(s.k) && !l) return null
    if (s.k === 'area' && Array.isArray(s.w) && s.w.every(Number.isFinite) && s.w[1] > s.w[0]) out.w = [p6(s.w[0]), p6(s.w[1])]
    if (s.k === 'pen') {
      out.p = (Array.isArray(s.p) ? s.p : []).slice(0, 2 * Math.floor((MAX_PEN - ink) / 2)).map(p6)
      if (out.p.length < 4 || out.p.length % 2 || !out.p.every(Number.isFinite)) return null
      ink += out.p.length
    }
    return out
  })
  // a place in the list is what a node hangs on, so nothing is left out of the middle of it
  return shapes.length && shapes.every(Boolean) ? { nodes, shapes } : shapes.some(Boolean) ? without({ nodes, shapes }, (s) => !s) : null
}

// ---------------------------------------------------------------- the pen in few letters
// A graph is kept in the address of its picture, so a stroke is written as tightly as it goes, and reads back the same:
// its colour, the step of its numbers across and up (1, 2 or 5 times a power of ten), then how many steps each point is
// from the one before, five bits a letter.
const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
const stepOf = (i) => [[1, 2, 5][i % 3], Math.floor(i / 3) - 12]
const inSteps = (v, i) => (Number(`${v}e${-stepOf(i)[1]}`) || v * 10 ** -stepOf(i)[1]) / stepOf(i)[0]
const fromSteps = (n, i) => p6(`${n * stepOf(i)[0]}e${stepOf(i)[1]}`) + 0
export function packPen({ c = 0, p }) {
  const steps = [0, 1].map((o) => {
    for (let i = 63; i >= 0; i--) if (p.every((v, j) => j % 2 !== o || fromSteps(Math.round(inSteps(v, i)), i) === v)) return i
    return -1
  })
  const at = p.map((v, j) => Math.round(inSteps(v, steps[j % 2])))
  if (steps.includes(-1) || at.some((n) => Math.abs(n) > 2 ** 40)) return null
  let out = SIGNS[c] + SIGNS[steps[0]] + SIGNS[steps[1]]
  at.forEach((n, j) => {
    const by = n - (at[j - 2] ?? 0)
    let left = by < 0 ? -2 * by - 1 : 2 * by
    while (left > 31) (out += SIGNS[32 + (left % 32)]), (left = Math.floor(left / 32))
    out += SIGNS[left]
  })
  return out
}
// strokes that follow each other stand in one text, with a dot between them
export const packPens = (shapes) => shapes.reduce((all, s) => {
  const text = s.k === 'pen' && packPen(s)
  if (text && typeof all.at(-1) === 'string') all.push(`${all.pop()}.${text}`)
  else all.push(text || s)
  return all
}, [])
export function unpackPen(text) {
  const all = [...text.slice(0, 40000)].map((q) => SIGNS.indexOf(q))
  if (all.length < 7 || all.includes(-1)) return null
  const [c, ...steps] = all.slice(0, 3)
  const at = []
  let [n, size] = [0, 1]
  for (const v of all.slice(3)) {
    n += (v % 32) * size
    size *= 32
    if (v > 31) continue
    at.push((n % 2 ? -(n + 1) / 2 : n / 2) + (at[at.length - 2] ?? 0))
    ;[n, size] = [0, 1]
  }
  const p = at.map((q, j) => fromSteps(q, steps[j % 2]))
  return { k: 'pen', n: [], ...(c ? { c } : {}), p }
}
// the strokes with fewer points, none further than `off` pixels from where it was; X, Y: how many pixels a one is
export const thinned = (g, off, X, Y) => ({
  ...g,
  shapes: g.shapes.map((s) => {
    if (s.k !== 'pen') return s
    const pts = Array.from({ length: s.p.length / 2 }, (_, j) => [s.p[2 * j] * X, s.p[2 * j + 1] * Y, j])
    return { ...s, p: simplify(pts, off).flatMap((q) => s.p.slice(2 * q[2], 2 * q[2] + 2)) }
  }),
})

// ---------------------------------------------------------------- where everything stands
// -> [[x, y] or null, …]. pts: the measured points; curve(id) -> its function; slip(i): how far a node still has to go
export function placesOf(geo, { pts = [], curve = () => null, slip = null } = {}) {
  const done = []
  const busy = new Set()
  const at = (i) => {
    if (i in done) return done[i]
    if (busy.has(i)) return null
    busy.add(i)
    const q = geo.nodes[i]
    let p = [q[0], q[1]]
    const [kind, a, b, c] = [q[3], q[4], q[5], q[6]]
    if (kind === 'p') p = good(pts[a]) ? [pts[a][0], pts[a][1]] : p
    else if (kind === 'c') {
      const f = curve(a)
      if (f) p = [q[0], f(q[0])]
    } else if (kind === 'm') {
      const [u, v] = [at(a), at(b)]
      p = u && v && [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]
    } else if (kind === 'o') p = atForm(formOf(geo.shapes[a], at), b)
    else if (kind === 'x') p = meet(formOf(geo.shapes[a], at), formOf(geo.shapes[b], at))[c || 0] || null
    else if (kind === 'q') p = at(a) && at(b) && [at(a)[0], at(b)[1]]
    else if (kind === 'g') p = touchOf(at(a), formOf(geo.shapes[b], at), c || 0)
    else if (kind === 's') p = at(a) && [at(a)[0] + b, at(a)[1] + c]
    else if (kind === 'w') p = at(a) && [at(a)[0] + c * Math.cos(b), at(a)[1] + c * Math.sin(b)]
    else if (kind === 'b') p = [a, b, c].every(at) && [0, 1].map((k) => (at(a)[k] + at(b)[k] + at(c)[k]) / 3)
    else if (kind === 'f') p = at(a) && at(b) && at(c) && footOf(at(a), at(b), at(c))
    else if (kind === 'y') {
      const f = formOf(geo.shapes[a], at)
      p = f?.o || (f?.conic && f.conic !== 'par' ? f.m : null)
    } else if (kind === 'i') {
      const f = curve(a)
      const g = typeof b === 'string' ? curve(b) : formOf(geo.shapes[b], at)
      // (a curve that is not there leaves it where it stood)
      if (f && (g || typeof b !== 'string')) p = g && Q.crossings(f, g, q[0] - c, q[0] + c).reduce((x, y) => (!x || Math.abs(y[0] - q[0]) < Math.abs(x[0] - q[0]) ? y : x), null)
    } else if (kind === 'j') {
      const f = typeof b === 'string' ? curve(b) : formOf(geo.shapes[b], at)
      if (f) p = stepOn(at(a), f, c)
    } else if (kind) p = imageAt(kind, at(a), ['h', 't', 'e'].includes(kind) ? at(b) : b < 0 ? b : formOf(geo.shapes[b], at), c)
    const s = slip?.(i)
    if (s && good(p) && kind !== 'p') p = kind === 'c' && curve(a) ? [p[0] + s[0], curve(a)(p[0] + s[0])] : [p[0] + s[0], p[1] + s[1]]
    busy.delete(i)
    return (done[i] = good(p) ? p : null)
  }
  return geo.nodes.map((_, i) => at(i))
}
// a place mirrored in a line (r: a form, or an axis), in a place (h), or moved by a vector (v)
// turned round a place by u degrees (t) or taken u times as far from it (e)
export function imageAt(kind, p, by, u) {
  if (!p || !by) return null
  if (kind === 't') {
    // (a quarter turn is exact)
    const [c, s] = [90, 180, 270].includes(((u % 360) + 360) % 360) ? [[0, 1], [-1, 0], [0, -1]][(((u % 360) + 360) % 360) / 90 - 1] : [Math.cos((u * Math.PI) / 180), Math.sin((u * Math.PI) / 180)]
    const [x, y] = [p[0] - by[0], p[1] - by[1]]
    return [by[0] + x * c - y * s, by[1] + x * s + y * c]
  }
  if (kind === 'e') return [by[0] + (p[0] - by[0]) * u, by[1] + (p[1] - by[1]) * u]
  if (kind === 'h') return [2 * by[0] - p[0], 2 * by[1] - p[1]]
  if (by === -1) return [p[0], 0 - p[1]]
  if (by === -2) return [0 - p[0], p[1]]
  if (!by.d) return null
  if (kind === 'v') return [p[0] + by.d[0], p[1] + by.d[1]]
  const t = ((p[0] - by.p[0]) * by.d[0] + (p[1] - by.p[1]) * by.d[1]) / (by.d[0] ** 2 + by.d[1] ** 2)
  return [2 * (by.p[0] + t * by.d[0]) - p[0], 2 * (by.p[1] + t * by.d[1]) - p[1]]
}
export function footOf(p, a, b) {
  const d = [b[0] - a[0], b[1] - a[1]]
  const L = d[0] ** 2 + d[1] ** 2
  const t = L ? ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L : 0
  return [a[0] + d[0] * t, a[1] + d[1] * t]
}
// from p one step along a function or a form that it lies on; wide: how much of the axis is seen
function stepOn(p, f, wide) {
  if (!p) return null
  if (typeof f === 'function') {
    const h = wide * 1e-5
    const [l, m, r] = [f(p[0] - h), f(p[0]), f(p[0] + h)]
    // at an end of the graph one side is enough, at a corner there is no direction
    const [a, b] = [(m - l) / h, (r - m) / h]
    const k = !Number.isFinite(a) ? b : !Number.isFinite(b) ? a : Math.abs(a - b) <= 0.02 * (Math.abs(a + b) + Math.abs(m) / wide + 1e-3) ? (a + b) / 2 : NaN
    return Number.isFinite(k) ? [p[0] + wide / 8, p[1] + (k * wide) / 8] : null
  }
  const d = f.d || Q.wayCurved(f, Q.onCurved(f, ...p))
  const L = Math.hypot(...d)
  return L ? [p[0] + (d[0] / L) * (wide / 8), p[1] + (d[1] / L) * (wide / 8)] : null
}
// where a tangent from p touches a circle, or null inside it
export function touchOf(p, k, which) {
  if (!p || !k?.o || !(k.r > 0)) return null
  const [dx, dy] = [p[0] - k.o[0], p[1] - k.o[1]]
  const L = Math.hypot(dx, dy)
  if (L < k.r * (1 - 1e-9)) return null
  const a = Math.atan2(dy, dx) + (which ? -1 : 1) * Math.acos(Math.min(1, k.r / L))
  return [k.o[0] + k.r * Math.cos(a), k.o[1] + k.r * Math.sin(a)]
}
// a line as { p, d, lo, hi } (p + t·d), a circle as { o, r }
function formOf(s, at) {
  if (!s) return null
  const n = s.n.map(at)
  if (n.some((p) => !p)) return null
  if (Q.isCurved(s)) return Q.curvedForm(s, n)
  if (!isLine(s)) return null
  if (s.k === 'half') {
    const d = [n[0][1] - n[1][1], n[1][0] - n[0][0]]
    return d[0] || d[1] ? { p: [(n[0][0] + n[1][0]) / 2, (n[0][1] + n[1][1]) / 2], d, lo: -Infinity, hi: Infinity } : null
  }
  if (s.k === 'bis') {
    const [u, v] = [n[0], n[2]].map((p) => [p[0] - n[1][0], p[1] - n[1][1]])
    const [k, l] = [Math.hypot(...u), Math.hypot(...v)]
    if (!k || !l) return null
    let d = [u[0] / k + v[0] / l, u[1] / k + v[1] / l]
    if (Math.hypot(...d) < 1e-9) d = [-u[1] / k, u[0] / k]
    return { p: n[1], d: d.map((w) => w * k), lo: 0, hi: Infinity }
  }
  const [a, b] = s.k === 'perp' || s.k === 'par' ? [n[1], n[2]] : n
  const d = [b[0] - a[0], b[1] - a[1]]
  if (!d[0] && !d[1]) return null
  if (s.k === 'perp') return { p: n[0], d: [-d[1], d[0]], lo: -Infinity, hi: Infinity }
  if (s.k === 'par') return { p: n[0], d, lo: -Infinity, hi: Infinity }
  return { p: a, d, lo: s.k === 'line' ? -Infinity : 0, hi: s.k === 'seg' || s.k === 'vec' ? 1 : Infinity }
}
export const formAt = (s, places) => formOf(s, (i) => places[i])
export const atForm = (form, u) => (!form ? null : !form.d ? Q.atCurved(form, u) : [form.p[0] + form.d[0] * u, form.p[1] + form.d[1] * u])
// the place on a line or a circle nearest to (x, y). wide, high: how many pixels one step of each axis is
export function onForm(form, x, y, wide = 1, high = 1) {
  if (!form.d) return Q.onCurved(form, x, y, wide, high)
  const [dx, dy] = [form.d[0] * wide, form.d[1] * high]
  const t = ((x - form.p[0]) * wide * dx + (y - form.p[1]) * high * dy) / (dx * dx + dy * dy)
  return Math.min(form.hi, Math.max(form.lo, t))
}
// where two of them meet: a list whose places keep their number while things move (null: beyond an end)
export function meet(f, g) {
  if (!f || !g) return []
  if (f.conic || g.conic) return Q.meetConic(f, g)
  // an arc is met like its whole circle, so the places keep their number
  if (f.o || g.o) return whole(f, g).map((p) => (p && [f, g].every((q) => !q.o || Q.within(q, p)) ? p : null))
  return whole(f, g)
}
function whole(f, g) {
  const on = (l, p) => {
    const t = ((p[0] - l.p[0]) * l.d[0] + (p[1] - l.p[1]) * l.d[1]) / (l.d[0] ** 2 + l.d[1] ** 2)
    return t >= l.lo - 1e-9 && t <= l.hi + 1e-9
  }
  if (!f.o && !g.o) {
    const w = f.d[0] * g.d[1] - f.d[1] * g.d[0]
    if (Math.abs(w) < 1e-12 * Math.hypot(...f.d) * Math.hypot(...g.d)) return []
    const t = ((g.p[0] - f.p[0]) * g.d[1] - (g.p[1] - f.p[1]) * g.d[0]) / w
    const p = [f.p[0] + t * f.d[0], f.p[1] + t * f.d[1]]
    return on(f, p) && on(g, p) ? [p] : []
  }
  if (f.o && g.o) {
    const [dx, dy] = [g.o[0] - f.o[0], g.o[1] - f.o[1]]
    const L = Math.hypot(dx, dy)
    if (!L || L > (f.r + g.r) * (1 + 1e-9) || L < Math.abs(f.r - g.r) * (1 - 1e-9)) return []
    const a = (f.r ** 2 - g.r ** 2 + L * L) / (2 * L)
    const h = Math.sqrt(Math.max(0, f.r ** 2 - a * a))
    return [1, -1].map((s) => [f.o[0] + (a * dx - s * h * dy) / L, f.o[1] + (a * dy + s * h * dx) / L])
  }
  const [l, k] = f.o ? [g, f] : [f, g]
  const [x, y] = [l.p[0] - k.o[0], l.p[1] - k.o[1]]
  const a = l.d[0] ** 2 + l.d[1] ** 2
  const b = x * l.d[0] + y * l.d[1]
  let D = b * b - a * (x * x + y * y - k.r ** 2)
  if (Math.abs(D) < 1e-9 * a * k.r ** 2) D = 0 // it touches
  if (D < 0) return []
  return [-1, 1].map((s) => (-b + s * Math.sqrt(D)) / a).map((t) => (t >= l.lo - 1e-9 && t <= l.hi + 1e-9 ? [l.p[0] + t * l.d[0], l.p[1] + t * l.d[1]] : null))
}

// ---------------------------------------------------------------- changing it: each gives a new construction
// the nodes a node hangs on, itself among them
export const below = (geo, i, seen = new Set()) => {
  if (seen.has(i)) return seen
  seen.add(i)
  const q = geo.nodes[i]
  each(q, 'n').forEach((j) => below(geo, j, seen))
  for (const s of each(q, 's')) geo.shapes[s]?.n.forEach((j) => below(geo, j, seen))
  return seen
}
// does node i move when node j does?
export const hangsOn = (geo, i, j) => j != null && i !== j && below(geo, i).has(j)
// without the shapes that `drop` names, and without the nodes nobody uses any more; places: where they stand now
export function without(geo, drop, places = null) {
  const keep = geo.shapes.map((s, i) => !drop(s, i))
  const shapeAt = new Map()
  geo.shapes.forEach((_, i) => keep[i] && shapeAt.set(i, shapeAt.size))
  const here = (i) => (places?.[i] ? [p6(places[i][0]), p6(places[i][1])] : [geo.nodes[i][0], geo.nodes[i][1]])
  // a picture lets go of an original that nobody sees any more
  const drawn = new Set(geo.shapes.flatMap((s, i) => (keep[i] ? s.n : [])))
  const seen = (i) => drawn.has(i) || (['q', 'm'].includes(geo.nodes[i][3]) && each(geo.nodes[i], 'n').every(seen))
  const nodes = geo.nodes.map((q, i) => {
    const gone = each(q, 's').some((s) => !keep[s]) || (['r', 'h', 'v'].includes(q[3]) && !each(q, 'n').every(seen)) || (['t', 'e'].includes(q[3]) && !seen(q[4]))
    if (gone) return q[2] ? [...here(i), q[2]] : here(i)
    return renumbered(q, (n) => n, (s) => shapeAt.get(s))
  })
  const rest = { nodes, shapes: geo.shapes.filter((_, i) => keep[i]) }
  const used = new Set()
  for (const s of rest.shapes) for (const i of s.n) below(rest, i, used)
  const nodeAt = new Map([...used].sort((a, b) => a - b).map((i, k) => [i, k]))
  const out = {
    nodes: [...nodeAt.keys()].map((i) => renumbered(nodes[i], (n) => nodeAt.get(n), (s) => s)),
    shapes: rest.shapes.map((s) => ({ ...s, n: s.n.map((i) => nodeAt.get(i)) })),
  }
  return out.shapes.length ? out : null
}
// what hangs on the measured points and curves after some of them went: pt(k), curve(id) -> the new one, or null
export function rehang(geo, { pt = (k) => k, curve = (id) => id }, places) {
  return {
    shapes: geo.shapes,
    nodes: geo.nodes.map((q, i) => {
      const on = q[3] === 'p' ? [pt(q[4])] : curvesOf(q).map(curve)
      if (!on.length) return q
      if (on.every((to) => to != null)) return q[3] === 'p' ? [q[0], q[1], q[2], q[3], on[0]] : q.map((v, i) => (i > 3 && typeof v === 'string' ? on.shift() : v))
      const [x, y] = places?.[i] ? places[i].map(p6) : q
      return q[2] ? [x, y, q[2]] : [x, y]
    }),
  }
}
// The same construction after the axes changed places: every place (x, y) is (y, x) and everything still hangs on what it
// hung on. A mirrored picture turns the other way, so which of two places is meant changes, and so do the directions of
// a line that is worked out by a quarter turn. held(id): is that curve still a function? If not, a node on it lets go
// wide, high: how much of the two axes was seen
export function swappedGeo(geo, held = () => true, [wide, high] = [1, 1]) {
  const turns = (i) => ['half', 'perp'].includes(geo.shapes[i]?.k)
  const round = (i) => Q.isRound(geo.shapes[i])

  const other = (c) => 1 - (c || 0)
  const nodes = geo.nodes.map((q) => {
    const [x, y, name, kind, a, b, c] = q
    if (!kind) return name ? [y, x, name] : [y, x]
    const by = {
      c: () => held(a) && [a],
      q: () => [b, a],
      o: () => [a, round(a) ? p10(Math.PI / 2 - b) : turns(a) ? p6(-b) : b],
      x: () => [a, b, round(a) && round(b) ? other(c) : round(a) !== round(b) && turns(round(a) ? b : a) ? other(c) : c],
      g: () => [a, b, other(c)],
      r: () => [a, b === -1 ? -2 : b === -2 ? -1 : b],
      t: () => [a, b, 0 - c],
      w: () => [a, p10(Math.PI / 2 - b), c],
      s: () => [a, c, b],
      i: () => held(a) && (typeof b !== 'string' || held(b)) && [a, b, p6((c / wide) * high)],
      j: () => (typeof b !== 'string' || held(b)) && [a, b, p6((c / wide) * high)],
    }[kind]
    const on = by ? by() : q.slice(4)
    return on ? [y, x, name || '', kind, ...on] : name ? [y, x, name] : [y, x]
  })
  const flipped = ({ o, ...s }) => (o ? s : { ...s, o: true })
  const rising = ([a, b]) => (geo.nodes[b][0] - geo.nodes[a][0]) * (geo.nodes[b][1] - geo.nodes[a][1]) > 0
  const shapes = geo.shapes.map(({ w, ...s }) => (s.p ? { ...s, p: s.p.map((_, j) => s.p[j % 2 ? j - 1 : j + 1]) } : ['span', 'band'].includes(s.k) || (s.k === 'brace' && rising(s.n)) ? flipped(s) : overturned(s)))
  // a place on a conic or where one is met has its number from the conic's own axes: it is the one where it stands
  // (a step along a line goes to the side where it was)
  const sided = (q) => {
    const o = nodes[q[4]]
    const d = typeof q[5] === 'string' ? [1, 0] : formOf(shapes[q[5]], (i) => nodes[i])?.d
    const on = d && (q[0] - o[0]) * d[0] + (q[1] - o[1]) * d[1]
    return on ? [...q.slice(0, 6), Math.sign(on) * Math.abs(q[6])] : q
  }
  return { shapes, nodes: nodes.map((q) => {
    if (q[3] === 'j') return sided(q)
    if (!each(q, 's').some((s) => Q.isConic(shapes[s])) || !['o', 'x'].includes(q[3])) return q
    const [f, g] = each(q, 's').map((s) => formOf(shapes[s], (i) => nodes[i]))
    if (!f) return q
    if (q[3] === 'o') return [...q.slice(0, 5), p10(onForm(f, q[0], q[1]))]
    const far = meet(f, g).map((p) => (p ? Math.hypot(p[0] - q[0], p[1] - q[1]) : Infinity))
    return far.length ? [...q.slice(0, 6), far.indexOf(Math.min(...far))] : q
  }) }
}
// the shape seen in a mirror: an arc runs the other way round
export const overturned = ({ o, ...s }) => (s.k === 'arc' || s.k === 'semi' ? (o ? s : { ...s, o: true }) : o ? { ...s, o } : s)
// the two nodes a corner is joined to, or null when it is joined to more or fewer
export function armsOf(geo, i) {
  const to = new Set()
  for (const s of geo.shapes) {
    if (s.k === 'way') s.n.forEach((j, k) => j === i && [s.n[k - 1], s.n[k + 1]].forEach((w) => w != null && to.add(w)))
    if (['seg', 'line', 'ray', 'vec'].includes(s.k) && s.n.includes(i)) to.add(s.n[0] === i ? s.n[1] : s.n[0])
    if (s.k === 'poly') s.n.forEach((j, k) => j === i && (to.add(s.n[(k + 1) % s.n.length]), to.add(s.n[(k + s.n.length - 1) % s.n.length])))
  }
  to.delete(i)
  return to.size === 2 ? [...to] : null
}
// Where an angle can be marked around (x, y), a place beside a corner or a crossing: { o, a, b }, the corner and a place on each
// of its sides as nodes to add (or numbers of nodes), and at: where the three stand; or null. curves: [{ id, at, lo, hi }];
// wide, high: how many pixels one step of each axis is; far: how near the corner has to be; span: how much of the axis is seen
export function cornerAt(geo, places, curves, [x, y], { wide, high, far = 40, span }) {
  const away = (p, q) => Math.hypot((p[0] - q[0]) * wide, (p[1] - q[1]) * high)
  const lines = geo.shapes.flatMap((s, i) => { const f = isLine(s) && !s.n.some((j) => !places[j]) && formAt(s, places); return f ? [{ s: i, f, n: s.n.length === 2 && s.k !== 'half' ? s.n : [] }] : [] })
  const axes = [{ f: { p: [0, 0], d: [1, 0], lo: -Infinity, hi: Infinity }, axis: [1, 0] }, { f: { p: [0, 0], d: [0, 1], lo: -Infinity, hi: Infinity }, axis: [0, 1] }]
  const near = [...lines, ...axes].filter((l) => away(atForm(l.f, onForm(l.f, x, y, wide, high)), [x, y]) < far)
  const reach = far / wide
  // ---- the corners: where sides of shapes meet, and where two things cross
  const spots = []
  const add = (p, node) => p && Number.isFinite(p[0] + p[1]) && away(p, [x, y]) < far && !spots.some((q) => away(q.p, p) < 1.5) && spots.push({ p, node })
  const joined = new Map()
  const join = (i, j) => i !== j && joined.set(i, (joined.get(i) || new Set()).add(j)) && joined.set(j, (joined.get(j) || new Set()).add(i))
  for (const s of geo.shapes) {
    if (['seg', 'vec', 'ray', 'line'].includes(s.k)) join(...s.n)
    if (s.k === 'poly' || s.k === 'way') s.n.forEach((j, k) => (k || s.k === 'poly') && join(s.n.at(k - 1), j))
  }
  for (const i of joined.keys()) if (!hidden(geo.nodes[i], geo.nodes)) add(places[i], i)
  near.forEach((l, k) => near.slice(k + 1).forEach((m) => {
    if (l.axis && m.axis) return
    const p = meet(l.f, m.f)[0]
    add(p, p && (m.s != null ? [...p.map(p6), '', 'x', l.s, m.s, 0] : [...p.map(p6), '', 'o', l.s, onForm(l.f, ...p)]))
  }))
  const seen = curves.filter((c) => x + reach > c.lo && x - reach < c.hi)
  const on = (c, v) => (v >= c.lo && v <= c.hi ? c.at(v) : NaN)
  seen.forEach((c, k) => {
    if (Math.abs(x) < reach) add([0, on(c, 0)], [0, p6(on(c, 0)), '', 'c', c.id])
    for (const l of near) for (const p of Q.crossings((v) => on(c, v), l.f, x - reach, x + reach, 48)) add(p, l.axis ? [p6(p[0]), p6(p[1]), '', 'c', c.id] : [...p.map(p6), '', 'i', c.id, l.s, p6(span)])
    for (const m of seen.slice(k + 1)) for (const p of Q.crossings((v) => on(c, v), (v) => on(m, v), x - reach, x + reach, 48)) add(p, [...p.map(p6), '', 'i', c.id, m.id, p6(span)])
  })
  // ---- the ways out of each of them, as they go on the screen
  for (const { p, node } of spots.sort((q, r) => away(q.p, [x, y]) - away(r.p, [x, y]))) {
    // (right at a corner, or on one of its sides, a place is meant and no angle)
    const r = away(p, [x, y])
    if (r < 13) return null
    const rays = []
    const ray = (q, to, axis = false) => {
      const d = [(q[0] - p[0]) * wide, (q[1] - p[1]) * high]
      if (!(Math.hypot(...d) > 1)) return
      const u = Math.atan2(d[1], d[0])
      if (!rays.some((r) => Math.abs(Math.sin((r.u - u) / 2)) < 0.006)) rays.push({ u, q, to, axis })
    }
    if (typeof node === 'number') for (const j of joined.get(node) || []) if (places[j]) ray(places[j], j)
    const step = span / 8
    for (const l of lines) {
      const t = onForm(l.f, ...p, wide, high)
      if (away(atForm(l.f, t), p) > 1.5) continue
      for (const j of l.n) if (!hidden(geo.nodes[j], geo.nodes) && away(places[j], p) > 1.5) ray(places[j], j)
      const L = Math.hypot(...l.f.d)
      for (const w of [1, -1]) {
        const room = w > 0 ? l.f.hi - t : t - l.f.lo
        if (room * Math.hypot(l.f.d[0] * wide, l.f.d[1] * high) > 12) ray([0, 1].map((j) => p[j] + (l.f.d[j] / L) * step * w), ['j', l.s, w * span])
      }
    }
    for (const c of seen) {
      if (Math.abs(on(c, p[0]) - p[1]) * high > 1.5) continue
      for (const w of [1, -1]) {
        if (!Number.isFinite(on(c, p[0] + (w * 12) / wide))) continue
        // (a corner of the graph has another direction on each side)
        const q = stepOn(p, (v) => on(c, v), w * span)
        if (q) ray(q, ['j', c.id, w * span])
      }
    }
    for (const { f, axis } of axes) if (away(atForm(f, onForm(f, ...p, wide, high)), p) < 1.5) for (const w of [1, -1]) {
      const d = axis.map((v, j) => p6((v * w * 60) / (j ? high : wide)) + 0)
      ray([p[0] + d[0], p[1] + d[1]], ['s', ...d], true)
    }
    if (rays.length < 2) continue
    const u = Math.atan2((y - p[1]) * high, (x - p[0]) * wide)
    const turn = (v) => (((v - u) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
    const [a, b] = [rays.reduce((r, q) => (turn(q.u) > turn(r.u) ? q : r)), rays.reduce((r, q) => (turn(q.u) < turn(r.u) ? q : r))]
    const size = (b.u - a.u + 4 * Math.PI) % (2 * Math.PI)
    if (a === b || (a.axis && b.axis) || size < 0.05 || size > Math.PI - 0.03) continue
    if (Math.min(turn(b.u), 2 * Math.PI - turn(a.u)) * r < Math.min(6, (size * r) / 4)) return null
    return { o: node, a: a.to, b: b.to, at: [a.q, p, b.q] }
  }
  return null
}
// the construction with that angle in it, and the numbers of its three nodes
export function withCorner(geo, { o, a, b, at }) {
  const g = { nodes: [...geo.nodes], shapes: [...geo.shapes] }
  const own = typeof o === 'number' ? o : g.nodes.push(o) - 1
  const arm = (to, q) => (typeof to === 'number' ? to : g.nodes.push([...q.map(p6), '', to[0], own, ...to.slice(1)]) - 1)
  return { g, n: [arm(a, at[0]), own, arm(b, at[2])] }
}
// is an angle a right one? With different units only level and upright are square to each other, whatever the numbers say
export const squared = (n, v, even) => Math.abs(v - 90) < 0.05 && (even || [0, 2].every((j) => Math.min(Math.abs(n[j][0] - n[1][0]), Math.abs(n[j][1] - n[1][1])) === 0))
// the next Greek letter that no angle has
export const nextAngle = (geo) => [...'αβγδεφθ'].find((l) => !geo.shapes.some((s) => s.k === 'angle' && s.l === l)) || ''
// the next capital letter that no node has: A, B, … Z, A_1 …
export function nextName(geo, more = []) {
  const taken = new Set([...geo.nodes.map((q) => q[2]), ...more])
  for (let k = 0; ; k++) {
    const name = String.fromCharCode(65 + (k % 26)) + (k > 25 ? `_${Math.floor(k / 26)}` : '')
    if (!taken.has(name)) return name
  }
}

// ---------------------------------------------------------------- areas
// what can enclose an area: the graphs given ({ at, lo, hi, name }), the horizontal axis and what is drawn
const AXIS = 'the horizontal axis'
function edgesOf(geo, places, graphs, axis) {
  const curves = [...(axis ? [{ at: () => 0, lo: -Infinity, hi: Infinity, name: AXIS }] : []), ...graphs]
  const walls = []
  const line = (f, name) => {
    const ends = [f.lo, f.hi].map((t) => (Number.isFinite(t) ? [f.p[0] + f.d[0] * t, f.p[1] + f.d[1] * t] : [f.d[0] ? Math.sign(f.d[0]) * t : f.p[0], f.d[1] ? Math.sign(f.d[1]) * t : f.p[1]]))
    const [lo, hi] = [Math.min(ends[0][0], ends[1][0]), Math.max(ends[0][0], ends[1][0])]
    if (Math.abs(f.d[0]) < 1e-9 * Math.abs(f.d[1])) walls.push({ x: f.p[0], lo: Math.min(ends[0][1], ends[1][1]), hi: Math.max(ends[0][1], ends[1][1]) })
    else curves.push({ at: (x) => f.p[1] + ((x - f.p[0]) / f.d[0]) * f.d[1], lo, hi, name })
  }
  for (const s of geo.shapes) {
    if (s.n.some((i) => !places[i])) continue
    if (isLine(s)) {
      const f = formAt(s, places)
      if (f) line(f, 'a drawn line')
    } else if (s.k === 'poly' || s.k === 'rect') {
      const c = cornersAt(s, places)
      c.forEach((p, i) => {
        const q = c[(i + 1) % c.length]
        const d = [q[0] - p[0], q[1] - p[1]]
        if (d[0] || d[1]) line({ p, d, lo: 0, hi: 1 }, 'the side of a drawn shape')
      })
    } else if (s.k === 'way') {
      s.n.slice(1).forEach((j, k) => {
        const [p, q] = [places[s.n[k]], places[j]]
        if (p[0] !== q[0] || p[1] !== q[1]) line({ p, d: [q[0] - p[0], q[1] - p[1]], lo: 0, hi: 1 }, 'a drawn line')
      })
    } else if (Q.isCurved(s)) {
      const f = formAt(s, places)
      if (!f) continue
      for (const h of Q.halvesOf(f)) curves.push({ ...h, name: f.o ? 'a drawn circle' : 'a drawn curve' })
      const ends = f.lo == null ? [] : [Q.atCurved(f, f.lo), Q.atCurved(f, f.hi)]
      for (const [p, q] of s.e === 1 ? ends.map((e) => [f.o, e]) : s.e === 2 ? [ends] : []) line({ p, d: [q[0] - p[0], q[1] - p[1]], lo: 0, hi: 1 }, 'a drawn line')
    }
  }
  return { curves, walls }
}
// Where a word stands in a filled place: as near its middle as it fits without touching the edge, or a minus sign would
// be lost in a line. In a narrow place it stands beside it, on the side that nothing slants out of.
function roomIn(edge, [x, y], wide, high, box, axis = Infinity, clear = 0) {
  // the widest free stretch of a height
  const free = (h) => {
    const at = edge.flatMap((p, i) => {
      const q = edge[(i + 1) % edge.length]
      return p[1] <= h !== q[1] <= h ? [p[0] + ((h - p[1]) / (q[1] - p[1])) * (q[0] - p[0])] : []
    }).sort((a, b) => a - b)
    let best = null
    for (let i = 0; i + 1 < at.length; i += 2) if (!best || at[i + 1] - at[i] > best[1] - best[0]) best = [at[i], at[i + 1]]
    return best
  }
  const row = (h) => {
    const all = [h - high, h, h + high].map(free)
    return all.every(Boolean) ? [Math.max(...all.map((q) => q[0])), Math.min(...all.map((q) => q[1]))] : null
  }
  const [top, bottom] = [Math.min(...edge.map((p) => p[1])), Math.max(...edge.map((p) => p[1]))]
  for (let i = 0; i <= 40; i++) for (const h of [y + (i * (bottom - top)) / 40, y - (i * (bottom - top)) / 40]) {
    if (h < top || h > bottom || (Math.abs(h - axis) < clear * 0.6 && Math.abs(y - axis) >= clear * 0.6)) continue
    const q = row(h)
    if (q && q[1] - q[0] >= wide) return [Math.min(q[1] - wide / 2, Math.max(q[0] + wide / 2, x)), h, 'middle']
  }
  const ends = [y - high, y, y + high].map(free).filter(Boolean)
  if (!ends.length) return [x, y, 'middle']
  const [left, right] = [0, 1].map((k) => ends.map((q) => q[k]))
  const slant = (l) => Math.max(...l) - Math.min(...l)
  const [l, q] = [Math.min(...left) - 6, Math.max(...right) + 6]
  const onLeft = q + wide > box[2] || (l - wide >= box[0] && slant(left) < slant(right) - 1)
  return onLeft ? [l, y, 'end'] : [q, y, 'start']
}
// the closed place around the node of an area, or { open: where nothing closes it }
export function closedAt(geo, places, [x, y], graphs, axes, was = null, axis = true) {
  const { curves, walls } = edgesOf(geo, places, graphs, axis)
  const wide = axes.xmax - axes.xmin
  const upright = { x: 0, lo: -Infinity, hi: Infinity }
  // time begins at zero; elsewhere the vertical axis closes a place that nothing else does
  const tries = !axis ? [walls] : axes.xl === 't' ? [[...walls, upright]] : [walls, [...walls, upright]]
  let first = null
  for (const w of tries) for (const span of [was && [was[0] - (was[1] - was[0]), was[1] + (was[1] - was[0])], [x - 2 * wide, x + 2 * wide]]) {
    if (!span || !(x > span[0] && x < span[1])) continue
    const r = placeAt([x, y], curves, w, span)
    if (!r.open) return r
    first ||= r
  }
  return first
}
const placeOf = (geo, places, s, graphs, axes) => {
  const r = closedAt(geo, places, places[s.n[0]], graphs, axes, s.w)
  return r.open ? null : r
}
// the smallest drawn shape around a place, as its number, or -1
export function shapeAround(geo, places, [x, y]) {
  let [best, size] = [-1, Infinity]
  geo.shapes.forEach((s, i) => {
    if (s.n.some((j) => !places[j])) return
    const v = areaOf(s, places)
    if (v == null || v >= size) return
    const f = Q.isCurved(s) && formAt(s, places)
    const edge = !f ? cornersAt(s, places) : f.lo != null && [...(s.e === 1 ? [f.o] : []), ...Array.from({ length: 65 }, (_, k) => Q.atCurved(f, f.lo + ((f.hi - f.lo) * k) / 64))]
    if (edge ? holds([x, y], edge) : Q.sideOf(f)(x, y) < 0) [best, size] = [i, v]
  })
  return best
}

// ---------------------------------------------------------------- what is measured, in the axes' own numbers
const cornersAt = (s, places) => {
  const n = s.n.map((i) => places[i])
  return s.k === 'rect' ? [n[0], [n[1][0], n[0][1]], n[1], [n[0][0], n[1][1]]] : n
}
// How big a filled place is on a graph: what lies below the horizontal axis counts as negative there, like an integral.
// A graph has different units on its axes, or a function or measured points beside the place; without them it is plain geometry,
// where an area is never negative. Between two lines that both stay off the axis it is what lies between them.
const ofGraph = (axes) => (axes.xu || '') !== (axes.yu || '')
const signedPlace = (r, axes, graphs) =>
  r.above.includes(AXIS) && (ofGraph(axes) || r.below.some((name) => graphs.some((q) => q.name === name))) ? -r.size : r.size
// a drawn shape: only one with a side on the axis lies against it, and the rest of its edge is the line of the graph
export function signedArea(s, places, axes) {
  const c = cornersAt(s, places)
  const size = measureOf(s, places)
  if (!ofGraph(axes)) return size
  const high = Math.max(...c.map((p) => Math.abs(p[1])))
  const side = (p, q) => Math.max(Math.abs(p[1]), Math.abs(q[1])) < 1e-9 * high
  let [along, under] = [0, 0]
  c.forEach((p, i) => {
    const q = c[(i + 1) % c.length]
    if (side(p, q)) along += q[0] - p[0]
    under += ((q[0] - p[0]) * (p[1] + q[1])) / 2
  })
  return along && under ? -Math.sign(along) * under : size
}
// how much a closed shape holds, or null when it is not closed
export function areaOf(s, places) {
  if (s.k === 'poly' || s.k === 'rect') return measureOf(s, places)
  return Q.isCurved(s) ? Q.sizeOf(formAt(s, places), s.e) : null
}
export const isClosed = (s) => ['poly', 'rect', 'ell', 'con5'].includes(s?.k) || (Q.isRound(s) && (!Q.isArc(s) || Boolean(s.e)))
export function measureOf(s, places) {
  const n = s.n.map((i) => places[i])
  if (n.some((p) => !p)) return null
  const d = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
  if (['seg', 'vec', 'gap'].includes(s.k)) return d(n[0], n[1])
  if (s.k === 'way') return n.slice(1).reduce((sum, p, i) => sum + d(n[i], p), 0)
  if (Q.isRound(s)) return formAt(s, places)?.r ?? null
  if (s.k === 'poly' || s.k === 'rect') {
    const c = cornersAt(s, places)
    return Math.abs(c.reduce((sum, p, i) => sum + p[0] * c[(i + 1) % c.length][1] - c[(i + 1) % c.length][0] * p[1], 0)) / 2
  }
  if (s.k === 'angle') {
    if (!d(n[1], n[0]) || !d(n[1], n[2])) return null
    const [a, b] = [n[0], n[2]].map((p) => Math.atan2(p[1] - n[1][1], p[0] - n[1][0]))
    let v = Math.abs(deg(b - a)) % 360
    if (v > 180) v = 360 - v
    return s.o ? 360 - v : v
  }
  if (s.k === 'steps') return [n[1][0] - n[0][0], n[1][1] - n[0][1]]
  if (s.k === 'span') return Math.abs(s.o ? n[1][1] - n[0][1] : n[1][0] - n[0][0])
  return null
}

// ---------------------------------------------------------------- the drawing, as simple parts in pixels
// X, Y: numbers to pixels; box: [left, top, right, bottom] of what is seen; k: how big the marks are; say: a number as
// it is written; axes: their quantities and units; top: how far down the word of a band stands; foot: [x, y] in pixels where the axes cross. -> [{ t: 'path', pts,
// close, smooth, fill, w, dash, c }, { t: 'oval', … }, { t: 'head', … }, { t: 'dot', … }, { t: 'text', … }], each with s,
// the shape, or n, the node, it belongs to
export function partsOf(geo, places, { X, Y, box, k = 1, say, axes, areaUnit = '', foot, graphs = [], loose = false, top = 24 * k }) {
  const out = []
  const px = (p) => [X(p[0]), Y(p[1])]
  const plain = !axes.xu && !axes.yu
  const even = (axes.xu || '') === (axes.yu || '') // a length has a meaning
  const inside = ([x, y], m = 1) => x >= box[0] - m && x <= box[2] + m && y >= box[1] - m && y <= box[3] + m
  const named = (l, v) => (l && v ? `${l} = ${v}` : l || v)
  const unit = (u) => (u ? `\\ \\text{${raised(u)}}` : '')
  const letter = (l, or) => (l || or).replace(/_(?!\{)(\w+)/g, '_{$1}')
  const equation = (form) => Q.equationOf(form, letter(axes.xl, 'x'), letter(axes.yl, 'y'), quiet(say, axes))
  // what is measured on a line or along it
  const lineSays = (s, form) => {
    const what = saysOf(s)
    if (what === 'l') return even ? say(measureOf(s, places)) + unit(axes.xu) : ''
    if (what === 'q') return equation(form)
    const k = form.d[1] / form.d[0]
    return what === 'k' && Math.abs(form.d[0]) > 1e-9 * Math.abs(form.d[1]) ? `k = ${say(k)}${plain || even ? '' : unit(axes.xu ? `${axes.yu || '1'}/${axes.xu}` : axes.yu)}` : ''
  }
  const head = (s, p, a, size, more) => inside(p, 3) && out.push({ c: s.c || 0, s: geo.shapes.indexOf(s), t: 'head', x: p[0], y: p[1], a, size, ...more })
  // circles, arcs and the conics
  function curved(s, n, { put, stroke, word, tip }) {
    const f = formAt(s, places)
    if (!f) return
    const shut = f.lo != null && s.e
    const o = f.o && px(f.o)
    const [rx, ry] = f.o ? [Math.abs(X(f.r) - X(0)), Math.abs(Y(f.r) - Y(0))] : []
    if (f.o && f.lo == null && o[0] - rx >= box[0] && o[0] + rx <= box[2] && o[1] - ry >= box[1] && o[1] + ry <= box[3]) put({ t: 'oval', x: o[0], y: o[1], rx, ry, w: 1.8 * k, dash: s.d, fill: s.f ? 0.14 : 0 })
    else {
      const seen = [Math.min(back(X, box[0]), back(X, box[2])), Math.min(back(Y, box[1]), back(Y, box[3])), Math.max(back(X, box[0]), back(X, box[2])), Math.max(back(Y, box[1]), back(Y, box[3]))]
      for (const { pts, close } of Q.traced(f, px, seen, box)) {
        const edge = shut === 1 ? [o, ...pts] : pts
        if (s.f && (close || shut)) {
          const cut = cutBox(edge, box)
          if (cut.length > 2) put({ t: 'path', pts: cut, close: true, fill: 0.14 })
        }
        const line = close || shut ? [...edge, edge[0]] : edge
        // (a closed line that is all in sight is one piece, so its dashes meet)
        if (line.every((p) => inside(p))) close || shut ? stroke(line.slice(0, -1), { close: true }) : stroke(line)
        else for (const q of runs(line, box)) stroke(q)
        if (s.h && !shut) {
          const end = n.at(-1) && px(n.at(-1))
          const far = (p) => Math.hypot(p[0] - end[0], p[1] - end[1])
          tip(far(line[0]) < far(line.at(-1)) ? [...line].reverse() : line, 10 * k)
        }
      }
    }
    const what = s.m && saysOf(s)
    const mid = f.lo == null ? 0 : (f.lo + f.hi) / 2
    const to = (u, by) => { const e = px(Q.atCurved(f, u)); const L = Math.hypot(e[0] - o[0], e[1] - o[1]) || 1; return [e[0] + ((e[0] - o[0]) / L) * by, e[1] + ((e[1] - o[1]) / L) * by] }
    const side = (u) => (Math.cos(u) > 0.3 ? 'start' : Math.cos(u) < -0.3 ? 'end' : 'middle')
    if (what === 'q') {
      // beside the first piece of it that is in sight
      if (f.o) word(equation(f), ...((p) => [p[0], p[1] - 10 * k])(to(Math.PI / 4, 10 * k)), { side: 'start' })
      else {
        const lines = out.filter((q) => q.s === geo.shapes.indexOf(s) && q.t === 'path' && q.w).map((q) => q.pts)
        const tex = equation(f)
        const at = tex && besideCurve(lines, wideOf({ tex, size: 16 * k }), k, box, [X(0), Y(0)])
        if (at) word(tex, at[0], at[1], { side: 'start', size: 16 * k })
      }
    } else if (what === 'a') {
      const size = Q.sizeOf(f, s.e)
      const at = f.conic ? px(f.m) : f.lo == null ? o : shut === 1 ? to(mid, -Math.hypot(rx * Math.cos(mid), ry * Math.sin(mid)) * 0.38) : to(mid, -Math.max(12 * k, (1 - Math.cos((f.hi - f.lo) / 2)) * ry * 0.45))
      if (size != null) word(`A = ${say(size)}${unit(areaUnit)}`, at[0], at[1] + (f.lo == null ? 17 * k : 0))
    } else if (f.o && even) {
      const u = unit(axes.xu)
      if (what === 'c') f.lo == null ? word(`C = ${say(Q.lengthOf(f))}${u}`, ...to(-Math.PI / 4, 12 * k), { side: 'start' }) : word(`${say(Q.lengthOf(f))}${u}`, ...to(mid, 13 * k), { side: side(mid) })
      if (what === 'g') word(`${say(((f.hi - f.lo) * 180) / Math.PI, 1)}°`, ...to(mid, -Math.hypot(rx * Math.cos(mid), ry * Math.sin(mid)) + 26 * k))
      if (what === 'r' || what === 'd') {
        const on = s.k === 'circle' ? n[1] : Q.atCurved(f, f.lo ?? 0.35)
        const [a, e] = [what === 'd' ? px([2 * f.o[0] - on[0], 2 * f.o[1] - on[1]]) : o, px(on)]
        const q = cutLine(a, e, box)
        if (q && shut !== 1) put({ t: 'path', pts: q, w: 1.2 * k, dash: true })
        word(`${what} = ${say(what === 'd' ? 2 * f.r : f.r)}${u}`, (o[0] + e[0]) / 2, (o[1] + e[1]) / 2 - 11 * k)
      }
    }
    if (!s.l) return
    if (f.o && f.lo == null) word(s.l, o[0] + rx * 0.71 + 11 * k, o[1] - ry * 0.71 - 9 * k)
    else if (f.o) word(s.l, ...to(mid + (what === 'c' ? 0.35 * (f.hi - mid) : 0), 13 * k), { side: side(mid) })
    else {
      const line = out.filter((q) => q.s === geo.shapes.indexOf(s) && q.t === 'path' && q.w)[0]?.pts
      const at = line?.[Math.floor(line.length * 0.2)]
      if (at) word(s.l, at[0] + 11 * k, at[1] - 9 * k)
    }
  }
  geo.shapes.forEach((s, i) => {
    const n = s.n.map((j) => places[j])
    if (n.some((p) => !p)) return
    const c = s.c || 0
    const put = (part) => out.push({ c, s: i, ...part })
    const stroke = (pts, more) => put({ t: 'path', pts, w: 1.8 * k, dash: s.d, ...more })
    // an arrow at the end of a curved line
    const tip = (pts, size) => {
      const [p, q] = [pts.findLast((w) => Math.hypot(w[0] - pts.at(-1)[0], w[1] - pts.at(-1)[1]) > size * 0.6) || pts[0], pts.at(-1)]
      head(s, q, Math.atan2(q[1] - p[1], q[0] - p[0]), size)
    }
    const word = (tex, x, y, more) => tex && inside([x, y]) && put({ t: 'text', tex, x, y, size: 14 * k, ...more })
    if (isLine(s)) {
      const form = formAt(s, places)
      if (!form) return
      const [a, b] = ends(form, X, Y, box)
      if (!a) return
      stroke([a, b])
      if (s.k === 'vec') {
        const [p, q] = n.map(px)
        if (inside(q, 3)) put({ t: 'head', x: q[0], y: q[1], a: Math.atan2(q[1] - p[1], q[0] - p[0]), size: 10 * k })
      }
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      let v = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
      if (v[1] > 0 || (!v[1] && v[0] < 0)) v = [-v[0], -v[1]]
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      for (let j = 0; j < (s.q || 0); j++) {
        const t = (j - (s.q - 1) / 2) * 5 * k
        const m = [mid[0] + ((b[0] - a[0]) / len) * t, mid[1] + ((b[1] - a[1]) / len) * t]
        put({ t: 'path', pts: [[m[0] - v[0] * 5 * k, m[1] - v[1] * 5 * k], [m[0] + v[0] * 5 * k, m[1] + v[1] * 5 * k]], w: 1.6 * k })
      }
      const tex = named(s.l, s.m ? lineSays(s, form) : '')
      if (tex) {
        // a line that goes on is named near its end
        const [p, q] = s.n.length === 2 ? n.map(px) : []
        const both = s.k === 'line' && s.m && p && inside(p) && inside(q) // what is measured stands between its two points
        const at = both ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : s.k === 'seg' || s.k === 'vec' ? mid : [a, b].reduce((p, q) => (q[0] > p[0] ? q : p)).map((w, j) => w * 0.9 + mid[j] * 0.1)
        const wide = Math.min(5, tex.replace(/\\[a-z]+/gi, '').length / 2) * 7 * k
        word(tex, at[0] + v[0] * (11 * k + Math.abs(v[0]) * wide), at[1] + v[1] * 13 * k)
      }
    } else if (s.k === 'poly' || s.k === 'rect') {
      const c2 = cornersAt(s, places).map(px)
      if (s.f) {
        const cut = cutBox(c2, box)
        if (cut.length > 2) put({ t: 'path', pts: cut, close: true, fill: 0.14 })
      }
      if (c2.every((p) => inside(p))) stroke(c2, { close: true })
      else c2.forEach((p, j) => {
        const q = cutLine(p, c2[(j + 1) % c2.length], box)
        if (q) stroke(q)
      })
      const mid = [0, 1].map((j) => c2.reduce((sum, p) => sum + p[j], 0) / c2.length)
      const unitOf = plain ? '' : unit(areaUnit)
      const tex = named(s.l, s.m ? say(signedArea(s, places, axes)) + unitOf : '')
      const [x, y, side] = roomIn(c2, mid, wideOf({ tex, size: 14 * k }) + 8 * k, 10 * k, box)
      word(tex, x, y, { side })
    } else if (s.k === 'way') {
      const pts = n.map(px)
      for (const q of runs(pts, box)) stroke(q)
      const at = pts.length >> 1
      const [a, b] = [pts[at - 1], pts[at]]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const up = b[0] < a[0] ? -1 : 1
      word(named(s.l, s.m ? lineSays(s) : ''), (a[0] + b[0]) / 2 + (up * (b[1] - a[1]) * 14 * k) / len, (a[1] + b[1]) / 2 - (up * (b[0] - a[0]) * 14 * k) / len)
    } else if (s.k === 'gap') {
      const [a, b] = n.map(px)
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const cut = len > 1 && cutLine(a, b, box)
      if (!cut) return
      stroke(cut, { w: 1.3 * k })
      const turn = Math.atan2(b[1] - a[1], b[0] - a[0])
      if (len > 22 * k) head(s, b, turn, 8 * k), head(s, a, turn + Math.PI, 8 * k)
      let v = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len]
      if (v[1] > 0 || (!v[1] && v[0] < 0)) v = [-v[0], -v[1]]
      const tex = named(s.l, s.m ? lineSays(s) : '')
      const wide = (wideOf({ tex: tex || '', size: 14 * k }) / 2) * Math.abs(v[0])
      word(tex, (a[0] + b[0]) / 2 + v[0] * (9 * k + wide), (a[1] + b[1]) / 2 + v[1] * 13 * k)
    } else if (Q.isCurved(s)) curved(s, n, { put, stroke, word, tip })
    else if (s.k === 'angle') {
      const [a, o, b] = n.map(px)
      const v = measureOf(s, places)
      if (v == null || !inside(o)) return
      const [a1, a2] = [a, b].map((p) => Math.atan2(p[1] - o[1], p[0] - o[0]))
      let turn = a2 - a1
      while (turn > Math.PI) turn -= 2 * Math.PI
      while (turn <= -Math.PI) turn += 2 * Math.PI
      if (s.o) turn -= Math.sign(turn || 1) * 2 * Math.PI
      const r = Math.min(24 * k, 0.5 * Math.min(Math.hypot(a[0] - o[0], a[1] - o[1]), Math.hypot(b[0] - o[0], b[1] - o[1])))
      const on = (t, far = r) => [o[0] + far * Math.cos(a1 + turn * t), o[1] + far * Math.sin(a1 + turn * t)]
      const right = squared(n, v, even)
      if (right) {
        const [p, q] = [on(0, r * 0.55), on(1, r * 0.55)]
        put({ t: 'path', pts: [p, [p[0] + q[0] - o[0], p[1] + q[1] - o[1]], q], w: 1.5 * k })
      } else {
        const arc = (far) => Array.from({ length: 25 }, (_, j) => on(j / 24, far))
        put({ t: 'path', pts: [o, ...arc(r)], close: true, fill: 0.14 })
        for (let j = 0; j < (s.q || 1); j++) put({ t: 'path', pts: arc(r - j * 3.5 * k), w: 1.5 * k })
        if (s.h) tip(arc(r), 7 * k)
      }
      const tex = named(letter(s.l, ''), even && s.m && !(right && !s.l) ? `${say(v, 1)}°` : '')
      const far = r + (9 + Math.min(5, tex.replace(/\\[a-z]+/gi, 'x').length) * 3.2 * Math.abs(Math.cos(a1 + turn / 2))) * k
      word(tex, ...on(0.5, far))
    } else if (s.k === 'steps') {
      const [a, b] = n.map(px)
      const m = [b[0], a[1]]
      for (const [p, q] of [[a, m], [m, b]]) {
        const cut = cutLine(p, q, box)
        if (cut) stroke(cut, { w: 1.5 * k, dash: s.d })
      }
      if (s.m) {
        const [dx, dy] = measureOf(s, places)
        const q = (l) => l.replace(/_(?!\{)(\w+)/g, '_{$1}')
        word(`\\Delta ${q(axes.xl)} = ${say(dx)}${unit(axes.xu)}`, (a[0] + m[0]) / 2, m[1] + (b[1] <= a[1] ? 13 : -13) * k)
        const t = `\\Delta ${q(axes.yl)} = ${say(dy)}${unit(axes.yu)}`
        word(t, m[0] + (b[0] >= a[0] ? 1 : -1) * 8 * k, (m[1] + b[1]) / 2, { side: b[0] >= a[0] ? 'start' : 'end' })
      }
    } else if (s.k === 'guides') {
      const p = px(n[0])
      if (!inside(p)) return
      for (const q of [[p[0], foot[1]], [foot[0], p[1]]]) put({ t: 'path', pts: [p, q], w: 1.3 * k, dash: true })
      if (s.m) {
        word(say(n[0][0]), p[0], foot[1] + 14 * k)
        word(say(n[0][1]), foot[0] - 7 * k, p[1], { side: 'end' })
      }
    } else if (s.k === 'area') {
      const r = placeOf(geo, places, s, graphs, axes)
      // nothing closes it any more: a mark that can still be selected
      if (!r) return loose && word('?', ...px(places[s.n[0]]), { size: 20 * k })
      const cut = cutBox(r.outline.map(px), box)
      if (cut.length < 3) return
      put({ t: 'path', pts: cut, close: true, fill: 0.2 })
      // (clear of the axis and its numbers)
      const mid = px(r.mid)
      const room = 24 * k
      if (Math.abs(mid[1] - Y(0)) < room && Math.max(...cut.map((q) => Math.abs(q[1] - Y(0)))) > room) mid[1] = Y(0) + (r.mid[1] < 0 ? room : -room * 0.6)
      const tex = named(s.l, s.m ? say(signedPlace(r, axes, graphs)) + (plain ? '' : unit(areaUnit)) : '')
      const [x, y, side] = roomIn(cut, mid, wideOf({ tex, size: 16 * k }) + 8 * k, 11 * k, box, Y(0), room)
      word(tex, side === 'middle' ? Math.min(box[2] - 30, Math.max(box[0] + 30, x)) : x, y, { size: 16 * k, side })
    } else if (s.k === 'span') {
      const [a, b] = n.map(px)
      const from = s.o ? [b[0], a[1]] : [a[0], b[1]]
      const len = s.o ? b[1] - a[1] : b[0] - a[0]
      // down from where it begins, past the arrow a little
      const reach = (s.o ? b[0] - a[0] : b[1] - a[1])
      if (Math.abs(reach) > 4 * k) {
        const q = s.o ? [from[0] + Math.sign(reach) * 5 * k, from[1]] : [from[0], from[1] + Math.sign(reach) * 5 * k]
        const cut = cutLine(a, q, box)
        if (cut) put({ t: 'path', pts: cut, w: 1.1 * k, dash: true })
      }
      const cut = Math.abs(len) > 1 && cutLine(from, b, box)
      if (!cut) return
      stroke(cut, { w: 1.4 * k })
      const turn = s.o ? (Math.sign(len) * Math.PI) / 2 : len < 0 ? Math.PI : 0
      if (Math.abs(len) > 20 * k) head(s, b, turn, 8 * k), head(s, from, turn + Math.PI, 8 * k)
      const value = `${say(measureOf(s, places))}${unit(s.o ? axes.yu : axes.xu)}`
      const what = letter(s.l, '') || `\\Delta ${letter(s.o ? axes.yl : axes.xl, s.o ? 'y' : 'x')}`
      const tex = s.m ? `${what} = ${value}` : letter(s.l, '')
      if (s.o) word(tex, b[0] + 9 * k, (from[1] + b[1]) / 2, { side: 'start' })
      else word(tex, (from[0] + b[0]) / 2, b[1] + (Math.abs(reach) > 4 * k && reach > 0 ? 13 : -12) * k)
    } else if (s.k === 'band') {
      const [a, b] = n.map(px)
      const i = s.o ? 1 : 0
      const [lo, hi] = [Math.min(a[i], b[i]), Math.max(a[i], b[i])]
      const [from, to] = [Math.max(lo, box[i]), Math.min(hi, box[i + 2])]
      if (from >= to) return
      const line = (v) => (s.o ? [[box[0], v], [box[2], v]] : [[v, box[1]], [v, box[3]]])
      put({ t: 'path', pts: [...line(from), ...line(to).reverse()], close: true, fill: 0.12, soft: true })
      for (const v of [lo, hi]) if (v >= box[i] && v <= box[i + 2]) put({ t: 'path', pts: line(v), w: 1.3 * k, dash: true })
      if (s.o) word(letter(s.l, ''), box[2] - 14 * k - (loose ? 30 : 0), (from + to) / 2, { side: 'end' })
      else word(letter(s.l, ''), (from + to) / 2, box[1] + top)
    } else if (s.k === 'brace') {
      const [a, b] = n.map(px)
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      if (len < 2 || !n.some((p) => inside(px(p)))) return
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      let v = [-u[1], u[0]]
      if (v[1] > 0 || (!v[1] && v[0] < 0)) v = [-v[0], -v[1]]
      if (s.o) v = [-v[0], -v[1]]
      const pts = braceOf(len, Math.min(9 * k, len / 4)).map(([t, w]) => [a[0] + u[0] * t + v[0] * (w + 4 * k), a[1] + u[1] * t + v[1] * (w + 4 * k)])
      for (const q of runs(pts, box)) stroke(q, { w: 1.5 * k })
      const top = pts[(pts.length - 1) / 2]
      const tex = letter(s.l, '')
      const wide = Math.abs(v[0]) > 0.35
      word(tex, top[0] + v[0] * 7 * k, top[1] + v[1] * 12 * k, { side: wide ? (v[0] > 0 ? 'start' : 'end') : 'middle' })
    } else if (s.k === 'note') {
      const [a, b] = n.map(px)
      const [dx, dy] = [a[0] - b[0], a[1] - b[1]]
      // the arrow leaves the words where it does not cross them
      const over = Math.abs(dx) < Math.abs(dy) * 0.8
      const side = over ? 'middle' : dx < 0 ? 'start' : 'end'
      const from = over ? [b[0], b[1] + Math.sign(dy) * 12 * k] : [b[0] + Math.sign(dx) * 6 * k, b[1]]
      const len = Math.hypot(a[0] - from[0], a[1] - from[1])
      if (len > 14 * k) {
        // (it stops just before what it points at)
        const end = [a[0] - ((a[0] - from[0]) / len) * 6 * k, a[1] - ((a[1] - from[1]) / len) * 6 * k]
        const cut = cutLine(from, end, box)
        if (cut) stroke(cut, { w: 1.4 * k })
        head(s, end, Math.atan2(end[1] - from[1], end[0] - from[0]), 8 * k)
      }
      word(s.l, ...b, { words: true, side, size: 15 * k })
    } else if (s.k === 'text') word(s.l, ...px(n[0]), { words: true, side: 'start', size: 15 * k })
    else if (s.k === 'pen') {
      const pts = []
      for (let j = 0; j < s.p.length; j += 2) pts.push([X(s.p[j]), Y(s.p[j + 1])])
      for (const q of runs(pts, box)) stroke(q, { smooth: true, w: 2.4 * k })
    }
  })
  // the nodes: named ones, and those that are drawn for their own sake
  const own = new Set()
  const open = new Set()
  const silent = (i) => geo.shapes.every((s) => !s.n.includes(i) || ['angle', 'span', 'band', 'brace', 'note'].includes(s.k))
  geo.shapes.forEach((s) => s.k === 'dot' && (own.add(s.n[0]), s.h && open.add(s.n[0])))
  geo.nodes.forEach((q, i) => {
    if (!places[i]) return
    const p = px(places[i])
    if (!inside(p) || (hidden(q, geo.nodes) && !q[2])) return
    const colors = geo.shapes.filter((s) => s.n.includes(i) && !QUIET.includes(s.k))
    const bare = geo.shapes.every((s) => !s.n.includes(i) || QUIET.includes(s.k))
    if (bare && !q[2] && geo.shapes.some((s) => s.k === 'area' && s.n.includes(i))) return // an area shows no point
    out.push({ t: 'dot', x: p[0], y: p[1], c: colors.find((s) => s.c)?.c || 0, n: i, own: own.has(i) || Boolean(q[2]) || (['x', 'c', 'i'].includes(q[3]) && !silent(i)) || geo.shapes.some((s) => (SHOWN[s.k] || []).some((k) => s.n[k] === i)), bare, on: q[3] === 'p', ...(open.has(i) ? { open: true } : {}) })
    if (!q[2]) return
    // away from what it is joined to
    let [vx, vy] = [0, 0]
    for (const s of geo.shapes) {
      if (s.k === 'way') {
        const j = s.n.indexOf(i)
        if (j >= 0) for (const w of [s.n[j - 1], s.n[j + 1]]) if (w != null && places[w]) {
          const e = px(places[w])
          const L = Math.hypot(e[0] - p[0], e[1] - p[1]) || 1
          ;(vx -= (e[0] - p[0]) / L), (vy -= (e[1] - p[1]) / L)
        }
        continue
      }
      const c2 = s.k === 'poly' ? s.n : ['seg', 'vec', 'ray', 'line', 'rect'].includes(s.k) ? s.n : []
      const at = c2.indexOf(i)
      if (at < 0) continue
      for (const j of s.k === 'poly' ? [c2[(at + 1) % c2.length], c2[(at + c2.length - 1) % c2.length]] : c2.filter((j) => j !== i)) {
        if (!places[j]) continue
        const w = px(places[j])
        const L = Math.hypot(w[0] - p[0], w[1] - p[1]) || 1
        ;(vx -= (w[0] - p[0]) / L), (vy -= (w[1] - p[1]) / L)
      }
    }
    const L = Math.hypot(vx, vy)
    ;[vx, vy] = L > 0.2 ? [vx / L, vy / L] : [0.6, -0.8]
    out.push({ t: 'text', tex: q[2].replace(/_(?!\{)(\w+)/g, '_{$1}'), x: p[0] + vx * 15 * k, y: p[1] + vy * 15 * k, size: 15 * k, c: 0, n: i })
  })
  return spread(out, k, box)
}
// their places are for the hand only
const QUIET = ['text', 'note', 'guides', 'area', 'band']
// half a brace and its mirror image, along it and out from it
function braceOf(len, h) {
  const bend = (p, c, q) => Array.from({ length: 8 }, (_, i) => { const t = (i + 1) / 8; return [0, 1].map((j) => (1 - t) ** 2 * p[j] + 2 * t * (1 - t) * c[j] + t * t * q[j]) })
  const half = [[0, 0], ...bend([0, 0], [0, h / 2], [h / 2, h / 2]), ...bend([len / 2 - h / 2, h / 2], [len / 2, h / 2], [len / 2, h])]
  return [...half, ...half.slice(0, -1).reverse().map(([t, w]) => [len - t, w])]
}
const quiet = (say, axes) => (v) => say(Math.abs(v) < 1e-9 * Math.max(axes.ymax - axes.ymin || 0, 1e-300) ? 0 : v)
// the centers and foci of a shape are always seen
const SHOWN = { circle: [0], comp: [0], arc: [0], ell: [0, 1], hyp: [0, 1], para: [0] }
// the number that X or Y puts at a pixel
const back = (at, v) => (v - at(0)) / (at(1) - at(0))
// texts that would stand on each other make room: what was written by hand stays, a measured number moves a little
const wideOf = (q) => Math.max(1, q.tex.replace(/\\[a-z]+/gi, 'x').replace(/[{}_^$\\ ]/g, '').length) * q.size * 0.52
// a long equation beside its own curve: the first place where it is whole, off the curve and off the numbers of the axes
function besideCurve(lines, w, k, box, [ox, oy]) {
  const h = 11 * k
  const all = lines.flatMap((l) => l.slice(1).flatMap((q, i) => [0, 0.25, 0.5, 0.75].map((t) => [l[i][0] + (q[0] - l[i][0]) * t, l[i][1] + (q[1] - l[i][1]) * t])))
  let best = null
  for (const line of lines)
    for (const part of [0.8, 0.65, 0.9, 0.5, 0.35, 0.2, 0.1])
      for (const [dx, dy] of [[10 * k, 0], [-w - 10 * k, 0], [10 * k, -20 * k], [10 * k, 20 * k], [-w - 10 * k, 20 * k], [-w - 10 * k, -20 * k], [-w / 2, -24 * k], [-w / 2, 24 * k]]) {
        const p = line[Math.floor((line.length - 1) * part)]
        // (pushed in where the paper ends)
        const x = Math.max(box[0] + 6 * k, Math.min(box[2] - w - 6 * k, p[0] + dx))
        const y = Math.max(box[1] + h + 3 * k, Math.min(box[3] - h - 3 * k, p[1] + dy))
        const on = (q) => q[0] > x - 5 * k && q[0] < x + w + 5 * k && Math.abs(q[1] - y) < h
        const cost = all.filter(on).length * 10 + (y > oy - h && y < oy + h + 18 * k ? 40 : 0) + (x < ox + 4 * k && x + w > ox - 24 * k ? 15 : 0)
        if (!cost) return [x, y]
        if (!best || cost < best[2]) best = [x, y, cost]
      }
  return best
}
function spread(parts, k, box) {
  const texts = parts.filter((q) => q.t === 'text')
  const put = []
  const rect = (q, dx = 0, dy = 0) => {
    const w = wideOf(q)
    const l = q.side === 'start' ? q.x : q.side === 'end' ? q.x - w : q.x - w / 2
    return [l + dx - 1, q.y + dy - q.size * 0.5, l + w + dx + 1, q.y + dy + q.size * 0.5]
  }
  const dots = parts.filter((q) => q.t === 'dot' && q.own).map((q) => [q.x - 3 * k, q.y - 3 * k, q.x + 3 * k, q.y + 3 * k, q.n])
  const hits = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]
  for (const q of [...texts].sort((a, b) => Number(Boolean(b.words)) - Number(Boolean(a.words)) || Number(a.n == null) - Number(b.n == null))) {
    if (!q.words) {
      const h = 15 * k
      const ways = [[0, 0], [0, -h], [0, h], [h, -h], [-h, -h], [h, h], [-h, h], [2 * h, 0], [-2 * h, 0], [0, -2 * h], [0, 2 * h]]
      const bad = ([dx, dy]) => {
        const r = rect(q, dx, dy)
        return put.filter((o) => hits(r, o)).length * 2 + dots.filter((o) => o[4] !== q.n && hits(r, o)).length + (r[0] < box[0] - 20 || r[2] > box[2] + 20 ? 1 : 0) + Math.hypot(dx, dy) / 1e4
      }
      const [dx, dy] = ways.reduce((a, b) => (bad(b) < bad(a) ? b : a))
      q.x += dx
      q.y += dy
    }
    put.push(rect(q))
  }
  return parts
}
// the visible part of a line, both ends in pixels
function ends(form, X, Y, box) {
  const [p, d] = [form.p, form.d]
  const [a, b] = [[X(p[0]), Y(p[1])], [X(p[0] + d[0]), Y(p[1] + d[1])]]
  const L = Math.hypot(b[0] - a[0], b[1] - a[1])
  if (!L) return []
  const far = (Math.hypot(box[2] - box[0], box[3] - box[1]) + Math.hypot(a[0] - (box[0] + box[2]) / 2, a[1] - (box[1] + box[3]) / 2)) / L
  const at = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  return cutLine(at(Math.max(form.lo, -far)), at(Math.min(form.hi, far)), box) || []
}
export function cutLine(p, q, [l, t, r, b]) {
  let [t0, t1] = [0, 1]
  const d = [q[0] - p[0], q[1] - p[1]]
  for (const [i, lo, hi] of [[0, l, r], [1, t, b]]) {
    if (!d[i]) {
      if (p[i] < lo || p[i] > hi) return null
      continue
    }
    const [u, w] = [(lo - p[i]) / d[i], (hi - p[i]) / d[i]]
    t0 = Math.max(t0, Math.min(u, w))
    t1 = Math.min(t1, Math.max(u, w))
  }
  if (t0 >= t1) return null
  return [t0, t1].map((k) => [p[0] + d[0] * k, p[1] + d[1] * k])
}
// an outline cut at the four sides of the box
function cutBox(pts, [l, t, r, b]) {
  let out = pts
  for (const [i, lim, s] of [[0, l, 1], [0, r, -1], [1, t, 1], [1, b, -1]]) {
    const was = out
    out = []
    was.forEach((p, k) => {
      const q = was[(k + 1) % was.length]
      const [a, c] = [(p[i] - lim) * s >= 0, (q[i] - lim) * s >= 0]
      if (a) out.push(p)
      if (a !== c) {
        const u = (lim - p[i]) / (q[i] - p[i])
        out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u])
      }
    })
  }
  return out
}
// a path as the pieces of it inside the box
function runs(pts, box) {
  const out = []
  let cur = null
  for (let k = 1; k < pts.length; k++) {
    const q = cutLine(pts[k - 1], pts[k], box)
    if (!q) {
      cur = null
      continue
    }
    const joined = cur && Math.hypot(cur.at(-1)[0] - q[0][0], cur.at(-1)[1] - q[0][1]) < 0.01
    if (joined) cur.push(q[1])
    else out.push((cur = q))
  }
  return out
}

// ---------------------------------------------------------------- what lies under the pointer, from the drawn parts
const toLine = (p, a, b) => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1])
}
const holds = (p, pts) => {
  let odd = false
  pts.forEach((a, k) => {
    const b = pts[(k + 1) % pts.length]
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd
  })
  return odd
}
// -> { n } or { s }, or null. The last drawn is on top; an outline comes before an inside
export function hitGeo(parts, x, y, reach = 9) {
  const p = [x, y]
  let best = null
  let bd = reach + 4
  for (const q of parts) if (q.t === 'dot') {
    const d = Math.hypot(q.x - x, q.y - y)
    if (d < bd) (bd = d), (best = { n: q.n })
  }
  if (best) return best
  let within = null
  bd = reach
  for (const q of parts) {
    if (q.s == null) continue
    let d = Infinity
    if (q.t === 'path') {
      if (q.fill && !q.soft && holds(p, q.pts)) within = { s: q.s }
      if (q.w) for (let k = q.close ? 0 : 1; k < q.pts.length; k++) d = Math.min(d, toLine(p, q.pts[(k || q.pts.length) - 1], q.pts[k]))
    } else if (q.t === 'oval') {
      const u = Math.hypot((x - q.x) / q.rx, (y - q.y) / q.ry)
      if (q.fill && u < 1) within = { s: q.s }
      d = Math.abs(u - 1) * Math.min(q.rx, q.ry)
    } else if (q.t === 'text') {
      const w = q.wide || Math.max(16, q.tex.length * q.size * 0.5)
      const left = q.side === 'start' ? q.x : q.side === 'end' ? q.x - w : q.x - w / 2
      if (x > left - 6 && x < left + w + 6 && Math.abs(y - q.y) < q.size * 0.9) d = 0
    }
    if (d <= bd) (bd = d), (best = { s: q.s })
  }
  return best || within
}
// a stroke of the hand with only the points it needs
export function simplify(pts, tol = 1.1) {
  if (pts.length < 3) return pts
  let [far, at] = [0, 0]
  for (let k = 1; k < pts.length - 1; k++) {
    const d = toLine(pts[k], pts[0], pts.at(-1))
    if (d > far) (far = d), (at = k)
  }
  return far <= tol ? [pts[0], pts.at(-1)] : [...simplify(pts.slice(0, at + 1), tol).slice(0, -1), ...simplify(pts.slice(at), tol)]
}

// ---------------------------------------------------------------- in words, for the grader
const COLORS = ['', 'blue', 'pink', 'green', 'violet', 'orange', 'teal']
// seen: { x, y, say }, how a place is read on each axis and how a number is written: then a length, a slope, an angle or an
// area is told only when it stands on the graph, and not how a shape was made
export function describeGeo(geo, places, axes, areaUnit = '', graphs = [], seen = null) {
  const num = seen ? seen.say : (v) => String(Number(Number(v).toPrecision(4)))
  const [atX, atY] = seen ? [seen.x, seen.y] : [num, num]
  // what is left of a zero after some reckoning is a zero
  const zero = (v, size) => (Math.abs(v) < 1e-9 * Math.abs(size) ? 0 : v)
  const [wide, high] = [axes.xmax - axes.xmin, axes.ymax - axes.ymin]
  const at = (i) => `${geo.nodes[i][2] ? geo.nodes[i][2] + ' ' : ''}(${atX(zero(places[i][0], wide))}${seen ? ';' : ','} ${atY(zero(places[i][1], high))})`
  const plain = !axes.xu && !axes.yu
  const even = (axes.xu || '') === (axes.yu || '')
  const equation = (f) => Q.equationOf(f, axes.xl || 'x', axes.yl || 'y', quiet(num, axes))
  const lines = []
  const image = (s) => {
    if (seen) return ''
    const q = geo.nodes[s.n[0]]
    if (['t', 'e'].includes(q?.[3]) && s.n.every((i) => geo.nodes[i][3] === q[3] && geo.nodes[i][5] === q[5] && geo.nodes[i][6] === q[6])) return q[3] === 't' ? ` (made by turning another drawn shape by ${num(q[6])}° round ${at(q[5])})` : ` (made by enlarging another drawn shape ${num(q[6])} times from ${at(q[5])})`
    if (!['r', 'h', 'v'].includes(q?.[3]) || s.n.some((i) => geo.nodes[i][3] !== q[3] || geo.nodes[i][5] !== q[5])) return ''
    return q[3] === 'v' ? ' (made by moving another drawn shape by a vector)' : ` (made by mirroring another drawn shape in ${q[3] === 'h' ? `the point ${at(q[5])}` : q[5] === -1 ? 'the horizontal axis' : q[5] === -2 ? 'the vertical axis' : 'a drawn line'})`
  }
  for (const s of geo.shapes) {
    if (s.n.some((i) => !places[i])) continue
    const n = s.n.map(at)
    const p = s.n.map((i) => places[i])
    const v = measureOf(s, places)
    const says = s.m && saysOf(s)
    const slope = () => {
      if (seen && says !== 'k') return ''
      const f = formAt(s, places)
      return !f ? '' : Math.abs(f.d[0]) < 1e-9 * Math.abs(f.d[1]) ? ', vertical' : `, slope ${num(zero(f.d[1] / f.d[0], high / wide))}${plain ? '' : ` (${axes.yu || '1'} per ${axes.xu || '1'})`}`
    }
    const sized = (v) => `${num(v)}${areaUnit ? ' ' + areaUnit : ''}${v < 0 ? ' (below the axis counts as negative)' : ''}`
    const size = (word) => (even && (!seen || says === (word === 'radius' ? 'r' : 'l')) ? `, ${word} ${num(v)}${axes.xu ? ' ' + axes.xu : ''}` : '')
    // which of its numbers can be read on the graph
    const beside = () => {
      const what = s.m && saysOf(s)
      const f = what && formAt(s, places)
      const word = { l: 'its length', k: 'its slope', r: 'its radius', d: 'its diameter', c: f?.lo != null ? 'its length' : 'its circumference', a: 'its area', g: 'its angle', q: 'its equation' }[what]
      const value = { q: () => ` ${equation(f)}`, d: () => ` ${num(2 * f.r)}${axes.xu ? ' ' + axes.xu : ''}`, a: () => ` ${num(Q.sizeOf(f, s.e))}${areaUnit ? ' ' + areaUnit : ''}`, c: () => ` ${num(Q.lengthOf(f))}`, g: () => ` ${num(deg(f.hi - f.lo))}°` }[what]
      return word && (f || !Q.isCurved(s)) ? ` (written beside it: ${word}${f && value ? value() : ''})` : ''
    }
    const round = (words) => {
      const f = formAt(s, places)
      return !f ? '' : `${words}${f.o && even ? `, center (${atX(f.o[0])}${seen ? ';' : ','} ${atY(f.o[1])})${seen && says !== 'r' ? '' : `, radius ${num(f.r)}${axes.xu ? ' ' + axes.xu : ''}`}` : ''}${f.lo != null ? `${seen ? '' : `, ${num(deg(f.hi - f.lo))}° of the circle`}${s.e === 1 ? ', closed at the center as a sector' : s.e === 2 ? ', closed by its chord' : ''}` : ''}`
    }
    const conic = (words) => {
      const f = formAt(s, places)
      return !f ? '' : seen ? words : `${words}, equation ${equation(f)}`
    }
    const second = s.n.length > 1 && geo.nodes[s.n[1]]
    // where a span or a band begins and ends on its axis
    const way = s.o ? 1 : 0
    const side = (way ? axes.yl : axes.xl) || 'xy'[way]
    const ends = ['span', 'band'].includes(s.k) ? p.map((w) => (way ? atY : atX)(zero(w[way], way ? high : wide))) : []
    const sorted = ends.length && p[0][way] <= p[1][way]
    const said = {
      seg: () => `line segment from ${n[0]} to ${n[1]}${size('length')}${slope()}`,
      vec: () => `vector from ${n[0]} to ${n[1]}${size('length')}`,
      ray: () => `ray from ${n[0]} through ${n[1]}${slope()}`,
      line: () => (second[3] === 's' && (!second[5] || !second[6]) ? `${second[6] ? 'vertical' : 'horizontal'} line through ${n[0]}` : second[3] === 'j' ? `tangent drawn at ${n[0]}${slope()}` : `straight line through ${n[0]} and ${n[1]}${slope()}`),
      way: () => `open line through ${n.join(', ')}${size('length')}`,
      gap: () => `distance marked between ${n[0]} and ${n[1]}${even && (!seen || s.m) ? `: ${num(v)}${axes.xu ? ' ' + axes.xu : ''}` : ''}`,
      comp: () => round('circle with the radius taken from another distance'),
      three: () => round(`circle through ${n.join(', ')}`),
      inc: () => round(`circle inside the triangle ${n.join(', ')}, touching its sides`),
      semi: () => round(`semicircle on the diameter from ${n[0]} to ${n[1]}`),
      arc: () => round(`arc round ${n[0]} from ${n[1]} towards ${n[2]}`),
      arc3: () => round(`arc from ${n[0]} through ${n[1]} to ${n[2]}`),
      ell: () => conic(`ellipse with foci ${n[0]} and ${n[1]} through ${n[2]}`),
      hyp: () => conic(`hyperbola with foci ${n[0]} and ${n[1]} through ${n[2]}`),
      para: () => conic(`parabola with focus ${n[0]} and the line through ${n[1]} and ${n[2]} as directrix`),
      con5: () => conic(`conic through ${n.join(', ')}`),
      perp: () => (geo.nodes[s.n[2]][3] === 'j' ? `normal drawn at ${n[0]}${slope()}` : `line through ${n[0]} perpendicular to the line through ${n[1]} and ${n[2]}${slope()}`),
      par: () => `line through ${n[0]} parallel to the line through ${n[1]} and ${n[2]}${slope()}`,
      half: () => `perpendicular bisector of the segment from ${n[0]} to ${n[1]}${slope()}`,
      bis: () => `bisector of the angle at ${n[1]} between the directions of ${n[0]} and ${n[2]}${slope()}`,
      poly: () => `polygon with corners ${n.join(', ')}${seen && !s.m ? '' : `; area ${sized(signedArea(s, places, axes))}`}${s.m ? ' (written in it)' : ''}`,
      rect: () => `rectangle with opposite corners ${n.join(' and ')}${seen && !s.m ? '' : `; area ${sized(signedArea(s, places, axes))}`}${s.m ? ' (written in it)' : ''}`,
      circle: () => `circle with centre ${n[0]} through ${n[1]}${size('radius')}`,
      angle: () => {
        if (v == null) return ''
        // (a right angle has its square, which can be seen)
        const size = !even ? ' (the axes have different units, so it has no size)' : seen && !s.m ? (squared(p, v, even) ? ', a right angle' : '') : `: ${seen ? seen.say(v, 1) : num(v)}°`
        return `angle marked at ${n[1]} between the directions of ${n[0]} and ${n[2]}${size}${s.m || !even ? '' : ' (its size is not written)'}${s.h ? ', with an arrow' : ''}`
      },
      span: () => `width marked with arrows from ${side} = ${ends[0]} to ${ends[1]}${seen && !s.m ? '' : `: ${num(v)}${(s.o ? axes.yu : axes.xu) ? ' ' + (s.o ? axes.yu : axes.xu) : ''}`}${s.m ? ' (written beside it)' : ''}`,
      band: () => `band over the whole graph from ${side} = ${ends[sorted ? 0 : 1]} to ${ends[sorted ? 1 : 0]}`,
      brace: () => `brace from ${n[0]} to ${n[1]}`,
      note: () => `note "${s.l}" with an arrow to ${n[0]}`,
      area: () => {
        const r = placeOf(geo, places, s, graphs, axes)
        return r ? `shaded place from ${axes.xl} = ${atX(r.from)} to ${axes.xl} = ${atX(r.to)}, between ${r.above.join(', ')} above and ${r.below.join(', ')} below${seen && !s.m ? '' : `: area ${sized(signedPlace(r, axes, graphs))}`}${s.m ? ' (written in it)' : ''}` : ''
      },
      dot: () => `${s.h ? 'open point (a ring)' : 'point'} ${n[0]}`,
      steps: () => seen && !s.m ? `slope triangle from ${n[0]} to ${n[1]}` : `slope triangle from ${n[0]} to ${n[1]}: change of ${axes.xl} ${num(v[0])}${axes.xu ? ' ' + axes.xu : ''}, change of ${axes.yl} ${num(v[1])}${axes.yu ? ' ' + axes.yu : ''}${s.m ? ' (both written)' : ''}`,
      guides: () => `dashed lines from ${n[0]} to both axes, reading ${axes.xl} = ${(s.m ? num : atX)(p[0][0])} and ${axes.yl} = ${(s.m ? num : atY)(p[0][1])}`,
      text: () => `text "${s.l}" at ${n[0]}`,
      pen: () => `a line drawn by hand from (${atX(s.p[0])}${seen ? ';' : ','} ${atY(s.p[1])}) to (${atX(s.p.at(-2))}${seen ? ';' : ','} ${atY(s.p.at(-1))})`,
    }[s.k]()
    if (said) lines.push(said + beside() + image(s) + (!WORDED.includes(s.k) && s.l ? `, labelled ${s.l}` : '') + (s.q ? `, with ${s.q} equality mark${s.q > 1 ? 's' : ''}` : '') + [s.c && COLORS[s.c], s.d && 'dashed', s.f && 'shaded'].filter(Boolean).map((w) => `, ${w}`).join(''))
  }
  return lines
}
