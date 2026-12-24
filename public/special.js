// The functions of the visualizers' Advanced mode that no calculator key gives: ζ, Γ, ℘, Lambert's W and erf, for
// complex numbers. Each takes the real and imaginary part and leaves its value in `out` ([re, im]), so that a whole
// picture is worked out without making an object per point. Pure numbers, no DOM (public/cplx.js calls them).
// test/special.test.mjs checks them against values worked out with 30 digits.

export const out = [0, 0]
const set = (re, im) => {
  out[0] = re
  out[1] = im
}

// ---------------------------------------------------------------- Γ
// Lanczos' formula (g = 7, nine terms), and Γ(z) Γ(1 − z) = π / sin πz on the left of 1/2
const LZ = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
const HALF_LN_2PI = 0.9189385332046727
// ln Γ(z) for Re z ≥ 1/2, up to a whole number of turns
function lnGammaRight(x, y) {
  x -= 1
  let ar = LZ[0], ai = 0
  for (let k = 1; k < 9; k++) {
    const u = x + k, d = u * u + y * y
    ar += (LZ[k] * u) / d
    ai -= (LZ[k] * y) / d
  }
  const tr = x + 7.5
  const lr = 0.5 * Math.log(tr * tr + y * y), li = Math.atan2(y, tr)
  const u = x + 0.5
  set(HALF_LN_2PI + u * lr - y * li - tr + 0.5 * Math.log(ar * ar + ai * ai), u * li + y * lr - y + Math.atan2(ai, ar))
}
// ln sin(πz), up to a whole number of turns: the sine itself grows past what a number can hold far from the axis
function lnSinPi(x, y) {
  x -= 2 * Math.round(x / 2)
  const a = Math.PI * x, b = Math.PI * y
  if (Math.abs(b) > 20) return set(Math.abs(b) - Math.LN2, b > 0 ? Math.PI / 2 - a : a - Math.PI / 2)
  const re = Math.sin(a) * Math.cosh(b), im = Math.cos(a) * Math.sinh(b)
  set(0.5 * Math.log(re * re + im * im), Math.atan2(im, re))
}
const expOut = () => {
  const s = Math.exp(out[0]), a = out[1]
  set(s * Math.cos(a), s * Math.sin(a))
}
export function gamma(x, y) {
  if (y === 0 && x <= 0 && Number.isInteger(x)) return set(Infinity, 0)
  if (y === 0 && x > 0 && x < 24 && Number.isInteger(x)) {
    let f = 1
    for (let k = 2; k < x; k++) f *= k
    return set(f, 0)
  }
  if (x >= 0.5) {
    lnGammaRight(x, y)
    return expOut()
  }
  lnSinPi(x, y)
  const sr = out[0], si = out[1]
  lnGammaRight(1 - x, -y)
  set(1.1447298858494002 - sr - out[0], -si - out[1])
  expOut()
}

// ---------------------------------------------------------------- ζ
// Euler and Maclaurin: the first N terms of 1/1^s + 1/2^s + …, and the rest as an integral with corrections. The
// same expression holds left of Re s = 1, where the sum itself no longer converges: that is the continuation. Far
// to the left the functional equation carries ζ(1 − s) over.
const LN = Float64Array.from({ length: 700 }, (_, n) => Math.log(n || 1))
// the smallest prime in n: only the powers of primes are worked out, 1/6^s is 1/2^s · 1/3^s
const PRIME = Int32Array.from({ length: 700 }, (_, n) => {
  for (let p = 2; p * p <= n; p++) if (n % p === 0) return p
  return n
})
const NR = new Float64Array(700).fill(1), NI = new Float64Array(700)
// B_2j / (2j)!
const BF = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600, 1 / 47900160, -691 / 1307674368000, 1 / 74724249600, -3617 / 10670622842880000]
export const ZETA_TOP = 500 // higher up the terms needed are too many for a picture
export function zeta(x, y) {
  if (!(Math.abs(y) <= ZETA_TOP)) return set(NaN, NaN)
  if (x === 1 && y === 0) return set(Infinity, 0)
  if (x > 60) return set(1, 0)
  if (x < -1) {
    // ζ(s) = 2^s π^(s−1) sin(πs/2) Γ(1 − s) ζ(1 − s)
    if (y === 0 && x % 2 === 0) return set(0, 0)
    zeta(1 - x, -y)
    const zr = out[0], zi = out[1]
    lnSinPi(x / 2, y / 2)
    let lr = out[0], li = out[1]
    lnGammaRight(1 - x, -y)
    lr += out[0] + x * Math.LN2 + (x - 1) * 1.1447298858494002
    li += out[1] + y * (Math.LN2 + 1.1447298858494002)
    const s = Math.exp(lr), c = s * Math.cos(li), d = s * Math.sin(li)
    return set(c * zr - d * zi, c * zi + d * zr)
  }
  const N = Math.ceil(11 + 0.75 * Math.abs(y))
  let re = 1, im = 0
  for (let n = 2; n <= N; n++) {
    const p = PRIME[n]
    if (p === n) {
      const s = Math.exp(-x * LN[n]), a = -y * LN[n]
      NR[n] = s * Math.cos(a)
      NI[n] = s * Math.sin(a)
    } else {
      const q = n / p
      NR[n] = NR[p] * NR[q] - NI[p] * NI[q]
      NI[n] = NR[p] * NI[q] + NI[p] * NR[q]
    }
    if (n === N) break
    re += NR[n]
    im += NI[n]
  }
  // N^(−s)
  const pr = NR[N], pi = NI[N]
  // N^(1−s) / (s − 1) + N^(−s) / 2
  const d = (x - 1) * (x - 1) + y * y
  re += (N * (pr * (x - 1) + pi * y)) / d + pr / 2
  im += (N * (pi * (x - 1) - pr * y)) / d + pi / 2
  // Σ B_2j/(2j)! · s(s + 1)…(s + 2j − 2) · N^(−s−2j+1)
  let tr = (pr * x - pi * y) / N, ti = (pr * y + pi * x) / N
  for (let j = 0; j < 8; j++) {
    re += BF[j] * tr
    im += BF[j] * ti
    for (let q = 2 * j + 1; q <= 2 * j + 2; q++) {
      const u = x + q, t = (tr * u - ti * y) / N
      ti = (tr * y + ti * u) / N
      tr = t
    }
  }
  set(re, im)
}

// ---------------------------------------------------------------- ℘
// Weierstrass' function with the periods 1 and i, as a sum of rows: ℘(z) = π² Σ 1/sin²(π(z + ni)) − π
export function wp(x, y) {
  x -= Math.round(x)
  y -= Math.round(y)
  let re = -Math.PI, im = 0
  if (x === 0 && y === 0) return set(Infinity, 0)
  for (let n = -6; n <= 6; n++) {
    const a = Math.PI * x, b = Math.PI * (y + n)
    const u = Math.sin(a) * Math.cosh(b), v = Math.cos(a) * Math.sinh(b)
    const c = u * u - v * v, d = 2 * u * v, m = c * c + d * d
    re += (Math.PI * Math.PI * c) / m
    im -= (Math.PI * Math.PI * d) / m
  }
  set(re, im)
}

// ---------------------------------------------------------------- Lambert's W, the w with w e^w = z
// The main branch (cut along the real axis below −1/e): a first guess, then Halley's steps
export function lambert(x, y) {
  if (x === 0 && y === 0) return set(0, 0)
  let u, v
  const bx = x + 1 / Math.E
  if (bx * bx + y * y < 0.4) {
    // by the branch point: −1 + p − p²/3 + 11p³/72 with p = √(2(ez + 1))
    const a = 2 * Math.E * bx, b = 2 * Math.E * y, r = Math.hypot(a, b)
    const pr = Math.sqrt(Math.max(0, (r + a) / 2)), pi = Math.sqrt(Math.max(0, (r - a) / 2)) * (y < 0 ? -1 : 1)
    const qr = pr * pr - pi * pi, qi = 2 * pr * pi
    u = -1 + pr - qr / 3 + (11 / 72) * (qr * pr - qi * pi)
    v = pi - qi / 3 + (11 / 72) * (qr * pi + qi * pr)
  } else {
    // ln(1 + z) near 0, ln z − ln ln z far away
    const far = x * x + y * y > 9
    const a = far ? x : 1 + x
    u = 0.5 * Math.log(a * a + y * y)
    v = Math.atan2(y, a)
    if (far) {
      const lr = 0.5 * Math.log(u * u + v * v), li = Math.atan2(v, u)
      u -= lr
      v -= li
    }
  }
  for (let it = 0; it < 24; it++) {
    const e = Math.exp(u), er = e * Math.cos(v), ei = e * Math.sin(v)
    // f = w e^w − z
    const fr = u * er - v * ei - x, fi = u * ei + v * er - y
    // f / (e^w (w + 1) − (w + 2) f / (2w + 2))
    const ar = u + 1, ai = v, m = ar * ar + ai * ai
    if (m < 1e-24) break
    const gr = (fr * ar + fi * ai) / m, gi = (fi * ar - fr * ai) / m
    const dr = er * ar - ei * ai - ((u + 2) * gr - v * gi) / 2, di = er * ai + ei * ar - ((u + 2) * gi + v * gr) / 2
    const dd = dr * dr + di * di
    if (!(dd > 0)) break
    const sr = (fr * dr + fi * di) / dd, si = (fi * dr - fr * di) / dd
    u -= sr
    v -= si
    if (sr * sr + si * si < 1e-30 * (u * u + v * v)) break
  }
  set(u, v)
}

// ---------------------------------------------------------------- erf
export function erf(x, y) {
  const flip = x < 0
  if (flip) {
    x = -x
    y = -y
  }
  const qr = x * x - y * y, qi = 2 * x * y, m2 = x * x + y * y
  let re, im
  if (m2 < 20) {
    const K = 1.1283791670955126 // 2/√π
    let tr = x, ti = y
    re = x
    im = y
    if (qr > 0) {
      // e^(−z²) Σ 2ⁿ z^(2n+1) / (1·3·5…(2n + 1)): no cancelling where Re z² > 0
      for (let n = 1; n < 160; n++) {
        const f = 2 / (2 * n + 1), t = f * (tr * qr - ti * qi)
        ti = f * (tr * qi + ti * qr)
        tr = t
        re += tr
        im += ti
        if (Math.abs(tr) + Math.abs(ti) < 1e-17 * (Math.abs(re) + Math.abs(im))) break
      }
      const s = K * Math.exp(-qr), c = s * Math.cos(qi), d = -s * Math.sin(qi), t = c * re - d * im
      im = c * im + d * re
      re = t
    } else {
      // Σ (−1)ⁿ z^(2n+1) / (n! (2n + 1))
      for (let n = 1; n < 160; n++) {
        const t = -(tr * qr - ti * qi) / n
        ti = -(tr * qi + ti * qr) / n
        tr = t
        re += tr / (2 * n + 1)
        im += ti / (2 * n + 1)
        if (Math.abs(tr) + Math.abs(ti) < 1e-17 * (Math.abs(re) + Math.abs(im))) break
      }
      re *= K
      im *= K
    }
  } else {
    // 1 − e^(−z²)/(z√π) · (1 − 1/(2z²) + 1·3/(2z²)² − …), stopped at its smallest term
    const hr = -qr / (2 * m2 * m2), hi = qi / (2 * m2 * m2) // −1/(2z²)
    let tr = 1, ti = 0, sr = 1, si = 0, size = 1
    for (let n = 1; n < 40; n++) {
      const f = 2 * n - 1, a = f * (tr * hr - ti * hi), b = f * (tr * hi + ti * hr), now = Math.hypot(a, b)
      if (now >= size || now < 1e-17) break
      tr = a
      ti = b
      size = now
      sr += tr
      si += ti
    }
    // divided by z√π
    const k = 1 / (m2 * 1.772453850905516), ur = k * (sr * x + si * y), ui = k * (si * x - sr * y)
    const s = Math.exp(-qr), c = s * Math.cos(qi), d = -s * Math.sin(qi)
    re = 1 - (c * ur - d * ui)
    im = -(c * ui + d * ur)
  }
  if (flip) set(-re, -im)
  else set(re, im)
}
