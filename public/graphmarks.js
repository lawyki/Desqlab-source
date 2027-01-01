// What is worth pointing at on a graph: where a function is zero, turns, or meets another one. The graph builder
// (public/graphui.js) shows them as quiet dots, and the pointer and a new point settle on them. Plain numbers, no DOM.

const STEPS = 600
const sign = Math.sign
// a place between a and b where f changes its sign; NaN when it jumps there instead (tan x, 1/x)
function cross(f, a, b) {
  let [fa, fb] = [f(a), f(b)]
  const most = Math.min(Math.abs(fa), Math.abs(fb))
  for (let i = 0; i < 70; i++) {
    const m = (a + b) / 2
    const fm = f(m)
    if (!Number.isFinite(fm)) return NaN
    if (fm === 0) return m
    if (sign(fm) === sign(fa)) (a = m), (fa = fm)
    else (b = m), (fb = fm)
  }
  return Math.min(Math.abs(fa), Math.abs(fb)) <= most ? (Math.abs(fa) < Math.abs(fb) ? a : b) : NaN
}
// the highest (up) or lowest place between a and b
function turn(f, a, b, up) {
  const s = up ? -1 : 1
  const r = (Math.sqrt(5) - 1) / 2
  let [c, d] = [b - r * (b - a), a + r * (b - a)]
  for (let i = 0; i < 60; i++) {
    if (s * f(c) < s * f(d)) b = d
    else a = c
    ;[c, d] = [b - r * (b - a), a + r * (b - a)]
  }
  return (a + b) / 2
}
// [{ x, y, kind: 'zero' | 'max' | 'min' }] of f between lo and hi, from the left
export function marksOf(f, lo, hi) {
  if (!(hi > lo)) return []
  const h = (hi - lo) / STEPS
  const xs = Array.from({ length: STEPS + 1 }, (_, i) => lo + i * h)
  const ys = xs.map((x) => f(x))
  const sizes = ys.filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b)
  if (!sizes.length) return []
  const size = sizes[Math.floor(sizes.length * 0.8)] || sizes.at(-1)
  if (!size) return [] // zero all along
  const tiny = size * 1e-9
  const out = []
  const add = (x, y, kind) => {
    if (!Number.isFinite(y)) return
    if (Math.abs(y) < tiny * 10) (y = 0), (kind = 'zero')
    if (out.some((m) => m.kind === kind && Math.abs(m.x - x) < h * 0.5)) return
    out.push({ x: Math.abs(x) < h * 1e-6 ? 0 : x, y, kind })
  }
  let way = 0 // up or down, as it was before a level step
  let from = 0
  const level = (i) => Math.abs(ys[i - 1]) < tiny || Math.abs(ys[i + 1]) < tiny // zero over a whole piece is no single zero
  for (let i = 0; i <= STEPS; i++) {
    const y = ys[i]
    if (!Number.isFinite(y)) {
      way = 0
      continue
    }
    if (Math.abs(y) < tiny && !level(i)) add(xs[i], 0, 'zero')
    if (!i || !Number.isFinite(ys[i - 1])) continue
    const p = ys[i - 1]
    if (p * y < 0 && Math.abs(p) >= tiny && Math.abs(y) >= tiny) {
      const x = cross(f, xs[i - 1], xs[i])
      if (Number.isFinite(x)) add(x, 0, 'zero')
    }
    const d = Math.abs(y - p) < tiny ? 0 : sign(y - p)
    if (d && way && d !== way) {
      const x = turn(f, xs[Math.max(0, from - 1)], xs[i], way > 0)
      const v = f(x)
      // at a pole it runs away the closer one looks
      if (Math.abs(v) <= 4 * Math.max(Math.abs(ys[from]), Math.abs(ys[Math.max(0, from - 1)]), Math.abs(y), size * 0.01)) add(x, v, way > 0 ? 'max' : 'min')
    }
    if (d) (way = d), (from = i)
  }
  // the step from one piece to the next is no top and no bottom
  const steps = (f.cuts || []).filter((c) => Math.abs(f(c - h * 1e-4) - f(c + h * 1e-4)) > size * 1e-2 || !Number.isFinite(f(c - h * 1e-4) + f(c + h * 1e-4)))
  return out.filter((m) => m.kind === 'zero' || !steps.some((c) => Math.abs(c - m.x) < h * 2)).sort((a, b) => a.x - b.x)
}
// where two functions meet
export const meetings = (f, g, lo, hi) => marksOf((x) => f(x) - g(x), lo, hi).filter((m) => m.kind === 'zero').map((m) => ({ x: m.x, y: f(m.x), kind: 'meet' })).filter((m) => Number.isFinite(m.y))
