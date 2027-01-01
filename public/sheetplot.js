// What is changed in the grapher beside the spreadsheet (public/graphui.js), as a change of the table. The other way is
// `followed` in public/sheet.js. No DOM.

import * as S from './sheet.js'
import * as F from './figure.js'

const part = (figure, t) => figure?.items.find((i) => i.t === t)

// which rows the first points of the graph are
export const rowsOf = (sheet) => S.graphOf(sheet)?.rows || []

// What the grapher changed that is the table's: { k, s, cells: [[column, row, text]], names }, or null. A number that a formula
// works out is not written over: the point goes back to where the table says.
export function changesOf(figure, sheet) {
  const g = S.graphOf(sheet)
  const data = part(figure, 'data')
  if (!g || !data || g.some) return null
  const fit = part(figure, 'fit')
  const k = fit ? F.fitParts(fit).k : ''
  // (the table's equation is read its own way round: of turned axes it takes only the kind)
  const [p, l] = part(figure, 'axes')?.sw || !fit ? [] : [F.fitParts(fit).pin, F.fitParts(fit).fix]
  const cells = []
  const names = []
  const pts = part(g.figure, 'data').pts
  const ax = part(figure, 'axes')
  const at = ax?.sw ? [1, 0] : [0, 1]
  // a quantity or a unit chosen on an axis is the heading of its column
  const heads = part(g.figure, 'axes')
  ;[sheet.f.x, sheet.f.y].forEach((c, n) => {
    const [now, then] = [[ax, at[n]], [heads, n]].map(([a, i]) => ['x', 'y'].map((k) => [a[k + 'l'], a[k + 'u'] || ''])[i])
    if (now[0] && String(now) !== String(then)) names.push([c, now[0] + (now[1] ? ` (${now[1]})` : '')])
  })
  g.rows.forEach((row, i) => {
    const [now, then] = [data.pts[i], pts[i]]
    if (!now) return
    // (turned axes have the table's x on the other one)
    for (const [n, c] of [[0, sheet.f.x], [1, sheet.f.y]]) if (Number(now[at[n]]) !== Number(Number(then[n]).toPrecision(6)) && !/^=/.test(sheet.c[c][row])) cells.push([c, row, String(now[at[n]])])
  })
  const out = k ? g.rows.filter((_, i) => data.out?.includes(i)) : []
  const same = JSON.stringify([p || null, l || null]) === JSON.stringify([sheet.f.p || null, sheet.f.l || null]) && k === (sheet.f.k || '') && (!k || String(out) === String([...(sheet.f.s || [])].sort((a, b) => a - b)))
  return same && !cells.length && !names.length ? null : { k, s: out, cells, ...(p ? { p } : {}), ...(l ? { l } : {}), ...(names.length ? { names } : {}) }
}

// ---- which columns are on the axes. Turned axes (sw) have the table's x standing upright.
const columnAt = (axis, sw) => (Boolean(sw) === (axis === 'x') ? 'y' : 'x')
// the columns that an axis can show: { list: [{ c, q, u, name }], x, y: the ones it shows }
export function columnsOf(sheet, sw) {
  if (!sheet.f) return null
  const list = S.numeric(sheet).map((c) => ({ c, name: S.letterOf(c), ...S.quantity(S.headOf(sheet, c)) }))
  return { list, x: sheet.f[columnAt('x', sw)], y: sheet.f[columnAt('y', sw)] }
}
// The sheet's f with another column on an axis. The kind of the fit and what it leaves out stay; numbers of its equation, and
// a place it goes through that is not the origin, belonged to the old columns.
export function withColumn(f, axis, c, sw) {
  const { l, p, ...rest } = f
  return { ...rest, [columnAt(axis, sw)]: c, ...(p && !p[0] && !p[1] ? { p } : {}) }
}
// the ends and squares of the axes that got another column since `was`, or null
export function freshEnds(sheet, was, sw) {
  const ax = sheet.f && was?.f && part(S.graphOf(sheet)?.figure, 'axes')
  if (!ax) return null
  const out = {}
  for (const axis of ['x', 'y']) {
    const k = columnAt(axis, sw)
    if (sheet.f[k] !== was.f[k]) for (const end of ['min', 'max']) (out[axis + end] = ax[k + end]), (out['s' + axis] = ax['s' + k])
  }
  return Object.keys(out).length ? out : null
}
// The graph with its first points where the table has them, or null when they are there: a point that was pulled can't leave
// its formula, and one column on both axes, or one worked out from the other, moves it along both.
export function backOnTable(figure, sheet) {
  const [at, g] = [figure.items.findIndex((i) => i.t === 'data'), S.graphOf(sheet)]
  if (at < 0 || !g) return null
  const sw = part(figure, 'axes')?.sw
  const p6 = (v) => Number(Number(v).toPrecision(6))
  const table = part(g.figure, 'data').pts.map(([x, y]) => (sw ? [y, x] : [x, y]).map(p6))
  const pts = figure.items[at].pts.map((p, k) => (table[k] && (p6(p[0]) !== table[k][0] || p6(p[1]) !== table[k][1]) ? [...table[k], ...(p[2] ? [p[2]] : [])] : p))
  if (pts.every((p, k) => p === figure.items[at].pts[k])) return null
  return { ...figure, items: figure.items.map((i, k) => (k === at ? { ...i, pts } : i)) }
}
