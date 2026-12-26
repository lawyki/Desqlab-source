// A line of the calculator, or a formula of the answer, as a graph (public/figure.js): f(x) = x^2 − 3x, y = 2x + 1,
// s(t) = v_0 t + ½at². The letters that the lines before it give a value become the graph's own letters, with their
// sliders. What is read and drawn is public/realfn.js; the paper shows where something happens: zeros, turning points.
// No DOM: shared by the page and the tests.

import * as R from './realfn.js'
import * as F from './figure.js'
import { scale } from './sheet.js'

const LETTER = '(?:[A-Za-zΑ-Ωα-ω]|\\\\[a-z]+)(?:_\\{?[A-Za-z0-9]+\\}?)?'
const bare = (tex) =>
  String(tex || '')
    .replace(/\\left(?![a-z])|\\right(?![a-z])/g, '')
    .replace(/\\cdot(?![a-z])/g, '*')
    .replace(/\\[ ,;:!]/g, ' ')
    .replace(/\\quad[\s\S]*$/, '') // ", x ≠ 1" after a result
    .replace(/[,;\s]+$/, '')
    .trim()

// "f(x) = x^2" -> { name, x, f }; "y = 2x", "x^2 − 3x" too. null when it is no function of one letter.
function functionOf(tex, given) {
  const t = bare(tex)
  if (!t || t.length > R.MAX_FORMULA || /[<>]|\\(?:le|ge|ne|approx|lor|vee|Right|Left)/.test(t)) return null
  const sides = t.split('=')
  const def = new RegExp(`^(${LETTER})('*)\\(\\s*([A-Za-zα-ω])\\s*\\)$`).exec(sides[0].trim())
  let [name, x, body] = ['y', '', t]
  if (sides.length > 1) {
    if (def) [name, x] = [def[1] + def[2], def[3]]
    else if (new RegExp(`^${LETTER}$`).test(sides[0].trim())) name = sides[0].trim()
    else return null
    body = sides[1].trim()
  }
  if (!body) return null
  // the letter it goes by: the one it names, else x or t, else the only one without a value
  let letters
  try {
    letters = R.lettersOf(body, x || 'x', '')
  } catch {
    return null
  }
  if (!x) {
    const free = letters.filter((l) => !(l in given))
    x = /x/.test(body.replace(/\\[a-z]+/g, '')) ? 'x' : free.includes('t') ? 't' : free.length === 1 && free[0].length === 1 ? free[0] : ''
    if (!x) return null
    letters = letters.filter((l) => l !== x)
  }
  if (name.replace(/'/g, '') === x) return null
  return { name, x, f: body, letters: letters.filter((l) => l !== x) }
}

// a = 3 in the lines before it -> { a: 3 }
export function valuesIn(texs) {
  const out = {}
  for (const tex of texs || []) {
    const m = new RegExp(`^(${LETTER})\\s*:?=\\s*(.+)$`).exec(bare(tex))
    if (!m) continue
    const key = m[1].replace(/[{}]/g, '')
    if (!R.isParam(key)) continue
    for (const side of m[2].split(/=|\\approx/)) {
      try {
        const v = R.read(side.trim(), 'x', '').at(0)
        if (Number.isFinite(v) && v === R.read(side.trim(), 'x', '').at(1)) {
          out[key] = v
          break
        }
      } catch {}
    }
  }
  return out
}

// what is worth seeing of a function: from where to where, and the values there
function window_(at, time) {
  const wide = 10
  const n = 800
  const xs = Array.from({ length: n + 1 }, (_, i) => (time ? 0 : -wide) + (i * (time ? wide : 2 * wide)) / n)
  const ys = xs.map((x) => at(x))
  const marks = []
  for (let i = 1; i < n; i++) {
    const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]]
    if (![a, b, c].every(Number.isFinite)) continue
    if (b === 0 || a * b < 0) marks.push(xs[i])
    if ((b - a) * (c - b) < 0) marks.push(xs[i])
  }
  let [lo, hi] = [time ? 0 : -5, time ? 5 : 5]
  // sin x has marks all the way: then the middle is enough
  if (marks.length && marks.length < 9) {
    const [a, b] = [Math.min(0, ...marks), Math.max(0, ...marks)]
    const room = Math.max(1, (b - a) * 0.35)
    ;[lo, hi] = [time ? 0 : Math.floor(a - room), Math.ceil(b + room)]
  }
  const seen = ys.filter((y, i) => xs[i] >= lo && xs[i] <= hi && Number.isFinite(y)).sort((a, b) => a - b)
  if (!seen.length) return null
  // the turning points are always in sight; a pole or a steep end is cut
  const near = marks.filter((x) => x >= lo && x <= hi).map(at).filter(Number.isFinite)
  const mid = [seen[Math.floor(seen.length * 0.12)], seen[Math.ceil(seen.length * 0.88) - 1]]
  return { xs: [lo, hi], ys: [Math.min(0, mid[0], ...near), Math.max(0, mid[1], ...near)] }
}

// tex: the line; also: other readings of it, tried when it can't be drawn as it is (its result); before: the lines and
// formulas in front of it; into: a graph that it is added to when it goes by the same letter.
// -> a figure, or null
export function graphOfTex(tex, { also = [], before = [], into = null } = {}) {
  const given = valuesIn(before)
  for (const t of [tex, ...also]) {
    const q = functionOf(t, given)
    if (!q) continue
    const par = Object.fromEntries(q.letters.map((l) => [l, given[l] ?? 1]))
    let r
    try {
      r = R.read(q.f, q.x, q.name, par)
    } catch {
      continue
    }
    if (r.vertical != null) continue
    const plainName = /^[A-Za-zΑ-Ωα-ω]$/.test(q.name) ? q.name : 'y'
    const f = `${q.name === 'y' || plainName !== q.name ? '' : `${q.name} = `}${q.f}`
    const p = q.letters.map((l) => [l, par[l], Math.min(-5, Math.floor(par[l] * 2)), Math.max(5, Math.ceil(par[l] * 2))])
    const old = into && F.clean(into)
    if (old && F.isGraph(old)) {
      const ax = old.items.find((i) => i.t === 'axes')
      const curves = old.items.filter((i) => i.t === 'curve')
      if (R.varOf(ax.xl) === q.x && curves.length < 6) {
        if (curves.some((c) => c.f === f)) return old
        ax.p = [...(ax.p || []), ...p.filter(([l]) => !ax.p?.some((o) => o[0] === l))]
        const at = old.items.findLastIndex((i) => i.t === 'curve' || i.t === 'axes')
        old.items.splice(at + 1, 0, { t: 'curve', id: `c${curves.length + 1}`, axes: ax.id, f })
        return F.clean(old)
      }
    }
    const see = window_(r.at, q.x === 't')
    if (!see) continue
    const [sx, sy] = [scale(see.xs), scale(see.ys)]
    return F.clean({
      v: 1, w: 16.5, h: 10.6,
      items: [
        { t: 'axes', id: 'ax', graph: true, x: 1.8, y: 1.2, w: 12, h: 8, xl: q.x, yl: plainName, xmin: sx.min, xmax: sx.max, sx: sx.step, ymin: sy.min, ymax: sy.max, sy: sy.step, ...(p.length ? { p } : {}) },
        { t: 'curve', id: 'c1', axes: 'ax', f },
      ],
    })
  }
  return null
}
