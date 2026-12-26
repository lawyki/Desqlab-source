// The calculator in an answer: a window that stands in the text like a figure. Pressed, it opens where it stands; Esc,
// Done or a press beside it leaves it standing. Its lines are written in the formula box of the answers, in the same
// LaTeX; Enter works a line out (checker/calc.py) and goes to the next one. A line knows the lines above it: a = 3,
// f(x) = x^2 + 1.
//
// The window in the text is a formula (public/calc.js). While it is open, its picture is hidden and as tall as the panel
// that lies over it, so the text around it stays where it is, and the editor package never sees the panel: it is a
// child of the editor's host, beside the editor's own container.
//
// Its other tab is a spreadsheet for measurements (public/sheetui.js), stored in the same window.

import * as Calc from './calc.js'
import * as Sheet from './sheet.js'
import * as SheetUi from './sheetui.js'

const ICON = {
  graph: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 2.5v11h11M4.5 11c2-7 4-7 5.5-3s2.5 1 3.5-3"/></svg>',
  x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7"/></svg>',
  bin: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5"/></svg>',
}
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const OPS = { exact: 'Exact', decimal: 'Decimal', simplify: 'Simplify', expand: 'Multiply out', factor: 'Factor', diff: 'Derivative', integrate: 'Integral', solve: 'Zeros', real: 'Real solutions', complex: 'Complex solutions' }
// [what stands on the key, its name, the LaTeX it writes, how many steps back the cursor then goes]
const KEYS = [
  ['√', 'Square root', '\\sqrt{}', 1],
  ['<i>a</i>⁄<i>b</i>', 'Fraction', '\\frac{}{}', 2],
  ['<i>x</i>ⁿ', 'Power', '^{}', 1],
  ['|<i>x</i>|', 'Absolute value', '\\left|\\right|', 1],
  ['π', 'Pi', '\\pi', 0],
  ['sin', 'Sine', '\\sin\\left(\\right)', 1],
  ['ln', 'Natural logarithm', '\\ln\\left(\\right)', 1],
  ['d⁄d<i>x</i>', 'Derivative', '\\frac{d}{dx}\\left(\\right)', 1],
  ['∫', 'Integral', '\\int_{}^{}dx', 2],
  ['lim', 'Limit', '\\lim_{x\\to}', 1],
  ['Σ', 'Sum', '\\sum_{k=1}^{n}', 0],
  ['≤', 'Less than or equal', '\\le', 0],
  ['∞', 'Infinity', '\\infty', 0],
]

let now = null // the open calculator: { root, img, flush, close }
export const isOpen = () => Boolean(now && now.root.isConnected)
// writes what stands in the open calculator into the answer, before the answer is taken for saving
export const flush = () => isOpen() && now.flush()
export const close = (opts) => isOpen() && now.close(opts)

// img: the window's picture in the editor; lines: what it holds; run: work these lines out as it opens
// ask(work) -> { results }: the server's calculator; src(tex): a formula's picture; put(lines): writes the window into the
// answer; sheet: what its spreadsheet holds, tables(): the tables of the task, graph(img, figure): puts a graph after the
// window, tab: 'sheet' opens the spreadsheet, take: a table that goes into it at once;
// line(row, before): the graph of a line, or null; follows(key): is there a graph that follows the sheet;
// gone(): takes it out; left(): the calculator closed and the caret goes back to the text; lang(): 'fi' | 'en'
export function open({ host, img, lines = [], sheet = null, tab = '', take = null, run = false, ask, src, put, gone, left, lang, tables, graph, line = () => null, follows = () => false }) {
  if (isOpen()) now.close({ focus: false })
  const MQ = window.MathQuill?.getInterface?.(2)
  if (!MQ) return false
  const doc = host.ownerDocument
  const root = doc.createElement('section')
  root.className = 'cas'
  root.setAttribute('aria-label', 'Calculator')
  root.innerHTML = `<div class="cas-tabs" role="tablist" aria-label="Calculator"><button type="button" role="tab" data-tab="lines">Calculate</button><button type="button" role="tab" data-tab="sheet">Spreadsheet</button></div>
    <div class="cas-rows"></div><div class="cas-sheet" hidden></div>
    <div class="cas-bar"><div class="cas-ops" role="group" aria-label="What to do with the line"></div><p class="cas-say" aria-live="polite"></p></div>
    <div class="cas-foot"><div class="cas-keys" role="group" aria-label="Write in the line" translate="no">${KEYS.map(([face, name], k) => `<button type="button" data-key="${k}" aria-label="${name}">${face}</button>`).join('')}</div>
      <span class="cas-end"><button type="button" class="cas-x" data-cas="remove" aria-label="Remove the calculator">${ICON.bin}</button><button type="button" class="btn small primary" data-cas="done">Done</button></span></div>`
  host.appendChild(root)
  const $ = (s) => root.querySelector(s)
  const list = $('.cas-rows')
  const HINT = 'Write as in a formula. Enter works it out.'

  // ---- the lines: { el, mf, op, l, r, a, note, bad, done: the LaTeX the result belongs to, seq }
  let rows = []
  let aim = null // the line the buttons under the lines are about
  let turn = 0
  let cells = Sheet.clean(sheet) // the spreadsheet as it is now
  const asText = (list) => JSON.stringify([Calc.cleanLines(list), Sheet.pack(cells)])
  let written = asText(lines)
  const texOf = (row) => row.mf.latex().trim()
  const filled = () => rows.filter((r) => texOf(r))
  const fresh = (row) => row.done === texOf(row)
  const hold = () => filled().map((r) => ({ t: texOf(r), o: r.op, ...(fresh(r) ? { l: r.l, r: r.r, a: r.a } : {}) }))

  function addRow(at = rows.length, x = null) {
    const el = doc.createElement('div')
    el.className = 'cas-row'
    el.innerHTML = `<div class="cas-in"><span class="cas-f math-editor-equation-field" translate="no"></span><button type="button" class="cas-x" data-cas="del" aria-label="Remove this line">${ICON.x}</button></div><div class="cas-out" aria-live="polite"></div>`
    list.insertBefore(el, rows[at]?.el || null)
    const row = { el, op: x?.o || '', l: x?.l || '', r: x?.r || '', a: x?.a || [], note: '', bad: '', done: x?.r ? x.t : null }
    row.mf = MQ.MathField(el.querySelector('.cas-f'), {
      spaceBehavesLikeTab: false,
      sumStartsWithNEquals: false,
      autoCommands: 'pi sqrt sum int infty',
      handlers: {
        edit: () => row.mf && edited(row),
        enter: () => enter(row),
        upOutOf: () => step(row, -1),
        downOutOf: () => step(row, 1),
        deleteOutOf: (dir) => dir < 0 && !texOf(row) && rows.length > 1 && drop(row),
      },
    })
    el.querySelector('textarea')?.setAttribute('aria-label', 'Line of the calculator')
    if (x) row.mf.latex(x.t)
    rows.splice(at, 0, row)
    if (row.done != null) row.done = texOf(row) // as the field writes it back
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
    work(at)
  }
  function step(row, by) {
    const to = rows[rows.indexOf(row) + by]
    if (to) to.mf.focus()
  }

  // ---- undo: the lines as they were written, one step for typing without a pause
  const past = []
  const ahead = []
  let last = null
  let typedAt = 0
  const picture = () => JSON.stringify(rows.map((r) => ({ t: texOf(r), o: r.op, l: r.l, r: fresh(r) ? r.r : '', a: r.a })))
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
    ;(rows[at] || rows.at(-1)).mf.focus()
    ops()
  }
  let silent = false
  function edited(row) {
    if (silent) return
    if (Date.now() - typedAt > 700 && last != null) remember()
    typedAt = Date.now()
    row.bad = row.note = ''
    // what was asked for belongs to the line as it was
    if (!fresh(row)) row.op = ''
    show(row)
    last = picture()
    say()
  }

  // ---- working out
  // from: the first line that changed; the lines under it can depend on it
  let busy = null
  function work(from = 0) {
    const all = rows.filter((r) => texOf(r))
    const start = all.findIndex((r) => rows.indexOf(r) >= from)
    if (start < 0) return Promise.resolve()
    if (all.length > Calc.MAX_LINES) return say('This window is full. Open a new one under it.', true), Promise.resolve()
    const mine = ++turn
    const sent = all.map(texOf)
    const wait = all.slice(start)
    const slow = setTimeout(() => wait.forEach((r) => r.el.classList.add('busy')), 180)
    busy = Promise.resolve(ask({ rows: all.map((r, k) => ({ tex: sent[k], op: r.op })), from: start, lang: lang() }))
      .then(({ results = [] }) => {
        for (const x of results) {
          const row = all[x.i]
          // the line went on while it was worked out: its next Enter asks again
          if (!row || texOf(row) !== sent[x.i]) continue
          if (mine !== turn && fresh(row)) continue
          row.done = sent[x.i]
          row.bad = x.error || ''
          row.note = x.say || ''
          row.l = !x.error && x.lhs && x.lhs !== sent[x.i] ? x.lhs : ''
          row.r = x.error ? '' : x.rhs || ''
          row.a = x.error ? [] : x.ops || []
          row.op = x.op || row.op
          show(row)
        }
        last = picture()
        ops()
        flush()
      })
      .catch((e) => {
        if (mine === turn) say(e?.status === 429 ? e.message : 'The calculator did not answer. Press Enter to try again.', true)
      })
      .finally(() => {
        clearTimeout(slow)
        if (mine === turn) list.querySelectorAll('.busy').forEach((el) => el.classList.remove('busy'))
      })
    return busy
  }
  function enter(row) {
    if (!texOf(row)) return
    aim = row
    typedAt = 0 // undo goes back a line at a time
    const at = rows.indexOf(row)
    if (!fresh(row) || row.bad) work(at)
    // on to the next line; the one that is written in stays when it is not finished
    const next = rows[at + 1] || (filled().length < Calc.MAX_LINES ? addRow() : null)
    next?.mf.focus()
  }

  // ---- what stands under a line
  function show(row) {
    const out = row.el.querySelector('.cas-out')
    const ok = fresh(row) && !row.bad
    const key = JSON.stringify([ok && row.l, ok && row.r, row.bad, row.note])
    row.el.classList.toggle('empty', !texOf(row))
    if (out.dataset.key === key) return
    out.dataset.key = key
    out.innerHTML = ''
    if (ok && (row.l || row.r)) {
      const tex = `${row.l ? row.l + ' ' : ''}${row.r}`
      const pic = doc.createElement('img')
      pic.alt = tex
      pic.src = src(tex)
      out.append(pic)
    }
    const text = row.bad || row.note
    if (text) out.insertAdjacentHTML('beforeend', `<span class="${row.bad ? 'cas-bad' : 'cas-note'}">${esc(text)}</span>`)
  }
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
    $('.cas-keys').hidden = name === 'sheet'
    if (name !== 'sheet') {
      say()
      ops()
      rows.forEach((r) => r.mf.reflow())
      if (focus) rows.at(-1).mf.focus()
      return
    }
    $('.cas-ops').innerHTML = ''
    $('.cas-ops').dataset.key = ''
    grid ||= SheetUi.mount($('.cas-sheet'), {
      sheet: cells,
      comma: lang() === 'fi',
      tables,
      src,
      say,
      change(next) {
        cells = next
        clearTimeout(soon)
        soon = setTimeout(flush, 400)
      },
      linked: () => Boolean(cells?.g && follows(cells.g)),
      // the graph goes into the answer beside the window, and follows the sheet from then on
      graph(figure) {
        const at = img
        cells = grid.get()
        const key = (cells.g ||= Sheet.newKey())
        grid.mark(key)
        figure.items.find((i) => i.t === 'axes').link = key
        shut({ focus: false })
        graph(at, figure)
      },
      line(tex) {
        open('lines', false)
        const empty = rows.findLast((r) => !texOf(r))
        const row = empty || addRow()
        remember()
        row.mf.latex(tex)
        edited(row)
        enter(row)
      },
    })
    grid.show()
    if (focus) grid.focus()
  }
  let soon = 0
  let drawn = null // the graph of that line
  const nameOf = (op) => (op.startsWith('solve:') ? `for ${op.slice(6)}` : OPS[op])
  function ops() {
    if (tabNow === 'sheet') return
    const box = $('.cas-ops')
    const row = aim && rows.includes(aim) && fresh(aim) && !aim.bad ? aim : null
    rows.forEach((r) => r.el.classList.toggle('aim', r === row))
    const can = row && row.a.length > 1 ? row.a : []
    const on = row && (row.op || (can.includes('real') ? 'real' : ''))
    drawn = row && line(texOf(row), row, rows.slice(0, rows.indexOf(row)).map(texOf))
    const key = JSON.stringify(row && [can, on, Boolean(drawn)])
    if (box.dataset.key === key) return
    box.dataset.key = key
    box.innerHTML = row ? `${can[0]?.startsWith('solve:') ? '<span>Solve</span>' : ''}${can.map((op) => `<button type="button" data-op="${esc(op)}" aria-pressed="${op === on}"${op.startsWith('solve:') ? ' translate="no"' : ''}>${esc(op.startsWith('solve:') ? op.slice(6).replace(/[\\{}]/g, '') : nameOf(op))}</button>`).join('')}${drawn ? `<button type="button" data-cas="graph">${ICON.graph}Graph</button>` : ''}` : ''
  }
  function say(text = HINT, bad = false) {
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
  function place() {
    if (!img.isConnected) return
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
    if (!root.isConnected) return stop()
    if (img.isConnected) spot = img.getAttribute('src')
    else {
      const again = [...host.querySelectorAll('.rich-text-editor img')].find((x) => x.getAttribute('src') === spot)
      if (!again) return shut({ focus: false, save: false })
      img = again
    }
    place()
  })
  watch.observe(host, { childList: true, subtree: true })

  const beside = (e) => {
    if (!root.isConnected) return stop()
    // Search, the task that floats beside the page and other windows lie over it and are no way out of it
    if (root.contains(e.target) || !doc.querySelector('#editor-view')?.contains(e.target)) return
    const button = e.target.closest('[data-rb]')
    if (button?.dataset.rb === 'calc') return // it closes the calculator itself
    // Formula, Figure ... go on from the line after the window
    shut({ focus: Boolean(button) })
  }
  doc.addEventListener('pointerdown', beside, true)
  function stop() {
    doc.removeEventListener('pointerdown', beside, true)
    sizes.disconnect()
    watch.disconnect()
    if (now?.root === root) now = null
  }

  // ---- into the answer
  function flush() {
    const list = hold()
    const text = asText(list)
    if (text === written || !img.isConnected) return true
    if ((list.length || cells) && !Calc.fits(list, cells)) return say('This window is full. Open a new one under it.', true), false
    written = text
    put(img, list, cells)
    img.classList.add('cas-open')
    return true
  }
  function shut({ focus = true, save = true } = {}) {
    if (!root.isConnected || root.classList.contains('closing')) return
    clearTimeout(soon)
    if (save) grid?.get()
    clearTimeout(soon)
    const list = filled()
    const late = save && list.find((r) => !fresh(r))
    if (save) flush()
    stop()
    img.classList.remove('cas-open')
    img.style.removeProperty('--cas-h')
    root.classList.add('closing')
    root.inert = true
    if (!list.length && !cells && save) gone(img)
    // a line that was not worked out yet is worked out behind the closed window, and stands in it when it is done
    if (late) {
      const all = list.map((r) => ({ t: texOf(r), o: r.op, l: r.l, r: fresh(r) ? r.r : '', a: r.a }))
      const start = list.indexOf(late)
      Promise.resolve(ask({ rows: all.map((x) => ({ tex: x.t, op: x.o })), from: start, lang: lang() }))
        .then(({ results = [] }) => {
          if (!img.isConnected || img.classList.contains('cas-open') || JSON.stringify([Calc.linesOfSrc(img.getAttribute('src')), Sheet.pack(Calc.sheetOfSrc(img.getAttribute('src')))]) !== written) return
          for (const x of results) if (!x.error) Object.assign(all[x.i], { l: x.lhs !== all[x.i].t ? x.lhs : '', r: x.rhs, a: x.ops, o: x.op || all[x.i].o })
          if (Calc.fits(all, cells)) put(img, all, cells)
        })
        .catch(() => {})
    }
    setTimeout(() => root.remove(), 140)
    if (focus) left(img)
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
    if (e.key === 'Escape' && sheetOn && grid.editing()) grid.cancel()
    else if (e.key === 'Escape') shut()
    else if (mod && e.key === 'Enter') shut()
    else if (sheetOn && mod && (k === 'z' || k === 'y')) e.shiftKey || k === 'y' ? grid.redo() : grid.undo()
    else if (mod && k === 'z') e.shiftKey ? back(ahead, past) : back(past, ahead)
    else if (mod && k === 'y') back(ahead, past)
    else if (was && spaced) {
      // two spaces end a formula in the answer, and a line here
      spaced = false
      row.mf.keystroke('Backspace')
      enter(row)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }, true)
  root.addEventListener('focusin', (e) => {
    const row = rows.find((r) => r.el.contains(e.target))
    if (row && texOf(row)) aim = row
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
    if (e.target.closest('button')) return e.preventDefault()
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
    if (b.dataset.tab) return b.dataset.tab === tabNow || open(b.dataset.tab)
    if (b.dataset.cas === 'done') return shut()
    if (b.dataset.cas === 'remove') {
      silent = true
      rows.forEach((r) => r.mf.latex(''))
      grid?.cancel()
      cells = null
      grid = null
      return shut()
    }
    if (b.dataset.cas === 'del') return drop(row)
    if (b.dataset.cas === 'graph') {
      const [at, tex, x, over] = [img, texOf(aim), { r: aim.r }, rows.slice(0, rows.indexOf(aim)).map(texOf)]
      shut({ focus: false })
      return graph(at, (into) => line(tex, x, over, into))
    }
    if (b.dataset.op && aim) {
      remember()
      aim.op = b.dataset.op === 'real' ? '' : b.dataset.op
      work(rows.indexOf(aim))
      return
    }
    const key = b.dataset.key && KEYS[b.dataset.key]
    if (!key) return
    const to = rows.find((r) => r.el.contains(doc.activeElement)) || rows.at(-1)
    to.mf.focus()
    to.mf.write(key[2])
    for (let i = 0; i < key[3]; i++) to.mf.keystroke('Left')
    edited(to)
  })

  Calc.cleanLines(lines).forEach((x) => addRow(rows.length, x))
  const tabFirst = tab || (cells && !rows.length && !run ? 'sheet' : 'lines')
  const end = run || !rows.length ? null : rows.at(-1)
  if (rows.length < Calc.MAX_LINES) addRow()
  aim = end
  last = picture()
  now = { root, img, flush, close: shut }
  open(tabFirst, false)
  if (take && tabNow === 'sheet') grid.take(take)
  place()
  // the fields measure their brackets: once they stand on the page, and once their font is there
  rows.forEach((r) => r.mf.reflow())
  doc.fonts?.ready?.then(() => root.isConnected && rows.forEach((r) => r.mf.reflow()))
  if (run) {
    aim = rows[0]
    work(0)
  }
  if (tabNow === 'sheet') grid.focus()
  else rows.at(-1).mf.focus()
  requestAnimationFrame(() => root.isConnected && see())
  return true
}
