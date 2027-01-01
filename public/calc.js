// The calculator in an answer (public/calcui.js) as it is stored: a formula that remembers how it was worked out.
//
//   <img src="/math.svg?latex=<what it says>&calc=<its lines>" alt="<what it says>">
//
// So everything that knows a formula knows it; only the page and the step check look at calc=. The calculating is
// SymPy's (checker/calc.py). Shared by the page, the Worker and the local server; the string functions need no DOM.
//
// A line: { t: the LaTeX as written, o: what was asked for ('' = what fits), l: the left side when it is not t
// ("the derivative of t"), r: what follows, with its = or ⇔, a: what else can be done with it, v: its result is from
// an older version of the line, y: when it is a function, what it is in the letters it was written with, or '=' when it has
// only numbers; h: 1 shows that, 2 shows no result (shownOf); w: its result was old when it was kept (waiting) }. The spreadsheet (public/sheet.js) stands after the lines as { s: the sheet }, and
// { u: 1 } says that its plain letters are units (public/units.js; u: 2: whether they are capital or small). A window
// without it is one of maths, or from before 28 Dec 2026, and keeps its reading.

import { trimTex } from './display.js'
import * as Sheet from './sheet.js'
import { texLines } from './sheetstats.js'
import { cleanLive } from './live.js'
import { spaced } from './units.js'

export const MAX_LINES = 12
export const MAX_LINE = 600
const MAX_SRC = 12000 // an address the server still takes
const str = (v, n) => String(v ?? '').slice(0, n)
const OP = /^(?:exact|decimal|simplify|expand|factor|diff|integrate|solve|real|complex|solve:[\\A-Za-z0-9_{} ]{1,30}|unit:[A-Za-zµΩ°0-9/·^()]{1,24})$/

// (a + b)/(c + d) typed with its brackets: a fraction and a root hold together without them
export function unbracket(tex) {
  const end = (i) => {
    for (let d = 0; i < tex.length; i++) {
      if (tex[i] === '\\') i++
      else if (tex[i] === '{') d++
      else if (tex[i] === '}' && !--d) return i
    }
    return -1
  }
  const whole = (s) => {
    if (!s.startsWith('\\left(') || !s.endsWith('\\right)')) return false
    let d = 0
    for (const m of s.matchAll(/\\left(?![a-z])|\\right(?![a-z])/g)) if ((d += m[0] === '\\left' ? 1 : -1) === 0) return m.index === s.length - 7
    return false
  }
  for (const m of tex.matchAll(/\\(?:frac|sqrt)\{/g)) {
    let i = m.index + m[0].length - 1
    let out = tex.slice(0, i)
    let changed = false
    for (let n = m[0] === '\\frac{' ? 2 : 1; n && tex[i] === '{'; n--) {
      const e = end(i)
      if (e < 0) return tex
      const inside = tex.slice(i + 1, e)
      changed ||= whole(inside)
      out += `{${whole(inside) ? inside.slice(6, -7) : inside}}`
      i = e + 1
    }
    if (changed) return unbracket(out + tex.slice(i))
  }
  return tex
}
export const cleanLines = (list) =>
  (Array.isArray(list) ? list : []).slice(0, MAX_LINES).flatMap((x) => {
    const t = trimTex(str(x?.t, MAX_LINE))
    if (!t) return []
    const out = { t }
    if (OP.test(x.o || '')) out.o = x.o
    if (x.l) out.l = str(x.l, 1400)
    if (x.r) out.r = str(x.r, 1400)
    else if (x.w) out.w = 1
    const a = (Array.isArray(x.a) ? x.a : []).filter((o) => OP.test(o)).slice(0, 8)
    if (a.length) out.a = a
    if (x.r && x.y) {
      out.y = str(x.y, 1400)
      if (x.h === 1 || x.h === 2) out.h = x.h
    }
    return [out]
  })

// what the server is asked: only these fields, of a sane size
export const cleanWork = (body) => (typeof body?.live === 'string' ? cleanLive(body) : {
  rows: (Array.isArray(body?.rows) ? body.rows : []).slice(0, MAX_LINES).map((r) => ({ tex: str(r?.tex, MAX_LINE + 1), op: OP.test(r?.op || '') ? r.op : '' })),
  from: Math.max(0, Math.min(MAX_LINES, Math.floor(Number(body?.from)) || 0)),
  lang: body?.lang === 'fi' ? 'fi' : 'en',
  units: body?.units === true,
  fold: body?.fold === true,
  ...(body?.equals === true && { equals: true }), // "=" gives a value too, as it did before 2027 (nextCalc in public/app.js)
  ...(body?.brief === true && { brief: true }), // a guess (public/calcahead.js): little time
  // what the answer said before this window: a formula, or a line of another window
  ...(Array.isArray(body?.before) && { before: nearest(body.before).map((b) => (typeof b === 'string' ? str(b, MAX_LINE + 1) : { tex: str(b?.tex, MAX_LINE + 1) })) }),
})

// of a long task the last ones, and what was set with := before them: a g := 1.62 at the start may not be lost
const MAX_BEFORE = 150
const MAX_ROOM = 24000 // letters in all: the server takes 64 kB
export function nearest(list, most = MAX_BEFORE, room = MAX_ROOM) {
  const text = (b) => String(b?.tex ?? b)
  const set = (b) => text(b).includes(':=')
  let spare = list.length - most
  if (spare > 0) list = list.filter((b) => set(b) || spare-- <= 0).slice(-most)
  let over = list.reduce((n, b) => n + text(b).length, 0) - room
  for (const keep of [set, () => false]) if (over > 0) list = list.filter((b) => over <= 0 || keep(b) || ((over -= text(b).length), false))
  return list
}

// the formula box writes the empty ends of an integral as places
const bare = (t) => t.replace(/(\\int)\s*_\{\s*\}\^\{\s*\}/g, '$1 ')
export const leftOf = (x, units = 0) => (units ? spaced(bare(x.l || x.t), units === 2) : bare(x.l || x.t))
// what a line shows behind it: its result, or for a function its letters or nothing. The numbers stay in r.
export const shownOf = (x) => (!x.y || !x.h ? x.r || '' : x.h === 2 ? '' : x.y === '=' ? x.r : x.y)
export function lineTex(x, units = 0) {
  const r = shownOf(x)
  return `${leftOf(x, units)}${r ? (/^\\(?:Left)?[Rr]ightarrow/.test(r) ? ' \\ ' : ' ') + r : ''}`
}
// every line with all it has, for the grader: also the numbers that the student doesn't want to look at. The same however
// the window looks, or turning it would pass for new work.
export const inFull = (lines, sheet = null, units = 0) => texOf(lines.map((x) => ({ ...x, h: 0, r: x.y && x.y !== '=' ? `${x.y} ${x.r}` : x.r })), sheet, units)
// the same window with its functions shown in another way, or null when there is nothing to change
export function turned(src, h, base = '') {
  const lines = linesOfSrc(src)
  if (!lines?.some((x) => x.y && (x.h || 0) !== h)) return null
  const [next, sheet, units] = [cleanLines(lines.map((x) => ({ ...x, h }))), sheetOfSrc(src), unitsOfSrc(src)]
  return { src: calcSrc(next, base, sheet, units), alt: texOf(next, sheet, units) }
}
// the same window without its results, when the values it stands on were changed and the new ones are not here yet: its lines
// carry w, and the task works them out when it opens
export const waits = (src) => /%22w%22%3A1/.test(String(src || ''))
export function waiting(src, base = '') {
  const [lines, sheet, units] = [(linesOfSrc(src) || []).map(({ t, o, r, w }) => ({ t, o, w: r || w ? 1 : 0 })), sheetOfSrc(src), unitsOfSrc(src)]
  return { src: calcSrc(lines, base, sheet, units), alt: texOf(cleanLines(lines), sheet, units) }
}
const HEAD = '\\begin{array}{l}'
const GAP = ' \\\\[6pt] '
const TAIL = '\\end{array}'
// the whole window as one piece of LaTeX. A line that is too long for a page goes on under itself.
const rough = (s) => s.replace(/\\(?:begin|end)\{[a-z]+\}|\\(?:left|right|quad|text|frac|sqrt|cdot|displaystyle|mathbb|operatorname)|[{}\s^_]/g, '').replace(/\\[A-Za-z]+/g, 'x').length
export function texOf(lines, sheet = null, units = 0) {
  const rows = [...texLines(sheet), ...lines.flatMap((x) => (shownOf(x) && rough(lineTex(x)) > 72 ? [leftOf(x, units), `\\qquad ${shownOf(x)}`] : [lineTex(x, units)]))]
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
// 0: a window of maths, 1: its letters are units, 2: also in the wrong case
export function unitsOfSrc(src) {
  const m = String(src || '').match(SRC_RE)
  try {
    const u = m && JSON.parse(decodeURIComponent(m[1])).find((x) => x?.u)?.u
    return u === 1 || u === 2 ? u : 0
  } catch {
    return 0
  }
}
export const calcSrc = (list, base = '', sheet = null, units = 0) => {
  const lines = cleanLines(list)
  const s = Sheet.pack(sheet)
  return `${base}/math.svg?latex=${enc(texOf(lines, s, units) || '\\,')}&calc=${enc(JSON.stringify([...lines, ...(s ? [{ s }] : []), ...(units && (s || lines.length) ? [{ u: units }] : [])]))}`
}
export const fits = (list, sheet = null, units = 0) => calcSrc(list, '', sheet, units).length <= MAX_SRC && texOf(cleanLines(list), sheet, units).length <= 3800
const escAttr = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const calcImgHtml = (list, base = '', sheet = null, units = 0) => `<img src="${escAttr(calcSrc(list, base, sheet, units))}" alt="${escAttr(texOf(cleanLines(list), sheet, units))}">`

// a window in which nothing is written yet is only on the screen: it is never saved
export const withoutEmpty = (html) => (String(html || '').includes('calc=%5B%5D') ? String(html).replace(/<img\b[^>]*&(?:amp;)?calc=%5B%5D[^>]*>/g, '') : html)
