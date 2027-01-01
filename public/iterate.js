// Iterations and fractals for the visualizers (public/vizui.js): z ↦ f(z, c) again and again. No DOM: shared by the
// browser and the tests. The colours are made from these numbers in the page.
//
//   readStep('z^2 + c')            -> { tree, fn, degree } or throws a C.FormulaError in words
//   KINDS                          -> how a picture is made: 'c' (each point is c), 'z0' (each point is the start)
//                                     or 'newton' (each point is the start of Newton's method for g)
//   escapeRows(spec, view, W, y0, rows, out)   -> fills out (Float32Array, W × rows): the smooth escape count, or
//                                     −1 for a point whose orbit stays (Newton: root index + count / 1000)
//   counts(spec, X, Y, n, out)     the same for any n points
//   countTile(spec, x, y, step, w, h) -> the counts of a rectangle, its inside filled where the set has no holes
//   orbit(spec, x, y, n)           -> the first n points of the orbit of one point, as [x0, y0, x1, y1, ...]

import * as C from './cplx.js'
import { plainSquare, wholePower } from './deep.js'

// how the point of the picture enters the iteration
export const KINDS = ['c', 'z0', 'newton']

// the templates (formulas in a note stand between $ signs, see texmath.js): a name, what the reader should notice, the step, and how the picture is made
export const TEMPLATES = [
  { id: 'mandel', name: 'Mandelbrot set', kind: 'c', step: 'z^2 + c', z0: '0', view: { cx: -0.6, cy: 0, r: 1.45 }, note: 'Each point is $c$. Start at $z_0 = 0$ and repeat $z^2 + c$. The black points never leave; the colour tells how fast the others do.' },
  { id: 'julia', name: 'Julia set', kind: 'z0', step: 'z^2 + c', c: '-0,8 + 0,156i', view: { cx: 0, cy: 0, r: 1.6 }, note: 'Now $c$ is fixed and each point is the start $z_0$. Pick $c$ from the Mandelbrot set: inside it the Julia set holds together, outside it falls into dust.' },
  { id: 'rabbit', name: 'Douady’s rabbit', kind: 'z0', step: 'z^2 + c', c: '-0,1226 + 0,7449i', view: { cx: 0, cy: 0, r: 1.5 }, note: '$c$ sits in a bulb of period $3$: every orbit inside is drawn to a cycle of three points. Move over the picture to see the orbit.' },
  { id: 'cubic', name: 'Cubic Multibrot', kind: 'c', step: 'z^3 + c', z0: '0', view: { cx: 0, cy: 0, r: 1.5 }, note: 'The same rule with $z^3$: the set gets a three-fold symmetry, one less than the power.' },
  { id: 'newton', name: 'Newton’s method', kind: 'newton', step: 'z^3 - 1', view: { cx: 0, cy: 0, r: 1.8 }, note: 'Each start $z_0$ runs Newton’s method for $g(z) = 0$. The colour is the root it reaches; the boundaries between the basins are fractal.' },
  { id: 'sine', name: 'Sine map', kind: 'z0', step: 'c sin z', c: '1 + 0,3i', view: { cx: 0, cy: 0, r: 4.5 }, note: 'Not only polynomials: $z \\mapsto c\\sin z$. Escape here means $|\\operatorname{Im} z|$ grows without bound.' },
]

const ESCAPE = 1e3 // a point is gone once |z| passes this
const NEWTON_TOL = 1e-6
// an orbit that comes back this close to where it was goes round for ever: no need to take the rest of its steps
const SAME = 1e-13

// the highest whole power of z in a step (polynomial-like steps escape at that rate); 2 when it can't be told
export function degreeOf(tree) {
  const walk = (n) => {
    if (!n) return 0
    if (n.t === 'z') return 1
    if (n.t === 'num' || n.t === 'i' || n.t === 'const' || n.t === 'c') return 0
    if (n.t === 'neg') return walk(n.a)
    if (n.t === 'add' || n.t === 'sub') return Math.max(walk(n.a), walk(n.b))
    if (n.t === 'mul') return walk(n.a) + walk(n.b)
    if (n.t === 'div') return walk(n.b) ? NaN : walk(n.a)
    if (n.t === 'pow') {
      const e = n.b.t === 'num' ? n.b.v : n.b.t === 'neg' && n.b.a.t === 'num' ? -n.b.a.v : NaN
      return Number.isInteger(e) && e >= 0 ? walk(n.a) * e : NaN
    }
    return NaN // sin z, e^z, …: not a polynomial
  }
  const d = walk(tree)
  return Number.isFinite(d) && d >= 2 ? d : 2
}

// Reads a step as a student may write it: "z^2 + c", "z_{n+1} = z_n^2 + c", "z ↦ z² + c", "f(z) = z^3 - 1"
export function cleanStep(src) {
  let s = String(src ?? '')
  s = s.replace(/^\s*(?:z\s*_\s*\{?\s*n\s*\+\s*1\s*\}?|z'|z\s*\\mapsto|z\s*↦|z\s*→|z\s*\\to|g\s*\(\s*z\s*\))\s*=?/, (m) => ' '.repeat(m.length))
  s = s.replace(/^\s*(?:↦|→)/, ' ')
  // z_n and z_{n} are z
  s = s.replace(/z\s*_\s*\{\s*n\s*\}|z\s*_\s*n(?![a-z])/g, (m) => 'z' + ' '.repeat(m.length - 1))
  return s
}
export function readStep(src, { c = true } = {}) {
  const tree = C.parse(cleanStep(src), { c })
  if (!C.usesZ(tree)) throw new C.FormulaError('The step needs $z$ in it, for example $z^2 + c$.', 0)
  return { tree, fn: C.compile(tree), degree: growsFast(tree) ? FAST : degreeOf(tree) }
}
// a single complex number (c, or z₀), in words or LaTeX: "-0,8 + 0,156i"
export function readNumber(src) {
  const tree = C.parse(src)
  if (C.usesZ(tree)) throw new C.FormulaError('This should be a number, without $z$.', 0)
  const v = C.compile(tree).at(0, 0)
  if (!Number.isFinite(v[0]) || !Number.isFinite(v[1])) throw new C.FormulaError('This number is not finite.', 0)
  return v
}

// does the step grow like e^z somewhere (e^z, sin z, 2^z …)? Then a point can land anywhere up to ESCAPE in one step:
// one count is spread over just that range, so the colours do not jump
export function growsFast(tree) {
  if (!tree) return false
  if (tree.t === 'fn' && ['exp', 'sin', 'cos', 'sinh', 'cosh'].includes(tree.name) && C.usesZ(tree.a)) return true
  if (tree.t === 'pow' && wholePower(tree.b) == null && C.usesZ(tree.b)) return true
  return growsFast(tree.a) || growsFast(tree.b)
}
const FAST = ESCAPE / Math.log(ESCAPE)

// A spec: { kind, fn, tree, degree, c: [re, im], z0: [re, im], max }
// The smooth escape count of each point of a W-wide square view (half-width view.r) from pixel row y0, rows rows.
export function escapeRows(spec, view, W, y0, rows, out, buf = {}) {
  const n = W * rows
  const step = (2 * view.r) / W
  const x0 = view.cx - view.r + step / 2
  if (!buf.at || buf.at.x.length < n) buf.at = { x: new Float64Array(n), y: new Float64Array(n) }
  const { x, y } = buf.at
  for (let j = 0, o = 0; j < rows; j++) {
    const py = view.cy + view.r - (y0 + j + 0.5) * step
    for (let i = 0; i < W; i++, o++) {
      x[o] = x0 + i * step
      y[o] = py
    }
  }
  return counts(spec, x, y, n, out, buf)
}

// the same for n points anywhere: X, Y -> out
export function counts(spec, X, Y, n, out, buf = {}) {
  const max = spec.max
  if (spec.kind === 'newton') return newtonCounts(spec, X, Y, n, out, buf)
  const lnD = Math.log(spec.degree)
  const lnE = Math.log(ESCAPE)
  // the fast loop: z^2 + c
  if (plainSquare(spec.tree)) {
    const byC = spec.kind === 'c'
    const zero = byC && !spec.z0[0] && !spec.z0[1]
    for (let o = 0; o < n; o++) {
      if (zero) {
        // the two largest black shapes have formulas (bodies in deep.js)
        const y2 = Y[o] * Y[o]
        const a = X[o] - 0.25
        const q = a * a + y2
        if (q * (q + a) - y2 / 4 < -1e-12 || (X[o] + 1) * (X[o] + 1) + y2 - 0.0625 < -1e-12) {
          out[o] = -1
          continue
        }
      }
      let zr = byC ? spec.z0[0] : X[o]
      let zi = byC ? spec.z0[1] : Y[o]
      const cr = byC ? X[o] : spec.c[0]
      const ci = byC ? Y[o] : spec.c[1]
      let k = 0
      let m2 = zr * zr + zi * zi
      let sr = zr
      let si = zi
      let mark = 16
      while (k < max && m2 < ESCAPE * ESCAPE) {
        const t = zr * zr - zi * zi + cr
        zi = 2 * zr * zi + ci
        zr = t
        m2 = zr * zr + zi * zi
        k++
        if (Math.abs(zr - sr) + Math.abs(zi - si) < SAME) break
        if (k === mark) {
          sr = zr
          si = zi
          mark *= 2
        }
      }
      // (told apart for Advanced precision: a point that stays, and one that had no steps left)
      out[o] = m2 < ESCAPE * ESCAPE ? (spec.tell && k >= max ? -1.25 : -1) : k + 1 - Math.log(Math.log(m2) / 2 / lnE) / lnD
    }
    return out
  }
  // the general loop: every live point steps together, a row of the tree at a time; the gone ones drop out
  if (!buf.esc || buf.esc.zr.length < n) {
    buf.esc = { idx: new Int32Array(n) }
    for (const k of ['zr', 'zi', 'cr', 'ci', 'nr', 'ni', 'sr', 'si']) buf.esc[k] = new Float64Array(n)
  }
  const { zr, zi, cr, ci, nr, ni, sr, si, idx } = buf.esc
  let live = 0
  for (let o = 0; o < n; o++) {
    if (spec.kind === 'c') {
      zr[live] = spec.z0[0]
      zi[live] = spec.z0[1]
      cr[live] = X[o]
      ci[live] = Y[o]
    } else {
      zr[live] = X[o]
      zi[live] = Y[o]
      cr[live] = spec.c[0]
      ci[live] = spec.c[1]
    }
    idx[live++] = o
    out[o] = -1
  }
  sr.set(zr.subarray(0, live))
  si.set(zi.subarray(0, live))
  for (let k = 0, mark = 8; k < max && live > 0; k++) {
    const save = k === mark
    if (save) mark *= 2
    spec.fn.many2(zr.subarray(0, live), zi.subarray(0, live), cr.subarray(0, live), ci.subarray(0, live), live, nr, ni)
    let keep = 0
    for (let q = 0; q < live; q++) {
      const a = nr[q], b = ni[q]
      const m2 = a * a + b * b
      if (!(m2 < ESCAPE * ESCAPE)) {
        // gone (or no value: that counts as gone at once). Too large to be squared: its logarithm from the numbers
        // themselves, up to where they end
        const l = Number.isFinite(m2) ? Math.log(m2) / 2 : Math.min(709, Math.log(Math.max(Math.abs(a), Math.abs(b))))
        out[idx[q]] = l > 0 ? Math.max(0, k + 2 - Math.log(l / lnE) / lnD) : k + 1
        continue
      }
      if (Math.abs(a - sr[q]) + Math.abs(b - si[q]) < SAME) continue // stays: out is −1 already
      sr[keep] = save ? a : sr[q]
      si[keep] = save ? b : si[q]
      zr[keep] = a
      zi[keep] = b
      cr[keep] = cr[q]
      ci[keep] = ci[q]
      idx[keep] = idx[q]
      keep++
    }
    live = keep
  }
  if (spec.tell) for (let q = 0; q < live; q++) out[idx[q]] = -1.25
  return out
}

// Newton's method for g(z) = 0 from each point: out = the root's number (0, 1, 2, … in the order they are found)
// plus the steps it took / 1000, or −1 when it found none. spec.roots collects the roots found so far.
function newtonCounts(spec, X, Y, n, out, buf) {
  if (!buf.nw || buf.nw.zr.length < n) {
    buf.nw = { idx: new Int32Array(n) }
    for (const k of ['zr', 'zi', 'ar', 'ai', 'br', 'bi', 'gr', 'gi', 'hr', 'hi']) buf.nw[k] = new Float64Array(n)
  }
  const { zr, zi, ar, ai, br, bi, gr, gi, hr, hi, idx } = buf.nw
  const roots = (spec.roots ||= [])
  let live = 0
  for (; live < n; live++) {
    zr[live] = X[live]
    zi[live] = Y[live]
    idx[live] = live
    out[live] = -1
  }
  const h = 1e-6
  for (let k = 0; k < spec.max && live > 0; k++) {
    // g(z) and g'(z) (from g(z ± h)) for every live point
    const L = live
    spec.fn.many(zr.subarray(0, L), zi.subarray(0, L), L, gr, gi)
    for (let q = 0; q < L; q++) {
      ar[q] = zr[q] + h
      ai[q] = zi[q]
      br[q] = zr[q] - h
      bi[q] = zi[q]
    }
    spec.fn.many(ar.subarray(0, L), ai.subarray(0, L), L, hr, hi)
    spec.fn.many(br.subarray(0, L), bi.subarray(0, L), L, ar, ai)
    let keep = 0
    for (let q = 0; q < L; q++) {
      const dr = (hr[q] - ar[q]) / (2 * h)
      const di = (hi[q] - ai[q]) / (2 * h)
      const d2 = dr * dr + di * di
      if (!(d2 > 0) || !Number.isFinite(d2)) continue // no step: left as no root
      // z − g / g'
      const sr = (gr[q] * dr + gi[q] * di) / d2
      const si = (gi[q] * dr - gr[q] * di) / d2
      const x = zr[q] - sr
      const y = zi[q] - si
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue
      if (sr * sr + si * si < NEWTON_TOL * NEWTON_TOL) {
        let r = roots.findIndex((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-4)
        if (r < 0 && roots.length < 24) {
          roots.push([x, y])
          r = roots.length - 1
        }
        if (r >= 0) out[idx[q]] = r + Math.min(0.999, (k + 1) / 1000)
        continue
      }
      zr[keep] = x
      zi[keep] = y
      idx[keep] = idx[q]
      keep++
    }
    live = keep
  }
  return out
}

// Has the set of points that stay no holes? True for polynomials in z and c: after n steps z is a polynomial in the
// point, never larger inside a closed curve than on it. So where all of a rim stays, everything within it does.
export function solid(spec) {
  const whole = (n) => {
    if (!n) return false
    if (['num', 'i', 'const', 'z', 'c'].includes(n.t)) return true
    if (n.t === 'neg') return whole(n.a)
    if (n.t === 'add' || n.t === 'sub' || n.t === 'mul') return whole(n.a) && whole(n.b)
    return n.t === 'pow' && wholePower(n.b) >= 0 && wholePower(n.b) != null && whole(n.a)
  }
  return spec.kind !== 'newton' && whole(spec.tree)
}

// The counts of w × h points, step apart, from (x, y) at the first one, rows upwards. The rim first: when all of it
// stays and the set is solid, the rest is known. Otherwise it is cut in four, down to small ones.
export function countTile(spec, x, y, step, w, h, buf = {}) {
  const n = w * h
  const out = new Float32Array(n)
  if (!buf.tile || buf.tile.x.length < n) buf.tile = { x: new Float64Array(n), y: new Float64Array(n), at: new Int32Array(n), v: new Float32Array(n) }
  const t = buf.tile
  let m = 0
  const want = (i, j) => {
    const o = j * w + i
    if (!Number.isNaN(out[o])) return
    out[o] = 0
    t.x[m] = x + i * step
    t.y[m] = y + j * step
    t.at[m++] = o
  }
  const go = () => {
    if (!m) return
    counts(spec, t.x, t.y, m, t.v, buf)
    for (let q = 0; q < m; q++) out[t.at[q]] = t.v[q]
    m = 0
  }
  out.fill(NaN)
  const part = (a, b, c, d) => {
    // (small ones wait for each other: many points at once are quicker than a few)
    if (c - a < 12 || d - b < 12) {
      for (let j = b; j <= d; j++) for (let i = a; i <= c; i++) want(i, j)
      return
    }
    for (let i = a; i <= c; i++) want(i, b), want(i, d)
    for (let j = b; j <= d; j++) want(a, j), want(c, j)
    go()
    let stays = true
    for (let i = a; i <= c && stays; i++) stays = out[b * w + i] < 0 && out[d * w + i] < 0
    for (let j = b; j <= d && stays; j++) stays = out[j * w + a] < 0 && out[j * w + c] < 0
    if (stays) {
      for (let j = b + 1; j < d; j++) out.fill(-1, j * w + a + 1, j * w + c)
      return
    }
    const p = (a + c) >> 1
    const q = (b + d) >> 1
    part(a, b, p, q)
    part(p, b, c, q)
    part(a, q, p, d)
    part(p, q, c, d)
  }
  if (solid(spec)) part(0, 0, w - 1, h - 1)
  else for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) want(i, j)
  go()
  return out
}

// A point the rule stands still at, f'(z) = 0, whatever c is: what happens to its orbit tells of each c what its Julia
// set is like (for z² + c it is 0, and the picture is the Mandelbrot set). 0 where there is none.
export function critical(fn) {
  const cs = [[1, 0], [0.4, 0.7]]
  const one = (a) => new Float64Array([a])
  const f = (x, y, c) => {
    const re = one(0)
    const im = one(0)
    fn.many2(one(x), one(y), one(c[0]), one(c[1]), 1, re, im)
    return [re[0], im[0]]
  }
  const h = 1e-4
  // the slope along both axes: they differ where |z| or conj z is in the rule
  const slope = (x, y, c) => {
    const [a, b, p, q] = [f(x + h, y, c), f(x - h, y, c), f(x, y + h, c), f(x, y - h, c)]
    return [(a[0] - b[0]) / (2 * h), (a[1] - b[1]) / (2 * h), (p[0] - q[0]) / (2 * h), (p[1] - q[1]) / (2 * h)]
  }
  const flat = (x, y) => cs.every((c) => Math.hypot(...slope(x, y, c)) < 1e-5)
  if (flat(0, 0)) return [0, 0]
  for (const [x0, y0] of [[0.6, 0.1], [1.4, 0.2], [-0.6, 0.1], [0.2, 0.8], [-1.4, 0.2], [2.5, 0.3]]) {
    let [x, y] = [x0, y0]
    for (let k = 0; k < 40; k++) {
      const g = slope(x, y, cs[0])
      const r = slope(x + h, y, cs[0])
      const l = slope(x - h, y, cs[0])
      const [dr, di] = [(r[0] - l[0]) / (2 * h), (r[1] - l[1]) / (2 * h)]
      const d2 = dr * dr + di * di
      if (!(d2 > 1e-18)) break
      x -= (g[0] * dr + g[1] * di) / d2
      y -= (g[1] * dr - g[0] * di) / d2
    }
    const tidy = (v) => (Math.abs(v - Math.round(v * 1e4) / 1e4) < 1e-6 ? Math.round(v * 1e4) / 1e4 : v)
    if (Math.hypot(x, y) < 10 && flat(x, y)) return [tidy(x) + 0, tidy(y) + 0]
  }
  return [0, 0]
}

// the first n points of the orbit of the point (x, y) of the picture: [x0, y0, x1, y1, ...] (stops when it is gone)
export function orbit(spec, x, y, n = 80) {
  const pts = []
  let z = spec.kind === 'c' ? [...spec.z0] : [x, y]
  const c = spec.kind === 'c' ? [x, y] : spec.c
  // (the same four boxes for every step: new ones cost more than the step)
  const [zr, zi, cr, ci] = [z[0], z[1], c[0], c[1]].map((a) => new Float64Array([a]))
  const or = new Float64Array(1)
  const oi = new Float64Array(1)
  pts.push(z[0], z[1])
  for (let k = 0; k < n; k++) {
    if (spec.kind === 'newton') {
      const h = 1e-6
      const g = spec.fn.at(z[0], z[1])
      const p = spec.fn.at(z[0] + h, z[1])
      const m = spec.fn.at(z[0] - h, z[1])
      const dr = (p[0] - m[0]) / (2 * h)
      const di = (p[1] - m[1]) / (2 * h)
      const d2 = dr * dr + di * di
      if (!(d2 > 0)) break
      z = [z[0] - (g[0] * dr + g[1] * di) / d2, z[1] - (g[1] * dr - g[0] * di) / d2]
    } else {
      zr[0] = z[0]
      zi[0] = z[1]
      spec.fn.many2(zr, zi, cr, ci, 1, or, oi)
      z = [or[0], oi[0]]
    }
    if (!Number.isFinite(z[0]) || !Number.isFinite(z[1]) || Math.hypot(z[0], z[1]) > ESCAPE) break
    pts.push(z[0], z[1])
  }
  return pts
}

// what happens to one orbit, in words: "stays", "leaves after 12 steps", "reaches the root 1"
export function fate(spec, x, y) {
  const out = new Float32Array(1)
  escapeRows({ ...spec, roots: spec.roots ? [...spec.roots] : [] }, { cx: x, cy: y, r: 1e-12 }, 1, 0, 1, out)
  return out[0]
}
