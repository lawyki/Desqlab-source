// The curves that can be fitted to points on a graph (public/graphui.js, public/figure.js). Which kind suits the points
// is for the student to see: nothing here ranks them, and a wrong kind is fitted as well as it can be.
// A fit is { k, c, pin, fix }: its kind, its numbers, the place it was made to go through, and the numbers that the
// student chose (null: a free one, 0: a term that is left out). No DOM.

import { unitOver } from './quantities.js'

const p9 = (v) => Number(v.toPrecision(9)) + 0

// name: what the student picks; said: what the grader reads; needs: how many different places; at(c): its function;
// tex(c, x, n, sum): its right side, where n writes a number and sum joins [factor, what it multiplies] with signs
const wave = (name) => ([a, b, c, d], x, n, sum) => sum([[a, `\\${name}\\left(${sum([[b, x], [c, '']])}\\right)`], [d, '']])
export const KINDS = {
  line: { name: 'Straight line', said: 'line', needs: 2, at: ([a, b]) => (x) => a * x + b, tex: ([a, b], x, n, sum) => sum([[a, x], [b, '']]) },
  origin: { name: 'Line through the origin', said: 'line through the origin', needs: 1, at: ([a]) => (x) => a * x, tex: ([a], x, n, sum) => sum([[a, x]]) },
  parabola: { name: 'Parabola', said: 'parabola', needs: 3, at: ([a, b, c]) => (x) => (a * x + b) * x + c, tex: ([a, b, c], x, n, sum) => sum([[a, `${x}^{2}`], [b, x], [c, '']]) },
  cubic: { name: 'Third degree', said: 'curve of the third degree', needs: 4, at: ([a, b, c, d]) => (x) => ((a * x + b) * x + c) * x + d, tex: ([a, b, c, d], x, n, sum) => sum([[a, `${x}^{3}`], [b, `${x}^{2}`], [c, x], [d, '']]) },
  quartic: { name: 'Fourth degree', said: 'curve of the fourth degree', needs: 5, at: ([a, b, c, d, e]) => (x) => (((a * x + b) * x + c) * x + d) * x + e, tex: ([a, b, c, d, e], x, n, sum) => sum([[a, `${x}^{4}`], [b, `${x}^{3}`], [c, `${x}^{2}`], [d, x], [e, '']]) },
  root: { name: 'Square root', said: 'curve a·√x + b', needs: 2, at: ([a, b]) => (x) => (x < 0 ? NaN : a * Math.sqrt(x) + b), tex: ([a, b], x, n, sum) => sum([[a, `\\sqrt{${x}}`], [b, '']]) },
  inverse: { name: 'Hyperbola', said: 'curve a/x + b', needs: 2, at: ([a, b]) => (x) => a / x + b, tex: ([a, b], x, n) => `${a < 0 ? '-' : ''}\\frac{${n(Math.abs(a))}}{${x}}${b ? (b < 0 ? '-' : '+') + n(Math.abs(b)) : ''}` },
  square: { name: 'Inverse square', said: 'curve a/x² + b', needs: 2, at: ([a, b]) => (x) => a / (x * x) + b, tex: ([a, b], x, n) => `${a < 0 ? '-' : ''}\\frac{${n(Math.abs(a))}}{${x}^{2}}${b ? (b < 0 ? '-' : '+') + n(Math.abs(b)) : ''}` },
  power: { name: 'Power function', said: 'power curve', needs: 2, at: ([a, b]) => (x) => (x < 0 ? NaN : a * x ** b), tex: ([a, b], x, n, sum) => sum([[a, `${x}^{${n(b)}}`]]) },
  exp: { name: 'Exponential', said: 'exponential curve', needs: 2, at: ([a, b]) => (x) => a * Math.exp(b * x), tex: ([a, b], x, n, sum) => sum([[a, `e^{${sum([[b, x]])}}`]]) },
  limit: { name: 'Towards a limit', said: 'exponential curve that nears a limit', needs: 3, at: ([a, b, c]) => (x) => a * Math.exp(b * x) + c, tex: ([a, b, c], x, n, sum) => sum([[a, `e^{${sum([[b, x]])}}`], [c, '']]) },
  log: { name: 'Logarithm', said: 'logarithmic curve', needs: 2, at: ([a, b]) => (x) => (x > 0 ? a * Math.log(x) + b : NaN), tex: ([a, b], x, n, sum) => sum([[a, `\\ln ${x}`], [b, '']]) },
  sin: { name: 'Sine', said: 'sine curve', needs: 4, at: ([a, b, c, d]) => (x) => a * Math.sin(b * x + c) + d, tex: wave('sin') },
  cos: { name: 'Cosine', said: 'cosine curve', needs: 4, at: ([a, b, c, d]) => (x) => a * Math.cos(b * x + c) + d, tex: wave('cos') },
}
// the numbers of each kind: the unit of one as [power of y's unit, power of x's] (null: none that can be written), and the
// places of those that can be left out
const PARTS = {
  line: [[[1, -1], [1, 0]], [0, 1]],
  origin: [[[1, -1]], []],
  parabola: [[[1, -2], [1, -1], [1, 0]], [0, 1, 2]],
  cubic: [[[1, -3], [1, -2], [1, -1], [1, 0]], [0, 1, 2, 3]],
  quartic: [[[1, -4], [1, -3], [1, -2], [1, -1], [1, 0]], [0, 1, 2, 3, 4]],
  root: [[null, [1, 0]], [1]],
  inverse: [[[1, 1], [1, 0]], [1]],
  square: [[[1, 2], [1, 0]], [1]],
  power: [[null, [0, 0]], []],
  exp: [[[1, 0], [0, -1]], []],
  limit: [[[1, 0], [0, -1], [1, 0]], [2]],
  log: [[[1, 0], [1, 0]], [1]],
  sin: [[[1, 0], [0, -1], [0, 0], [1, 0]], [2, 3]],
  cos: [[[1, 0], [0, -1], [0, 0], [1, 0]], [2, 3]],
}
const SIZE = { line: 2, origin: 1, parabola: 3, cubic: 4, quartic: 5, root: 2, inverse: 2, square: 2, power: 2, exp: 2, limit: 3, log: 2, sin: 4, cos: 4 }
export const isFit = (k, c) => k in SIZE && Array.isArray(c) && c.length === SIZE[k] && c.every((v) => typeof v === 'number' && Number.isFinite(v))
export const atOf = ({ k, c }) => KINDS[k].at(c)

// a fit as its kind and its numbers, and the other way round: lines and parabolas are stored by the names of their parts
// (a line through the origin is a kind of its own there). pin: the place it was made to go through
export const fitParts = (it) => ({ ...(it.k ? { k: it.k, c: it.c } : it.square ? { k: 'parabola', c: [it.square, it.slope, it.intercept] } : { k: 'line', c: [it.slope, it.intercept] }), ...(it.pin ? { pin: it.pin } : {}), ...(it.fix ? { fix: it.fix } : {}) })
export const fitItem = ({ k, c, pin, fix }) => {
  const pinned = pin ? { pin } : {}
  if (k === 'line' && pin && !fix && !pin[0] && !pin[1]) return { k: 'origin', c: [c[0]] }
  if (fix) pinned.fix = fix
  return { ...(k === 'line' ? { slope: c[0], intercept: c[1] } : k === 'parabola' && c[0] ? { square: c[0], slope: c[1], intercept: c[2] } : { k, c }), ...pinned }
}

// the numbers the student chose, in the order of c, or null when all are free
export const cleanFix = (k, fix) => {
  if (!SIZE[k] || !Array.isArray(fix) || fix.length !== SIZE[k]) return null
  const out = fix.map((v) => (v !== null && v !== '' && Number.isFinite(Number(v)) && Math.abs(v) <= 1e12 ? p9(Number(v)) : null))
  return out.some((v) => v !== null) ? out : null
}
export const canLeave = (k, i) => PARTS[k]?.[1].includes(i)
// the letters of its numbers: a, b, c …, without those that stand on the axes
export const lettersFor = (k, ...taken) => [...'abcdefgh'].filter((l) => !taken.includes(l)).slice(0, SIZE[k])
// the kind with letters in place of its numbers: "at^{2}+bt+c", without the terms that are left out
export function formOf({ k, c, fix }, x, letters) {
  const sum = (terms) => terms.filter(([i]) => i).map(([i, of]) => letters[i - 1] + of).join('+') || '0'
  return KINDS[k].tex(c.map((_, i) => (fix?.[i] === 0 && canLeave(k, i) ? 0 : i + 1)), x, (i) => letters[i - 1], sum)
}
// the unit of one of its numbers, from those of the axes: "m/s²"; null when there is none that can be written
export const unitOfPart = (k, i, xu, yu) => (PARTS[k][0][i] ? unitOver(yu, PARTS[k][0][i][0], xu, PARTS[k][0][i][1]) : null)

// the kinds that can be made to go through a place, and their degree
const DEGREE = { line: 1, parabola: 2, cubic: 3, quartic: 4 }
export const canPin = (k) => k in DEGREE

// least squares: the numbers that bring sum c·f(x) nearest to the points, or null
function best(pts, fs) {
  const rows = pts.map((p) => fs.map((f) => f(p[0])))
  const size = fs.map((_, j) => Math.hypot(...rows.map((r) => r[j])) || 1)
  const M = fs.map((_, i) => [...fs.map((_, j) => rows.reduce((s, r) => s + (r[i] / size[i]) * (r[j] / size[j]), 0)), rows.reduce((s, r, k) => s + (r[i] / size[i]) * pts[k][1], 0)])
  for (let i = 0; i < fs.length; i++) {
    const top = M.slice(i).reduce((b, row, k) => (Math.abs(row[i]) > Math.abs(M[b][i]) ? k + i : b), i)
    ;[M[i], M[top]] = [M[top], M[i]]
    if (!(Math.abs(M[i][i]) > 1e-12)) return null
    for (let k = 0; k < fs.length; k++) if (k !== i) {
      const f = M[k][i] / M[i][i]
      for (let j = i; j <= fs.length; j++) M[k][j] -= f * M[i][j]
    }
  }
  return M.map((row, i) => row[fs.length] / row[i] / size[i])
}
const ONE = () => 1
const X = (x) => x
const off2 = (pts, at) => pts.reduce((s, p) => s + (p[1] - at(p[0])) ** 2, 0)

// a polynomial, worked out from the middle of the points with their spread as one step, or large numbers eat the digits.
// pin: a place it has to go through, and then the middle of it all
function poly(pts, deg, pin = null) {
  const m = pin ? pin[0] : pts.reduce((a, p) => a + p[0], 0) / pts.length
  const w = Math.max(...pts.map((p) => Math.abs(p[0] - m)))
  const up = pin ? pin[1] : 0
  const powers = Array.from({ length: deg + 1 }, (_, i) => i).slice(pin ? 1 : 0)
  const found = w && best(pts.map((p) => [(p[0] - m) / w, p[1] - up]), powers.map((i) => (x) => x ** i))
  if (!found) return null
  const c = pin ? [up, ...found] : found
  // sum c_i ((x − m)/w)^i, multiplied out
  let out = [0]
  for (let i = deg; i >= 0; i--) {
    const next = Array(out.length + 1).fill(0)
    out.forEach((a, j) => ((next[j + 1] += a / w), (next[j] -= (a * m) / w)))
    next[0] += c[i]
    out = next
  }
  const size = Math.max(...pts.map((p) => Math.abs(p[1])), 1e-300)
  return out.slice(0, deg + 1).map((a, i) => (Math.abs(a) * Math.max(w, Math.abs(m)) ** i < 1e-9 * size ? 0 : a)).reverse()
}
// a·e^(bx) + c: the b that brings it nearest, looked for from nearly straight to as steep as the points can show
function limitOf(pts) {
  const xs = pts.map((p) => p[0])
  const [lo, wide] = [Math.min(...xs), Math.max(...xs) - Math.min(...xs)]
  const mid = pts.map((p) => [(p[0] - lo) / wide, p[1]])
  const try_ = (b) => {
    const c = best(mid, [(x) => Math.exp(b * x), ONE])
    return { b, c, off: c ? off2(mid, (x) => c[0] * Math.exp(b * x) + c[1]) : Infinity }
  }
  let top = { off: Infinity }
  let at = 0
  const list = [-1, 1].flatMap((s) => Array.from({ length: 60 }, (_, i) => s * 0.02 * 1.13 ** i)).sort((a, b) => a - b)
  list.forEach((b, i) => {
    const q = try_(b)
    if (q.off < top.off) (top = q), (at = i)
  })
  // (the best at an end is no curve with a limit: a straight line, or a jump)
  if (!top.c || at === 0 || at === list.length - 1 || Math.abs(top.b) < 0.021) return null
  let [l, h] = [list[at - 1], list[at + 1]]
  for (let i = 0; i < 70; i++) {
    const [u, v] = [l + (h - l) * 0.382, l + (h - l) * 0.618]
    if (try_(u).off <= try_(v).off) h = v
    else l = u
  }
  const fine = try_((l + h) / 2)
  if (fine.off <= top.off) top = fine
  const b = top.b / wide
  return [top.c[0] * Math.exp(-b * lo), b, top.c[1]]
}
// a wave: its frequency is looked for from a quarter of a wave over the points to as many as the points can show
function waveOf(pts, k) {
  const xs = pts.map((p) => p[0])
  const wide = Math.max(...xs) - Math.min(...xs)
  const m = (Math.max(...xs) + Math.min(...xs)) / 2
  const mid = pts.map((p) => [p[0] - m, p[1]])
  const try_ = (b) => {
    const c = best(mid, [(x) => Math.cos(b * x), (x) => Math.sin(b * x), ONE])
    return c ? { b, c, off: off2(mid, (x) => c[0] * Math.cos(b * x) + c[1] * Math.sin(b * x) + c[2]) } : { b, off: Infinity }
  }
  const step = (0.3 * Math.PI) / wide
  const most = Math.max((2 * Math.PI) / wide, (0.95 * Math.PI * (new Set(xs).size - 1)) / wide)
  let top = { off: Infinity }
  for (let b = (0.5 * Math.PI) / wide; b <= most; b += step) {
    const q = try_(b)
    if (q.off < top.off * (1 - 1e-9)) top = q
  }
  if (!top.c) return null
  let [lo, hi] = [Math.max(top.b - step, step / 10), top.b + step]
  for (let i = 0; i < 60; i++) {
    const [u, v] = [lo + (hi - lo) * 0.382, lo + (hi - lo) * 0.618]
    if (try_(u).off <= try_(v).off) hi = v
    else lo = u
  }
  const fine = try_((lo + hi) / 2)
  if (fine.off <= top.off) top = fine
  const { b, c: [p, q, d] } = top
  const turn = k === 'sin' ? Math.atan2(p, q) : Math.atan2(-q, p)
  const around = turn - b * m
  return [Math.hypot(p, q), b, around - 2 * Math.PI * Math.round(around / (2 * Math.PI)), d]
}

// ---- with some of the numbers chosen by the student
const LINEAR = {
  line: [X, ONE], origin: [X], parabola: [(x) => x * x, X, ONE], cubic: [(x) => x ** 3, (x) => x * x, X, ONE], quartic: [(x) => x ** 4, (x) => x ** 3, (x) => x * x, X, ONE],
  root: [Math.sqrt, ONE], inverse: [(x) => 1 / x, ONE], square: [(x) => 1 / (x * x), ONE], log: [Math.log, ONE],
}
// least squares again, by turning the columns square to each other: it bears numbers far from zero better than `best`
function square(cols, y) {
  const n = cols.length
  const size = cols.map((c) => Math.hypot(...c) || 1)
  const Q = cols.map((c, i) => c.map((v) => v / size[i]))
  const T = cols.map(() => Array(n).fill(0))
  for (let i = 0; i < n; i++) {
    for (let twice = 0; twice < 2; twice++)
      for (let j = 0; j < i; j++) {
        const d = Q[i].reduce((s, v, k) => s + v * Q[j][k], 0)
        T[j][i] += d
        Q[i] = Q[i].map((v, k) => v - d * Q[j][k])
      }
    T[i][i] = Math.hypot(...Q[i])
    if (!(T[i][i] > 1e-11)) return null
    Q[i] = Q[i].map((v) => v / T[i][i])
  }
  const c = Array(n)
  for (let i = n - 1; i >= 0; i--) {
    c[i] = Q[i].reduce((s, v, k) => s + v * y[k], 0)
    for (let j = i + 1; j < n; j++) c[i] -= T[i][j] * c[j]
    c[i] /= T[i][i]
  }
  return c.map((v, i) => v / size[i])
}
// sum c·f(x) with the numbers in `fix` as they are, and through the place `pin`; null when that can't be
function among(pts, fs, fix, pin = null) {
  const c = fix.map((v) => v ?? 0)
  const at = (x) => fs.reduce((s, f, i) => s + (c[i] ? c[i] * f(x) : 0), 0)
  const free = fs.map((_, i) => i).filter((i) => fix[i] == null)
  const y = pts.map((p) => p[1] - at(p[0]))
  const big = Math.max(...pts.map((p) => Math.abs(p[1])), Math.abs(pin?.[1] || 0), 1e-300)
  let held = null // the number that the place decides, once the others are known
  if (pin) {
    held = free.reduce((m, i) => (Math.abs(fs[i](pin[0])) > (m == null ? 0 : Math.abs(fs[m](pin[0]))) ? i : m), null)
    if (held == null && Math.abs(pin[1] - at(pin[0])) > 1e-9 * big) return null
  }
  const rest = held == null ? 0 : pin[1] - at(pin[0])
  const [f, h] = held == null ? [null, 0] : [fs[held], fs[held](pin[0])]
  const others = free.filter((i) => i !== held)
  const found = others.length ? square(others.map((i) => pts.map(([x]) => fs[i](x) - (f ? (fs[i](pin[0]) / h) * f(x) : 0))), y.map((v, k) => v - (f ? (rest / h) * f(pts[k][0]) : 0))) : []
  if (!found) return null
  others.forEach((i, k) => (c[i] = found[k]))
  if (f) c[held] = (rest - others.reduce((s, i) => s + c[i] * fs[i](pin[0]), 0)) / h
  // (what is left of rounding is no term)
  return c.map((v, i) => (fix[i] == null && Math.abs(v) * Math.max(...pts.map((p) => Math.abs(fs[i](p[0])))) < 1e-9 * big ? 0 : v))
}
// from a good start to the nearest best, the free numbers only
function settle(k, pts, start, fix) {
  const free = start.map((_, i) => i).filter((i) => fix[i] == null)
  let [c, step] = [start, 1e-3]
  let off = off2(pts, KINDS[k].at(c))
  for (let n = 0; n < 60 && free.length; n++) {
    const at = KINDS[k].at(c)
    const cols = free.map((i) => {
      const d = 1e-6 * Math.max(Math.abs(c[i]), 1e-3)
      const [u, v] = [1, -1].map((s) => KINDS[k].at(c.map((q, j) => (j === i ? q + s * d : q))))
      return pts.map((p) => (u(p[0]) - v(p[0])) / (2 * d))
    })
    const size = cols.map((q) => Math.hypot(...q) || 1)
    const go = square(cols.map((q, i) => [...q, ...cols.map((_, j) => (i === j ? step * size[i] : 0))]), [...pts.map((p) => p[1] - at(p[0])), ...cols.map(() => 0)])
    if (!go) break
    const next = c.map((q, i) => (free.includes(i) ? q + go[free.indexOf(i)] : q))
    const o = off2(pts, KINDS[k].at(next))
    if (o < off) {
      const done = off - o <= 1e-14 * off
      ;[c, off, step] = [next, o, step / 5]
      if (done) break
    } else if ((step *= 6) > 1e9) break
  }
  return c
}
function partly(k, pts, pin, fix) {
  const xs = pts.map((p) => p[0])
  if (LINEAR[k]) {
    if (((k === 'inverse' || k === 'square') && xs.includes(0)) || (k === 'root' && !xs.every((x) => x >= 0)) || (k === 'log' && !xs.every((x) => x > 0))) return null
    return among(pts, LINEAR[k], fix, pin)
  }
  if (k === 'exp' || k === 'power') {
    const sign = Math.sign(fix[0] ?? pts[0][1])
    if (!sign || !pts.every((p) => p[1] * sign > 0) || (k === 'power' && !xs.every((x) => x > 0))) return null
    const c = among(pts.map(([x, y]) => [k === 'power' ? Math.log(x) : x, Math.log(y * sign)]), [ONE, X], [fix[0] == null ? null : Math.log(Math.abs(fix[0])), fix[1]])
    return c && [sign * Math.exp(c[0]), c[1]]
  }
  const wide = Math.max(...xs) - Math.min(...xs) || 1
  let top = { off: Infinity }
  const look = (c) => {
    if (!c || !c.every(Number.isFinite)) return
    const off = off2(pts, KINDS[k].at(c))
    if (off < top.off * (1 - 1e-9)) top = { c, off }
  }
  if (k === 'limit') {
    const steep = fix[1] != null ? [fix[1]] : [-1, 1].flatMap((s) => Array.from({ length: 60 }, (_, i) => (s * 0.02 * 1.13 ** i) / wide))
    for (const b of steep) {
      const c = among(pts, [(x) => Math.exp(b * x), ONE], [fix[0], fix[2]])
      look(c && [c[0], b, c[1]])
    }
  } else {
    const f = Math[k]
    // (a phase that is chosen counts from zero, however far away the points are)
    const step = (0.3 * Math.PI) / (fix[2] == null ? wide : Math.max(wide, ...xs.map(Math.abs)))
    const most = Math.max((2 * Math.PI) / wide, (0.95 * Math.PI * (new Set(xs).size - 1)) / wide)
    const quick = fix[1] != null ? [fix[1]] : Array.from({ length: Math.min(900, Math.ceil(most / step)) }, (_, i) => (0.25 * Math.PI) / wide + i * step)
    for (const b of quick) {
      const with_ = (turn) => {
        const c = among(pts, [(x) => f(b * x + turn), ONE], [fix[0], fix[3]])
        look(c && [c[0], b, turn, c[1]])
      }
      if (fix[2] != null) with_(fix[2])
      else if (fix[0] != null) for (let i = 0; i < 16; i++) with_((i * Math.PI) / 8 - Math.PI)
      else {
        const c = among(pts, [(x) => Math.cos(b * x), (x) => Math.sin(b * x), ONE], [null, null, fix[3]])
        look(c && [Math.hypot(c[0], c[1]), b, k === 'sin' ? Math.atan2(c[0], c[1]) : Math.atan2(-c[1], c[0]), c[2]])
      }
    }
  }
  if (!top.c) return null
  const c = settle(k, pts, top.c, fix)
  if (k !== 'limit' && fix[2] == null) c[2] -= 2 * Math.PI * Math.round(c[2] / (2 * Math.PI))
  return c
}

const kept = new Map() // dragging a point asks for the same fit several times a frame
const enough = (k, pin, fix) => KINDS[k].needs - (pin ? 1 : 0) - (fix ? fix.filter((v) => v !== null).length : 0)
// how many different places the points are at, beside the one it is made to go through
const places = (pts, pin) => new Set(pts.map((p) => p[0]).filter((x) => x !== pin?.[0])).size
// -> { k, c, pin, fix } or null when this kind does not suit the numbers (a logarithm of a negative one)
export function fitOf(k, pts, pin = null, fix = null) {
  if (!canPin(k)) pin = null
  fix = cleanFix(k, fix)
  if (!KINDS[k] || !pts.length || places(pts, pin) < enough(k, pin, fix)) return null
  const key = k + (fix ? `!${fix}!` : '') + (pin ? `@${pin}@` : '') + pts.map((p) => p[0] + ',' + p[1]).join(';')
  if (kept.has(key)) return kept.get(key)
  const logs = (f) => pts.every((p) => p[1] * pts[0][1] > 0) && f(pts.map((p) => [p[0], Math.log(Math.abs(p[1]))]))
  const sign = Math.sign(pts[0][1])
  let c = null
  if (pin) pin = [pin[0], pin[1]]
  if (fix) c = partly(k, pts, pin, fix)
  else if (canPin(k)) c = poly(pts, DEGREE[k], pin)
  else if (k === 'origin') c = best(pts, [X])
  else if (k === 'inverse') c = pts.every((p) => p[0]) && best(pts, [(x) => 1 / x, ONE])
  else if (k === 'square') c = pts.every((p) => p[0]) && best(pts, [(x) => 1 / (x * x), ONE])
  else if (k === 'root') c = pts.every((p) => p[0] >= 0) && best(pts, [Math.sqrt, ONE])
  else if (k === 'limit') c = limitOf(pts)
  else if (k === 'log') c = pts.every((p) => p[0] > 0) && best(pts, [Math.log, ONE])
  else if (k === 'exp') c = logs((q) => poly(q, 1))
  else if (k === 'power') c = pts.every((p) => p[0] > 0) && logs((q) => best(q.map(([x, y]) => [Math.log(x), y]), [X, ONE]))
  else c = waveOf(pts, k)
  if (c && !fix && (k === 'exp' || k === 'power')) c = [sign * Math.exp(c[1]), c[0]]
  const out = c && c.every(Number.isFinite) ? { k, c: c.map((v, i) => fix?.[i] ?? p9(v)), ...(pin ? { pin } : {}), ...(fix ? { fix } : {}) } : null
  if (kept.size > 40) kept.clear()
  kept.set(key, out)
  return out
}

// why there is none
export function whyNot(k, pts, pin = null, fix = null) {
  if (!canPin(k)) pin = null
  fix = cleanFix(k, fix)
  if (places(pts, pin) < enough(k, pin, fix)) return 'This curve needs more points.'
  if (fix && fitOf(k, pts, pin)) return 'With the chosen terms no such curve goes near these points.'
  return {
    inverse: 'This curve has no value at zero: it can’t go through a point there.',
    square: 'This curve has no value at zero: it can’t go through a point there.',
    root: 'A square root has values only from zero on.',
    limit: 'These points do not near a limit.',
    log: 'A logarithm has values only to the right of zero.',
    power: 'A power curve needs points to the right of zero, all above or all below the axis.',
    exp: 'An exponential curve never reaches zero: its points are all above or all below the axis.',
  }[k] || 'No such curve goes near these points.'
}

// How near the points lie: R² for every kind, and r with its sign for a free straight line, where it has its usual meaning.
// held: it was made to go through a place, or some of its numbers were chosen. null when all points are at the same height, where neither says anything. A bad curve can go below zero.
export function nearness(k, pts, at, held = null) {
  const mean = (i) => pts.reduce((s, p) => s + p[i], 0) / pts.length
  const [mx, my] = [mean(0), mean(1)]
  const all = off2(pts, () => my)
  const r2 = 1 - off2(pts, at) / all
  if (!(all > 0) || !Number.isFinite(r2)) return null
  if (k !== 'line' || held) return { r2 }
  const r = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / Math.sqrt(all * pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0))
  return { r2, r: Math.max(-1, Math.min(1, r)) }
}
// four decimals, and more only while it would read 1 without being it
export function nearText(v) {
  let n = 4
  while (n < 9 && Math.abs(Number(v.toFixed(n))) === 1 && Math.abs(Math.abs(v) - 1) > 1e-9) n++
  return String(Number(v.toFixed(n)) + 0)
}

// ---- in writing: five digits, enough to go on calculating with, and a comma for the decimals
const number = (v, digits) => {
  const [m, e] = Math.abs(v) < 1e-3 || Math.abs(v) >= 1e6 ? v.toExponential(digits - 1).split('e') : [v.toPrecision(digits)]
  const s = String(Number(m)).replace('.', '{,}')
  return Number(e) ? `${s}\\cdot 10^{${Number(e)}}` : s
}
export const numTex = (v, digits = 3) => (v < 0 ? '-' : '') + number(Math.abs(v), digits)
// terms [factor, what it multiplies] -> "-2,1t^{2}+3{,}2t+1", without the ones that are zero
const sumOf = (digits) => (terms) =>
  terms.filter(([a]) => a).map(([a, x], i) => {
    const n = number(Math.abs(a), digits)
    return `${a < 0 ? '-' : i ? '+' : ''}${x && n === '1' ? '' : n}${x}`
  }).join('') || '0'
// the right side of the equation as LaTeX; x: the letter of the horizontal axis
export const texOf = ({ k, c }, x = 'x', digits = 5) => KINDS[k].tex(c, x, (v) => numTex(v, digits), sumOf(digits))
