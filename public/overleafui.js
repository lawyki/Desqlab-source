// "Import from Overleaf" (public/overleaf.js reads the LaTeX): a small window that takes the project's source as a
// .zip, a .tex file or pasted LaTeX, says what it found and what stays behind, and makes an Assembly document of it.
// "Import and clean up" goes on to Typeset, where Claude lays the document out. The file is read here, in the
// browser; only the document made from it is saved.
//
// The page hands in what it owns: init({ store, newDoc, typeset, canTypeset, quota, formulaSrc }).
import * as O from './overleaf.js'
import { pictureKind, semiLatex } from './typeset.js'

// Typeset answers with the whole document: a longer one would be cut off
const MAX_CLEAN = 40000
const PASTE_DELAY = 350

let deps = null
let root = null
const ui = { run: 0, project: null, found: null, busy: false, timer: 0, returnFocus: null }
export const init = (d) => (deps = d)
const $ = (id) => root.querySelector('#' + id)
export const isOpen = () => Boolean(root && !root.classList.contains('hidden'))
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

function build() {
  if (root) return
  root = document.createElement('div')
  root.className = 'modal hidden'
  root.id = 'overleaf-dialog'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-labelledby', 'ol-title')
  root.innerHTML = `<div class="modal-card ol-card">
    <div class="modal-head"><h2 id="ol-title">Import from Overleaf</h2><button type="button" class="btn ghost" id="ol-close" aria-label="Close">✕</button></div>
    <p class="ol-lead">In Overleaf, download your project as source (.zip). Then choose the file here.</p>
    <button type="button" class="ol-drop" id="ol-drop"><b>Choose a .zip or .tex file</b><span class="muted small">or drop it here</span></button>
    <input type="file" id="ol-file" accept=".zip,.tex,.ltx,application/zip,text/x-tex,application/x-tex" hidden />
    <label class="ol-paste"><span>Or paste LaTeX</span><textarea id="ol-text" rows="4" spellcheck="false" autocapitalize="off" autocomplete="off"></textarea></label>
    <div class="ol-found" id="ol-found" role="status"></div>
    <p class="muted small" id="ol-note"></p>
    <div class="modal-foot"><button type="button" class="btn" id="ol-plain" disabled>Import as it is</button><button type="button" class="btn primary" id="ol-clean" disabled>Import and clean up</button></div>
  </div>`
  const file = $('ol-file')
  const drop = $('ol-drop')
  $('ol-close').onclick = close
  drop.onclick = () => file.click()
  file.onchange = () => {
    if (file.files[0]) readFile(file.files[0])
    file.value = '' // the same file can be chosen again
  }
  const card = root.firstElementChild
  card.addEventListener('dragover', (e) => {
    e.preventDefault()
    drop.classList.add('over')
  })
  card.addEventListener('dragleave', (e) => !card.contains(e.relatedTarget) && drop.classList.remove('over'))
  card.addEventListener('drop', (e) => {
    e.preventDefault()
    drop.classList.remove('over')
    if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0])
  })
  $('ol-text').oninput = () => {
    clearTimeout(ui.timer)
    ui.timer = setTimeout(readPaste, PASTE_DELAY)
  }
  $('ol-plain').onclick = () => bring(false)
  $('ol-clean').onclick = () => bring(true)
  root.addEventListener('click', (e) => e.target === root && close())
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
    }
  })
  document.body.append(root)
}

export function open() {
  build()
  ui.returnFocus = document.activeElement
  $('ol-text').value = ''
  forget()
  root.classList.remove('hidden')
  $('ol-drop').focus()
}
function close() {
  if (ui.busy) return // the document is being made
  clearTimeout(ui.timer)
  forget()
  root.classList.add('hidden')
  // the home may have been drawn again meanwhile: then its new button
  const back = ui.returnFocus?.isConnected ? ui.returnFocus : document.querySelector('[data-asm-import]')
  back?.focus()
  ui.returnFocus = null
}
function forget() {
  ui.run++
  ui.project = ui.found = null
  $('ol-drop').firstElementChild.textContent = 'Choose a .zip or .tex file'
  $('ol-drop').firstElementChild.removeAttribute('translate')
  $('ol-found').replaceChildren()
  $('ol-note').textContent = ''
  buttons()
}
function buttons() {
  const ready = Boolean(ui.found) && !ui.busy
  $('ol-plain').disabled = !ready
  $('ol-clean').disabled = !ready || ui.found.long
  $('ol-clean').hidden = !deps.canTypeset()
  $('ol-close').disabled = $('ol-drop').disabled = $('ol-text').disabled = ui.busy
}

// ---------------------------------------------------------------- reading
async function readFile(f) {
  clearTimeout(ui.timer)
  forget()
  $('ol-text').value = ''
  const name = $('ol-drop').firstElementChild
  name.setAttribute('translate', 'no')
  name.textContent = f.name
  await read(async () => {
    if (f.size > O.MAX_ZIP) throw new Error('This file is too large.')
    const bytes = new Uint8Array(await f.arrayBuffer())
    return O.isZip(bytes) ? O.readZip(bytes) : [{ name: 'main.tex', bytes }]
  })
}
async function readPaste() {
  const text = $('ol-text').value
  forget()
  if (text.trim()) await read(async () => [{ name: 'main.tex', bytes: new TextEncoder().encode(text) }])
}
async function read(filesOf) {
  const run = ui.run
  try {
    const files = await filesOf()
    if (run !== ui.run) return
    const project = O.projectOf(files)
    const used = new Map() // the files of the pictures the document shows
    const doc = O.texToDoc(project.tex, {
      formulaSrc: deps.formulaSrc,
      picture(name) {
        const f = project.picture(name)
        if (!f) return null
        if (!f.bytes || !pictureKind(f.bytes)) return { why: 'pictures that are not PNG or JPEG, or are too large' }
        used.set(f.name, f)
        return { src: 'data:,' }
      },
    })
    if (!doc.html) throw new Error('There is no text in it.')
    ui.project = project
    ui.found = { ...doc, used, long: semiLatex(doc.html).length > MAX_CLEAN }
    show()
  } catch (e) {
    if (run !== ui.run) return
    fail(e)
  }
  buttons()
}
function fail(e) {
  const p = document.createElement('p')
  p.className = 'ol-err'
  p.textContent = String(e?.message || e)
  $('ol-found').replaceChildren(p)
}
const line = (tag, cls, text) => {
  const el = document.createElement(tag)
  if (cls) el.className = cls
  el.textContent = text
  return el
}
function show() {
  const { title, stats, left } = ui.found
  const box = $('ol-found')
  const name = line('b', '', title || 'Untitled document')
  if (title) name.setAttribute('translate', 'no')
  const counts = [plural(stats.sections, 'section', 'sections'), plural(stats.formulas, 'formula', 'formulas'), plural(stats.pictures, 'picture', 'pictures')]
  box.replaceChildren(name, line('span', 'muted small', counts.join(' · ')))
  // commands Desq does not know are one line: their words come along, the commands do not
  const commands = left.filter((l) => l.what.startsWith('\\')).map((l) => l.what)
  const rest = left.filter((l) => !l.what.startsWith('\\'))
  if (rest.length || commands.length || ui.project.missing.length) {
    const list = document.createElement('ul')
    for (const l of rest) list.append(line('li', '', l.what))
    const named = (text, names) => {
      const li = line('li', '', '')
      const code = line('code', '', names.slice(0, 6).join(' ') + (names.length > 6 ? ' …' : ''))
      code.setAttribute('translate', 'no')
      li.append(line('span', '', text), ' ', code)
      list.append(li)
    }
    if (ui.project.missing.length) named('files that are not in the project:', ui.project.missing)
    if (commands.length) named('commands Desq does not know (their text is kept):', commands)
    box.append(line('p', 'small ol-left', 'These stay behind:'), list)
  }
  $('ol-note').textContent = !deps.canTypeset() ? '' : ui.found.long
    ? 'This document is too long to clean up in one go. Import it as it is, and split it into shorter documents to typeset them.'
    : ['Clean up: Claude lays the document out again in Typeset, with the same words and formulas.', deps.quota()].filter(Boolean).join(' ')
}

// ---------------------------------------------------------------- the document
async function bring(clean) {
  if (!ui.found || ui.busy) return
  ui.busy = true
  buttons()
  $('ol-note').textContent = 'Importing…'
  try {
    const src = new Map()
    for (const [name, f] of ui.found.used) {
      const type = pictureKind(f.bytes) === 'png' ? 'image/png' : 'image/jpeg'
      src.set(name, await deps.store().pasteImage(new Blob([f.bytes], { type })))
    }
    const { title, html } = O.texToDoc(ui.project.tex, {
      formulaSrc: deps.formulaSrc,
      picture: (name) => ({ src: src.get(ui.project.picture(name)?.name) }),
    })
    const made = await deps.newDoc({ title: title || 'Untitled document', html })
    ui.busy = false
    if (!made) throw new Error('The document was not made. Try again.')
    ui.returnFocus = null
    close()
    if (clean) deps.typeset()
  } catch (e) {
    ui.busy = false
    show()
    fail(e)
    buttons()
  }
}
