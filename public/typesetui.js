// The Typeset view (public/typeset.js has the shared parts): a full sheet over the task with the LaTeX on the left,
// which Claude writes from the saved answer and anyone may edit, and the compiled A4 pages on the right.
// "Export as PDF" downloads the compiled PDF; "Download .tex" the whole document; "Open in Overleaf" makes a new
// Overleaf project of it, with its pictures (public/overleaf.js).
//
// The page hands in what it owns: init({ store, task, flushSave, lang, toast, onTypeset }).
//   store: { typeset(id, lang) -> { typeset, compiled, freeLeft? }, saveTypeset(id, latex), compile(latex) -> compiled }
//   compiled: { ok, pdf (base64), pages: [base64 png], pageCount } or { ok: false, error, log }
import * as T from './typeset.js'
import { OVERLEAF_URL, overleafFields } from './overleaf.js'

const COMPILE_DELAY = 900 // ms after the last key before the page is compiled again
const SAVE_DELAY = 1500

let deps = null
let root = null
const ui = {
  taskId: null,
  title: '',
  stamp: '', // the answer's stamp now
  typeset: null, // { latex, stamp, lang, at, model, edited }
  compiled: null, // the last good compile, and the LaTeX it was made from
  compiledFor: null,
  busy: false,
  compileTimer: 0,
  saveTimer: 0,
  saving: null,
  returnFocus: null,
  compileRun: 0,
  pictures: null, // Promise: the answer's pictures as files, for Overleaf
}

const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v
    else if (k === 'text') el.textContent = v
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v)
  }
  for (const k of kids.flat()) if (k != null) el.append(k)
  return el
}
const ICON = {
  pdf: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7.5M4.8 7 8 10.200 11.200 7M3 12.500h10"/></svg>',
  tex: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.500h5.500L12 5v8.500H4zM9.500 2.500V5H12"/></svg>',
  out: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M7 3.500H3.500v9h9V9M9.500 2.500h4v4M13.500 2.500 7.500 8.500"/></svg>',
  again: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.500-3.600M13 2.500v2.500h-2.500"/></svg>',
  x: '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>',
}
const btn = (cls, icon, label, onclick, extra = {}) => {
  const b = h('button', { type: 'button', class: cls, onclick, ...extra })
  b.innerHTML = (icon ? ICON[icon] : '') + `<span></span>`
  b.querySelector('span').textContent = label
  return b
}

function build() {
  if (root) return root
  root = h('div', { class: 'modal ts-modal hidden', id: 'typeset-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ts-title' })
  const close = h('button', { type: 'button', class: 'ibtn ts-close', 'aria-label': 'Close Typeset', title: 'Back to the task (Esc)', onclick: () => closeTypeset() })
  close.innerHTML = ICON.x
  root.append(
    h('div', { class: 'ts-sheet' },
      h('header', { class: 'ts-bar' },
        h('div', { class: 'ts-head' }, h('p', { class: 'ts-crumb', text: 'Typeset · LaTeX and PDF' }), h('h2', { id: 'ts-title', class: 'ts-title' })),
        h('span', { class: 'ts-state', id: 'ts-state', role: 'status' }),
        h('span', { class: 'grow' }),
        btn('btn ts-again', 'again', 'Typeset again', () => runTypeset(), { id: 'ts-again', title: 'Claude lays the saved answer out again (your edits to the LaTeX are replaced)' }),
        btn('btn ts-tex', 'tex', 'Download .tex', () => downloadTex(), { id: 'ts-tex', title: 'The whole LaTeX document, to open in any LaTeX editor' }),
        btn('btn ts-overleaf', 'out', 'Open in Overleaf', () => openInOverleaf(), { id: 'ts-overleaf', title: 'A new project in your Overleaf account, with the pictures' }),
        btn('btn primary ts-pdf', 'pdf', 'Export as PDF', () => exportPdf(), { id: 'ts-pdf', title: 'Download the PDF (Ctrl+S)' }),
        close,
      ),
      h('div', { class: 'ts-panes' },
        h('section', { class: 'ts-pane ts-src', 'aria-label': 'LaTeX source' },
          h('div', { class: 'ts-ph' }, h('span', { text: 'LaTeX source' }), h('span', { class: 'ts-ph-r', id: 'ts-src-note', text: 'Editable · compiles as you type' })),
          h('div', { class: 'ts-empty hidden', id: 'ts-empty' },
            h('p', { class: 'ts-empty-lead', text: 'Claude lays your answer out as LaTeX: the same steps and words, balanced on an A4 page.' }),
            h('p', { class: 'ts-empty-sub', text: 'It never corrects the maths; that is what grading is for. Afterwards you can edit the LaTeX freely.' }),
            h('div', { class: 'ts-empty-actions' },
              btn('btn primary', null, 'Typeset with Claude', () => runTypeset(), { id: 'ts-start' }),
              btn('btn ghost', null, 'Start from a plain layout', () => startPlain(), { id: 'ts-plain', title: 'One line per line of your answer, no AI' }),
            ),
            h('p', { class: 'ts-quota', id: 'ts-quota' }),
          ),
          h('textarea', { class: 'ts-code', id: 'ts-code', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'LaTeX source', wrap: 'soft', oninput: onEdit }),
          h('div', { class: 'ts-errors hidden', id: 'ts-errors', role: 'alert' }),
        ),
        h('section', { class: 'ts-pane ts-out', 'aria-label': 'PDF preview' },
          h('div', { class: 'ts-ph' }, h('span', { text: 'PDF preview · A4' }), h('span', { class: 'ts-ph-r', id: 'ts-pages' })),
          h('div', { class: 'ts-pages', id: 'ts-page-list', 'aria-live': 'polite' }),
        ),
      ),
    ),
  )
  // on the document, so the keys work wherever the focus is while the sheet is open (not under a confirmation)
  document.addEventListener('keydown', (e) => {
    if (!isOpen() || document.querySelector('#confirm-dialog:not(.hidden)')) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeTypeset()
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault()
      e.stopPropagation()
      exportPdf()
    } else if (e.key === 'Tab' && e.target.id === 'ts-code' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
      // two spaces, as LaTeX is indented
      e.preventDefault()
      document.execCommand('insertText', false, '  ')
    }
  }, true)
  document.body.append(root)
  return root
}
const $ = (id) => root.querySelector('#' + id)

export function init(d) {
  deps = d
}
export const isOpen = () => Boolean(root && !root.classList.contains('hidden'))

// ---------------------------------------------------------------- open and close
// run: lay the answer out at once when it has no layout yet (a document imported from Overleaf, public/overleafui.js)
export async function openTypeset({ run = false } = {}) {
  const task0 = deps.task()
  if (!task0) return deps.toast('Open a task to typeset it.')
  build()
  ui.returnFocus = document.activeElement
  ui.taskId = task0.id
  ui.compiled = null
  ui.compiledFor = null
  ui.typeset = null
  $('ts-title').textContent = task0.title || 'Untitled task'
  $('ts-code').value = ''
  $('ts-page-list').replaceChildren()
  $('ts-pages').textContent = ''
  showErrors(null)
  setState('Loading…', 'busy')
  root.classList.remove('hidden')
  // the typeset is made from the saved answer: what is typed goes out first
  await deps.flushSave()
  let task
  try {
    task = await deps.store().get(ui.taskId)
  } catch (e) {
    setState(String(e.message || e), 'err')
    return
  }
  if (ui.taskId !== task.id || !isOpen()) return
  ui.title = task.title || 'Untitled task'
  $('ts-title').textContent = ui.title
  ui.stamp = T.stampOf(task, deps.lang())
  ui.typeset = task.typeset?.latex ? task.typeset : null
  ui.input = T.typesetInput(task, deps.lang())
  ui.pictures = pictureFiles(T.picturesOf(task, deps.lang()))
  render()
  if (ui.typeset) {
    $('ts-code').value = ui.typeset.latex
    compileNow()
    $('ts-code').focus()
  } else if (run && !$('ts-start').disabled) runTypeset()
  else if (!$('ts-start').disabled) $('ts-start').focus()
  else root.querySelector('.ts-close').focus()
}

export async function closeTypeset() {
  if (!isOpen()) return
  clearTimeout(ui.compileTimer)
  await saveNow()
  root.classList.add('hidden')
  ui.compileRun++
  const back = ui.returnFocus
  ui.returnFocus = null
  if (back && document.contains(back)) back.focus()
}

// ---------------------------------------------------------------- state line and buttons
function setState(text, kind = '') {
  const el = $('ts-state')
  el.textContent = text
  el.className = `ts-state ${kind}`
  el.hidden = !text
}
function render() {
  const has = Boolean(ui.typeset)
  $('ts-empty').classList.toggle('hidden', has)
  $('ts-code').classList.toggle('hidden', !has)
  $('ts-src-note').textContent = has ? (ui.typeset.edited ? 'Edited by you · compiles as you type' : 'Editable · compiles as you type') : ''
  $('ts-again').hidden = !has
  $('ts-tex').disabled = !has
  $('ts-overleaf').disabled = !has || ui.busy
  $('ts-pdf').disabled = !has || ui.busy
  $('ts-start').disabled = ui.busy || !T.hasAnswer(ui.input || { answer: '', parts: [] })
  $('ts-plain').disabled = ui.busy || !T.hasAnswer(ui.input || { answer: '', parts: [] })
  $('ts-again').disabled = ui.busy
  const quota = deps.quota?.()
  $('ts-quota').textContent = !T.hasAnswer(ui.input || { answer: '', parts: [] }) ? 'Write an answer first: Typeset lays out your answer.' : quota || ''
  if (ui.busy) return
  if (!has) setState('')
  else if (ui.error) setState('Does not compile', 'err')
  else if (ui.typeset.stamp && ui.typeset.stamp !== ui.stamp) setState('Your answer changed since · Typeset again', 'warn')
  else setState(ui.typeset.edited ? 'Edited by you' : 'Up to date with your answer', ui.typeset.edited ? '' : 'ok')
}

// ---------------------------------------------------------------- Claude
async function runTypeset() {
  if (ui.busy || !ui.taskId) return
  if (ui.typeset?.edited && !(await deps.confirm('Typeset again?', 'Claude lays the saved answer out again. Your own edits to the LaTeX are replaced.', 'Typeset again'))) return
  ui.busy = true
  render()
  setState('Claude is laying out your answer…', 'busy')
  const id = ui.taskId
  try {
    await deps.flushSave()
    const r = await deps.store().typeset(id, deps.lang())
    if (id !== ui.taskId || !isOpen()) return
    ui.typeset = r.typeset
    $('ts-code').value = r.typeset.latex
    if (r.compiled) showCompiled(r.compiled, r.typeset.latex)
    else compileNow()
    deps.onTypeset?.(id, r.typeset)
  } catch (e) {
    if (id === ui.taskId) {
      ui.busy = false
      render()
      setState(String(e.message || e), 'err')
    }
    return
  } finally {
    if (id === ui.taskId) ui.busy = false
  }
  render()
  $('ts-code').focus()
}

function startPlain() {
  if (!ui.input) return
  const latex = T.plainBody(ui.input)
  ui.typeset = { latex, stamp: ui.stamp, lang: deps.lang(), at: new Date().toISOString(), model: 'plain layout (no AI)', edited: true }
  $('ts-code').value = latex
  render()
  compileNow()
  saveSoon(true)
  $('ts-code').focus()
}

// ---------------------------------------------------------------- editing, compiling, saving
function onEdit() {
  if (!ui.typeset) return
  ui.typeset = { ...ui.typeset, latex: $('ts-code').value, edited: true }
  render()
  clearTimeout(ui.compileTimer)
  ui.compileTimer = setTimeout(compileNow, COMPILE_DELAY)
  saveSoon()
}
function saveSoon(first = false) {
  clearTimeout(ui.saveTimer)
  ui.saveTimer = setTimeout(saveNow, first ? 0 : SAVE_DELAY)
  ui.dirty = { id: ui.taskId, latex: ui.typeset.latex, first, typeset: ui.typeset }
}
async function saveNow() {
  clearTimeout(ui.saveTimer)
  const d = ui.dirty
  if (!d) return ui.saving
  ui.dirty = null
  const run = (async () => {
    try {
      await ui.saving
      const r = await deps.store().saveTypeset(d.id, d.latex, { stamp: d.typeset.stamp, lang: d.typeset.lang })
      deps.onTypeset?.(d.id, r.typeset)
    } catch (e) {
      deps.toast(`The LaTeX was not saved: ${e.message || e}`)
    }
  })()
  ui.saving = run
  return run
}

async function compileNow() {
  clearTimeout(ui.compileTimer)
  const latex = $('ts-code').value
  // back to LaTeX that compiled before (an error typed and taken out again): that page, no new run
  if (ui.compiledFor === latex && ui.compiled) {
    ui.compileRun++
    showCompiled(ui.compiled, latex)
    if (!ui.busy) render()
    return ui.compiled
  }
  const why = T.checkBody(latex)
  if (why) {
    showErrors({ ok: false, error: why })
    return null
  }
  const run = ++ui.compileRun
  $('ts-page-list').classList.add('stale')
  if (!ui.busy) setState('Compiling…', 'busy')
  let r
  try {
    r = await deps.store().compile(latex, { taskId: ui.taskId, lang: ui.typeset?.lang || deps.lang() })
  } catch (e) {
    r = { ok: false, error: String(e.message || e) }
  }
  if (run !== ui.compileRun) return null
  showCompiled(r, latex)
  if (!ui.busy) render()
  return r.ok ? r : null
}

function showCompiled(r, latex) {
  $('ts-page-list').classList.remove('stale')
  if (!r?.ok) {
    showErrors(r)
    $('ts-page-list').classList.toggle('stale', Boolean(ui.compiled))
    return
  }
  showErrors(null)
  ui.compiled = r
  ui.compiledFor = latex
  const list = $('ts-page-list')
  list.replaceChildren(
    ...r.pages.map((b64, i) => h('img', { class: 'ts-page', src: `data:image/png;base64,${b64}`, alt: `Page ${i + 1}`, width: '909', height: '1286', decoding: 'async' })),
  )
  if (r.pageCount > r.pages.length) list.append(h('p', { class: 'ts-more', text: `${r.pageCount - r.pages.length} more pages in the PDF` }))
  $('ts-pages').textContent = r.pageCount === 1 ? '1 page' : `${r.pageCount} pages`
}

function showErrors(r) {
  const box = $('ts-errors')
  ui.error = Boolean(r && !r.ok)
  if (!r || r.ok) {
    box.classList.add('hidden')
    box.replaceChildren()
    return
  }
  const errs = T.errorsOf(r.log)
  box.replaceChildren(
    h('strong', { text: r.error || 'The LaTeX did not compile.' }),
    ...errs.map((e) => {
      const row = h('button', { type: 'button', class: 'ts-err', title: e.line ? `Go to line ${e.line}` : '' })
      row.append(h('span', { class: 'ts-err-line', text: e.line ? `Line ${e.line}` : '' }), h('span', { text: e.message }))
      if (e.line) row.addEventListener('click', () => goToLine(e.line))
      return row
    }),
  )
  box.classList.remove('hidden')
  if (!ui.busy) setState('Does not compile', 'err')
}
function goToLine(n) {
  const ta = $('ts-code')
  const lines = ta.value.split('\n')
  const start = lines.slice(0, n - 1).reduce((a, l) => a + l.length + 1, 0)
  ta.focus()
  ta.setSelectionRange(start, start + (lines[n - 1] || '').length)
  ta.scrollTop = Math.max(0, (n - 4) * parseFloat(getComputedStyle(ta).lineHeight || '20'))
}

// ---------------------------------------------------------------- downloads
const fileName = (ext) => `${(ui.title || 'Desq task').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Desq task'}.${ext}`
function download(blob, name) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
async function exportPdf() {
  if (!ui.typeset || ui.busy) return
  const r = ui.compiledFor === $('ts-code').value && ui.compiled ? ui.compiled : await compileNow()
  if (!r) return deps.toast('Fix the LaTeX first: the PDF is made from LaTeX that compiles.')
  const bytes = Uint8Array.from(atob(r.pdf), (c) => c.charCodeAt(0))
  download(new Blob([bytes], { type: 'application/pdf' }), fileName('pdf'))
}
function downloadTex() {
  if (!ui.typeset) return
  download(new Blob([T.documentOf($('ts-code').value)], { type: 'application/x-tex' }), fileName('tex'))
}

// ---------------------------------------------------------------- Overleaf
// the pictures are fetched when the sheet opens: the browser lets a click open a new tab only for a moment
const pictureFiles = (srcs) =>
  Promise.all(srcs.map(async (src, i) => {
    try {
      const bytes = new Uint8Array(await (await fetch(src)).arrayBuffer())
      const kind = T.pictureKind(bytes)
      return kind && { n: i + 1, kind, bytes }
    } catch {
      return null
    }
  }))
async function openInOverleaf() {
  if (!ui.typeset || ui.busy) return
  const latex = $('ts-code').value
  const used = T.picturesUsed(latex)
  const files = (used.length ? await ui.pictures : []).filter((p) => p && used.includes(p.n))
  if (files.length < used.length) deps.toast('Some pictures could not be sent to Overleaf.')
  const form = h('form', { method: 'post', action: OVERLEAF_URL, target: '_blank', rel: 'noopener', class: 'hidden' },
    ...Object.entries(overleafFields(T.documentOf(latex), files, ui.title)).map(([name, value]) => h('input', { type: 'hidden', name, value })))
  document.body.append(form)
  form.submit()
  form.remove()
}
