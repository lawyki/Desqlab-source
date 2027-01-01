// Many steps of z² + c at once, for places where a point takes hundreds of thousands (deep.js, `light` in gpu.js). The
// jumps of skipTable (A·d + B·c) hold only while the distance d is a few millionths of the orbit. Here a jump is the
// polynomial up to the third powers of d and c, good until d is about a hundredth of the orbit.
//
//   baseOf(zs, more)            -> the polynomials of blocks of 32 steps, of the orbit zs (more: the last answer for a
//                                  shorter piece of the same orbit)
//   bendTable(base, { R, byC }) -> levels, each twice as long as the one before: { n, a, r }. R: how far from the
//                                  reference's c the picture reaches, byC: does c change from pixel to pixel?
//   bendsPay(…)                 -> are they worth it here?
//   packBends(tables)           -> for a texture
//   walk(…)                     -> one point, as the card follows it (for bendsPay and the tests)

import { room } from './deep.js'

export const BLOCK = 32
const LOG = 5
const T = 18 // two numbers for each of d, c, d², dc, c², d³, d²c, dc², c³
export const WORDS = 5 // pixels of the texture to an entry
// what is left out is about the cube of this against what is kept: less than the card's rounding does over the steps
const SMALL = 2 ** -6

// entry j goes from the point 1 + 32j of the orbit to 1 + 32(j + 1); never over its last points, which are taken one by one
export function baseOf(zs, more = null, byC = true) {
  const n = Math.max(0, Math.floor((zs.length / 2 - 3) / BLOCK))
  const a = new Float64Array(T * n)
  const from = more ? Math.min(more.n, n) : 0
  if (more) a.set(more.a.subarray(0, T * from))
  const one = byC ? 1 : 0
  for (let j = from; j < n; j++) {
    let [ar, ai, br, bi, cr, ci, dr, di, er, ei] = [1, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    let [fr, fi, gr, gi, hr, hi, ir, ii] = [0, 0, 0, 0, 0, 0, 0, 0]
    let p = 2 * (1 + j * BLOCK)
    for (let i = 0; i < BLOCK; i++, p += 2) {
      const x = 2 * zs[p]
      const y = 2 * zs[p + 1]
      // p(d, c) → 2Z·p + p² + c, the highest powers first: each needs the lower ones as they were
      let t = x * fr - y * fi + 2 * (ar * cr - ai * ci)
      fi = x * fi + y * fr + 2 * (ar * ci + ai * cr)
      fr = t
      t = x * gr - y * gi + 2 * (ar * dr - ai * di + br * cr - bi * ci)
      gi = x * gi + y * gr + 2 * (ar * di + ai * dr + br * ci + bi * cr)
      gr = t
      t = x * hr - y * hi + 2 * (ar * er - ai * ei + br * dr - bi * di)
      hi = x * hi + y * hr + 2 * (ar * ei + ai * er + br * di + bi * dr)
      hr = t
      t = x * ir - y * ii + 2 * (br * er - bi * ei)
      ii = x * ii + y * ir + 2 * (br * ei + bi * er)
      ir = t
      t = x * cr - y * ci + ar * ar - ai * ai
      ci = x * ci + y * cr + 2 * ar * ai
      cr = t
      t = x * dr - y * di + 2 * (ar * br - ai * bi)
      di = x * di + y * dr + 2 * (ar * bi + ai * br)
      dr = t
      t = x * er - y * ei + br * br - bi * bi
      ei = x * ei + y * er + 2 * br * bi
      er = t
      t = x * ar - y * ai
      ai = x * ai + y * ar
      ar = t
      t = x * br - y * bi + one
      bi = x * bi + y * br
      br = t
    }
    a.set([ar, ai, br, bi, cr, ci, dr, di, er, ei, fr, fi, gr, gi, hr, hi, ir, ii], T * j)
  }
  return { n, a }
}

const size = (a, o) => Math.sqrt(a[o] * a[o] + a[o + 1] * a[o + 1])
// the largest d a polynomial is good for (0: none): the parts have to get smaller by SMALL from one power to the next
function goodFor(a, o, R) {
  const a10 = size(a, o)
  const c1 = size(a, o + 2) * R
  const a20 = size(a, o + 4)
  const a11 = size(a, o + 6) * R
  const c2 = size(a, o + 8) * R * R
  const a30 = size(a, o + 10)
  const a21 = size(a, o + 12) * R
  const a12 = size(a, o + 14) * R * R
  const c3 = size(a, o + 16) * R * R * R
  if (!(a10 > 0) || !(a10 + c1 + a30 + c3 < 1e300)) return 0
  let x = Math.min(1, a20 ? (SMALL * a10) / a20 : 1)
  for (let i = 0; i < 24; i++, x *= 0.5) {
    const one = a10 * x + c1
    if ((a20 * x + a11) * x + c2 <= SMALL * one && ((a30 * x + a21) * x + a12) * x + c3 <= SMALL * SMALL * one) return x
  }
  return 0
}

export function bendTable(base, { R, byC }) {
  const reach = byC ? R : 0
  const good = (a, n) => {
    const r = new Float64Array(n)
    for (let j = 0; j < n; j++) r[j] = goodFor(a, T * j, reach)
    return r
  }
  if (!base.n) return []
  const levels = [{ n: base.n, a: base.a, r: good(base.a, base.n) }]
  const f2 = new Float64Array(14) // the square of the first one: d², dc, c², d³, d²c, dc², c³
  const f3 = new Float64Array(8) // its cube
  while (levels.at(-1).n >= 2 && levels.length < 20) {
    const low = levels.at(-1)
    const n = low.n >> 1
    const up = { n, a: new Float64Array(T * n), r: new Float64Array(n) }
    let any = false
    const L = low.a
    const O = up.a
    for (let j = 0; j < n; j++) {
      if (!low.r[2 * j] || !low.r[2 * j + 1]) continue
      const f = 2 * T * j
      const g = f + T
      const o = T * j
      f2.fill(0)
      f3.fill(0)
      const into = (to, k, x, p, y, q, by) => {
        to[k] += by * (x[p] * y[q] - x[p + 1] * y[q + 1])
        to[k + 1] += by * (x[p] * y[q + 1] + x[p + 1] * y[q])
      }
      into(f2, 0, L, f, L, f, 1)
      into(f2, 2, L, f, L, f + 2, 2)
      into(f2, 4, L, f + 2, L, f + 2, 1)
      into(f2, 6, L, f, L, f + 4, 2)
      into(f2, 8, L, f, L, f + 6, 2)
      into(f2, 8, L, f + 2, L, f + 4, 2)
      into(f2, 10, L, f, L, f + 8, 2)
      into(f2, 10, L, f + 2, L, f + 6, 2)
      into(f2, 12, L, f + 2, L, f + 8, 2)
      into(f3, 0, f2, 0, L, f, 1)
      into(f3, 2, f2, 0, L, f + 2, 1)
      into(f3, 2, f2, 2, L, f, 1)
      into(f3, 4, f2, 2, L, f + 2, 1)
      into(f3, 4, f2, 4, L, f, 1)
      into(f3, 6, f2, 4, L, f + 2, 1)
      // the second one of the first one
      for (let k = 0; k < T; k += 2) into(O, o + k, L, g, L, f + k, 1)
      O[o + 2] += L[g + 2]
      O[o + 3] += L[g + 3]
      for (let k = 0; k < 14; k += 2) into(O, o + 4 + k, L, g + 4, f2, k, 1)
      into(O, o + 6, L, g + 6, L, f, 1)
      into(O, o + 8, L, g + 6, L, f + 2, 1)
      into(O, o + 12, L, g + 6, L, f + 4, 1)
      into(O, o + 14, L, g + 6, L, f + 6, 1)
      into(O, o + 16, L, g + 6, L, f + 8, 1)
      O[o + 8] += L[g + 8]
      O[o + 9] += L[g + 9]
      for (let k = 0; k < 8; k += 2) into(O, o + 10 + k, L, g + 10, f3, k, 1)
      into(O, o + 12, L, g + 12, f2, 0, 1)
      into(O, o + 14, L, g + 12, f2, 2, 1)
      into(O, o + 16, L, g + 12, f2, 4, 1)
      into(O, o + 14, L, g + 14, L, f, 1)
      into(O, o + 16, L, g + 14, L, f + 2, 1)
      O[o + 16] += L[g + 16]
      O[o + 17] += L[g + 17]
      let x = Math.min(low.r[2 * j], goodFor(O, o, reach))
      // … and the second one has to be good for what the first one gives
      const a10 = size(L, f)
      const c1 = size(L, f + 2) * reach
      if (x) x = Math.min(x, (low.r[2 * j + 1] / (1 + 2 * SMALL) - c1) / a10)
      if (x > 0) {
        up.r[j] = x
        any = true
      }
    }
    if (!any) break
    levels.push(up)
  }
  return levels
}

// one point, dx + i·dy from the reference, over at most max steps. a, b: { zs, levels }, the reference and the orbit of 0
// -> { k: its steps, -1: it stays, -1.25: none left, work: its cost in single steps (a look for a jump 2, a jump 8) }
export function walk({ a, b = a, dx, dy, byC, max, jumps = true, escape = 1e6 }) {
  const cr = byC ? dx : 0
  const ci = byC ? dy : 0
  let x = byC ? 0 : dx
  let y = byC ? 0 : dy
  let on = a
  let m = 0
  let k = 0
  let work = 0
  let was = [9, 9, 0, 0]
  let mark = 8
  while (k < max) {
    let to = null
    let at = 0
    if (jumps && m && ((m - 1) & (BLOCK - 1)) === 0) {
      work += 2
      const s = Math.sqrt(x * x + y * y)
      for (let l = 0; l < on.levels.length; l++) {
        const j = (m - 1) >> (LOG + l)
        if ((m - 1) & ((BLOCK << l) - 1) || j >= on.levels[l].n || !(s < on.levels[l].r[j])) break
        to = on.levels[l]
        at = l
      }
    }
    if (to) {
      const p = to.a
      const o = T * ((m - 1) >> (LOG + at))
      const v = [x, y, cr, ci, x * x - y * y, 2 * x * y, x * cr - y * ci, x * ci + y * cr, cr * cr - ci * ci, 2 * cr * ci]
      v.push(v[4] * x - v[5] * y, v[4] * y + v[5] * x, v[4] * cr - v[5] * ci, v[4] * ci + v[5] * cr, v[8] * x - v[9] * y, v[8] * y + v[9] * x, v[8] * cr - v[9] * ci, v[8] * ci + v[9] * cr)
      x = y = 0
      for (let i = 0; i < T; i += 2) {
        x += p[o + i] * v[i] - p[o + i + 1] * v[i + 1]
        y += p[o + i] * v[i + 1] + p[o + i + 1] * v[i]
      }
      m += BLOCK << at
      k += BLOCK << at
      work += 8
    } else {
      const p = 2 * on.zs[2 * m] + x
      const q = 2 * on.zs[2 * m + 1] + y
      const t = p * x - q * y + cr
      y = p * y + q * x + ci
      x = t
      m++
      k++
      work++
    }
    const p = on.zs[2 * m] + x
    const q = on.zs[2 * m + 1] + y
    const zz = p * p + q * q
    if (!(zz < escape)) return { k, work }
    const u = p - was[0]
    const w = q - was[1]
    // (back where it was: either z alone tells, or the way from the orbit has come back too)
    if (u * u + w * w <= 1e-13 * zz && (x * x + y * y > 1e-6 * zz || Math.max(Math.abs(x - was[2]), Math.abs(y - was[3])) <= 1e-6 * Math.max(Math.abs(x), Math.abs(y)))) return { k: -1, work }
    if (k >= mark) {
      was = [p, q, x, y]
      mark = 2 * k
    }
    if (zz < x * x + y * y || m >= on.zs.length / 2 - 1) {
      x = p
      y = q
      m = 0
      on = b
    }
  }
  return { k: -1.25, work }
}

// told from a few points, over their first steps
export function bendsPay({ a, b = a, r, byC, max }) {
  let steps = 0
  let work = 0
  for (let i = 0; i < 8; i++) {
    const far = i % 2 ? 0.8 * r : 0.3 * r
    const v = { a, b, dx: far * Math.cos(i * 0.8 + 0.3), dy: far * Math.sin(i * 0.8 + 0.3), byC, max: Math.min(max, 60000) }
    work += walk(v).work
    steps += walk({ ...v, jumps: false }).work
  }
  return work * 1.3 < steps
}

// Nine pairs of numbers to an entry, in the order of the powers, then how far it is good. d is counted in that and c in
// R, so no number is too large for the card. at, size: where each level starts and its length, table after table
export function packBends(tables, R) {
  const at = []
  const count = []
  let n = 0
  for (const t of tables)
    for (const l of t) {
      at.push(n)
      count.push(l.n)
      n += l.n
    }
  const out = room(WORDS * n)
  let o = 0
  for (const t of tables)
    for (const { n, a, r } of t)
      for (let j = 0; j < n; j++, o += 4 * WORDS) {
        const x = r[j]
        if (!x) continue
        const by = [x, R, x * x, x * R, R * R, x * x * x, x * x * R, x * R * R, R * R * R]
        for (let i = 0; i < 9; i++) {
          out[o + 2 * i] = a[T * j + 2 * i] * by[i]
          out[o + 2 * i + 1] = a[T * j + 2 * i + 1] * by[i]
        }
        out[o + 18] = x
      }
  return { data: out, at, size: count, first: tables[0].length, R }
}
