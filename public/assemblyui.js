// Assembly in the page (rules: public/assembly.js): the shelf of documents, the templates, the outline and the parts
// rail. A part is placed where the cursor is. The page lends init({ store, tasks, current, answerHtml, editor, … }).
import * as A from './assembly.js'
import { balance } from './balance.js'
import { nextSize } from './ribbon.js'
import * as Display from './display.js'
import * as Formulas from './formulas.js'
import { titleIn } from './titles.js'

let deps = null
const $ = (sel) => document.querySelector(sel)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const GLYPH = { math: '∂', physics: 'ħ', assembly: '¶' }
const SPACE = { math: 'Mathematics', physics: 'Physics', assembly: 'Assembly' }
const spaceOf = (subject) => (subject === 'Physics' ? 'physics' : subject === A.SUBJECT ? 'assembly' : 'math')

// ---------------------------------------------------------------- whole tasks, fetched once per change
const full = new Map() // id -> { updatedAt, task: Promise }
function getFull(id) {
  const row = deps.tasks().find((t) => t.id === id)
  const have = full.get(id)
  if (have && (!row || have.updatedAt === row.updatedAt)) return have.task
  const task = deps.store().get(id)
  full.set(id, { updatedAt: row?.updatedAt, task })
  task.catch(() => full.delete(id))
  return task
}
// a few at a time, so a long shelf does not ask for everything at once
async function pool(items, n, fn) {
  let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) await fn(items[i++]).catch(() => {})
  }))
}
const byNewest = (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')
const nameOf = (t) => titleIn(t, deps.lang())
const partsOf = (task) => A.answerParts({ ...task, title: nameOf(task) })
const docRows = () => deps.tasks().filter(A.isDoc).sort(byNewest)
const partRows = () => deps.tasks().filter((t) => !A.isDoc(t) && t.answered).sort(byNewest)
const scoreText = (r) => (r.lastScore != null ? `${r.lastScore} / ${r.maxPoints}` : 'not graded')

// ---------------------------------------------------------------- the home
// the lattice of the band: the dots of the page, some of them joined into the lines of a text block
const LINES = [[348, 36, 96, 1], [348, 60, 240], [348, 84, 240], [348, 108, 144], [396, 132, 144], [348, 156, 240], [348, 180, 168]]
const lattice = () => `<svg class="asm-lattice" width="648" height="216" viewBox="0 0 648 216" aria-hidden="true" focusable="false">
  <defs><pattern id="asm-dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.25"/></pattern>
  <linearGradient id="asm-fade" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.45" stop-color="#fff"/></linearGradient>
  <mask id="asm-mask"><rect width="648" height="216" fill="url(#asm-fade)"/></mask></defs>
  <g mask="url(#asm-mask)"><rect class="asm-dots" width="648" height="216" fill="url(#asm-dots)"/>
  ${LINES.map(([x, y, w, title], i) => `<path class="asm-join${title ? ' t' : ''}" style="--i:${i}" pathLength="1" d="M${x} ${y}h${w}"/>`).join('')}</g></svg>`

// a small picture of a document's first page, drawn from its real lines
function thumb(html) {
  const bars = []
  for (const l of A.linesOf(html)) {
    if (bars.length >= 12) break
    if (!(l.text || l.formulas || l.pictures)) continue
    const part = l.run.includes(Display.PART) || l.run.includes(Display.CAP)
    const w = l.run.includes(Display.HEAD) ? 56 : Math.max(18, Math.min(100, l.text.length * 1.6 + l.formulas * 22 + l.pictures * 40))
    bars.push(`<i class="${[l.run.includes(Display.HEAD) && 'h', part && 'p', l.run.includes(Display.MARK) && 'c'].filter(Boolean).join(' ')}" style="width:${Math.round(w)}%"></i>`)
  }
  return bars.join('')
}
const STATE = { empty: ['Empty', ''], draft: ['Draft', ''], typeset: ['PDF layout ready', 'ok'] }
// slides on the shelf: the same picture of a page, lying down
function deckCard(row) {
  return `<a class="asm-doc" href="#${esc(row.id)}" data-open-task="${esc(row.id)}">
    <span class="asm-thumb wide"><span class="sl-page${row.slidesLook === 'night' ? ' night' : ''}"><i class="h" style="width:46%"></i><i style="width:62%"></i><i style="width:54%"></i></span></span>
    <span class="asm-doc-text"><b>${esc(row.title || 'Untitled slides')}</b>
    <span class="muted small">${plural(row.slides, 'slide', 'slides')} · ${esc(deps.fmtDate(row.updatedAt))}</span></span></a>`
}
function docCard(row, task) {
  if (row.slides) return deckCard(row)
  const st = task ? A.stats(task.answerHtml) : null
  const [label, cls] = STATE[task ? A.stateOf(task) : row.answered ? 'draft' : 'empty']
  return `<a class="asm-doc" href="#${esc(row.id)}" data-open-task="${esc(row.id)}" data-doc="${esc(row.id)}">
    <span class="asm-thumb"><span class="asm-page${task ? '' : ' wait'}">${task ? thumb(task.answerHtml) : ''}</span></span>
    <span class="asm-doc-text"><b>${esc(row.title || 'Untitled document')}</b>
    <span class="muted small">${st ? esc(A.summaryLine(st)) + ' · ' : ''}${esc(deps.fmtDate(row.updatedAt))}</span>
    <span class="asm-state ${cls}"><i aria-hidden="true"></i>${label}</span></span></a>`
}
function partRow(r) {
  const sp = spaceOf(r.subject)
  return `<button type="button" class="asm-part" data-asm-from="${esc(r.id)}" title="Start a new document with this answer in it">
    <span class="asm-tile" aria-hidden="true">${GLYPH[sp]}</span>
    <span class="asm-part-text"><b>${esc(nameOf(r) || 'Untitled task')}</b><span class="muted small">${SPACE[sp]} · ${esc(scoreText(r))}</span></span>
    <span class="asm-part-go" aria-hidden="true">+</span></button>`
}

// alive(): whether this drawing is still the one on the page (the space or the view may have changed meanwhile)
export async function renderHome(host, alive) {
  const docs = docRows()
  const parts = partRows()
  host.innerHTML = `<div class="asm-home">
    <section class="asm-band lit lit-ink">${lattice()}
      <div class="asm-band-text"><p class="eyebrow">Assembly™ · documents</p><h1>Put your work together.</h1>
      <p class="lead">Build notes, reports and solution sheets from the answers and formulas you already have. Typeset them, then export a PDF.</p>
      <div class="row"><button type="button" class="btn primary lg" data-asm-new="blank">New document</button><button type="button" class="btn lg asm-import" data-asm-import>Import from Overleaf</button></div></div>
    </section>
    <div class="asm-cols">
      <div class="asm-main">
        <section aria-labelledby="asm-start"><h2 id="asm-start">Start from</h2>
          <div class="asm-templates">${A.TEMPLATES.map((t, i) => `<button type="button" class="asm-tpl" style="--i:${i}" data-asm-new="${t.id}"><b>${esc(t.title)}</b><span class="muted small">${esc(t.sub)}</span></button>`).join('')}<button type="button" class="asm-tpl" style="--i:${A.TEMPLATES.length}" data-asm-slides><b>Slides</b><span class="muted small">From LaTeX</span></button></div>
        </section>
        <section aria-labelledby="asm-shelf-h"><div class="asm-h"><h2 id="asm-shelf-h">Your documents</h2><span class="muted small">${docs.length ? `${docs.length} on the shelf` : ''}</span></div>
          ${docs.length ? `<div class="asm-shelf">${docs.map((d) => docCard(d, null)).join('')}</div>` : '<p class="asm-empty">No documents yet. Pick a template above, or start with a blank page.</p>'}
        </section>
      </div>
      <section class="asm-parts" aria-labelledby="asm-parts-h"><div class="asm-h"><h2 id="asm-parts-h">Parts ready to place</h2><span class="muted small">${parts.length ? plural(parts.length, 'answer', 'answers') : ''}</span></div>
        ${parts.length ? parts.slice(0, 5).map(partRow).join('') : '<p class="asm-empty">Answers you write in Mathematics and Physics show up here, ready to go into a document.</p>'}
        <p class="muted small asm-note">An answer or a formula becomes a part. A placed part stays linked to where it came from.</p>
      </section>
    </div></div>`
  balance(host)
  if (!host.dataset.asm) {
    host.dataset.asm = '1'
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-asm-new], [data-asm-from], [data-asm-import], [data-asm-slides]')
      if (!b || b.disabled) return
      if ('asmSlides' in b.dataset) return deps.pasteSlides()
      if ('asmImport' in b.dataset) return deps.importOverleaf()
      if (b.dataset.asmNew) newDoc(b.dataset.asmNew)
      else newDoc('blank', b.dataset.asmFrom)
    })
  }
  // the pages and the counts come once each document is here
  const progress = []
  await pool(docs.filter((d) => !d.slides).slice(0, 24), 4, async (row) => {
    const task = await getFull(row.id)
    if (!alive()) return
    const el = host.querySelector(`[data-doc="${CSS.escape(row.id)}"]`)
    if (el) el.outerHTML = docCard(row, task)
    const st = A.stats(task.answerHtml)
    if (st.sections && st.filled < st.sections) progress.push({ row, st })
  })
  if (alive()) renderSideProgress(progress)
}
// the sidebar: documents that are being assembled, with how far they are
function renderSideProgress(list) {
  const el = $('#doc-progress')
  if (!el) return
  const rows = list.sort((a, b) => byNewest(a.row, b.row)).slice(0, 3)
  el.classList.toggle('hidden', !rows.length)
  el.innerHTML = rows.length
    ? `<div class="eyebrow">In assembly</div>${rows.map(({ row, st }) => `<a class="dp-row" href="#${esc(row.id)}" data-open-task="${esc(row.id)}"><span class="dp-top"><span class="dp-title">${esc(row.title || 'Untitled document')}</span><span class="m">${st.filled} / ${st.sections}</span></span><span class="dp-bar"><i style="width:${Math.round((100 * st.filled) / st.sections)}%"></i></span></a>`).join('')}`
    : ''
}

// ---------------------------------------------------------------- a new document
let making = false
// template: an id of A.TEMPLATES; fromTask: a task whose answer goes in first; opts: { title, html, doc, deck } in place
// of the template's. Returns the new document's id or null.
export async function newDoc(template = 'blank', fromTask = null, opts = {}) {
  if (making) return null
  making = true
  deps.lockMain(true)
  try {
    await deps.flushSave()
    const tpl = A.templateOf(template)
    let html = opts.html ?? A.templateHtml(tpl.id)
    let doc = tpl.id === 'blank' && !opts.doc ? null : { ...(tpl.id === 'blank' ? {} : { template: tpl.id }), ...(opts.doc || {}) }
    if (fromTask) {
      for (const part of partsOf(await getFull(fromTask))) {
        const placed = A.placedHtml(part)
        if (!placed) continue
        html = html ? `${html}<br>${placed}<br>` : `${placed}<br>`
        doc = A.withPlaced(doc, part)
      }
    }
    const t = await deps.store().create({ title: opts.title || tpl.name, subject: A.SUBJECT, maxPoints: 1, ...(opts.deck ? { deck: opts.deck } : {}) })
    if (html || doc) {
      const text = A.linesOf(html).map((l) => l.text).filter(Boolean).join('\n')
      await deps.store().update(t.id, { answerHtml: html, answerText: text, ...(doc ? { doc } : {}) })
    }
    deps.driveChanged()
    await deps.loadTasks()
    deps.lockMain(false)
    await deps.openTask(t.id)
    const title = $('#title')
    if (!opts.title) {
      title.focus()
      title.select()
    }
    return t.id
  } catch (e) {
    deps.toast('Could not make the document: ' + (e?.message || e))
    return null
  } finally {
    making = false
    deps.lockMain(false)
  }
}

// ---------------------------------------------------------------- the open document
const ui = { tab: 'answers', query: '', timer: 0, range: null, now: -1, seen: null }
const editor = () => deps.editor()
const inEditor = (node) => Boolean(node && editor()?.contains(node))
const headings = () => [...(editor()?.querySelectorAll('.dq-heading') || [])]

export function openDoc(task) {
  if (task.deck) return closeDoc() // slides have their own view (public/slidesui.js)
  full.set(task.id, { updatedAt: task.updatedAt, task: Promise.resolve(task) })
  ui.range = null
  ui.now = -1
  ui.query = ''
  $('#doc-outline').classList.remove('hidden')
  $('#doc-progress')?.classList.add('hidden')
  renderOutline()
  renderRail()
}
export function closeDoc() {
  clearTimeout(ui.timer)
  $('#doc-outline')?.classList.add('hidden')
  $('#doc-src')?.classList.add('hidden')
}
// the body changed: the outline, the head's counts and the rail's "Placed" follow, once the typing pauses
export function changed() {
  clearTimeout(ui.timer)
  ui.timer = setTimeout(() => {
    if (!deps.current() || deps.current().deck) return
    renderOutline()
    deps.renderHead()
    markPlaced()
    renderExamStrip()
  }, 160)
}

function renderOutline() {
  const el = $('#doc-outline')
  const cur = deps.current()
  if (!el || !cur) return
  const secs = A.outline(deps.answerHtml()).filter((s) => s.index >= 0)
  const filled = secs.filter((s) => s.filled).length
  const sig = JSON.stringify([secs.map((s) => [s.title, s.filled, s.parts]), ui.now])
  if (el.dataset.sig === sig) return
  el.dataset.sig = sig
  if (!secs.length) {
    el.innerHTML = `<div class="eyebrow">Outline</div><p class="do-empty">No sections yet. Start a line with <kbd>#</kbd> and a space, or press Heading, to make one.</p>`
    return
  }
  el.innerHTML = `<div class="eyebrow">Outline</div>
    <ol class="do-list">${secs.map((s) => `<li><button type="button" data-h="${s.index}" class="${s.index === ui.now ? 'on' : ''}"${s.index === ui.now ? ' aria-current="true"' : ''}><i class="do-dot ${s.index === ui.now ? 'now' : s.filled ? 'done' : ''}" aria-hidden="true"></i><span class="do-title">${esc(s.title)}</span>${s.parts ? `<span class="m">${plural(s.parts, 'part', 'parts')}</span>` : ''}<span class="sr-only">${s.filled ? ', written' : ', empty'}</span></button></li>`).join('')}</ol>
    <div class="do-sum"><span class="do-sum-top"><b>Assembled</b><span class="m">${filled} / ${secs.length}</span></span>
    <span class="do-dots" aria-hidden="true">${secs.map((s) => `<i class="${s.index === ui.now ? 'now' : s.filled ? 'done' : ''}"></i>`).join('')}</span></div>`
}
// the section the cursor is in: the last heading at or above it
function sectionAt(node) {
  const list = headings()
  let now = -1
  list.forEach((h, i) => {
    if (h === node || h.contains(node) || h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) now = i
  })
  return now
}
function goToHeading(i) {
  const h = headings()[i]
  if (!h) return
  deps.showAnswer()
  h.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  const sel = getSelection()
  const r = document.createRange()
  r.selectNodeContents(h)
  r.collapse(false)
  editor().focus({ preventScroll: true })
  sel.removeAllRanges()
  sel.addRange(r)
}

// ---------------------------------------------------------------- the parts rail
const railRows = () => {
  const q = ui.query.trim().toLowerCase()
  return partRows().filter((r) => !q || `${r.title} ${nameOf(r)} ${r.source || ''} ${r.subject}`.toLowerCase().includes(q))
}
const formulaRows = () => {
  const fi = deps.lang() === 'fi'
  const out = []
  for (const sec of Formulas.orderedSections('math')) {
    for (const it of sec.items) {
      if (!Formulas.matchItem(it, sec, ui.query)) continue
      out.push({ name: (fi ? it.fi : it.en) || it.en || '', sec: (fi ? sec.fi : sec.en) || sec.en || '', tex: it.tex })
      if (out.length >= 40) return out
    }
  }
  return out
}
function renderRail() {
  const el = $('#doc-rail')
  if (!el || !deps.current()) return
  const tab = (id, label) => `<button type="button" role="tab" data-dr-tab="${id}" aria-selected="${ui.tab === id}" class="${ui.tab === id ? 'active' : ''}" tabindex="${ui.tab === id ? 0 : -1}">${label}</button>`
  el.innerHTML = `<div class="dr-head"><h2>Parts</h2><button type="button" class="btn small primary" id="doc-export" title="Typeset this document and export it as a PDF">Export as PDF</button></div>
    <div id="dr-exam"></div>
    <div class="seg dr-tabs" role="tablist" aria-label="Kind of part">${tab('answers', 'Answers')}${tab('formulas', 'Formulas')}</div>
    <input type="search" class="search dr-filter" aria-label="Filter parts" placeholder="${ui.tab === 'answers' ? 'Filter answers' : 'Filter formulas'}" value="${esc(ui.query)}" enterkeyhint="search" />
    <p class="muted small dr-hint">Place puts a part where the cursor is. Pictures: paste or drop them into the page.</p>
    <div class="dr-list" id="dr-list" role="tabpanel"></div>`
  renderRailList()
  renderExamStrip()
}
// an exam paper: its tasks and points, and the exam set it makes (or made) in Exams
const isPaper = (cur) => Boolean(cur?.doc?.template === 'exam' || cur?.doc?.exam)
function renderExamStrip() {
  const el = $('#dr-exam')
  const cur = deps.current()
  if (!el || !cur) return
  if (!isPaper(cur)) return void (el.innerHTML = '')
  const tasks = A.examTasks(deps.answerHtml())
  const points = tasks.reduce((a, t) => a + t.maxPoints, 0)
  const set = cur.doc?.exam?.setId ? deps.examSet(cur.doc.exam.setId) : null
  const sig = JSON.stringify([tasks.length, points, set?.id || '', set?.exam?.startedAt || ''])
  if (el.dataset.sig === sig && el.innerHTML) return
  el.dataset.sig = sig
  el.innerHTML = `<div class="dr-exam"><span class="dr-exam-ic" aria-hidden="true"><svg class="ic" viewBox="0 0 16 16"><circle cx="8" cy="8.5" r="5"/><path d="M8 6v2.5l1.8 1.2M6.5 2h3"/></svg></span>
    <span class="dr-exam-text"><b>Exam paper</b><span class="muted small">${tasks.length ? `${plural(tasks.length, 'task', 'tasks')} · ${points} points` : 'Write a statement under each task heading'}</span></span>
    <span class="dr-exam-go">${set ? `<a class="btn small exam-go" href="#set=${esc(set.id)}" data-exam-open="${esc(set.id)}">Open the exam</a>` : ''}
    <button type="button" class="btn small ${set ? 'ghost' : 'exam-go'}" data-exam-make${tasks.length ? '' : ' disabled'} title="Make a timed exam set in Exams, one task per section">${set ? 'Make another' : 'Make exam set'}</button></span></div>`
}
// A preview shows whole rows only: as many as fit in PREVIEW_H, and at least the first. Formulas get their size
// after they are in the page, so it is worked out again whenever the lines change size.
const PREVIEW_H = 88
function clipPreview(lines) {
  const clip = lines.parentElement
  if (!clip || !lines.clientWidth) return
  // a formula wider than the card is made smaller as a whole, not left in a box of its old height
  for (const img of lines.querySelectorAll('img')) {
    if (img.naturalHeight && (img.naturalWidth / img.naturalHeight) * img.offsetHeight > lines.clientWidth + 1) img.style.height = 'auto'
  }
  const top = lines.getBoundingClientRect().top
  const range = document.createRange()
  range.selectNodeContents(lines)
  const boxes = [...range.getClientRects(), ...[...lines.querySelectorAll('img')].map((i) => i.getBoundingClientRect())]
  const cut = A.wholeRows(boxes.filter((b) => b.width && b.height).map((b) => [b.top - top, b.bottom - top]), PREVIEW_H)
  clip.style.maxHeight = cut.more ? `${cut.height}px` : 'none'
  clip.parentElement.classList.toggle('more', cut.more)
}
function renderRailList() {
  const list = $('#dr-list')
  if (!list) return
  ui.seen?.disconnect()
  ui.sized?.disconnect()
  ui.sized = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => entries.forEach((e) => clipPreview(e.target))) : null
  if (ui.tab === 'formulas') {
    const rows = formulaRows()
    list.innerHTML = rows.length
      ? rows.map((f) => `<article class="dr-card"><div class="dr-top"><span class="asm-tile" aria-hidden="true">∑</span><b>${esc(f.name)}</b></div>
        <div class="dr-prev"><img src="${esc(deps.formulaSrc(f.tex))}" alt="${esc(f.tex)}" loading="lazy" /></div>
        <div class="dr-foot"><span class="muted small">${esc(f.sec)}</span><button type="button" class="btn small dr-place" data-dr-formula="${esc(f.tex)}" data-name="${esc(f.name)}">Place</button></div></article>`).join('')
      : '<p class="asm-empty">No formula matches.</p>'
    return balance(list)
  }
  const rows = railRows()
  if (!rows.length) {
    list.innerHTML = `<p class="asm-empty">${ui.query.trim() ? 'No answer matches.' : 'Answers you write in Mathematics and Physics show up here.'}</p>`
    return
  }
  list.innerHTML = rows.slice(0, 40).map((r) => {
    const sp = spaceOf(r.subject)
    return `<article class="dr-card" data-task="${esc(r.id)}"><div class="dr-top"><span class="asm-tile" aria-hidden="true">${GLYPH[sp]}</span><b>${esc(nameOf(r) || 'Untitled task')}</b></div>
      <div class="dr-prev wait"></div>
      <div class="dr-foot"><span class="muted small">${SPACE[sp]} · ${esc(scoreText(r))}</span><a class="dr-open" href="#${esc(r.id)}" data-dr-open="${esc(r.id)}" title="Open this task">Open</a><button type="button" class="btn small dr-place" data-dr-place="${esc(r.id)}">Place</button></div></article>`
  }).join('')
  balance(list)
  markPlaced()
  // a card shows the start of its answer once it comes into view
  const show = async (card) => {
    const prev = card.querySelector('.dr-prev')
    try {
      const parts = partsOf(await getFull(card.dataset.task))
      const lines = parts.flatMap((p) => A.linesOf(p.html)).filter((l) => l.text || l.formulas || l.pictures).slice(0, 3)
      if (lines.length) {
        prev.innerHTML = `<div class="dr-clip"><div class="dr-lines">${deps.safeHtml(lines.map((l) => l.html).join('<br>'))}</div></div>`
        ui.sized?.observe(prev.querySelector('.dr-lines'))
      } else prev.innerHTML = '<span class="muted small">No answer</span>'
    } catch {
      prev.innerHTML = '<span class="muted small">Could not load</span>'
    }
    prev.classList.remove('wait')
  }
  if (typeof IntersectionObserver !== 'function') return void list.querySelectorAll('.dr-card').forEach(show)
  ui.seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue
      ui.seen.unobserve(e.target)
      show(e.target)
    }
  }, { root: null, rootMargin: '200px' })
  list.querySelectorAll('.dr-card').forEach((c) => ui.seen.observe(c))
}
// the cards whose answer stands in the document say so
function markPlaced() {
  const cur = deps.current()
  if (!cur) return
  const placed = new Set(A.placedNow(cur.doc, deps.answerHtml()).map((p) => p.taskId))
  document.querySelectorAll('#dr-list .dr-place[data-dr-place]').forEach((b) => {
    const on = placed.has(b.dataset.drPlace)
    b.classList.toggle('placed', on)
    b.textContent = on ? 'Placed' : 'Place'
    b.title = on ? 'In this document. Press to place it again where the cursor is.' : 'Put this answer where the cursor is'
  })
}

// ---------------------------------------------------------------- placing
// The cursor goes back to where it was, then to the end of its line, and the part follows. The editor hands it over like
// typed text, so it is saved and one Undo takes it out.
function insertLines(html) {
  const el = editor()
  if (!el) return false
  const sel = getSelection()
  el.focus({ preventScroll: true })
  if (ui.range && inEditor(ui.range.startContainer)) {
    sel.removeAllRanges()
    sel.addRange(ui.range)
    sel.collapseToEnd()
  } else {
    const r = document.createRange()
    r.selectNodeContents(el)
    r.collapse(false)
    sel.removeAllRanges()
    sel.addRange(r)
  }
  // placing is one step of its own for undo: what was typed just before is not taken back with it
  deps.history?.(el)?.solo()
  let lead = ''
  if (typeof sel.modify === 'function') {
    sel.modify('move', 'forward', 'lineboundary')
    sel.modify('extend', 'backward', 'lineboundary')
    const line = sel.getRangeAt(0)
    const holds = Display.stripMarks(sel.toString()).trim() || line.cloneContents().querySelector('img')
    sel.collapseToEnd()
    if (holds) lead = '<br>'
  } else lead = '<br>'
  const ok = document.execCommand('insertHTML', false, `${lead}${html}<br>`)
  const at = sel.focusNode?.nodeType === 1 ? sel.focusNode : sel.focusNode?.parentElement
  at?.scrollIntoView?.({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  return ok
}
// a formula that is open is closed first: its line is where the part goes
function whenTextReady(fn) {
  const open = document.activeElement?.closest?.('.math-editor, .math-editor-equation-field') || editor()?.querySelector('.math-editor-wrapper')
  if (!open) return fn()
  ;(document.activeElement || editor()).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
  setTimeout(fn, 40)
}
async function placeTask(id, button) {
  const cur = deps.current()
  if (!cur) return
  button?.setAttribute('aria-busy', 'true')
  try {
    const parts = partsOf(await getFull(id))
    if (!parts.length) return deps.toast('This task has no answer to place.')
    if (deps.current() !== cur) return
    whenTextReady(() => {
      deps.showAnswer()
      const html = parts.map(A.placedHtml).filter(Boolean).join('<br>')
      if (!html || !insertLines(html)) return deps.toast('Could not place the part. Click in the page where it should go and try again.')
      for (const p of parts) cur.doc = A.withPlaced(cur.doc, p)
      deps.scheduleSave()
      changed()
      deps.toast(`Placed: ${A.captionOf(parts[0])}${parts.length > 1 ? ` and ${parts.length - 1} more` : ''}`)
    })
  } catch (e) {
    deps.toast('Could not load that answer: ' + (e?.message || e))
  } finally {
    button?.removeAttribute('aria-busy')
  }
}
function placeFormula(tex, name) {
  if (!deps.current()) return
  whenTextReady(() => {
    deps.showAnswer()
    const part = A.formulaPart({ title: name, latex: tex, src: deps.formulaSrc(tex) })
    if (!insertLines(part.html)) return deps.toast('Could not place the formula. Click in the page where it should go and try again.')
    changed()
    deps.toast(`Placed: ${name || 'formula'}`)
  })
}

// ---------------------------------------------------------------- headings
// the Heading button, and "# " typed at the start of a line
export function toggleHeading(el = editor()) {
  if (!el) return
  const sel = caretBack(el)
  // a new heading gets the size that was chosen last (public/ribbon.js)
  const done = Display.headingAt(el, sel) ? Display.toggleKind(el, sel, Display.HEAD) : Display.sizeHeading(el, sel, nextSize())
  if (done) report(el)
}
const report = (el) => el.dispatchEvent(new InputEvent('input', { bubbles: true }))
// the caret where it was in the text, when a field of the bar has the focus
function caretBack(el) {
  const sel = getSelection()
  if (!inEditor(sel.anchorNode) || document.activeElement !== el) {
    el.focus({ preventScroll: true })
    if (ui.range && inEditor(ui.range.startContainer)) {
      sel.removeAllRanges()
      sel.addRange(ui.range)
    }
  }
  return sel
}
export function headingSize() {
  const el = editor()
  const sel = getSelection()
  return el && inEditor(sel.anchorNode) ? (Display.headingAt(el, sel)?.size ?? null) : null
}
// null: only the caret goes back. While a size is being pulled (whole false) the page follows it and nothing is stored
export function setHeading(size, whole = true) {
  const el = editor()
  if (!el) return
  const sel = caretBack(el)
  if (size === null) return
  // each change is one step for undo, a pull from its beginning to its end
  const steps = deps.history?.(el)
  steps?.hold()
  const done = Display.sizeHeading(el, sel, size)
  if (!whole) return
  if (done) report(el)
  steps?.release()
}
function hashToHeading(e) {
  const el = editor()
  if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !el || e.target !== el || !deps.current()) return
  const sel = getSelection()
  if (!sel.isCollapsed || typeof sel.modify !== 'function' || sel.anchorNode?.nodeType !== 3) return
  const node = sel.anchorNode
  const before = Display.stripMarks(node.data.slice(0, sel.anchorOffset))
  if (before !== '#' || node.parentElement.closest('.math-editor-wrapper')) return
  // the "#" must be all the line holds in front of the cursor
  const probe = sel.getRangeAt(0).cloneRange()
  sel.modify('extend', 'backward', 'lineboundary')
  const lineStart = Display.stripMarks(sel.toString())
  sel.removeAllRanges()
  sel.addRange(probe)
  if (lineStart !== '#') return
  e.preventDefault()
  e.stopPropagation()
  node.deleteData(sel.anchorOffset - 1, 1)
  if (!node.parentElement.closest('.dq-heading')) Display.toggleKind(el, sel, Display.HEAD)
  el.dispatchEvent(new InputEvent('input', { bubbles: true }))
}

// ---------------------------------------------------------------- the caption of a placed part: open its source
function showSource() {
  const btn = $('#doc-src')
  const cur = deps.current()
  const sel = getSelection()
  const node = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement
  const cap = cur && inEditor(node) ? node.closest('.dq-cap') : null
  const src = cap ? A.sourceOf(cur.doc, Display.stripMarks(cap.textContent)) : null
  if (!src) return btn.classList.add('hidden')
  const box = btn.offsetParent?.getBoundingClientRect() || { top: 0, right: innerWidth }
  const r = cap.getBoundingClientRect()
  btn.style.top = `${Math.round(r.top - box.top + (r.height - 24) / 2)}px`
  btn.style.right = `${Math.max(8, Math.round(box.right - r.right + 8))}px`
  btn.dataset.task = src.taskId
  btn.classList.remove('hidden')
}

// ---------------------------------------------------------------- wiring
export function init(d) {
  deps = d
  document.addEventListener('selectionchange', () => {
    if (!deps.current()) return
    const sel = getSelection()
    if (sel.rangeCount && inEditor(sel.anchorNode)) {
      ui.range = sel.getRangeAt(0).cloneRange()
      const now = sectionAt(sel.anchorNode)
      if (now !== ui.now) {
        ui.now = now
        renderOutline()
      }
    }
    showSource()
  })
  document.addEventListener('keydown', hashToHeading, true)
  const rail = $('#doc-rail')
  // a press on the rail leaves the cursor where it is in the page
  rail.addEventListener('mousedown', (e) => {
    if (e.target.closest('.dr-place')) e.preventDefault()
  })
  rail.addEventListener('click', (e) => {
    const t = e.target
    const tab = t.closest('[data-dr-tab]')
    if (tab) {
      ui.tab = tab.dataset.drTab
      ui.query = ''
      renderRail()
      return $(`#doc-rail [data-dr-tab="${ui.tab}"]`)?.focus()
    }
    if (t.closest('#doc-export')) return deps.openTypeset()
    if (t.closest('[data-exam-make]')) return deps.makeExam(deps.current(), A.examTasks(deps.answerHtml()))
    const ex = t.closest('[data-exam-open]')
    if (ex) {
      e.preventDefault()
      return deps.openSet(ex.dataset.examOpen)
    }
    const place = t.closest('[data-dr-place]')
    if (place) return placeTask(place.dataset.drPlace, place)
    const formula = t.closest('[data-dr-formula]')
    if (formula) return placeFormula(formula.dataset.drFormula, formula.dataset.name)
    const open = t.closest('[data-dr-open]')
    if (open) {
      e.preventDefault()
      deps.openTask(open.dataset.drOpen)
    }
  })
  rail.addEventListener('keydown', (e) => {
    const tab = e.target.closest('[data-dr-tab]')
    if (!tab || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    ui.tab = ui.tab === 'answers' ? 'formulas' : 'answers'
    ui.query = ''
    renderRail()
    $(`#doc-rail [data-dr-tab="${ui.tab}"]`)?.focus()
  })
  rail.addEventListener('input', (e) => {
    if (!e.target.classList.contains('dr-filter')) return
    ui.query = e.target.value
    renderRailList()
  })
  $('#doc-outline').addEventListener('click', (e) => {
    const b = e.target.closest('[data-h]')
    if (b) goToHeading(Number(b.dataset.h))
  })
  const src = $('#doc-src')
  src.addEventListener('mousedown', (e) => e.preventDefault())
  src.addEventListener('click', () => src.dataset.task && deps.openTask(src.dataset.task))
  $('#doc-progress')?.addEventListener('click', (e) => {
    const a = e.target.closest('[data-open-task]')
    if (!a) return
    e.preventDefault()
    deps.openTask(a.dataset.openTask)
  })
}
