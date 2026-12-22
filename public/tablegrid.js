// Tables in the formula editor. The formula box of the exam editor (MathQuill) cannot show \begin{array}, so an
// array is edited in a grid of Desq's own: one field per cell, Enter for a new row, Tab for a new column, and every
// line placed by hand: a click between two cells (or Alt+Arrow) for one cell's line, a dot on the top or left rail
// (or Alt+Shift+Arrow) for a line through the whole table. What it writes is ordinary LaTeX (| in the column
// list, \hline, \cline, \multicolumn), so the table also works in the exam's own editor.
//
// This file has two halves: the model (parse, write and change a table; no DOM, tested in test/tablegrid.test.mjs)
// and mount(), the grid itself.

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
// mount(box, code): box is the open formula's .math-editor, code its LaTeX field (the editor package's own; what is
// written there is what the editor saves and draws). Returns null when the LaTeX is not a table the grid can show.
// The grid writes the field only when something is changed in it, so an array that is only looked at stays as typed.
const SIDES = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }
const ALIGN_NAME = { l: 'left', c: 'centre', r: 'right' }
export function mount(box, code) {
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
  foot.innerHTML =
    '<span><kbd>Enter</kbd> row</span><span><kbd>Tab</kbd> column</span><span><kbd>Alt</kbd> <kbd>Arrow</kbd> line by this cell</span><span><kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>Arrow</kbd> whole line</span><span>or click between cells</span>'
  const codeToggle = el('button', 'dq-grid-code', { type: 'button', 'aria-pressed': 'false', title: 'Show the LaTeX of this table' })
  codeToggle.textContent = 'LaTeX'
  foot.appendChild(codeToggle)
  root.append(body, foot)
  box.appendChild(root)
  box.classList.add('dq-table')

  let written = code.value
  const setValue = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set
  // the picture of the table is shown above the grid only when a cell holds more than plain numbers and letters
  // (a power, a fraction, a command): then what is typed and what is drawn differ
  const showPicture = () => box.classList.toggle('dq-table-rich', table.cells.some((row) => row.some((x) => /[\\^_{]/.test(x))))
  const write = () => {
    showPicture()
    written = writeArray(table)
    setValue.call(code, written)
    code.dispatchEvent(new win.Event('input', { bubbles: true }))
  }
  const cellAt = (r, c) => body.querySelector(`[data-cell="${r}-${c}"]`)
  const focusCell = (r, c, at = 'end') => {
    const input = cellAt(Math.max(0, Math.min(r, table.cells.length - 1)), Math.max(0, Math.min(c, table.aligns.length - 1)))
    if (!input) return
    input.focus()
    const n = at === 'start' ? 0 : input.value.length
    input.setSelectionRange(n, n)
  }
  const widthOf = (text) => `${Math.max(46, Math.round(text.length * 9.5) + 26)}px`
  const fitColumn = (c) => {
    const w = widthOf(table.cells.reduce((a, row) => (row[c].length > a.length ? row[c] : a), ''))
    body.querySelectorAll(`[data-col="${c}"]`).forEach((n) => (n.style.minWidth = w))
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
  function render() {
    const R = table.cells.length
    const C = table.aligns.length
    body.textContent = ''
    body.style.gridTemplateColumns = `20px repeat(${C}, max-content)`
    body.appendChild(el('span', 'dq-corner'))
    for (let c = 0; c < C; c++) {
      const top = el('div', 'dq-rail-top', { 'data-col': c })
      const count = (b) => table.v.filter((row) => row[b]).length
      if (c === 0) top.appendChild(tick('first', count(0), R, 'Line down the left side of the table', { 'data-upright': 0 }))
      top.appendChild(tick('', count(c + 1), R, c === C - 1 ? 'Line down the right side of the table' : `Line down the whole table after column ${c + 1}`, { 'data-upright': c + 1 }))
      const a = el('button', 'dq-align', { type: 'button', tabindex: '-1', 'data-align': c, title: `Column ${c + 1} is aligned ${ALIGN_NAME[table.aligns[c]]}: click to change`, 'aria-label': `Alignment of column ${c + 1}: ${ALIGN_NAME[table.aligns[c]]}` })
      a.textContent = table.aligns[c]
      top.appendChild(a)
      body.appendChild(top)
    }
    for (let r = 0; r < R; r++) {
      const rail = el('div', 'dq-rail-left')
      const count = (l) => table.h[l].filter(Boolean).length
      if (r === 0) rail.appendChild(tick('first', count(0), C, 'Line across the top of the table', { 'data-level': 0 }))
      rail.appendChild(tick('', count(r + 1), C, r === R - 1 ? 'Line across the bottom of the table' : `Line across the whole table under row ${r + 1}`, { 'data-level': r + 1 }))
      body.appendChild(rail)
      for (let c = 0; c < C; c++) {
        const cell = el('div', 'dq-cell', { 'data-col': c })
        const input = el('input', '', { type: 'text', 'data-cell': `${r}-${c}`, 'aria-label': `Row ${r + 1}, column ${c + 1}`, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' })
        input.value = table.cells[r][c]
        input.style.textAlign = { l: 'left', c: 'center', r: 'right' }[table.cellAligns?.[r]?.[c] || table.aligns[c]]
        cell.appendChild(input)
        if (c === 0) cell.appendChild(edge('v first', table.v[r][0], `Line left of row ${r + 1}`, { 'data-v': `${r}-0` }))
        if (r === 0) cell.appendChild(edge('h first', table.h[0][c], `Line above column ${c + 1}`, { 'data-h': `0-${c}` }))
        cell.appendChild(edge('v', table.v[r][c + 1], `Line right of row ${r + 1}, column ${c + 1}`, { 'data-v': `${r}-${c + 1}` }))
        cell.appendChild(edge('h', table.h[r + 1][c], `Line under row ${r + 1}, column ${c + 1}`, { 'data-h': `${r + 1}-${c}` }))
        body.appendChild(cell)
      }
    }
    for (let c = 0; c < C; c++) fitColumn(c)
  }
  // a change of the table's shape or lines: written, drawn again, the caret kept (or put) in a cell
  const change = (next, r, c, at) => {
    if (next === table) return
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

  body.addEventListener('input', (e) => {
    if (!e.target.matches?.('input[data-cell]')) return
    const [r, c] = position(e.target)
    table = setCell(table, r, c, e.target.value)
    fitColumn(c)
    write()
  })
  body.addEventListener('keydown', (e) => {
    if (!e.target.matches?.('input[data-cell]') || e.isComposing) return
    const [r, c] = position(e.target)
    const input = e.target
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
    if (e.key === 'Backspace' && input.value === '') {
      // an empty row or column goes; when the cell is in both, the one that was added last
      const row = table.cells.length > 1 && rowEmpty(table, r)
      const column = table.aligns.length > 1 && columnEmpty(table, c)
      if (!row && !column) return
      stop()
      if (column && (!row || lastAdded === 'column')) return change(removeColumn(table, c), r, c - 1)
      return change(removeRow(table, r), r - 1, c)
    }
    const move = (rr, cc, at) => {
      if (rr < 0 || cc < 0 || rr >= table.cells.length || cc >= table.aligns.length) return
      stop()
      focusCell(rr, cc, at)
    }
    if (e.key === 'ArrowUp') move(r - 1, c)
    else if (e.key === 'ArrowDown') move(r + 1, c)
    else if (e.key === 'ArrowLeft' && input.selectionStart === 0 && input.selectionEnd === 0) move(r, c - 1, 'end')
    else if (e.key === 'ArrowRight' && input.selectionStart === input.value.length) move(r, c + 1, 'start')
    // a space is not part of a cell; two would be the "close the formula" of the text (doublespace.js)
    else if (e.key === ' ') stop()
  })
  // lines by the mouse: a click switches one, and going on along the row or column with the button down gives the
  // cells passed the same (so a line under five cells is one move)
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
    if (!e.target.closest('input')) e.preventDefault()
    const b = e.target.closest('.dq-edge')
    if (!b || e.button !== 0) return
    const vh = b.hasAttribute('data-v') ? 'v' : 'h'
    const [i, j] = b.getAttribute('data-' + vh).split('-').map(Number)
    drag = { vh, on: !(vh === 'v' ? table.v[i][j] : table.h[i][j]) }
    setEdge(b, drag.on)
  })
  root.addEventListener('mouseover', (e) => {
    if (!drag || !(e.buttons & 1)) return (drag = null)
    const b = e.target.closest('.dq-edge')
    if (b && b.hasAttribute('data-' + drag.vh)) setEdge(b, drag.on)
  })
  doc.addEventListener('mouseup', () => (drag = null))
  root.addEventListener('click', (e) => {
    const t = e.target.closest('.dq-tick, .dq-align, .dq-grid-code')
    if (!t) return
    if (t.hasAttribute('data-upright')) change(toggleUpright(table, +t.getAttribute('data-upright')))
    else if (t.hasAttribute('data-level')) change(toggleLevel(table, +t.getAttribute('data-level')))
    else if (t.hasAttribute('data-align')) change(cycleAlign(table, +t.getAttribute('data-align')))
    else {
      const on = box.classList.toggle('dq-table-code')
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
    if (t) {
      table = t
      showPicture()
      render()
    }
  })
  showPicture()
  render()
  return { root, focus: () => focusCell(0, 0), table: () => table }
}
