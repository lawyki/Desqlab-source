// The grid of cells: the calculator's spreadsheet (public/sheetui.js) and any list of numbers that is written like one.
//
// One text field does all the writing: it lies over the chosen cell, empty until something is typed, so a phone has its
// keyboard and nothing is focused twice. Keys, ranges and copying work as in Excel. A cell pressed while a formula is
// written goes into the formula, and a formula at the top of an empty column fills the column. With Ctrl held the next
// area is added to what is chosen, and clearing, copying and filling mean all of it.

import * as S from './sheet.js'

const nameOf = (c, r) => `${S.letterOf(c)}${r + 1}`

// root: where it is drawn; sheet: what it holds; change(sheet): something changed; say(text, bad)
// cols, rows: the most it holds; heads: the names of a fixed number of columns as HTML, not to be written; history:
// false when someone else keeps the undo steps (then set(sheet) puts one back); settle(sheet, at): mends what belongs
// to the sheet after a change; drawn(at): the cells are up to date; chosen({ c, r, c2, r2, editing, text, areas }); labels: what
// the columns are called for a screen reader; removed(rows): whole rows were deleted, else they are only emptied;
// head(c, text): what was written there, true when that was more than a name. first(sheet, before): before a change is
// worked out, with the cells as they were. writes(sheet): a cell is being written and holds a number so far: the sheet as
// it would be, or null when it was left as it is
// face(name): a column's name as HTML, shown over the field while nobody writes in it
export function mount(root, { sheet: start, comma = false, cols = S.MAX_COLS, rows = S.MAX_ROWS, heads = null, history = true, change = () => {}, say = () => {}, settle = () => {}, drawn = () => {}, chosen = () => {}, labels = null, removed = null, face = null, head = null, first = () => {}, writes = null }) {
  const doc = root.ownerDocument
  let sheet = S.clean(start) || S.fresh()
  let sel = { c: 0, r: 0, c2: 0, r2: 0 } // from the chosen cell to the other corner; row: chosen by the rows' numbers
  let more = [] // the areas chosen before it with Ctrl held, which stay
  let editing = false
  let writer = null // a field over the table that writes in the cell
  let pointing = null // the reference a press writes into a formula: { at, end }
  root.insertAdjacentHTML('beforeend', `<div class="cs-scroll" tabindex="-1"><table class="cs-grid" translate="no"></table><input class="cs-in" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Cell" translate="no" /><span class="cs-pull" aria-hidden="true"></span></div>`)
  const box = root.lastElementChild
  const $ = (s) => box.querySelector(s)
  const grid = $('.cs-grid')
  const input = $('.cs-in')
  const pull = $('.cs-pull')
  const text = (c, r) => sheet.c[c]?.[r] || ''
  const box4 = (s = sel) => ({ c1: Math.min(s.c, s.c2), c2: Math.max(s.c, s.c2), r1: Math.min(s.r, s.r2), r2: Math.max(s.r, s.r2) })
  const areas = () => [...more, sel].map(box4)
  // all that is chosen, each cell once: [column, row]
  function cells() {
    const seen = new Set()
    for (const b of areas()) for (let r = b.r1; r <= b.r2; r++) for (let c = b.c1; c <= b.c2; c++) seen.add(r * S.MAX_COLS + c)
    return [...seen].map((k) => [k % S.MAX_COLS, Math.floor(k / S.MAX_COLS)])
  }
  let at = S.values(sheet)

  // ---- changes, each one step of undo
  const past = []
  const ahead = []
  const keep = () => {
    if (!history) return
    past.push(JSON.stringify([sheet, sel]))
    if (past.length > 100) past.shift()
    ahead.length = 0
  }
  function put(c, r, v) {
    if (c >= cols || r >= rows) return false
    while (sheet.c.length <= c) sheet.c.push([])
    while (sheet.n.length < sheet.c.length) sheet.n.push('')
    const col = sheet.c[c]
    while (col.length <= r) col.push('')
    col[r] = v
    while (col.length && !col.at(-1)) col.pop()
    return true
  }
  let before = structuredClone(sheet.c)
  function changed() {
    first(sheet, before)
    before = structuredClone(sheet.c)
    at = S.values(sheet)
    settle(sheet, at)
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

  // ---- the grid: as large as what is in it and a little more, or as large as the window that shows it (size)
  let least = { cols: heads ? cols : 4, rows: 6 }
  const longest = () => Math.max(0, ...sheet.c.map((x) => x.length))
  const wide = () => (heads ? cols : Math.min(cols, Math.max(least.cols, sheet.c.length + 1)))
  const high = () => Math.min(rows, Math.max(least.rows, longest() + (heads ? 1 : 2)))
  let was = 0 // the columns that stand there: while they are the same, only the cells that changed are written
  function draw() {
    const [w, h] = [wide(), high()]
    const cells = Array.from({ length: w }, (_, c) => c)
    const lines = (from) => Array.from({ length: h - from }, (_, i) => `<tr><th scope="row" data-row="${from + i}">${from + i + 1}</th>${cells.map((c) => `<td data-c="${c}" data-r="${from + i}" class="words"></td>`).join('')}</tr>`).join('')
    const have = grid.rows.length - 1
    if (was === w && h > have) grid.tBodies[0].insertAdjacentHTML('beforeend', lines(have))
    else if (was === w) while (grid.rows.length - 1 > h) grid.rows[grid.rows.length - 1].remove()
    else {
      was = w
      grid.innerHTML = `<thead><tr><th class="cs-corner"></th>${cells.map((c) => `<th data-c="${c}">${heads ? `<b>${heads[c] ?? ''}</b>` : `<span>${S.letterOf(c)}</span><input type="text" class="cs-name" data-name="${c}" maxlength="80" autocomplete="off" spellcheck="false" aria-label="Name of column ${S.letterOf(c)}" />${face ? '<i class="cs-face" aria-hidden="true"></i>' : ''}`}</th>`).join('')}</tr></thead>
      <tbody>${lines(0)}</tbody>`
      lit = []
    }
    const out = new Set(sheet.f?.s || [])
    if (!heads) grid.querySelectorAll('.cs-name').forEach((el, c) => {
      const [name, hint] = [sheet.n[c] || '', c === 0 && !longest() ? 't (s)' : '']
      if (el.value !== name) el.value = name
      const over = el.nextElementSibling
      if (over && over.said !== name) (over.said = name), (over.innerHTML = name && face(name))
      if (el.placeholder !== hint) el.placeholder = hint
    })
    for (let r = 0; r < h; r++) {
      const tr = grid.rows[r + 1]
      if (tr.classList.contains('out') !== out.has(r)) tr.classList.toggle('out')
      for (let c = 0; c < w; c++) {
        const { v, bad } = at(c, r) // what is wrong is said under the grid when the cell is chosen
        const face = bad ? '!' : S.shownIn(sheet, c, r, { v }, comma)
        const kind = bad ? 'bad' : typeof v === 'number' ? '' : 'words'
        const td = tr.cells[c + 1]
        if (td.textContent !== face) td.textContent = face
        for (const k of ['bad', 'words']) if (td.classList.contains(k) !== (kind === k)) td.classList.toggle(k)
      }
    }
    drawn(at) // what stands beside the table where there is room, so the table takes its place first
    light()
  }
  const tdOf = (c, r) => (c < 0 || r < 0 ? null : grid.rows[r + 1]?.cells[c + 1])
  let lit = []
  function light() {
    const b = box4()
    const all = cells()
    const next = all.map(([c, r]) => tdOf(c, r)).filter(Boolean)
    const stay = new Set(next)
    for (const x of lit) if (!stay.has(x)) x.classList.remove('on')
    for (const x of next) if (!x.classList.contains('on')) x.classList.add('on')
    lit = next
    const label = `${labels?.[sel.c] || sheet.n[sel.c] || 'Cell'} ${nameOf(sel.c, sel.r)}`
    if (input.getAttribute('aria-label') !== label) input.setAttribute('aria-label', label)
    const td = tdOf(sel.c, sel.r)
    if (!td) return
    // by offsets, which the window's way in and out does not scale
    input.style.transform = `translate(${td.offsetLeft}px, ${td.offsetTop}px)`
    input.style.width = `${Math.max(td.offsetWidth, editing ? Math.min(320, input.value.length * 8.5 + 24) : 0)}px`
    input.style.height = `${td.offsetHeight}px`
    input.classList.toggle('editing', editing)
    const last = tdOf(b.c2, b.r2)
    pull.hidden = editing || !last || more.length > 0 || !filledIn(b)
    if (last) pull.style.transform = `translate(${last.offsetLeft + last.offsetWidth - 5}px, ${last.offsetTop + last.offsetHeight - 5}px)`
    tell(all)
    chosen({ ...sel, areas: areas(), editing, text: editing ? input.value : S.shown(text(sel.c, sel.r), comma) })
  }
  const filledIn = (b) => sheet.c.slice(b.c1, b.c2 + 1).some((col) => col.slice(b.r1, b.r2 + 1).some(Boolean))
  // under the grid: what is in the chosen cell, or what the chosen numbers add up to
  function tell(all) {
    if (editing) return say(input.value.startsWith('=') ? 'Press a cell to put it in the formula.' : '')
    const { bad } = at(sel.c, sel.r)
    if (bad) return say(bad, true)
    if (all.length > 1) {
      const v = all.map(([c, r]) => at(c, r).v).filter((x) => typeof x === 'number')
      const sum = v.reduce((x, y) => x + y, 0)
      if (v.length > 1) return say(`Average ${S.numberText(sum / v.length, comma)} · Sum ${S.numberText(sum, comma)} · Count ${v.length}`)
    }
    const t = text(sel.c, sel.r)
    say(t.startsWith('=') ? `${nameOf(sel.c, sel.r)} ${S.shown(t, comma)}` : sheet.c.length ? 'Start a formula with =, for example =B1^2.' : 'Type numbers, or paste them from Excel.')
  }
  const hidden = new Set()
  const end = () => {
    let c = cols - 1
    while (c && hidden.has(c)) c--
    return c
  }
  // far: as far as here from the chosen cell; add: a new area, and the earlier ones stay
  function choose(c, r, { far = false, add = false, focus = true } = {}) {
    c = Math.max(0, Math.min(end(), c))
    r = Math.max(0, Math.min(rows - 1, r))
    if (far) (sel.c2 = c), (sel.r2 = r), delete sel.row
    else {
      more = add ? [...more, sel] : []
      sel = { c, r, c2: c, r2: r }
    }
    // it grows with what is written, never under the cursor alone
    if (!tdOf(c, r)) {
      if (r >= high() || c >= wide()) return choose(Math.min(c, wide() - 1), Math.min(r, high() - 1), { far, focus })
      draw()
    }
    const td = tdOf(c, r)
    if (td) {
      const [head, side] = [grid.tHead.offsetHeight, grid.rows[0].cells[0].offsetWidth]
      const [x, y] = [box.scrollLeft, box.scrollTop]
      if (td.offsetTop < y + head) box.scrollTop = td.offsetTop - head
      else if (td.offsetTop + td.offsetHeight > y + box.clientHeight) box.scrollTop = td.offsetTop + td.offsetHeight - box.clientHeight
      if (td.offsetLeft < x + side) box.scrollLeft = td.offsetLeft - side
      else if (td.offsetLeft + td.offsetWidth > x + box.clientWidth) box.scrollLeft = td.offsetLeft + td.offsetWidth - box.clientWidth
    }
    light()
    if (focus) input.focus({ preventScroll: true })
  }

  // ---- writing in a cell
  function edit(value = S.shown(text(sel.c, sel.r), comma)) {
    editing = true
    more = []
    sel.c2 = sel.c
    sel.r2 = sel.r
    input.value = value
    pointing = null
    light()
  }
  let soon = 0
  let shown = false // somebody was told of the cell as it is being written
  function trying() {
    clearTimeout(soon)
    if (writes) soon = setTimeout(() => {
      const v = S.typed(input.value, comma)
      if (!editing || !root.isConnected || (v === text(sel.c, sel.r) && !shown)) return
      const next = structuredClone(sheet)
      while (next.c.length <= sel.c) next.c.push([]), next.n.push('')
      const col = next.c[sel.c]
      while (col.length <= sel.r) col.push('')
      col[sel.r] = v
      if (typeof S.values(next)(sel.c, sel.r).v === 'number') (shown = true), writes(next)
    }, 120)
  }
  // the cell as it is left: false when nothing was being written
  function commit() {
    clearTimeout(soon)
    if (!editing) return false
    const v = S.typed(input.value, comma)
    editing = false
    pointing = null
    input.value = ''
    const { c, r } = sel
    const told = shown
    shown = false
    if (v === text(c, r)) return told && writes(null), light(), false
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
    clearTimeout(soon)
    if (shown) (shown = false), writes(null)
    editing = false
    input.value = ''
    light()
  }
  input.addEventListener('input', () => {
    if (!editing) edit(input.value)
    pointing = null
    light()
    trying()
  })
  input.addEventListener('blur', () => setTimeout(() => editing && doc.activeElement !== input && doc.activeElement !== writer && root.isConnected && commit()))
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
    if (removed && [...more, sel].every((x) => x.row)) {
      const rows = [...new Set(cells().map(([, r]) => r))]
      more = []
      return removed(rows)
    }
    const full = cells().filter(([c, r]) => text(c, r))
    if (!full.length) return
    keep()
    for (const [c, r] of full) put(c, r, '')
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
    sel = { c: b.c1, r: b.r1, c2: b.c2, r2: Math.min(to, rows - 1) }
    changed()
  }
  function fillDown() {
    const all = areas()
    const ranges = all.filter((b) => b.r2 > b.r1)
    // a range: its first row goes down through it; one cell: as far as the column beside it
    if (!ranges.length && !more.length) {
      const b = box4()
      return fillTo(Math.max(0, ...sheet.c.filter((_, k) => k < b.c1 || k > b.c2).map((x) => x.length)) - 1)
    }
    const long = Math.max(0, ...sheet.c.filter((_, k) => !all.some((b) => k >= b.c1 && k <= b.c2)).map((x) => x.length)) - 1
    const go = ranges.length ? ranges : all.filter((b) => b.r1 < long)
    if (!go.length) return
    keep()
    for (const b of go) for (let c = b.c1; c <= b.c2; c++) S.pulled([text(c, b.r1)], (b.r2 > b.r1 ? b.r2 : long) - b.r1).forEach((x, i) => put(c, b.r1 + 1 + i, x))
    changed()
  }
  // the rows and columns that are chosen, closed up: null where a cell of them is not chosen itself
  function taken() {
    const all = cells()
    const has = new Set(all.map(String))
    const [cs, rs] = [0, 1].map((k) => [...new Set(all.map((x) => x[k]))].sort((a, b) => a - b))
    return rs.map((r) => cs.map((c) => (has.has(`${c},${r}`) ? { c, r, x: text(c, r) } : null)))
  }
  const copied = () => taken().map((row) => row.map((q) => {
    if (!q) return ''
    const { v } = at(q.c, q.r)
    return typeof v === 'number' ? String(q.x.startsWith('=') ? Number(v.toPrecision(12)) : q.x).replace('.', comma ? ',' : '.') : v
  }).join('\t')).join('\n')
  let mine = null // what was copied here: its formulas move when they are pasted
  function paste(raw) {
    const list = mine?.text === raw ? null : S.fromText(raw)
    if (list && !list.length) return
    keep()
    let short = false
    if (!list) mine.cells.forEach((row, i) => row.forEach((q, k) => (short = (q && !put(sel.c + k, sel.r + i, S.moved(q.x, sel.c + k - q.c, sel.r + i - q.r))) || short)))
    else {
      // into an empty sheet a table comes with its names
      const whole = !sheet.c.some((x) => x.length) && !heads && list.length > 1 && (list[0].length > 1 || (!S.isNumber(S.typed(list[0][0], true)) && S.isNumber(S.typed(list[1][0], true)))) ? S.fromRows(list) : null
      if (whole) (sheet = { ...whole, ...(sheet.g ? { g: sheet.g } : {}) }), (sel = { c: 0, r: 0, c2: 0, r2: 0 })
      else list.forEach((row, i) => row.forEach((x, k) => (short = !put(sel.c + k, sel.r + i, S.typed(x, comma || /^[-+−]?\d+,\d+$/.test(x))) || short)))
      if (list.length > rows) short = true
    }
    changed()
    if (short) say(`The spreadsheet holds ${cols} columns and ${rows} rows.`, true)
  }
  input.addEventListener('copy', (e) => {
    if (editing) return
    const t = copied()
    mine = { text: t, cells: taken() }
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

  // a table typed row by row: Tab, Tab, Enter begins the next row where this one began
  let tabbed = null
  input.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    const k = e.key
    const go = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]
    if (e.isComposing) return
    // the browser's own undo of the field would write an old text into the cell
    if (mod && /^[zy]$/i.test(k) && !editing) return e.preventDefault()
    if (k === 'Enter' && !mod) {
      commit()
      const back = !e.shiftKey && tabbed && tabbed.c === sel.c && tabbed.r === sel.r ? tabbed.from : sel.c
      choose(back, sel.r + (e.shiftKey ? -1 : 1))
      tabbed = null
    } else if (k === 'Tab') {
      commit()
      const from = tabbed && tabbed.c === sel.c && tabbed.r === sel.r ? tabbed.from : sel.c
      const c = sel.c + (e.shiftKey ? -1 : 1)
      // with a fixed number of columns the next row begins after the last one
      if (heads && c > end()) choose(0, sel.r + 1)
      else if (heads && c < 0 && sel.r) choose(end(), sel.r - 1)
      else choose(c, sel.r), (tabbed = e.shiftKey ? null : { from, c: sel.c, r: sel.r })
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
      more = []
      sel = { c: 0, r: 0, c2: Math.max(0, sheet.c.length - 1), r2: Math.max(0, longest() - 1) }
      light()
    } else if (mod && k.toLowerCase() === 'd') fillDown()
    else return
    e.preventDefault()
    e.stopPropagation()
  })

  // ---- the pointer: choose, a range, the corner, a cell into a formula
  let drag = null
  // A finger scrolls the table. A tap chooses a cell, and the keyboard comes when the chosen one is tapped again or
  // is there already. A finger that rests first pulls a range.
  let tap = null
  const typing = () => doc.activeElement === input
  const lifted = () => (clearTimeout(tap?.wait), (tap = null))
  // a whole row by its number, a whole column by its letter
  function row(r, { far = false, add = false } = {}) {
    if (!far) more = add ? [...more, sel] : []
    sel = { c: 0, r: far ? sel.r : r, c2: Math.max(0, sheet.c.length - 1), r2: r, row: true }
    light()
  }
  function column(c, { far = false, add = false } = {}) {
    if (!far) more = add ? [...more, sel] : []
    sel = { c: far ? sel.c : c, r: 0, c2: c, r2: Math.max(0, longest() - 1) }
    light()
  }
  const headOf = (x) => (heads || x.closest('.cs-name') ? null : x.closest('thead th[data-c]'))
  // pressed again with Ctrl: this cell is taken out of what is chosen
  function without(c, r) {
    more = more.flatMap((s) => {
      const b = box4(s)
      if (c < b.c1 || c > b.c2 || r < b.r1 || r > b.r2) return [s]
      return [[b.c1, b.r1, b.c2, r - 1], [b.c1, r, c - 1, r], [c + 1, r, b.c2, r], [b.c1, r + 1, b.c2, b.r2]].filter(([c1, r1, c2, r2]) => c1 <= c2 && r1 <= r2).map(([c1, r1, c2, r2]) => ({ c: c1, r: r1, c2, r2 }))
    })
    if (more.length) sel = more.pop()
    light()
  }
  function tapped(e) {
    const t = tap
    lifted()
    if (!t || t.far) return
    const side = t.on.closest('th[data-row]')
    const td = t.on.closest('td')
    if (side) return commit(), row(Number(side.dataset.row))
    if (headOf(t.on)) return commit(), column(Number(headOf(t.on).dataset.c))
    if (!td) return
    const [c, r] = [Number(td.dataset.c), Number(td.dataset.r)]
    if (canPoint()) return point(c, r, false)
    const focus = typing()
    commit()
    choose(c, r, { focus })
    chose = true
  }
  function touched(e) {
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY, on: e.target }
    const td = e.target.closest('td')
    if (!td || canPoint()) return
    tap.wait = setTimeout(() => {
      const focus = typing()
      lifted()
      commit()
      choose(Number(td.dataset.c), Number(td.dataset.r), { focus })
      drag = { cells: true, touch: true }
      box.setPointerCapture?.(e.pointerId)
    }, 380)
  }
  // (the scrolling has not begun while the finger rests, so it can still be held back)
  box.addEventListener('touchmove', (e) => drag?.touch && e.cancelable && e.preventDefault(), { passive: false })
  // the mouse events after a tap would take the focus, and with it the keyboard
  let finger = false
  // (the field stands under the finger once its cell is chosen: that tap is over, only the next one is for the field)
  let chose = false
  box.addEventListener('touchend', (e) => chose && e.cancelable && e.preventDefault())
  box.addEventListener('mousedown', (e) => finger && e.target !== input && !e.target.closest('.cs-name') && e.preventDefault())
  box.addEventListener('pointerdown', (e) => {
    finger = e.pointerType === 'touch'
    chose = false
    if (e.button || e.target.closest('.cs-name')) return
    if (finger && !e.isPrimary) return lifted()
    if (finger && e.target !== pull) return e.target !== input && touched(e)
    if (e.target === pull) drag = { pull: true, to: box4().r2 }
    else {
      const side = e.target.closest('th[data-row]')
      const head = headOf(e.target)
      const td = e.target.closest('td') || (e.target === input && !editing ? tdOf(sel.c, sel.r) : null)
      if (e.target === input && editing) return
      const how = { far: e.shiftKey, add: e.ctrlKey || e.metaKey }
      if (side || head) {
        commit()
        side ? row(Number(side.dataset.row), how) : column(Number(head.dataset.c), how)
        input.focus({ preventScroll: true })
        drag = side ? { rows: true } : { columns: true }
      } else if (!td) return
      else {
        const [c, r] = [Number(td.dataset.c), Number(td.dataset.r)]
        if (canPoint() && !(c === sel.c && r === sel.r)) (drag = { point: true }), point(c, r, false)
        else {
          commit()
          const again = how.add && !how.far && cells().some((x) => x[0] === c && x[1] === r)
          choose(c, r, how)
          drag = { cells: true, again }
        }
      }
    }
    e.preventDefault()
    if (drag) box.setPointerCapture?.(e.pointerId)
  })
  box.addEventListener('pointermove', (e) => {
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) lifted()
    if (!drag || !e.buttons) return
    const under = doc.elementsFromPoint(e.clientX, e.clientY).find((x) => x.matches?.('.cs-grid td, .cs-grid th[data-row], .cs-grid th[data-c]') && grid.contains(x))
    if (!under) return
    const r = Number(under.dataset.r ?? under.dataset.row ?? -1)
    const c = Number(under.dataset.c ?? 0)
    if (drag.columns) return under.dataset.c && c !== sel.c2 ? column(c, { far: true }) : undefined
    if (r < 0) return
    if (drag.pull) {
      drag.to = r
      const b = box4()
      grid.querySelectorAll('.pull').forEach((x) => x.classList.remove('pull'))
      for (let i = b.r2 + 1; i <= r; i++) for (let k = b.c1; k <= b.c2; k++) tdOf(k, i)?.classList.add('pull')
    } else if (drag.point) under.dataset.c && point(c, r, true)
    else if (drag.rows) (sel.r2 = r), light()
    else if (drag.cells && under.dataset.c && (c !== sel.c2 || r !== sel.r2)) (drag.again = false), (sel.c2 = c), (sel.r2 = r), light()
  })
  const up = (e) => {
    if (e.pointerType === 'touch' && !drag) return tapped(e)
    const d = drag
    drag = null
    grid.querySelectorAll('.pull').forEach((x) => x.classList.remove('pull'))
    if (d?.pull) fillTo(d.to)
    if (d?.again) without(sel.c, sel.r)
    if (d && e.pointerType !== 'touch') input.focus({ preventScroll: true })
  }
  box.addEventListener('pointerup', up)
  box.addEventListener('pointercancel', () => (lifted(), (drag = null)))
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
    if (head?.(c, v)) return draw()
    keep()
    while (sheet.c.length <= c) sheet.c.push([])
    while (sheet.n.length < sheet.c.length) sheet.n.push('')
    sheet.n[c] = v.slice(0, 40)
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
    if (e.target.matches?.('.cs-name') && !e.target.value) say(head ? 'A name and its unit, as in t (s), or = and a formula for the whole column.' : 'A name and its unit, as in t (s).')
  })

  draw()
  return {
    // what is still being written goes in first
    get: () => (commit(), S.clean(sheet)),
    sheet: () => sheet,
    values: () => at,
    // a change from outside, one step of undo: does(sheet) changes it, or returns the one that takes its place
    does(change) {
      commit()
      keep()
      sheet = change(sheet) || sheet
      changed()
    },
    // the sheet as someone else changed it, as often as they like: what is chosen, the scroll and a text that is being
    // written stay
    set(next) {
      sheet = S.clean(next) || S.fresh()
      before = structuredClone(sheet.c)
      at = S.values(sheet)
      draw()
    },
    // what is written in the field over the table goes into the cell as if it were typed there
    write(value, from = value.length, to = from) {
      writer = doc.activeElement
      if (!editing) edit(value)
      else input.value = value
      pointing = null
      input.setSelectionRange(from, to)
      light()
      trying()
    },
    hide(c, on) {
      hidden[on ? 'add' : 'delete'](c)
      box.classList.toggle(`no-${S.letterOf(c)}`, on)
    },
    chosen: () => box4(),
    areas,
    size(next) {
      least = { ...least, ...next }
      draw()
    },
    put,
    choose,
    commit,
    focus: () => choose(sel.c, sel.r),
    show: light,
    fillDown,
    clear,
    editing: () => editing,
    cancel,
    undo: () => (editing ? cancel() : back(past, ahead)),
    redo: () => back(ahead, past),
  }
}
