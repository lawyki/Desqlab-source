// What stands beside the spreadsheet (public/sheetui.js): which picture its columns make, their numbers, a table of how
// many there are, and the picture in the answer that follows the sheet. The view is sheet.v (cleanView in
// public/statfigure.js); without one it is guessed from the columns. A fit is never guessed. No DOM.

import * as S from './sheet.js'
import * as F from './figure.js'
import * as St from './stats.js'
import { cleanView, distOf, INTERVALS, MAX_BARS, sayOf, shareOf, statFigure, viewOf } from './statfigure.js'

const GRAPHS = ['points', 'joined', 'res']
const round = (v) => Number(v.toPrecision(10))
// "=AVERAGE(A1:A9)" under column A says something of the column and is not one of its values
const about = (text, c) => new RegExp(`^=.*\\$?${S.letterOf(c)}\\$?\\d+\\s*:`, 'i').test(text)

// the numbers of a column, each with its row
export const valuesOf = (sheet, c, at = S.values(sheet)) => (sheet.c[c] || []).flatMap((text, r) => (typeof at(c, r).v === 'number' && !about(text, c) ? [[at(c, r).v, r]] : []))
// the columns with something that can be counted: the same words more than once, or numbers
export const countable = (sheet, at = S.values(sheet)) => sheet.c.flatMap((cells, c) => (cells.filter(Boolean).length > 1 ? [c] : []))
const isWords = (sheet, c, at) => sheet.c[c].some((t, r) => t && typeof at(c, r).v !== 'number')

// the view with everything in it that was not said, or null when there is nothing to show
export function viewOfSheet(sheet, at = S.values(sheet)) {
  const v = sheet.v ? { ...sheet.v } : {}
  if (v.m === 'dist') return v
  const nums = S.numeric(sheet, at)
  const all = countable(sheet, at)
  const can = canShow(sheet, at)
  if (!can[v.m]) v.m = ['points', 'hist', 'bars'].find((m) => can[m])
  if (!v.m) return null
  if (GRAPHS.includes(v.m)) return { m: v.m }
  const words = all.filter((c) => isWords(sheet, c, at))
  const named = v.m === 'bars' || v.m === 'pie'
  if (!(named ? all : nums).includes(v.x) && !(v.m === 'box' && v.x === -1)) v.x = v.m === 'box' && nums.length > 1 ? -1 : named && words.length ? words[0] : nums[0] ?? all[0]
  // a column of words with numbers beside it: these say how many
  const counts = nums.filter((c) => c !== v.x && valuesOf(sheet, c, at).every(([n]) => n >= 0))
  if (v.x === -1 || (v.n !== -1 && !counts.includes(v.n))) v.n = v.x !== -1 && named && isWords(sheet, v.x, at) && counts.length ? counts[0] : -1
  return v
}
// which pictures the sheet can make
export function canShow(sheet, at = S.values(sheet)) {
  const nums = S.numeric(sheet, at).length
  const some = nums > 0
  return { points: nums > 1, joined: nums > 1, res: Boolean(nums > 1 && sheet.f?.k && S.fitted(sheet, at)?.fit), hist: some, box: some, cum: some, bars: countable(sheet, at).length > 0, pie: countable(sheet, at).length > 0, dist: true }
}

// the values of the view's column and how many of each: { xs, fs }
export function dataOf(sheet, v, at = S.values(sheet)) {
  const rows = valuesOf(sheet, v.x, at)
  if (!(v.n >= 0)) return { xs: rows.map((r) => r[0]), fs: null }
  const both = rows.map(([x, r]) => [x, at(v.n, r).v]).filter(([, n]) => typeof n === 'number' && n >= 0)
  return { xs: both.map((r) => r[0]), fs: both.map((r) => r[1]) }
}
// the classes of a histogram, or null when there are too many or too few
export function classesOf(sheet, v, at = S.values(sheet)) {
  const { xs, fs } = dataOf(sheet, v, at)
  return xs.length ? St.classes(xs, { fs, width: v.w, start: v.s }) : null
}
// widths that are easy to read and give a picture: 1 to 40 classes
export function widthsFor(sheet, v, at = S.values(sheet)) {
  const s = St.summary(dataOf(sheet, v, at).xs)
  if (!s || !(s.range > 0)) return []
  const out = []
  for (let e = Math.floor(Math.log10(s.range / 40)); e <= Math.ceil(Math.log10(s.range)) + 1; e++) for (const k of [1, 2, 2.5, 5]) {
    const w = round(k * 10 ** e)
    if (s.range / w <= 30 && w <= s.range * 1.01) out.push(w)
  }
  return out
}
// each value or word of a column and how often it comes: [[name, how many]]
export function countsOf(sheet, v, at = S.values(sheet)) {
  const n = new Map()
  const words = isWords(sheet, v.x, at)
  ;(sheet.c[v.x] || []).forEach((text, r) => {
    if (!text || about(text, v.x)) return
    const { v: x, bad } = at(v.x, r)
    const k = v.n >= 0 ? at(v.n, r).v : 1
    if (!bad && x !== '' && typeof k === 'number' && k >= 0) n.set(x, (n.get(x) || 0) + k)
  })
  const list = [...n]
  if (!words) list.sort((a, b) => a[0] - b[0])
  return list.map(([x, k]) => [typeof x === 'number' ? S.numberText(x, true) : x, round(k), x])
}

// the picture of the sheet: { figure, rows, some } (rows and some as graphOf in public/sheet.js), or { why } without one
export function pictureOf(sheet, at = S.values(sheet), v = viewOfSheet(sheet, at)) {
  if (!v) return null
  if (v.m === 'dist') {
    const edge = { le: { to: v.b }, ge: { from: v.a }, in: { from: v.a, to: v.b }, out: { from: v.a, to: v.b, out: true } }[v.i] || {}
    const figure = statFigure({ k: 'dist', d: v.d, p: v.p, ...edge, cum: v.cum, xl: 'X' })
    return figure ? { figure } : { why: 'These numbers make no distribution.' }
  }
  if (v.m === 'res') return residuals(sheet, at)
  if (GRAPHS.includes(v.m)) {
    const g = S.graphOf(sheet, at)
    if (g && v.m === 'joined') g.figure.items.find((i) => i.t === 'data').join = true
    return g
  }
  const { q, u } = S.quantity(S.headOf(sheet, v.x))
  const name = { xl: q || (v.x >= 0 ? S.letterOf(v.x) : ''), xu: u }
  if (v.m === 'hist' || v.m === 'cum') {
    const got = classesOf(sheet, v, at)
    if (!got) return { why: 'That makes too many classes. Choose a wider one.' }
    const { xs, fs } = dataOf(sheet, v, at)
    const s = v.nc && St.summary(xs, fs)
    return made({ k: v.m, x0: got.list[0].from, cw: got.width, n: got.list.map((c) => c.n), ...name, share: v.sh, normal: s?.s > 0 ? [s.mean, s.s] : null })
  }
  if (v.m === 'box') {
    const cols = v.x === -1 ? S.numeric(sheet, at).slice(0, 6) : [v.x]
    const names = cols.map((c) => S.quantity(S.headOf(sheet, c)))
    const same = names.every((x) => x.u === names[0].u)
    const rows = cols.map((c, i) => {
      const { xs, fs } = dataOf(sheet, { x: c, n: cols.length > 1 ? -1 : v.n }, at)
      const s = St.summary(xs, fs)
      if (!s) return null
      const [lo, hi] = v.far ? [-Infinity, Infinity] : St.farOut(s)
      const near = xs.filter((x, k) => x >= lo && x <= hi && (!fs || fs[k] > 0))
      return { name: cols.length > 1 ? names[i].q || S.letterOf(c) : '', five: [Math.min(...near, s.q1), s.q1, s.median, s.q3, Math.max(...near, s.q3)], far: [...new Set(xs.filter((x) => x < lo || x > hi))] }
    }).filter(Boolean)
    return made({ k: 'box', rows, ...(cols.length > 1 ? { xl: '', xu: same ? names[0].u : '' } : name) })
  }
  const list = countsOf(sheet, v, at)
  if (list.length > MAX_BARS) return { why: 'There are more than 40 different values. A histogram puts them in classes.' }
  return made({ k: v.m, n: list.map((x) => x[1]), names: list.map((x) => x[0]), ...(v.m === 'bars' ? { ...name, yl: v.n >= 0 ? sheet.n[v.n] : '' } : {}), share: v.sh })
}
const made = (raw) => {
  const figure = statFigure(raw)
  return figure ? { figure } : { why: 'These numbers make no picture of this kind.' }
}
// how far each point is from the chosen fit
function residuals(sheet, at) {
  const f = S.fitted(sheet, at)
  if (!f?.fit) return null
  const pts = f.used.map((p) => [p[0], round(p[1] - f.fit.y(p[0])), p[2]])
  const every = pts.length > 60 ? Array.from({ length: 60 }, (_, i) => pts[Math.round((i * (pts.length - 1)) / 59)]) : pts
  const most = Math.max(...pts.map((p) => Math.abs(p[1])))
  // what is left of a perfect fit is only rounding
  const size = Math.max(...f.used.map((p) => Math.abs(p[1])))
  if (most <= 1e-9 * size) every.forEach((p) => (p[1] = 0))
  const [sx, sy] = [S.scale(f.pts.map((p) => p[0])), S.scale(most <= 1e-9 * size ? [-1, 1] : [-most, most])]
  return {
    figure: {
      v: 1, w: 16.5, h: 10.6,
      items: [
        { t: 'axes', id: 'ax', graph: true, of: 'res', x: 1.8, y: 1.2, w: 12, h: 8, xl: f.x.q || 'x', xu: f.x.u, yl: `Δ${f.y.q || 'y'}`, yu: f.y.u, xmin: sx.min, xmax: sx.max, sx: sx.step, ymin: sy.min, ymax: sy.max, sy: sy.step },
        { t: 'data', id: 'd1', axes: 'ax', pts: every.map((p) => [p[0], p[1]]) },
      ],
    },
    rows: every.map((p) => p[2]), some: every.length < pts.length,
  }
}

// ---------------------------------------------------------------- the picture in the answer
// Several pictures can follow one sheet: a histogram and a box plot of the same column. Which one a picture is:
const idOfView = (v) => (!v ? '' : v.m === 'dist' ? `dist ${v.d}` : v.m === 'res' ? 'res' : GRAPHS.includes(v.m) ? 'graph' : `${v.m} ${v.x}`)
const headOf = (figure) => figure?.items.find((i) => i.t === 'axes' || i.t === 'stat')
export const linkOf = (figure) => headOf(figure)?.link || ''
export function idOf(figure) {
  const it = headOf(figure)
  return !it ? '' : it.t === 'stat' ? idOfView(it.of) : it.of === 'res' ? 'res' : 'graph'
}
// the view that a picture in the answer shows
export const viewIn = (figure) => {
  const it = headOf(figure)
  return !it ? null : it.t === 'stat' ? it.of || null : { m: it.of === 'res' ? 'res' : 'points' }
}
export const idNow = (sheet, at = S.values(sheet)) => idOfView(viewOfSheet(sheet, at))
// the picture as it goes into the answer: it follows the sheet with this key
export function placed(figure, key, v) {
  const f = structuredClone(figure)
  const it = headOf(f)
  it.link = key
  if (it.t === 'stat') it.of = v
  return F.clean(f)
}
// a picture in the answer after its sheet changed. was: the sheet before
export function followed(figure, sheet, was) {
  const it = headOf(figure)
  if (it?.t === 'axes' && it.of !== 'res') {
    const next = S.followed(figure, sheet, was)
    // lines from point to point, when that was changed in the sheet and not in the graph
    const [now, then] = [sheet, was].map((s) => s?.v?.m === 'joined')
    if (now !== then && ['points', 'joined', undefined].includes(sheet.v?.m)) next.items = next.items.map((i) => {
      if (i.t !== 'data') return i
      const { join, ...rest } = i
      return now ? { ...rest, join: true } : rest
    })
    return next
  }
  if (!it) return figure
  const at = S.values(sheet)
  const now = viewOfSheet(sheet, at)
  // what is changed in the sheet is changed in its picture; another picture keeps its own settings
  const v = it.t === 'axes' ? { m: 'res' } : idOfView(now) === idOfView(it.of) ? now : it.of
  const next = v && pictureOf(sheet, at, v)?.figure
  if (!next) return figure // the numbers are being written again: the last picture stays
  const head = headOf(next)
  Object.assign(head, { link: it.link }, it.t === 'stat' && { of: v })
  return { ...figure, w: next.w, h: next.h, items: next.items }
}

// ---------------------------------------------------------------- the numbers
// [key, its name, the value as text, the function that gives it or '']; the first four are always in sight
export function numbersOf(sheet, at = S.values(sheet), v = viewOfSheet(sheet, at), comma = false) {
  // five digits are plenty to read; the formula in the sheet has them all
  const say = (x) => (Number.isFinite(x) ? S.numberText(Math.abs(x) >= 1e4 || Number.isInteger(x) ? x : Number(x.toPrecision(5)), comma) : '–')
  if (!v) return []
  if (v.m === 'dist') {
    const d = distOf(v)
    return d ? [['mean', 'Mean', say(d.mean), ''], ['sd', 'Deviation, σ', say(d.sd), '']] : []
  }
  if (GRAPHS.includes(v.m)) {
    const f = S.fitted(sheet, at)
    const pts = f?.used.map((p) => [p[0], p[1]]) || []
    const t = St.together(pts)
    if (!t) return []
    const [x, y] = [f.x.q || S.letterOf(sheet.f.x), f.y.q || S.letterOf(sheet.f.y)]
    const [sx, sy] = [0, 1].map((k) => St.summary(pts.map((p) => p[k])))
    const e = sheet.f.k === 'line' && !sheet.f.p && !sheet.f.l && St.lineError(pts)
    const out = [['n', 'How many, n', say(t.n), ''], ['mx', ['Mean of', x], say(t.mx), ''], ['my', ['Mean of', y], say(t.my), ''], ['r', 'Correlation, r', say(t.r), '']]
    if (e && t.n > 2) out.push(['slope', 'Slope', `${say(e.b)} ± ${two(e.seB, comma)}`, ''], ['intercept', 'Intercept', `${say(e.a)} ± ${two(e.seA, comma)}`, ''], ['left', 'Typical distance from the line', two(e.s, comma), ''])
    return [...out, ['sx', ['Deviation, s, of', x], say(sx.s), ''], ['sy', ['Deviation, s, of', y], say(sy.s), ''], ['cov', 'Covariance', say(t.covS), '']]
  }
  if (v.x === -1 || !valuesOf(sheet, v.x, at).length) return []
  const { xs, fs } = dataOf(sheet, v, at)
  const s = St.summary(xs, fs)
  if (!s) return []
  const f = (name) => (fs ? '' : name)
  return [
    ['n', 'How many, n', say(s.n), f('COUNT(#)')], ['mean', 'Mean', say(s.mean), f('AVERAGE(#)')], ['median', 'Median value', say(s.median), f('MEDIAN(#)')], ['s', 'Deviation, s', say(s.s), f('STDEV.S(#)')],
    ['sd', 'Deviation of all, σ', say(s.sd), f('STDEV.P(#)')], ['min', 'Smallest', say(s.min), f('MIN(#)')], ['q1', 'Lower quartile', say(s.q1), f('QUARTILE(#,1)')], ['q3', 'Upper quartile', say(s.q3), f('QUARTILE(#,3)')],
    ['max', 'Largest', say(s.max), f('MAX(#)')], ['range', 'Range', say(s.range), f('RANGE(#)')], ['mode', 'Most common', s.modes.length ? s.modes.slice(0, 3).map(say).join('; ') + (s.modes.length > 3 ? ' …' : '') : '–', s.modes.length === 1 ? f('MODE(#)') : ''], ['sum', 'Sum', say(s.sum), f('SUM(#)')],
  ]
}
// an uncertainty has two digits
const two = (v, comma) => (Number.isFinite(v) ? S.numberText(Number(v.toPrecision(2)), comma) : '–')
// where the number goes: the first free cell under the column's own numbers -> { r, text } or null
export function under(sheet, c, call, at = S.values(sheet)) {
  const rows = valuesOf(sheet, c, at).map((x) => x[1])
  if (!rows.length) return null
  let r = rows.at(-1) + 1
  while (sheet.c[c][r]) r++
  return r < S.MAX_ROWS ? { r, text: `=${call.replace('#', `${S.letterOf(c)}${rows[0] + 1}:${S.letterOf(c)}${rows.at(-1) + 1}`)}` } : null
}

// How many there are of each value or in each class, as three free columns of formulas that follow the numbers:
// { sheet, c: the first of them }, or { why } when there is no room
export function frequency(sheet, at = S.values(sheet), v = viewOfSheet(sheet, at)) {
  if (!v || v.m === 'dist' || GRAPHS.includes(v.m) || v.x === -1) return { why: 'Choose one column first.' }
  const next = structuredClone(sheet)
  const c = next.c.findLastIndex((x, k) => x.length || next.n[k]) + 1
  if (c + 3 > S.MAX_COLS) return { why: 'There is no room for three more columns.' }
  const rows = valuesOf(sheet, v.x, at).map((x) => x[1])
  const L = S.letterOf(v.x)
  const all = `${L}${(rows[0] ?? 0) + 1}:${L}${(rows.at(-1) ?? 0) + 1}`
  const classes = (v.m === 'hist' || v.m === 'cum') && classesOf(sheet, v, at)
  const words = isWords(sheet, v.x, at)
  let lines
  if (classes) lines = classes.list.map((k) => [`${k.from}–${k.to}`, v.n >= 0 ? String(k.n) : `=COUNTIF(${all},"<${k.to}")-COUNTIF(${all},"<${k.from}")`])
  else {
    const list = countsOf(sheet, v, at)
    lines = list.map(([name, n, x]) => [words ? String(x) : String(round(x)), words || v.n >= 0 ? String(n) : `=COUNTIF(${all},${round(x)})`])
  }
  if (!lines.length) return { why: 'Choose one column first.' }
  if (lines.length > S.MAX_ROWS) return { why: 'There are too many different values.' }
  const n = S.letterOf(c + 1)
  const say = `${n}1:${n}${lines.length}`
  while (next.c.length < c + 3) next.c.push([])
  while (next.n.length < c + 3) next.n.push('')
  next.c[c] = lines.map((x) => x[0])
  next.c[c + 1] = lines.map((x) => x[1])
  // of all the numbers, also those that a later change puts outside the classes
  next.c[c + 2] = lines.map((_, r) => `=100*${n}${r + 1}/${words || v.n >= 0 ? `SUM(${say.replace('1:', '$1:$')})` : `COUNT(${all})`}`)
  next.n[c] = sheet.n[v.x] || L
  next.n[c + 1] = 'f'
  next.n[c + 2] = 'f (%)'
  next.o = next.c.map((_, k) => (k === c + 2 ? '1' : next.o?.[k] || ''))
  // the picture stays on the column that was counted
  next.v = cleanView(v)
  return { sheet: next, c }
}

// ---------------------------------------------------------------- a distribution
const nice = (d, v) => {
  if (d.whole) return Math.round(v)
  const step = 10 ** (Math.floor(Math.log10((d.inv(0.75) - d.inv(0.25)) / 1.3)) - 0)
  return round(Math.round(v / step) * step)
}
export function distView(d = 'normal', p = null) {
  const v = { m: 'dist', d, p: p || St.DISTS[d].p.map((x) => x[1]), i: 'in' }
  const D = distOf(v)
  if (D) (v.a = nice(D, D.inv(0.16))), (v.b = nice(D, D.inv(0.84)))
  if (v.a === v.b && D && !D.whole) (v.a = round(D.inv(0.16))), (v.b = round(D.inv(0.84)))
  return cleanView(v)
}
// the shaded share of a view, or null
export function chanceOf(v) {
  const it = pictureOf(null, null, v)?.figure?.items[0]
  return it ? shareOf(it) : null
}
// the view whose share is p: one edge moves, or both evenly about the middle
export function withChance(v, p) {
  const d = distOf(v)
  if (!d || !(p > 0 && p < 1)) return null
  const at = (q) => Number(d.inv(q).toPrecision(7))
  if (v.i === 'le') return { ...v, b: at(p) }
  if (v.i === 'ge') return { ...v, a: at(1 - p) }
  return v.i === 'out' ? { ...v, a: at(p / 2), b: at(1 - p / 2) } : { ...v, a: at((1 - p) / 2), b: at((1 + p) / 2) }
}
// the view with one of its edges pulled to x: a place that is easy to read, and never past the other edge
export function pulledTo(v, edge, x) {
  const d = distOf(v)
  const { lo, hi } = viewOf({ k: 'dist', d: v.d, p: v.p, from: v.i === 'le' ? undefined : v.a, to: v.i === 'ge' ? undefined : v.b })
  const step = d.whole ? 1 : 10 ** Math.floor(Math.log10((hi - lo) / 200))
  let to = round(Math.round(Math.max(lo, Math.min(hi, x)) / step) * step)
  if (d.whole) to = Math.max(Math.ceil(lo), Math.min(Math.floor(hi), to))
  if (v.i === 'in' || v.i === 'out') to = edge === 'a' ? Math.min(to, v.b) : Math.max(to, v.a)
  return { ...v, [edge]: to }
}
export const nextInterval = (v, i) => (INTERVALS.includes(i) ? { ...v, i, a: v.a ?? v.b, b: v.b ?? v.a } : v)

// ---------------------------------------------------------------- columns that are made
// start, end and step -> the texts of a column, or null
export function generated(from, to, step) {
  if (![from, to, step].every(Number.isFinite) || !step || (to - from) / step < 0) return null
  const n = Math.floor((to - from) / step + 1e-9) + 1
  return n <= S.MAX_ROWS ? Array.from({ length: n }, (_, i) => String(Number((from + i * step).toPrecision(12)))) : null
}
// "s / t^2", written with the names or letters of the columns, as what the whole column c is worked out from (ruled in
// public/sheet.js), or null. A formula of one row, "A1^2", is meant for every row too.
export function ruleOf(sheet, c, text) {
  const names = new Map(Array.from({ length: S.MAX_COLS }, (_, k) => [S.letterOf(k), k]))
  sheet.n.forEach((name, k) => S.quantity(name).q && names.set(S.quantity(name).q, k))
  names.delete(S.quantity(sheet.n[c]).q)
  if (names.get(S.letterOf(c)) === c) names.delete(S.letterOf(c))
  const long = [...names.keys()].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = new RegExp(`(?<![A-Za-z_À-ÿΑ-ω$][\\d.]*)(${long.join('|')})(?![\\wÀ-ÿΑ-ω.(])`, 'g')
  const body = String(text).trim().replace(/^=/, '').trim()
  let rule = body.replace(re, (_, n) => `#${S.letterOf(names.get(n))}`)
  if (rule === body && !body.includes(':')) {
    const cell = /(?<![\w$])([A-Ja-j])(\d{1,3})(?![\w(])/g
    if (new Set([...body.matchAll(cell)].map((m) => m[2])).size === 1) rule = body.replace(cell, (_, l) => `#${l.toUpperCase()}`)
  }
  rule = rule.replace(/([\d)]|#[A-J])\s*(?=#[A-J](?![A-Z]))/g, '$1*') // 2t, s t
  const on = S.rulesOn(rule)
  return on.length && !on.includes(c) && rule.length < S.MAX_CELL - 4 * on.length ? `=${rule}` : null
}
// the same rule in words again: each column by its name, or by its letter where the name would not say which
export function ruleText(sheet, c) {
  const names = sheet.n.map((n) => S.quantity(n).q)
  return (sheet.w?.[c] || '').replace(/^=/, '').replace(/#([A-Z])(?![A-Z])/g, (_, l) => {
    const q = names[l.charCodeAt(0) - 65]
    return q && names.filter((n) => n === q).length === 1 ? q : l
  })
}
// what is written in the head of a column: { name }, or { name, rule } for "= t^2" and "v (m/s) = s / t"; null: a
// formula that says nothing
export function headed(sheet, c, text) {
  const [, left, right] = String(text).match(/^([^=]*)=(.*)$/s) || []
  if (right == null) return { name: text.trim() }
  const name = left.trim() || sheet.n[c] || ''
  const rule = ruleOf({ ...sheet, n: Object.assign([...sheet.n], { [c]: name }) }, c, right)
  return rule ? { name, rule } : left.trim() ? { name: text.trim() } : null
}

// ---------------------------------------------------------------- for the window in the answer and the grader
// what the sheet's own lines (public/sheet.js) leave out: the view that was chosen, in numbers
export function texLines(raw) {
  const sheet = S.clean(raw)
  if (!sheet) return []
  const out = S.texLines(sheet)
  if (!sheet.v) return out
  const at = S.values(sheet)
  const v = viewOfSheet(sheet, at)
  const n = (x) => String(Number(x.toPrecision(5))).replace('.', sheet.d ? '{,}' : '.').replace(/e([-+]?)(\d+)/, (_, s, k) => ` \\cdot 10^{${s === '-' ? '-' : ''}${k}}`)
  if (v?.m === 'dist') {
    const it = pictureOf(sheet, at, v)?.figure?.items[0]
    if (!it) return out
    const p = v.p.map(n)
    const name = { normal: `N(${p.join(';\\ ')})`, binomial: `\\text{Bin}(${p.join(';\\ ')})`, poisson: `\\text{Poisson}(${p[0]})`, t: `t(${p[0]})`, chi2: `\\chi^{2}(${p[0]})`, f: `F(${p.join(';\\ ')})` }[v.d] || `\\text{${St.DISTS[v.d].tex}}(${p.join(';\\ ')})`
    out.push(`X \\sim ${name}`)
    const share = shareOf(it)
    if (share != null) out.push(`${sayOf(it).replace(/≤ /g, '\\le ').replace(/≥ /g, '\\ge ').replace(/−/g, '-').replace(/(\d),(\d)/g, sheet.d ? '$1{,}$2' : '$1.$2')} \\approx ${n(share)}`)
  } else if (v && !GRAPHS.includes(v.m) && v.x >= 0) {
    const { xs, fs } = dataOf(sheet, v, at)
    const s = St.summary(xs, fs)
    if (s) out.push(`n = ${n(s.n)},\\ \\overline{x} = ${n(s.mean)}${s.n > 1 ? `,\\ s = ${n(s.s)}` : ''}`)
  }
  return out
}
