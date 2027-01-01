// Tables in the formula editor. MathQuill cannot show \begin{array}, so an array is edited in a grid: Enter for a row, Tab
// for a column, a click between cells (Alt+Arrow) for one line, a dot on the rail (Alt+Shift+Arrow) for a whole one. It
// writes ordinary LaTeX that works in the exam's own editor.
// The grid is set as LaTeX sets the table (tablegrid.css): a cell is a small formula box in the look of mathprint.css, and what
// is only for the hand (dots, letters, plus signs) floats outside and shows under the pointer or while Alt is held.
// Two halves: the model (no DOM, tested) and mount(), the grid.

import { mathLine } from './mathline.js'
import { dress, inkOf } from './mathprint.js'

// ---------- model
// { aligns: ['r', …] one per column, cells: [[tex, …], …], v: [[bool × (C+1)] per row] the upright line after
//   column b-1 (0 = the table's left side), h: [[bool × C] × (R+1)] the level line above row l (R = the bottom) }
const MAX_COLUMNS = 40
const MAX_ROWS = 60
const trimCell = (s) => s.replace(/^(?:\s|\\ )+/, '').replace(/(?:\s|\\ )+$/, '')

// rows and cells of an array's body: \\ and & outside braces and inner environments
function splitBody(body) {
  const rows = [['']]
  let depth = 0
  let env = 0
  const add = (s) => {
    const row = rows[rows.length - 1]
    row[row.length - 1] += s
  }
  for (let i = 0; i < body.length; i++) {
    const ch = body[i]
    if (ch === '\\') {
      const next = body[i + 1] || ''
      if (next === '\\' && depth === 0 && env === 0) {
        i++
        // \\[2pt] (extra space under a row) is not something the grid can keep
        if (/^\s*\[/.test(body.slice(i + 1))) return null
        rows.push([''])
        continue
      }
      const name = /^[a-zA-Z]+/.exec(body.slice(i + 1))
      if (name) {
        if (name[0] === 'begin') env++
        if (name[0] === 'end') env--
        add('\\' + name[0])
        i += name[0].length
      } else {
        add(ch + next)
        i++
      }
      continue
    }
    if (ch === '{') depth++
    if (ch === '}') depth--
    if (ch === '&' && depth === 0 && env === 0) {
      rows[rows.length - 1].push('')
      continue
    }
    add(ch)
  }
  return depth === 0 && env === 0 ? rows : null
}
// {…} at the start of s: [content, rest], braces balanced
function group(s) {
  s = s.replace(/^\s+/, '')
  if (s[0] !== '{') return null
  let depth = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') {
      i++
      continue
    }
    if (s[i] === '{') depth++
    if (s[i] === '}' && --depth === 0) return [s.slice(1, i), s.slice(i + 1)]
  }
  return null
}

// The table of an array's LaTeX, or null when it is not an array the grid can show whole (then it stays code):
// column lists with anything but l c r |, cells over several columns, \\[…], dashed lines.
export function parseArray(tex) {
  const m = /^\s*\\begin\s*\{array\}\s*\{([^{}]*)\}([\s\S]*)\\end\s*\{array\}\s*$/.exec(String(tex || ''))
  if (!m) return null
  const spec = m[1].replace(/\\ |\s/g, '')
  if (!/^[lcr|]+$/.test(spec)) return null
  const aligns = []
  const bars = [false]
  for (const ch of spec) {
    if (ch === '|') bars[aligns.length] = true
    else {
      aligns.push(ch)
      bars[aligns.length] = false
    }
  }
  const C = aligns.length
  if (!C || C > MAX_COLUMNS) return null
  const raw = splitBody(m[2])
  if (!raw) return null
  const cells = []
  const v = []
  const h = []
  const level = () => (h[cells.length] ||= Array(C).fill(false))
  for (let r = 0; r < raw.length; r++) {
    const row = raw[r].map(trimCell)
    // the lines written in front of a row
    for (;;) {
      let mm
      if ((mm = /^\\hline(?![a-zA-Z])/.exec(row[0]))) level().fill(true)
      else if ((mm = /^\\cline\s*\{\s*(\d+)\s*-\s*(\d+)\s*\}/.exec(row[0]))) {
        const from = +mm[1]
        const to = Math.min(+mm[2], C)
        if (from < 1 || from > to) return null
        for (let c = from - 1; c < to; c++) level()[c] = true
      } else break
      row[0] = trimCell(row[0].slice(mm[0].length))
    }
    // after the last \\ there is no row, only (perhaps) the bottom lines
    if (r === raw.length - 1 && row.length === 1 && row[0] === '') break
    if (row.length > C || cells.length >= MAX_ROWS) return null
    while (row.length < C) row.push('')
    const lines = bars.slice()
    const texts = []
    const own = []
    for (let c = 0; c < C; c++) {
      const mc = /^\\multicolumn(?![a-zA-Z])/.exec(row[c])
      if (!mc) {
        texts.push(row[c])
        own.push(null)
        continue
      }
      const n = group(row[c].slice(mc[0].length))
      const cols = n && group(n[1])
      const content = cols && group(cols[1])
      if (!content || content[1].trim() || n[0].replace(/\\ |\s/g, '') !== '1') return null
      const cs = cols[0].replace(/\\ |\s/g, '')
      if (!/^\|?[lcr]\|?$/.test(cs)) return null
      const letter = cs.replace(/\|/g, '')
      lines[c + 1] = cs.endsWith('|')
      if (c === 0) lines[0] = cs.startsWith('|')
      else if (cs.startsWith('|')) lines[c] = true
      texts.push(trimCell(content[0]))
      own.push(letter === aligns[c] ? null : letter)
    }
    cells.push(texts)
    v.push(lines)
    ;(h.own ||= []).push(own)
  }
  if (!cells.length) return null
  const cellAligns = h.own
  delete h.own
  for (let l = 0; l <= cells.length; l++) h[l] ||= Array(C).fill(false)
  h.length = cells.length + 1
  return { aligns, cells, v, h, cellAligns }
}

// The LaTeX of a table. An upright line is in the column list when most rows have it; a row that differs says so
// with \multicolumn{1}. A level line is \hline when whole, else \cline for each run of columns.
export function writeArray(t) {
  const R = t.cells.length
  const C = t.aligns.length
  const most = []
  for (let b = 0; b <= C; b++) most[b] = t.v.filter((row) => row[b]).length * 2 > R
  let spec = most[0] ? '|' : ''
  for (let c = 0; c < C; c++) spec += t.aligns[c] + (most[c + 1] ? '|' : '')
  const level = (l) => {
    const row = t.h[l]
    if (row.every(Boolean)) return '\\hline '
    let out = ''
    for (let c = 0; c < C; c++) {
      if (!row[c]) continue
      let e = c
      while (e + 1 < C && row[e + 1]) e++
      out += `\\cline{${c + 1}-${e + 1}}`
      c = e
    }
    return out
  }
  let out = `\\begin{array}{${spec}}` + level(0)
  for (let r = 0; r < R; r++) {
    const row = t.cells[r].map((text, c) => {
      const own = t.cellAligns?.[r]?.[c] || null
      const same = t.v[r][c + 1] === most[c + 1] && (c > 0 || t.v[r][0] === most[0]) && !own
      if (same) return text
      return `\\multicolumn{1}{${c === 0 && t.v[r][0] ? '|' : ''}${own || t.aligns[c]}${t.v[r][c + 1] ? '|' : ''}}{${text}}`
    })
    const below = level(r + 1)
    out += row.join('&') + (r < R - 1 || below ? '\\\\' : '') + below
  }
  return out.replace(/ $/, '') + '\\end{array}'
}

const copy = (t) => ({ aligns: t.aligns.slice(), cells: t.cells.map((r) => r.slice()), v: t.v.map((r) => r.slice()), h: t.h.map((r) => r.slice()), cellAligns: t.cellAligns?.map((r) => r.slice()) })
// every change gives a new table
export const setCell = (t, r, c, text) => {
  const n = copy(t)
  n.cells[r][c] = text
  return n
}
// the line on one side of one cell: side 'left' | 'right' | 'up' | 'down'
export function toggleSide(t, r, c, side) {
  const n = copy(t)
  if (side === 'left' || side === 'right') {
    const b = side === 'left' ? c : c + 1
    n.v[r][b] = !n.v[r][b]
  } else {
    const l = side === 'up' ? r : r + 1
    n.h[l][c] = !n.h[l][c]
  }
  return n
}
// the whole upright line at boundary b, or level line at l: on unless it is whole already
export function toggleUpright(t, b) {
  const n = copy(t)
  const on = !n.v.every((row) => row[b])
  n.v.forEach((row) => (row[b] = on))
  return n
}
export function toggleLevel(t, l) {
  const n = copy(t)
  const on = !n.h[l].every(Boolean)
  n.h[l] = n.h[l].map(() => on)
  return n
}
// a new empty row under row r: the upright lines go on through it, the line that was under row r stays under it
export function addRow(t, r) {
  if (t.cells.length >= MAX_ROWS) return t
  const n = copy(t)
  const C = n.aligns.length
  n.cells.splice(r + 1, 0, Array(C).fill(''))
  n.v.splice(r + 1, 0, n.v[r].slice())
  n.h.splice(r + 1, 0, Array(C).fill(false))
  n.cellAligns?.splice(r + 1, 0, Array(C).fill(null))
  return n
}
// a new empty column right of column c: level lines go on through it, the upright line stays on its right
export function addColumn(t, c) {
  if (t.aligns.length >= MAX_COLUMNS) return t
  const n = copy(t)
  n.aligns.splice(c + 1, 0, n.aligns[c])
  n.cells.forEach((row) => row.splice(c + 1, 0, ''))
  n.v.forEach((row) => row.splice(c + 1, 0, false))
  n.h.forEach((row) => row.splice(c + 1, 0, row[c]))
  n.cellAligns?.forEach((row) => row.splice(c + 1, 0, null))
  return n
}
export const rowEmpty = (t, r) => t.cells[r].every((x) => !x.trim())
export const columnEmpty = (t, c) => t.cells.every((row) => !row[c].trim())
export function removeRow(t, r) {
  if (t.cells.length < 2) return t
  const n = copy(t)
  n.cells.splice(r, 1)
  n.v.splice(r, 1)
  // the line above the row goes with it, unless it is the table's top
  n.h.splice(r === 0 ? 1 : r, 1)
  n.cellAligns?.splice(r, 1)
  return n
}
export function removeColumn(t, c) {
  if (t.aligns.length < 2) return t
  const n = copy(t)
  n.aligns.splice(c, 1)
  n.cells.forEach((row) => row.splice(c, 1))
  n.v.forEach((row) => row.splice(c === 0 ? 1 : c, 1))
  n.h.forEach((row) => row.splice(c, 1))
  n.cellAligns?.forEach((row) => row.splice(c, 1))
  return n
}
// l → c → r → l for a whole column
export function cycleAlign(t, c) {
  const n = copy(t)
  n.aligns[c] = { l: 'c', c: 'r', r: 'l' }[n.aligns[c]]
  n.cellAligns?.forEach((row) => (row[c] = null))
  return n
}

// ready shapes to start from
export const SHAPES = [
  { id: 'synthetic', name: 'Synthetic division', tex: '\\begin{array}{r|rrrr}&&&&\\\\&&&&\\\\\\cline{2-5}\\multicolumn{1}{r}{}&&&&\\end{array}' },
  { id: 'signs', name: 'Sign chart', tex: '\\begin{array}{l|c|c|c}&&&\\\\\\hline &&&\\\\&&&\\\\\\hline &&&\\end{array}' },
  { id: 'values', name: 'Value table', tex: '\\begin{array}{c|ccccc}x&&&&&\\\\\\hline f(x)&&&&&\\end{array}' },
  { id: 'augmented', name: 'Augmented matrix', tex: '\\begin{array}{|rrr|r|}&&&\\\\&&&\\\\&&&\\end{array}' },
  { id: 'empty', name: 'Empty table', tex: '\\begin{array}{rr|r}&&\\\\\\hline &&\\end{array}' },
]

// ---------- the grid
// box: the open formula's .math-editor; code: its LaTeX field, which the editor saves. Returns null when the grid cannot
// show the LaTeX. The field is written only when something changes, so an array that is looked at stays as typed.
// The symbol bar writes into the cell with the cursor: the editor package knows only its own formula box.
let writing = null // the field of that cell
if (typeof document !== 'undefined') document.addEventListener('mousedown', (e) => {
  const b = e.target.closest?.('[data-testid^="math-command-"], [data-testid="special-character"]')
  if (!b || !writing?.el().contains(document.activeElement)) return
  e.preventDefault()
  e.stopPropagation()
  if (b.dataset.latex != null) return writing.write(b.dataset.latex)
  const action = b.dataset.testid.slice('math-command-'.length)
  // as the package does it: a ready piece is written, a command opens its places
  writing[/\{|^[[\]]x/.test(action) ? 'write' : action.endsWith('_') && action !== '_' ? 'typedText' : 'cmd'](action)
}, true)

const SIDES = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
const ALIGN_NAME = { l: 'left', c: 'center', r: 'right' }
// An editor says itself that a table or code is open in it (style.css), until writing.js sees that it is gone
export function tell(box) {
  const host = box.closest('.editor-host')
  host?.classList.toggle('dq-tabled', box.matches('.dq-table'))
  host?.classList.toggle('dq-coded', box.matches('.dq-code:is(:not(.dq-table), .dq-table-code)'))
}

// size: how large the picture of the table is (writing.js sizeOf); shown: the picture stands beside the code from now on
export function mount(box, code, { size = async () => null, shown = () => {} } = {}) {
  let table = parseArray(code.value)
  if (!table) return null
  const doc = box.ownerDocument
  const win = doc.defaultView
  const el = (tag, cls, attrs = {}) => {
    const n = doc.createElement(tag)
    if (cls) n.className = cls
    for (const [k, val] of Object.entries(attrs)) n.setAttribute(k, val)
    return n
  }
  const root = el('div', 'dq-grid', { contenteditable: 'false', tabindex: '-1' })
  const body = el('div', 'dq-grid-body')
  const foot = el('div', 'dq-grid-foot')
  foot.innerHTML = '<span><kbd>Enter</kbd> row</span><span><kbd>Tab</kbd> column</span><span><kbd>Alt</kbd> <kbd>Arrow</kbd> a line</span><span>Shift too: the whole line</span>'
  const codeToggle = el('button', 'dq-grid-code', { type: 'button', 'aria-pressed': 'false', 'aria-label': 'Show the LaTeX of this table' })
  codeToggle.textContent = 'LaTeX'
  foot.appendChild(codeToggle)
  // a finger has no pointer to show the handles with: this shows them, and hides them again
  const hands = el('button', 'dq-hands', { type: 'button', tabindex: '-1', 'aria-expanded': 'false', 'aria-label': 'Lines, rows and columns' })
  hands.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2.5 6h11M2.5 10.5h11M6 2.5v11M10.5 2.5v11"/></svg>'
  const scroll = el('div', 'dq-scroll')
  scroll.appendChild(body)
  root.append(scroll, hands, foot)
  box.appendChild(root)
  box.classList.add('dq-table')
  tell(box)

  let written = code.value
  const setValue = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set
  const write = () => {
    written = writeArray(table)
    setValue.call(code, written)
    code.dispatchEvent(new win.Event('input', { bubbles: true }))
    later()
  }
  let unread = false // a cell has a command the formula box does not know
  const fields = new Map() // "row-column" -> MathQuill's field
  const lineOf = new Map() // and its element
  const focusCell = (r, c, at = 'end') => {
    const f = fields.get(`${Math.max(0, Math.min(r, table.cells.length - 1))}-${Math.max(0, Math.min(c, table.aligns.length - 1))}`)
    if (!f) return
    f.focus()
    at === 'start' ? f.moveToLeftEnd() : f.moveToRightEnd()
  }
  const tick = (cls, count, total, label, data) => {
    const b = el('button', `dq-tick ${cls} ${count === total ? 'whole' : count ? 'part' : ''}`, { type: 'button', tabindex: '-1', 'aria-label': label, title: label, ...data })
    b.appendChild(el('b'))
    return b
  }
  const edge = (cls, on, label, data) => {
    const b = el('button', `dq-edge ${cls}${on ? ' on' : ''}`, { type: 'button', tabindex: '-1', 'aria-label': label, 'aria-pressed': String(on), ...data })
    b.appendChild(el('i'))
    return b
  }
  // LaTeX's rows: room for a line of text at least, for what is taller in them, and a gap (in em)
  const ROW = { up: 0.8, down: 0.22, gap: 0.39 }
  function layout() {
    const em = parseFloat(win.getComputedStyle(body).fontSize)
    if (!body.isConnected || !em || !body.offsetParent) return
    const rows = table.cells.map(() => ({ up: ROW.up, down: ROW.down }))
    const cells = [...fields.keys()].map((key) => {
      const line = lineOf.get(key)
      const base = line.previousElementSibling.getBoundingClientRect().bottom
      const ink = trimCell(fields.get(key).latex()) ? inkOf(line, base) : null
      const row = rows[key.split('-')[0]]
      if (ink) ((row.up = Math.max(row.up, ink.up / em - 0.14)), (row.down = Math.max(row.down, ink.down / em - 0.18)))
      return { cell: line.parentElement, row, at: base - line.parentElement.getBoundingClientRect().top }
    })
    body.style.gridTemplateRows = '0 ' + rows.map((r) => (r.up + r.down + ROW.gap).toFixed(3) + 'em').join(' ')
    for (const { cell, row, at } of cells) cell.style.marginTop = ((row.up + ROW.gap / 2) * em - at).toFixed(2) + 'px'
    root.classList.toggle('dq-wide', body.offsetWidth > (box.closest('.rich-text-editor')?.clientWidth || Infinity) - 40)
    seat()
  }
  // The table takes the room of its picture, and its middle stands where the picture's does: on the line's axis
  let picture = null
  function seat() {
    const em = parseFloat(win.getComputedStyle(body).fontSize)
    const text = parseFloat(win.getComputedStyle(box.parentElement).fontSize)
    const half = body.getBoundingClientRect().height / 2
    const axis = 0.25 * em
    const down = picture ? -picture.va * text : half - axis
    const up = picture ? (picture.h + picture.va) * text : half + axis
    // a table without lines has no room at its sides
    const lined = table.v.some((r) => r.some(Boolean)) || table.h.some((r) => r.some(Boolean))
    const left = 0.455 * em - (lined ? 0 : 0.37 * em)
    const right = picture ? picture.w * text - left - body.offsetWidth : left
    body.style.margin = [up - half - axis, right, down - half + axis, left].map((x) => x.toFixed(2) + 'px').join(' ')
    box.style.verticalAlign = (-down).toFixed(2) + 'px'
  }
  let sizing = 0
  const measure = () => {
    const mine = ++sizing
    size().then((m) => {
      if (mine !== sizing || !root.isConnected) return
      picture = m
      seat()
    })
  }
  let pause = 0
  const later = () => (clearTimeout(pause), (pause = setTimeout(measure, 150)))
  const place = (n, row, column) => ((n.style.gridArea = `${row} / ${column}`), body.appendChild(n), n)
  function render() {
    const R = table.cells.length
    const C = table.aligns.length
    body.textContent = ''
    fields.clear()
    lineOf.clear()
    body.style.gridTemplateColumns = `0 repeat(${C}, max-content)`
    for (let c = 0; c < C; c++) {
      const top = place(el('div', 'dq-rail-top'), 1, c + 2)
      const count = (b) => table.v.filter((row) => row[b]).length
      if (c === 0) top.appendChild(tick('first', count(0), R, 'Line down the left side of the table', { 'data-upright': 0 }))
      top.appendChild(tick('', count(c + 1), R, c === C - 1 ? 'Line down the right side of the table' : `Line down the whole table after column ${c + 1}`, { 'data-upright': c + 1 }))
      const a = el('button', 'dq-align', { type: 'button', tabindex: '-1', 'data-align': c, 'aria-label': `Column ${c + 1} is aligned ${ALIGN_NAME[table.aligns[c]]}: click to change` })
      a.innerHTML = `<i class="${table.aligns[c]}"></i>`
      top.appendChild(a)
    }
    for (let r = 0; r < R; r++) {
      const rail = place(el('div', 'dq-rail-left'), r + 2, 1)
      const count = (l) => table.h[l].filter(Boolean).length
      if (r === 0) rail.appendChild(tick('first', count(0), C, 'Line across the top of the table', { 'data-level': 0 }))
      rail.appendChild(tick('', count(r + 1), C, r === R - 1 ? 'Line across the bottom of the table' : `Line across the whole table under row ${r + 1}`, { 'data-level': r + 1 }))
      for (let c = 0; c < C; c++) {
        const lines = place(el('div', 'dq-lines', { 'data-at': `${r}-${c}` }), r + 2, c + 2)
        if (c === 0) lines.appendChild(edge('v first', table.v[r][0], `Line left of row ${r + 1}`, { 'data-v': `${r}-0` }))
        if (r === 0) lines.appendChild(edge('h first', table.h[0][c], `Line above column ${c + 1}`, { 'data-h': `0-${c}` }))
        lines.appendChild(edge('v', table.v[r][c + 1], `Line right of row ${r + 1}, column ${c + 1}`, { 'data-v': `${r}-${c + 1}` }))
        lines.appendChild(edge('h', table.h[r + 1][c], `Line under row ${r + 1}, column ${c + 1}`, { 'data-h': `${r + 1}-${c}` }))
        const cell = place(el('div', `dq-cell to-${table.cellAligns?.[r]?.[c] || table.aligns[c]}`), r + 2, c + 2)
        const line = el('span', 'dq-print')
        cell.append(el('i', 'dq-base'), line) // the first one marks the baseline
        let ready = false
        const out = (rr, cc, at) => () => rr >= 0 && cc >= 0 && rr < R && cc < C && focusCell(rr, cc, at)
        const field = mathLine(line, {
          edit(f) {
            cell.classList.toggle('dq-blank', !trimCell(f.latex()))
            if (!ready) return
            dress(line)
            table = setCell(table, r, c, trimCell(f.latex()))
            layout()
            write()
          },
          upOutOf: out(r - 1, c),
          downOutOf: out(r + 1, c),
          moveOutOf: (dir) => (dir < 0 ? out(r, c - 1, 'end') : out(r, c + 1, 'start'))(),
        })
        field.latex(table.cells[r][c])
        if (table.cells[r][c] && !field.latex()) unread = true
        ready = true
        line.addEventListener('focusin', () => (writing = field))
        fields.set(`${r}-${c}`, field)
        lineOf.set(`${r}-${c}`, line)
        const t = line.querySelector('textarea')
        t.setAttribute('data-cell', `${r}-${c}`)
        t.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}`)
      }
    }
    const more = (cls, label) => {
      const b = el('button', `dq-more ${cls}`, { type: 'button', tabindex: '-1', 'aria-label': label })
      b.textContent = '+'
      return b
    }
    body.append(more('row', 'Add a row'), more('column', 'Add a column'))
    // all at once: it measures, and after each cell that made the browser lay the whole table out again
    for (const line of lineOf.values()) dress(line)
    layout()
  }
  // only lines changed: the cells stay, and a finger that is still down keeps what it began on
  function relined() {
    const whole = (n, on, all) => (n.classList.toggle('whole', on === all), n.classList.toggle('part', on > 0 && on < all))
    for (const b of body.querySelectorAll('.dq-edge')) {
      const [i, j] = (b.dataset.v || b.dataset.h).split('-')
      const on = b.dataset.v ? table.v[i][j] : table.h[i][j]
      b.classList.toggle('on', on)
      b.setAttribute('aria-pressed', String(on))
    }
    for (const n of body.querySelectorAll('[data-upright]')) whole(n, table.v.filter((row) => row[n.dataset.upright]).length, table.cells.length)
    for (const n of body.querySelectorAll('[data-level]')) whole(n, table.h[n.dataset.level].filter(Boolean).length, table.aligns.length)
    seat()
  }
  // a change of the table's shape or lines: written, drawn again, the caret kept (or put) in a cell
  const change = (next, r, c, at) => {
    if (next === table) return
    if (next.cells.length === table.cells.length && next.aligns.join() === table.aligns.join()) {
      table = next
      relined()
      return write()
    }
    const active = doc.activeElement?.getAttribute?.('data-cell')
    table = next
    // the cells are made again: the focus waits on the grid itself meanwhile, or the editor would take the formula
    // as left and close it
    if (root.contains(doc.activeElement)) root.focus({ preventScroll: true })
    write()
    render()
    if (r != null) focusCell(r, c, at)
    else if (active) focusCell(...active.split('-').map(Number))
  }
  let lastAdded = 'row'
  const position = (input) => input.getAttribute('data-cell').split('-').map(Number)

  body.addEventListener('keydown', (e) => {
    root.classList.toggle('dq-alt', e.altKey)
    if (!e.target.matches?.('[data-cell]') || e.isComposing) return
    const [r, c] = position(e.target)
    const stop = () => {
      e.preventDefault()
      e.stopPropagation()
    }
    if (e.key === 'Escape') {
      // back to the text: the editor closes a formula on Escape in its own formula box
      stop()
      const field = box.querySelector('.math-editor-equation-field textarea') || box.querySelector('.math-editor-equation-field')
      field?.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
      return
    }
    if (e.altKey && SIDES[e.key]) {
      stop()
      const side = SIDES[e.key]
      if (!e.shiftKey) return change(toggleSide(table, r, c, side))
      if (side === 'left' || side === 'right') return change(toggleUpright(table, side === 'left' ? c : c + 1))
      return change(toggleLevel(table, side === 'up' ? r : r + 1))
    }
    if (e.metaKey || e.ctrlKey) return
    // inside a matrix they are the matrix's own
    if ((e.key === 'Enter' || e.key === 'Tab') && e.target.closest('.dq-print')?.querySelector('.mq-matrix .mq-cursor')) return
    if (e.key === 'Enter') {
      stop()
      lastAdded = 'row'
      return change(addRow(table, r), r + 1, c)
    }
    if (e.key === 'Tab') {
      stop()
      if (e.shiftKey) return c > 0 ? focusCell(r, c - 1) : r > 0 ? focusCell(r - 1, table.aligns.length - 1) : undefined
      lastAdded = 'column'
      return change(addColumn(table, c), r, c + 1)
    }
    if (e.key === 'Backspace' && !table.cells[r][c]) {
      // an empty row or column goes; when the cell is in both, the one that was added last
      const row = table.cells.length > 1 && rowEmpty(table, r)
      const column = table.aligns.length > 1 && columnEmpty(table, c)
      if (!row && !column) return
      stop()
      if (column && (!row || lastAdded === 'column')) return change(removeColumn(table, c), r, c - 1)
      return change(removeRow(table, r), r - 1, c)
    }
    // a space is not part of a cell; two would be the "close the formula" of the text (doublespace.js)
    if (e.key === ' ' && !/\\[a-zA-Z]*$/.test(e.target.closest('.dq-print')?.querySelector('.mq-latex-command-input')?.textContent || '')) stop()
  }, true)
  body.addEventListener('keyup', () => root.classList.remove('dq-alt'))
  // Lines by mouse, finger or pencil: a press switches one, and going on along the row or column gives the cells passed the
  // same (so a line under five cells is one move).
  let drag = null
  const setEdge = (b, on) => {
    const vh = b.hasAttribute('data-v') ? 'v' : 'h'
    const [i, j] = b.getAttribute('data-' + vh).split('-').map(Number)
    const now = vh === 'v' ? table.v[i][j] : table.h[i][j]
    if (now === on) return
    const next = { ...table, v: table.v.map((x) => x.slice()), h: table.h.map((x) => x.slice()) }
    if (vh === 'v') next.v[i][j] = on
    else next.h[i][j] = on
    change(next)
  }
  root.addEventListener('mousedown', (e) => {
    // the caret stays in its cell (and the formula stays open)
    if (!e.target.closest('.dq-cell')) e.preventDefault()
    const at = !e.target.closest('.dq-edge') && e.target.closest('.dq-lines')?.getAttribute('data-at')
    // the empty part of a cell belongs to the cell
    if (at) focusCell(...at.split('-').map(Number))
  })
  // the line nearest to a point, of one kind or of both, no further than reach
  const nearest = (x, y, reach, kinds = ['v', 'h']) => {
    let best = null
    for (const vh of kinds) for (const b of body.querySelectorAll(`.dq-edge.${vh}`)) {
      const r = b.getBoundingClientRect()
      const dx = vh === 'v' ? Math.abs(x - (r.left + r.right) / 2) : Math.max(r.left - x, x - r.right, 0)
      const dy = vh === 'h' ? Math.abs(y - (r.top + r.bottom) / 2) : Math.max(r.top - y, y - r.bottom, 0)
      const d = Math.hypot(dx, dy)
      if (d <= reach && (!best || d < best.d)) best = { b, vh, d }
    }
    return best
  }
  root.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.dq-edge') || e.button !== 0 || !e.isPrimary) return
    root.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, reach: e.pointerType === 'mouse' ? 6 : 14 }
    // a finger covers lines of both kinds: which way it goes tells the kind
    if (e.pointerType === 'mouse') begin()
  })
  const begin = (kinds) => {
    const n = nearest(drag.x, drag.y, drag.reach, kinds)
    if (!n) return
    drag.vh = n.vh
    drag.on = !n.b.classList.contains('on')
    setEdge(n.b, drag.on)
  }
  root.addEventListener('pointermove', (e) => {
    if (!drag) return
    if (!drag.vh) {
      const [dx, dy] = [Math.abs(e.clientX - drag.x), Math.abs(e.clientY - drag.y)]
      if (Math.max(dx, dy) < 8) return
      begin([dx > dy ? 'h' : 'v'])
    }
    const n = drag.vh && nearest(e.clientX, e.clientY, drag.reach, [drag.vh])
    if (n) setEdge(n.b, drag.on)
  })
  root.addEventListener('pointerup', () => {
    if (drag && !drag.vh) begin()
    drag = null
  })
  root.addEventListener('pointercancel', () => (drag = null))
  root.addEventListener('click', (e) => {
    const t = e.target.closest('.dq-tick, .dq-align, .dq-grid-code, .dq-more, .dq-hands')
    if (!t) return
    if (t === hands) hands.setAttribute('aria-expanded', String(root.classList.toggle('dq-show')))
    else if (t.classList.contains('row')) change(addRow(table, table.cells.length - 1), table.cells.length, 0)
    else if (t.classList.contains('column')) change(addColumn(table, table.aligns.length - 1), 0, table.aligns.length)
    else if (t.hasAttribute('data-upright')) change(toggleUpright(table, +t.getAttribute('data-upright')))
    else if (t.hasAttribute('data-level')) change(toggleLevel(table, +t.getAttribute('data-level')))
    else if (t.hasAttribute('data-align')) change(cycleAlign(table, +t.getAttribute('data-align')))
    else {
      const on = box.classList.toggle('dq-table-code')
      tell(box)
      if (on) shown()
      codeToggle.setAttribute('aria-pressed', String(on))
    }
  })
  // the LaTeX changed from outside the grid (typed in the code, undo): the grid follows, or steps aside when the
  // code is no longer a table it can show
  code.addEventListener('input', () => {
    if (code.value === written) return
    const t = parseArray(code.value)
    written = code.value
    root.hidden = !t
    box.classList.toggle('dq-table', Boolean(t))
    tell(box)
    if (t) {
      table = t
      render()
    }
  })
  render()
  if (unread) {
    // it is edited as code, where nothing of it is lost
    root.remove()
    box.classList.remove('dq-table')
    tell(box)
    return null
  }
  measure()
  // the letters can come after the table
  doc.fonts?.ready.then(() => root.isConnected && layout())
  return { root, focus: () => focusCell(0, 0), table: () => table }
}
