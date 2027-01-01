// The label of a fit on a graph: which line it is, its equation, and what the student chose to stand with it. It is laid
// out here once, for the picture in the answer (public/figure.js) and the builder's paper (public/graphpaper.js). No DOM.

import { nearText, texOf, formOf, lettersFor, unitOfPart, numTex } from './curvefit.js'
import { paramTex } from './realfn.js'

// what can be said, in the order it stands there: c0, c1 … are the numbers of the equation
const SAID = ['eq', 'form', 'c0', 'c1', 'c2', 'c3', 'c4', 'r2', 'r']
// (an older graph has only `true`: its equation and R²)
export const cleanSays = (raw) => {
  const out = raw === true ? ['eq', 'r2'] : Array.isArray(raw) ? SAID.filter((k) => raw.includes(k)) : []
  return out.length ? out : null
}
// a line through the origin is stored as a kind of its own
const asKind = (fit) => (fit.k === 'line' && !fit.fix && fit.pin && !fit.pin[0] && !fit.pin[1] ? { ...fit, k: 'origin', c: [fit.c[0]] } : fit)
// The equation says what the axis shows: h = 4,85t² where t² stands across. (A written function can only have a letter there.)
const PLAIN = /^[A-Za-zΑ-Ωα-ωΔ]{1,2}(?:_\w+|_\{\w+\})?$/
const SUPS = { '²': '^2', '³': '^3' }
export function nameTex(label) {
  const t = String(label || 'x').replace(/[²³]/g, (m) => SUPS[m])
  if (PLAIN.test(t)) return paramTex(t.replace(/[{}]/g, ''))
  const [, of, up] = /^(.+?)\^\{?(-?\d)\}?$/.exec(t) || []
  if (of && PLAIN.test(of)) return `${paramTex(of.replace(/[{}]/g, ''))}^{${up}}`
  return `\\text{${t.replace(/[\\{}$^_]/g, ' ')}}`
}
// write(x): the right side for a letter x (texOf, formOf)
export function onAxis(label, write) {
  const x = nameTex(label)
  const whole = /\^|\\text/.test(x) ? `\\left(${x}\\right)` : x
  return write('§').replace(/§(?=\^)/g, () => whole).replace(/§/g, () => (/^\\text\{.*[/ +-]/.test(x) ? whole : x))
}
// the letters of its numbers, none of which means something else on this graph
export const fitLetters = (fit, a) => lettersFor(asKind(fit).k, a.xl, a.yl, ...(a.p || []).map((q) => q[0]))

// everything that could stand on it now: [{ id, tex }] for the equations, [{ id, left, right }] for the rest
export function sayings(fit, near, a) {
  const f = asKind(fit)
  const [y, letters] = [nameTex(a.yl), fitLetters(fit, a)]
  const near_ = (v) => nearText(v).replace('.', '{,}')
  const unit = (i) => {
    const u = unitOfPart(f.k, i, a.xu, a.yu)
    return u ? `\\ \\text{${u.replace(/[\\{}$]/g, '')}}` : ''
  }
  return [
    { id: 'eq', tex: `${y}=${onAxis(a.xl, (x) => texOf(f, x, 3))}` },
    { id: 'form', tex: `${y}=${onAxis(a.xl, (x) => formOf(f, x, letters))}` },
    ...f.c.flatMap((v, i) => (f.fix?.[i] === 0 ? [] : [{ id: `c${i}`, left: letters[i], right: numTex(v, 3) + unit(i) }])),
    ...(near ? [{ id: 'r2', left: 'R^{2}', right: near_(near.r2) }] : []),
    ...(near?.r != null ? [{ id: 'r', left: 'r', right: near_(near.r) }] : []),
  ]
}

// The label as pieces: { w, h, line: [x0, x1, y], rule: [x0, x1, y] | null, words: [{ tex, x, y }] } with y the baseline.
// measure(tex, size) -> { w, up, down }; null when nothing of what was chosen can be said
export function labelOf(fit, near, a, says, measure, size) {
  const all = sayings(fit, near, a).filter((q) => says.includes(q.id))
  if (!all.length) return null
  const [pad, gap] = [0.7 * size, 0.42 * size]
  const words = []
  const left = pad + 1.75 * size
  let [y, w] = [pad, 0]
  const set = (list) => {
    const m = list.map(([tex, x]) => ({ tex, x, ...measure(tex, size) }))
    const base = y + Math.max(0.72 * size, ...m.map((q) => q.up))
    for (const q of m) words.push({ tex: q.tex, x: q.x, y: base }), (w = Math.max(w, q.x + q.w))
    y = base + Math.max(0.24 * size, ...m.map((q) => q.down)) + gap
    return base
  }
  const heads = all.filter((q) => q.tex)
  const rows = all.filter((q) => !q.tex)
  for (const q of heads) set([[q.tex, left]])
  let rule = null
  if (heads.length && rows.length) (rule = y - gap / 2 + 0.1 * size), (y += 0.45 * size)
  // more than four stand in two columns, each with its signs under one another
  const high = rows.length > 4 ? Math.ceil(rows.length / 2) : rows.length
  const columns = [rows.slice(0, high), rows.slice(high)].filter((c) => c.length)
  let x = left
  const at = columns.map((c) => {
    const sign = x + Math.max(...c.map((q) => measure(q.left, size).w)) + 0.28 * size
    const end = sign + Math.max(...c.map((q) => measure(`=${q.right}`, size).w))
    const here = [x, sign]
    x = end + 1.5 * size
    return here
  })
  for (let i = 0; i < high; i++) set(columns.flatMap((c, k) => (c[i] ? [[c[i].left, at[k][0]], [`=${c[i].right}`, at[k][1]]] : [])))
  w += pad
  return { w, h: y - gap + pad, line: [pad, pad + 1.25 * size, words[0].y - 0.26 * size], rule: rule && [left, w - pad, rule], words }
}
// where it stands when it was put somewhere: its middle at a place of the axes, and never out of the frame
export const heldIn = (x, y, w, h, [l, t, r, b]) => [Math.max(l + 4, Math.min(r - 4 - w, x - w / 2)), Math.max(t + 4, Math.min(b - 4 - h, y - h / 2))]
