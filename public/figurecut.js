// Cutting and sizing a finished figure where it stands in the answer (public/placing.js). No DOM.
// A graph is cut on its axes: an end moves by whole steps and the paper with it, so a square keeps its size and the
// numbers stay in the picture. Nothing drawn is changed, so pulling the edge out again brings it back.
// Stretched, a graph shows the same on more paper: only the size of its axes changes, so lines and words keep theirs.
// Any other figure is cut at the edge of its page (`crop`), which the page itself outlives.
import { UNIT, isGraph, multiples, stepOf } from './figure.js'

const PAD = 14 // round the page, as in figure.js
export const SIDES = { l: 'xmin', r: 'xmax', b: 'ymin', t: 'ymax' }
const round = (v) => Number(v.toPrecision(12))
const axesOf = (f) => (isGraph(f) ? f.items.find((i) => i.t === 'axes') : null)

export const wholePage = (f) => [0, 0, f.w * UNIT + 2 * PAD, f.h * UNIT + 2 * PAD]
// the size a figure is shown at when there is room, in pixels
export function shownSize(f) {
  const [, , w, h] = f.crop || wholePage(f)
  return [Math.round(w * (f.k || 1)), Math.round(h * (f.k || 1))]
}
export const MIN_K = 0.4
export const MAX_K = 2.5
export function sized(f, k) {
  const out = { ...f, k: Math.round(Math.max(MIN_K, Math.min(MAX_K, k)) * 1000) / 1000 }
  if (out.k === 1) delete out.k
  return out
}

// The same graph on paper of another size: as wide and as high as asked for, in pixels of the page, words and lines as
// they are. What is around the axes stays, so `crop` follows without measuring (it is measured again at the end).
// One scale on both axes stays one scale. -> null for a figure that is no graph
export const LEAST = [4, 3] // units of paper
export function stretched(f, width, height) {
  const a = axesOf(f)
  if (!a) return null
  const [x, y, cw, ch] = f.crop || wholePage(f)
  const k = f.k || 1
  const paper = (px, whole, own, least, most) => {
    const v = own + (px / k - whole) / UNIT
    return Math.abs(px / k - whole) < 1 ? own : Math.round(Math.max(least, Math.min(most, v)) * 100) / 100
  }
  let w = paper(width, cw, a.w, Math.min(a.w, LEAST[0]), 58 - a.x)
  let h = paper(height, ch, a.h, Math.min(a.h, LEAST[1]), 38 - a.y)
  if (a.eq) {
    const s = Math.abs(w / a.w - 1) > Math.abs(h / a.h - 1) ? w / a.w : h / a.h
    const most = Math.min((58 - a.x) / a.w, (38 - a.y) / a.h)
    const t = Math.min(most, s)
    ;[w, h] = [a.w * t, a.h * t].map((v) => Math.round(v * 100) / 100)
  }
  const [dw, dh] = [w - a.w, h - a.h]
  return { ...f, w: f.w + dw, h: f.h + dh, crop: [x, y, cw + dw * UNIT, ch + dh * UNIT].map(Math.round), items: f.items.map((i) => (i === a ? { ...a, w, h } : i)) }
}

// How far the ends of the axes lie inside the picture, in its own pixels: the edges a graph is cut at
export function edgesOf(f) {
  const a = axesOf(f)
  if (!a) return { l: 0, r: 0, t: 0, b: 0 }
  const [x, y, w, h] = f.crop || wholePage(f)
  const [l, b] = [PAD + a.x * UNIT, PAD + (f.h - a.y) * UNIT]
  return { l: l - x, r: x + w - l - a.w * UNIT, t: b - a.h * UNIT - y, b: y + h - b }
}

// The places an edge can go to: [{ by, value }]. `by` is how far the edge moves in the picture's own pixels, outwards
// is positive. One of them is 0: where it is now.
const MOST = 30 // steps out at a time
export function stopsOf(f, side) {
  const a = axesOf(f)
  if (!a) return null
  const across = side === 'l' || side === 'r'
  const [lo, hi] = across ? [a.xmin, a.xmax] : [a.ymin, a.ymax]
  const step = stepOf(a, across ? 'x' : 'y')
  const one = ((across ? a.w : a.h) * UNIT) / (hi - lo)
  const low = side === 'l' || side === 'b'
  const at = low ? lo : hi
  // two steps at least are left, and the page has an end
  const room = ((across ? 58 : 38) - (across ? a.w : a.h)) * UNIT
  const [from, to] = low ? [lo - step * MOST, hi - 2 * step] : [lo + 2 * step, hi + step * MOST]
  const out = multiples(from, to, step)
    .map((v) => ({ value: round(v), by: (low ? at - v : v - at) * one }))
    .filter((s) => s.by <= room && Math.abs(s.by) > 0.5)
  return [...out, { value: at, by: 0 }].sort((p, q) => p.by - q.by)
}
export const nearest = (stops, by) => stops.reduce((m, s) => (Math.abs(s.by - by) < Math.abs(m.by - by) ? s : m))

// The graph with one end somewhere else. The caller measures its `crop` again.
export function cutGraph(f, side, value) {
  const key = SIDES[side]
  const items = f.items.map((it) => {
    if (it.t !== 'axes' || it[key] === value) return it
    const a = { ...it, [key]: value, set: [...new Set([...(it.set || []), key])] }
    if (side === 'l' || side === 'r') a.w = (it.w * (a.xmax - a.xmin)) / (it.xmax - it.xmin)
    else a.h = (it.h * (a.ymax - a.ymin)) / (it.ymax - it.ymin)
    // the squares stay as they are, also where a fresh graph of this width would get others
    const [k, axis] = side === 'l' || side === 'r' ? ['sx', 'x'] : ['sy', 'y']
    const step = stepOf(it, axis)
    if (Math.abs(stepOf(a, axis) - step) > step * 1e-6) a[k] = step
    return a
  })
  const [was, now] = [f.items, items].map((l) => l.find((i) => i.t === 'axes'))
  return { ...f, items, w: f.w + now.w - was.w, h: f.h + now.h - was.h }
}

// Any other figure: `by` in the picture's own pixels, never past its page and never to nothing
export function cutPage(f, side, by) {
  const whole = wholePage(f)
  const [x, y, w, h] = f.crop || whole
  const box = [Math.min(whole[0], x), Math.min(whole[1], y), Math.max(whole[2], x + w), Math.max(whole[3], y + h)]
  let [l, t, r, b] = [x, y, x + w, y + h]
  if (side === 'l') l = Math.min(Math.max(l - by, box[0]), r - 48)
  if (side === 'r') r = Math.max(Math.min(r + by, box[2]), l + 48)
  if (side === 't') t = Math.min(Math.max(t - by, box[1]), b - 48)
  if (side === 'b') b = Math.max(Math.min(b + by, box[3]), t + 48)
  return { ...f, crop: [l, t, r - l, b - t].map(Math.round) }
}
// how far an edge can go: [inwards (negative), outwards]
export function reachOf(f, side) {
  const [, , w, h] = f.crop || wholePage(f)
  const across = side === 'l' || side === 'r'
  const far = (by) => {
    const [, , w2, h2] = cutPage(f, side, by).crop
    return across ? w2 - w : h2 - h
  }
  return [far(-1e4), far(1e4)]
}
