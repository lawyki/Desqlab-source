// Slides in Assembly (rules: slides.js): the paste window, the open deck, presenting and the PDFs. A deck is the pasted
// LaTeX and a look (task.deck). Its compiled pages are remembered in this browser; an edit compiles that slide only.
// The page lends init({ store, current, change, newDoc, title, setTitle, toast, blocked }).
import * as S from './slides.js'
import { hold as holdFull } from './fullview.js'
import { OVERLEAF_URL, overleafFields, isZip, projectOf, readZip, MAX_ZIP } from './overleaf.js'
import { still } from './motion.js'

const COMMIT_DELAY = 400 // ms after the last key before a slide's new text is taken
const LOOK_KEY = 'desq-slides-look'
const MADE = 'v1' // raised when the same LaTeX would be drawn differently
const LOOK_NAMES = [['paper', 'Paper'], ['night', 'Night'], ['own', 'As pasted']]

let deps = null
const $ = (sel, root = document) => root.querySelector(sel)
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)]
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const calm = still
const PREV = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m10 3-5 5 5 5"/></svg>'
const NEXT = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>'
export const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="11.500" rx="2"/><path d="M7 9h6M7 12.200h9M12 16.500V20M9 20h6"/></svg>'

// ---------------------------------------------------------------- what was compiled, remembered
// made: { ratio, notes, slides: [{ pages: [svg text or data: address], urls, error }], pdf (only of a whole compile) }
const near = new Map() // key -> made, the last few
function keyOf(tex, look) {
  const s = `${MADE} ${look} ${tex}`
  let a = 0xdeadbeef
  let b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  return `${s.length.toString(36)}-${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}
const SHELF = 'desq-slides'
const shelfUrl = (key) => new URL(`slides-made/${key}`, document.baseURI).href
async function shelved(key) {
  try {
    const r = await (await caches.open(SHELF)).match(shelfUrl(key))
    return r ? await r.json() : null
  } catch {
    return null // no such storage here (a private window): it is compiled again
  }
}
async function shelve(key, made) {
  try {
    const c = await caches.open(SHELF)
    const keys = await c.keys()
    for (const k of keys.slice(0, Math.max(0, keys.length - 15))) await c.delete(k)
    const slides = made.slides.map(({ pages, error }) => ({ pages, error }))
    await c.put(shelfUrl(key), new Response(JSON.stringify({ ratio: made.ratio, notes: made.notes, slides })))
  } catch {}
}
// signing out leaves none of it on the computer
export async function forget() {
  near.clear()
  await globalThis.caches?.delete(SHELF).catch(() => {})
}
function keep(key, made) {
  near.delete(key)
  near.set(key, made)
  if (near.size <= 6) return
  const [old, gone] = near.entries().next().value
  near.delete(old)
  // a slide that a kept deck still shows keeps its pictures
  const used = new Set([...near.values(), ui.made].filter(Boolean).flatMap((m) => m.slides))
  for (const s of gone.slides) if (!used.has(s)) for (const u of s.urls || []) if (u.startsWith('blob:')) URL.revokeObjectURL(u)
}
function urlsOf(slide) {
  return (slide.urls ||= slide.pages.map((p) => (p.startsWith('data:') ? p : URL.createObjectURL(new Blob([p], { type: 'image/svg+xml' })))))
}
const takeSlides = (r) => r.slides.map((s) => ({ pages: r.pages.slice(s.from - 1, s.to), error: s.error }))

// ---------------------------------------------------------------- the open deck
const ui = { id: null, deck: null, parsed: null, slide: 0, step: 0, made: null, madeFor: '', dirty: new Set(), whole: false, busy: false, fail: '', timer: 0, menu: false, held: false, run: 0 }
const count = () => ui.parsed.slides.length
const madeSlide = (i = ui.slide) => ui.made?.slides[i] || null
const steps = (i = ui.slide) => Math.max(1, madeSlide(i)?.pages.length || 1)
export const isOpen = () => Boolean(ui.id)
export const slides = () => (ui.parsed ? count() : 0)

export function open(task) {
  Object.assign(ui, { id: task.id, deck: { ...task.deck }, parsed: S.deckOf(task.deck.tex), slide: 0, step: 0, made: null, madeFor: '', whole: true, fail: '', menu: false, held: false })
  ui.run++
  ui.dirty.clear()
  $('#deck').classList.remove('hidden')
  document.body.classList.add('deck-open')
  draw()
  refresh()
}
export function close() {
  if (!ui.id) return
  clearTimeout(ui.timer)
  end()
  ui.run++
  ui.id = null
  ui.made = null
  document.body.classList.remove('deck-open')
  $('#deck').classList.add('hidden')
  if (rail) $('#results').append(rail)
  $('#deck').replaceChildren()
  $('#deck-rail').replaceChildren()
}

// Compiles what the page shows until it is what the deck says: one slide after an edit, everything after a new look
// or a new paste. One request at a time; an edit made meanwhile goes round once more.
async function refresh() {
  if (ui.busy) return
  const run = ui.run
  const same = () => run === ui.run
  let one = null
  ui.busy = true
  ui.fail = ''
  paint()
  try {
    while (same() && (ui.whole || ui.dirty.size)) {
      const { tex, look } = ui.deck
      const key = keyOf(tex, look)
      const known = near.get(key) || (ui.whole ? await shelved(key) : null)
      if (!same()) break
      if (known) {
        if (!near.has(key)) keep(key, known)
        if (ui.deck.tex !== tex || ui.deck.look !== look) continue
        take(known, key)
        continue
      }
      if (ui.whole || !ui.made) {
        const r = await ask({ tex, look })
        if (!same()) break
        const made = { ratio: r.ratio, notes: r.notes || [], slides: takeSlides(r), pdf: r.pdf }
        keep(key, made)
        shelve(key, made)
        // the look or the paste changed while it was made: it stays for later, and the new one is next
        if (ui.deck.look !== look || made.slides.length !== count()) continue
        take(made, key, ui.deck.tex === tex)
      } else {
        const i = (one = ui.dirty.values().next().value)
        ui.dirty.delete(i)
        const r = await ask({ tex, look, only: i })
        one = null
        if (!same()) break
        if (ui.whole) continue
        ui.made = { ...ui.made, pdf: null, slides: ui.made.slides.map((s, k) => (k === i ? takeSlides(r)[0] : s)) }
        if (ui.slide === i) ui.step = Math.min(ui.step, steps() - 1)
        if (!ui.dirty.size && ui.deck.tex === tex) {
          ui.madeFor = key
          keep(key, ui.made)
          shelve(key, ui.made)
        }
        paint()
      }
    }
  } catch (e) {
    if (same()) {
      ui.fail = e?.message || String(e)
      if (one != null) ui.dirty.add(one) // it is asked for again with the next edit
    }
  }
  ui.busy = false
  if (same()) paint()
  else if (ui.id) refresh() // another deck was opened meanwhile
}
function take(made, key, exact = true) {
  ui.made = made
  ui.madeFor = key
  ui.whole = false
  if (exact) ui.dirty.clear()
  ui.step = Math.min(ui.step, steps() - 1)
  paint()
}
async function ask(body) {
  const r = await deps.store().slides(body)
  if (!r.ok) throw new Error(r.error || 'The slides did not compile.')
  return r
}

// a slide's new text, once the typing pauses (and before anything leaves the page: flush)
function commit() {
  clearTimeout(ui.timer)
  ui.timer = 0
  const box = $('#dk-tex')
  if (!ui.id || !box) return
  const i = ui.slide
  const now = ui.parsed.slides[i]
  if (box.value === now.tex) return hold(false)
  const text = box.value.trim()
  const tex = S.replaceSlide(ui.deck.tex, i, text)
  const next = S.deckOf(tex)
  // while a \begin{frame} is half written there is no slide to put in its place: the text waits in the box
  if (next.slides.length < count() || tex.length > S.MAX_DECK) return hold(true)
  hold(false)
  const more = next.slides.length !== count()
  ui.deck = { ...ui.deck, tex }
  ui.parsed = next
  deps.change(ui.deck)
  if (more || /\\(?:tableofcontents|label|ref|eqref|title|section)(?![A-Za-z])/.test(text + now.raw)) ui.whole = true
  else ui.dirty.add(i)
  if (more) drawRail()
  refresh()
}
export const flush = () => ui.id && ui.timer && commit()
function hold(on) {
  ui.held = on
  const el = $('#dk-held')
  if (el) el.hidden = !on
}

// a new look, or a new paste in place of the old one
function change(deck, { keepPlace = true } = {}) {
  ui.deck = deck
  ui.parsed = S.deckOf(deck.tex)
  ui.whole = true
  ui.run++ // a compile under way is for the deck before this one
  if (!keepPlace) ui.slide = ui.step = 0
  ui.slide = Math.min(ui.slide, count() - 1)
  deps.change(deck)
}

// ---------------------------------------------------------------- drawing
function draw() {
  if (rail) $('#results').append(rail) // out of the way before the page is drawn anew
  $('#deck').innerHTML = `<div class="dk-stage" id="dk-stage"><img id="dk-img" alt="" draggable="false" hidden><p class="dk-say" id="dk-say" role="status"></p></div>
    <div class="dk-nav"><button type="button" class="ibtn" data-dk-move="-1" aria-label="Slide before">${PREV}</button><span class="dk-steps" id="dk-steps"></span><button type="button" class="ibtn" data-dk-move="1" aria-label="Next slide">${NEXT}</button></div>
    <div class="dk-notes" id="dk-notes" aria-live="polite"></div>
    <section class="dk-code" aria-labelledby="dk-code-h"><div class="dk-code-h"><h2 id="dk-code-h">LaTeX of this slide</h2><span class="muted small" id="dk-held" hidden>A slide starts with <code>\\begin{frame}</code></span></div>
      <div class="dk-edit" translate="no"><pre id="dk-back" aria-hidden="true"></pre><textarea id="dk-tex" spellcheck="false" autocapitalize="off" autocomplete="off" aria-labelledby="dk-code-h"></textarea></div></section>`
  place()
  drawRail()
  drawCode()
}
// wide: the slides stand in the column beside the page; narrow: under the open slide
let rail = null
function place() {
  rail ||= $('#deck-rail')
  const to = deps.phone() ? $('#deck') : $('#results')
  if (rail.parentElement !== to) to.append(rail)
}
function drawRail() {
  const mini = '<span class="lk-p" aria-hidden="true"><i class="h"></i><i></i><i></i></span>'
  $('#deck-rail').innerHTML = `<div class="dr-head"><h2>Slides</h2><span class="pdf-wrap"><button type="button" class="btn small" id="dk-pdf" aria-expanded="false" aria-controls="dk-menu">PDF</button>
      <span class="pdf-menu" id="dk-menu" hidden><button type="button" data-dk-pdf="show"><b>To show</b><span id="dk-n-show">Opens step by step</span></button><button type="button" data-dk-pdf="hand"><b>To hand out</b><span id="dk-n-hand">One page for each slide</span></button><button type="button" data-dk-pdf="overleaf"><b>Open in Overleaf</b><span>The LaTeX, ready to go on there</span></button></span></span>
      <button type="button" class="btn small primary" id="dk-present">Present</button></div>
    <div class="lk" role="radiogroup" aria-label="Look">${LOOK_NAMES.map(([id, n]) => `<button type="button" role="radio" data-dk-look="${id}">${mini}<span>${n}</span></button>`).join('')}</div>
    <div class="th" id="dk-th">${ui.parsed.slides.map((s, i) => `<button type="button" data-dk-slide="${i}"><span class="th-p"><img alt="" draggable="false" loading="lazy"></span><span class="th-n"><b>${i + 1}</b> <span translate="no"></span></span></button>`).join('')}</div>
    <p class="muted small dk-left" id="dk-left"></p>
    <button type="button" class="btn" id="dk-again">Paste a new version</button>`
}
const setSrc = (img, url) => {
  if (url && img.getAttribute('src') !== url) img.src = url
  img.hidden = !url
}
// what stands in the pictures and beside them, from the state; nothing is built again
function paint() {
  const stage = $('#dk-stage')
  if (!stage || !ui.id) return
  const m = madeSlide()
  const urls = m ? urlsOf(m) : []
  const titles = ui.parsed.slides
  const img = $('#dk-img')
  setSrc(img, urls[Math.min(ui.step, urls.length - 1)])
  img.alt = titles[ui.slide].title || ''
  const ratio = ui.made?.ratio || 16 / 9
  for (const el of [$('#deck'), $('#deck-rail')]) {
    el.dataset.look = ui.deck.look
    el.style.setProperty('--ratio', ratio)
    el.classList.toggle('making', ui.busy && (ui.whole || !ui.made))
  }
  $('#dk-say').innerHTML = ui.fail && !m ? `<span>${esc(ui.fail)}</span><button type="button" class="btn small" data-dk-retry>Try again</button>` : ui.busy && !m ? 'Making your slides…' : ''
  const n = steps()
  $('#dk-steps').innerHTML = `<b>${ui.slide + 1}</b><span class="muted"> / ${count()}</span>${n > 1 && n <= 12 ? `<span class="dots">${Array.from({ length: n }, (_, i) => `<button type="button" data-dk-step="${i}" aria-label="Step ${i + 1} of ${n}"><i class="${i <= ui.step ? 'on' : ''}"></i></button>`).join('')}</span>` : ''}`
  $('[data-dk-move="-1"]').disabled = !ui.slide && !ui.step
  $('[data-dk-move="1"]').disabled = ui.slide === count() - 1 && ui.step >= n - 1
  paintNotes()
  for (const b of $$('[data-dk-look]')) b.setAttribute('aria-checked', String(b.dataset.dkLook === ui.deck.look))
  for (const b of $$('[data-dk-slide]')) {
    const i = Number(b.dataset.dkSlide)
    const s = titles[i]
    b.setAttribute('aria-current', String(i === ui.slide))
    const pages = ui.made?.slides[i] ? urlsOf(ui.made.slides[i]) : []
    setSrc($('img', b), pages.at(-1))
    const name = $('.th-n span', b)
    const text = s?.title || ''
    if (name.textContent !== text) name.textContent = text
    b.classList.toggle('odd', Boolean(ui.made?.slides[i]?.error))
  }
  const pages = ui.made ? ui.made.slides.reduce((a, s) => a + s.pages.length, 0) : 0
  $('#dk-n-show').textContent = pages ? `Opens step by step · ${plural(pages, 'page', 'pages')}` : 'Opens step by step'
  $('#dk-n-hand').textContent = `One page for each slide · ${plural(count(), 'page', 'pages')}`
  $('#dk-present').disabled = !ui.made
  const left = ui.made?.notes || []
  $('#dk-left').innerHTML = left.length ? `<span>Desq left out what it does not have:</span> <code>${left.map(esc).join(' ')}</code>` : ''
}
const FIX = { added: 'was missing on this slide. Desq added it.', removed: 'was one too many on this slide. Desq took it away.', escaped: 'needs a backslash in front of it. Desq added it.' }
function paintNotes() {
  const s = ui.parsed.slides[ui.slide]
  const rows = []
  const seen = new Set()
  for (const f of s.fixes) {
    const id = f.how + f.what
    if (seen.has(id)) continue
    seen.add(id)
    rows.push([f.what, FIX[f.how]])
  }
  const e = madeSlide()?.error
  if (ui.fail && madeSlide()) rows.unshift(['', esc(ui.fail)])
  if (e?.refused) rows.push(['', 'Desq does not run LaTeX that reads or writes files or makes commands out of text. The slide shows only its title.'])
  else if (e?.token?.startsWith('\\')) rows.push([e.token, 'is not a command Desq knows. The slide is made without it.'])
  else if (e?.empty) rows.push(['', 'LaTeX could not make this slide. It shows only its title until its LaTeX is put right.'])
  else if (e) rows.push([e.message, 'LaTeX had trouble with this slide. Look at it before you show it.'])
  const html = rows.slice(0, 3).map(([what, text]) => `<p class="dk-note">${what ? `<mark translate="no">${esc(what)}</mark>` : ''}<span>${text}</span></p>`).join('')
  const box = $('#dk-notes')
  if (box.dataset.sig !== html) {
    box.dataset.sig = html
    box.innerHTML = html
  }
}
// the slide's LaTeX: the lines Desq mended are lit, and what it added is marked
function drawCode() {
  const s = ui.parsed.slides[ui.slide]
  $('#dk-tex').value = s.tex
  hold(false)
  drawBack(s.tex, s.fixes)
}
function drawBack(tex, fixes = []) {
  const marks = fixes.filter((f) => f.how !== 'removed')
  let at = 0
  $('#dk-back').innerHTML = tex
    .split('\n')
    .map((l) => {
      const from = at
      at += l.length + 1
      const here = marks.filter((f) => f.at >= from && f.at <= from + l.length)
      let out = ''
      let last = 0
      for (const f of here) {
        const a = f.at - from
        out += esc(l.slice(last, a)) + `<mark>${esc(l.slice(a, a + f.len))}</mark>`
        last = a + f.len
      }
      return `<span class="${here.length ? 'hit' : ''}">${out + esc(l.slice(last)) || ' '}</span>`
    })
    .join('')
}

function goTo(i, step = 0) {
  if (i === ui.slide) ui.step = Math.max(0, Math.min(step, steps() - 1))
  else {
    flush()
    ui.slide = Math.max(0, Math.min(i, count() - 1))
    ui.step = Math.max(0, Math.min(step, steps() - 1))
    drawCode()
  }
  paint()
}
function move(d) {
  const at = ui.step + d
  if (at >= 0 && at < steps()) goTo(ui.slide, at)
  else if (d > 0 && ui.slide < count() - 1) goTo(ui.slide + 1, 0)
  else if (d < 0 && ui.slide > 0) goTo(ui.slide - 1, Infinity)
}

// ---------------------------------------------------------------- the PDFs
const fileName = (ext) => `${(deps.title() || 'Slides').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Slides'}.${ext}`
function download(b64, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'application/pdf' }))
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
let making = false
export async function pdf(kind = 'show') {
  if (!ui.id || making) return
  flush()
  const { tex, look } = ui.deck
  if (kind === 'overleaf') return overleaf()
  const btn = $('#dk-pdf')
  making = true
  btn.classList.add('busy')
  btn.setAttribute('aria-busy', 'true')
  try {
    const have = kind === 'show' ? near.get(keyOf(tex, look))?.pdf : null
    const data = have || (await ask({ tex, look, handout: kind === 'hand', pages: false })).pdf
    download(data, fileName('pdf'))
  } catch (e) {
    deps.toast('Could not make the PDF: ' + (e?.message || e))
  } finally {
    making = false
    btn.classList.remove('busy')
    btn.removeAttribute('aria-busy')
  }
}
function overleaf() {
  const form = document.createElement('form')
  Object.assign(form, { method: 'post', action: OVERLEAF_URL, target: '_blank', rel: 'noopener', className: 'hidden' })
  for (const [name, value] of Object.entries(overleafFields(S.documentOf(ui.deck.tex, { look: ui.deck.look }).tex, [], deps.title() || 'Slides'))) {
    const f = document.createElement('input')
    Object.assign(f, { type: 'hidden', name, value })
    form.append(f)
  }
  document.body.append(form)
  form.submit()
  form.remove()
}
function menu(on) {
  const m = $('#dk-menu')
  if (!m || m.hidden === !on) return
  m.hidden = !on
  $('#dk-pdf').setAttribute('aria-expanded', String(on))
}

// ---------------------------------------------------------------- presenting
let show = null
let idle = 0
let lock = null
let release = null
const presenting = () => Boolean(show && !show.hidden)
function buildShow() {
  show = document.createElement('div')
  show.className = 'show'
  show.hidden = true
  show.tabIndex = -1
  show.setAttribute('role', 'dialog')
  show.setAttribute('aria-modal', 'true')
  show.setAttribute('aria-label', 'Presenting')
  show.innerHTML = `<img alt="" draggable="false"><div class="show-bar"><button type="button" data-s="-1" aria-label="Back">${PREV}</button><span id="show-n"></span><button type="button" data-s="1" aria-label="Next">${NEXT}</button><button type="button" data-s="x">End</button></div>`
  show.addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]')
    if (b?.dataset.s === 'x') return end()
    turn(b ? Number(b.dataset.s) : e.clientX < innerWidth * 0.3 ? -1 : 1)
  })
  for (const type of ['pointermove', 'pointerdown']) show.addEventListener(type, awake)
  // a finger turns the slides by a swipe as well; a tap goes on, or back at the left
  let from = null
  show.addEventListener('pointerdown', (e) => (from = e.pointerType === 'touch' && e.isPrimary ? { x: e.clientX, y: e.clientY } : null))
  show.addEventListener('pointerup', (e) => {
    const dx = from ? e.clientX - from.x : 0
    if (Math.abs(dx) > 40 && Math.abs(dx) > 1.5 * Math.abs(e.clientY - from.y)) turn(dx < 0 ? 1 : -1)
    from = null
  })
  document.body.append(show)
}
function frame() {
  const img = $('img', show)
  setSrc(img, urlsOf(madeSlide())[ui.step])
  img.alt = ui.parsed.slides[ui.slide].title || ''
  $('#show-n').textContent = `${ui.slide + 1} / ${count()}`
  show.style.setProperty('--ratio', ui.made.ratio)
}
function awake() {
  show.classList.add('awake')
  clearTimeout(idle)
  idle = setTimeout(() => show.classList.remove('awake'), 1800)
}
function turn(d) {
  move(d)
  frame()
}
export function present() {
  if (!ui.id || !ui.made || presenting()) return
  flush()
  if (!show) buildShow()
  ui.step = 0
  // every page is decoded before it is asked for
  for (const s of ui.made.slides) for (const u of urlsOf(s)) new Image().src = u
  show.hidden = false
  frame()
  awake()
  release = holdFull(show, { native: true, close: end })
  navigator.wakeLock?.request('screen').then((l) => (presenting() ? (lock = l) : l.release()), () => {})
  show.focus({ preventScroll: true })
}
function end() {
  if (!presenting()) return
  show.hidden = true
  clearTimeout(idle)
  lock?.release().catch(() => {})
  lock = null
  release?.()
  release = null
  paint()
  $('#dk-present')?.focus({ preventScroll: true })
}

// ---------------------------------------------------------------- pasting
let win = null
const paste = { found: null, replace: false, timer: 0, from: null, busy: false }
const pasting = () => Boolean(win && !win.classList.contains('hidden'))
export const windowOpen = () => pasting() || presenting()
function buildPaste() {
  win = document.createElement('div')
  win.className = 'modal hidden'
  win.id = 'slides-paste'
  win.setAttribute('role', 'dialog')
  win.setAttribute('aria-modal', 'true')
  win.setAttribute('aria-labelledby', 'ps-h')
  win.innerHTML = `<div class="modal-card ps">
    <div class="ps-head"><h2 id="ps-h">Paste your slides</h2><button type="button" class="ibtn" id="ps-x" aria-label="Close"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></div>
    <p class="muted ps-sub">The LaTeX that Copilot, ChatGPT or Claude wrote for you. All of it, as it came.</p>
    <textarea class="ps-in" id="ps-in" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="LaTeX of the slides" placeholder="\\documentclass{beamer} …" translate="no"></textarea>
    <div class="ps-found" id="ps-found"><div><div class="ps-row" role="status"><span class="ps-mini" id="ps-mini" aria-hidden="true"></span><span><b id="ps-n" translate="no"></b><span class="muted small" id="ps-t"></span></span></div></div></div>
    <div class="ps-foot"><button type="button" class="btn ghost" id="ps-file">Open a file</button><input type="file" id="ps-pick" accept=".tex,.ltx,.txt,.zip,application/zip,text/x-tex,application/x-tex,text/plain" hidden><span class="grow"></span><button type="button" class="btn primary lg" id="ps-go" disabled>Make slides</button></div>
  </div>`
  const box = $('#ps-in', win)
  box.addEventListener('input', () => {
    clearTimeout(paste.timer)
    paste.timer = setTimeout(look, 120)
  })
  $('#ps-x', win).onclick = shut
  $('#ps-go', win).onclick = make
  $('#ps-file', win).onclick = () => $('#ps-pick', win).click()
  $('#ps-pick', win).onchange = (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (f) readFile(f)
  }
  win.addEventListener('mousedown', (e) => e.target === win && shut())
  win.addEventListener('dragover', (e) => e.preventDefault())
  win.addEventListener('drop', (e) => {
    if (!e.dataTransfer.files[0]) return
    e.preventDefault()
    readFile(e.dataTransfer.files[0])
  })
  win.addEventListener('keydown', (e) => {
    e.stopPropagation() // the app's own shortcuts wait
    if (e.key === 'Escape') shut()
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) make()
  })
  document.body.append(win)
}
// replace: the open deck gets what is pasted; its versions keep what it was
export function openPaste({ replace = false } = {}) {
  if (!win) buildPaste()
  Object.assign(paste, { replace, from: document.activeElement, found: null, busy: false })
  $('#ps-in', win).value = ''
  look()
  win.classList.remove('hidden')
  $('#ps-in', win).focus({ preventScroll: true })
}
function shut() {
  if (paste.busy) return
  clearTimeout(paste.timer)
  win.classList.add('hidden')
  const back = paste.from?.isConnected ? paste.from : $('[data-asm-slides]')
  back?.focus?.({ preventScroll: true })
}
function say(name, text, slides = 0) {
  $('#ps-found', win).classList.toggle('on', Boolean(text))
  if (!text) return
  $('#ps-n', win).textContent = name
  $('#ps-t', win).textContent = text
  $('#ps-mini', win).innerHTML = '<i></i>'.repeat(Math.min(slides, 12))
}
function look() {
  clearTimeout(paste.timer)
  const text = $('#ps-in', win).value
  const p = text.trim() ? S.readPaste(text) : null
  paste.found = p?.slides && !p.long ? p : null
  $('#ps-go', win).disabled = !paste.found
  if (!p) say()
  else if (p.long) say('', 'This is too long for one set of slides. Paste it in two parts.')
  else if (!p.slides) say('', 'No slides in this yet. In LaTeX a slide starts with \\begin{frame}.')
  else say(p.title || 'Slides', plural(p.slides, 'slide', 'slides'), p.slides)
}
async function readFile(f) {
  try {
    if (f.size > MAX_ZIP) throw new Error('This file is too large.')
    const bytes = new Uint8Array(await f.arrayBuffer())
    $('#ps-in', win).value = projectOf(isZip(bytes) ? await readZip(bytes) : [{ name: 'main.tex', bytes }]).tex
    look()
    $('#ps-go', win).focus()
  } catch (e) {
    paste.found = null
    $('#ps-go', win).disabled = true
    say(f.name, String(e?.message || e))
  }
}
function lastLook() {
  try {
    const v = localStorage.getItem(LOOK_KEY)
    return S.LOOKS.includes(v) ? v : 'paper'
  } catch {
    return 'paper'
  }
}
async function make() {
  look()
  const p = paste.found
  if (!p || paste.busy) return
  if (paste.replace && ui.id) {
    const before = { deck: ui.deck, title: deps.title() }
    const put = (deck, title) => {
      change(deck, { keepPlace: false })
      deps.setTitle(title)
      draw()
      refresh()
    }
    const id = ui.id
    // the document is called what its slides are called, unless somebody gave it a name of its own
    put({ ...ui.deck, tex: p.tex }, before.title === ui.parsed.title && p.title ? p.title : before.title)
    shut()
    deps.toast('The new version is in place.', () => ui.id === id && put(before.deck, before.title))
    return
  }
  paste.busy = true
  $('#ps-go', win).disabled = true
  const made = await deps.newDoc({ title: (p.title || 'Untitled slides').slice(0, 200), deck: { tex: p.tex, look: lastLook() } })
  paste.busy = false
  if (made) shut()
  else look()
}

// ---------------------------------------------------------------- one listener for the page
export function init(d) {
  deps = d
  document.addEventListener('click', (e) => {
    if (!ui.id || presenting()) return
    const hit = (q) => e.target.closest?.(q)
    if (!hit('.pdf-wrap')) menu(false)
    let b
    if ((b = hit('[data-dk-move]'))) move(Number(b.dataset.dkMove))
    else if ((b = hit('[data-dk-step]'))) goTo(ui.slide, Number(b.dataset.dkStep))
    else if ((b = hit('[data-dk-slide]'))) {
      goTo(Number(b.dataset.dkSlide), Infinity)
      // on a phone the slides stand under the big one
      if (deps.phone()) $('.dk-stage').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' })
    } else if ((b = hit('[data-dk-look]'))) {
      const look = b.dataset.dkLook
      if (look === ui.deck.look) return
      flush()
      change({ ...ui.deck, look })
      try {
        localStorage.setItem(LOOK_KEY, look)
      } catch {}
      refresh()
      paint()
    } else if (hit('#dk-pdf')) menu($('#dk-menu').hidden)
    else if ((b = hit('[data-dk-pdf]'))) {
      menu(false)
      pdf(b.dataset.dkPdf)
    } else if (hit('#dk-present')) present()
    else if (hit('#dk-again')) openPaste({ replace: true })
    else if (hit('[data-dk-retry]')) refresh()
  })
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'dk-tex') return
    drawBack(e.target.value)
    clearTimeout(ui.timer)
    ui.timer = setTimeout(commit, COMMIT_DELAY)
  })
  addEventListener('resize', () => ui.id && place())
  document.addEventListener('keydown', (e) => {
    if (!ui.id || e.target.closest?.('.palette')) return // ⌘K open over the slides has its own keys
    const d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1 }[e.key]
    if (presenting()) {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      e.stopPropagation()
      const onButton = (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('.show-bar button')
      if (e.key === 'Escape') end()
      else if (d && !onButton) turn(d)
      else if (e.key === 'Home') goTo(0), frame()
      else if (e.key === 'End') goTo(count() - 1, Infinity), frame()
      if (e.key !== 'Tab' && !onButton) e.preventDefault()
      return
    }
    if (e.key === 'Escape' && $('#dk-menu') && !$('#dk-menu').hidden) {
      menu(false)
      return $('#dk-pdf').focus()
    }
    if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && !pasting() && !deps.blocked() && !e.target.closest?.('input, textarea, select, [contenteditable="true"], .modal, [role="radiogroup"]')) {
      e.preventDefault()
      move(d)
    }
  }, true)
}
