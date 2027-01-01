// How far a fractal can be zoomed into: the long numbers, worked out by the processor. No DOM: shared by the worker
// (deep-worker.js), the page (iterui.js, gpu.js) and the tests.
//
// The orbit of ONE point (the reference) is worked out in whole numbers of 2^-bits, and every pixel follows only its
// small distance from it. Where a step only turns and stretches that distance, many are taken at once: z ↦ A z + B c.
//
//   POS, toFix, fromFix       a place in the plane as a BigInt in units of 2^-POS, from and to a plain number
//   derive(tree, by)          the derivative of a formula by 'z' or 'c' as a formula, null when it has none
//   newtonTree(g)             z − g/g′ as a formula, or null
//   longStep(tree, bits)      (z, c) ↦ the next z, each a pair of BigInts; throws where a formula can't be read
//   createOrbit(rule)         -> { zs, done, run(steps, until) }: the reference orbit, carried on when asked for more
//   skipTable(...)            the steps that can be taken at once
//   packOrbit, packSkips      the same as rows of 32-bit numbers for textures
//   createDesk()              -> { ask(question), work(until) }: all of it for one picture after another

import * as C from './cplx.js'
import { BLOCK, baseOf, bendTable, bendsPay, packBends } from './bends.js'

export const POS = 1100
export const ESCAPE = 1e3

// ---------------------------------------------------------------- plain numbers to whole numbers of 2^-bits, and back
export function toFix(x, bits = POS) {
  if (!x) return 0n
  if (!Number.isFinite(x)) throw new RangeError('not a number')
  let e = Math.floor(Math.log2(Math.abs(x))) - 53
  // in two halves: 2^-e alone may be more than a plain number holds
  const h = Math.trunc(-e / 2)
  const m = BigInt(Math.round(x * 2 ** h * 2 ** (-e - h)))
  const s = bits + e
  return s >= 0 ? m << BigInt(s) : m >> BigInt(-s)
}
export function fromFix(b, bits = POS) {
  if (!b) return 0
  const neg = b < 0n
  const a = neg ? -b : b
  const len = a.toString(16).length * 4
  const cut = Math.max(0, len - 64)
  const m = Number(a >> BigInt(cut))
  const e = cut - bits
  const h = Math.trunc(e / 2)
  const v = m * 2 ** h * 2 ** (e - h)
  return neg ? -v : v
}
// a number of a formula as it was typed: 0.1 is a tenth here, not the plain number closest to it
const decimal = ({ v, raw }, bits) => {
  const m = /^(\d*)(?:\.(\d+))?$/.exec(raw || '')
  if (!raw || !m) return toFix(v, bits)
  const part = (m[2] || '').slice(0, Math.ceil(bits * 0.31) + 20) // (a bit holds 0.301 digits: the ones after can't tell)
  const down = 10n ** BigInt(part.length)
  return ((BigInt(m[1] + part || 0) << BigInt(bits)) + down / 2n) / down
}
export const refit = (b, from, to) => (to >= from ? b << BigInt(to - from) : b >> BigInt(from - to))

// The two largest black shapes of z² + c, from long numbers so the sign holds as far in as they do. In the heart when
// q (q + x − 1/4) − y²/4 < 0 with q = (x − 1/4)² + y², in the disc to its left when (x + 1)² + y² − 1/16 < 0.
export function bodies([x, y]) {
  const mulFix = (a, b) => (a * b) >> BigInt(POS)
  const one = 1n << BigInt(POS)
  const a = x - one / 4n
  const yy = mulFix(y, y)
  const q = mulFix(a, a) + yy
  return {
    a: fromFix(a), x: fromFix(x), y: fromFix(y), q: fromFix(q),
    heart: fromFix(mulFix(q, q + a) - yy / 4n),
    disc: fromFix(mulFix(x + one, x + one) + yy - one / 16n),
  }
}

// ---------------------------------------------------------------- derivatives of a formula
const num = (v) => ({ t: 'num', v })
const isNum = (n, v) => n.t === 'num' && n.v === v
const fn = (name, a) => ({ t: 'fn', name, a })
const neg = (a) => (isNum(a, 0) ? a : { t: 'neg', a })
const add = (a, b) => (isNum(a, 0) ? b : isNum(b, 0) ? a : { t: 'add', a, b })
const sub = (a, b) => (isNum(b, 0) ? a : isNum(a, 0) ? neg(b) : { t: 'sub', a, b })
const mul = (a, b) => (isNum(a, 0) || isNum(b, 0) ? num(0) : isNum(a, 1) ? b : isNum(b, 1) ? a : { t: 'mul', a, b })
const div = (a, b) => (isNum(a, 0) ? a : { t: 'div', a, b })
const pow = (a, k) => (k === 0 ? num(1) : k === 1 ? a : { t: 'pow', a, b: num(k) })
const holds = (n, t) => !!n && (n.t === t || holds(n.a, t) || holds(n.b, t))
export function wholePower(b) {
  const k = b.t === 'num' ? b.v : b.t === 'neg' && b.a.t === 'num' ? -b.a.v : NaN
  return Number.isInteger(k) && Math.abs(k) <= 64 ? k : null
}
export function derive(n, by = 'z') {
  const walk = (m) => {
    if (!holds(m, by)) return num(0)
    if (m.t === by) return num(1)
    if (m.t === 'neg') return neg(walk(m.a))
    if (m.t === 'add') return add(walk(m.a), walk(m.b))
    if (m.t === 'sub') return sub(walk(m.a), walk(m.b))
    if (m.t === 'mul') return add(mul(walk(m.a), m.b), mul(m.a, walk(m.b)))
    if (m.t === 'div') return sub(div(walk(m.a), m.b), div(mul(m.a, walk(m.b)), pow(m.b, 2)))
    if (m.t === 'pow') {
      const k = wholePower(m.b)
      if (k != null) return mul(mul(num(k), pow(m.a, k - 1)), walk(m.a))
      return mul(m, add(mul(walk(m.b), fn('ln', m.a)), mul(m.b, div(walk(m.a), m.a))))
    }
    if (m.t === 'fn') {
      const d = {
        exp: () => m, ln: () => div(num(1), m.a), log: () => div(num(1), m.a), lg: () => div(num(1 / Math.LN10), m.a),
        sqrt: () => div(num(0.5), m), sin: () => fn('cos', m.a), cos: () => neg(fn('sin', m.a)), tan: () => add(num(1), pow(m, 2)),
        sinh: () => fn('cosh', m.a), cosh: () => fn('sinh', m.a), tanh: () => sub(num(1), pow(m, 2)),
      }[m.name]
      if (!d) throw new Error('no derivative') // |z|, conj z, Re z …: it depends on the direction
      return mul(d(), walk(m.a))
    }
    throw new Error('no derivative')
  }
  try {
    return walk(n)
  } catch (e) {
    return null
  }
}
export function newtonTree(g) {
  const d = derive(g, 'z')
  return d && !isNum(d, 0) ? { t: 'sub', a: { t: 'z' }, b: div(g, d) } : null
}

// ---------------------------------------------------------------- functions of long numbers
export class Gone extends Error {} // the value is too large to go on with
const consts = new Map()
function constants(B) {
  let k = consts.get(B)
  if (k) return k
  const one = 1n << BigInt(B)
  const atanInv = (n, sign) => {
    const q = BigInt(n)
    let p = one / q
    let s = 0n
    for (let i = 1n, sg = 1n; p; i += 2n, sg *= sign) {
      s += (sg * p) / i
      p /= q * q
    }
    return s
  }
  const pi = 4n * (4n * atanInv(5, -1n) - atanInv(239, -1n))
  const ln2 = 18n * atanInv(26, 1n) - 2n * atanInv(4801, 1n) + 8n * atanInv(8749, 1n)
  consts.set(B, (k = { one, pi, ln2 }))
  return k
}
// real functions of x·2^-B
function rExp(x, B) {
  const { one, ln2 } = constants(B)
  const v = fromFix(x, B)
  if (v > 1500) throw new Gone()
  if (v < -B) return 0n
  const k = x / ln2
  let r = (x - k * ln2) >> 8n
  let t = one
  let s = one
  const b = BigInt(B)
  for (let i = 1n; t; i++) {
    t = ((t * r) >> b) / i
    s += t
    if (t === -1n) break
  }
  for (let i = 0; i < 8; i++) s = (s * s) >> b
  return k >= 0n ? s << k : s >> -k
}
function rCosSin(y, B) {
  const { one, pi } = constants(B)
  const b = BigInt(B)
  let r = y % (2n * pi)
  r >>= 7n
  const r2 = (r * r) >> b
  let c = one
  let s = r
  let tc = one
  let ts = r
  for (let i = 1n; tc || ts; i += 2n) {
    tc = -((tc * r2) >> b) / (i * (i + 1n))
    ts = -((ts * r2) >> b) / ((i + 1n) * (i + 2n))
    c += tc
    s += ts
  }
  for (let i = 0; i < 7; i++) {
    const t = (2n * s * c) >> b
    c = ((2n * c * c) >> b) - one
    s = t
  }
  return [c, s]
}
function sqrtInt(n) {
  if (n < 2n) return n < 0n ? 0n : n
  let x = 1n << BigInt((n.toString(16).length * 4) / 2 + 1)
  for (;;) {
    const y = (x + n / x) >> 1n
    if (y >= x) return x
    x = y
  }
}
const rSqrt = (x, B) => sqrtInt(x << BigInt(B))
// from a plain first guess, each round makes three times as many digits right
const rounds = (B) => Math.ceil(Math.log(B / 45) / Math.log(3)) + 1
function rLn(x, B) {
  if (x <= 0n) throw new Gone()
  const { one, ln2 } = constants(B)
  const up = B - x.toString(2).length
  const m = up >= 0 ? x << BigInt(up) : x >> BigInt(-up) // between 1/2 and 1
  let y = toFix(Math.log(fromFix(m, B)), B)
  for (let i = rounds(B); i > 0; i--) {
    const e = rExp(y, B)
    y += (2n * (m - e) * one) / (m + e)
  }
  return y - BigInt(up) * ln2
}
function rAtan2(y, x, B) {
  if (!x && !y) return 0n
  const { one } = constants(B)
  const top = [x, y].reduce((a, v) => Math.max(a, (v < 0n ? -v : v).toString(2).length), 0)
  const X = refit(x, top, B)
  const Y = refit(y, top, B)
  let a = toFix(Math.atan2(fromFix(Y, B), fromFix(X, B)), B)
  for (let i = rounds(B); i > 0; i--) {
    const [c, s] = rCosSin(a, B)
    a += ((Y * c - X * s) * one) / (X * c + Y * s)
  }
  return a
}

// (z, c) ↦ the next z in long numbers of B bits, as a function; Gone is thrown where it leaves
export function longStep(tree, B) {
  const b = BigInt(B)
  const { one, pi } = constants(B)
  const M = (x, y) => [(x[0] * y[0] - x[1] * y[1]) >> b, (x[0] * y[1] + x[1] * y[0]) >> b]
  const D = (x, y) => {
    const d = y[0] * y[0] + y[1] * y[1]
    if (!d) throw new Gone()
    return [((x[0] * y[0] + x[1] * y[1]) << b) / d, ((x[1] * y[0] - x[0] * y[1]) << b) / d]
  }
  const abs = (a) => rSqrt((a[0] * a[0] + a[1] * a[1]) >> b, B)
  const exp = (a) => {
    const r = rExp(a[0], B)
    const [c, s] = rCosSin(a[1], B)
    return [(r * c) >> b, (r * s) >> b]
  }
  const ln = (a) => [rLn((a[0] * a[0] + a[1] * a[1]) >> b, B) >> 1n, rAtan2(a[1], a[0], B)]
  const half = (a) => [a[0] >> 1n, a[1] >> 1n]
  const cosh = (a) => {
    const e = exp(a)
    const f = exp([-a[0], -a[1]])
    return half([e[0] + f[0], e[1] + f[1]])
  }
  const sinh = (a) => {
    const e = exp(a)
    const f = exp([-a[0], -a[1]])
    return half([e[0] - f[0], e[1] - f[1]])
  }
  const turn = (a) => [-a[1], a[0]] // i·a
  const back = (a) => [a[1], -a[0]]
  const FN = {
    exp, ln, log: ln, sinh, cosh,
    lg: (a) => D(ln(a), [rLn(10n * one, B), 0n]),
    sqrt: (a) => {
      const r = abs(a)
      const p = rSqrt((r + (a[0] < 0n ? -a[0] : a[0])) >> 1n, B)
      const y = a[1] < 0n ? -a[1] : a[1]
      const q = p ? (y << b) / (2n * p) : 0n
      const [u, v] = a[0] >= 0n ? [p, q] : [q, p]
      return [u, a[1] < 0n ? -v : v]
    },
    sin: (a) => back(sinh(turn(a))),
    cos: (a) => cosh(turn(a)),
    tan: (a) => back(D(sinh(turn(a)), cosh(turn(a)))),
    tanh: (a) => D(sinh(a), cosh(a)),
    abs: (a) => [abs(a), 0n],
    arg: (a) => [rAtan2(a[1], a[0], B), 0n],
    re: (a) => [a[0], 0n],
    im: (a) => [a[1], 0n],
    conj: (a) => [a[0], -a[1]],
  }
  const make = (n) => {
    if (n.t === 'z') return (z) => z
    if (n.t === 'c') return (z, c) => c
    if (n.t === 'num') return ((v) => () => v)([decimal(n, B), 0n])
    if (n.t === 'i') return ((v) => () => v)([0n, one])
    if (n.t === 'const') return ((v) => () => v)([n.name === 'pi' ? pi : rExp(one, B), 0n])
    const a = make(n.a)
    if (n.t === 'neg') return (z, c) => a(z, c).map((v) => -v)
    if (n.t === 'fn') {
      const f = FN[n.name]
      if (!f) throw new Error(`no long numbers for ${n.name}`)
      return (z, c) => f(a(z, c))
    }
    if (n.t === 'pow') {
      const k = wholePower(n.b)
      if (k != null)
        return (z, c) => {
          let x = a(z, c)
          let r = [one, 0n]
          for (let q = Math.abs(k); q > 0; q >>= 1) {
            if (q & 1) r = M(r, x)
            if (q > 1) x = M(x, x)
          }
          return k < 0 ? D([one, 0n], r) : r
        }
      const e = make(n.b)
      if (n.a.t === 'const' && n.a.name === 'e') return (z, c) => exp(e(z, c))
      return (z, c) => {
        const x = a(z, c)
        return x[0] || x[1] ? exp(M(e(z, c), ln(x))) : [0n, 0n]
      }
    }
    const e = make(n.b)
    if (n.t === 'add') return (z, c) => ((x, y) => [x[0] + y[0], x[1] + y[1]])(a(z, c), e(z, c))
    if (n.t === 'sub') return (z, c) => ((x, y) => [x[0] - y[0], x[1] - y[1]])(a(z, c), e(z, c))
    if (n.t === 'mul') return (z, c) => M(a(z, c), e(z, c))
    if (n.t === 'div') return (z, c) => D(a(z, c), e(z, c))
    throw new Error(`no long numbers for ${n.t}`)
  }
  return make(tree)
}

// is the rule exactly z² + c?
export const plainSquare = (t) => {
  const sq = (n) => n.t === 'pow' && n.a.t === 'z' && n.b.t === 'num' && n.b.v === 2
  return t?.t === 'add' && ((sq(t.a) && t.b.t === 'c') || (sq(t.b) && t.a.t === 'c'))
}

// ---------------------------------------------------------------- the reference orbit
// rule: { tree, z, c: places as BigInt pairs (2^-POS), bits, settle: stop when it stands still (Newton) }.
// zs holds x0, y0, x1, y1, … as plain numbers, up to the first point that is gone (or stands still).
export function createOrbit({ tree, z, c, bits, settle = false }) {
  const fix = (p) => p.map((v) => refit(v, POS, bits))
  const C0 = fix(c)
  const b = BigInt(bits)
  let Z = fix(z)
  let step = null
  if (plainSquare(tree)) {
    const [cx, cy] = C0
    step = ([x, y]) => [((x + y) * (x - y) >> b) + cx, ((x * y) >> (b - 1n)) + cy]
  } else {
    const f = longStep(tree, bits)
    step = (p) => f(p, C0)
  }
  let zs = new Float64Array(2048)
  let n = 0
  const quick = b > 64n ? b - 64n : 0n
  const plain = (v) => {
    const q = Number(v >> quick) / 2 ** Number(b - quick)
    return Math.abs(q) > 1e-3 ? q : fromFix(v, bits)
  }
  const push = (x, y) => {
    if (2 * n + 2 > zs.length) {
      const more = new Float64Array(zs.length * 2)
      more.set(zs)
      zs = more
    }
    zs[2 * n] = x
    zs[2 * n + 1] = y
    n++
  }
  push(plain(Z[0]), plain(Z[1]))
  const orb = {
    done: false,
    get n() {
      return n
    },
    get zs() {
      return zs.subarray(0, 2 * n)
    },
    // up to n points in all, or until the clock says so; true when there is nothing left to do
    run(max, until = Infinity) {
      while (n < max && !orb.done) {
        try {
          Z = step(Z)
        } catch (e) {
          if (!(e instanceof Gone)) throw e
          orb.done = true
          break
        }
        const x = plain(Z[0])
        const y = plain(Z[1])
        const m = Math.hypot(x, y)
        if (m < 1e7) push(x, y)
        if (m > ESCAPE) orb.done = true
        else if (settle && Math.hypot(x - zs[2 * n - 4], y - zs[2 * n - 3]) < 1e-9 * Math.max(1, m)) orb.done = true
        if ((n & 15) === 0 && performance.now() > until) break
      }
      return orb.done || n >= max
    },
  }
  return orb
}

// ---------------------------------------------------------------- many steps at once
// A small distance d from the orbit becomes A d + B dc as long as |d| < R, where what is left out is less than a 32-bit
// number can hold. Two steps in a row make one of the next level: entry j of level l goes from 1 + j·2^l to
// 1 + (j+1)·2^l. dc: how far from the reference's c the picture reaches. -> null when the formula has no derivative.
const EPS = 2 ** -22
export function skipTable({ tree, zs, c, dc }) {
  const n = zs.length / 2
  const N = n - 3 // steps that start at 1 … N; the last points are left to be taken one by one
  if (N < 2) return null
  const fz = derive(tree, 'z')
  const fc = derive(tree, 'c')
  const fzz = fz && derive(fz, 'z')
  if (!fz || !fc || !fzz) return null
  const X = new Float64Array(N)
  const Y = new Float64Array(N)
  for (let i = 0; i < N; i++) {
    X[i] = zs[2 * i + 2]
    Y[i] = zs[2 * i + 3]
  }
  const cr = new Float64Array(N).fill(c[0])
  const ci = new Float64Array(N).fill(c[1])
  const row = (t) => {
    const re = new Float64Array(N)
    const im = new Float64Array(N)
    C.compile(t).many2(X, Y, cr, ci, N, re, im)
    return { re, im }
  }
  const A = row(fz)
  const B = row(fc)
  const Q = row(fzz)
  let level = { ar: A.re, ai: A.im, br: B.re, bi: B.im, r: new Float64Array(N), n: N }
  for (let i = 0; i < N; i++) {
    const a = Math.hypot(A.re[i], A.im[i])
    const r = (2 * EPS * a) / (Math.hypot(Q.re[i], Q.im[i]) + a)
    level.r[i] = r > 0 && Number.isFinite(r) && Number.isFinite(B.re[i]) ? r : 0
  }
  const levels = []
  while (level.n >= 2 && levels.length < 24) {
    const k = level.n >> 1
    const up = { ar: new Float64Array(k), ai: new Float64Array(k), br: new Float64Array(k), bi: new Float64Array(k), r: new Float64Array(k), n: k }
    let any = false
    for (let j = 0; j < k; j++) {
      const p = 2 * j
      const q = p + 1
      const { ar, ai, br, bi, r } = level
      up.ar[j] = ar[q] * ar[p] - ai[q] * ai[p]
      up.ai[j] = ar[q] * ai[p] + ai[q] * ar[p]
      up.br[j] = ar[q] * br[p] - ai[q] * bi[p] + br[q]
      up.bi[j] = ar[q] * bi[p] + ai[q] * br[p] + bi[q]
      const a = Math.hypot(ar[p], ai[p])
      const s = Math.min(r[p], (r[q] - Math.hypot(br[p], bi[p]) * dc) / a)
      up.r[j] = s > 0 && Math.hypot(up.ar[j], up.ai[j], up.br[j], up.bi[j]) < 1e300 ? s : 0
      any ||= up.r[j] > 0
    }
    levels.push(up)
    level = up
    if (!any) break
  }
  return levels
}

export const LIGHT = 1e-28 // the smallest r for which z² + c can do without powers of two (light in gpu.js, bends.js)

// ---------------------------------------------------------------- as 32-bit numbers, for textures
const WIDE = 2048 // four numbers to a pixel, this many pixels to a row
export const room = (pixels) => new Float32Array(4 * WIDE * Math.max(1, Math.ceil(pixels / WIDE)))
export const TEX_WIDE = WIDE
// x, y and the power of two they are to be multiplied with (0 unless the point is very close to 0; light: always 0)
export function packOrbit(parts, light = false) {
  const out = room(parts.reduce((a, p) => a + p.length / 2, 0))
  let o = 0
  for (const zs of parts)
    for (let i = 0; i < zs.length; i += 2, o += 4) {
      const x = zs[i]
      const y = zs[i + 1]
      const m = Math.max(Math.abs(x), Math.abs(y))
      const e = !light && m > 0 && m < 2 ** -40 ? Math.floor(Math.log2(m)) : 0
      const s = e < -1000 ? 0 : 2 ** -e
      out[o] = x * s
      out[o + 1] = y * s
      out[o + 2] = e
    }
  return out
}
// two pixels to an entry: A and B, then their powers of two and log2 R. at: where each level starts, size: its length
export function packSkips(levels) {
  const at = []
  const size = []
  let n = 0
  for (const l of levels) {
    at.push(n)
    size.push(l.n)
    n += l.n
  }
  const out = room(2 * n)
  let o = 0
  for (const l of levels)
    for (let j = 0; j < l.n; j++, o += 8) {
      const a = Math.max(Math.abs(l.ar[j]), Math.abs(l.ai[j]))
      const b = Math.max(Math.abs(l.br[j]), Math.abs(l.bi[j]))
      const r = l.r[j]
      if (!r) {
        out[o + 6] = -1e30
        continue
      }
      const ea = a ? Math.floor(Math.log2(a)) : -1e6
      const eb = b ? Math.floor(Math.log2(b)) : -1e6
      const by = (v, e) => (e < -1000 ? 0 : v * 2 ** -e)
      out[o] = by(l.ar[j], ea)
      out[o + 1] = by(l.ai[j], ea)
      out[o + 2] = by(l.br[j], eb)
      out[o + 3] = by(l.bi[j], eb)
      out[o + 4] = ea
      out[o + 5] = eb
      out[o + 6] = Math.log2(r)
    }
  return { data: out, at, size }
}

// ---------------------------------------------------------------- the desk where the worker sits
// question: { id, tree, kind, own: the fixed number, long: the same as long numbers, at: the reference point (BigInts),
// r: half the height, fine: the smallest r it should do for, reach: how far from the reference it goes, in r, max: steps }.
// later: as many steps as may be asked for next, or nothing.
// work(until) goes on with the last question. A longer orbit or a closer look at the same point carries on.
export function createDesk() {
  let q = null
  let kept = null
  let later = 0 // so long an orbit may soon be asked for (question.later): worked out while nothing else is
  const ahead = (until) => {
    if (kept.a.run(later, until) && (!kept.b || kept.b.run(later, until))) later = 0
    return null
  }
  return {
    ask(question) {
      q = question
    },
    get busy() {
      return Boolean(q || later)
    },
    // the question can't be answered: gives its id
    drop() {
      const id = q?.id
      q = null
      later = 0
      return id
    },
    work(until = Infinity) {
      if (!q) return later ? ahead(until) : null
      const need = Math.max(64, Math.ceil(-Math.log2(q.fine || q.r)) + 80)
      const key = JSON.stringify([q.tree, q.kind, (q.long || q.own).map(String), q.at.map(String)])
      if (kept?.key !== key || kept.bits < need) {
        const bits = Math.min(POS + 128, 64 * Math.ceil((need + 128) / 64))
        const own = q.long || q.own.map((v) => toFix(v))
        const none = [0n, 0n]
        const newton = q.kind === 'newton'
        const c = newton ? none : q.kind === 'c' ? q.at : own
        const tree = newton ? newtonTree(q.tree) : q.tree
        const one = q.kind === 'c' && !q.own[0] && !q.own[1] // the orbit of 0 is the reference itself
        kept = {
          key, bits, tree, one, c: c.map((v) => fromFix(v)),
          a: createOrbit({ tree, bits, c, z: q.kind === 'c' ? own : q.at, settle: newton }),
          b: one || newton ? null : createOrbit({ tree, bits, c, z: none }),
        }
      }
      if (!kept.a.run(q.max + 2, until)) return null
      if (kept.b && !kept.b.run(q.max + 2, until)) return null
      const { a, b, c, tree, one } = kept
      const cut = (o) => o.zs.subarray(0, 2 * Math.min(o.n, q.max + 2))
      const za = cut(a)
      const zb = b && b.n > 1 ? cut(b) : null
      const byC = q.kind === 'c'
      const lenB = zb ? zb.length / 2 : one ? za.length / 2 : 0
      const light = plainSquare(tree) && q.kind !== 'newton' && q.fine >= LIGHT && lenB > 2
      const levels = light ? null : skipTable({ tree, zs: za, c, dc: byC ? q.reach * q.r : 0 })
      let bends = null
      if (light) {
        const R = q.reach * q.r
        const side = (zs, had) => {
          const base = had && had.n * BLOCK > zs.length / 2 - 3 - BLOCK ? had : baseOf(zs, had, byC)
          return { base, zs, levels: bendTable(base, { R, byC }) }
        }
        const sa = side(za, kept.baseA)
        const sb = zb ? side(zb, kept.baseB) : sa
        kept.baseA = sa.base
        kept.baseB = sb.base
        if (bendsPay({ a: sa, b: sb, r: q.r, byC, max: q.max })) bends = packBends(zb ? [sa.levels, sb.levels] : [sa.levels], R)
      }
      const orb = packOrbit(zb ? [za, zb] : [za], light)
      later = q.later > q.max ? q.later + 2 : 0
      const out = { id: q.id, light, at: q.at, r: q.r, reach: q.reach, max: q.max, c, orb, lenA: za.length / 2, fromB: zb ? za.length / 2 : 0, lenB, skips: levels && packSkips(levels), bends }
      q = null
      return out
    },
  }
}
