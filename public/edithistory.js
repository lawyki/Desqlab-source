// Undo, redo, select-all and copy in the editors, done by Desq instead of the editor package.
//
// Why. rich-text-editor 8.13.0 keeps its own undo history, and it is fragile in ways a student notices:
//   - Its undo/redo keys are listeners on window that call preventDefault on every Cmd+Z / Ctrl+Z on the page,
//     also in the title, the guidelines or the search field, so the browser's own undo never runs there.
//   - Only Cmd+Z works on a Mac and only Ctrl+Z elsewhere.
//   - A formula's history starts empty each time it is opened: undo in a formula that was opened again goes back
//     to an empty formula, and closing it then deletes the formula.
//   - A snapshot is written 500 ms after typing stops, so an undo straight after typing skips the last words and
//     the late snapshot then throws the redo away; the caret goes back by a count of characters that skips
//     formulas and line breaks, so it lands in the wrong place.
//   - In an open formula Cmd+A selects it, but Cmd+C copies nothing (the formula's hidden textarea holds the
//     LaTeX but not as a selection the browser copies).
//
// What Desq does instead, per editor (attach) and with one set of listeners for the page (install):
//   Text      A step is a run of typing: it ends at a pause, at a space after a word, when typing turns into
//             deleting (or back), at Enter, at a click or an arrow key. A paste, a cut, Tab (centering), and a
//             formula opened, edited and closed are steps of their own. Undo puts back the text and the caret
//             (or selection) as they were before the step; redo puts back the text and caret after it.
//   Formula   While a formula is open, undo and redo step through that formula's own changes since it was
//             opened, back to how it was when opened (never to empty, unless it was a new one).
//   Keys      Cmd+Z and Ctrl+Z undo; Cmd+Shift+Z, Ctrl+Shift+Z and Ctrl+Y redo (both on every system). Outside the
//             editors the browser's own undo works again.
//   Select    Cmd/Ctrl+A in a formula selects the formula; pressed again, it closes the formula and selects the
//             whole answer. In the text it selects the whole answer.
//   Copy      From a formula: its LaTeX. From the text: plain text with every formula as $LaTeX$, and HTML that
//             pastes back into Desq with the formulas as formulas.
//
// The editor package still records its own history; nothing reads it any more. A restore goes through the
// package's own setValue, so the formulas are clickable again and the answer is handed over and saved as usual.

import { stripMarks, trimTex } from './display.js'

const STUB = 'math-editor-wrapper' // the open formula's editor lives in a span of this class
const BLOCK = /^(DIV|P|LI|UL|OL|H[1-6]|TABLE|TR|BLOCKQUOTE|PRE)$/
const PAUSE = 900 // ms without a change that ends a step of typing
const FORMULA_PAUSE = 700 // the same in a formula
const LIMIT = 300 // steps kept per editor

// ---------------------------------------------------------------- keys
// 'undo' | 'redo' | null for a keydown
export function historyKey(e) {
  if (!e || e.altKey || e.isComposing) return null
  if (!(e.metaKey || e.ctrlKey) || (e.metaKey && e.ctrlKey)) return null
  const k = String(e.key || '').toLowerCase()
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (k === 'y' && !e.shiftKey) return 'redo'
  return null
}
const selectAllKey = (e) => (e.metaKey || e.ctrlKey) && !(e.metaKey && e.ctrlKey) && !e.altKey && !e.shiftKey && String(e.key || '').toLowerCase() === 'a'

// ---------------------------------------------------------------- what an editor holds
// an open formula's editor, and a new formula's picture that has no LaTeX yet: neither is part of the answer
const skipped = (n) =>
  n.nodeType === 1 && (n.classList?.contains(STUB) || (n.nodeName === 'IMG' && n.hasAttribute('data-math-image') && !(n.getAttribute('alt') || '').trim()))
const atomic = (n) => n.nodeName === 'IMG' || n.nodeName === 'BR'
const opens = (n) => n.nodeType === 1 && BLOCK.test(n.nodeName)
const IMG_ATTRS = ['src', 'alt']

// The editor's content as Desq keeps it in its history: without the open formula's editor, and every picture with
// its address and LaTeX only (the package rewrites pictures with attributes of its own, in another order, when it
// makes them clickable, which is not a change; it adds them again to what is put back).
// Done on the serialised HTML, not on a copy of the elements: a copy of a picture starts loading it again, which
// made every key in a long answer slow (measured: ~10 ms a key at 4× CPU slowdown with 30 formulas).
const IMG_TAG = /<img\b([^>]*)>/g
const ATTR = /\s([^\s=>]+)(?:="([^"]*)")?/g
const canonImg = (_, attrs) => {
  const a = {}
  for (const [, name, value = ''] of attrs.matchAll(ATTR)) a[name] = value
  if ('data-math-image' in a && !(a.alt || '').trim()) return '' // a new formula with nothing in it yet
  return '<img' + IMG_ATTRS.filter((n) => n in a).map((n) => ` ${n}="${a[n]}"`).join('') + '>'
}
const inert = new WeakMap()
export function snapshotHtml(field) {
  let html = field.innerHTML
  if (html.includes(STUB)) {
    // the open formula's editor is taken out in a document of its own, where nothing loads
    const doc = field.ownerDocument
    if (!inert.has(doc)) inert.set(doc, doc.implementation.createHTMLDocument(''))
    const body = inert.get(doc).body
    body.innerHTML = html
    for (const n of [...body.querySelectorAll('.' + STUB)]) n.remove()
    html = body.innerHTML
    body.innerHTML = ''
  }
  return html.replace(IMG_TAG, canonImg)
}

// ---------------------------------------------------------------- caret positions
// A place in an editor as one number, the same in the editor and in a copy made from its snapshot: every character
// counts 1, a picture or a line break 1, and the start of a block (a line the browser wrapped in a <div>) 1.
function size(n) {
  if (skipped(n)) return 0
  if (n.nodeType === 3) return n.data.length
  if (n.nodeType !== 1) return 0
  if (atomic(n)) return 1
  let s = opens(n) ? 1 : 0
  for (const c of n.childNodes) s += size(c)
  return s
}
const indexOf = (n) => Array.prototype.indexOf.call(n.parentNode.childNodes, n)

export function unitsAt(root, node, offset) {
  if (!node || !root.contains(node)) return null
  // a place inside something that is not part of the answer counts as the place just before it
  for (let a = node; a && a !== root; a = a.parentNode) {
    if (skipped(a)) {
      node = a.parentNode
      offset = indexOf(a)
    }
  }
  let units = 0
  if (node.nodeType === 3) units += Math.min(offset, node.data.length)
  else {
    if (atomic(node)) return unitsAt(root, node.parentNode, indexOf(node) + (offset > 0 ? 1 : 0))
    for (let i = 0; i < offset && i < node.childNodes.length; i++) units += size(node.childNodes[i])
    if (node !== root && opens(node)) units += 1
  }
  for (let n = node; n !== root; ) {
    for (let p = n.previousSibling; p; p = p.previousSibling) units += size(p)
    n = n.parentNode
    if (n !== root && opens(n)) units += 1
  }
  return units
}

// the place a number from unitsAt stands for: { node, offset }. At the end of a text, rather than before what follows.
export function placeAt(root, target) {
  let left = Math.max(0, target | 0)
  const find = (el) => {
    const kids = el.childNodes
    for (let i = 0; i < kids.length; i++) {
      const c = kids[i]
      if (skipped(c)) continue
      if (c.nodeType === 3) {
        if (left <= c.data.length) return { node: c, offset: left }
        left -= c.data.length
        continue
      }
      if (c.nodeType !== 1) continue
      if (atomic(c)) {
        if (left === 0) return { node: el, offset: i }
        left -= 1
        continue
      }
      if (opens(c)) {
        if (left === 0) return { node: el, offset: i }
        left -= 1
      }
      const r = find(c)
      if (r) return r
    }
    return left === 0 ? { node: el, offset: kids.length } : null
  }
  return find(root) || { node: root, offset: root.childNodes.length }
}

export function selectionUnits(root, sel) {
  if (!sel || !sel.rangeCount || !root.contains(sel.anchorNode) || !root.contains(sel.focusNode)) return null
  const a = unitsAt(root, sel.anchorNode, sel.anchorOffset)
  const f = unitsAt(root, sel.focusNode, sel.focusOffset)
  return a === null || f === null ? null : { a, f }
}

export function placeSelection(root, sel, at) {
  if (!sel || !at) return
  const a = placeAt(root, at.a)
  const f = at.f === at.a ? a : placeAt(root, at.f)
  try {
    sel.setBaseAndExtent(a.node, a.offset, f.node, f.offset)
  } catch {}
}

// ---------------------------------------------------------------- copy
// What a selection in the text puts on the clipboard: plain text with every formula as $LaTeX$ (a line per line,
// no centering marks), and HTML with the formulas as pictures that Desq turns back into formulas when pasted.
export function copyData(fragment, doc = fragment.ownerDocument) {
  const box = doc.createElement('div')
  box.appendChild(fragment)
  for (const n of [...box.querySelectorAll('*')]) if (skipped(n)) n.remove()
  let text = ''
  const newline = () => {
    if (text && !text.endsWith('\n')) text += '\n'
  }
  const walk = (el) => {
    for (const c of el.childNodes) {
      if (c.nodeType === 3) text += stripMarks(c.data.replace(/ /g, ' '))
      else if (c.nodeType !== 1) continue
      else if (c.nodeName === 'BR') text += '\n'
      else if (c.nodeName === 'IMG') {
        const tex = trimTex(c.getAttribute('alt'))
        const formula = c.hasAttribute('data-math-image') || /\/math\.svg\?/.test(c.getAttribute('src') || '')
        // plain text gets the bare LaTeX: the $ marks are how Desq stores a formula, not something to paste elsewhere
        if (formula && tex) text += tex
      } else if (opens(c)) {
        newline()
        walk(c)
        newline()
      } else walk(c)
    }
  }
  walk(box)
  // only what Desq keeps: text, line breaks, blocks, and pictures with their address and LaTeX
  for (const n of [...box.querySelectorAll('*')]) {
    const keep = n.nodeName === 'IMG' ? ['src', 'alt'] : []
    for (const a of [...n.attributes]) if (!keep.includes(a.name)) n.removeAttribute(a.name)
    if (n.nodeName === 'IMG' && n.getAttribute('src') && doc.baseURI) {
      try {
        n.setAttribute('src', new URL(n.getAttribute('src'), doc.baseURI).href)
      } catch {}
    }
  }
  return { text: text.replace(/\n+$/, ''), html: box.innerHTML }
}

// ---------------------------------------------------------------- one editor's history
const histories = new WeakMap()

// the history of the editor an element is in (the editor itself, an open formula, the editor's toolbar)
export function historyFor(el) {
  for (let n = el; n; n = n.parentNode) {
    const h = histories.get(n)
    if (h) return h
  }
  return null
}

class EditorHistory {
  constructor(container, handle) {
    this.container = container
    this.handle = handle
    this.doc = container.ownerDocument
    this.win = this.doc.defaultView
    this.undoStack = []
    this.redoStack = []
    this.stable = null // { html, sel }: the content at the end of the last step
    this.group = false // a step is being typed
    this.timer = 0
    this.kind = null // what the step does: 'insert' | 'delete'
    this.restoring = 0
    this.formula = null
    new this.win.MutationObserver((m) => this.changed(m)).observe(container, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['alt', 'src', 'data-latex'],
    })
    // the history starts with the first thing the student does: what the editor shows when it opens is not a step
    const start = () => this.begin()
    for (const t of ['focusin', 'mousedown', 'keydown', 'paste', 'touchstart']) container.addEventListener(t, start, true)
    container.addEventListener('beforeinput', (e) => this.beforeInput(e), true)
    container.addEventListener('keydown', (e) => this.keyDown(e), true)
    container.addEventListener('mousedown', () => (this.formula ? this.formulaCommit() : this.boundary()), true)
    container.addEventListener('paste', () => this.solo(), true)
    container.addEventListener('drop', () => this.solo(), true)
  }

  field() {
    return this.container.querySelector('.rich-text-editor')
  }
  selNow() {
    const f = this.field()
    return f ? selectionUnits(f, this.doc.getSelection()) : null
  }
  begin() {
    const f = this.field()
    if (this.stable || !f) return
    this.stable = { html: snapshotHtml(f), sel: this.selNow() }
  }
  openStub() {
    return this.field()?.querySelector('.' + STUB) || null
  }

  // ---- text steps
  // ends the step being typed: what is there now is where undo comes back to
  commit() {
    clearTimeout(this.timer)
    this.timer = 0
    const f = this.field()
    if (!f || !this.stable) return
    if (this.group) {
      this.group = false
      this.groupSolo = false
      this.kind = null
      this.stable = { html: snapshotHtml(f), sel: this.selNow() }
      // a step that ended where it began (typed and taken out again, or only the package's own bookkeeping)
      if (this.undoStack.at(-1)?.html === this.stable.html) this.undoStack.pop()
    }
  }
  boundary() {
    if (this.group) this.commit()
  }
  // the next change is a step of its own, and so is whatever follows it
  solo() {
    this.begin()
    this.boundary()
    this.soloNext = true
  }
  refreshSel() {
    if (!this.group && !this.restoring && this.stable && !this.formula) {
      const s = this.selNow()
      if (s) this.stable.sel = s
    }
  }
  beforeInput(e) {
    if (this.restoring || this.formula) return
    const t = e.inputType || ''
    if (t === 'historyUndo' || t === 'historyRedo') return
    this.begin()
    const kind = t.startsWith('delete') ? 'delete' : 'insert'
    const own = /^(insertParagraph|insertLineBreak|insertFromPaste|insertFromDrop|deleteByCut|insertReplacementText)$/.test(t)
    const wordEnd = t === 'insertText' && /^\s$/.test(e.data || '') && this.kind === 'insert' && !this.lastWasSpace
    if (this.group && (this.groupSolo || own || wordEnd || kind !== this.kind)) this.commit()
    this.refreshSel()
    if (own) this.soloNext = true
    this.pendingKind = kind
    this.lastWasSpace = t === 'insertText' && /^\s$/.test(e.data || '')
  }
  keyDown(e) {
    if (this.restoring) return
    this.begin()
    if (this.formula) {
      // in a formula, a step ends at a move, and after an operator or a relation (x+1 = 3 undoes in pieces)
      if (/^(Arrow|Home|End|Page|Tab|Enter)/.test(e.key) || selectAllKey(e)) this.formulaCommit()
      else if (/^[+\-=<>,*/]$/.test(e.key)) this.formulaBreak = true
      return
    }
    if (/^(Arrow|Home|End|Page)/.test(e.key) || e.key === 'Tab' || e.key === 'Enter' || (this.group && this.groupSolo && !/^(Meta|Control|Shift|Alt)$/.test(e.key))) this.boundary()
    if (e.key === 'Tab' && !e.shiftKey) this.soloNext = true
    if (!this.group) this.refreshSel()
  }

  changed(mutations) {
    if (this.restoring || !this.stable) return
    const f = this.field()
    if (!f) return
    const stub = this.openStub()
    if (stub) return this.formulaChanged(stub, mutations)
    if (this.formula) {
      // the formula was closed: everything done in it is one step
      this.formula = null
      this.soloNext = true
    }
    // while a step is being typed nothing has to be compared: the snapshot is taken when it ends
    if (!this.group && snapshotHtml(f) === this.stable.html) return
    if (!this.group) {
      this.push(this.undoStack, this.stable)
      this.redoStack = []
      this.group = true
      this.kind = this.pendingKind || 'insert'
      this.groupSolo = this.soloNext
      this.soloNext = false
    }
    this.pendingKind = null
    clearTimeout(this.timer)
    // a step of its own ends right after the package's follow-up work for it (it makes pasted or closed formulas
    // clickable and hands the answer over a moment later), and in any case at the next key
    this.timer = setTimeout(() => this.commit(), this.groupSolo ? 40 : PAUSE)
  }
  push(stack, entry) {
    stack.push(entry)
    if (stack.length > LIMIT) stack.shift()
  }

  // ---- formula steps
  formulaChanged(stub) {
    if (!this.formula || this.formula.stub !== stub) {
      // a formula was opened: the text typed before it is a step of its own
      if (this.group) {
        this.group = false
        clearTimeout(this.timer)
        this.timer = 0
        const f = this.field()
        this.stable = { html: snapshotHtml(f), sel: this.stable.sel }
      }
      const img = stub.previousElementSibling
      const initial = img && img.nodeName === 'IMG' ? img.getAttribute('data-latex') || img.getAttribute('alt') || '' : ''
      this.formula = { stub, undo: [], redo: [], stable: initial, group: false, timer: 0, restoring: 0 }
    }
    const fm = this.formula
    if (fm.restoring) return
    const eq = stub.querySelector('[data-testid="equation-editor"]')
    if (!eq) return
    const latex = eq.getAttribute('data-latex') ?? ''
    if (latex === fm.stable) return
    if (!fm.group) {
      this.push(fm.undo, fm.stable)
      fm.redo = []
      fm.group = true
    }
    clearTimeout(fm.timer)
    if (this.formulaBreak) {
      this.formulaBreak = false
      this.formulaCommit()
    } else fm.timer = setTimeout(() => this.formulaCommit(), FORMULA_PAUSE)
  }
  formulaCommit() {
    const fm = this.formula
    if (!fm) return
    clearTimeout(fm.timer)
    if (!fm.group) return
    fm.group = false
    const eq = fm.stub.querySelector('[data-testid="equation-editor"]')
    if (eq) fm.stable = eq.getAttribute('data-latex') ?? fm.stable
  }
  setFormulaLatex(latex) {
    const fm = this.formula
    const field = fm.stub.querySelector('.math-editor-latex-field')
    if (!field) return false
    fm.restoring++
    // the way the formula's own LaTeX field is typed in: the package updates the formula from it
    const setter = Object.getOwnPropertyDescriptor(this.win.HTMLTextAreaElement.prototype, 'value').set
    setter.call(field, latex)
    field.dispatchEvent(new this.win.Event('input', { bubbles: true }))
    fm.stable = latex
    setTimeout(() => setTimeout(() => fm.restoring--, 0), 0)
    return true
  }
  formulaStep(from, to) {
    this.formulaCommit()
    const fm = this.formula
    const latex = fm[from].pop()
    if (latex === undefined) return false
    this.push(fm[to], fm.stable)
    return this.setFormulaLatex(latex)
  }

  // ---- undo and redo
  step(kind) {
    this.begin()
    if (this.openStub()) {
      if (!this.formula) this.formulaChanged(this.openStub())
      return kind === 'undo' ? this.formulaStep('undo', 'redo') : this.formulaStep('redo', 'undo')
    }
    this.commit()
    const from = kind === 'undo' ? this.undoStack : this.redoStack
    const to = kind === 'undo' ? this.redoStack : this.undoStack
    const entry = from.pop()
    if (!entry || !this.stable) return false
    this.push(to, { html: this.stable.html, sel: this.selNow() || this.stable.sel })
    this.restore(entry)
    return true
  }
  undo() {
    return this.step('undo')
  }
  redo() {
    return this.step('redo')
  }
  restore(entry) {
    const f = this.field()
    if (!f) return
    this.restoring++
    const sel = this.doc.getSelection()
    const h = this.handle?.()
    if (h?.setValue) h.setValue(entry.html)
    else {
      f.innerHTML = entry.html
      f.dispatchEvent(new this.win.InputEvent('input', { bubbles: true }))
    }
    if (this.doc.activeElement !== f) f.focus({ preventScroll: true })
    placeSelection(f, sel, entry.sel)
    // the package makes the formulas clickable again and hands the answer over two turns later
    setTimeout(() => setTimeout(() => setTimeout(() => {
      const g = this.field()
      if (g) {
        placeSelection(g, this.doc.getSelection(), entry.sel)
        this.stable = { html: snapshotHtml(g), sel: entry.sel }
      }
      this.group = false
      this.restoring--
      this.onRestore?.()
    }, 0), 0), 0)
  }
}

// container: the element the editor was made in; handle(): the editor's handle (makeRichText's ref.current)
export function attach(container, handle, { onRestore } = {}) {
  const h = new EditorHistory(container, handle)
  h.onRestore = onRestore
  histories.set(container, h)
  container.dqHistory = h // for the browser tests
  return h
}

// ---------------------------------------------------------------- the page's listeners
const inFormula = (el) => Boolean(el?.closest?.('.math-editor'))
const formulaField = (el) => el?.closest?.('.math-editor')?.querySelector('.math-editor-equation-field')
// MathQuill shows a selection as one span around what is selected: all of the formula is selected (or it is
// empty) when that span is all there is
export function wholeFormulaSelected(box) {
  const root = box?.querySelector('.mq-root-block')
  if (!root) return false
  const kids = [...root.children].filter((c) => !c.classList.contains('mq-cursor'))
  return kids.length === 0 || (kids.length === 1 && kids[0].classList.contains('mq-selection'))
}

export function install(doc = document) {
  const win = doc.defaultView
  if (win.__dqEditHistory) return
  win.__dqEditHistory = true

  const stop = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }

  // The figure or the graph builder, open over the page. Its undo is its own, wherever the focus is: the browser
  // keeps one undo history for the whole page, so with the focus on nothing (a button that has just gone), or in a
  // name field with nothing left to undo, its own Ctrl+Z takes words out of the answer behind the builder.
  const builder = () => doc.querySelector('.fig-modal:not(.closing)')
  const toBuilder = (kind) => builder().dispatchEvent(new win.CustomEvent('dq-history', { detail: kind }))
  // a field of something else that lies over the builder: the ⌘K palette
  const ownField = (el) => /^(INPUT|TEXTAREA)$/.test(el?.tagName) && !builder().contains(el) && !el.closest('.editor-host')

  // before anything else on the page (window, capture): the editors' undo, redo and select-all
  win.addEventListener(
    'keydown',
    (e) => {
      const h = historyFor(e.target)
      const kind = historyKey(e)
      if (kind && builder()) {
        if (ownField(e.target)) return
        stop(e)
        toBuilder(kind)
        return
      }
      if (kind && h && (h.field()?.contains(e.target) || inFormula(e.target))) {
        stop(e)
        h[kind]()
        return
      }
      if (!h) return
      if (selectAllKey(e)) {
        if (inFormula(e.target)) {
          const box = formulaField(e.target)
          // the formula selects itself (its own key); when all of it is selected already, the whole answer
          if (e.target.classList?.contains('math-editor-latex-field') || !wholeFormulaSelected(box)) return
          stop(e)
          box?.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }))
          const f = h.field()
          if (f) {
            f.focus({ preventScroll: true })
            doc.getSelection().selectAllChildren(f)
          }
          return
        }
        const f = h.field()
        if (f && f.contains(e.target)) {
          stop(e)
          doc.getSelection().selectAllChildren(f)
        }
      }
    },
    true,
  )
  // anywhere else, the browser's own undo: the editor package would cancel it from its listener on window
  doc.addEventListener('keydown', (e) => {
    if (historyKey(e) && !historyFor(e.target)) e.stopPropagation()
  })
  // Edit > Undo / Redo from the menu
  doc.addEventListener(
    'beforeinput',
    (e) => {
      if (e.inputType !== 'historyUndo' && e.inputType !== 'historyRedo') return
      const h = historyFor(e.target)
      if (builder() && (h || builder().contains(e.target))) {
        stop(e)
        return toBuilder(e.inputType === 'historyUndo' ? 'undo' : 'redo')
      }
      if (!h) return
      stop(e)
      h[e.inputType === 'historyUndo' ? 'undo' : 'redo']()
    },
    true,
  )
  doc.addEventListener(
    'input',
    (e) => {
      if ((e.inputType === 'historyUndo' || e.inputType === 'historyRedo') && historyFor(e.target)) e.stopPropagation()
    },
    true,
  )
  // the undo and redo buttons of the formula toolbar
  doc.addEventListener(
    'mousedown',
    (e) => {
      const b = e.target?.closest?.('[data-testid="math-toolbar"] [data-testid="undo"], [data-testid="math-toolbar"] [data-testid="redo"]')
      const h = b && historyFor(b)
      if (!h) return
      stop(e)
      h[b.dataset.testid]()
    },
    true,
  )

  const onCopy = (e) => {
    const h = historyFor(e.target)
    if (!h || !e.clipboardData) return
    const t = e.target
    if (inFormula(t)) {
      // the formula's hidden textarea holds the selected LaTeX; the LaTeX field (when shown) copies as any field
      if (t.closest('.math-editor-latex-field') || t.classList?.contains('math-editor-latex-field')) return
      // all of it selected: the formula's LaTeX (MathQuill fills its textarea with the selection a moment late)
      const box = formulaField(t)
      const all = box && wholeFormulaSelected(box) && box.querySelector('.mq-selection')
      const tex = (all ? box.closest('[data-testid="equation-editor"]')?.getAttribute('data-latex') : '') || t.value || ''
      if (!tex) return
      e.clipboardData.setData('text/plain', tex)
      e.preventDefault() // the formula itself still takes a cut selection out
      return
    }
    const f = h.field()
    const sel = doc.getSelection()
    if (!f || !sel.rangeCount || sel.isCollapsed || !f.contains(sel.anchorNode) || !f.contains(sel.focusNode)) return
    const { text, html } = copyData(sel.getRangeAt(0).cloneContents(), doc)
    e.clipboardData.setData('text/plain', text)
    e.clipboardData.setData('text/html', html)
    e.preventDefault()
    if (e.type === 'cut') {
      h.solo()
      doc.execCommand('delete')
    }
  }
  doc.addEventListener('copy', onCopy, true)
  doc.addEventListener('cut', onCopy, true)

  // the caret's place before a change made without a key (a click, a selection by mouse)
  doc.addEventListener('selectionchange', () => {
    const h = historyFor(doc.activeElement)
    if (h) h.refreshSel()
  })
}
