// Statistics: the numbers that describe a column, its classes, the distributions, and what is known of a mean, a share or
// a line from a sample. No DOM: shared by the page, the Worker and the grader. The spreadsheet's functions (public/sheet.js)
// are made of these.
//
// Two standard deviations: sd divides by n (all there is, σ), s by n − 1 (a sample). Whoever shows one says which.
// Quartiles are the medians of the lower and the upper half, as in TI-Nspire and GeoGebra; quantile() goes between the
// values, as Excel's PERCENTILE.

const add = (a) => a.reduce((x, y) => x + y, 0)
const up = (a) => [...a].sort((x, y) => x - y)

// ---------------------------------------------------------------- one column. fs: how many times each value comes
export function summary(xs, fs = null) {
  const rows = xs.map((x, i) => [x, fs ? fs[i] : 1]).filter(([x, f]) => Number.isFinite(x) && f > 0).sort((a, b) => a[0] - b[0])
  const n = add(rows.map((r) => r[1]))
  if (!n) return null
  const mean = add(rows.map(([x, f]) => (x * f) / n))
  const ss = add(rows.map(([x, f]) => f * (x - mean) ** 2))
  const whole = rows.every((r) => Number.isInteger(r[1]))
  // the k-th value in order, from 0
  const ends = []
  rows.reduce((t, r) => (ends.push(t + r[1]), t + r[1]), 0)
  const nth = (k) => rows[ends.findIndex((e) => e > k)][0]
  const mid = (from, count) => (nth(from + Math.floor((count - 1) / 2)) + nth(from + Math.floor(count / 2))) / 2
  const half = Math.floor(n / 2)
  const many = new Map()
  for (const [x, f] of rows) many.set(x, (many.get(x) || 0) + f)
  const most = Math.max(...many.values())
  const modes = [...many].filter(([, f]) => f === most).map(([x]) => x)
  const s = whole && n > 1 ? Math.sqrt(ss / (n - 1)) : NaN
  return {
    n, mean, sum: mean * n, sd: Math.sqrt(ss / n), s, se: s / Math.sqrt(n),
    min: rows[0][0], max: rows.at(-1)[0], range: rows.at(-1)[0] - rows[0][0],
    median: whole ? mid(0, n) : NaN, q1: whole ? (n > 1 ? mid(0, half) : rows[0][0]) : NaN, q3: whole ? (n > 1 ? mid(n - half, half) : rows[0][0]) : NaN,
    modes: modes.length === many.size && many.size > 1 ? [] : modes, // all alike: there is none
    counts: [...many],
  }
}
export function quantile(xs, p) {
  if (!xs.length || !(p >= 0 && p <= 1)) return NaN
  const s = up(xs)
  const at = (s.length - 1) * p
  const i = Math.floor(at)
  return i + 1 < s.length ? s[i] + (at - i) * (s[i + 1] - s[i]) : s[i]
}
export const farOut = (s) => [s.q1 - 1.5 * (s.q3 - s.q1), s.q3 + 1.5 * (s.q3 - s.q1)] // beyond these a value stands apart

// Classes of one width: [from, to[, the last one with its end. width and start: set by hand, else a round width.
export const MAX_CLASSES = 40
export function classes(xs, { fs = null, width = 0, start = null } = {}) {
  const s = summary(xs, fs)
  if (!s) return null
  let w = width
  if (!(w > 0)) {
    const raw = (s.range || Math.abs(s.min) || 1) / Math.max(4, Math.min(12, Math.ceil(Math.sqrt(s.n))))
    const p = 10 ** Math.floor(Math.log10(raw))
    w = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw * 0.999)
  }
  const r = (v) => Number(v.toPrecision(12))
  const from = Number.isFinite(start) && start !== null && start <= s.min ? start : r(Math.floor(s.min / w + 1e-9) * w)
  const count = Math.max(1, Math.floor((s.max - from) / w + 1e-9) + 1)
  if (count > MAX_CLASSES) return null
  const list = Array.from({ length: count }, (_, i) => ({ from: r(from + i * w), to: r(from + (i + 1) * w), n: 0 }))
  for (const [x, f] of s.counts) list[Math.min(count - 1, Math.max(0, Math.floor((x - from) / w + 1e-9)))].n += f
  let t = 0
  for (const c of list) (t += c.n), (c.upto = t), (c.share = c.n / s.n)
  return { width: r(w), list, n: s.n }
}

// ---------------------------------------------------------------- the functions behind the distributions
const LG = [676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
export function lnGamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x)
  const y = x - 1
  const t = y + 7.5
  return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(LG.reduce((a, c, i) => a + c / (y + i + 1), 0.99999999999980993))
}
// the share of the gamma function below x: [below, above], each worked out where it is small
function gammaParts(a, x) {
  if (x <= 0) return [0, 1]
  const front = Math.exp(a * Math.log(x) - x - lnGamma(a))
  if (x < a + 1) {
    let t = 1 / a
    let sum = t
    for (let n = 1; n < 10000 && Math.abs(t) > 1e-17 * sum; n++) sum += t *= x / (a + n)
    return [front * sum, 1 - front * sum]
  }
  let b = x + 1 - a
  let c = 1e300
  let d = 1 / b
  let h = d
  for (let i = 1; i < 10000; i++) {
    const an = -i * (i - a)
    b += 2
    d = 1 / (an * d + b || 1e-300)
    c = b + an / c || 1e-300
    h *= d * c
    if (Math.abs(d * c - 1) < 1e-16) break
  }
  return [1 - front * h, front * h]
}
// the share of the beta function below x
function betaShare(a, b, x) {
  if (x <= 0) return 0
  if (x >= 1) return 1
  if (x > (a + 1) / (a + b + 2)) return 1 - betaShare(b, a, 1 - x)
  const front = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log1p(-x)) / a
  let c = 1
  let d = 1 / (1 - ((a + b) * x) / (a + 1) || 1e-300)
  let h = d
  for (let m = 1; m < 10000; m++) {
    const step = (n) => {
      d = 1 / (1 + n * d || 1e-300)
      c = 1 + n / c || 1e-300
      h *= d * c
    }
    step((m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)))
    step((-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1)))
    if (Math.abs(d * c - 1) < 1e-16) break
  }
  return front * h
}
export const choose = (n, k) => {
  if (![n, k].every(Number.isInteger) || n < 0 || k < 0) return NaN
  if (k > n) return 0
  let v = 1
  for (let i = 1, m = Math.min(k, n - k); i <= m && Number.isFinite(v); i++) v = (v * (n - m + i)) / i
  return v < 2 ** 53 ? Math.round(v) : v
}
export const arrange = (n, k) => {
  if (![n, k].every(Number.isInteger) || n < 0 || k < 0) return NaN
  if (k > n) return 0
  let v = 1
  for (let i = 0; i < k && Number.isFinite(v); i++) v *= n - i
  return v
}

// where a rising function reaches p, by halving
function reach(p, f, lo, hi) {
  for (let i = 0; i < 200 && f(lo) > p; i++) lo = lo > 0 ? lo / 2 : lo * 2 - 1
  for (let i = 0; i < 200 && f(hi) < p; i++) hi = hi * 2 + 1
  for (let i = 0; i < 200; i++) {
    const m = (lo + hi) / 2
    if (m === lo || m === hi) break
    f(m) < p ? (lo = m) : (hi = m)
  }
  return (lo + hi) / 2
}
const open = (p) => p > 0 && p < 1

// ---------------------------------------------------------------- the distributions
// { at(x): the height or the probability of x, below(x): P(X ≤ x), inv(p), mean, sd, whole: 1 when X counts something }
const ERF2 = (z) => gammaParts(0.5, (z * z) / 2) // [P(|Z| < z), P(|Z| > z)]
const below1 = (z) => (z < 0 ? ERF2(z)[1] / 2 : 0.5 + ERF2(z)[0] / 2)
export const normal = (m = 0, s = 1) => s > 0 && Number.isFinite(m) && Number.isFinite(s) ? {
  k: 'normal', mean: m, sd: s,
  at: (x) => Math.exp(-(((x - m) / s) ** 2) / 2) / (s * Math.sqrt(2 * Math.PI)),
  below: (x) => below1((x - m) / s),
  above: (x) => below1((m - x) / s),
  inv: (p) => (!open(p) ? NaN : p === 0.5 ? m : m + s * (p < 0.5 ? reach(p, below1, -40, 0) : -reach(1 - p, below1, -40, 0))),
} : null
// a distribution of counts from its probabilities
const counted = (k, mean, sd, at, below, from, to) => ({
  k, mean, sd, whole: 1, from, to, below,
  at: (x) => (Number.isInteger(x) && x >= from && x <= to ? at(x) : 0),
  inv(p) {
    if (!open(p)) return p === 1 && Number.isFinite(to) ? to : NaN
    let [lo, hi] = [from - 1, from + 1]
    while (hi < to && below(hi) < p) [lo, hi] = [hi, from + (hi - from) * 2]
    while (hi - lo > 1) {
      const m = Math.floor((lo + hi) / 2)
      below(m) < p * (1 - 1e-14) ? (lo = m) : (hi = m)
    }
    return Math.min(hi, to)
  },
})
export const MAX_N = 1e6 // a formula is worked out on the server too, and may not hold it up
export const binomial = (n, p) => Number.isInteger(n) && n >= 0 && n <= MAX_N && p >= 0 && p <= 1
  ? counted('binomial', n * p, Math.sqrt(n * p * (1 - p)),
    (x) => (p === 0 || p === 1 ? Number(x === n * p) : n <= 60 ? choose(n, x) * p ** x * (1 - p) ** (n - x) : Math.exp(lnGamma(n + 1) - lnGamma(x + 1) - lnGamma(n - x + 1) + x * Math.log(p) + (n - x) * Math.log1p(-p))),
    (x) => (x < 0 ? 0 : x >= n ? 1 : betaShare(n - Math.floor(x), Math.floor(x) + 1, 1 - p)), 0, n) : null
export const poisson = (m) => m > 0 && m <= MAX_N
  ? counted('poisson', m, Math.sqrt(m), (x) => Math.exp(x * Math.log(m) - m - lnGamma(x + 1)), (x) => (x < 0 ? 0 : gammaParts(Math.floor(x) + 1, m)[1]), 0, Infinity) : null
export const student = (v) => v > 0 && v <= MAX_N ? {
  k: 't', mean: v > 1 ? 0 : NaN, sd: v > 2 ? Math.sqrt(v / (v - 2)) : NaN,
  at: (x) => Math.exp(lnGamma((v + 1) / 2) - lnGamma(v / 2) - ((v + 1) / 2) * Math.log1p((x * x) / v)) / Math.sqrt(v * Math.PI),
  below(x) {
    const tail = betaShare(v / 2, 0.5, v / (v + x * x)) / 2
    return x < 0 ? tail : 1 - tail
  },
  above(x) {
    return this.below(-x)
  },
  inv(p) {
    return !open(p) ? NaN : p === 0.5 ? 0 : p < 0.5 ? reach(p, this.below, -10, 0) : -reach(1 - p, this.below, -10, 0)
  },
} : null
export const chi2 = (v) => v > 0 && v <= MAX_N ? {
  k: 'chi2', mean: v, sd: Math.sqrt(2 * v),
  at: (x) => (x < 0 ? 0 : x === 0 ? (v < 2 ? Infinity : v === 2 ? 0.5 : 0) : Math.exp((v / 2 - 1) * Math.log(x) - x / 2 - (v / 2) * Math.LN2 - lnGamma(v / 2))),
  below: (x) => gammaParts(v / 2, x / 2)[0],
  above: (x) => gammaParts(v / 2, x / 2)[1],
  inv(p) {
    return open(p) ? reach(p, this.below, 0, v) : NaN
  },
} : null
export const exponential = (l) => l > 0 ? {
  k: 'exponential', mean: 1 / l, sd: 1 / l, at: (x) => (x < 0 ? 0 : l * Math.exp(-l * x)), below: (x) => (x < 0 ? 0 : -Math.expm1(-l * x)), inv: (p) => (open(p) ? -Math.log1p(-p) / l : NaN),
} : null
// the rarer ones. mean and sd are NaN where there are none
const smooth = (k, mean, sd, at, below, start, more = {}) => ({ k, mean, sd, at, below, inv: (p) => (open(p) ? reach(p, below, start, start + sd || 1) : NaN), ...more })
const small = (...a) => a.every((v) => v > 0 && v <= MAX_N)
const uniform = (a, b) => b > a ? { k: 'uniform', mean: (a + b) / 2, sd: (b - a) / Math.sqrt(12), at: (x) => (x < a || x > b ? 0 : 1 / (b - a)), below: (x) => Math.max(0, Math.min(1, (x - a) / (b - a))), inv: (p) => (open(p) ? a + p * (b - a) : NaN) } : null
const beta = (a, b) => small(a, b)
  ? smooth('beta', a / (a + b), Math.sqrt((a * b) / (a + b + 1)) / (a + b), (x) => (x < 0 || x > 1 ? 0 : x === 0 ? (a < 1 ? Infinity : a === 1 ? b : 0) : x === 1 ? (b < 1 ? Infinity : b === 1 ? a : 0) : Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + (a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x))), (x) => betaShare(a, b, x), 0, { inv: (p) => (open(p) ? reach(p, (x) => betaShare(a, b, x), 0, 1) : NaN) }) : null
const gamma = (a, b) => small(a, b) // shape and scale
  ? smooth('gamma', a * b, Math.sqrt(a) * b, (x) => (x < 0 ? 0 : x === 0 ? (a < 1 ? Infinity : a === 1 ? 1 / b : 0) : Math.exp((a - 1) * Math.log(x / b) - x / b - lnGamma(a)) / b), (x) => gammaParts(a, x / b)[0], 0, { above: (x) => gammaParts(a, x / b)[1] }) : null
const fisher = (a, b) => small(a, b)
  ? smooth('f', b > 2 ? b / (b - 2) : NaN, b > 4 ? Math.sqrt((2 * b * b * (a + b - 2)) / (a * (b - 2) ** 2 * (b - 4))) : NaN, (x) => (x < 0 ? 0 : x === 0 ? (a < 2 ? Infinity : a === 2 ? 1 : 0) : Math.exp(lnGamma((a + b) / 2) - lnGamma(a / 2) - lnGamma(b / 2) + (a / 2) * Math.log(a / b) + (a / 2 - 1) * Math.log(x) - ((a + b) / 2) * Math.log1p((a * x) / b))), (x) => (x <= 0 ? 0 : betaShare(a / 2, b / 2, (a * x) / (a * x + b))), 0, { above: (x) => (x <= 0 ? 1 : betaShare(b / 2, a / 2, b / (a * x + b))) }) : null
const weibull = (a, b) => small(a, b) && a >= 0.05
  ? smooth('weibull', b * Math.exp(lnGamma(1 + 1 / a)), b * Math.sqrt(Math.max(0, Math.exp(lnGamma(1 + 2 / a)) - Math.exp(2 * lnGamma(1 + 1 / a)))), (x) => (x < 0 ? 0 : x === 0 ? (a < 1 ? Infinity : a === 1 ? 1 / b : 0) : (a / b) * (x / b) ** (a - 1) * Math.exp(-((x / b) ** a))), (x) => (x <= 0 ? 0 : -Math.expm1(-((x / b) ** a))), 0, { above: (x) => (x <= 0 ? 1 : Math.exp(-((x / b) ** a))), inv: (p) => (open(p) ? b * (-Math.log1p(-p)) ** (1 / a) : NaN) }) : null
const lognormal = (m, s) => s > 0 && s <= 20 && Math.abs(m) <= 100
  ? smooth('lognormal', Math.exp(m + (s * s) / 2), Math.exp(m + (s * s) / 2) * Math.sqrt(Math.expm1(s * s)), (x) => (x <= 0 ? 0 : normal(m, s).at(Math.log(x)) / x), (x) => (x <= 0 ? 0 : normal(m, s).below(Math.log(x))), 0, { above: (x) => (x <= 0 ? 1 : normal(m, s).above(Math.log(x))), inv: (p) => Math.exp(normal(m, s).inv(p)) }) : null
const logistic = (m, s) => s > 0
  ? smooth('logistic', m, (s * Math.PI) / Math.sqrt(3), (x) => 1 / (4 * s * Math.cosh(Math.min(700, Math.abs(x - m) / (2 * s))) ** 2), (x) => 1 / (1 + Math.exp((m - x) / s)), m, { above: (x) => 1 / (1 + Math.exp((x - m) / s)), inv: (p) => (open(p) ? m + s * Math.log(p / (1 - p)) : NaN) }) : null
const cauchy = (m, s) => s > 0
  ? { k: 'cauchy', mean: NaN, sd: NaN, at: (x) => 1 / (Math.PI * s * (1 + ((x - m) / s) ** 2)), below: (x) => 0.5 + Math.atan((x - m) / s) / Math.PI, above: (x) => 0.5 - Math.atan((x - m) / s) / Math.PI, inv: (p) => (open(p) ? m + s * Math.tan(Math.PI * (p - 0.5)) : NaN) } : null
// how many failures come before the r-th success
const pascal = (r, p) => Number.isInteger(r) && r >= 1 && r <= 1e4 && p > 0.001 && p <= 1
  ? counted('pascal', (r * (1 - p)) / p, Math.sqrt(r * (1 - p)) / p, (x) => (p === 1 ? Number(x === 0) : Math.exp(lnGamma(x + r) - lnGamma(r) - lnGamma(x + 1) + r * Math.log(p) + x * Math.log1p(-p))), (x) => (x < 0 ? 0 : betaShare(r, Math.floor(x) + 1, p)), 0, Infinity) : null
// n taken out of N, of which K are of the kind that is counted
const hyper = (N, K, n) => {
  if (![N, K, n].every(Number.isInteger) || N < 1 || N > 1e5 || K < 0 || K > N || n < 0 || n > N) return null
  const lc = (a, b) => lnGamma(a + 1) - lnGamma(b + 1) - lnGamma(a - b + 1)
  const [from, to] = [Math.max(0, n + K - N), Math.min(n, K)]
  const at = (x) => Math.exp(lc(K, x) + lc(N - K, n - x) - lc(N, n))
  // summed on the side where it is small, until nothing is added: all of it would be 50 000 terms for each value
  const middle = (n * K) / N
  const tail = (k, way) => {
    let sum = 0
    for (; k >= from && k <= to; k += way) {
      const p = at(k)
      sum += p
      if (p <= 1e-18 * sum) break
    }
    return sum
  }
  const below = (v) => {
    const x = Math.floor(v)
    return x < from ? 0 : x >= to ? 1 : x < middle ? Math.min(1, tail(x, -1)) : Math.max(0, 1 - tail(x + 1, 1))
  }
  return counted('hyper', (n * K) / N, N > 1 ? Math.sqrt((n * K * (N - K) * (N - n)) / (N * N * (N - 1))) : 0, at, below, from, to)
}
// every distribution by its short name: how it is made and [the letter, what it begins with] of its numbers
export const DISTS = {
  normal: { make: normal, p: [['μ', 0], ['σ', 1]] },
  binomial: { make: binomial, p: [['n', 10], ['p', 0.5]] },
  poisson: { make: poisson, p: [['λ', 4]] },
  t: { make: student, p: [['df', 10]] },
  uniform: { tex: 'Uniform', make: uniform, p: [['a', 0], ['b', 1]] },
  exponential: { tex: 'Exp', make: exponential, p: [['λ', 1]] },
  chi2: { make: chi2, p: [['df', 5]] },
  f: { make: fisher, p: [['df₁', 5], ['df₂', 10]] },
  gamma: { tex: 'Gamma', make: gamma, p: [['α', 2], ['β', 1]] },
  beta: { tex: 'Beta', make: beta, p: [['α', 2], ['β', 3]] },
  weibull: { tex: 'Weibull', make: weibull, p: [['k', 2], ['λ', 1]] },
  lognormal: { tex: 'Lognormal', make: lognormal, p: [['μ', 0], ['σ', 0.5]] },
  logistic: { tex: 'Logistic', make: logistic, p: [['μ', 0], ['s', 1]] },
  cauchy: { tex: 'Cauchy', make: cauchy, p: [['m', 0], ['s', 1]] },
  pascal: { tex: 'Pascal', make: pascal, p: [['r', 3], ['p', 0.5]] },
  hyper: { tex: 'Hyp', make: hyper, p: [['N', 50], ['K', 20], ['n', 10]] },
}
export const distBy = (d, p) => (Object.hasOwn(DISTS, d) && p?.length === DISTS[d].p.length && p.every(Number.isFinite) ? DISTS[d].make(...p) : null)

// P(a ≤ X ≤ b); an end that is not there is ±∞. Far to the right it is taken from above, or a small share is lost.
export function between(d, a = -Infinity, b = Infinity) {
  if (!d || a > b) return 0
  if (d.above && a > -Infinity && d.below(a) > 0.5) return Math.max(0, d.above(a) - (b === Infinity ? 0 : d.above(b)))
  const low = a === -Infinity ? 0 : d.whole ? d.below(Math.ceil(a) - 1) : d.below(a)
  return Math.max(0, (b === Infinity ? 1 : d.below(b)) - low)
}
// P(X ≤ a or X ≥ b)
export const outside = (d, a, b) => (a >= b ? 1 : Math.min(1, between(d, -Infinity, a) + between(d, b, Infinity)))

// ---------------------------------------------------------------- what a sample says
// half the width of the interval round a mean: the critical value (from t when the deviation is the sample's) times s/√n
export const margin = (level, s, n, t = false) => (open(level) && s > 0 && n > (t ? 1 : 0) ? ((t ? student(n - 1) : normal()).inv((1 + level) / 2) * s) / Math.sqrt(n) : NaN)
export const marginShare = (level, share, n) => (open(level) && share >= 0 && share <= 1 && n > 0 ? normal().inv((1 + level) / 2) * Math.sqrt((share * (1 - share)) / n) : NaN)
// the probability of a difference at least this large, when there is none. kind: 1 pairs, 2 alike, 3 of any deviation
export function tTest(a, b, tails = 2, kind = 3) {
  let [t, v] = [NaN, NaN]
  if (kind === 1) {
    if (a.length !== b.length) return NaN
    const d = summary(a.map((x, i) => x - b[i]))
    if (d) [t, v] = [d.mean / d.se, d.n - 1]
  } else {
    const [x, y] = [summary(a), summary(b)]
    if (!x || !y) return NaN
    if (kind === 2) {
      v = x.n + y.n - 2
      t = (x.mean - y.mean) / Math.sqrt((((x.n - 1) * x.s ** 2 + (y.n - 1) * y.s ** 2) / v) * (1 / x.n + 1 / y.n))
    } else {
      const [p, q] = [x.se ** 2, y.se ** 2]
      t = (x.mean - y.mean) / Math.sqrt(p + q)
      v = (p + q) ** 2 / (p ** 2 / (x.n - 1) + q ** 2 / (y.n - 1))
    }
  }
  return Number.isFinite(t) && v > 0 ? student(v).below(-Math.abs(t)) * (tails === 1 ? 1 : 2) : NaN
}

// ---------------------------------------------------------------- two columns: [x, y] pairs
export function together(pts) {
  const n = pts.length
  if (n < 2) return null
  const [mx, my] = [0, 1].map((i) => add(pts.map((p) => p[i])) / n)
  const part = (f) => add(pts.map(f))
  const [xx, yy, xy] = [part((p) => (p[0] - mx) ** 2), part((p) => (p[1] - my) ** 2), part((p) => (p[0] - mx) * (p[1] - my))]
  return { n, mx, my, xx, yy, xy, r: xx && yy ? Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy))) : NaN, cov: xy / n, covS: n > 1 ? xy / (n - 1) : NaN }
}
// y = a + bx with how far the points are from it (s) and how sure its slope and its intercept are. y(x): any other fit has
// only its residuals.
export function lineError(pts) {
  const c = together(pts)
  if (!c || !c.xx) return null
  const b = c.xy / c.xx
  const a = c.my - b * c.mx
  const left = pts.map(([x, y]) => y - (c.my + b * (x - c.mx)))
  const s = c.n > 2 ? Math.sqrt(add(left.map((e) => e * e)) / (c.n - 2)) : NaN
  return { a, b, s, seB: s / Math.sqrt(c.xx), seA: s * Math.sqrt(1 / c.n + c.mx ** 2 / c.xx), left }
}
