// The Julia sets of z² + c for c at the edge of the heart of the Mandelbrot set, near a fraction p/q of the way round.
// There q arms run in to the balance point α, and a point at a distance d from it takes about 1/d^q steps to get away:
// too many to count, but not to calculate. With ζ = z − α a step is ζ ↦ λζ + ζ², λ = 2α. A power series ζ = h(v) makes
// it v ↦ λ v (1 + B v^q), and s = 1/v^q then takes the same small move each time: s ↦ (s − qB) / Λ, Λ = λ^q.
// s shrinks along the arms (the point leaves α) and grows between them.
//
//   near([cr, ci]) -> null, or { p, q, alpha, lam, log: ln Λ, step: qB, h, g: v = g(ζ), R: good for |v| < R, exact }
//   rootOf(p, q)   -> the c where the bulb p/q touches the heart
//   farView(n, c, at, r) -> where the arms are in a picture far in, for the graphics card (CREEP in gpu.js)
//   isDust(c)      -> true when the set has no inside
//   countOne(…)    -> one point as the card counts it: what the tests hold against counting step by step
import { POS, toFix, fromFix, refit } from './deep.js'

const mul = (a, b) => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]
const div = (a, b) => {
  const m = b[0] * b[0] + b[1] * b[1]
  return [(a[0] * b[0] + a[1] * b[1]) / m, (a[1] * b[0] - a[0] * b[1]) / m]
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1]]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]]
const abs = (a) => Math.hypot(a[0], a[1])
const turn = (t) => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)]
export const MOST_ARMS = 24
export const TERMS = 25 // the powers kept in h and g: 0 … 24

export function rootOf(p, q) {
  const l = turn(p / q)
  const a = [l[0] / 2, l[1] / 2]
  return sub(a, mul(a, a))
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a)

// series: arrays of [re, im], cut after TERMS
const times = (a, b) => {
  const out = Array.from({ length: TERMS }, () => [0, 0])
  for (let i = 0; i < TERMS; i++) for (let j = 0; i + j < TERMS; j++) out[i + j] = add(out[i + j], mul(a[i], b[j]))
  return out
}
const at = (s, v) => s.reduceRight((r, k) => add(mul(r, v), k), [0, 0])

function build(p, q, lam, exact) {
  // h(λv + A v^(q+1)) = λ h(v) + h(v)², one power after the other
  const h = Array.from({ length: TERMS }, () => [0, 0])
  h[1] = [1, 0]
  let A = [0, 0]
  const pow = [[1, 0]]
  for (let m = 1; m < TERMS; m++) pow.push(mul(pow[m - 1], lam))
  const choose = (n, k) => {
    let r = 1
    for (let i = 0; i < k; i++) r = (r * (n - i)) / (i + 1)
    return r
  }
  for (let m = 2; m < TERMS; m++) {
    let rest = [0, 0]
    for (let i = 1; i < m; i++) rest = add(rest, mul(h[i], h[m - i]))
    // what lower powers of h give through A: b_i (λv + A v^(q+1))^i has v^m for m = i + kq
    for (let k = 1; m - k * q >= 1; k++) {
      const i = m - k * q
      if (k > i) continue
      let t = mul(h[i], pow[i - k])
      for (let x = 0; x < k; x++) t = mul(t, A)
      rest = sub(rest, [t[0] * choose(i, k), t[1] * choose(i, k)])
    }
    if (m === q + 1) A = rest
    else if ((m - 1) % q) h[m] = div(rest, sub(pow[m], lam))
  }
  // the other way: v = g(ζ), from h(g(ζ)) = ζ
  const g = Array.from({ length: TERMS }, () => [0, 0])
  g[1] = [1, 0]
  for (let m = 2; m < TERMS; m++) {
    let sum = [0, 0]
    let power = g
    for (let i = 2; i <= m; i++) {
      power = times(power, g)
      sum = add(sum, mul(h[i], power[m]))
    }
    g[m] = [-sum[0], -sum[1]]
  }
  const alpha = [lam[0] / 2, lam[1] / 2]
  const B = div(A, lam)
  // as far out as the two series and the short form of a step hold
  let R = 0
  for (let r = 0.32; r > 0.02 && !R; r *= 0.93) {
    let off = 0
    for (let i = 0; i < 48; i++) {
      const v = turn(i / 48).map((x) => x * r)
      const z = at(h, v)
      let vq = [1, 0]
      for (let x = 0; x < q; x++) vq = mul(vq, v)
      const next = mul(mul(lam, v), add([1, 0], mul(B, vq)))
      off = Math.max(off, abs(sub(at(h, next), add(mul(lam, z), mul(z, z)))) / r, abs(sub(at(g, z), v)) / r, 0.02 * q * abs(mul(B, vq)) * 100 * q * abs(mul(B, vq)))
    }
    // (with few arms a point is soon there anyway, so it can be the more exact)
    if (off < (q > 7 ? 5e-4 : 3e-5)) R = r
  }
  if (!R) return null
  const L = exact ? [0, 0] : (() => {
    let l = [1, 0]
    for (let i = 0; i < q; i++) l = mul(l, lam)
    return [Math.log(abs(l)), Math.atan2(l[1], l[0])]
  })()
  const step = [q * B[0], q * B[1]]
  // T: how large t = s/(qB) is at the rim, so about how many steps from there it still takes to leave
  return { p, q, alpha, lam, log: L, step, h, g, R, T: 1 / (abs(step) * R ** q), exact }
}

let last = {}
export function near(c) {
  const key = `${c}`
  if (last.key === key) return last.is
  last = { key, is: null }
  // the fixed point that is turned round: 1 − 4c = (1 − λ)², the root with |λ| near 1
  const d = [1 - 4 * c[0], -4 * c[1]]
  const m = Math.hypot(...d)
  const w = [Math.sqrt(Math.max(0, (m + d[0]) / 2)), Math.sign(d[1] || 1) * Math.sqrt(Math.max(0, (m - d[0]) / 2))]
  let lam = [1 - w[0], -w[1]]
  const size = abs(lam)
  if (Math.abs(size - 1) > 0.02) return null
  const t = (Math.atan2(lam[1], lam[0]) / (2 * Math.PI) + 1) % 1
  for (let q = 2; q <= MOST_ARMS - 2; q++) {
    const p = Math.round(t * q)
    if (p < 1 || p >= q || gcd(p, q) > 1) continue
    if (Math.hypot(t - p / q, (size - 1) / (2 * Math.PI)) * q * 2 * Math.PI > 0.02) continue
    // a c with all the digits a number has is meant to be the point itself
    const exact = abs(sub(c, rootOf(p, q))) < 4e-16
    if (exact) lam = turn(p / q)
    return (last.is = build(p, q, lam, exact))
  }
  return null
}

// does 0 leave? Then the set has no inside, only points on their own
export function isDust(c, most = 1e5) {
  let x = 0
  let y = 0
  for (let k = 0; k < most; k++) {
    const u = x * x - y * y + c[0]
    y = 2 * x * y + c[1]
    x = u
    if (x * x + y * y > 16) return true
  }
  return false
}

// One point of the Julia set, as the card does it (creep in gpu.js): the steps it took to leave, { touch: steps } if it
// stays and an arm passes within w of it, -1 if none does (-1.25: no steps left). w: half a pixel, then times the
// derivative: how far apart its points have come. No point that stays is further than 1 from the set, and between two
// of the q arms beside α none is further than π/q of its distance to α.
export function countOne(c, n, x, y, w, max) {
  let z = [x, y]
  let k = 0
  let touch = 0
  const arms = n && (n.exact || n.log[0] > 0) // (inside the heart α itself stays, and no arm gets there)
  const T = n ? n.T : 0
  for (let work = 0; work < max; work++) {
    if (n && Math.hypot(z[0] - n.alpha[0], z[1] - n.alpha[1]) < 0.9 * n.R) {
      const r = leap(n, sub(z, n.alpha), w, T)
      if (r.stays) return touch || r.touch ? { touch: touch || k + r.n } : -1
      z = add(n.alpha, r.zeta)
      w = r.w
      k += r.n
    }
    w *= 2 * abs(z)
    z = add(mul(z, z), c)
    k++
    const m = abs(z)
    if (m > 1e3) return k + 1 - Math.log(Math.log(m) / Math.log(1e3)) / Math.LN2
    const far = arms ? Math.hypot(z[0] - n.alpha[0], z[1] - n.alpha[1]) : 9
    if (!touch && w > (far < 3.6 * n?.R ? (Math.PI / n.q) * far : 1)) touch = k
  }
  return touch ? { touch } : -1.25
}
// The arms beside α: with t = 1/(q·B·v^q) and u = 1 + (Λ − 1)·t, q steps are u → u/Λ. So they are ln u = x·ln Λ, x > 0:
// straight lines when Λ is 1, else a spiral. part: half a pixel as a part of |t|. True: an arm passes within it.
export function armAt(n, t, part) {
  if (n.exact) return t[0] > 0 && part > Math.abs(t[1]) / abs(t)
  const [a, b] = n.log
  const off = mul(t, lessOne(n))
  const u = add([1, 0], off)
  const m = abs(u)
  const small = abs(off) < 0.02
  const l = small ? sub(off, mul(mul(off, off), sub([0.5, 0], [off[0] / 3, off[1] / 3]))) : [Math.log(m), Math.atan2(u[1], u[0])]
  if (l[0] * a + l[1] * b * (small ? 1 : 0) <= 0) return false
  const L = Math.hypot(a, b)
  const turns = small ? 0 : Math.round(((b * l[0]) / a - l[1]) / (2 * Math.PI))
  return (part * abs(off)) / m > Math.abs(a * (l[1] + 2 * Math.PI * turns) - b * l[0]) / L
}
export function leap(n, zeta, w, T) {
  const v0 = at(n.g, zeta)
  const dg = 1 / abs(at(n.h.map((x, i) => [x[0] * i, x[1] * i]).slice(1).concat([[0, 0]]), v0))
  let vq = [1, 0]
  for (let i = 0; i < n.q; i++) vq = mul(vq, v0)
  let t = div([1, 0], mul(vq, n.step))
  // the pixel beside α, as a part of the turn round it (over the q-th part of one: α itself is in it)
  const part = (n.q * w * dg) / abs(v0)
  if (part > Math.PI && (n.exact || n.log[0] > 0)) return { stays: true, touch: true, n: 0 }
  if (armAt(n, t, part)) return { stays: true, touch: true, n: Math.max(1, abs(t)) }
  let wide = abs(t) * Math.min(part, n.exact ? part : 0.5)
  let v = v0
  let k = 0
  const out = () => {
    const slope = abs(at(n.h.map((x, i) => [x[0] * i, x[1] * i]).slice(1).concat([[0, 0]]), v))
    return { n: k, zeta: at(n.h, v), w: ((wide * abs(v)) / (n.q * abs(t))) * slope }
  }
  const on = (next, steps) => {
    const r = div(t, next)
    const a = Math.atan2(r[1], r[0]) / n.q
    const m = abs(r) ** (1 / n.q)
    v = mul(mul(v, [m * Math.cos(a), m * Math.sin(a)]), turn(((n.p * steps) % n.q) / n.q))
    t = next
    k += steps
  }
  if (n.exact) {
    if (t[0] <= 0 || Math.abs(t[1]) >= T) return { stays: true, touch: false, n: 0 }
    const steps = Math.ceil(t[0] - Math.sqrt(T * T - t[1] * t[1]))
    if (steps > 0) on([t[0] - steps, t[1]], steps)
    return out()
  }
  const big = lessOne(n)
  const back = div([1, 0], big)
  // While u = 1 + (Λ − 1)·t is large it only turns and shrinks (or grows, and never comes back): as many steps at once
  // as there are until the 1 counts, or t is near the rim. Below, shorter leaps, so that the root is followed
  const u = add([1, 0], mul(t, big))
  const low = 1.2 * Math.max(6, T * abs(big))
  if (abs(u) > low) {
    if (n.log[0] <= 0) return { stays: true, touch: false, n: 0 }
    const steps = Math.floor(Math.log(abs(u) / low) / n.log[0])
    const e = Math.exp(-steps * n.log[0])
    const a = -steps * n.log[1]
    const to = mul(u, [e * Math.cos(a), e * Math.sin(a)])
    const by = add([-steps * n.log[0], a], sub(ln(sub([1, 0], div([1, 0], to))), ln(sub([1, 0], div([1, 0], u)))))
    const m = Math.exp(-by[0] / n.q)
    v = mul(mul(v, [m * Math.cos(-by[1] / n.q), m * Math.sin(-by[1] / n.q)]), turn(((n.p * steps) % n.q) / n.q))
    t = div(sub(to, [1, 0]), big)
    wide *= e
    k += steps
  }
  for (let i = 0; i < 80; i++) {
    if (wide > abs(t) + 2 * T) return { stays: true, touch: true, n: k }
    if (abs(t) < T) return out()
    const move = abs(add([1, 0], mul(t, big)))
    // (settled into the cycle of q points beside α)
    if (move < 0.02 && n.log[0] > 0) break
    const steps = Math.max(1, Math.floor((0.4 * abs(t)) / move))
    if (steps > 1e9 && move * 1e9 < 0.4 * abs(t)) break
    const e = Math.exp(-steps * n.log[0])
    const a = -steps * n.log[1]
    const f = [-(Math.expm1(-steps * n.log[0]) * Math.cos(a) - 2 * Math.sin(a / 2) ** 2), -e * Math.sin(a)]
    // (Λ^(−steps) is e^(−steps·ln Λ); the turn of v by λ^steps is the turn by p/q and what s turned)
    on(sub(t, mul(f, add(t, back))), steps)
    wide *= e
  }
  return { stays: true, touch: false, n: k }
}

// ---- far in
// The picture is so small that everything up to the first visit near α is one linear map: a point o of it (in halves of
// the height) comes to ζ = a + b·o. From long numbers, so it holds at any depth.
const ln = (a) => [Math.log(abs(a)), Math.atan2(a[1], a[0])]
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI))
const slope = (s, v) => at(s.map((x, i) => [x[0] * i, x[1] * i]).slice(1), v)
const prod = (a, b, bits) => [(a[0] * b[0] - a[1] * b[1]) >> bits, (a[0] * b[1] + a[1] * b[0]) >> bits]
let kept = {}
function alphaOf(n, c, bits) {
  const key = `${c} ${bits}`
  if (kept.key === key) return kept.at
  // s = √(1 − 4c) = 1 − 2α, by Newton from the plain number
  const B = BigInt(bits)
  const one = 1n << B
  const d = [one - 4n * c[0], -4n * c[1]]
  let s = [toFix(1 - 2 * n.alpha[0], bits), toFix(-2 * n.alpha[1], bits)]
  for (let i = 40; i < 2 * bits; i *= 2) {
    const m = (s[0] * s[0] + s[1] * s[1]) >> B
    const q = prod(d, [s[0], -s[1]], B)
    s = [(s[0] + (q[0] << B) / m) >> 1n, (s[1] + (q[1] << B) / m) >> 1n]
  }
  kept = { key, at: [(one - s[0]) >> 1n, -s[1] >> 1n] }
  return kept.at
}
const DIRECT = 1e-3 // a picture smaller than this against its distance from α gets the distance to the arms worked out here
export function farView(n, c, place, r, most = 1200) {
  if (!n) return null
  const bits = Math.min(POS, 64 * Math.ceil((100 - Math.log2(r)) / 64))
  const B = BigInt(bits)
  const cl = c.map((v) => refit(v, POS, bits))
  const alpha = alphaOf(n, cl, bits)
  let z = place.map((v) => refit(v, POS, bits))
  let D = [1, 0]
  let found = null
  const lnStep = ln(n.step)
  const lnT = Math.log(n.T)
  for (let k = 0; k < most && abs(D) * r < 1e-4; k++) {
    const a = [fromFix(z[0] - alpha[0], bits), fromFix(z[1] - alpha[1], bits)]
    if (abs(a) < 0.9 * n.R) {
      // (the middle of the picture may be α itself)
      const v = at(n.g, a)
      const l = abs(v) ? ln(v) : [-Infinity, 0]
      const lt = [-n.q * l[0] - lnStep[0], wrap(-n.q * l[1] - lnStep[1])]
      if (lt[0] > lnT + 0.5) {
        found = { k, a, b: [D[0] * r, D[1] * r], v, lt }
        break
      }
    }
    const zd = [fromFix(z[0], bits), fromFix(z[1], bits)]
    if (abs(zd) > 4) return null
    D = mul(D, [2 * zd[0], 2 * zd[1]])
    const zz = prod(z, z, B)
    z = [zz[0] + cl[0], zz[1] + cl[1]]
  }
  if (!found) return null
  const { k, a, b, v, lt } = found
  if (abs(b) > DIRECT * abs(a)) {
    const S = Math.max(abs(a), abs(b))
    return { way: 1, k, a: [a[0] / S, a[1] / S], b: [b[0] / S, b[1] / S], size: Math.log(S) }
  }
  // the way to the nearest arm in the middle, and what a step in the picture changes of it
  const turnBy = mul(div(mul(a, slope(n.g, a)), v), [-n.q, 0])
  const beta = div(b, a)
  const out = (off, g, lim) => ({ way: 2, k, a: [off, lim], b: beta, slope: g, size: lt[0] })
  const L = Math.hypot(...n.log)
  const lim = Math.min(1e9, 2 * Math.exp(lnT - lt[0]))
  if (n.exact) return out(lt[1], turnBy, lim)
  const less = lessOne(n)
  const lo = add(lt, ln(less))
  if (lo[0] < Math.log(1e-3)) {
    const m = Math.exp(lo[0])
    return out(wrap(lt[1] - (m * Math.sin(lo[1])) / 2 + n.log[1] / 2), turnBy, 1e9)
  }
  let lu = lo
  let g = turnBy
  if (lo[0] < 36) {
    const w = [Math.exp(lo[0]) * Math.cos(lo[1]), Math.exp(lo[0]) * Math.sin(lo[1])]
    const u = add([1, 0], w)
    lu = ln(u)
    g = mul(g, div(w, u))
  }
  const dir = [n.log[0] / L, n.log[1] / L]
  let y = dir[0] * lu[1] - dir[1] * lu[0]
  let x = dir[0] * lu[0] + dir[1] * lu[1]
  const m = -Math.round(y / (2 * Math.PI * dir[0]))
  y += dir[0] * 2 * Math.PI * m
  x += dir[1] * 2 * Math.PI * m
  // (across the arms is what counts: the picture is turned so that it is the second part)
  return out(x > 0 ? y : 1e6, mul(g, [dir[0], -dir[1]]), n.T * L < 0.5 ? 2 * n.T * L : 1e9)
}
// Λ − 1
export const lessOne = ({ log: [a, b] }) => [Math.expm1(a) * Math.cos(b) - 2 * Math.sin(b / 2) ** 2, Math.exp(a) * Math.sin(b)]
