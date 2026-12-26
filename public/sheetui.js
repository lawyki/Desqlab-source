// The spreadsheet tab of the calculator (public/calcui.js opens it; public/sheet.js is its cells, formulas and fits).
//
// One text field does all the writing: it lies over the chosen cell, empty until something is typed, so a phone has its
// keyboard and nothing is focused twice. Works like the spreadsheets people know: arrows, Enter, Tab, Shift for a
// range, copy and paste to and from Excel, the corner of the range pulled down, and a cell pressed while a formula is
// written goes into the formula. A formula written at the top of an empty column fills the column.

import * as S from './sheet.js'
import * as F from './figure.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const KINDS = [['', 'No fit'], ['line', 'Straight line'], ['origin', 'Line through the origin'], ['parabola', 'Parabola'], ['exp', 'Exponential']]
const nameOf = (c, r) => `${S.letterOf(c)}${r + 1}`

// root: where it is drawn; sheet: what it holds; tables(): the task's tables as sheets; src(tex): a formula's picture;
// change(sheet): something changed; graph(figure): the graph goes into the answer; line(tex): the fit goes to the
// calculator's lines; say(text, bad)
export function mount(root, { sheet: start, comma = false, tables = () => [], src, change, graph, line, say, linked = () => false }) {
  const doc = root.ownerDocument
  let sheet = S.clean(start) || S.fresh()
  let sel = { c: 0, r: 0, c2: 0, r2: 0 } // from the chosen cell to the other corner
  let editing = false
  let pointing = null // the reference a press writes into a formula: { at, end }
  root.innerHTML = `<div class="cs-from"></div>
    <div class="cs-scroll" tabindex="-1"><table class="cs-grid" translate="no"></table><input class="cs-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Cell" translate="no" /><span class="cs-pull" aria-hidden="true"></span></div>
    <div class="cs-data"></div>`
  const $ = (s) => root.querySelector(s)
  const grid = $('.cs-grid')
  const input = $('.cs-in')
  const pull = $('.cs-pull')
  const box = $('.cs-scroll')
  const text = (c, r) => sheet.c[c]?.[r] || ''
  const box4 = () => ({ c1: Math.min(sel.c, sel.c2), c2: Math.max(sel.c, sel.c2), r1: Math.min(sel.r, sel.r2), r2: Math.max(sel.r, sel.r2) })
  let at = S.values(sheet)

  // ---- changes, each one step of undo
  const past = []
  const ahead = []
  const keep = () => {
    past.push(JSON.stringify([sheet, sel]))
    if (past.length > 100) past.shift()
    ahead.length = 0
  }
  function put(c, r, v) {
    if (c >= S.MAX_COLS || r >= S.MAX_ROWS) return false
    while (sheet.c.length <= c) sheet.c.push([])
    while (sheet.n.length < sheet.c.length) sheet.n.push('')
    const col = sheet.c[c]
    while (col.length <= r) col.push('')
    col[r] = v
    while (col.length && !col.at(-1)) col.pop()
    return true
  }
  function changed() {
    // the first two columns with numbers are what is drawn, until something else is chosen
    at = S.values(sheet)
    const nums = S.numeric(sheet, at)
    if (sheet.f && !(nums.includes(sheet.f.x) && nums.includes(sheet.f.y))) delete sheet.f
    if (!sheet.f && nums.length > 1) sheet.f = { x: nums[0], y: nums[1], k: '' }
    if (comma) sheet.d = 1
    else delete sheet.d
    draw()
    change(S.clean(sheet))
  }
  function back(from, to) {
    if (!from.length) return
    to.push(JSON.stringify([sheet, sel]))
    ;[sheet, sel] = JSON.parse(from.pop())
    editing = false
    input.value = ''
    changed()
    choose(sel.c, sel.r)
  }

  // ---- the grid
  function draw() {
    const long = Math.max(0, ...sheet.c.map((x) => x.length))
    const cols = Math.min(S.MAX_COLS, Math.max(4, sheet.c.length + 1))
    const rows = Math.min(S.MAX_ROWS, Math.max(6, long + 2))
    const cell = (c, r) => {
      const { v, bad } = at(c, r) // what is wrong is said under the grid when the cell is chosen
      if (bad) return `<td data-c="${c}" data-r="${r}" class="bad">!</td>`
      const t = text(c, r)
      return `<td data-c="${c}" data-r="${r}"${typeof v === 'number' ? '' : ' class="words"'}>${esc(typeof v === 'number' ? (t.startsWith('=') ? S.numberText(v, comma) : S.shown(t, comma).replace('-', '−')) : v)}</td>`
    }
    const out = new Set(sheet.f?.s || [])
    grid.innerHTML = `<thead><tr><th></th>${Array.from({ length: cols }, (_, c) => `<th data-c="${c}"><span>${S.letterOf(c)}</span><input type="text" class="cs-name" data-name="${c}" value="${esc(sheet.n[c] || '')}" placeholder="${c === 0 && !long ? 't (s)' : ''}" maxlength="40" autocomplete="off" spellcheck="false" aria-label="Name of column ${S.letterOf(c)}" /></th>`).join('')}</tr></thead>
      <tbody>${Array.from({ length: rows }, (_, r) => `<tr${out.has(r) ? ' class="out"' : ''}><th scope="row" data-row="${r}">${r + 1}</th>${Array.from({ length: cols }, (_, c) => cell(c, r)).join('')}</tr>`).join('')}</tbody>`
    light()
    from()
    data()
  }
  const tdOf = (c, r) => grid.querySelector(`td[data-c="${c}"][data-r="${r}"]`)
  function light() {
    const b = box4()
    grid.querySelectorAll('.on').forEach((x) => x.classList.remove('on'))
    for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) tdOf(c, r)?.classList.add('on')
    const td = tdOf(sel.c, sel.r)
    if (!td) return
    const [a, o] = [td.getBoundingClientRect(), box.getBoundingClientRect()]
    const x = a.left - o.left + box.scrollLeft
    const y = a.top - o.top + box.scrollTop
    input.style.transform = `translate(${x}px, ${y}px)`
    input.style.width = `${Math.max(a.width, editing ? Math.min(320, input.value.length * 8.5 + 24) : 0)}px`
    input.style.height = `${a.height}px`
    input.classList.toggle('editing', editing)
    const last = tdOf(b.c2, b.r2)?.getBoundingClientRect()
    pull.hidden = editing || !last || !filledIn(b)
    if (last) pull.style.transform = `translate(${last.right - o.left + box.scrollLeft - 5}px, ${last.bottom - o.top + box.scrollTop - 5}px)`
    tell(b)
  }
  const filledIn = (b) => sheet.c.slice(b.c1, b.c2 + 1).some((col) => col.slice(b.r1, b.r2 + 1).some(Boolean))
  // under the grid: what is in the chosen cell, or what the chosen numbers add up to
  function tell(b) {
    if (editing) return say(input.value.startsWith('=') ? 'Press a cell to put it in the formula.' : '')
    const { bad } = at(sel.c, sel.r)
    if (bad) return say(bad, true)
    if (b.c1 !== b.c2 || b.r1 !== b.r2) {
      const v = []
      for (let c = b.c1; c <= b.c2; c++) for (let r = b.r1; r <= b.r2; r++) if (typeof at(c, r).v === 'number') v.push(at(c, r).v)
      const sum = v.reduce((x, y) => x + y, 0)
      if (v.length > 1) return say(`Average ${S.numberText(sum / v.length, comma)} · Sum ${S.numberText(sum, comma)} · Count ${v.length}`)
    }
    const t = text(sel.c, sel.r)
    say(t.startsWith('=') ? `${nameOf(sel.c, sel.r)} ${S.shown(t, comma)}` : sheet.c.length ? 'Start a formula with =, for example =B1^2.' : 'Type numbers, or paste them from Excel.')
  }
  function choose(c, r, { far = false, focus = true } = {}) {
    c = Math.max(0, Math.min(S.MAX_COLS - 1, c))
    r = Math.max(0, Math.min(S.MAX_ROWS - 1, r))
    if (far) (sel.c2 = c), (sel.r2 = r)
    else sel = { c, r, c2: c, r2: r }
    // the grid is as large as what is in it, and grows under the cursor
    if (!tdOf(c, r)) {
      if (r >= Math.max(6, ...sheet.c.map((x) => x.length + 2)) || c >= Math.max(4, sheet.c.length + 1)) return choose(Math.min(c, Math.max(4, sheet.c.length + 1) - 1), Math.min(r, Math.max(6, ...sheet.c.map((x) => x.length + 2)) - 1), { far, focus })
      draw()
    }
    const td = tdOf(c, r)
    if (td) {
      const [a, o] = [td.getBoundingClientRect(), box.getBoundingClientRect()]
      const [head, side] = [grid.tHead.offsetHeight, grid.rows[0].cells[0].offsetWidth]
      if (a.top < o.top + head) box.scrollTop -= o.top + head - a.top
      else if (a.bottom > o.top + box.clientHeight) box.scrollTop += a.bottom - o.top - box.clientHeight
      if (a.left < o.left + side) box.scrollLeft -= o.left + side - a.left
      else if (a.right > o.left + box.clientWidth) box.scrollLeft += a.right - o.left - box.clientWidth
    }
    light()
    if (focus) input.focus({ preventScroll: true })
  }

  // ---- writing in a cell
  function edit(value = S.shown(text(sel.c, sel.r), comma)) {
    editing = true
    sel.c2 = sel.c
    sel.r2 = sel.r
    input.value = value
    pointing = null
    light()
  }
  // the cell as it is left: false when nothing was being written
  function commit() {
    if (!editing) return false
    const v = S.typed(input.value, comma)
    editing = false
    pointing = null
    input.value = ''
    const { c, r } = sel
    if (v === text(c, r)) return light(), false
    keep()
    if (!put(c, r, v)) return false
    let said = ''
    // a formula in the first free place of a column goes on down beside the numbers it stands by
    const refs = [...v.matchAll(/(?<![\w$])[A-Za-z]\$?(\d+)(?![\w(])/g)]
    const long = Math.max(0, ...sheet.c.filter((_, k) => k !== c).map((x) => x.length))
    if (v.startsWith('=') && refs.length && !/:/.test(v) && !sheet.c[c].some((x, i) => x && i !== r) && r < 3 && long > r + 1) {
      const fill = S.pulled([v], long - r - 1)
      const now = S.values(sheet)
      if (!now(c, r).bad) {
        fill.forEach((x, i) => put(c, r + 1 + i, x))
        // the ends of the data have no neighbour to reckon with
        const after = S.values(sheet)
        for (let k = long - 1; k > r && after(c, k).bad; k--) put(c, k, '')
        said = `Filled down to row ${sheet.c[c].length}. Undo takes it back.`
      }
    }
    changed()
    if (said) setTimeout(() => say(said))
    return true
  }
  const cancel = () => {
    editing = false
    input.value = ''
    light()
  }
  input.addEventListener('input', () => {
    if (!editing) edit(input.value)
    pointing = null
    light()
  })
  input.addEventListener('blur', () => setTimeout(() => editing && doc.activeElement !== input && root.isConnected && commit()))
  const canPoint = () => {
    if (!editing || !input.value.startsWith('=')) return false
    return pointing || /[-=+*/^(;,:]\s*$/.test(input.value.slice(0, input.selectionStart))
  }
  function point(c, r, far) {
    const name = nameOf(c, r)
    if (!pointing || !far) {
      const [s, e] = pointing ? [pointing.at, pointing.end] : [input.selectionStart, input.selectionEnd]
      input.setRangeText(name, s, e, 'end')
      pointing = { at: s, end: s + name.length, c, r }
    } else {
      const piece = pointing.c === c && pointing.r === r ? name : `${nameOf(pointing.c, pointing.r)}:${name}`
      input.setRangeText(piece, pointing.at, pointing.end, 'end')
      pointing.end = pointing.at + piece.length
    }
    light()
  }

  function clear() {
    const b = box4()
    if (!filledIn(b)) return
    keep()
    for (let c = b.c1; c <= b.c2; c++) for (let r = b.r1; r <= b.r2; r++) if (text(c, r)) put(c, r, '')
    changed()
  }
  // down to row `to` (0 = the first), from the chosen cells
  function fillTo(to) {
    const b = box4()
    if (to <= b.r2) return
    keep()
    for (let c = b.c1; c <= b.c2; c++) {
      const cells = Array.from({ length: b.r2 - b.r1 + 1 }, (_, i) => text(c, b.r1 + i))
      S.pulled(cells, to - b.r2).forEach((x, i) => put(c, b.r2 + 1 + i, x))
    }
    sel = { c: b.c1, r: b.r1, c2: b.c2, r2: Math.min(to, S.MAX_ROWS - 1) }
    changed()
  }
  function fillDown() {
    const b = box4()
    // a range: its first row goes down through it; one cell: as far as the column beside it
    if (b.r2 > b.r1) {
      keep()
      for (let c = b.c1; c <= b.c2; c++) S.pulled([text(c, b.r1)], b.r2 - b.r1).forEach((x, i) => put(c, b.r1 + 1 + i, x))
      return changed()
    }
    fillTo(Math.max(0, ...sheet.c.filter((_, k) => k < b.c1 || k > b.c2).map((x) => x.length)) - 1)
  }
  function copied() {
    const b = box4()
    return Array.from({ length: b.r2 - b.r1 + 1 }, (_, i) => Array.from({ length: b.c2 - b.c1 + 1 }, (_, k) => {
      const { v } = at(b.c1 + k, b.r1 + i)
      return typeof v === 'number' ? String(text(b.c1 + k, b.r1 + i).startsWith('=') ? Number(v.toPrecision(12)) : text(b.c1 + k, b.r1 + i)).replace('.', comma ? ',' : '.') : v
    }).join('\t')).join('\n')
  }
  let mine = null // what was copied here: its formulas move when they are pasted
  function paste(raw) {
    const rows = mine?.text === raw ? null : S.fromText(raw)
    if (rows && !rows.length) return
    keep()
    let short = false
    if (!rows) mine.cells.forEach((row, i) => row.forEach((x, k) => (short = !put(sel.c + k, sel.r + i, S.moved(x, sel.c - mine.c, sel.r - mine.r)) || short)))
    else {
      // into an empty sheet a table comes with its names
      const whole = !sheet.c.some((x) => x.length) && rows.length > 1 && rows[0].length > 1 ? S.fromRows(rows) : null
      if (whole) (sheet = { ...whole, ...(sheet.g ? { g: sheet.g } : {}) }), (sel = { c: 0, r: 0, c2: 0, r2: 0 })
      else rows.forEach((row, i) => row.forEach((x, k) => (short = !put(sel.c + k, sel.r + i, S.typed(x, comma || /^[-+−]?\d+,\d+$/.test(x))) || short)))
      if (rows.length > S.MAX_ROWS) short = true
    }
    changed()
    if (short) say(`The spreadsheet holds ${S.MAX_COLS} columns and ${S.MAX_ROWS} rows.`, true)
  }
  input.addEventListener('copy', (e) => {
    if (editing) return
    const b = box4()
    const t = copied()
    mine = { text: t, c: b.c1, r: b.r1, cells: Array.from({ length: b.r2 - b.r1 + 1 }, (_, i) => Array.from({ length: b.c2 - b.c1 + 1 }, (_, k) => text(b.c1 + k, b.r1 + i))) }
    e.clipboardData.setData('text/plain', t)
    e.preventDefault()
  })
  input.addEventListener('cut', (e) => {
    if (editing) return
    e.clipboardData.setData('text/plain', copied())
    e.preventDefault()
    clear()
  })
  input.addEventListener('paste', (e) => {
    if (editing) return
    const t = (e.clipboardData?.getData('text/plain') || '').replace(/\n$/, '')
    e.preventDefault()
    if (t.trim()) paste(t)
  })

  input.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    const k = e.key
    const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]
    if (e.isComposing) return
    if (k === 'Enter' && !mod) {
      commit()
      choose(sel.c, sel.r + (e.shiftKey ? -1 : 1))
    } else if (k === 'Tab') {
      commit()
      choose(sel.c + (e.shiftKey ? -1 : 1), sel.r)
    } else if (go && !(editing && (go[0] || pointing))) {
      const line = editing
      commit()
      // Ctrl: to the end of what is written
      const far = (e.shiftKey && !line) || false
      const [c, r] = far ? [sel.c2, sel.r2] : [sel.c, sel.r]
      const end = mod ? { ArrowUp: 0, ArrowDown: Math.max(0, (sheet.c[c]?.length || 1) - 1), ArrowLeft: 0, ArrowRight: Math.max(0, sheet.c.length - 1) }[k] : null
      choose(end == null ? c + go[0] : go[0] ? end : c, end == null ? r + go[1] : go[1] ? end : r, { far })
    } else if (editing) return
    else if (k === 'F2') edit()
    else if (k === 'Delete' || k === 'Backspace') clear()
    else if (mod && k.toLowerCase() === 'a') {
      sel = { c: 0, r: 0, c2: Math.max(0, sheet.c.length - 1), r2: Math.max(0, ...sheet.c.map((x) => x.length - 1)) }
      light()
    } else if (mod && k.toLowerCase() === 'd') fillDown()
    else return
    e.preventDefault()
    e.stopPropagation()
  })

  // ---- the pointer: choose, a range, the corner, a cell into a formula
  let drag = null
  box.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('.cs-name')) return
    if (e.target === pull) drag = { pull: true, to: box4().r2 }
    else {
      const row = e.target.closest('th[data-row]')
      const td = e.target.closest('td') || (e.target === input && !editing ? tdOf(sel.c, sel.r) : null)
      if (e.target === input && editing) return
      if (row) {
        commit()
        const r = Number(row.dataset.row)
        const far = e.shiftKey
        sel = { c: 0, r: far ? sel.r : r, c2: Math.max(0, sheet.c.length - 1), r2: r }
        light()
        input.focus({ preventScroll: true })
        drag = { rows: true }
      } else if (!td) return
      else {
        const [c, r] = [Number(td.dataset.c), Number(td.dataset.r)]
        if (canPoint() && !(c === sel.c && r === sel.r)) (drag = { point: true }), point(c, r, false)
        else {
          commit()
          choose(c, r, { far: e.shiftKey })
          drag = { cells: e.pointerType !== 'touch' }
        }
      }
    }
    if (drag?.pull || e.pointerType !== 'touch') e.preventDefault()
    if (drag && (drag.pull || e.pointerType !== 'touch')) box.setPointerCapture?.(e.pointerId)
  })
  box.addEventListener('pointermove', (e) => {
    if (!drag || !e.buttons) return
    const under = doc.elementsFromPoint(e.clientX, e.clientY).find((x) => x.matches?.('.cs-grid td, .cs-grid th[data-row]') && grid.contains(x))
    if (!under) return
    const r = Number(under.dataset.r ?? under.dataset.row)
    const c = Number(under.dataset.c ?? 0)
    if (drag.pull) {
      drag.to = r
      const b = box4()
      grid.querySelectorAll('.pull').forEach((x) => x.classList.remove('pull'))
      for (let i = b.r2 + 1; i <= r; i++) for (let k = b.c1; k <= b.c2; k++) tdOf(k, i)?.classList.add('pull')
    } else if (drag.point) under.dataset.c && point(c, r, true)
    else if (drag.rows) (sel.r2 = r), light()
    else if (drag.cells && under.dataset.c) (sel.c2 = c), (sel.r2 = r), light()
  })
  const up = () => {
    const d = drag
    drag = null
    grid.querySelectorAll('.pull').forEach((x) => x.classList.remove('pull'))
    if (d?.pull) fillTo(d.to)
    if (d) input.focus({ preventScroll: true })
  }
  box.addEventListener('pointerup', up)
  box.addEventListener('pointercancel', () => (drag = null))
  box.addEventListener('dblclick', (e) => {
    if (e.target === pull) return fillDown()
    if (!editing && (e.target === input || e.target.closest('td'))) {
      edit()
      input.setSelectionRange(input.value.length, input.value.length)
    }
  })

  // ---- a column's name
  grid.addEventListener('change', (e) => {
    const c = Number(e.target.dataset?.name)
    if (!e.target.matches?.('.cs-name')) return
    const v = e.target.value.trim()
    if (v === (sheet.n[c] || '')) return
    keep()
    while (sheet.c.length <= c) sheet.c.push([])
    while (sheet.n.length < sheet.c.length) sheet.n.push('')
    sheet.n[c] = v
    const here = doc.activeElement
    const to = here?.dataset?.name
    changed()
    if (to != null) grid.querySelector(`[data-name="${to}"]`)?.focus({ preventScroll: true })
  })
  grid.addEventListener('keydown', (e) => {
    if (!e.target.matches?.('.cs-name') || !['Enter', 'ArrowDown'].includes(e.key) || e.ctrlKey || e.metaKey) return
    const c = Number(e.target.dataset.name)
    e.preventDefault()
    e.target.blur()
    choose(c, 0)
  })
  grid.addEventListener('focusin', (e) => {
    if (e.target.matches?.('.cs-name') && !e.target.value) say('A name and its unit, as in t (s).')
  })

  // ---- the task's own tables, until something is written here
  let offered = []
  function from() {
    const empty = !sheet.c.some((x) => x.length)
    offered = empty ? tables() : []
    const names = (s) => s.n.filter(Boolean).join(', ') || `${s.c.map((x) => S.shown(x[0] || '', comma)).filter(Boolean).join('; ')} …`
    $('.cs-from').innerHTML = offered.map((s, i) => `<button type="button" class="btn small" data-take="${i}"><span>Take the table of the task</span> <span class="cs-what" translate="no">${esc(names(s))}</span></button>`).join('')
  }
  function take(next) {
    keep()
    sheet = { ...structuredClone(next), ...(sheet.g ? { g: sheet.g } : {}) }
    sel = { c: 0, r: 0, c2: 0, r2: 0 }
    changed()
    box.scrollTop = 0
  }

  // ---- the data as a graph: its columns, a fit, and where it goes
  let drawn = null
  function data() {
    const el = $('.cs-data')
    const nums = S.numeric(sheet, at)
    drawn = nums.length > 1 ? S.graphOf(sheet, at) : null
    if (!drawn) return void (el.innerHTML = '')
    const f = sheet.f
    const name = (c) => (sheet.n[c] ? `${sheet.n[c]}` : S.letterOf(c))
    const pick = (what, label) => `<label><span>${label}</span><select data-axis="${what}" translate="no">${nums.map((c) => `<option value="${c}"${f[what] === c ? ' selected' : ''}>${esc(name(c))}</option>`).join('')}</select></label>`
    const got = S.fitted(sheet, at)
    const tex = got.fit && `${S.fitTex(got, comma)}\\quad \\left(R^{2} = ${String(Number(got.fit.r2.toFixed(4))).replace('.', comma ? '{,}' : '.')}\\right)`
    const picked = root.querySelector('.cs-data [data-axis]:focus, .cs-data [data-fit]:focus')
    const again = picked && (picked.dataset.axis ? `[data-axis="${picked.dataset.axis}"]` : `[data-fit="${picked.dataset.fit}"]`)
    el.innerHTML = `<div class="cs-axes">${pick('y', 'Up')}${pick('x', 'Across')}</div>
      <div class="cs-fits" role="group" aria-label="Fit to the points">${KINDS.map(([k, n]) => `<button type="button" data-fit="${k}" aria-pressed="${k === (f.k || '')}">${n}</button>`).join('')}</div>
      <div class="cs-paper">${F.render(drawn.figure, { ids: true })}</div>
      ${tex ? `<div class="cs-eq"><img src="${esc(src(tex))}" alt="${esc(tex)}"></div>` : f.k ? '<p class="cas-note">This fit does not suit these numbers.</p>' : ''}
      <div class="cs-acts"><button type="button" class="btn small" data-do="graph">${linked() ? 'Show the graph in the answer' : 'Put the graph in the answer'}</button>${tex ? '<button type="button" class="btn small ghost" data-do="line">Use the fit in the calculator</button>' : ''}<span class="cas-note">${linked() ? 'The graph in the answer follows the table. ' : ''}${drawn.some ? 'The graph shows 60 of the points; the fit uses all. ' : ''}${f.k ? 'Press a point to leave it out of the fit.' : ''}</span></div>`
    // the points that are left out of the fit
    const out = new Set(f.s || [])
    el.querySelectorAll('[data-pt]').forEach((p) => p.classList.toggle('out', out.has(drawn.rows[Number(p.dataset.pt)])))
    el.querySelector('.cs-paper').classList.toggle('fit', Boolean(f.k))
    if (again) el.querySelector(again)?.focus({ preventScroll: true })
  }
  $('.cs-data').addEventListener('change', (e) => {
    const what = e.target.dataset?.axis
    if (!what) return
    keep()
    const v = Number(e.target.value)
    const other = what === 'x' ? 'y' : 'x'
    // the same quantity on both: they change places
    if (sheet.f[other] === v) sheet.f[other] = sheet.f[what]
    sheet.f[what] = v
    changed()
  })
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button, [data-pt]')
    if (!b) return
    if (b.dataset.take) return take(offered[Number(b.dataset.take)]), choose(0, 0)
    if (b.dataset.fit != null) return keep(), (sheet.f.k = b.dataset.fit), changed()
    if (b.dataset.pt && sheet.f?.k) {
      const row = drawn.rows[Number(b.dataset.pt)]
      const s = new Set(sheet.f.s || [])
      keep()
      if (!s.delete(row)) s.add(row)
      sheet.f.s = [...s]
      return changed()
    }
    if (b.dataset.do === 'graph') graph(F.clean(drawn.figure))
    if (b.dataset.do === 'line') line(S.fitLine(S.fitted(sheet, at), comma))
  })
  root.addEventListener('mousedown', (e) => {
    // the cursor stays in its cell when a button is pressed
    if (e.target.closest('button, [data-pt]')) e.preventDefault()
  })

  draw()
  // what the calculator can always ask for: what is still being written goes in first
  return {
    get: () => (commit(), S.clean(sheet)),
    mark: (key) => (sheet.g = key),
    focus: () => choose(sel.c, sel.r),
    show: light,
    take,
    editing: () => editing,
    cancel,
    undo: () => (editing ? cancel() : back(past, ahead)),
    redo: () => back(ahead, past),
  }
}
