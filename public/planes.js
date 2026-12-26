// The mathematics of the Two planes view (vizui.js draws it, and so does Lens): the dots of the grid for a view of
// the z-plane, and the view of the w-plane that follows it. No DOM. Tests: test/planes.test.mjs.
//
// A view is { cx, cy, r }: its centre and its half-height. aspect: width / height of its box.
// The dots stand at fixed places of the plane (whole numbers of steps from 0), so the grid moves with the plane when
// the view is dragged. kind: 0 Re on a mark, 1 Re between, 2 Im on a mark, 3 Im between.

import { tickStep } from './cplx.js'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// Around 0 the grid is a patch with room about it, so that its picture can be followed as a whole. Away from 0 it
// covers the view. How far from 0 (0 to 1):
const away = (view) => clamp(Math.hypot(view.cx, view.cy) / (0.3 * view.r), 0, 1)

const collect = () => {
  const x = []
  const y = []
  const kind = []
  return {
    put(a, b, k) {
      x.push(a)
      y.push(b)
      kind.push(k)
    },
    done: () => ({ x: Float64Array.from(x), y: Float64Array.from(y), kind: Uint8Array.from(kind), n: x.length }),
  }
}

// lines of constant Re z and of constant Im z, a quarter of a mark apart
export function gridDots(view, aspect) {
  const g = tickStep(view.r) / 4
  const u = away(view)
  const patch = 0.9 * view.r * Math.min(1, aspect)
  const span = (c, half) => {
    const e = patch + (half + g - patch) * u
    return [Math.ceil((c - e) / g - 1e-6), Math.floor((c + e) / g + 1e-6)]
  }
  const [x0, x1] = span(view.cx, view.r * aspect)
  const [y0, y1] = span(view.cy, view.r)
  const out = collect()
  for (let a = x0; a <= x1; a++) for (let b = 6 * y0; b <= 6 * y1; b++) out.put(a * g, (b * g) / 6, a % 4 === 0 ? 0 : 1)
  for (let a = y0; a <= y1; a++) for (let b = 6 * x0; b <= 6 * x1; b++) out.put((b * g) / 6, a * g, a % 4 === 0 ? 2 : 3)
  return out.done()
}

// circles about 0 (kind 2 on a mark, 3 between) and rays (kind 0, 1), for maps like 1/z and the Möbius maps of the
// disc, which carry circles to circles. The rays are 15° apart, and closer when the view is far from 0 for its size.
export function roundDots(view, aspect) {
  const g = tickStep(view.r) / 4
  const u = away(view)
  const d = Math.hypot(view.cx, view.cy)
  const hw = view.r * aspect
  const half = Math.hypot(hw, view.r) + g
  const patch = 0.92 * view.r * Math.min(1, aspect)
  const last = Math.max(4, Math.floor((d + patch + (half - patch) * u) / g + 1e-6))
  const first = Math.max(1, Math.ceil((d - half) / g))
  const seen = (x, y) => u === 0 || (Math.abs(x - view.cx) <= hw + g && Math.abs(y - view.cy) <= view.r + g)
  // the directions in which the view is seen from 0
  const mid = Math.atan2(view.cy, view.cx)
  const open = d > half ? Math.asin(half / d) : Math.PI
  const turns = (count, each) => {
    const step = (2 * Math.PI) / count
    if (open === Math.PI) for (let j = 0; j < count; j++) each(j * step, j)
    else for (let j = Math.ceil((mid - open) / step); j <= Math.floor((mid + open) / step); j++) each(j * step, j)
  }
  const out = collect()
  for (let a = first; a <= last; a++) {
    turns(Math.max(24, 16 * a), (t) => {
      const x = a * g * Math.cos(t)
      const y = a * g * Math.sin(t)
      if (seen(x, y)) out.put(x, y, a % 4 === 0 ? 2 : 3)
    })
  }
  let rays = 24
  while ((2 * Math.PI * d) / rays > 0.45 * view.r) rays *= 2
  const major = rays === 24 ? 3 : 4
  turns(rays, (t, j) => {
    for (let b = Math.max(1, 6 * (first - 1)); b <= 6 * last; b++) {
      const x = ((b * g) / 6) * Math.cos(t)
      const y = ((b * g) / 6) * Math.sin(t)
      if (seen(x, y)) out.put(x, y, j % major === 0 ? 0 : 1)
    }
  })
  return out.done()
}

// The view of the w-plane for a view of the z-plane. At home (0 in the middle, half-height homeR) it is the one picked
// for the function: 0 in the middle, half-height wr. As the left view zooms or moves away, it goes over to the place
// where f carries what the left view shows, so the picture never leaves the plane.
const SIDE = 15
export function imageView(fn, view, aspect, homeR, wr) {
  const far = clamp(Math.max(Math.abs(Math.log2(view.r / homeR)), Math.hypot(view.cx, view.cy) / homeR), 0, 1)
  const u = far * far * (3 - 2 * far)
  if (u === 0) return { cx: 0, cy: 0, r: wr }
  const n = SIDE * SIDE
  const x = new Float64Array(n)
  const y = new Float64Array(n)
  const re = new Float64Array(n)
  const im = new Float64Array(n)
  for (let j = 0; j < n; j++) {
    x[j] = view.cx + ((j % SIDE) / (SIDE - 1) - 0.5) * 1.8 * view.r * aspect
    y[j] = view.cy + (Math.floor(j / SIDE) / (SIDE - 1) - 0.5) * 1.8 * view.r
  }
  fn.many(x, y, n, re, im)
  const keep = []
  for (let j = 0; j < n; j++) if (Number.isFinite(re[j]) && Number.isFinite(im[j]) && Math.hypot(re[j], im[j]) < 1e12) keep.push(j)
  if (!keep.length) return { cx: 0, cy: 0, r: wr }
  // the middle and the size of most of it: a pole in the view sends a few points very far
  const rank = (list, q) => list.sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(q * list.length))]
  const cx = rank(keep.map((j) => re[j]), 0.5)
  const cy = rank(keep.map((j) => im[j]), 0.5)
  let r = 1.3 * rank(keep.map((j) => Math.max(Math.abs(re[j] - cx) / aspect, Math.abs(im[j] - cy))), 0.85)
  if (!(r > 1e-9 * Math.max(view.r, Math.hypot(cx, cy)))) r = view.r // (a constant)
  return { cx: u * cx, cy: u * cy, r: Math.exp(Math.log(wr) + u * (Math.log(r) - Math.log(wr))) }
}
