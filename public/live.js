// The calculator listens to every formula of an answer: "2x + 3x =" shows 5x behind it, faint, and Tab writes it in.
//
//   … =          what it is           (x+1)^2 =           x² + 2x + 1
//   … ≈          the decimal value    √8 ≈                2,83
//   … ⇒ (or =>)  the solutions        x² − 5x + 6 = 0 ⇒   x = 2 ∨ x = 3
//
// It knows what the formulas in front of it say (a = 3, f(x) = x² − 3x), in the task, in the answer and in its
// calculator windows, and names the ones it used. The down arrow shows the next form (exact, decimal, factored).
// Nothing is written by itself, and what was taken stays marked in the formula's address, after a # the server never
// sees: /math.svg?latex=…#cas=["5x"]. The grader is told (public/answer.js). The words of the calculator are SymPy's
// (checker/calc.py, live()). The string functions need no DOM.

const str = (v, n) => String(v ?? '').slice(0, n)
const MAX_TEX = 600
const MAX_BEFORE = 60

// ---------------------------------------------------------------- what a formula asks
// the relations outside brackets: [{ at, end, rel }]
const REL = /^(?:\\(Rightarrow|Leftrightarrow|implies|iff|Longrightarrow|Longleftrightarrow|approx|leq?|geq?|neq?|lor|vee|land|wedge)(?![A-Za-z])|(=>|⇒|⇔)|([=<>≈≤≥≠]))/
const ARROWS = /^(?:\\(?:Rightarrow|Leftrightarrow|implies|iff|Long(?:left)?rightarrow)|=>|⇒|⇔)$/
function relations(tex) {
  const out = []
  let depth = 0
  for (let i = 0; i < tex.length; ) {
    const rest = tex.slice(i)
    const b = /^\\(?:left|right)\s*(?:\\[{}|]|[^A-Za-z\\\s])|^\\[{}]/.exec(rest)?.[0]
    if (b) {
      if (/^\\left/.test(b) || b === '\\{') depth++
      else depth--
      i += b.length
      continue
    }
    const m = depth === 0 && REL.exec(rest)
    if (m) {
      out.push({ at: i, end: i + m[0].length, rel: m[0] })
      i += m[0].length
      continue
    }
    if ('{(['.includes(rest[0])) depth++
    else if ('})]'.includes(rest[0])) depth--
    i += /^\\[A-Za-z]+|^\\./.exec(rest)?.[0].length || 1
  }
  return out
}
const SPACE = /(?:\s|\\[ ,;:!]|~)+$/
const bare = (t) => t.replace(SPACE, '').replace(/^(?:\s|\\[ ,;:!]|~)+/, '')
const NUMBER = /^-?\d+(?:(?:\{,\}|[.,])\d+)?$/

// "a = 2x+3x =" -> { ask: '=', tex: '2x+3x', tail: ' =', head: 'a = 2x+3x' }, or null when nothing is asked.
// ask: '=' its value, '~' its decimal value, '>' its solutions
export function asks(latex) {
  const said = String(latex || '').replace(SPACE, '')
  const rels = relations(said)
  const last = rels.at(-1)
  if (!last || last.end !== said.length) return null
  const ask = ARROWS.test(last.rel) ? '>' : last.rel === '=' ? '=' : /^(\\approx|≈)$/.test(last.rel) ? '~' : ''
  if (!ask) return null
  const head = said.slice(0, last.at)
  const from = rels.slice(0, -1).filter((r) => ask !== '>' || ARROWS.test(r.rel)).at(-1)?.end || 0
  let tex = bare(head.slice(from))
  // "a = 3,  a^2 =": what stands behind the comma and its space
  const words = tex.split(/[,;]\s*(?:\\quad|\\qquad|\\ |~)\s*/)
  if (ask !== '>') tex = bare(words.at(-1))
  if (!tex || tex.length > MAX_TEX) return null
  if (ask !== '>' && NUMBER.test(tex)) return null // 5 = 5
  if (ask === '>' && !relations(tex).length) return null
  return { ask, tex, rel: last.rel, head: head.replace(SPACE, '') }
}
// the formula in front of an empty one: "x² = 4" ⇒ [ ]. between: the text that stands between them
export function carriedOn(latex, between) {
  const sign = String(between || '').replace(/[\s\u00a0\u2060-\u206f]+/g, '')
  if (!/^(?:⇒|⇔|=>|=|≈)$/.test(sign)) return null
  const q = asks(`${latex}${{ '≈': '\\approx ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ' }[sign] || sign}`)
  return q && { ...q, head: '', empty: true }
}
const SIGN = { '=': '=', '~': '\\approx ', '>': '\\Rightarrow ' }
// the formula with a result in it. way: { rel, tex }. A decimal value after "=" gets its ≈.
export function withResult(q, way) {
  if (q.empty) return way.tex
  const rel = way.rel === q.ask && q.rel !== '=>' ? q.rel : SIGN[way.rel]
  return `${q.head}${rel}${/^\\[A-Za-z]+$/.test(rel) ? ' ' : ''}${way.tex}`
}

// what the server is asked and only that (public/calc.js cleanWork)
export const cleanLive = (body) => ({
  live: str(body.live, MAX_TEX + 1),
  ask: ['=', '~', '>'].includes(body.ask) ? body.ask : '=',
  before: (Array.isArray(body.before) ? body.before : []).slice(-MAX_BEFORE).map((b) => str(b, MAX_TEX + 1)),
  units: body.units === true,
  lang: body.lang === 'fi' ? 'fi' : 'en',
})

// ---------------------------------------------------------------- the mark of a result that was taken
const MARK = /#cas=([^"\s>]*)/
// the formula box writes some signs with another command, and its own brackets
const AS = { vee: 'lor', wedge: 'land', leq: 'le', geq: 'ge', neq: 'ne' }
const flat = (t) => String(t).replace(/\\(vee|wedge|leq|geq|neq)(?![A-Za-z])/g, (_, c) => `\\${AS[c]}`).replace(/\\left(?![a-z])|\\right(?![a-z])|\\[ ,;:!]|[{}\s]/g, '')
export function tookOf(src) {
  const m = MARK.exec(String(src || ''))
  if (!m) return []
  try {
    const list = JSON.parse(decodeURIComponent(m[1]))
    return (Array.isArray(list) ? list : []).filter((x) => typeof x === 'string' && x).slice(0, 6).map((x) => x.slice(0, 400))
  } catch {
    return []
  }
}
// the address with the results that the formula still says
export function markTook(src, alt, list) {
  const clean = String(src || '').replace(/#.*$/, '')
  const said = flat(alt)
  const keep = [...new Set(list)].filter((t) => said.includes(flat(t))).slice(-6)
  return keep.length ? `${clean}#cas=${encodeURIComponent(JSON.stringify(keep)).replace(/'/g, '%27')}` : clean
}

// ---------------------------------------------------------------- on the page
const FIELD = '.math-editor-equation-field'
const isFormula = (n) => n?.nodeName === 'IMG' && /math\.svg/.test(n.getAttribute('src') || '')
const TAB_WAITS = 2000 // how long Tab waits for a result that is being worked out, in ms
const NAME = { exact: 'Exact', decimal: 'Decimal', factor: 'Factored', expand: 'Multiplied out' }

// may(host): is this the host of an answer in which the calculator may be used now; before(host, img): the LaTeX that
// stands in front of a formula; ask(work) -> { results }; src(tex): a formula's picture; changed(editor): the answer
// changed; lang(); units(): are units read (physics); baseline(field): where the open formula's baseline is
export function attach(doc, { may, before, ask, src, changed, lang, units = () => false, baseline = () => null }) {
  const win = doc.defaultView
  let now = null // { field, host, key, q, ways, uses, at, el }
  let seen = null // the formula that was open last: { field, img, editor }
  let turn = 0
  let frame = 0
  let timer = 0
  const took = new WeakMap() // a formula's picture -> the results taken into it
  const known = new Map() // answers of the calculator, the latest ones

  const typedBox = (field) => field.closest('.math-editor')?.querySelector('.math-editor-latex-field')
  const imgOf = (field) => {
    const n = field.closest('.math-editor-wrapper')?.previousElementSibling
    return n?.nodeName === 'IMG' ? n : null
  }
  // the cursor stands behind everything in the formula
  function atEnd(field) {
    const root = field.querySelector('.mq-root-block')
    const cur = root?.querySelector(':scope > .mq-cursor')
    if (!cur || field.querySelector('.mq-latex-command-input, .mq-selection')) return false
    let n = cur.nextSibling
    while (n && n.nodeType === 3 && !/[^\s\u200b]/.test(n.data)) n = n.nextSibling
    return !n
  }
  // "[x² = 4] ⇒ [ ]": the formula and the words in front of an empty one, on the same line
  function inFront(img) {
    let text = ''
    for (let n = img?.previousSibling; n; n = n.previousSibling) {
      if (n.nodeType === 3) text = n.data + text
      else return isFormula(n) && !/[?&]calc=/.test(n.getAttribute('src')) ? { tex: n.getAttribute('alt') || '', text } : null
      if (text.length > 24) return null
    }
    return null
  }

  function hide() {
    clearTimeout(timer)
    turn++
    now?.el?.remove()
    now = null
  }
  function check() {
    frame = 0
    const field = doc.activeElement?.closest?.(FIELD)
    const host = field?.closest('.editor-host')
    if (seen && seen.field !== field) {
      const was = seen
      seen = null
      setTimeout(() => stamp(was), 0)
    }
    if (!field || !host || !typedBox(field)) return hide()
    const img = imgOf(field)
    if (seen?.field !== field) {
      seen = { field, img, editor: field.closest('.rich-text-editor') }
      if (img && !took.has(img)) took.set(img, tookOf(img.getAttribute('src')))
    }
    if (!atEnd(field) || !may(host)) return hide()
    const tex = typedBox(field).value
    let q = asks(tex)
    if (!q && !bare(tex)) {
      const f = inFront(img)
      q = f && carriedOn(f.tex, f.text)
    }
    if (!q) return hide()
    const work = { live: q.tex, ask: q.ask, before: before(host, img), units: units(), lang: lang() }
    const key = JSON.stringify(work)
    if (now?.key === key && now.field === field) return place()
    hide()
    now = { field, host, key, q, ways: [], uses: [], at: 0, el: null }
    const mine = turn
    const come = (r) => {
      if (mine !== turn || !now) return
      now.done = true
      now.ways = r?.ways || []
      now.note = /units do not fit/.test(r?.error || '') ? r.error : '' // the one mistake worth a word while writing
      now.uses = (r?.uses || []).map((k) => work.before[k]).filter(Boolean)
      if (now.ways.length || now.note) draw()
      if (now.tab) answerTab()
    }
    if (known.has(key)) return come(known.get(key))
    timer = setTimeout(async () => {
      try {
        const { results = [] } = await ask(work)
        known.set(key, results[0])
        if (known.size > 80) known.delete(known.keys().next().value)
        come(results[0])
      } catch {
        // away or busy: a formula is written the same without it
        come(null)
      }
    }, 160)
  }
  // Tab was pressed before the result was there: it is written in as soon as it comes. Without one, or when it takes too
  // long, the key does what it does in any formula (public/display.js).
  function answerTab() {
    const { field, ways } = now
    now.tab = false
    now.done = true
    if (ways.length) return take()
    const keys = field.querySelector('textarea')
    keys?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', code: 'Tab', keyCode: 9, which: 9, bubbles: true, cancelable: true }))
  }
  function waitTab() {
    if (now.tab) return
    now.tab = true
    const mine = turn
    setTimeout(() => mine === turn && now?.tab && answerTab(), TAB_WAITS)
  }
  const later = () => {
    if (!frame) frame = win.requestAnimationFrame(check)
  }

  // ---- what is shown: the result, the formulas it was worked out with, and the keys
  function draw() {
    const { ways, at, uses, host } = now
    const el = now.el || doc.createElement('div')
    if (!now.el) {
      el.className = 'dq-live'
      el.setAttribute('role', 'status')
      host.appendChild(el)
      now.el = el
    }
    el.textContent = ''
    if (now.note) {
      el.append(Object.assign(doc.createElement('span'), { className: 'dq-live-note', textContent: now.note }))
      return place()
    }
    const way = ways[at]
    const pic = (tex, cls) => {
      const img = doc.createElement('img')
      img.className = cls
      img.alt = tex
      img.src = src(tex)
      img.addEventListener('load', () => (place(), setTimeout(place, 60))) // and once it has its size (writing.js)
      return img
    }
    const take = doc.createElement('button')
    take.type = 'button'
    take.className = 'dq-live-take'
    take.setAttribute('aria-label', 'Write the result into the formula')
    take.append(pic(`${way.rel !== now.q.ask ? SIGN[way.rel] : ''}${way.tex}`, 'dq-live-tex'))
    take.insertAdjacentHTML('beforeend', '<kbd class="dq-live-key">Tab</kbd><span class="dq-live-tap">Use it</span>')
    el.append(take)
    if (ways.length > 1) {
      const next = doc.createElement('button')
      next.type = 'button'
      next.className = 'dq-live-next'
      next.setAttribute('aria-label', 'Another form of the result')
      const other = ways[(at + 1) % ways.length]
      next.innerHTML = '<kbd>↓</kbd><span></span>'
      next.lastChild.textContent = NAME[other.op] || (other.rel === '~' ? NAME.decimal : 'Another form')
      el.append(next)
    }
    if (uses.length) {
      const with_ = doc.createElement('span')
      with_.className = 'dq-live-with'
      with_.append(Object.assign(doc.createElement('span'), { textContent: 'with' }))
      uses.slice(0, 3).forEach((tex) => with_.append(pic(tex, 'dq-live-from')))
      if (uses.length > 3) with_.append(` +${uses.length - 3}`)
      el.append(with_)
    }
    place()
  }
  // Behind the formula when the rest of its line is free and it fits there, else under the line. It takes no room of its
  // own: nothing in the text moves.
  function place() {
    if (!now?.el) return
    const { field, host, el } = now
    if (!field.isConnected) return hide()
    const f = field.getBoundingClientRect()
    const h = host.getBoundingClientRect()
    let free = true
    for (let n = field.closest('.math-editor-wrapper')?.nextSibling; n && free; n = n.nextSibling) {
      if (n.nodeType === 3) free = !/[^\s\u00a0\u200b]/.test(n.data)
      else if (n.nodeName === 'BR' || /^(DIV|P)$/.test(n.nodeName)) break
      else free = false
    }
    el.classList.remove('under')
    const w = el.offsetWidth
    const under = !free || f.right - h.left + w + 34 > h.width
    el.classList.toggle('under', under)
    const x = under ? Math.max(0, Math.min(f.left - h.left - 6, h.width - el.offsetWidth - 4)) : f.right - h.left + 2
    let y = under ? f.bottom - h.top + 6 : f.top - h.top + (f.height - el.offsetHeight) / 2
    // on the formula's own baseline: the result looks as it will look when it is written
    const pic = el.querySelector('.dq-live-tex')
    const line = under || !pic?.style.height ? null : baseline(field)
    if (line !== null) {
      const deep = -parseFloat(pic.style.verticalAlign || 0) * parseFloat(getComputedStyle(pic).fontSize)
      y += line - (h.top + y + pic.getBoundingClientRect().bottom - el.getBoundingClientRect().top - deep)
    }
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    el.classList.add('on')
  }
  const turnTo = (by) => {
    now.at = (now.at + by + now.ways.length) % now.ways.length
    draw()
  }

  function take() {
    const { field, q, ways, at } = now
    const box = typedBox(field)
    const img = imgOf(field)
    const way = ways[at]
    hide()
    if (img) took.set(img, [...(took.get(img) || []), way.tex])
    // what was typed so far is a step of its own for undo (public/edithistory.js): the End key ends one, and the cursor is there
    const keys = field.querySelector('textarea')
    keys?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', code: 'End', keyCode: 35, which: 35, bubbles: true, cancelable: true }))
    // the way the package's own LaTeX field is typed in: the formula, its picture and its history follow
    const set = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set
    set.call(box, withResult(q, way))
    box.dispatchEvent(new win.Event('input', { bubbles: true }))
    if (keys && doc.activeElement !== keys) keys.focus({ preventScroll: true })
  }

  // ---- a formula closed: its address says what was taken into it
  function stamp({ img, editor }) {
    if (!img?.isConnected || !editor?.isConnected || img.classList.contains('active')) return
    const was = img.getAttribute('src') || ''
    const next = markTook(was, img.getAttribute('alt') || '', took.get(img) || [])
    if (next === was || !isFormula(img)) return
    img.setAttribute('src', next)
    changed(editor)
  }

  doc.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
    if (e.key === 'Tab' && frame) {
      // typed a moment ago and not looked at yet
      win.cancelAnimationFrame(frame)
      check()
    }
    if (!now || now.note || !now.field.contains(e.target)) return
    if (e.key === 'Tab' && !now.ways.length && !now.done) waitTab()
    else if (!now.el) return
    else if (e.key === 'Tab') take()
    else if (now.ways.length > 1 && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) turnTo(e.key === 'ArrowDown' ? 1 : -1)
    else return
    e.preventDefault()
    e.stopImmediatePropagation()
  }, true)
  for (const type of ['input', 'keyup', 'click', 'focusin', 'focusout']) doc.addEventListener(type, later, true)
  win.addEventListener('resize', later)
  // a press on it leaves the cursor in the formula
  doc.addEventListener('pointerdown', (e) => e.target.closest?.('.dq-live') && (e.preventDefault(), e.stopImmediatePropagation()), true)
  doc.addEventListener('mousedown', (e) => e.target.closest?.('.dq-live') && (e.preventDefault(), e.stopImmediatePropagation()), true)
  doc.addEventListener('click', (e) => {
    const b = now?.el && e.target.closest?.('.dq-live button')
    if (!b) return
    e.preventDefault()
    e.stopImmediatePropagation()
    b.matches('.dq-live-next') ? turnTo(1) : take()
  }, true)
  // before the answer is taken for saving
  return { flush: () => seen && !seen.field.isConnected && (stamp(seen), (seen = null)), hide }
}
