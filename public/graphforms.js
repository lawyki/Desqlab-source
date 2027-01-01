// The round shapes of a graph (public/graphgeo.js): circles, arcs, ellipses, parabolas and hyperbolas, worked out from the
// places they hang on. No DOM, and nothing here knows of nodes or pixels but `traced`.
//
// A form is { o, r } for a circle, with lo and hi for an arc (angles, always turning to the left from lo to hi), or
// { conic, m, e, g } for the rest: the places m + e·X + g·Y, where X, Y run along
//   ell  X = cos u, Y = sin u      hyp  X = ±√(1 + Y²)      par  X = Y²
// so a line is still a line in X and Y, whatever the scale of the axes, and one short formula serves each question.
// A place on it is named by one number u: the angle of a circle or an ellipse, Y of a parabola, and the angle whose
// tangent is Y of a hyperbola (its other branch: half a turn further).

const TURN = 2 * Math.PI
const turnOf = (a) => ((a % TURN) + TURN) % TURN
const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
const angle = (o, p) => Math.atan2(p[1] - o[1], p[0] - o[0])
const det = (a, b) => a[0] * b[1] - a[1] * b[0]

export const ROUNDS = ['circle', 'comp', 'three', 'inc', 'semi', 'arc', 'arc3']
export const ARCS = ['semi', 'arc', 'arc3']
export const CONICS = ['ell', 'hyp', 'para', 'con5']
export const isRound = (s) => ROUNDS.includes(s?.k)
export const isArc = (s) => ARCS.includes(s?.k)
export const isConic = (s) => CONICS.includes(s?.k)
export const isCurved = (s) => isRound(s) || isConic(s)

// ---- from the places of a shape to its form, or null where there is none
export function curvedForm(s, n) {
  return isRound(s) ? roundForm(s, n) : conicForm(s, n)
}
function centreOf([a, b, c]) {
  const [u, v] = [[b[0] - a[0], b[1] - a[1]], [c[0] - a[0], c[1] - a[1]]]
  const w = 2 * det(u, v)
  if (Math.abs(w) < 1e-9 * Math.hypot(...u) * Math.hypot(...v)) return null
  const [p, q] = [u[0] ** 2 + u[1] ** 2, v[0] ** 2 + v[1] ** 2]
  return [a[0] + (v[1] * p - u[1] * q) / w, a[1] + (u[0] * q - v[0] * p) / w]
}
function roundForm(s, n) {
  const arc = (o, r, from, to) => {
    const [lo, hi] = s.o ? [to, from] : [from, to]
    const wide = turnOf(hi - lo)
    return r > 0 && wide > 1e-9 ? { o, r, lo: turnOf(lo), hi: turnOf(lo) + wide } : null
  }
  const whole = (o, r) => (o && r > 0 ? { o, r } : null)
  switch (s.k) {
    case 'circle': return { o: n[0], r: far(n[0], n[1]) }
    case 'comp': return whole(n[0], far(n[1], n[2]))
    case 'three': {
      const o = centreOf(n)
      return whole(o, o && far(o, n[0]))
    }
    case 'inc': {
      // each corner weighs as much as the side across from it is long
      const w = [far(n[1], n[2]), far(n[0], n[2]), far(n[0], n[1])]
      const sum = w[0] + w[1] + w[2]
      const size = Math.abs(det([n[1][0] - n[0][0], n[1][1] - n[0][1]], [n[2][0] - n[0][0], n[2][1] - n[0][1]]))
      return size > 1e-9 * sum * sum ? whole([0, 1].map((i) => (w[0] * n[0][i] + w[1] * n[1][i] + w[2] * n[2][i]) / sum), size / sum) : null
    }
    case 'semi': {
      // to the left of the way from the first end to the second
      const o = [(n[0][0] + n[1][0]) / 2, (n[0][1] + n[1][1]) / 2]
      return far(o, n[1]) > 0 ? arc(o, far(o, n[1]), angle(o, n[1]), angle(o, n[1]) + Math.PI) : null
    }
    case 'arc': return far(n[0], n[2]) > 0 ? arc(n[0], far(n[0], n[1]), angle(n[0], n[1]), angle(n[0], n[2])) : null
    default: {
      const o = centreOf(n)
      if (!o) return null
      const [a, b, c] = n.map((p) => angle(o, p))
      return turnOf(b - a) < turnOf(c - a) ? arc(o, far(o, n[0]), a, c) : arc(o, far(o, n[0]), c, a)
    }
  }
}
const along = (v, k) => [v[0] * k, v[1] * k]
function conicForm(s, n) {
  if (s.k === 'con5') return throughFive(n)
  if (s.k === 'para') {
    // n: the focus and two places of the directrix
    const [f, a, b] = n
    const d = [b[0] - a[0], b[1] - a[1]]
    const L = Math.hypot(...d)
    if (!L) return null
    const t = ((f[0] - a[0]) * d[0] + (f[1] - a[1]) * d[1]) / (L * L)
    const foot = [a[0] + d[0] * t, a[1] + d[1] * t]
    const p = far(foot, f)
    if (p < 1e-9 * L) return null
    const axis = along([f[0] - foot[0], f[1] - foot[1]], 0.5)
    return { conic: 'par', m: [(f[0] + foot[0]) / 2, (f[1] + foot[1]) / 2], e: axis, g: [-axis[1] * 2, axis[0] * 2] }
  }
  // n: the two foci and a place on it
  const [p, q, on] = n
  const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  const c = far(p, q) / 2
  const a = (s.k === 'ell' ? far(p, on) + far(q, on) : Math.abs(far(p, on) - far(q, on))) / 2
  const b2 = s.k === 'ell' ? a * a - c * c : c * c - a * a
  if (!(a > 1e-9 * (c + a)) || !(b2 > 1e-12 * (c * c + a * a))) return null
  const u = c > 0 ? [(q[0] - m[0]) / c, (q[1] - m[1]) / c] : [1, 0]
  return { conic: s.k, m, e: along(u, a), g: along([-u[1], u[0]], Math.sqrt(b2)) }
}
// A x² + B xy + C y² + D x + E y + F = 0 through five places, in numbers of the size of 1
function throughFive(n) {
  const mid = [0, 1].map((i) => n.reduce((sum, p) => sum + p[i], 0) / 5)
  const size = [0, 1].map((i) => Math.max(...n.map((p) => Math.abs(p[i] - mid[i]))))
  if (!size[0] || !size[1]) return null
  const rows = n.map((p) => {
    const [x, y] = [0, 1].map((i) => (p[i] - mid[i]) / size[i])
    return [x * x, x * y, y * y, x, y, 1]
  })
  const lead = []
  for (let r = 0; r < 5; r++) {
    // the largest number left leads, so nothing is divided by next to nothing
    let [row, col, best] = [-1, -1, 1e-9]
    for (let i = r; i < 5; i++) for (let j = 0; j < 6; j++) if (!lead.includes(j) && Math.abs(rows[i][j]) > best) [row, col, best] = [i, j, Math.abs(rows[i][j])]
    if (row < 0) return null
    ;[rows[r], rows[row]] = [rows[row], rows[r]]
    lead.push(col)
    const by = rows[r][col]
    rows[r] = rows[r].map((v) => v / by)
    for (let i = 0; i < 5; i++) if (i !== r) rows[i] = rows[i].map((v, j) => (j === col ? 0 : v - rows[i][col] * rows[r][j]))
  }
  const open = [0, 1, 2, 3, 4, 5].find((j) => !lead.includes(j))
  const q = Array(6).fill(0)
  q[open] = 1
  lead.forEach((col, r) => (q[col] = -rows[r][open]))
  const f = fromEquation(q)
  return f && { conic: f.conic, m: [0, 1].map((i) => mid[i] + f.m[i] * size[i]), e: f.e.map((v, i) => v * size[i]), g: f.g.map((v, i) => v * size[i]) }
}
export function fromEquation(all) {
  const top = Math.max(...all.map(Math.abs))
  const [A, B, C, D, E, F] = all.map((v) => v / top)
  const turn = 0.5 * Math.atan2(B, A - C)
  let [u, v] = [[Math.cos(turn), Math.sin(turn)], [-Math.sin(turn), Math.cos(turn)]]
  const two = (w) => A * w[0] ** 2 + B * w[0] * w[1] + C * w[1] ** 2
  let [a, c] = [two(u), two(v)]
  const size = Math.abs(a) + Math.abs(c)
  if (size < 1e-9) return null
  if (Math.min(Math.abs(a), Math.abs(c)) < 1e-7 * size) {
    if (Math.abs(a) > Math.abs(c)) [a, c, u, v] = [c, a, v, along(u, -1)]
    const [d, e] = [D * u[0] + E * u[1], D * v[0] + E * v[1]]
    if (Math.abs(d) < 1e-9) return null
    const y = -e / (2 * c)
    const x = (c * y * y - F) / d
    return { conic: 'par', m: [u[0] * x + v[0] * y, u[1] * x + v[1] * y], e: along(u, -c / d), g: v }
  }
  const w = 4 * A * C - B * B
  const m = [(B * E - 2 * C * D) / w, (B * D - 2 * A * E) / w]
  const rest = -(A * m[0] ** 2 + B * m[0] * m[1] + C * m[1] ** 2 + D * m[0] + E * m[1] + F)
  if (Math.abs(rest) < 1e-9) return null // two lines, or one place
  const [p, q] = [rest / a, rest / c]
  if (p > 0 && q > 0) return { conic: 'ell', m, e: along(u, Math.sqrt(p)), g: along(v, Math.sqrt(q)) }
  if (p < 0 && q < 0) return null
  return p > 0 ? { conic: 'hyp', m, e: along(u, Math.sqrt(p)), g: along(v, Math.sqrt(-q)) } : { conic: 'hyp', m, e: along(v, Math.sqrt(q)), g: along(u, -Math.sqrt(-p)) }
}

// ---- one place, one number
// [X, Y] of a place, or of a direction (free: true)
const inner = (f, p, free = false) => {
  const d = free ? p : [p[0] - f.m[0], p[1] - f.m[1]]
  const w = det(f.e, f.g)
  return [det(d, f.g) / w, det(f.e, d) / w]
}
export function atCurved(f, u) {
  if (f.o) return [f.o[0] + f.r * Math.cos(u), f.o[1] + f.r * Math.sin(u)]
  const [X, Y] = f.conic === 'ell' ? [Math.cos(u), Math.sin(u)] : f.conic === 'par' ? [u * u, u] : [1 / Math.cos(u), Math.tan(u)]
  return [f.m[0] + f.e[0] * X + f.g[0] * Y, f.m[1] + f.e[1] * X + f.g[1] * Y]
}
// the direction in which it goes on there
export function wayCurved(f, u) {
  if (f.o) return [-Math.sin(u), Math.cos(u)]
  // (for a hyperbola times cos² u, which changes no direction)
  const [X, Y] = f.conic === 'ell' ? [-Math.sin(u), Math.cos(u)] : f.conic === 'par' ? [2 * u, 1] : [Math.sin(u), 1]
  return [f.e[0] * X + f.g[0] * Y, f.e[1] * X + f.g[1] * Y]
}
// is a place of the whole circle a place of the arc?
export const onArc = (f, u) => f.lo == null || turnOf(u - f.lo + 1e-7) <= f.hi - f.lo + 2e-7
// the one nearest to (x, y); wide, high: how many pixels one step of each axis is
export function onCurved(f, x, y, wide = 1, high = 1) {
  if (f.o) {
    const u = Math.atan2(y - f.o[1], x - f.o[0])
    if (onArc(f, u)) return u
    const off = turnOf(u - f.hi)
    return off < turnOf(f.lo - u) ? f.hi : f.lo
  }
  const d = (u) => {
    const p = atCurved(f, u)
    return Math.hypot((p[0] - x) * wide, (p[1] - y) * high)
  }
  const [X, Y] = inner(f, [x, y])
  const reach = 2 + Math.abs(Y) + (f.conic === 'par' ? Math.sqrt(Math.abs(X)) : Math.abs(X))
  const n = 96
  const list = f.conic === 'ell' ? [Array.from({ length: n + 1 }, (_, k) => (k * TURN) / n)] : (f.conic === 'par' ? [0] : [0, Math.PI]).map((other) => Array.from({ length: n + 1 }, (_, k) => {
    const t = Y - reach + (2 * reach * k) / n
    return f.conic === 'par' ? t : Math.atan(t) + other
  }))
  let best = null
  for (const us of list) us.forEach((u, k) => {
    const v = d(u)
    if (!best || v < best.v) best = { v, lo: us[k - 1] ?? u, hi: us[k + 1] ?? u }
  })
  let { lo, hi } = best
  if (f.conic === 'ell') (lo = lo === hi ? lo - TURN / n : lo), (hi = lo + (2 * TURN) / n)
  for (let k = 0; k < 60; k++) {
    const [p, q] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3]
    if (d(p) < d(q)) hi = q
    else lo = p
  }
  return (lo + hi) / 2
}

// ---- which side of it a place is on: zero is on it, and the sign changes where it is crossed
export function sideOf(f) {
  if (f.d) return (x, y) => (x - f.p[0]) * f.d[1] - (y - f.p[1]) * f.d[0]
  if (f.o) return (x, y) => (x - f.o[0]) ** 2 + (y - f.o[1]) ** 2 - f.r ** 2
  return (x, y) => {
    const [X, Y] = inner(f, [x, y])
    return f.conic === 'ell' ? X * X + Y * Y - 1 : f.conic === 'par' ? X - Y * Y : X * X - Y * Y - 1
  }
}
// is a place that lies on the whole line or circle also on the piece that is drawn?
export function within(f, p) {
  if (f.d) {
    const t = ((p[0] - f.p[0]) * f.d[0] + (p[1] - f.p[1]) * f.d[1]) / (f.d[0] ** 2 + f.d[1] ** 2)
    return t >= f.lo - 1e-9 && t <= f.hi + 1e-9
  }
  return !f.o || onArc(f, angle(f.o, p))
}
// Where h is zero between lo and hi, in order: it changes its sign there, or only touches. A jump is no zero.
export function zerosOf(h, lo, hi, n = 240) {
  const out = []
  const at = (k) => lo + ((hi - lo) * k) / n
  const v = Array.from({ length: n + 1 }, (_, k) => h(at(k)))
  const put = (x) => (out.length && Math.abs(out.at(-1) - x) < (hi - lo) * 1e-7) || out.push(x)
  for (let k = 0; k <= n; k++) {
    if (v[k] === 0) {
      put(at(k))
      continue
    }
    if (k < n && v[k] * v[k + 1] < 0) {
      let [a, b] = [at(k), at(k + 1)]
      for (let i = 0; i < 60; i++) {
        const m = (a + b) / 2
        if (h(m) * v[k] > 0) a = m
        else b = m
      }
      if (Math.abs(h((a + b) / 2)) <= Math.min(Math.abs(v[k]), Math.abs(v[k + 1]))) put((a + b) / 2)
      continue
    }
    if (k && k < n && v[k - 1] * v[k] > 0 && v[k] * v[k + 1] > 0 && Math.abs(v[k]) <= Math.abs(v[k - 1]) && Math.abs(v[k]) <= Math.abs(v[k + 1])) {
      let [a, b] = [at(k - 1), at(k + 1)]
      for (let i = 0; i < 60; i++) {
        const [p, q] = [a + (b - a) / 3, b - (b - a) / 3]
        if (Math.abs(h(p)) < Math.abs(h(q))) b = q
        else a = p
      }
      if (Math.abs(h((a + b) / 2)) < 1e-9 * Math.max(Math.abs(v[k - 1]), Math.abs(v[k + 1]))) put((a + b) / 2)
    }
  }
  return out
}
// where a function meets a form or another function (g), between lo and hi: the places along x
export function crossings(f, g, lo, hi, n = 240) {
  const side = typeof g === 'function' ? (x, y) => y - g(x) : sideOf(g)
  return zerosOf((x) => side(x, f(x)), lo, hi, n).map((x) => [x, f(x)]).filter((p) => Number.isFinite(p[1]) && (typeof g === 'function' || within(g, p)))
}
// where a conic and anything else meet, each place with its own number (null: beyond an end)
export function meetConic(f, g) {
  if (!f.conic || (g.conic === 'ell' && f.conic !== 'ell')) return meetConic(g, f)
  if (g.d) {
    // along the line, X and Y are lines of t
    const [[X, Y], [dx, dy]] = [inner(f, g.p), inner(f, g.d, true)]
    const [a, b, c] = f.conic === 'ell' ? [dx * dx + dy * dy, X * dx + Y * dy, X * X + Y * Y - 1] : f.conic === 'hyp' ? [dx * dx - dy * dy, X * dx - Y * dy, X * X - Y * Y - 1] : [-dy * dy, dx / 2 - Y * dy, X - Y * Y]
    const size = dx * dx + dy * dy
    let D = b * b - a * c
    if (Math.abs(D) < 1e-11 * (b * b + Math.abs(a * c) + size)) D = 0
    if (D < 0) return []
    const ts = Math.abs(a) < 1e-11 * size ? (b ? [-c / (2 * b)] : []) : [-1, 1].map((s) => (-b + s * Math.sqrt(D)) / a)
    return ts.map((t) => (t >= g.lo - 1e-9 && t <= g.hi + 1e-9 ? [g.p[0] + g.d[0] * t, g.p[1] + g.d[1] * t] : null))
  }
  const side = sideOf(g)
  const on = (u) => atCurved(f, u)
  let us
  if (f.conic === 'ell') us = zerosOf((u) => side(...on(u)), 0.01, 0.01 + TURN, 360)
  else {
    // as far as the other one reaches, or a good way out
    const [lo, hi] = g.o ? reachOf(f, [[g.o[0] - g.r, g.o[1] - g.r], [g.o[0] + g.r, g.o[1] - g.r], [g.o[0] + g.r, g.o[1] + g.r], [g.o[0] - g.r, g.o[1] + g.r]]) : [-60, 60]
    us = f.conic === 'par' ? zerosOf((t) => side(...on(t)), lo - 0.01, hi + 0.01, 480) : [0, Math.PI].flatMap((other) => zerosOf((t) => side(...on(Math.atan(t) + other)), lo - 0.01, hi + 0.01, 480).map((t) => Math.atan(t) + other))
  }
  return us.map(on).slice(0, 4).map((p) => (within(g, p) ? p : null))
}
// how far Y goes inside the corners of a box
const reachOf = (f, corners) => {
  const ys = corners.map((p) => inner(f, p)[1])
  return [Math.min(...ys), Math.max(...ys)]
}

// ---- how it is drawn
// lines of places in pixels, fine enough that no corner is seen: [{ pts, close }]. seen: [left, bottom, right, top] of
// what is in sight, in the axes' numbers; box: the same in pixels; px: a place in pixels
export function traced(f, px, seen, box) {
  const out = []
  const run = (at, from, to, n, close) => {
    const pts = []
    const near = (a, b, c) => [0, 1].every((i) => Math.min(a[i], b[i], c[i]) <= box[i + 2] && Math.max(a[i], b[i], c[i]) >= box[i])
    const go = (u, p, v, q, deep) => {
      const w = (u + v) / 2
      const m = px(at(w))
      const off = Math.abs((m[0] - p[0]) * (q[1] - p[1]) - (m[1] - p[1]) * (q[0] - p[0])) / (Math.hypot(q[0] - p[0], q[1] - p[1]) || 1)
      if (deep && near(p, m, q) && (off > 0.12 || Math.hypot(m[0] - (p[0] + q[0]) / 2, m[1] - (p[1] + q[1]) / 2) > 40)) go(u, p, w, m, deep - 1), go(w, m, v, q, deep - 1)
      else pts.push(q)
    }
    let [u, p] = [from, px(at(from))]
    pts.push(p)
    for (let k = 1; k <= n; k++) {
      const v = from + ((to - from) * k) / n
      const q = px(at(v))
      go(u, p, v, q, 11)
      ;[u, p] = [v, q]
    }
    out.push({ pts: close ? pts.slice(0, -1) : pts, close })
  }
  const whole = f.o ? f.lo == null : f.conic === 'ell'
  if (whole) run((u) => atCurved(f, u), 0, TURN, 24, true)
  else if (f.o) run((u) => atCurved(f, u), f.lo, f.hi, 16, false)
  else {
    const [lo, hi] = reachOf(f, [[seen[0], seen[1]], [seen[2], seen[1]], [seen[2], seen[3]], [seen[0], seen[3]]])
    if (!(hi > lo) || !Number.isFinite(hi - lo)) return []
    // (the vertex is a place of its own: far out it lies between two others)
    const parts = lo < 0 && hi > 0 ? [[lo, 0], [0, hi]] : [[lo, hi]]
    for (const other of f.conic === 'par' ? [null] : [0, Math.PI]) {
      const at = (t) => atCurved(f, other == null ? t : Math.atan(t) + other)
      const from = out.length
      parts.forEach(([a, b]) => run(at, a, b, 16, false))
      if (parts.length > 1) out.push({ pts: out.splice(from).flatMap((q, i) => q.pts.slice(i)), close: false })
    }
  }
  return out
}
// places that say how much room it takes: all round, or its turning place where it goes on for ever
export function reach(f) {
  if (f.o) return Array.from({ length: 5 }, (_, k) => (k * Math.PI) / 2).concat(f.lo == null ? [] : [f.lo, f.hi]).filter((u) => onArc(f, u)).map((u) => atCurved(f, u))
  if (f.conic === 'par') return [f.m]
  if (f.conic === 'hyp') return [atCurved(f, 0), atCurved(f, Math.PI)]
  const [w, h] = [0, 1].map((i) => Math.hypot(f.e[i], f.g[i]))
  return [[f.m[0] - w, f.m[1] - h], [f.m[0] + w, f.m[1] + h]]
}
// As graphs of functions of x, for the places that it closes: { at(x), lo, hi }, the upper ones and the lower ones
export function halvesOf(f) {
  if (f.o) {
    const half = (w) => (x) => f.o[1] + w * Math.sqrt(Math.max(0, f.r ** 2 - (x - f.o[0]) ** 2))
    const whole = [1, -1].map((w) => ({ at: half(w), lo: f.o[0] - f.r, hi: f.o[0] + f.r }))
    if (f.lo == null) return whole
    const cuts = [f.lo, ...[0, 1, 2, 3, 4].map((k) => k * Math.PI).filter((u) => u > f.lo + 1e-9 && u < f.hi - 1e-9), f.hi]
    return cuts.slice(1).map((v, k) => {
      const u = cuts[k]
      const ends = [u, v].map((w) => f.o[0] + f.r * Math.cos(w))
      return { at: half(Math.sin((u + v) / 2) > 0 ? 1 : -1), lo: Math.min(...ends), hi: Math.max(...ends) }
    })
  }
  // on the upright line at x there are two places, one or none
  const cut = (x) => meetConic(f, { p: [x, f.m[1]], d: [0, 1], lo: -Infinity, hi: Infinity }).filter(Boolean).map((p) => p[1]).sort((a, b) => a - b)
  const list = (lo, hi) => [0, 1].map((k) => ({ at: (x) => { const c = cut(Math.min(hi, Math.max(lo, x))); return (k ? c.at(-1) : c[0]) ?? NaN }, lo, hi }))
  const [a, b] = [f.e[0], f.g[0]]
  if (f.conic === 'ell') return list(f.m[0] - Math.hypot(a, b), f.m[0] + Math.hypot(a, b))
  if (f.conic === 'par') {
    if (Math.abs(a) < 1e-9 * Math.hypot(...f.e)) return [{ at: (x) => cut(x)[0] ?? NaN, lo: -Infinity, hi: Infinity }]
    const end = f.m[0] - (b * b) / (4 * a)
    return a > 0 ? list(end, Infinity) : list(-Infinity, end)
  }
  if (Math.abs(b) >= Math.abs(a)) return list(-Infinity, Infinity)
  const w = Math.sqrt(a * a - b * b)
  return [...list(-Infinity, f.m[0] - w), ...list(f.m[0] + w, Infinity)]
}
// how much it holds: the whole of it, or a piece closed at the centre (1) or straight across (2)
export function sizeOf(f, closed = 0) {
  if (!f) return null
  if (f.conic) return f.conic === 'ell' ? Math.PI * Math.abs(det(f.e, f.g)) : null
  if (f.lo == null) return Math.PI * f.r ** 2
  const w = f.hi - f.lo
  return closed === 1 ? (f.r ** 2 * w) / 2 : closed === 2 ? (f.r ** 2 * (w - Math.sin(w))) / 2 : null
}
// how long it is; an ellipse has no formula for it, so it is added up
export function lengthOf(f) {
  if (f.o) return f.r * (f.lo == null ? TURN : f.hi - f.lo)
  if (f.conic !== 'ell') return null
  let sum = 0
  for (let k = 0; k < 720; k++) sum += far(atCurved(f, (k * TURN) / 720), atCurved(f, ((k + 1) * TURN) / 720))
  return sum
}

// ---- its equation, as one writes it: say(v) writes a number, x and y are the letters of the axes
export function equationOf(f, x, y, say) {
  const minus = (l, v) => (say(Math.abs(v)) === say(0) ? l : `(${l} ${v < 0 ? '+' : '-'} ${say(Math.abs(v))})`)
  const plus = (v, l = '') => (say(Math.abs(v)) === say(0) ? '' : ` ${v < 0 ? '-' : '+'} ${l && say(Math.abs(v)) === say(1) ? '' : say(Math.abs(v))}${l}`)
  const first = (v, l) => (say(v) === say(1) ? l : say(v) === say(-1) ? `-${l}` : `${say(v)}${l}`)
  if (f.d) {
    if (Math.abs(f.d[0]) < 1e-9 * Math.abs(f.d[1])) return `${x} = ${say(f.p[0])}`
    const k = f.d[1] / f.d[0]
    const b = f.p[1] - k * f.p[0]
    return say(k) === say(0) ? `${y} = ${say(b)}` : `${y} = ${first(k, x)}${plus(b)}`
  }
  if (f.o) return `${minus(x, f.o[0])}^{2} + ${minus(y, f.o[1])}^{2} = ${say(f.r ** 2)}`
  if (f.conic === 'ell' && Math.abs(far([0, 0], f.e) - far([0, 0], f.g)) < 1e-6 * far([0, 0], f.e) && Math.abs(f.e[0] * f.g[0] + f.e[1] * f.g[1]) < 1e-6 * far([0, 0], f.e) ** 2) return equationOf({ o: f.m, r: far([0, 0], f.e) }, x, y, say)
  const flat = (v) => Math.min(...v.map(Math.abs)) < 1e-9 * Math.hypot(...v)
  if (flat(f.e) && flat(f.g)) {
    const level = Math.abs(f.e[0]) > Math.abs(f.e[1]) // its own axis lies along x
    if (f.conic === 'par') {
      // along its axis: v - m = e·Y², and u - m = g·Y across it
      const k = level ? f.e[0] / f.g[1] ** 2 : f.e[1] / f.g[0] ** 2
      return level ? `${x} = ${first(k, minus(y, f.m[1]))}^{2}${plus(f.m[0])}` : `${y} = ${first(k, minus(x, f.m[0]))}^{2}${plus(f.m[1])}`
    }
    const [a, b] = level ? [f.e[0], f.g[1]] : [f.g[0], f.e[1]]
    const part = (l, m, v) => `\\frac{${minus(l, m)}^{2}}{${say(v * v)}}`
    const [p, q] = [part(x, f.m[0], a), part(y, f.m[1], b)]
    return f.conic === 'ell' ? `${p} + ${q} = 1` : level ? `${p} - ${q} = 1` : `${q} - ${p} = 1`
  }
  // turned: all of it on one side
  const w = det(f.e, f.g)
  const [Xx, Xy, Yx, Yy] = [f.g[1] / w, -f.g[0] / w, -f.e[1] / w, f.e[0] / w]
  const [X0, Y0] = inner(f, [0, 0])
  const s = f.conic === 'ell' ? 1 : -1
  const linear = f.conic === 'par'
  const q = linear
    ? [-Yx * Yx, -2 * Yx * Yy, -Yy * Yy, Xx - 2 * Y0 * Yx, Xy - 2 * Y0 * Yy, X0 - Y0 * Y0]
    : [Xx * Xx + s * Yx * Yx, 2 * (Xx * Xy + s * Yx * Yy), Xy * Xy + s * Yy * Yy, 2 * (X0 * Xx + s * Y0 * Yx), 2 * (X0 * Xy + s * Y0 * Yy), X0 * X0 + s * Y0 * Y0 - 1]
  // (x² leads, or y², or xy where there are no squares)
  const top = Math.max(...q.slice(0, 3).map(Math.abs))
  const by = [q[0], q[2], q[1]].find((v) => Math.abs(v) > 1e-6 * top)
  const [a, b, c, d, e, g] = q.map((v) => (Math.abs(v) < 1e-9 * top ? 0 : v / by))
  const text = `${plus(a, `${x}^{2}`)}${plus(b, `${x}${y}`)}${plus(c, `${y}^{2}`)}${plus(d, x)}${plus(e, y)}${plus(g)} = 0`.trim()
  return text.replace(/^\+ /, '').replace(/^- /, '-')
}
