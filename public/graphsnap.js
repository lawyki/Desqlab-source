// Where a point is caught on a graph: the place where two things cross. No DOM.
// Everything is one of these: { f, lo, hi } a function of x, { v } a vertical line at v, { turn } a function of y,
// { rel } a function of x and y that is 0 on it (an equation, the border of an area), and
// { form } a line or a circle that was drawn (formAt in public/graphgeo.js). pap: X, Y, x, y of the paper.

import * as Q from './graphforms.js'

// how far a place is from one of them, in pixels and with a sign: it is 0 on it
function off(o, px, py, pap) {
  const { X, Y } = pap
  if (o.f) return Y(o.f(pap.x(px))) - py
  if (o.v != null) return px - X(o.v)
  if (o.turn) return X(o.turn(pap.y(py))) - px
  if (o.rel) {
    const at = (u, v) => o.rel(pap.x(u), pap.y(v))
    return at(px, py) / (Math.hypot(at(px + 0.5, py) - at(px - 0.5, py), at(px, py + 0.5) - at(px, py - 0.5)) || NaN)
  }
  const { form: w } = o
  if (w.o) {
    const [rx, ry] = [Math.abs(X(w.r) - X(0)), Math.abs(Y(w.r) - Y(0))]
    return (Math.hypot((px - X(w.o[0])) / rx, (py - Y(w.o[1])) / ry) - 1) * Math.min(rx, ry)
  }
  // (ellipses, parabolas and hyperbolas: their equation over how fast it changes from pixel to pixel)
  if (w.conic) {
    const side = Q.sideOf(w)
    const at = (u, v) => side(pap.x(u), pap.y(v))
    const d = at(px, py)
    return d / (Math.hypot(at(px + 0.5, py) - at(px - 0.5, py), at(px, py + 0.5) - at(px, py - 0.5)) || NaN)
  }
  const [ax, ay] = [X(w.p[0]), Y(w.p[1])]
  const [dx, dy] = [X(w.p[0] + w.d[0]) - ax, Y(w.p[1] + w.d[1]) - ay]
  return ((px - ax) * dy - (py - ay) * dx) / Math.hypot(dx, dy)
}
const within = (o, x, y, slack) => {
  if (o.f) return x >= (o.lo ?? -Infinity) - slack && x <= (o.hi ?? Infinity) + slack
  if (!o.form || o.form.conic) return true
  if (o.form.o) return Q.within(o.form, [x, y])
  const { p, d, lo, hi } = o.form
  const t = Math.abs(d[0]) > Math.abs(d[1]) ? (x - p[0]) / d[0] : (y - p[1]) / d[1]
  return t >= lo - 1e-6 && t <= hi + 1e-6
}

// Newton's method from (px, py) to the place where both are 0, or null
function solve(a, b, px, py, pap, far) {
  let [u, v] = [px, py]
  const h = 1e-3
  for (let k = 0; k < 20; k++) {
    const [p, q] = [off(a, u, v, pap), off(b, u, v, pap)]
    if (!Number.isFinite(p + q)) return null
    const [pu, pv] = [(off(a, u + h, v, pap) - p) / h, (off(a, u, v + h, pap) - p) / h]
    const [qu, qv] = [(off(b, u + h, v, pap) - q) / h, (off(b, u, v + h, pap) - q) / h]
    const det = pu * qv - pv * qu
    if (!(Math.abs(det) > 1e-9)) return null
    const [du, dv] = [(q * pv - p * qv) / det, (p * qu - q * pu) / det]
    u += du
    v += dv
    if (!(Math.hypot(u - px, v - py) < far)) return null
    if (Math.abs(du) + Math.abs(dv) < 1e-8) return [u, v]
  }
  return null
}

// The nearest crossing of any two of all within reach (pixels) of the place p { px, py }: { x, y, of: [the two] } or null
export function crossAt(all, p, pap, reach = 18) {
  const close = all.filter((o) => {
    for (const [i, j] of STARTS) {
      const [u, v] = [p.px + i * reach, p.py + j * reach]
      const d = off(o, u, v, pap)
      if (!Number.isFinite(d)) continue
      const steep = Math.hypot(off(o, u + 0.01, v, pap) - d, off(o, u, v + 0.01, pap) - d) / 0.01
      if (Math.abs(d) / Math.max(steep || 0, 1) < 2.5 * reach) return true
    }
    return false
  })
  let [best, bd] = [null, reach]
  for (let i = 0; i < close.length; i++) for (let j = i + 1; j < close.length; j++) {
    const [a, b] = [close[i], close[j]]
    for (const [si, sj] of STARTS) {
      const at = solve(a, b, p.px + si * reach, p.py + sj * reach, pap, 4 * reach)
      if (!at) continue
      const d = Math.hypot(at[0] - p.px, at[1] - p.py)
      if (!(d < bd)) continue
      let [x, y] = [pap.x(at[0]), pap.y(at[1])]
      const slack = 1e-6 * Math.abs(pap.x(1) - pap.x(0))
      if (!within(a, x, y, slack) || !within(b, x, y, slack)) continue
      // what is known exactly stays so
      for (const o of [a, b]) if (o.v != null) x = o.v
      const f = a.f || b.f
      const flat = [a, b].find((o) => o.level != null)
      if (flat) y = flat.level
      else if (f && [a, b].some((o) => o.v != null)) y = f(x)
      bd = d
      best = { x, y, of: [a, b] }
    }
  }
  return best
}
const STARTS = [[0, 0], [-0.6, 0], [0.6, 0], [0, -0.6], [0, 0.6]]
// the two axes themselves
export const ZEROS = [{ v: 0 }, { f: () => 0, level: 0 }]
