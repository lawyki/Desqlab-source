// The key of a figure (no DOM): what its colors mean. An item { t: 'key', x, y, rows, hid } with its top left corner at
// (x, y). A row { c: color, d: dashed, l: a line and no arrow, own: added by hand, s: what it means }; hid holds the
// looks whose rows were taken out by hand, so they don't come back.

export const MAX_ROWS = 12
export const ROW = 0.95 // the height of a row, in squares
export const SAMPLE = 1.5 // how long the line beside the words is
const COLORS = 6
export const lookOf = (r) => `${r.c || 0}${r.d ? 'd' : ''}`
const FIRST = { c: 0 } // while nothing is drawn: one arrow

export function cleanKey(raw, str) {
  const seen = new Set()
  const rows = []
  for (const q of Array.isArray(raw.rows) ? raw.rows.slice(0, 40) : []) {
    const c = Number(q?.c)
    const r = { c: Number.isInteger(c) && c > 0 && c < COLORS ? c : 0, ...(q?.d ? { d: 1 } : {}), ...(q?.l ? { l: 1 } : {}), ...(q?.own ? { own: 1 } : {}) }
    const s = str(q?.s, 80)
    if (s) r.s = s
    if (seen.has(lookOf(r)) || rows.length === MAX_ROWS) continue
    seen.add(lookOf(r))
    rows.push(r)
  }
  const hid = [...new Set((Array.isArray(raw.hid) ? raw.hid : []).map(String).filter((k) => /^[0-5]d?$/.test(k) && !seen.has(k)))]
  return { rows, ...(hid.length ? { hid } : {}) }
}

// The rows follow the looks in use (looksOf in figure.js): a new one gets its row at the end. A row goes by itself only
// when its look is gone and nothing was written beside it. busy: somebody writes in it, so nothing is taken away.
export function follow(it, used, busy = false) {
  const now = new Map(used.map((r) => [lookOf(r), r]))
  const rows = it.rows.filter((r) => busy || r.own || r.s || now.has(lookOf(r))).map((r) => {
    const u = now.get(lookOf(r))
    if (!u || Boolean(u.l) === Boolean(r.l)) return r
    const { l, ...rest } = r
    return u.l ? { ...rest, l: 1 } : rest
  })
  const have = new Set([...rows.map(lookOf), ...(it.hid || [])])
  for (const u of used) if (!have.has(lookOf(u)) && rows.length < MAX_ROWS) rows.push({ ...u })
  if (!rows.length && !used.length) rows.push({ ...FIRST })
  return rows
}
const ALL_LOOKS = Array.from({ length: 2 * COLORS }, (_, k) => ({ c: k % COLORS, ...(k >= COLORS ? { d: 1 } : {}) }))
// the next look that has no row yet, after the one a row has now, or null
export function nextLook(rows, from = null) {
  const have = new Set(rows.map(lookOf))
  const k = from ? ALL_LOOKS.findIndex((r) => lookOf(r) === lookOf(from)) : 0
  return ALL_LOOKS.slice(k).concat(ALL_LOOKS.slice(0, k)).find((r) => !have.has(lookOf(r))) || null
}
// where the words of row k begin, and the box of all of it
export const wordsAt = (it, k) => ({ x: it.x + SAMPLE + 0.4, y: it.y - (k + 0.5) * ROW })
export const rowAt = (it, p) => (p[0] >= it.x + SAMPLE + 0.1 ? Math.max(0, Math.min(it.rows.length - 1, Math.floor((it.y - p[1]) / ROW))) : -1)
export const boxOfKey = (it) => [it.x, it.y - Math.max(1, it.rows.length) * ROW, it.x + SAMPLE + 0.4 + Math.max(3, ...it.rows.map((r) => (r.s || '').length * 0.3)), it.y]
