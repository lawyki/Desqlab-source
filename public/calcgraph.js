// A line of the calculator, or a formula of the answer, as a graph (public/figure.js): f(x) = x^2 − 3x, y = 2x + 1,
// s(t) = v_0 t + ½at². The letters that the lines before it give a value become the graph's own letters, with their
// sliders. What is read and drawn is public/realfn.js; the paper shows where something happens: zeros, turning points.
// No DOM: shared by the page and the tests.

import * as R from './realfn.js'
import * as F from './figure.js'
import { scale } from './sheet.js'
import { scan } from './units.js'
import { quantityOf } from './quantities.js'

const LETTER = '(?:[A-Za-zΑ-Ωα-ω]|\\\\[a-z]+)(?:_\\{?[A-Za-z0-9]+\\}?)?'
const bare = (tex) =>
  String(tex || '')
    .replace(/\\left(?![a-z])|\\right(?![a-z])/g, '')
    .replace(/\\cdot(?![a-z])/g, '*')
    .replace(/\\[ ,;:!]/g, ' ')
    .replace(/\\quad[\s\S]*$/, '') // ", x ≠ 1" after a result
    .replace(/[,;\s]+$/, '')
    .trim()

// max(y(t), t, 0, 5s) is a value, and m · a · x to whoever reads its letters
const COMMAND = /(?:^|=)\s*(?:\\operatorname\{)?\\?(?:max|min|solve|factor|expand|diff)\s*\}?\s*\(/
const VALUE = /(?:^|=)\s*(?:\\operatorname\{)?\\?(?:max|min|solve)\s*\}?\s*\(/

// solve(v' = …, v(0) = 0): what came out is a function, whose numbers are drawn without their units
const RATE = /'|\\frac\{\s*d[^{}]*(?:\{2\})?[^{}]*\}\{\s*d/
const BY = /\\d?frac\s*(?:\{\s*d(?:\^(?:\{\d\}|\d))?\s*\}|d)\s*(?:\{\s*d|d)\s*\\?[A-Za-zΑ-Ωα-ω]/ // d/dx, d²/dt²
const ONE = '\\(1\\)(?:\\^(?:\\{-?\\d+\\}|\\d))?'
const ONES = `${ONE}(?:(?:\\s|\\\\ |\\\\cdot(?![a-z]))*${ONE})*`
const AMOUNT = new RegExp(`(\\d)\\\\ (?:\\\\frac\\{(?:1|${ONES})\\s*\\}\\{${ONES}\\s*\\}|${ONES})`, 'g')
function solved(tex, result) {
  const r = String(result || '').replace(/^(?:\\quad|=|\s)+/, '').split(/\\lor/)[0]
  const head = /^([^=]*?):?=\s*\\(?:operatorname|solve)/.exec(tex)?.[1]
  const plain = scan(r, false, null, true).filter((x) => x.kind === 'unit').reduceRight((s, x) => `${s.slice(0, x.from)}(1)${s.slice(x.to)}`, r).replace(AMOUNT, '$1')
  return head ? `${head}=${plain}` : plain
}

// is x a letter of the formula itself, and not only of an integral or a sum in it
const isFree = (body) => R.lettersOf(body.replace(/\\[a-z]+|x/g, (m) => (m === 'x' ? 'q' : m)), 't', '').includes('q')

// "f(x) = x^2" -> { name, x, f }; "y = 2x", "x^2 − 3x" too. null when it is no function of one letter.
function functionOf(tex, given) {
  const t = bare(tex).replace(':=', '=')
  if (!t || t.length > R.MAX_FORMULA || /[<>]|\\(?:le|ge|ne|approx|lor|vee|Right|Left)/.test(t) || COMMAND.test(t)) return null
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
    x = /x/.test(body.replace(/\\[a-z]+/g, '')) && isFree(body) ? 'x' : free.includes('t') ? 't' : free.length === 1 && free[0].length === 1 ? free[0] : ''
    if (!x) return null
    letters = letters.filter((l) => l !== x)
  }
  if (name.replace(/'/g, '') === x) return null
  return { name, x, f: body, letters: letters.filter((l) => l !== x) }
}

// a := 3 in the lines before it, or a = 3 in the task -> { a: 3 }
export function valuesIn(texs) {
  const out = {}
  for (const b of texs || []) {
    const m = new RegExp(`^(${LETTER})\\s*${b.given ? ':?' : ':'}=\\s*(.+)$`).exec(bare(b.tex ?? b))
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

// a function with units, or one that the student has set: x_2(t) := 30m − ½gt² gives the graph of x_2(t), which follows
function ownGraph(tex, own) {
  const x = R.argOf(tex, own)
  const [, name] = /^([^(]*)\(/.exec(String(tex).replace(/\\left(?![a-z])/g, '')) || []
  if (!x || !name) return null
  const call = `${name.trim()}\\left(${x}\\right)`
  const axes = { xl: x, xu: quantityOf(x, '')?.units[0] || '', yl: name.trim().replace(/_.*/, ''), yu: '' }
  for (const f of [call, tex]) {
    const q = R.ownOf({ ...axes, u: own.u, d: own.set })
    if (!q) return null
    const par = Object.fromEntries(R.lettersOf(f, x, axes.yl, q).map((l) => [l, 1]))
    const r = R.tryRead(f, x, axes.yl, par, q)
    if (!r || r.vertical != null || !r.units) continue
    const see = window_(r.at, x === 't')
    if (!see) continue
    const [sx, sy] = [scale(see.xs), scale(see.ys)]
    const d = R.needed([f], x, axes.yl, q)
    const p = Object.keys(par).map((l) => [l, 1, -5, 5])
    return F.clean({
      v: 1, w: 16.5, h: 10.6,
      items: [
        { t: 'axes', id: 'ax', graph: true, x: 1.8, y: 1.2, w: 12, h: 8, ...axes, yu: r.units?.unit || '', u: own.u, d, xmin: sx.min, xmax: sx.max, sx: sx.step, ymin: sy.min, ymax: sy.max, sy: sy.step, ...(p.length ? { p } : {}) },
        { t: 'curve', id: 'c1', axes: 'ax', f },
      ],
    })
  }
  return null
}

// tex: the line; also: other readings of it, tried when it can't be drawn as it is (its result); before: the lines and
// formulas in front of it; into: a graph that it is added to when it goes by the same letter.
// own: { u, set } as the graph builder has it: then units are read, and what is set there is drawn by its name
// -> a figure, or null
export function graphOfTex(tex, { also = [], before = [], into = null, own = null } = {}) {
  if (BY.test(tex) && !VALUE.test(bare(tex))) {
    // x'(t) = d/dt (x(t)) = …: what it is worked out to, never d as a letter
    const [first, ...sides] = String(tex).split(/:?=/)
    const head = BY.test(first) ? '' : `${first}=`
    for (const r of [...sides, ...also].filter((r) => r.trim() && !BY.test(r))) {
      const made = graphOfTex(head + solved('', r), { before, into, own })
      if (made) return made
    }
    return null
  }
  const named = own?.u && !into && ownGraph(tex, own) // in maths the values become sliders
  if (named) return named
  const moves = VALUE.test(bare(tex)) && /solve/.test(tex) && RATE.test(tex)
  if (VALUE.test(bare(tex)) && !moves) return null // its result is no function either
  const given = valuesIn(before)
  for (const t of moves ? also.map((r) => solved(tex, r)) : [tex, ...also]) {
    const q = functionOf(t, given)
    if (!q) continue
    const old = into && F.clean(into)
    const ax = old && F.isGraph(old) ? old.items.find((i) => i.t === 'axes') : null
    // in physics units and constants are what they are, and only the rest are letters
    const units = own?.u && { xl: q.x, xu: ax?.xu || quantityOf(q.x, '')?.units[0] || '', yl: q.name, yu: ax?.yu || '', u: 1, d: own.set }
    const phys = units && R.ownOf(units)
    const letters = phys ? R.lettersOf(q.f, q.x, q.name, phys) : q.letters
    const par = Object.fromEntries(letters.map((l) => [l, given[l] ?? 1]))
    let r
    try {
      r = R.read(q.f, q.x, q.name, par, phys)
    } catch {
      continue
    }
    if (r.vertical != null) continue
    const plainName = /^[A-Za-zΑ-Ωα-ω]$/.test(q.name) ? q.name : 'y'
    const f = `${q.name === 'y' || plainName !== q.name ? '' : `${q.name} = `}${q.f}`
    const p = letters.map((l) => [l, par[l], Math.min(-5, Math.floor(par[l] * 2)), Math.max(5, Math.ceil(par[l] * 2))])
    if (ax) {
      const curves = old.items.filter((i) => i.t === 'curve')
      if (R.varOf(ax.xl) === q.x && curves.length < 6) {
        if (curves.some((c) => c.f === f)) return old
        if (phys) Object.assign(ax, { u: 1, d: R.needed([...curves.map((c) => c.f), f], q.x, ax.yl, R.ownOf({ ...units, d: R.allSet(own.set, ax.d) })) })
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
        { t: 'axes', id: 'ax', graph: true, x: 1.8, y: 1.2, w: 12, h: 8, xl: q.x, yl: plainName, ...(phys ? { xu: r.units?.dim?.some(Boolean) ? units.xu : '', yu: r.units?.unit || '', u: 1, d: R.needed([f], q.x, plainName, phys) } : {}), xmin: sx.min, xmax: sx.max, sx: sx.step, ymin: sy.min, ymax: sy.max, sy: sy.step, ...(p.length ? { p } : {}) },
        { t: 'curve', id: 'c1', axes: 'ax', f },
      ],
    })
  }
  return null
}
