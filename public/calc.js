// The calculator in an answer (public/calcui.js) as it is stored: a formula that remembers how it was worked out.
//
//   <img src="/math.svg?latex=<what it says>&calc=<its lines>" alt="<what it says>">
//
// So everything that knows a formula knows it: saving, printing, Typeset, the grader. Only the page and the step check
// look at calc=. The calculating is SymPy's (checker/calc.py). Shared by the page, the Worker and the local server; the
// string functions need no DOM.
//
// A line: { t: the LaTeX as written, o: what was asked for ('' = what fits), l: the left side when it is not t
// ("the derivative of t"), r: what follows, with its = or ⇔, a: what else can be done with it, v: its result is from
// an older version of the line }
//
// The spreadsheet of the window (public/sheet.js) stands after the lines as { s: the sheet }.

import * as Sheet from './sheet.js'
import { cleanLive } from './live.js'

export const MAX_LINES = 12
export const MAX_LINE = 600
const MAX_SRC = 12000 // an address the server still takes
const str = (v, n) => String(v ?? '').slice(0, n)
const OP = /^(?:exact|decimal|simplify|expand|factor|diff|integrate|solve|real|complex|solve:[\\A-Za-z0-9_{} ]{1,30})$/

export const cleanLines = (list) =>
  (Array.isArray(list) ? list : []).slice(0, MAX_LINES).flatMap((x) => {
    const t = str(x?.t, MAX_LINE).trim()
    if (!t) return []
    const out = { t }
    if (OP.test(x.o || '')) out.o = x.o
    if (x.l) out.l = str(x.l, 1400)
    if (x.r) out.r = str(x.r, 1400)
    const a = (Array.isArray(x.a) ? x.a : []).filter((o) => OP.test(o)).slice(0, 8)
    if (a.length) out.a = a
    return [out]
  })

// what the server is asked: only these fields, of a sane size
export const cleanWork = (body) => (typeof body?.live === 'string' ? cleanLive(body) : {
  rows: (Array.isArray(body?.rows) ? body.rows : []).slice(0, MAX_LINES).map((r) => ({ tex: str(r?.tex, MAX_LINE + 1), op: OP.test(r?.op || '') ? r.op : '' })),
  from: Math.max(0, Math.min(MAX_LINES, Math.floor(Number(body?.from)) || 0)),
  lang: body?.lang === 'fi' ? 'fi' : 'en',
})

// the formula box writes the empty ends of an integral as places
const bare = (t) => t.replace(/(\\int)\s*_\{\s*\}\^\{\s*\}/g, '$1 ')
export const leftOf = (x) => bare(x.l || x.t)
export const lineTex = (x) => `${leftOf(x)}${x.r ? (/^\\(?:Left)?[Rr]ightarrow/.test(x.r) ? ' \\ ' : ' ') + x.r : ''}`
const HEAD = '\\begin{array}{l}'
const GAP = ' \\\\[6pt] '
const TAIL = '\\end{array}'
// the whole window as one piece of LaTeX. A line that is too long for a page goes on under itself.
const rough = (s) => s.replace(/\\(?:left|right|quad|text|frac|sqrt|cdot|displaystyle|mathbb|operatorname)|[{}\s^_]/g, '').replace(/\\[A-Za-z]+/g, 'x').length
export function texOf(lines, sheet = null) {
  const rows = [...Sheet.texLines(sheet), ...lines.flatMap((x) => (x.r && rough(lineTex(x)) > 72 ? [leftOf(x), `\\qquad ${x.r}`] : [lineTex(x)]))]
  return rows.length === 1 ? rows[0] : `${HEAD}${rows.map((r) => `\\displaystyle ${r}`).join(GAP)}${TAIL}`
}
// the lines of a window's LaTeX, for the grader
export const saidBy = (tex) => {
  const s = String(tex || '').trim()
  return (s.startsWith(HEAD) && s.endsWith(TAIL) ? s.slice(HEAD.length, -TAIL.length).split(GAP) : [s]).map((r) => r.replace(/^\\displaystyle /, '').trim()).filter(Boolean)
}

const SRC_RE = /\/math\.svg\?latex=[^"\s>]*?&(?:amp;)?calc=([^&"\s>]*)/
const enc = (s) => encodeURIComponent(s).replace(/'/g, '%27') // f'(x): a bare ' would end the address for some readers
export const isCalcSrc = (src) => SRC_RE.test(String(src || ''))
export function linesOfSrc(src) {
  const m = String(src || '').match(SRC_RE)
  if (!m) return null
  try {
    return cleanLines(JSON.parse(decodeURIComponent(m[1])))
  } catch {
    return []
  }
}
export function sheetOfSrc(src) {
  const m = String(src || '').match(SRC_RE)
  try {
    return m && Sheet.clean(JSON.parse(decodeURIComponent(m[1])).find((x) => x?.s)?.s)
  } catch {
    return null
  }
}
export const calcSrc = (list, base = '', sheet = null) => {
  const lines = cleanLines(list)
  const s = Sheet.pack(sheet)
  return `${base}/math.svg?latex=${enc(texOf(lines, s) || '\\,')}&calc=${enc(JSON.stringify(s ? [...lines, { s }] : lines))}`
}
export const fits = (list, sheet = null) => calcSrc(list, '', sheet).length <= MAX_SRC && texOf(cleanLines(list), sheet).length <= 3800
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const calcImgHtml = (list, base = '', sheet = null) => `<img src="${escAttr(calcSrc(list, base, sheet))}" alt="${escAttr(texOf(cleanLines(list), sheet))}">`

// a window in which nothing is written yet is only on the screen: it is never saved
export const withoutEmpty = (html) => (String(html || '').includes('calc=%5B%5D') ? String(html).replace(/<img\b[^>]*&(?:amp;)?calc=%5B%5D[^>]*>/g, '') : html)
