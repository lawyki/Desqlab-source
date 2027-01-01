// The calculator in an answer: a window that stands in the text like a figure and opens where it stands. Its lines are
// written in the formula box of the answers; Enter works a line out (checker/calc.py). A line knows the ones above it.
//
// In the text it is a formula (public/calc.js). While it is open, its picture is hidden and as tall as the panel over
// it, so the text around it stays where it is. The panel is a child of the editor's host, beside the editor's own
// container: the editor package never sees it. Its other tab is a spreadsheet (public/sheetui.js).

import { trimTex } from './display.js'
import * as Calc from './calc.js'
import * as Sheet from './sheet.js'
import { placed } from './sheetstats.js'
import * as SheetUi from './sheetui.js'
import { mathLine } from './mathline.js'
import * as Units from './units.js'
import * as TexKeys from './texkeys.js'
import * as MatrixKeys from './matrixkeys.js'
import * as Full from './calcfull.js'
import { nextPlace, write } from './places.js'
import { touchFirst } from './fullview.js'
import { whole, worthIt } from './calcahead.js'
import { follow, lands } from './motion.js'
import { ready } from './writing.js'

const ICON = {
  graph: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2.5v11h11M4.5 11c2-7 4-7 5.5-3s2.5 1 3.5-3"/></svg>',
  root: '<svg class="wide" viewBox="0 0 22 16" aria-hidden="true"><path d="M1.5 9.2 3.2 8.2 6 13.6 8.6 1.8H21"/><path class="cas-box-line" d="M11.5 5h8v8h-8z"/></svg>',
  nth: '<svg class="wide" viewBox="0 0 22 16" aria-hidden="true"><path d="M1.5 9.8 3.2 8.8 6 13.6 8.6 1.8H21"/><path d="M1.2 5.6V2.4m0 1.1c1.6-1.7 2.9-1 2.9.4v1.7" stroke-width="1.1"/><path class="cas-box-line" d="M11.5 5h8v8h-8z"/></svg>',
  matrix: '<svg class="wide" viewBox="0 0 20 16" aria-hidden="true"><path d="M4.5 1.5C1.8 5 1.8 11 4.5 14.5M15.5 1.5c2.7 3.5 2.7 9.5 0 13"/><path class="cas-box-line" d="M5.5 3h3v3h-3zM11.5 3h3v3h-3zM5.5 10h3v3h-3zM11.5 10h3v3h-3z"/></svg>',
  pieces: '<svg class="wide" viewBox="0 0 20 16" aria-hidden="true"><path d="M5.500 1.500c-1.700 0-1.700 1-1.700 3 0 2-.300 3-1.800 3.500 1.500.500 1.800 1.500 1.800 3.500 0 2 0 3 1.700 3"/><path class="cas-box-line" d="M7.500 3h4v3h-4zM14 3h4v3h-4zM7.500 10h4v3h-4zM14 10h4v3h-4z"/></svg>',
  x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7"/></svg>',
  large: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 3H13v3.5M13 3 9 7M6.5 13H3V9.5M3 13l4-4"/></svg>',
  fold: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 6.500 3.500 3.500 3.500-3.500"/></svg>',
  small: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9 3.500V7h3.500M9 7l4-4M7 12.500V9H3.500M7 9l-4 4"/></svg>',
}
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const OPS = { exact: 'Exact', decimal: 'Decimal', simplify: 'Simplify', expand: 'Multiply out', factor: 'Factor', diff: 'Derivative', integrate: 'Integral', solve: 'Zeros', real: 'Real solutions', complex: 'Complex solutions' }
// [what stands on the key, its name, the LaTeX it writes]. A key gives the operation and never a letter: what goes into it
// is an empty place, the cursor goes to the first one and Tab to the next (public/places.js). The rows are full: 18 keys
// in maths, 22 in physics, or the .cas-pad in public/calc.css needs other columns
const BOX = '<i class="cas-box"></i>'
const MATRIX = '\\begin{pmatrix}&\\\\&\\end{pmatrix}'
const PIECES = '\\begin{cases}&\\\\&\\end{cases}'
const KEYS = [
  [ICON.root, 'Square root', '\\sqrt{}'],
  [ICON.nth, 'Nth root', '\\sqrt[]{}'],
  ['<i>a</i>⁄<i>b</i>', 'Fraction', '\\frac{}{}'],
  [`${BOX}<sup>n</sup>`, 'Exponent', '^{}'],
  [`|${BOX}|`, 'Absolute', '\\left|\\right|'],
  ['π', 'Pi', '\\pi'],
  ['sin', 'Sine', '\\sin\\left(\\right)'],
  ['ln', 'Logarithm', '\\ln\\left(\\right)'],
  [`d⁄d${BOX}`, 'Derivative', '\\frac{d}{d}\\left(\\right)'],
  ['∫', 'Integral', '\\int_{}^{}d'],
  ['lim', 'Limit', '\\lim_{\\to}\\left(\\right)'],
  ['Σ', 'Sum', '\\sum_{=}^{}\\left(\\right)'],
  [':=', 'Set a value', ':='],
  [ICON.pieces, 'In pieces', PIECES],
  [ICON.matrix, 'Matrix', MATRIX],
  ['≤', 'At most', '\\le'],
  ['≥', 'At least', '\\ge'],
  ['∞', 'Infinity', '\\infty'],
]
// the keys of physics. An own letter begins with a backslash, and the command box of the formula takes it from there.
const PHYSICS = [
  ...['Fraction', 'Exponent', 'Square root', 'Nth root', 'Derivative'].map((n) => KEYS.find((k) => k[1] === n)),
  ['·', 'Times', '\\cdot'],
  ['<i>v</i>⃗', 'Vector', '\\vec{}'],
  [ICON.pieces, 'In pieces', PIECES],
  [ICON.matrix, 'Matrix', MATRIX],
  ['∠', 'Phasor', '\\angle '],
  ['±', 'Error', '\\pm'],
  ['\\<i>m</i>', 'Own letter', null],
  [':=', 'Set a value', ':='],
  ['≤', 'At most', '\\le'],
  ['°C', 'Celsius', '^{\\circ}C'],
  ['Ω', 'Ohm', '\\Omega'],
  ['µ', 'Micro', '\\mu'],
  ['<i>g</i>', 'Gravity', 'g'],
  ['π', 'Pi', '\\pi'],
  ['sin', 'Sine', '\\sin\\left(\\right)'],
  ['∫', 'Integral', '\\int_{}^{}d'],
  ['@@', 'Other unit', '\\to '],
]

const OPEN = /^Fill in|^Write (something|the function) after|(is|are) empty\.$|^There is nothing between|^A digit is missing|a unit or your own letter/ // not wrong, only not finished
// '1': the keys stand under the lines, in every calculator. Folded away until they are asked for.
export const KEYS_KEY = 'desq-calc-keys'
export const keysOn = () => {
  try {
    return localStorage.getItem(KEYS_KEY) === '1'
  } catch {
    return false
  }
}
export function showKeys(on) {
  try {
    on ? localStorage.setItem(KEYS_KEY, '1') : localStorage.removeItem(KEYS_KEY)
  } catch {}
  for (const w of windows()) w.keys(on)
}
// what stands behind a function that was worked out: the letters it was written with (v₂ − gt, 1), its numbers (0) or
// nothing (2). One choice for every calculator.
export const LOOK_KEY = 'desq-calc-functions'
export const lookNow = () => {
  try {
    return { 0: 0, 2: 2 }[localStorage.getItem(LOOK_KEY)] ?? 1
  } catch {
    return 1
  }
}
export function chooseLook(h) {
  try {
    h === 1 ? localStorage.removeItem(LOOK_KEY) : localStorage.setItem(LOOK_KEY, String(h))
  } catch {}
  for (const w of windows()) w.look(h)
}
const LOOKS = ['Numbers', 'Symbols', 'No result']
// t_1 = 0.6058 s, as plain text
// the values that a line needs and that are only written: one press sets them
const plainSet = ({ set, lines }, comma) => set.length > 1 || lines[0].tex.length > 24 || /\\(?!frac|cdot|left|right)[a-z]/.test(lines[0].tex) ? `${comma ? 'Aseta' : 'Set'} ${set.join(', ')}` : lines[0].tex.replace(':=', ' := ').replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2').replace(/\\cdot/g, '·').replace(/\^2/g, '²').replace(/\\left|\\right|[{}\\]/g, '')
const plainFix = ({ own, name, number, unit, set, lines }, comma) => set ? plainSet({ set, lines }, comma) : own ? `${comma ? 'Käytä' : 'Use'} \\${own}` : `${name ? `${name} = ` : ''}${comma ? number.replace(/\{,\}|\./, ',') : number.replace('{,}', ',')} ${unit.replace(/\\frac\{(.*)\}\{(.*)\}/, '$1/$2').replace('^2', '²').replace('\\Omega', 'Ω')}`
const PAUSE = 900 // ms without a change that ends a step of typing, as in the text (public/edithistory.js)
let now = null // the open calculator: { root, img, flush, close }
let floats = null // the one of the floating window (public/plaincalcui.js), beside it
const windows = () => [now, floats].filter((w) => w?.root.isConnected)
export const isOpen = () => Boolean(now && now.root.isConnected)
// it fills the window, as the graph and figure builders do
export const isFull = () => isOpen() && now.full()
export const tab = () => (isOpen() ? now.tab() : '')
export const show = (name) => isOpen() && now.show(name)
// writes what stands in the open calculator into the answer, before the answer is taken for saving
export const flush = () => isOpen() && now.flush()
export const close = (opts) => isOpen() && now.close(opts)
// the lines of the window that is open on this picture as they stand there now, also before Enter: [{ t, r }], else null
export const typedIn = (img) => (isOpen() && now.img === img ? now.lines() : null)

// img: the window's picture in the editor; lines: what it holds; run: work these lines out as it opens
// ask(work) -> { results }: the server's calculator; src(tex): a formula's picture; put(lines): writes the window into the
// answer; sheet: what its spreadsheet holds; tables(): the tables of the task; graph(img, figure): puts a graph after the
// window; tab: 'sheet' opens the spreadsheet; take: a table that goes into it; view: the picture
// beside it; line(row, before): a line's graph, or null;
// before(): what the answer said in front of the window; copy(tex): puts a formula on the clipboard; formula(tex): its HTML there;
// grapher(host, figure, opts): the graph builder inside the spreadsheet; answered(key): the graph in the answer that follows
// it; redraw(key, figure): changes that one;
// follows(key, id): does this picture of the sheet follow it; gone(): takes it out; left(): it closed, the caret goes back; late(put): a
// result that came after that; closed(): the window is gone; lang(): 'fi' | 'en'; units: 1 when plain letters are units
// (physics), 2 when it does not matter whether they are capital, 0 in maths; from: what the full screen grows out of;
// grown(first): it fills the window now, or shows its other tab there
// float: the lines alone, in the floating window: nothing of an answer is touched, it gives the window back instead of
// true, and left() is how one goes out of it
export function open({ host, img, lines = [], sheet = null, tab = '', take = null, view = null, run = false, ask, src, put, gone, left, lang, tables, graph, before = () => [], copy = async () => false, formula = (tex) => esc(tex), line = () => null, looked = chooseLook, mend = () => false, follows = () => false, grapher = null, answered = () => null, redraw = () => {}, late: lately = (put) => put(), typing = () => {}, closed = () => {}, failed = () => {}, units = 0, from = null, grown = () => {}, float = false }) {
  if (!float && isOpen()) now.close({ focus: false })
  if (!window.MathQuill) return false
  const doc = host.ownerDocument
  const keys = units ? PHYSICS : KEYS
  const root = doc.createElement('section')
  root.className = float ? 'cas float' : 'cas'
  const alive = () => (float ? root.isConnected : now?.root === root)
  root.setAttribute('aria-label', 'Calculator')
  root.innerHTML = `<div class="cas-top"><div class="cas-tabs" role="tablist" aria-label="Calculator"><button type="button" role="tab" data-tab="lines">Calculate</button><button type="button" role="tab" data-tab="sheet">Spreadsheet</button></div>
      <span class="cas-end"><span class="grow"></span><button type="button" class="btn small ghost cas-fold" data-cas="keys"><span>Keys</span>${ICON.fold}</button><button type="button" class="btn small ghost cas-size" data-cas="size" aria-keyshortcuts="Control+Shift+Enter"></button><button type="button" class="btn small ghost" data-cas="cancel">Cancel</button><button type="button" class="btn small primary" data-cas="done">Done</button></span></div>
    <div class="cas-rows"></div><div class="cas-sheet" hidden></div>
    ${units ? '<p class="cas-legend"></p>' : ''}
    <p class="cas-say" aria-live="polite"></p>
    <div class="cas-keys" role="group" aria-label="Write in the line"><div class="cas-pad${units ? ' many' : ''}">${keys.map(([face, name], k) => `<button type="button" data-key="${k}"><span translate="no">${face}</span><b>${name}</b></button>`).join('')}</div></div>`
  host.appendChild(root)
  if (!float) host.classList.add('has-cas', 'cas-on')
  // over the whole window, or in its place in the answer: the same window
  // a table with a fit is a physics measurement: that is what one comes back to, not the lines
  const tabFirst = tab || (sheet && !run && (!lines.length || (units && sheet.f?.k)) ? 'sheet' : 'lines')
  const fills = (name) => !float && ((name === 'sheet' && units && Full.choice(name) !== 'small') || Full.opensFull(name))
  // On a touch screen the table waits for its cell to be tapped, or the keyboard would cover half of it. The window itself
  // has the focus then, so the keys of a real keyboard (an iPad's) are heard.
  if (touchFirst()) root.tabIndex = -1
  const toSheet = () => (touchFirst() ? root.focus({ preventScroll: true }) : grid.focus())
  let enlarged = false // it was made large by hand: Escape makes it small again first
  const full = Full.frame(root, {
    tab: () => tabNow || tabFirst,
    focus: () => (tabNow === 'sheet' ? toSheet() : (rows.find((r) => r === aim) || rows.at(-1))?.mf.focus()),
    resized(on) {
      sizeButton()
      if (tabNow === 'sheet') grid.full(on)
      if (!on) place()
      rows.forEach((r) => (r.mf.reflow(), level(r)))
    },
    shown: () => grown(true),
  })
  function sizeButton() {
    const b = root.querySelector('.cas-size')
    b.innerHTML = full.on() ? `${ICON.small}<span>In the answer</span>` : `${ICON.large}<span>Full screen</span>`
    b.setAttribute('aria-label', full.on() ? 'In the answer' : 'Full screen')
  }
  function fold(on) {
    const box = root.querySelector('.cas-keys')
    box.classList.toggle('folded', !on)
    box.inert = !on
    root.querySelector('.cas-fold').setAttribute('aria-expanded', String(on))
  }
  function turnTo(name) {
    open(name)
    if (name === 'sheet' && units && !full.on() && fills(name)) full.fill()
  }
  function resize() {
    if (float) return
    enlarged = !full.on()
    full.on() ? full.shrink() : full.fill()
  }
  const $ = (s) => root.querySelector(s)
  const list = $('.cas-rows')
  let settled = false // it is open: what comes from now on comes in by itself
  // what can be done with a line stands at the end of that line, wherever it is
  const opsBox = doc.createElement('div')
  opsBox.className = 'cas-ops'
  opsBox.setAttribute('role', 'group')
  opsBox.setAttribute('aria-label', 'What to do with the line')

  // ---- the lines: { el, mf, op, l, r, a, note, bad, done: the LaTeX the result belongs to, seq }
  let rows = []
  let aim = null // the line the buttons under the lines are about
  let wrote = null // the line that had the cursor last
  let turn = 0
  let cells = Sheet.clean(sheet) // the spreadsheet as it is now
  const asText = (list, sheet = cells) => JSON.stringify([Calc.cleanLines(list), Sheet.pack(sheet)])
  let written = asText(lines)
  const texOf = (row) => trimTex(row.mf.latex())
  const filled = () => rows.filter((r) => texOf(r))
  // old: a line above was changed since, so its result may be another one by now
  const fresh = (row) => row.done === texOf(row) && !row.old
  // an older window keeps what it shows until something else is chosen
  let look = lines.find((x) => x.y)?.h ?? (lines.some((x) => x.y) ? 0 : lookNow())
  const hold = () => filled().map((r) => ({ t: texOf(r), o: r.op, ...(fresh(r) ? { l: r.l, r: r.r, a: r.a, y: r.y, h: look } : {}) }))

  function addRow(at = rows.length, x = null) {
    const el = doc.createElement('div')
    el.className = 'cas-row'
    el.innerHTML = `<span class="cas-f math-editor-equation-field" translate="no"></span><span class="cas-hint">${units ? '80m/2s: letters are units, and \\m is a letter of your own. Enter works it out, Ctrl+Enter in decimals.' : 'Write as in a formula. Enter works it out, Ctrl+Enter in decimals.'}</span><div class="cas-out" aria-live="polite"></div><button type="button" class="cas-x" data-cas="del" aria-label="Remove this line">${ICON.x}</button>`
    list.insertBefore(el, rows[at]?.el || null)
    const row = { el, op: x?.o || '', l: x?.l || '', r: x?.r || '', y: x?.y || '', a: x?.a || [], note: x?.n || '', bad: x?.b || '', fix: x?.f || null, done: x?.r || x?.d ? x.t : null, sent: x?.s ? x.t : null }
    row.mf = mathLine(el.querySelector('.cas-f'), {
      flow: units > 0,
      edit: () => row.mf && edited(row),
      enter: () => enter(row),
      upOutOf: () => step(row, -1),
      downOutOf: () => step(row, 1),
      deleteOutOf: (dir) => dir < 0 && !texOf(row) && rows.length > 1 && drop(row),
    })
    el.querySelector('textarea')?.setAttribute('aria-label', 'Line of the calculator')
    if (x) row.mf.latex(x.t)
    rows.splice(at, 0, row)
    if (row.done != null) row.done = texOf(row) // as the field writes it back
    row.was = row.mf.latex()
    tint(row)
    show(row)
    return row
  }
  function drop(row) {
    const at = rows.indexOf(row)
    remember()
    rows.splice(at, 1)
    row.el.remove()
    if (!rows.length) addRow()
    if (aim === row) aim = null
    const to = rows[Math.max(0, at - 1)]
    to.mf.focus()
    to.mf.moveToRightEnd()
    // the lines under it may have used what it said
    for (const r of rows.slice(at)) if (r.done === texOf(r) && !r.old) (r.old = true), show(r)
    work(at)
  }
  // who leaves a line that is whole, or that others stand on, has it worked out as with Enter
  function settle(row) {
    if (!rows.includes(row) || row.ask || (texOf(row) && fresh(row))) return
    const below = rows.slice(rows.indexOf(row) + 1).some((r) => r.old)
    if (!below && row.soon?.t !== texOf(row)) return
    if (texOf(row)) asked(row), (row.sent = texOf(row))
    work(rows.indexOf(row))
  }
  function step(row, by) {
    if (by > 0 && row === rows.at(-1) && texOf(row)) makeRoom()
    const to = rows[rows.indexOf(row) + by] || (by > 0 && texOf(row) && filled().length < Calc.MAX_LINES ? addRow() : null)
    if (to) to.mf.focus()
  }

  // ---- undo: the lines as they were written. A step ends at a pause, a sign, a move, Enter or a press on a button.
  const past = []
  const ahead = []
  let last = null
  let typedAt = 0 // 0: the next change is a step of its own
  let sign = false // + - = … is being typed: the step ends behind it, as in a formula of the answer
  const picture = () => JSON.stringify(rows.map((r) => ({ t: texOf(r), o: r.op, l: r.l, r: fresh(r) ? r.r : '', y: r.y, a: r.a, d: fresh(r), s: r.sent === texOf(r), n: r.note, b: r.bad, ...(r.fix && { f: r.fix }) })))
  function remember() {
    const p = last ?? picture()
    if (past.at(-1) !== p) past.push(p)
    if (past.length > 100) past.shift()
    ahead.length = 0
  }
  function back(from, to) {
    if (!from.length) return
    to.push(picture())
    const was = JSON.parse(from.pop())
    const at = rows.findIndex((r) => r.el.contains(doc.activeElement))
    silent = true
    rows.forEach((r) => r.el.remove())
    rows = []
    aim = null
    was.forEach((x) => addRow(rows.length, x))
    if (!rows.length) addRow()
    silent = false
    last = picture()
    typedAt = 0
    const on = rows[at] || rows.at(-1)
    on.mf.focus()
    ops()
    flush()
    // a line that was left before its result came
    const waits = rows.findIndex((r) => (r !== on || r.sent === texOf(r)) && texOf(r) && !fresh(r))
    if (waits >= 0) work(waits)
  }
  let silent = false
  // \R, \N, \C … are sets of numbers for the formula box, and letters of one's own here
  function ownLetter(row) {
    const tex = row.mf.latex()
    const at = row.el.querySelector('.mq-root-block > .mq-cursor')
    if (!tex.includes('\\mathbb{') || !at || at.nextElementSibling) return
    silent = true
    row.mf.latex(tex.replace(/\\mathbb\{([A-Z])\}/g, '\\text{$1}'))
    row.mf.moveToRightEnd()
    silent = false
  }
  function edited(row) {
    // the box also says so when nothing changed, as a new one does when the cursor comes: that is no step of undo
    const tex = row.mf.latex()
    const was = row.was
    // the box closes a bracket by itself, so writing it changes nothing but this
    const open = Boolean(row.el.querySelector('.cas-f .mq-ghost'))
    const closed = row.open && !open
    row.open = open
    const still = tex === was
    row.was = tex
    if (!silent && still && closed) workAhead(row, tint(row))
    if (silent || still) return
    if (units) ownLetter(row)
    if (Date.now() - typedAt > PAUSE && last != null) remember()
    outdated(row, was)
    typedAt = sign ? 0 : Date.now()
    sign = false
    if (row.r && !row.bad && row.done === trimTex(was || '')) row.soon = { t: row.done, l: row.l, r: row.r, y: row.y }
    row.bad = row.note = ''
    row.fix = null
    // what was asked for belongs to the line as it was
    if (!fresh(row)) row.op = ''
    show(row)
    if (opsBox.parentNode === row.el && !fresh(row)) opsBox.remove() // they belong to the result that was there
    last = picture()
    const found = tint(row)
    says(found, row)
    offer(row, found)
    workAhead(row, found)
    typing()
  }
  // ---- V alone: a function or volts? It asks at the letter. Tab and Enter mean the function, always; volts are only
  // taken by going to them: a press, or the right arrow first.
  // a letter that a later line sets is one's own
  const undecided = (found) => found?.find((x) => x.kind === 'guess' && !rows.some((r) => texOf(r).match(/^\s*([A-Za-z])\s*:?=\s*[^\s=]/)?.[1] === x.name))
  const atEnd = (row) => {
    const c = row.el.querySelector('.mq-root-block > .mq-cursor')
    return Boolean(c) && !c.nextElementSibling
  }
  // while V is typed it is only a suggestion; at Enter (sure) the line waits for the answer
  function offer(row, found, sure = false) {
    const x = units ? undecided(found) : null
    row.ask = x && (sure || (x.to === row.mf.latex().trimEnd().length && atEnd(row))) ? { ...x, sure, unit: false } : null
    show(row)
  }
  function answer(row, unit) {
    const { from, to, sure } = row.ask
    const tex = row.mf.latex()
    remember()
    row.ask = null
    row.mf.latex(unit ? `${tex.slice(0, from)}1${tex.slice(from)}` : `${tex.slice(0, to)}\\left(\\right)${tex.slice(to)}`)
    row.mf.focus()
    if (unit) {
      row.mf.moveToRightEnd()
      if (sure) enter(row)
    } else {
      row.mf.moveToLeftEnd()
      nextPlace(row.mf, row.el)
    }
  }
  function leave(row) {
    row.ask = null
    show(row)
    if (texOf(row) && !fresh(row)) work(rows.indexOf(row)) // the line says that the letter is open
  }
  // units and constants change colour in the moment they are typed, and what a constant is stands under the lines
  const above = (row) => [...told.map((b) => b.tex ?? b), ...rows.slice(0, rows.indexOf(row)).map(texOf)]
  const tint = (row) => (units ? Units.colour(row.el.querySelector('.cas-f'), row.mf.latex(), { fold: units === 2, time: rows.some((r) => r !== row && /^t\s*:?=/.test(texOf(r))), own: values(row), funcs: above(row).map(Units.functionIn).filter(Boolean), words: Units.wordsOf(above(row)) }) : (Units.oneSign(row.el.querySelector('.cas-f')), []))
  // the letters that have a value in the lines above, with it
  const values = (row) => new Map([...earlier, ...rows.slice(0, rows.indexOf(row)).map((r) => [Units.nameIn(texOf(r)), r])].filter(([n]) => n))
  // what the answer set before this window, also in the parts before: [name, { t: its LaTeX }]
  let told = before()
  const saidEarlier = () => told.map((b) => {
    const tex = b.tex ?? b
    const name = Units.nameIn(tex)
    // m = 5 kg in the text is the mass that is \\m here
    return [typeof b === 'string' && name !== 't' && (Units.UNITS.has(name) || Units.CONSTANTS.includes(name)) && name.length === 1 ? `\\text{${name}}` : name, { t: tex }]
  })
  let earlier = saidEarlier()
  function says(found, row) {
    if (!found) return
    legend(found, row)
    // 2m where m has a value: behind a number it is still the unit, and it is said
    const own = found.find((x) => x.kind === 'both')?.name
    say(own && row?.fix?.own !== own ? `${own} is a unit here. Your own letter is \\${own}.` : '')
  }

  // ---- working out
  // from: the first line that changed; the lines under it can depend on it
  let busy = null
  // what the server is asked. as: this line is taken as Enter will leave it: { row, tex, op }
  function order(from, as = null) {
    const all = rows.filter((r) => texOf(r))
    const start = all.findIndex((r) => rows.indexOf(r) >= from)
    const sent = all.map((r) => (r === as?.row ? as.tex : texOf(r)))
    const body = { rows: all.map((r, k) => ({ tex: sent[k], op: r === as?.row ? as.op : r.op })), from: Math.max(0, start), lang: lang(), units: units > 0, fold: units === 2, ...(told.length && { before: told }) }
    return { all, start, sent, body }
  }
  // ---- while a line is written. What it comes to stands behind it, pale until Enter (row.soon), and the lines below
  // that use it follow at each pause. Until their new result is here theirs is pale too (row.old): a result that looks
  // finished is never one of the line as it was.
  const letters = (tex) => tex.match(/\\?[A-Za-z]+/g)?.flatMap((w) => (w[0] === '\\' ? [w] : [...w])) || []
  const head = (tex) => (/=/.test(tex) ? letters(tex.split(/:?=/)[0]) : [])
  function outdated(row, was = '') {
    const set = new Set([...head(was), ...head(texOf(row))])
    if (!set.size) return
    for (const r of rows.slice(rows.indexOf(row) + 1)) {
      if (!letters(texOf(r)).some((x) => set.has(x))) continue
      head(texOf(r)).forEach((x) => set.add(x))
      if (r.done === undefined || r.done === null || r.old) continue
      r.old = true
      show(r)
    }
  }
  function workAhead(row, found) {
    const { tex, op } = asking(row)
    const below = rows.slice(rows.indexOf(row) + 1)
    const known = () => letters(tex).some((x) => rows.slice(0, rows.indexOf(row)).some((r) => head(texOf(r)).includes(x)))
    const can = filled().length <= Calc.MAX_LINES && (texOf(row) ? whole(tex) && !row.el.querySelector('.cas-f .mq-ghost') && !(units && undecided(found)) && (worthIt(tex) || below.some((r) => r.old) || known()) : below.some((r) => r.old))
    clearTimeout(row.fades)
    if (!ask.guess || !can) {
      row.soon = null
      show(row)
      return ask.guess?.(null)
    }
    // what stood there for the line as it was goes when nothing takes its place
    row.fades = setTimeout(() => row.soon && row.soon.t !== texOf(row) && ((row.soon = null), show(row)), 900)
    const job = order(rows.indexOf(row), texOf(row) ? { row, tex, op } : null)
    ask.guess(job.body, ({ results }) => arrives(row, tex, job, results))
  }
  const taken = (x, tex) => ({ l: x.lhs && x.lhs !== tex ? x.lhs : '', r: x.rhs || '', y: x.sym || '' })
  function arrives(row, tex, { all, sent }, results) {
    const same = () => alive() && filled().length === all.length && all.every((r, k) => (r === row ? asking(r).tex === tex : texOf(r) === sent[k]))
    if (!same()) return
    const mine = results.find((x) => all[x.i] === row)
    // what can't be worked out yet says nothing, and tells nothing about the lines below
    const good = results.filter((x) => all[x.i] && !x.error && (all[x.i] === row || all[x.i].old))
    const put = () => {
      if (!same()) return
      if (!fresh(row)) row.soon = mine && !mine.error && mine.rhs ? { t: texOf(row), ...taken(mine, tex) } : null
      if (!mine?.error) {
        for (const x of good) {
          const r = all[x.i]
          if (r === row || !r.old) continue
          Object.assign(r, taken(x, sent[x.i]), { bad: '', note: x.say || '', fix: x.fix || null, a: x.ops || [], op: x.op || r.op, old: false })
          show(r)
        }
        last = picture()
      }
      show(row)
    }
    // all in one step, when the pictures are here
    Promise.all(good.filter((x) => x.rhs).map((x) => {
      const t = taken(x, sent[x.i])
      return ready(src(said(t.l, Calc.shownOf({ r: t.r, y: t.y, h: look }), sent[x.i])))
    })).then(put)
  }
  function work(from = 0) {
    const { all, start, sent, body } = order(from)
    if (start < 0) return Promise.resolve()
    if (all.length > Calc.MAX_LINES) return say('This window is full. Open a new one under it.', true), Promise.resolve()
    const mine = ++turn
    const wait = all.slice(start)
    const slow = setTimeout(() => wait.forEach((r) => r.el.classList.add('busy')), 180)
    busy = Promise.resolve(ask(body))
      .then(({ results = [] }) => {
        if (!alive()) return // closed meanwhile: shut() asks again for what it left open
        for (const x of results) {
          const row = all[x.i]
          // the line went on while it was worked out: its next Enter asks again
          if (!row || texOf(row) !== sent[x.i]) continue
          if (mine !== turn && fresh(row)) continue
          // a line above it was changed on the way: this is no result of what stands there now
          if (sent.slice(0, x.i).some((t, k) => texOf(all[k]) !== t)) continue
          row.old = false
          row.soon = null
          row.done = sent[x.i]
          row.bad = (x.error || '').replace(/\\(?:text|vec)\{([A-Za-z])\}/g, '$1')
          row.note = x.say || ''
          row.fix = x.fix || null
          row.l = !x.error && x.lhs && x.lhs !== sent[x.i] ? x.lhs : ''
          row.r = x.error ? '' : x.rhs || ''
          row.y = x.error ? '' : x.sym || ''
          row.a = x.error ? [] : x.ops || []
          row.op = x.op || row.op
          show(row)
        }
        last = picture()
        ops()
        flush()
      })
      .catch((e) => {
        if (mine !== turn || !alive()) return
        // the lines below stand on what was changed: no old result stays that looks new
        for (const r of wait) {
          if (r.done !== undefined && (r.old || fresh(r))) r.done = undefined
          r.old = false
          r.soon = null
          r.r = r.sent = ''
          show(r)
        }
        say(e?.status === 429 ? e.message : 'The calculator did not answer. Press Enter to try again.', true)
      })
      .finally(() => {
        clearTimeout(slow)
        if (mine === turn) list.querySelectorAll('.busy').forEach((el) => el.classList.remove('busy'))
      })
    return busy
  }
  // = ≈ ⇒ at the end ask, as in a formula of the answer (public/live.js): Enter asks already, ≈ wants decimals
  function asking(row) {
    const [, tex, sign] = texOf(row).match(/^(.*\S)\s*(=|\\approx|\\Rightarrow|\\Leftrightarrow)(?:\\ |\s)*$/) || []
    return { tex: Calc.unbracket(tex || texOf(row)), op: tex ? (sign === '\\approx' ? 'decimal' : '') : row.op }
  }
  function asked(row) {
    const { tex, op } = asking(row)
    if (tex === texOf(row)) return
    silent = true
    row.mf.latex(tex)
    silent = false
    tint(row)
    row.op = op
  }
  // the floating window never gets full: its oldest line goes, one that sets a value last
  function makeRoom() {
    if (!float || filled().length < Calc.MAX_LINES) return
    const old = filled().find((r) => !/:=/.test(texOf(r))) || filled()[0]
    rows.splice(rows.indexOf(old), 1)
    old.el.remove()
    last = picture()
  }
  function enter(row, on = false) {
    if (!texOf(row)) return
    if (row.ask) return answer(row, row.ask.unit)
    asked(row)
    if (units && undecided(tint(row))) return offer(row, tint(row), true)
    aim = row
    typedAt = 0 // undo goes back a line at a time
    const at = rows.indexOf(row)
    // a second Enter can come before the first one's result
    const works = row.bad || (!fresh(row) && row.sent !== texOf(row)) || rows.slice(at + 1).some((r) => r.old)
    row.sent = texOf(row)
    last = picture() // an undo to here asks again, when its result has not come yet
    if (works) work(at)
    // one stays in the line that is worked out; the next Enter, or a line that only gives a value, goes on
    if (works && !on && !Units.given(texOf(row), units > 0, units === 2)) return show(row)
    if (!rows[at + 1]) makeRoom()
    const next = rows[rows.indexOf(row) + 1] || (filled().length < Calc.MAX_LINES ? addRow() : null)
    next?.mf.focus()
  }

  // ---- what stands under a line
  // the result as it is drawn. v(t) := … stands there already
  const bare = (s) => s.replace(':=', '=').replace(/\\(?:text|mathrm|operatorname)\{([^{}]*)\}/g, '$1').replace(/\\(?:left|right|,| )|[{}\s]/g, '')
  const said = (l, r, t) => `${l && bare(l) !== bare(t) ? l + ' ' : ''}${r}`
  const shows = (row) => Calc.shownOf({ r: row.r, y: row.y, h: look })
  function show(row) {
    const out = row.el.querySelector('.cas-out')
    const ok = (fresh(row) || (row.old && row.done === texOf(row))) && !row.bad
    // the result behind the line: its own, or the pale one of the line as it is being written
    const x = ok ? row : !row.bad && !row.ask && row.soon
    const pale = Boolean(x && (x !== row || row.old))
    const key = JSON.stringify([x && x.r && x.l, x && x.r && shows(x), row.bad, row.note, row.fix?.said || row.fix?.own || row.fix?.set, row.ask])
    row.el.classList.toggle('empty', !texOf(row))
    out.classList.toggle('pale', pale)
    if (out.dataset.key === key) return
    const comes = settled && !out.firstChild && !pale
    out.dataset.key = key
    out.innerHTML = ''
    out.style.top = row.el.style.paddingBottom = ''
    if (row.ask) {
      const [n, fi] = [`<i>${esc(row.ask.name)}</i>`, lang() === 'fi']
      out.innerHTML = `<span class="cas-ask${row.ask.unit ? ' unit' : ''}" translate="no"><button type="button" tabindex="-1" data-ask="fn"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13V7h9M9 4l3 3-3 3"/></svg>${n} ~ ${fi ? 'funktio' : 'function'} ${n}( )?</button><button type="button" tabindex="-1" data-ask="unit">${esc(Units.unitsName(row.ask.name, lang()))}</button></span>`
      return
    }
    if (x && x.r && shows(x)) {
      const tex = said(x.l, shows(x), x.t ?? texOf(row))
      const pic = doc.createElement('img')
      pic.alt = tex
      pic.src = src(tex)
      if (resultOf(x, row.op)) {
        const b = doc.createElement('button')
        b.type = 'button'
        b.className = 'cas-res'
        b.dataset.cas = 'copy'
        b.setAttribute('aria-label', 'Copy the result')
        b.append(pic)
        out.append(b)
      } else out.append(pic)
      pics.observe(pic)
    }
    if (comes && out.firstChild) lands(out.firstChild, { x: -6, y: 0 })
    const text = row.bad || row.note
    if (row.fix?.own) say('') // it stands at the line now
    if (text) out.insertAdjacentHTML('beforeend', `<span class="${row.bad && !OPEN.test(row.bad) ? 'cas-bad' : 'cas-note'}">${esc(text)}</span>`)
    // the one unit that was left out: a press writes it where the number was written
    if (row.fix && (row.bad || (ok && (row.fix.own || row.fix.set)))) out.insertAdjacentHTML('beforeend', `<button type="button" class="cas-own" data-cas="unit" translate="no">${esc(plainFix(row.fix, lang() === 'fi'))}</button>`)
    const taken = units && /^([A-Za-z]) is a unit or a constant here/.exec(row.bad)?.[1]
    if (taken) out.insertAdjacentHTML('beforeend', `<button type="button" class="cas-own" data-own="${taken}">Use \\${taken}</button>`)
  }
  // m = 5 kg becomes m := 5 kg, in this window and in front of it
  function setValues({ lines }) {
    const was = rows.filter((r) => texOf(r))
    const here = lines.map((l) => [l, l.row != null && was[l.row]]).filter(([l, r]) => r && texOf(r) === l.was)
    if (here.length) remember()
    for (const [l, r] of here) r.mf.latex(l.tex), (r.sent = texOf(r))
    const inText = lines.filter((l) => l.row == null && mend(l.was, l.tex))
    if (inText.length) [told, earlier] = [before(), saidEarlier()]
    if (inText.length || here.length) work(inText.length ? 0 : Math.min(...here.map(([, r]) => rows.indexOf(r))))
  }
  function putUnit(row) {
    const { fix } = row
    if (fix?.set) return setValues(fix)
    const at = fix && fix.row != null && rows.filter((r) => texOf(r))[fix.row]
    if (at && texOf(at) === fix.was) {
      remember()
      at.mf.latex(fix.tex)
      at.sent = texOf(at)
      return work(rows.indexOf(at))
    }
    if (!fix || fix.row != null || !mend(fix.was, fix.tex)) return
    told = before()
    earlier = saidEarlier()
    work(0)
  }
  // what a press on the result copies: x = 2, or the amount alone. An exact one goes before its decimals, unless
  // decimals were asked for.
  function resultOf(row, op = row.op) {
    const said = shows(row).replace(/^(?:\\(?:Leftrightarrow|Rightarrow|quad)(?![A-Za-z])|\s|\\ )+/, '')
    if (!said || /\\text\{[^{}]{2,}\}/.test(said)) return ''
    if (!/^(?:=|\\approx)/.test(said)) return said
    const parts = said.split(/\s*(?:=|\\approx(?![a-z]))\s*/).filter(Boolean)
    return (op === 'decimal' ? parts.at(-1) : parts[0]).trim()
  }
  function copied(row) {
    const b = row.el.querySelector('.cas-res')
    b?.classList.add('copied')
    setTimeout(() => b?.classList.remove('copied'), 900)
  }
  // the result on the baseline of its line: together they read as one formula
  function level(row) {
    const [out, pic, block] = [row.el.querySelector('.cas-out'), row.el.querySelector('.cas-out img'), row.el.querySelector('.mq-root-block')]
    if (!pic?.style.height || !block) return
    out.style.top = row.el.style.paddingBottom = ''
    const [a, b] = [block.getBoundingClientRect(), pic.getBoundingClientRect()]
    if (b.top >= a.bottom) return // under it
    // an empty mark in the line for a moment: MathQuill's box itself has its bottom edge for a baseline
    const mark = doc.createElement('span')
    mark.style.cssText = 'display:inline-block;width:0;height:0'
    block.append(mark)
    const line = mark.getBoundingClientRect().bottom
    mark.remove()
    // while the window grows into the full screen, everything on it is measured smaller than it is
    const by = root.getBoundingClientRect().height / root.offsetHeight || 1
    const deep = -parseFloat(pic.style.verticalAlign || 0) * parseFloat(getComputedStyle(pic).fontSize)
    out.style.top = `${((line - b.bottom) / by + deep).toFixed(2)}px`
    // a deep fraction may not hang into the line under it
    const over = pic.getBoundingClientRect().bottom - row.el.getBoundingClientRect().bottom
    if (over / by > -4) row.el.style.paddingBottom = `${(parseFloat(getComputedStyle(row.el).paddingBottom) + over / by + 4).toFixed(1)}px`
  }
  const pics = new ResizeObserver((list) => {
    for (const { target } of list) {
      const row = rows.find((r) => r.el.contains(target))
      if (row) level(row), full.on() && row.el.contains(doc.activeElement) && row.el.scrollIntoView({ block: 'nearest' })
      else pics.unobserve(target)
    }
  })
  // ---- the tabs
  let grid = null
  let tabNow = ''
  function open(name, focus = true) {
    if (tabNow === 'sheet' && name !== 'sheet') grid.get()
    tabNow = name
    root.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)))
    root.classList.toggle('sheet', name === 'sheet')
    list.hidden = name === 'sheet'
    $('.cas-sheet').hidden = name !== 'sheet'
    $('.cas-keys').hidden = $('.cas-fold').hidden = name === 'sheet'
    if (name !== 'sheet') {
      if (full.on()) grown(false)
      say()
      ops()
      rows.forEach((r) => r.mf.reflow())
      if (focus) rows.at(-1).mf.focus()
      return
    }
    opsBox.remove()
    opsBox.dataset.key = ''
    grid ||= SheetUi.mount($('.cas-sheet'), {
      sheet: cells,
      comma: lang() === 'fi',
      units: units > 0,
      tables,
      src,
      say,
      change(next) {
        cells = next
        clearTimeout(soon)
        soon = setTimeout(flush, 400)
      },
      linked: (id) => Boolean(cells?.g && follows(cells.g, id)),
      // the grapher beside the table; the graph in the answer is the same one
      grapher,
      answered: () => (cells?.g && answered(cells.g)) || null,
      touched() {
        clearTimeout(soon)
        soon = setTimeout(flush, 400)
      },
      turned: () => full.on() && grown(false),
      // the graph goes into the answer beside the window, and follows the sheet from then on
      graph(figure, view) {
        const at = img
        cells = grid.get()
        const key = (cells.g ||= Sheet.newKey())
        grid.mark(key)
        const picture = placed(figure, key, view)
        shut({ focus: false })
        graph(at, picture)
      },
      line(tex) {
        open('lines', false)
        const empty = rows.findLast((r) => !texOf(r))
        const row = empty || addRow()
        remember()
        row.mf.latex(tex)
        edited(row)
        enter(row, true)
      },
    })
    grid.full(full.on())
    if (full.on()) grown(false)
    if (focus) grid.focus()
  }
  let soon = 0
  let drawn = null // the graph of that line
  const UP = { 2: '²', 3: '³', 4: '⁴' }
  const unitName = (op) => op.slice(5).replace(/\^(\d)/g, (_, k) => UP[k] || k)
  const nameOf = (op) => (op.startsWith('unit:') ? unitName(op) : OPS[op])
  function ops() {
    if (tabNow === 'sheet') return
    const box = opsBox
    const row = aim && rows.includes(aim) && fresh(aim) && !aim.bad ? aim : null
    rows.forEach((r) => r.el.classList.toggle('aim', r === row))
    const can = row && row.a.length > 1 ? row.a : []
    const on = row && (row.op || (can.includes('real') ? 'real' : ''))
    drawn = row && line(texOf(row), row, rows.slice(0, rows.indexOf(row)).map(texOf))
    const looks = row?.r && row.y ? (row.y === '=' ? [0, 2] : [0, 1, 2]) : []
    if (!row || !(can.length || drawn || looks.length)) return box.remove()
    if (box.parentNode !== row.el) row.el.insertBefore(box, row.el.lastChild)
    const key = JSON.stringify([can, on, Boolean(drawn), looks, look])
    if (box.dataset.key === key) return
    box.dataset.key = key
    box.innerHTML = `${can[0]?.startsWith('solve:') ? '<span>Solve</span>' : ''}${can.map((op) => `<button type="button" data-op="${esc(op)}" aria-pressed="${op === on}"${/^(solve|unit):/.test(op) ? ' translate="no"' : ''}>${esc(op.startsWith('solve:') ? op.slice(6).replace(/[\\{}]/g, '') : nameOf(op))}</button>`).join('')}${looks.map((h) => `<button type="button" data-look="${h}" aria-pressed="${h === (looks.includes(look) ? look : 0)}">${LOOKS[h]}</button>`).join('')}${drawn ? `<button type="button" data-cas="graph">${ICON.graph}Graph</button>` : ''}`
  }
  // what each letter of the line was read as, in its colour: km kilometer, g gravity, v₀ 10 m/s
  function legend(found, row) {
    const box = $('.cas-legend')
    if (!box) return // maths
    const has = values(row)
    const seen = new Map()
    for (const x of [...found].sort((a, b) => a.from - b.from)) {
      if (seen.has(x.kind + x.name)) continue
      if (x.kind === 'unit' && !found.some((y) => y.kind === 'guess' && y.from === x.from)) seen.set(x.kind + x.name, ['dq-unit', x.name, Units.unitName(x.name, lang())])
      if (x.kind === 'function') seen.set(x.kind + x.name, ['dq-fn', x.name, Units.functionName(x.name, lang())])
      if (x.kind === 'const') seen.set(x.kind + x.name, ['dq-const', Units.plain(x.name), Units.constant(x.name)])
      if (x.kind === 'value') {
        const r = has.get(x.name)
        const is = Units.plain((r.t ? r.t.split(/:?=/).at(-1) : r.r || texOf(r).split(/:?=/)[1] || '').replace(/^\s*(?:=|\\approx)\s*/, '').split(/\\approx|=/)[0])
        const set = (r.t || texOf(r)).includes(':=')
        seen.set(x.kind + x.name, [x.name.startsWith('\\text') ? 'dq-mine up' : 'dq-mine', Units.plain(x.name), !set ? (lang() === 'fi' ? 'ei vielä arvoa' : 'no value yet') : is.length > 24 ? '' : is])
      }
    }
    const html = [...seen.values()].slice(0, 6).map(([cls, name, is]) => `<span><b class="${cls}" translate="no">${esc(name)}</b> <span${cls === 'dq-const' ? '' : ' translate="no"'}>${esc(is)}</span></span>`).join('')
    if (box.dataset.key === html) return
    box.dataset.key = html
    box.innerHTML = html
  }
  function say(text = '', bad = false) {
    const p = $('.cas-say')
    if (p.dataset.en === text) return
    p.dataset.en = text
    p.textContent = text
    p.classList.toggle('bad', bad)
  }

  // ---- its place: over its picture in the text, which takes as much room as the panel
  let tall = 0
  // it grows downwards: what is written and the buttons stay in sight
  function see() {
    if (!root.contains(doc.activeElement)) return
    const row = rows.find((r) => r.el.contains(doc.activeElement))
    ;(tall < innerHeight - 260 || !row ? root : row.el).scrollIntoView({ block: 'nearest' })
  }
  // the floating window scrolls its lines, never the page
  function inSight() {
    const row = rows.find((r) => r.el.contains(doc.activeElement))
    if (!row) return
    const [a, b] = [row.el.getBoundingClientRect(), list.getBoundingClientRect()]
    if (a.bottom > b.bottom) list.scrollTop += a.bottom - b.bottom
    else if (a.top < b.top) list.scrollTop -= b.top - a.top
  }
  function place() {
    if (float) return inSight()
    if (!img.isConnected || full.on()) return
    const h = Math.ceil(root.offsetHeight)
    const grew = h > tall
    tall = h
    if (img.style.getPropertyValue('--cas-h') !== h + 'px') img.style.setProperty('--cas-h', h + 'px')
    if (!img.classList.contains('cas-open')) img.classList.add('cas-open')
    const a = img.getBoundingClientRect()
    const b = host.getBoundingClientRect()
    root.style.top = `${a.top - b.top}px`
    root.style.left = `${a.left - b.left}px`
    root.style.width = `${a.width}px`
    if (grew) see()
  }
  const sizes = new ResizeObserver(place)
  sizes.observe(root)
  sizes.observe(host)
  // the editor draws its text again after a paste or an undo: the picture that says the same is this one
  let spot = img.getAttribute('src')
  const watch = new MutationObserver(() => {
    if (!root.isConnected) return away()
    if (img.isConnected) spot = img.getAttribute('src')
    else {
      const again = [...host.querySelectorAll('.rich-text-editor img')].find((x) => x.getAttribute('src') === spot)
      if (!again) return shut({ focus: false, save: false })
      img = again
    }
    place()
  })
  if (!float) watch.observe(host, { childList: true, subtree: true })

  // a finger beside the window may only want to scroll: it is a press when it is lifted at the same place
  let from1 = null
  const lifted = (e) => {
    const f = from1
    if (!f || e.pointerId !== f.id) return
    from1 = null
    if (e.type === 'pointerup' && Math.hypot(e.clientX - f.x, e.clientY - f.y) < 10) outside(f.e)
  }
  const beside = (e) => {
    if (e.pointerType !== 'touch') return outside(e)
    from1 = { id: e.pointerId, x: e.clientX, y: e.clientY, e }
  }
  const outside = (e) => {
    if (!root.isConnected) return away()
    // Search, the task that floats beside the page and other windows lie over it and are no way out of it
    if (root.contains(e.target) || !doc.querySelector('#editor-view')?.contains(e.target)) return
    const button = e.target.closest('[data-rb]')
    if (['calc', 'calc-in', 'calc-float', 'sheet'].includes(button?.dataset.rb)) return // they close it or change its tab themselves
    // Formula, Figure ... go on from the line after the window
    shut({ focus: Boolean(button) })
  }
  if (!float) doc.addEventListener('pointerdown', beside, true)
  if (!float) for (const type of ['pointerup', 'pointercancel']) doc.addEventListener(type, lifted, true)
  const away = () => (stop(), closed())
  function stop() {
    doc.removeEventListener('pointerdown', beside, true)
    for (const type of ['pointerup', 'pointercancel']) doc.removeEventListener(type, lifted, true)
    sizes.disconnect()
    pics.disconnect()
    watch.disconnect()
    host.classList.remove('cas-on')
    if (now?.root === root) now = null
  }

  // ---- into the answer
  function turnLook(h) {
    look = h
    rows.forEach(show)
    last = picture()
    ops()
    flush()
  }
  // Ctrl+Enter: the same line in decimals
  function decimals(row) {
    if (row.el.querySelector('.mq-latex-command-input') && TexKeys.finishIn(row.el)) return
    if (row.ask) return answer(row, row.ask.unit)
    asked(row)
    if (units && undecided(tint(row))) return offer(row, tint(row), true)
    aim = row
    typedAt = 0
    if (fresh(row) && !row.bad && !/frac|sqrt|\\pi|[a-z]\\left/.test(row.r)) return // nothing is exact in it
    remember()
    row.op = 'decimal'
    work(rows.indexOf(row))
  }
  function flush() {
    const list = hold()
    const text = asText(list)
    if (!img.isConnected) return true
    if (text === written) return keepGraph(), true
    if ((list.length || cells) && !Calc.fits(list, cells, units)) return say('This window is full. Open a new one under it.', true), false
    written = text
    put(img, list, cells)
    if (!float) img.classList.add('cas-open')
    keepGraph()
    return true
  }
  // what was drawn in the grapher goes to its graph in the answer
  const answer0 = cells?.g ? answered(cells.g) : null
  function keepGraph() {
    const figure = grid?.drawn()
    if (figure && cells?.g && follows(cells.g, 'graph')) redraw(cells.g, placed(figure, cells.g))
  }
  function shut({ focus = true, save = true } = {}) {
    if (float) return flush(), left()
    if (!root.isConnected || root.classList.contains('closing')) return
    const large = full.on()
    clearTimeout(soon)
    if (save) grid?.get()
    clearTimeout(soon)
    // a graph that was worked on is never thrown away: it goes into the answer
    const mine = save && focus && !(cells?.g && follows(cells.g, 'graph')) && grid?.drawn()
    if (mine) return grid.place(mine)
    grid?.closed()
    const list = filled()
    const late = save && list.find((r) => !fresh(r))
    // what stands below it was worked out with the line as it was
    if (late) for (const r of list.slice(list.indexOf(late))) if (r.r) r.r = r.y = '', (r.done = undefined)
    if (save) flush()
    spot = img.getAttribute('src')
    stop()
    img.classList.remove('cas-open')
    img.style.removeProperty('--cas-h')
    root.classList.add('closing')
    root.inert = true
    setTimeout(() => host.querySelector(':scope > .cas') || host.classList.remove('has-cas'), 200)
    if (!list.length && !cells && save) gone(img)
    // a line that was not worked out yet is worked out behind the closed window, and stands in it when it is done
    if (late) {
      const start = list.indexOf(late)
      const all = list.map((r) => ({ t: texOf(r), o: r.op, l: r.l, r: fresh(r) ? r.r : '', a: r.a, y: fresh(r) ? r.y : '', h: look }))
      Promise.resolve(ask({ rows: all.map((x) => ({ tex: x.t, op: x.o })), from: start, lang: lang(), units: units > 0, fold: units === 2, ...(told.length && { before: told }) }))
        .then(({ results = [] }) => {
          // taken out and brought back meanwhile: the picture that says the same is this one
          if (!img.isConnected) img = [...host.querySelectorAll('.rich-text-editor img')].find((x) => x.getAttribute('src') === spot) || img
          if (!img.isConnected || img.classList.contains('cas-open') || JSON.stringify([Calc.linesOfSrc(img.getAttribute('src')), Sheet.pack(Calc.sheetOfSrc(img.getAttribute('src')))]) !== written) return
          for (const x of results) if (!x.error) Object.assign(all[x.i], { l: x.lhs !== all[x.i].t ? x.lhs : '', r: x.rhs, a: x.ops, y: x.sym || '', o: x.op || all[x.i].o })
          if (Calc.fits(all, cells, units)) lately(() => put(img, all, cells))
        })
        .catch(() => failed(img))
    }
    if (!large || !full.leave(() => img.isConnected && img)) setTimeout(() => root.remove(), 140)
    if (focus) left(img)
    closed()
  }

  // as it was before it was opened; a new one is gone
  const first = { lines, cells, isNew: run || !(lines.length || cells) }
  let warned = false
  function clear() {
    remember()
    rows.forEach((r) => r.el.remove())
    rows = []
    aim = null
    addRow().mf.focus()
    last = picture()
    ops()
    flush()
  }
  function cancel() {
    if (full.on() && !warned && (grid?.drawn() || asText(hold()) !== asText(Calc.cleanLines(first.lines), first.cells))) {
      warned = true
      return say('This closes it without your changes. Press Cancel again to close it.', true)
    }
    silent = true
    grid?.cancel()
    grid?.closed()
    grid = null
    rows.forEach((r) => r.el.remove())
    rows = []
    cells = first.isNew ? null : first.cells
    if (!first.isNew) Calc.cleanLines(first.lines).forEach((x) => addRow(rows.length, x))
    shut()
    if (answer0) redraw(first.cells.g, answer0)
  }

  // Shift+Enter: the next piece. A line f(x) := x² becomes the first one, and where it holds is asked at once
  function inPieces(row) {
    const at = MatrixKeys.pieceAt(row.el)
    const [, head, body] = at ? [] : /^(.*?(?::=|=))(.*)$/s.exec(texOf(row)) || []
    if (!at && (!body?.trim() || /\\begin\{/.test(body))) return false
    remember()
    if (at) MatrixKeys.nextPiece(row.mf, row.el)
    else {
      row.mf.latex(`${head}\\begin{cases}${body}&\\\\&\\end{cases}`)
      row.mf.focus()
      row.mf.moveToLeftEnd()
      nextPlace(row.mf, row.el)
    }
    typedAt = 0
    edited(row)
    say('Tab goes to the next place, Shift+Enter to the next piece.')
    return true
  }

  // ---- keys and presses
  let spaced = false
  root.addEventListener('keydown', (e) => {
    const row = rows.find((r) => r.el.contains(e.target))
    const mod = (e.ctrlKey || e.metaKey) && !e.altKey
    const k = e.key.toLowerCase()
    const was = spaced
    spaced = Boolean(row) && e.key === ' ' && !e.repeat && !mod
    const sheetOn = tabNow === 'sheet'
    if (e.target === root && sheetOn && !mod && (e.key.length === 1 || /^(Arrow|Enter|Tab)/.test(e.key))) grid.focus()
    if (row && !mod) {
      if (/^(Arrow|Home|End|Page|Tab)/.test(e.key)) typedAt = 0
      sign = /^[+\-=<>,*/]$/.test(e.key)
      if (/^(Enter|Tab|ArrowUp|ArrowDown)$/.test(e.key)) row.mf.finish?.() // mu at the end of the line
    }
    const inCell = row && !mod && !e.shiftKey && !e.altKey && [' ', ';', 'Tab'].includes(e.key) && !row.el.querySelector('.mq-latex-command-input') ? MatrixKeys.press(row.mf, row.el, e.key) : ''
    if (inCell) {
      spaced = false
      edited(row)
    } else if (row && !mod && e.key === 'Enter' && e.shiftKey && !row.el.querySelector('.mq-latex-command-input') && inPieces(row)) {
      spaced = false
    } else if (row && !mod && e.key === 'Enter' && MatrixKeys.inside(row.el)) enter(row) // the box would make a new row of it
    else if (row?.ask && !mod && ['Escape', 'Tab', 'ArrowRight', 'ArrowLeft'].includes(e.key) && !e.shiftKey && (!e.key.startsWith('Arrow') || row.ask.sure || atEnd(row)) && (e.key !== 'ArrowLeft' || row.ask.unit)) {
      if (e.key === 'Escape') leave(row)
      else if (e.key === 'Tab') answer(row, false)
      else {
        row.ask.unit = e.key === 'ArrowRight'
        show(row)
      }
    } else if (e.key === 'Escape' && e.target.closest('.cs-graph')) return // the grapher ends its own things first, then gives the keys to the table
    else if (e.key === 'Escape' && sheetOn && grid.editing()) grid.cancel()
    else if (e.key === 'Escape') enlarged && full.on() ? resize() : shut()
    else if (mod && e.shiftKey && e.key === 'Enter') e.repeat || resize()
    else if (mod && e.key === 'Enter') !e.repeat && (row && texOf(row) ? decimals(row) : shut())
    else if (row && e.key === 'Enter' && row.el.querySelector('.mq-latex-command-input')) {
      // \Omega and Enter: the command is finished and the line worked out, with one key
      if (!TexKeys.finishIn(row.el)) enter(row)
    } else if (was && spaced) {
      // two spaces end a formula in the answer, and a line here
      spaced = false
      if (!row.mf.ate) row.mf.keystroke('Backspace')
      enter(row)
    } else if (row && e.key === 'Tab' && !e.shiftKey && !mod && nextPlace(row.mf, row.el)) {
      // the next empty place of the line; without one Tab goes on as anywhere
    } else return
    e.preventDefault()
    e.stopPropagation()
  }, true)
  // Ctrl+C with nothing selected in the line takes its result
  root.addEventListener('copy', (e) => {
    const row = rows.find((r) => r.el.contains(e.target))
    const tex = row && !row.el.querySelector('.mq-selection') && fresh(row) && !row.bad && resultOf(row)
    if (!tex || !e.clipboardData) return
    e.clipboardData.setData('text/plain', tex)
    e.clipboardData.setData('text/html', formula(tex))
    e.preventDefault()
    e.stopPropagation()
    copied(row)
  }, true)
  // Ctrl+Z and Ctrl+Y, wherever the focus is (public/edithistory.js)
  root.addEventListener('dq-history', (e) => {
    const redo = e.detail === 'redo'
    if (tabNow === 'sheet') redo ? grid.redo() : grid.undo()
    else redo ? back(ahead, past) : back(past, ahead)
  })
  root.addEventListener('focusin', (e) => {
    typedAt = 0
    const row = rows.find((r) => r.el.contains(e.target))
    if (row && texOf(row)) aim = row
    if (row) rows.forEach((r) => r !== row && r.ask && leave(r))
    if (row && wrote && wrote !== row) settle(wrote)
    if (row) wrote = row
    ops()
  })
  // LaTeX pasted from anywhere, with or without its $
  root.addEventListener('paste', (e) => {
    const row = rows.find((r) => r.el.contains(e.target))
    const text = (e.clipboardData?.getData('text/plain') || '').trim().replace(/^(\$\$?|\\\[|\\\()([\s\S]*?)(\$\$?|\\\]|\\\))$/, '$2').trim()
    if (!row || !text) return
    e.preventDefault()
    e.stopPropagation()
    row.mf.write(text.slice(0, Calc.MAX_LINE))
    edited(row)
  }, true)
  // a press on a button leaves the cursor where it is
  root.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return (typedAt = 0), e.preventDefault()
    // the empty parts of the window don't take the focus away from what is written
    if (e.target.closest('.cas-top, .cas-say, .cas-keys')) return e.preventDefault()
    if (tabNow === 'sheet') return
    // beside the formula in its line: the cursor goes to its end
    const row = rows.find((r) => r.el.contains(e.target))
    if (row && !e.target.closest('.cas-f')) {
      e.preventDefault()
      row.mf.focus()
      row.mf.moveToRightEnd()
    }
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const row = rows.find((r) => r.el.contains(b))
    if (b.dataset.tab) return b.dataset.tab === tabNow || turnTo(b.dataset.tab)
    if (b.dataset.cas === 'done') return shut()
    if (b.dataset.cas === 'size') return resize()
    if (b.dataset.cas === 'keys') return showKeys(!keysOn())
    if (b.dataset.cas === 'cancel') return cancel()
    if (b.dataset.cas === 'del') return drop(row)
    if (b.dataset.cas === 'graph') {
      const [at, tex, x, over] = [img, texOf(aim), { r: aim.r }, rows.slice(0, rows.indexOf(aim)).map(texOf)]
      shut({ focus: false })
      return graph(at, (into) => line(tex, x, over, into))
    }
    // a pale one is not settled yet: a press does that, as Enter would
    if (b.dataset.cas === 'copy' && !fresh(row)) return settle(row)
    if (b.dataset.cas === 'copy') return copy(resultOf(row)).then((ok) => ok && copied(row))
    if (b.dataset.ask) return row.ask && answer(row, b.dataset.ask === 'unit')
    if (b.dataset.own) {
      const row = rows.find((r) => r.el.contains(b))
      row.mf.latex(Units.asOwn(texOf(row), b.dataset.own, units === 2))
      row.mf.moveToRightEnd()
      return enter(row)
    }
    if (b.dataset.cas === 'unit') return putUnit(row)
    if (b.dataset.look) return looked(Number(b.dataset.look))
    if (b.dataset.op && aim) {
      remember()
      aim.op = b.dataset.op === 'real' ? '' : b.dataset.op
      work(rows.indexOf(aim))
      return
    }
    const key = b.dataset.key && keys[b.dataset.key]
    if (!key) return
    const to = rows.find((r) => r.el.contains(doc.activeElement)) || rows.at(-1)
    to.mf.focus()
    if (key[2] === null) to.mf.typedText('\\')
    else write(to.mf, to.el, key[2])
    edited(to)
    typedAt = 0
  })

  Calc.cleanLines(lines).forEach((x) => addRow(rows.length, x))
  const end = run || !rows.length ? null : rows.at(-1)
  if (rows.length < Calc.MAX_LINES) addRow()
  aim = end
  last = picture()
  const me = { root, img, flush, close: shut, full: full.on, tab: () => tabNow, show: turnTo, keys: fold, look: turnLook, lines: () => filled().map((r) => ({ t: texOf(r), r: fresh(r) ? r.r || '' : (r.soon?.t === texOf(r) && r.soon.r) || '' })), focus: () => (rows.find((r) => r === aim && !texOf(r)) || rows.at(-1)).mf.focus(), clear }
  float ? (floats = me) : (now = me)
  sizeButton()
  fold(keysOn())
  open(tabFirst, false)
  if (fills(tabFirst)) full.fill((from || img).getBoundingClientRect(), false)
  if (take && tabNow === 'sheet') grid.take(take)
  if (view && tabNow === 'sheet') grid.view(view)
  place()
  // the fields measure their brackets: once they stand on the page, and once their font is there
  rows.forEach((r) => r.mf.reflow())
  doc.fonts?.ready?.then(() => root.isConnected && rows.forEach((r) => r.mf.reflow()))
  if (run) {
    aim = rows[0]
    work(0)
  } else {
    // closed before its result came
    const waits = rows.findIndex((r) => texOf(r) && !fresh(r))
    // a value it uses can have changed in a part before
    // or it is from before a function had its letters beside its numbers
    const old = !told.length && waits < 0 && rows.some((r) => r.r && !r.y && /'|\\frac\{d|\\int/.test(texOf(r)))
    if (waits >= 0 || old || (told.length && filled().length)) work(told.length || old ? 0 : waits)
  }
  if (tabNow === 'sheet') toSheet()
  else if (!float) rows.at(-1).mf.focus()
  if (!float) requestAnimationFrame(() => root.isConnected && see())
  settled = true
  for (const box of [root, list, list.parentNode]) follow(box, { quiet: 400 })
  return float ? me : true
}
