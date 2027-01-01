// The spreadsheet of the calculator (public/calcui.js opens it): the grid (public/sheetgrid.js), the task's own tables, the
// panel beside it (public/sheetpanel.js), and in the full screen the line of the chosen cell and the tools. Cells, formulas
// and fits are in public/sheet.js.

import * as S from './sheet.js'
import * as grid from './sheetgrid.js'
import * as Panel from './sheetpanel.js'
import { followed, generated, headed, ruleOf, ruleText, viewOfSheet } from './sheetstats.js'
import { nameHtml } from './colname.js'
import { lands } from './motion.js'
import { backOnTable, changesOf, columnsOf, freshEnds, rowsOf, withColumn } from './sheetplot.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`
// [what it does, its name, its key, its drawing]; null parts them
const TOOLS = [
  ['sum', 'Sum', '', 'M12 5V3H4l4.500 5L4 13h8v-2'],
  ['average', 'Average', '', 'm4 5 4 7 4-7M4 2.500h8'],
  ['fill', 'Fill down', 'Ctrl+D', 'M3 2.500h10v3H3zM8 7.500V14m-2.500-2.500L8 14l2.500-2.500'],
  null,
  ['row', 'Add a row', '', 'M2.500 9.500h11v4h-11zM8 1.500v5M5.500 4h5'],
  ['norow', 'Remove the row', '', 'M2.500 9.500h11v4h-11zM5.500 4h5'],
  ['column', 'Column', '', 'M5.500 2.500h5v11h-5zM5.500 6h5M2.500 4v8M13.500 4v8'],
  ['clear', 'Clear', 'Del', 'm6 13-3.500-3.500 6-6L13 8l-5 5zM5.500 6.500 10 11M6 13h7'],
  null,
  ['undo', 'Undo', 'Ctrl+Z', 'M6 3.500 3 6.500l3 3M3 6.500h6.500a3.500 3.500 0 0 1 0 7H7'],
  ['redo', 'Redo', 'Ctrl+Y', 'm10 3.500 3 3-3 3M13 6.500H6.500a3.500 3.500 0 0 0 0 7H9'],
]

// root: where it is drawn; sheet: what it holds; tables(): the task's tables as sheets; src(tex): a formula's picture;
// change(sheet): something changed; graph(figure, view): puts a picture of it into the answer; line(tex): gives the fit to the
// calculator; say(text, bad)
export function mount(root, { sheet: start, comma = false, tables = () => [], units = false, src, change, graph, line, say, linked = () => false, grapher = null, answered = () => null, touched = () => {}, turned = () => {} }) {
  const doc = root.ownerDocument
  // a fit that no graph in the answer shows was written under the table before
  if (start?.f?.k && !start.f.h && !linked('graph')) start = { ...start, f: { ...start.f, e: 1 } }
  let g = null
  let panel = null
  let large = false
  let more = 0
  root.classList.add('has-data')
  root.innerHTML = `<div class="cs-line"><b translate="no"></b><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="What is in the cell" placeholder="A number, words, or a formula such as =A1*2" /><span class="cs-put"></span><div class="cs-modes" role="group" aria-label="Beside the table" hidden><button type="button" data-mode="graph">Grapher</button><button type="button" data-mode="stats">Statistics</button></div></div>
    <div class="cs-from"></div><div class="cs-cells"></div><form class="cs-col" hidden></form>
    <div class="cs-data"></div><div class="cs-graph" hidden></div>
    <div class="cs-tools" role="toolbar" aria-label="The spreadsheet">${TOOLS.map((t) => (t ? `<button type="button" class="fig-tool" data-tool="${t[0]}"${t[2] ? ` aria-keyshortcuts="${t[2].replace('Ctrl', 'Control').replace('Del', 'Delete')}"` : ''}>${svg(t[3])}<span>${t[1]}</span></button>` : '<i></i>')).join('')}</div>`
  const $ = (s) => root.querySelector(s)

  // ---- the task's own tables, until something is written here
  let offered = []
  let fromWas = ''
  function from() {
    const sheet = g.sheet()
    const empty = !sheet.c.some((x) => x.length)
    offered = empty ? tables() : []
    const names = (s) => s.n.filter(Boolean).map(nameHtml).join(', ') || esc(`${s.c.map((x) => S.shown(x[0] || '', comma)).filter(Boolean).join('; ')} …`)
    const html = offered.map((s, i) => `<button type="button" class="btn small" data-take="${i}"><span>Take the table of the task</span> <span class="cs-what" translate="no">${names(s)}</span></button>`).join('')
    if (html !== fromWas) $('.cs-from').innerHTML = fromWas = html
  }
  function take(next) {
    g.does((sheet) => ({ ...structuredClone(next), ...(sheet.g ? { g: sheet.g } : {}) }))
    g.choose(0, 0, { focus: false })
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('.cs-from button, .cs-tools button')
    const way = e.target.closest('.cs-modes button')?.dataset.mode
    if (way) return turn(way, true)
    if (e.target.closest('.cs-put [data-pair]')) return drawPair()
    if (e.target.closest('.cs-put button')) return put()
    if (!b) return
    if (b.dataset.take) return take(offered[Number(b.dataset.take)]), g.focus()
    if (b.dataset.tool) return tool(b.dataset.tool)
  })

  // ---- what the full screen adds (public/calcfull.js): the line that shows the chosen cell, and the tools with names
  const line2 = $('.cs-line input')
  function chosen(x) {
    const others = x.areas.length - 1
    const name = S.letterOf(x.c) + (x.r + 1) + (x.c2 !== x.c || x.r2 !== x.r ? `:${S.letterOf(x.c2)}${x.r2 + 1}` : '') + (others ? ` +${others}` : '')
    if ($('.cs-line b').textContent !== name) $('.cs-line b').textContent = name
    if (doc.activeElement !== line2 && line2.value !== x.text) line2.value = x.text
    if (g && !col.hidden) about()
    if (g && panel) offer()
  }
  line2.addEventListener('input', () => g.write(line2.value, line2.selectionStart, line2.selectionEnd))
  line2.addEventListener('blur', () => setTimeout(() => root.isConnected && !root.contains(doc.activeElement) && g.commit()))
  line2.addEventListener('keydown', (e) => {
    if (!['Enter', 'Tab', 'ArrowDown'].includes(e.key) || e.ctrlKey || e.metaKey || e.isComposing) return
    e.preventDefault()
    e.stopPropagation()
    g.commit()
    const { c1, r1 } = g.chosen()
    e.key === 'Tab' ? g.choose(c1 + 1, r1) : g.choose(c1, r1 + 1)
  })
  // ---- a column's name, unit and digits, and numbers that are made for it: out of the way until it is asked for
  const col = $('.cs-col')
  const DIGITS = [['', 'As written'], ...[0, 1, 2, 3, 4].map((n) => [String(n), n === 1 ? '1 decimal' : `${n} decimals`]), ...[2, 3, 4, 5].map((n) => [`s${n}`, `${n} significant digits`])]
  const input = (name, more = '') => `<input type="text" name="${name}" autocomplete="off" autocapitalize="off" spellcheck="false" translate="no"${more} />`
  let of = -1 // the column it is about
  function column(open = col.hidden) {
    col.hidden = !open
    $('[data-tool="column"]').setAttribute('aria-expanded', String(open))
    of = -1
    if (open) about()
  }
  function about() {
    if (col.hidden) return
    const c = g.chosen().c1
    const sheet = g.sheet()
    if (c !== of) {
      of = c
      col.innerHTML = `<p><b>Column <span translate="no">${S.letterOf(c)}</span></b><button type="button" class="cs-shut" data-col="shut" aria-label="Close">${svg('m4 4 8 8M12 4l-8 8')}</button></p>
        <label><span>Name</span>${input('q', ' maxlength="26"')}</label><label><span>Unit</span>${input('u', ' maxlength="12"')}</label>
        <label class="wide"><span>Numbers are shown with</span><select name="o">${DIGITS.map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label>
        <fieldset><legend>Even numbers</legend><label><span>From</span>${input('from', ' inputmode="decimal"')}</label><label><span>To</span>${input('to', ' inputmode="decimal"')}</label><label><span>Step</span>${input('step', ' inputmode="decimal"')}</label><button type="button" class="btn small" data-col="even">Fill in</button></fieldset>
        <fieldset><legend>Worked out from other columns</legend>${input('f', ' aria-label="A formula with the names of columns" placeholder="s / t^2"')}<button type="button" class="btn small" data-col="work">Work out</button></fieldset>`
    }
    const { q, u } = S.quantity(sheet.n[c])
    for (const [name, v] of Object.entries({ q, u, o: sheet.o?.[c] || '', f: S.shown(`=${ruleText(sheet, c)}`, comma).slice(1) })) if (col.elements[name] !== doc.activeElement) col.elements[name].value = v
  }
  // the columns before it exist too
  const upTo = (sheet, c) => {
    while (sheet.c.length <= c) sheet.c.push([])
    while (sheet.n.length < sheet.c.length) sheet.n.push('')
  }
  col.addEventListener('change', (e) => {
    const { name, value } = e.target
    const c = of
    if (name === 'q' || name === 'u') {
      const [q, u] = ['q', 'u'].map((k) => col.elements[k].value.trim())
      g.does((sheet) => void (upTo(sheet, c), (sheet.n[c] = u ? `${q || S.letterOf(c)} (${u.replace(/[()]/g, '')})` : q)))
    }
    if (name === 'o') g.does((sheet) => void (upTo(sheet, c), (sheet.o = sheet.c.map((_, k) => (k === c ? value : sheet.o?.[k] || '')))))
  })
  // said once the next cell is chosen, which says what is in it
  const later = (text) => setTimeout(() => root.isConnected && say(text))
  // what the whole column is worked out from, also when it is empty or full of numbers; '' leaves it what is in it
  function rule(c, w, name) {
    g.does((sheet) => {
      upTo(sheet, Math.max(c, ...S.rulesOn(w)))
      if (name != null) sheet.n[c] = name
      sheet.w = sheet.c.map((_, k) => (k === c ? w : sheet.w?.[k] || ''))
      if (w) sheet.c[c] = S.ruled(sheet, c)
    })
    if (!w) return later(`Column ${S.letterOf(c)} keeps its numbers and has no formula.`)
    const bad = g.sheet().c[c].findIndex((x, r) => x && g.values()(c, r).bad)
    if (bad >= 0) say(g.values()(c, bad).bad, true)
    else later(`Column ${S.letterOf(c)} is worked out in every row, also in new ones.`)
  }
  const NO_RULE = 'Write a formula with the names or letters of other columns.'
  // the head of a column takes a name, a formula, or both
  function head(c, text) {
    const i = text.indexOf('=')
    if (i < 0) return false
    const got = headed(g.sheet(), c, text.slice(0, i) + S.typed(text.slice(i), comma))
    if (!got) return say(NO_RULE, true), true
    if (got.rule) rule(c, got.rule, got.name)
    return Boolean(got.rule)
  }
  function made(what) {
    const c = of
    if (what === 'work') {
      const text = col.elements.f.value.trim().replace(/^=/, '')
      const w = text ? ruleOf(g.sheet(), c, S.typed(`=${text}`, comma)) : ''
      return w == null || (!w && !g.sheet().w?.[c]) ? say(NO_RULE, true) : rule(c, w)
    }
    const v = (k) => Number(S.typed(col.elements[k].value, comma) || NaN)
    const cells = generated(v('from'), v('to'), v('step'))
    if (!cells) return say(`Write three numbers that make at most ${S.MAX_ROWS} rows.`, true)
    g.does((sheet) => void (upTo(sheet, c), (sheet.c[c] = cells), sheet.w && (sheet.w[c] = '')))
  }
  col.addEventListener('click', (e) => {
    const what = e.target.closest('[data-col]')?.dataset.col
    if (what === 'shut') return column(false), g.focus()
    if (what) made(what)
  })
  col.addEventListener('submit', (e) => e.preventDefault())
  col.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') return e.preventDefault(), e.stopPropagation(), column(false), g.focus()
    if (e.key !== 'Enter' || e.isComposing || e.ctrlKey || e.metaKey || e.target.localName !== 'input') return
    e.preventDefault()
    e.stopPropagation()
    const n = e.target.name
    if (n === 'f') made('work')
    else if (n === 'step') made('even')
    else [...col.elements].filter((x) => x.matches('input, select'))[[...col.elements].filter((x) => x.matches('input, select')).indexOf(e.target) + 1]?.focus()
  })

  // Sum and Average go under the numbers they are about: those that are chosen, or the whole column
  function total(fn) {
    g.commit()
    const sheet = g.sheet()
    const at = g.values()
    const all = g.areas()
    const said = []
    let last = -1
    // (a column that is chosen in two places gets one sum, from the first to the last)
    for (const c of [...new Set(all.flatMap((b) => Array.from({ length: b.c2 - b.c1 + 1 }, (_, i) => b.c1 + i)))]) {
      const here = all.filter((b) => c >= b.c1 && c <= b.c2)
      const alone = here.every((b) => b.r1 === b.r2)
      const col = sheet.c[c] || []
      const is = (r) => typeof at(c, r).v === 'number'
      const rows = col.map((_, r) => r).filter((r) => is(r) && (alone || here.some((b) => r >= b.r1 && r <= b.r2)) && !/^=(?:SUM|AVERAGE)\(/i.test(col[r]))
      if (rows.length < 2) continue
      const [from, to] = [rows[0], rows.at(-1)]
      let r = to + 1
      while (col[r]) r++
      if (r >= S.MAX_ROWS) continue
      said.push([c, r, `=${fn}(${S.letterOf(c)}${from + 1}:${S.letterOf(c)}${to + 1})`])
      last = Math.max(last, r)
    }
    if (!said.length) return say('Choose a column with at least two numbers.', true)
    g.does(() => said.forEach(([c, r, v]) => g.put(c, r, v)))
    g.choose(said[0][0], said[0][1])
  }
  function tool(name) {
    if (name === 'undo' || name === 'redo') g[name]()
    else if (name === 'sum') return total('SUM')
    else if (name === 'average') return total('AVERAGE')
    else if (name === 'column') return g.commit(), column()
    else if (name === 'fill') g.commit(), g.fillDown()
    else if (name === 'clear') g.commit(), g.clear()
    else if (name === 'row' || name === 'norow') {
      const b = g.chosen()
      const rows = [...new Set(g.areas().flatMap((x) => Array.from({ length: x.r2 - x.r1 + 1 }, (_, i) => x.r1 + i)))].sort((x, y) => y - x)
      g.commit()
      // from the last one up, so the ones above keep their numbers; rows that stand together go together
      let next = g.sheet()
      for (let i = 0, n = 1; next && i < rows.length; i += n, n = 1) {
        while (rows[i + n] === rows[i] - n) n++
        next = S.shifted(next, rows[i] - n + 1, name === 'row' ? n : -n)
      }
      if (!next) return say(`The spreadsheet holds ${S.MAX_COLS} columns and ${S.MAX_ROWS} rows.`, true)
      g.does(() => next)
      g.choose(b.c1, b.r1)
    }
    g.focus()
  }

  root.addEventListener('mousedown', (e) => {
    // the cursor stays in its cell when a button is pressed
    if (e.target.closest('button, [data-pt], .cs-line b')) e.preventDefault()
  })

  g = grid.mount($('.cs-cells'), {
    sheet: start, comma, say, change, face: nameHtml, head,
    first(sheet, before) {
      for (const c of S.followRules(sheet, before)) later(`Column ${S.letterOf(c)} now holds what you write, not its formula.`)
    },
    settle(sheet, at) {
      // the first two columns with numbers are what is drawn, until something else is chosen
      const nums = S.numeric(sheet, at)
      if (sheet.f && !(nums.includes(sheet.f.x) && nums.includes(sheet.f.y))) delete sheet.f
      if (!sheet.f && nums.length > 1) sheet.f = { x: nums[0], y: nums[1], k: '' }
    },
    drawn: () => g && (from(), mode === 'graph' || panel?.draw(), about(), follow()),
    writes,
    chosen,
  })
  // ---- what stands beside the table: its statistics, or the grapher itself (public/graphui.js). A fit brings the
  // grapher, which then takes the window, with the columns in use beside it; what is chosen by hand stays.
  let mode = 'stats'
  let plot = null // the open grapher
  let kept = null // its graph, while it is closed
  let was = null // the sheet that the graph shows
  let worked = false // something was drawn or changed in it
  let chose = false // a fit was chosen that no graph in the answer shows yet
  let last = 'sheet' // where the keys were last
  let quiet = false
  let settled = false
  let fitted = false
  const fits = () => root.ownerDocument.defaultView.innerWidth > 900
  const able = () => Boolean(grapher && large && fits() && g && S.numeric(g.sheet(), g.values()).length > 1 && rowsOf(g.sheet()).length > 1)
  let goes = null // the table's way to its other side
  function turn(next, byHand = false) {
    if (next === 'graph' && !able()) next = 'stats'
    const other = next !== mode
    const table = $('.cs-cells')
    const old = other && large && settled && table.getBoundingClientRect()
    mode = next
    root.classList.toggle('graphs', mode === 'graph')
    $('.cs-graph').hidden = mode !== 'graph'
    root.querySelectorAll('.cs-modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
    if (mode === 'graph') show()
    else if (plot) hide()
    if (other) panel?.draw(), offer(), turned()
    // the table goes over to its other side, and what stands beside it now comes in
    if (old?.width) {
      const now = table.getBoundingClientRect()
      root.classList.add('moves') // it goes over what comes in
      let way
      for (const el of [table, $('.cs-tools')]) way = lands(el, { x: old.left - now.left, y: 0, ms: 380, seen: true })
      const mine = (goes = way || null) // a way that a new press ends tells so late: the new one goes on
      const there = () => goes === mine && root.classList.remove('moves')
      way ? (way.onfinish = way.oncancel = there) : there()
      lands(mode === 'graph' ? $('.cs-graph') : $('.cs-data'), { x: mode === 'graph' ? -24 : 24, y: 0, ms: 380 })
    }
    if (byHand && mode === 'graph') (last = 'graph'), plot?.focus()
    else if (byHand) g.focus()
  }
  // the narrow table has the columns in use and an empty one
  let cols = 0
  function widen() {
    const n = Math.max(2, ...g.sheet().c.map((c, i) => (c.length || g.sheet().n[i] ? i + 1 : 0))) + 1
    root.style.setProperty('--cs-n', Math.min(n, S.MAX_COLS))
    const now = mode === 'graph' ? Math.min(n, S.MAX_COLS) : S.MAX_COLS
    if (now !== cols) g.size({ cols: (cols = now) }) // (that draws the table, which asks again)
  }
  function show() {
    widen()
    if (plot) return
    const sheet = g.sheet()
    let start = kept || answered() || S.graphOf(sheet).figure
    if (was) {
      const ends = freshEnds(sheet, was, turnedOf(start))
      start = followed(start, sheet, was)
      if (ends) start = { ...start, items: start.items.map((i) => (i.t === 'axes' ? { ...i, ...ends } : i)) }
    }
    plot = grapher($('.cs-graph'), start, { changed: back, leave: () => ((last = 'sheet'), g.focus()), fixed: rowsOf(sheet).length, table })
    was = structuredClone(sheet)
    offer()
  }
  const turnedOf = (figure) => figure.items.find((i) => i.t === 'axes').sw
  // the columns on the axes, for the grapher; f is all that the table knows of the graph
  const table = {
    columns: (sw) => columnsOf(g.sheet(), sw),
    f: () => structuredClone(g.sheet().f),
    choose: (axis, c, sw) => table.use(withColumn(g.sheet().f, axis, c, sw)),
    use: (f) => g.does((sheet) => void (sheet.f = structuredClone(f))),
  }
  function hide() {
    kept = plot.figure()
    worked ||= plot.touched()
    plot.close()
    plot = null
    widen()
  }
  // the table changed: so does the graph
  function follow() {
    if (!g || !panel) return
    const sheet = g.sheet()
    $('.cs-modes').hidden = !able()
    offer()
    if (!able()) return void (mode === 'graph' && turn('stats'))
    const now = Boolean(sheet.f?.k) && ['points', 'joined'].includes(viewOfSheet(sheet, g.values())?.m)
    const fresh = now && !fitted
    fitted = now
    // the graph says what the fit is, so it goes into the answer too
    if (fresh && large && !linked('graph')) chose = true
    if (fresh && mode !== 'graph') return turn('graph')
    const key = JSON.stringify([sheet.c, sheet.n, sheet.f])
    if (was && key === JSON.stringify([was.c, was.n, was.f])) return
    if (!plot) return
    const shown = plot.figure()
    const ends = freshEnds(sheet, was, turnedOf(shown))
    const next = followed(shown, sheet, was)
    was = structuredClone(sheet)
    widen()
    if (!quiet) plot.feed(next, rowsOf(sheet).length, ends)
  }
  // a cell is being written: its point goes along, on the same axes. The table itself changes when the cell is left
  function writes(sheet) {
    if (!plot || quiet) return
    const next = followed(plot.figure(), sheet || g.sheet(), was)
    was = structuredClone(sheet || g.sheet())
    plot.feed(next, rowsOf(was).length)
  }
  // something was changed in the grapher: what is the table's goes into the table, as one step there
  function back() {
    if (!plot) return
    worked ||= plot.touched()
    const change = changesOf(plot.figure(), g.sheet())
    if (change) {
      quiet = true
      g.does((sheet) => {
        for (const [c, r, text] of change.cells) sheet.c[c][r] = text
        for (const [c, name] of change.names || []) sheet.n[c] = name
        sheet.f.k = change.k
        for (const q of ['p', 'l']) if (change[q]) sheet.f[q] = change[q]
        else delete sheet.f[q]
        if (change.s.length) sheet.f.s = change.s
        else delete sheet.f.s
      })
      quiet = false
      was = structuredClone(g.sheet())
    }
    const sheet = g.sheet()
    const right = backOnTable(plot.figure(), sheet)
    if (right || (change?.names && sheet.f.x === sheet.f.y)) plot.feed(followed(right || plot.figure(), sheet, sheet), rowsOf(sheet).length)
    touched()
    offer()
  }
  // the graph goes into the answer, and is the same one there from then on
  function put(figure = plot.figure()) {
    graph(figure, { m: 'points' })
  }
  // two columns that are chosen can be the graph's: the first one across, the second one up
  function pair() {
    const cs = [...new Set(g.areas().flatMap((b) => (b.r2 > b.r1 ? Array.from({ length: b.c2 - b.c1 + 1 }, (_, i) => b.c1 + i) : [-1])))]
    const f = g.sheet().f
    if (cs.length !== 2 || !f || (cs[0] === f.x && cs[1] === f.y)) return null
    const nums = S.numeric(g.sheet(), g.values())
    return cs.every((c) => nums.includes(c)) ? cs : null
  }
  function drawPair() {
    const p = pair()
    if (!p) return
    g.does((sheet) => {
      Object.assign(sheet.f, { x: p[0], y: p[1] })
      for (const k of ['p', 'l']) delete sheet.f[k]
      if (!['points', 'joined'].includes(viewOfSheet(sheet)?.m)) sheet.v = { m: 'points' }
    })
    g.focus()
  }
  function offer() {
    const f = g.sheet().f
    const html = (large && pair() ? '<button type="button" class="btn small" data-pair>Graph of these columns</button>' : '') + (large && f?.k ? `<label><input type="checkbox"${f.e ? ' checked' : ''}><span>Show the fit under the table</span></label>` : '') + (mode === 'graph' && !linked('graph') ? '<button type="button" class="btn small">Put it in the answer</button>' : '')
    if ($('.cs-put').innerHTML !== html) $('.cs-put').innerHTML = html
  }
  $('.cs-put').addEventListener('change', (e) => {
    const shown = e.target.checked
    g.does((sheet) => {
      delete sheet.f[shown ? 'h' : 'e']
      sheet.f[shown ? 'e' : 'h'] = 1
    })
  })
  // before a cell changes the table has all that was done in the graph, or a pulled point would pass for one of the graph's own
  for (const on of ['focusin', 'pointerdown', 'keydown']) root.addEventListener(on, (e) => {
    last = e.target.closest('.cs-graph') ? 'graph' : 'sheet'
    if (last === 'sheet') plot?.flush()
  }, true)

  panel = Panel.mount($('.cs-data'), { g, comma, units, src, graph: (figure, view) => graph(worked && kept && ['points', 'joined'].includes(view?.m) ? kept : figure, view), line, say, linked, alone: () => !able() && !linked('graph') })
  from()
  panel.draw()
  setTimeout(() => (settled = true), 600) // the window has opened
  // what the calculator can always ask for: what is still being written goes in first
  const api = {
    ...g,
    focus: () => (plot && last === 'graph' ? plot.focus() : g.focus()),
    undo: () => (plot?.flush(), plot && last === 'graph' ? plot.history('undo') : g.undo()),
    redo: () => (plot?.flush(), plot && last === 'graph' ? plot.history('redo') : g.redo()),
    // the graph that was worked on here, for the answer; null while it only follows the table
    drawn: () => (plot ? (worked || plot.touched() || (chose && g.sheet().f?.k)) && plot.figure() : worked && kept) || null,
    closed: () => plot?.close(),
    place: put,
    get: () => (panel.settle(), plot?.flush(), g.get()),
    view(v) {
      panel.view(v)
      if (large) turn(['points', 'joined'].includes(v?.m) ? 'graph' : 'stats')
    },
    // as large as the window it fills
    full(on) {
      large = on
      if (!on) column(false), turn('stats'), (fitted = false)
      clearTimeout(more)
      cols = 0
      g.size(on ? { cols: S.MAX_COLS, rows: 40 } : { cols: 4, rows: 6 })
      if (on) mode === 'graph' ? widen() : panel.draw(), follow()
      $('.cs-modes').hidden = !able()
      // the rows below the window follow a few at a time, once it stands still
      const grow = (rows) => {
        if (!large || !root.isConnected) return
        g.size({ rows })
        if (rows < S.MAX_ROWS) more = setTimeout(grow, 50, rows + 20)
      }
      if (on) more = setTimeout(grow, 500, 60)
      if (!on) g.show()
    },
    mark: (key) => (g.sheet().g = key),
    take,
  }
  return api
}
