// Several drawn things of a graph at once, and the eraser (no DOM; the hand is in public/graphdraw.js). A group is
// { s: the numbers of shapes, p: the numbers of measured points }, both sets.
import * as G from './graphgeo.js'

const p6 = (v) => Number(Number(v).toPrecision(6)) + 0

// ---- the selection box, in pixels: [left, top, right, bottom]
export const boxOf = (a, b) => [Math.min(a.px, b.px), Math.min(a.py, b.py), Math.max(a.px, b.px), Math.max(a.py, b.py)]
const within = ([x, y], b) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]
// the part of the line from p to q that lies in the box, [from, to] between 0 and 1, or null
function part(p, q, b) {
  let [lo, hi] = [0, 1]
  for (const i of [0, 1]) {
    const d = q[i] - p[i]
    const [u, v] = [b[i] - p[i], b[i + 2] - p[i]]
    if (!d) {
      if (u > 0 || v < 0) return null
      continue
    }
    lo = Math.max(lo, Math.min(u / d, v / d))
    hi = Math.min(hi, Math.max(u / d, v / d))
  }
  return lo <= hi ? [lo, hi] : null
}
// the pieces of a line inside the box; where it was cut is marked like the eraser's
export function inside(line, b) {
  const out = []
  let on = false
  line.forEach((q, k) => {
    const p = line[k - 1]
    const t = k && part(p, q, b)
    if (!t) return (on = false)
    const at = (u) => (u === 0 ? p : u === 1 ? q : Object.assign(p.map((v, i) => v + (q[i] - v) * u), { cut: true }))
    if (!on) out.push([at(t[0])])
    out.at(-1).push(at(t[1]))
    on = t[1] === 1
  })
  return out
}
const round = (q) => Array.from({ length: 33 }, (_, k) => [q.x + q.rx * Math.cos((k * Math.PI) / 16), q.y + q.ry * Math.sin((k * Math.PI) / 16)])
const lineOf = (q) => (q.t === 'oval' ? round(q) : q.close ? [...q.pts, q.pts[0]] : q.pts)
// the shapes whose lines, words or points the box touches; what only lies round the box is not meant
export function boxed(parts, geo, box) {
  const out = new Set()
  for (const q of parts) {
    if (q.t === 'dot') geo.shapes.forEach((s, i) => s.k === 'dot' && s.n[0] === q.n && within([q.x, q.y], box) && out.add(i))
    if (q.s == null || out.has(q.s)) continue
    if (q.t === 'text') within([q.x, q.y], box) && out.add(q.s)
    else if (q.w && (q.t === 'path' || q.t === 'oval')) {
      const line = lineOf(q)
      if (line.some((p, k) => k && part(line[k - 1], p, box))) out.add(q.s)
    }
  }
  return out
}

// ---- the group goes along by dx, dy. What holds on to a point, a line or a curve that stays keeps holding on to it
export function moved(geo, group, dx, dy, at) {
  // how far each node goes. A picture (mirrored, moved by a vector) goes where the hand takes it: its original does the rest
  const by = new Map()
  const take = (j, d) => {
    if (by.has(j)) return
    by.set(j, d)
    const [, , , kind, a, b] = geo.nodes[j]
    if (kind === 'v') take(a, d)
    else if (kind === 'h') take(a, [-d[0], -d[1]])
    else if (kind === 'r') {
      const form = b < 0 ? b : G.formAt(geo.shapes[b], at)
      const [o, e] = [[0, 0], d].map((p) => G.imageAt('r', p, form))
      if (o && e) take(a, [e[0] - o[0], e[1] - o[1]])
    } else G.below(geo, j).forEach((i) => i !== j && !by.has(i) && by.set(i, d))
  }
  const own = [...group].flatMap((i) => (geo.shapes[i] && geo.shapes[i].k !== 'area' ? geo.shapes[i].n : []))
  for (const later of [false, true]) for (const j of own) if (['r', 'h', 'v'].includes(geo.nodes[j][3]) === later) take(j, [dx, dy])
  return {
    shapes: geo.shapes.map((s, i) => (s.k === 'pen' && group.has(i) ? { ...s, p: s.p.map((v, k) => p6(v + (k % 2 ? dy : dx))) } : s)),
    nodes: geo.nodes.map((q, i) => {
      if (!by.has(i) || !at[i] || (q[3] && q[3] !== 'c')) return q
      const to = [...q]
      to[0] = p6(at[i][0] + by.get(i)[0])
      if (!q[3]) to[1] = p6(at[i][1] + by.get(i)[1])
      return to
    }),
  }
}
// has it corners that belong on the squares, or can it go anywhere?
export const onSquares = (geo, group) => [...group].some((i) => geo.shapes[i] && !['pen', 'text'].includes(geo.shapes[i].k))
// the group alone, holding on to nothing outside it. A measured area belongs to its place and is not copied
export function copyOf(geo, group, at) {
  const loose = G.rehang(geo, { pt: () => null, curve: () => null }, at)
  return G.without(loose, (s, i) => !group.has(i) || s.k === 'area', at)
}
// the copy put beside: the construction with it, and the numbers of the new shapes
export function pasted(geo, clip, dx, dy, names = []) {
  const [n, m] = [geo.nodes.length, geo.shapes.length]
  const out = { nodes: [...geo.nodes], shapes: [...geo.shapes] }
  for (const q of clip.nodes) {
    const to = [...G.renumbered(q, (i) => i + n, (i) => i + m)]
    if (q[2]) to[2] = G.nextName(out, names)
    if (!q[3]) [to[0], to[1]] = [p6(q[0] + dx), p6(q[1] + dy)]
    out.nodes.push(to)
  }
  for (const s of clip.shapes) out.shapes.push({ ...s, n: s.n.map((i) => i + n), ...(s.p ? { p: s.p.map((v, k) => p6(v + (k % 2 ? dy : dx))) } : {}) })
  return { geo: out, added: clip.shapes.map((_, k) => m + k) }
}

// ---- the eraser. A line is a list of [px, py, …its other numbers]; a place where it was cut has them worked out and
// is marked with `cut`. -> what is left of it and what is gone
export function wipe(line, [cx, cy], r) {
  const runs = []
  const add = (gone, p, q) => {
    const last = runs.at(-1)
    if (last?.gone === gone) last.pts.push(q)
    else runs.push({ gone, pts: [p, q] })
  }
  for (let k = 1; k < line.length; k++) {
    const [a, b] = [line[k - 1], line[k]]
    const [dx, dy, ex, ey] = [b[0] - a[0], b[1] - a[1], a[0] - cx, a[1] - cy]
    const [A, B, C] = [dx * dx + dy * dy, ex * dx + ey * dy, ex * ex + ey * ey - r * r]
    const D = B * B - A * C
    if (!A || D <= 0) {
      add(!A && C < 0, a, b)
      continue
    }
    const [t0, t1] = [Math.max(0, (-B - Math.sqrt(D)) / A), Math.min(1, (-B + Math.sqrt(D)) / A)]
    if (t0 >= t1) {
      add(false, a, b)
      continue
    }
    const at = (t) => (t === 0 ? a : t === 1 ? b : Object.assign(a.map((v, i) => v + (b[i] - v) * t), { cut: true }))
    const [p, q] = [at(t0), at(t1)]
    if (t0 > 0) add(false, a, p)
    add(true, p, q)
    if (t1 < 1) add(false, q, b)
  }
  const pick = (gone) => runs.filter((w) => w.gone === gone).map((w) => w.pts)
  return { left: pick(false), gone: pick(true) }
}
// a stroke as it is drawn (parts in public/graphpaper.js bends it round its points), or it would jump when it is cut
export function drawnLine(pts) {
  if (pts.length < 3) return pts
  const mix = (a, b, t) => Object.assign(a.map((v, i) => v + (b[i] - v) * t), { cut: true })
  const out = [pts[0]]
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [out.at(-1), pts[i], i === pts.length - 2 ? pts.at(-1) : mix(pts[i], pts[i + 1], 0.5)]
    const n = Math.max(1, Math.min(24, Math.ceil((Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])) / 5)))
    for (let k = 1; k < n; k++) out.push(mix(mix(a, b, k / n), mix(b, c, k / n), k / n))
    out.push(c)
  }
  return out
}
// the same along the way of the hand -> null when nothing was touched
export function wipeAlong(lines, way, r) {
  let left = lines
  const gone = []
  for (const c of way) {
    left = left.flatMap((line) => {
      if (!near(line, c, r)) return [line]
      const w = wipe(line, c, r)
      gone.push(...w.gone)
      return w.gone.length ? w.left : [line]
    })
  }
  // a crumb nobody sees goes too
  return gone.length ? { left: left.filter((line) => long(line) > 2), gone } : null
}
const long = (line) => line.reduce((sum, p, k) => (k ? sum + Math.hypot(p[0] - line[k - 1][0], p[1] - line[k - 1][1]) : 0), 0)
function near(line, [x, y], r) {
  const b = (line.box ??= line.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]))
  return x > b[0] - r && x < b[2] + r && y > b[1] - r && y < b[3] + r
}
// where the hand went from a to b, close enough together that nothing is jumped over
export function wayOf(a, b, r) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.px - a.px, b.py - a.py) / (r / 2)))
  return Array.from({ length: n + 1 }, (_, k) => [a.px + ((b.px - a.px) * k) / n, a.py + ((b.py - a.py) * k) / n])
}
// what was made with a tool goes whole when its line, its words or its point is touched: half a circle is no circle.
// Only a line of the pen and a segment lose a piece
export const PIECES = ['pen', 'seg']
export function touched(parts, geo, way, r) {
  const out = new Set()
  for (const q of parts) {
    if (q.t === 'dot') geo.shapes.forEach((s, i) => s.k === 'dot' && s.n[0] === q.n && way.some(([x, y]) => Math.hypot(q.x - x, q.y - y) < r + 4) && out.add(i))
    if (q.s == null || out.has(q.s) || PIECES.includes(geo.shapes[q.s]?.k)) continue
    if (q.t === 'text') {
      const w = q.wide || Math.max(16, q.tex.length * q.size * 0.5)
      const left = q.side === 'start' ? q.x : q.side === 'end' ? q.x - w : q.x - w / 2
      if (way.some(([x, y]) => x > left - r && x < left + w + r && Math.abs(y - q.y) < q.size * 0.6 + r)) out.add(q.s)
    } else if (q.w && (q.t === 'path' || q.t === 'oval') && wipeAlong([lineOf(q)], way, r)) out.add(q.s)
  }
  return out
}
// a graph as lines to rub at: from pixel to pixel, broken where it jumps or leaves the paper far behind
export function traceOf(q, { X, Y, x, y, W, H }) {
  const [lo, hi] = [Math.max(-W, X(q.from)), Math.min(2 * W, X(q.to))]
  const lines = []
  let run = []
  const end = () => (run.length > 1 && lines.push(run), (run = []))
  const n = Math.ceil(hi - lo)
  for (let k = 0; k <= n; k++) {
    const px = lo + ((hi - lo) * k) / (n || 1)
    const at = k === n && Number.isFinite(q.to) && hi < 2 * W ? q.to : k === 0 && Number.isFinite(q.from) && lo > -W ? q.from : x(px)
    const v = q.now(at)
    const py = Y(v)
    if (!Number.isFinite(py) || py < -2 * H || py > 3 * H) {
      end()
      continue
    }
    if (run.length && Math.abs(py - run.at(-1)[1]) > H) end()
    run.push([px, py, at, v])
  }
  end()
  return lines
}
