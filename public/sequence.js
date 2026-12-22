// Sequences on the real line for the visualizers (public/sequi.js): x ↦ f(x, r) again and again. Plain numbers, no
// DOM: shared by the browser and the tests. The rule is written with x and r; inside it is a formula of cplx.js in
// z and c, of which only the real part is used.
//
//   toZ('r x (1 - x)')          -> 'c z (1 - z)' (the letters of a word like sqrt or frac are left alone)
//   readMap(src)                -> { tree, fn } or throws a C.FormulaError in words
//   step(fn, x, r)              -> f(x, r), or NaN when it is not a real number
//   orbit(fn, x0, r, n)         -> [x0, x1, …, xn]
//   settle(fn, x0, r)           -> { kind: 'fixed' | 'cycle' | 'chaos' | 'gone', period, value, points }
//   bifurcation(fn, range, W, H, opts) -> Float32Array W × H: how often the settled orbits of each r pass each x
//
// TEMPLATES: the rules a student meets, each with the ranges of r and x where it is worth looking.

import * as C from './cplx.js'

export const TEMPLATES = [
  { id: 'logistic', name: 'Logistic map', src: 'r x (1 - x)', r: 3.3, x0: 0.12, rr: [2.4, 4], xr: [0, 1], note: 'A population that grows by $r$ and is held back as it fills its room. Up to $r = 3$ it settles; then it doubles its period again and again, and past about $3,57$ most $r$ give chaos.' },
  { id: 'sqrt', name: 'Square roots', src: 'x/2 + r/(2x)', r: 2, x0: 3, rr: [0.25, 4], xr: [0, 4], note: 'The Babylonian rule: the average of $x$ and $\\frac{r}{x}$. Every start above $0$ settles quickly on $\\sqrt{r}$, the kind of sequence a recursion task asks for.' },
  { id: 'sine', name: 'Sine map', src: 'r sin(pi x)', r: 0.84, x0: 0.2, rr: [0.6, 1], xr: [0, 1], note: 'A different curve with the same hump: the same cascade of doublings as the logistic map, at the same rate. That shared rate is Feigenbaum’s constant.' },
  { id: 'cos', name: 'Cosine', src: 'r cos x', r: 1, x0: 0.2, rr: [0.4, 3], xr: [-3, 3], note: 'At $r = 1$ every start spirals into the one $x$ with $\\cos x = x$, about $0,739$. Make $r$ larger and the spiral turns into a cycle.' },
  { id: 'ricker', name: 'Ricker model', src: 'x e^(r(1 - x))', r: 2.2, x0: 0.3, rr: [1.5, 3.8], xr: [0, 4], note: 'A fish stock model: a small stock grows fast, a large one crashes. Past $r = 2$ it starts to swing.' },
]

// the words of a formula whose letters are not x or r
const WORDS = /^(sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|arcsin|arccos|arctan|exp|ln|log|sqrt|abs|arg|conj|re|im|pi|frac|left|right|cdot|times|mathrm|operatorname|overline|dfrac|tfrac|e|i)$/i
export function toZ(src) {
  return String(src ?? '').replace(/\\?[a-zA-Z]+/g, (w) => {
    if (w.startsWith('\\') || WORDS.test(w)) return w
    return w.replace(/x/g, 'z').replace(/r/g, 'c')
  })
}
export function readMap(src) {
  const s = String(src ?? '').replace(/^\s*(?:x\s*_\s*\{?\s*n\s*\+\s*1\s*\}?|f\s*\(\s*x\s*\)|x\s*(?:↦|→|\\mapsto|\\to))\s*=?/, '').replace(/x\s*_\s*\{\s*n\s*\}|x\s*_\s*n(?![a-z])/g, 'x')
  const tree = C.parse(toZ(s), { c: true })
  if (!C.usesZ(tree)) throw new C.FormulaError('The rule needs $x$ in it, for example $r x (1 - x)$.', 0)
  return { tree, fn: C.compile(tree) }
}

// one step for many points at once (a, r: arrays of n; out: f(a, r) as real numbers, NaN where not real)
const bufs = {}
function many(fn, xs, rs, n, out) {
  if (!bufs.n || bufs.n < n) {
    bufs.n = n
    for (const k of ['yi', 'ri', 'oi']) bufs[k] = new Float64Array(n)
  }
  fn.many2(xs, bufs.yi.subarray(0, n), rs, bufs.ri.subarray(0, n), n, out, bufs.oi)
  for (let j = 0; j < n; j++) if (Math.abs(bufs.oi[j]) > 1e-9 * (1 + Math.abs(out[j]))) out[j] = NaN
}
const one = { x: new Float64Array(1), r: new Float64Array(1), o: new Float64Array(1) }
export function step(fn, x, r) {
  one.x[0] = x
  one.r[0] = r
  many(fn, one.x, one.r, 1, one.o)
  return one.o[0]
}
export function orbit(fn, x0, r, n = 60) {
  const out = [x0]
  let x = x0
  for (let k = 0; k < n; k++) {
    x = step(fn, x, r)
    out.push(x)
    if (!Number.isFinite(x) || Math.abs(x) > 1e9) break
  }
  return out
}
// where an orbit ends up: a fixed point, a cycle of some period, no cycle (chaos) or away
export function settle(fn, x0, r, { warm = 600, look = 64, tol = 1e-6 } = {}) {
  let x = x0
  for (let k = 0; k < warm; k++) {
    x = step(fn, x, r)
    if (!Number.isFinite(x) || Math.abs(x) > 1e9) return { kind: 'gone', period: 0, value: NaN, points: [] }
  }
  const pts = [x]
  for (let k = 0; k < look; k++) pts.push((x = step(fn, x, r)))
  const scale = 1 + Math.abs(pts[0])
  for (let p = 1; p <= 32; p++) {
    let same = true
    for (let k = 0; k + p < pts.length && same; k++) if (!(Math.abs(pts[k + p] - pts[k]) < tol * scale)) same = false
    if (same) return { kind: p === 1 ? 'fixed' : 'cycle', period: p, value: pts[0], points: pts.slice(0, p).sort((a, b) => a - b) }
  }
  return { kind: 'chaos', period: 0, value: NaN, points: [] }
}
// the bifurcation picture: for each of W values of r across range.rr, start at x0, let the orbit settle (warm
// steps) and count where the next keep steps land among H rows across range.xr (top: the largest x)
export function bifurcation(fn, range, W, H, { warm = 300, keep = 300, x0 = null } = {}) {
  const [r0, r1] = range.rr
  const [y0, y1] = range.xr
  const xs = new Float64Array(W)
  const rs = new Float64Array(W)
  const nx = new Float64Array(W)
  const start = x0 ?? y0 + 0.37 * (y1 - y0)
  for (let i = 0; i < W; i++) {
    rs[i] = r0 + ((i + 0.5) * (r1 - r0)) / W
    xs[i] = start
  }
  const hits = new Float32Array(W * H)
  for (let k = 0; k < warm + keep; k++) {
    many(fn, xs, rs, W, nx)
    for (let i = 0; i < W; i++) {
      const v = nx[i]
      xs[i] = Number.isFinite(v) && Math.abs(v) < 1e9 ? v : NaN
      if (k >= warm && xs[i] === xs[i]) {
        const row = Math.floor(((y1 - xs[i]) / (y1 - y0)) * H)
        if (row >= 0 && row < H) hits[row * W + i]++
      }
    }
  }
  return hits
}
