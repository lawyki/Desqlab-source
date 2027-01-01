// The pen is held still at the end of a stroke: which clean shape did the hand mean? No DOM, all in pixels.
//   cleaned(stroke) -> { k: 'seg', p: [a, b] } | { k: 'round', o, rx, ry } | { k: 'rect', p: [a, c] }
//                    | { k: 'poly', p: [corners] } | null when it is none of these: then it stays as it was drawn
import { simplify } from './graphgeo.js'

const far = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1])
const longOf = (pts) => pts.reduce((sum, p, k) => (k ? sum + far(pts[k - 1], p) : 0), 0)
// n places at even distances along a line
export function evenly(pts, n = 64) {
  const step = longOf(pts) / (n - 1)
  const out = [pts[0]]
  let left = step
  for (let k = 1; k < pts.length && step > 0; k++) {
    let a = pts[k - 1]
    for (let d = far(a, pts[k]); d >= left && out.length < n - 1; d = far(a, pts[k])) {
      a = [a[0] + ((pts[k][0] - a[0]) * left) / d, a[1] + ((pts[k][1] - a[1]) * left) / d]
      out.push(a)
      left = step
    }
    left -= far(a, pts[k])
  }
  while (out.length < n) out.push(pts.at(-1))
  return out
}
const offLine = (p, a, b) => {
  const d = [b[0] - a[0], b[1] - a[1]]
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2 || 1)))
  return far(p, [a[0] + d[0] * t, a[1] + d[1] * t])
}
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length

export function cleaned(stroke) {
  const [a, b] = [stroke[0], stroke.at(-1)]
  const [xs, ys] = [stroke.map((p) => p[0]), stroke.map((p) => p[1])]
  const [l, r, t, u] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const size = Math.hypot(r - l, u - t)
  if (stroke.length < 2 || size < 24) return null
  const long = longOf(evenly(stroke, 24)) // (the hand shakes)
  const chord = far(a, b)
  if (long < 1.15 * chord && stroke.every((p) => offLine(p, a, b) <= Math.max(4, 0.06 * chord))) return { k: 'seg', p: [a, b] }
  if (chord > 0.25 * size || long < 2 * size * 0.8) return null
  const loop = evenly([...stroke, a])
  const [o, rx, ry] = [[(l + r) / 2, (t + u) / 2], (r - l) / 2, (u - t) / 2]
  if (Math.min(rx, ry) < 8) return null
  const round = Math.sqrt(mean(loop.map((p) => (Math.hypot((p[0] - o[0]) / rx, (p[1] - o[1]) / ry) - 1) ** 2)))
  if (round < 0.095) {
    const one = (rx + ry) / 2
    return Math.abs(rx - ry) < 0.2 * one ? { k: 'round', o, rx: one, ry: one } : { k: 'round', o, rx, ry }
  }
  // the corners: from the place farthest out, which is one for sure
  const at = loop.reduce((best, p, k) => (far(p, o) > far(loop[best], o) ? k : best), 0)
  const turned = [...loop.slice(at), ...loop.slice(1, at + 1)]
  let p = simplify(turned, 0.075 * size).slice(0, -1)
  p = p.filter((q, k) => far(q, p[(k + 1) % p.length]) > 0.14 * size)
  if (p.length < 3 || p.length > 6) return null
  const side = (q) => Math.min(...p.map((c, k) => offLine(q, c, p[(k + 1) % p.length])))
  if (mean(loop.map(side)) > 0.035 * size) return null
  const upright = p.length === 4 && p.every((c, k) => {
    const d = p[(k + 1) % 4]
    return Math.min(Math.abs(d[0] - c[0]), Math.abs(d[1] - c[1])) < 0.2 * far(c, d)
  })
  return upright ? { k: 'rect', p: [[l, t], [r, u]] } : { k: 'poly', p }
}
