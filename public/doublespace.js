// Two spaces open a formula while writing, and two spaces close it again. Ctrl+E closes an open formula too.
//
// The rules, exactly:
//   In text      a space typed where the character before the caret is already a space types nothing and opens a
//                formula there. The space that was there stays ("is " + formula). Only at the very start of a line
//                is that space taken away, so a line that begins with a formula is not indented by it.
//   In a formula the first space is an ordinary space. A second space straight after it takes the first one back
//                out and closes the formula, with one space after it and the caret behind that space, ready for the
//                next word. A space that is already there is used instead of a second one, and none is put before
//                . , ; : ! ? ) ]. An empty formula just closes: nothing is added, the text is as it was.
//   Ctrl+E       in an open formula closes it (caret right after the formula, no space), instead of falling through
//                to the browser (Chrome: the address bar search).
// A held-down space never opens or closes anything. Nothing here keeps state between keys except "the last key in
// this formula was a space", so a click, an arrow key or any other key in between makes the next space a first one.
//
// Also here, because the space after a formula makes it common: a line that ends in a formula and a space keeps
// the line break after it when it is saved (keepLineBreaks).
//
// One listener on the document, before the editor's own: the editor package (rich-text-editor 8.13.0) is driven
// through the keys it already understands (Ctrl+E opens, Escape closes), so its own bookkeeping (undo history,
// the saved answer, the toolbar) runs as it does for those keys.

const SPACES = '  '
const isSpace = (ch) => ch !== undefined && ch !== '' && SPACES.includes(ch)
const NO_SPACE_BEFORE = '.,;:!?)]'
const BLOCK = /^(DIV|P|LI|UL|OL|TABLE|H[1-6])$/

// the nearest sibling before/after a node that is not an empty text node
const sibling = (node, dir) => {
  let n = node
  while (n && n.nodeType === 3 && n.data === '') n = n[dir]
  return n || null
}

// The space just before a collapsed caret: { node, index } of that character, or null when the caret does not
// follow a space in the text of its own line.
export function spaceBefore(container, offset) {
  let node
  if (container.nodeType === 3) {
    if (offset > 0) return isSpace(container.data[offset - 1]) ? { node: container, index: offset - 1 } : null
    node = sibling(container.previousSibling, 'previousSibling')
  } else {
    node = sibling(container.childNodes[offset - 1] || null, 'previousSibling')
  }
  if (!node || node.nodeType !== 3) return null
  return isSpace(node.data.at(-1)) ? { node, index: node.data.length - 1 } : null
}

// Is this character the first thing on its line? (nothing before it in its text node, and before that the start
// of the editor or of a block, a line break, or a block)
export function atLineStart(node, index) {
  if (index !== 0) return false
  const prev = sibling(node.previousSibling, 'previousSibling')
  if (!prev) return true
  return prev.nodeType === 1 && (prev.nodeName === 'BR' || BLOCK.test(prev.nodeName))
}

// Where the caret goes after a formula closed by two spaces, and what has to be written for it:
// { insert: 'node' | 'text' | null, node, offset }.
//   'node'  a new text node with one space goes right after the formula, the caret behind it
//   'text'  one space goes to the front of the text node that follows, the caret behind it
//   null    nothing is written: the space that is already there is used (offset 1), or punctuation follows (offset 0)
export function spaceAfterPlan(img) {
  // empty text nodes between the formula and what follows are not in the way
  while (img.nextSibling && img.nextSibling.nodeType === 3 && img.nextSibling.data === '') img.nextSibling.remove()
  const next = img.nextSibling
  if (!next || next.nodeType !== 3) return { insert: 'node' }
  const first = next.data[0]
  if (isSpace(first)) return { insert: null, node: next, offset: 1 }
  if (NO_SPACE_BEFORE.includes(first)) return { insert: null, node: next, offset: 0 }
  return { insert: 'text', node: next, offset: 1 }
}

// The space the first key press put just left of the formula field's cursor, or null. In maths MathQuill draws a
// space as a <span> holding one no-break space; inside \text{…} it is a character of a text node.
export function mathSpaceBeforeCursor(field) {
  const cursor = field.querySelector('.mq-cursor')
  const prev = cursor?.previousSibling
  if (!prev) return null
  if (prev.nodeType === 1) return prev.nodeName === 'SPAN' && prev.childElementCount === 0 && prev.textContent === ' ' ? prev : null
  return prev.nodeType === 3 && isSpace(prev.data.at(-1)) ? prev : null
}

// The space left after a formula must not cost the line break that follows it. When the editor package hands the
// answer over it turns each block (a line the browser made on Enter) into a <br> before it, except when what
// stands before the block is a text node of spaces only: then the two lines are saved as one. A <br> between
// the two says the same on screen and is always saved. Returns how many were put in.
export function keepLineBreaks(editor) {
  let n = 0
  const walker = editor.ownerDocument.createTreeWalker(editor, 4) // text nodes
  const found = []
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    if (t.data === '' || /[^\s\u00a0]/.test(t.data)) continue
    if (t.parentNode.closest?.('.math-editor-wrapper')) continue
    const next = sibling(t.nextSibling, 'nextSibling')
    if (next && next.nodeType === 1 && (next.nodeName === 'DIV' || next.nodeName === 'P')) found.push(next)
  }
  for (const block of found) {
    block.before(editor.ownerDocument.createElement('br'))
    n++
  }
  return n
}

const plainSpace = (e) => (e.key === ' ' || e.code === 'Space') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing
const modifierOnly = (e) => ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'AltGraph'].includes(e.key)
const key = (target, k, init = {}) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }))
const stop = (e) => {
  e.preventDefault()
  e.stopPropagation()
}

// Wires the keys up on a document. enabled(): is the double space on (Ctrl+E closing a formula always is).
// Returns a function that takes the listeners off again.
export function attach(doc, { enabled = () => true } = {}) {
  const win = doc.defaultView
  let armed = null // the formula part (field or LaTeX box) where the last key was a plain space
  let own = false // a key this module sends itself is passing through

  const setCaret = (node, offset) => {
    const range = doc.createRange()
    range.setStart(node, offset)
    range.collapse(true)
    const sel = win.getSelection()
    sel.removeAllRanges()
    sel.addRange(range)
  }
  const send = (fn) => {
    own = true
    try {
      fn()
    } finally {
      own = false
    }
  }
  // The editor hears of a change it did not make itself: it saves the answer and keeps its undo history in step
  // (a snapshot it had waiting from before the formula would otherwise land on top of the newer one). It notes
  // where the caret is on every key, and an undo puts the caret back there: the bare Shift is that note.
  const changed = (editor) => {
    keepLineBreaks(editor)
    send(() => key(editor, 'Shift', { code: 'ShiftLeft', keyCode: 16, which: 16 }))
    editor.dispatchEvent(new win.InputEvent('input', { bubbles: true }))
  }

  // ---- in text: a space after a space opens a formula
  function openFromText(e, editor) {
    const sel = win.getSelection()
    if (!sel || sel.rangeCount !== 1 || !sel.isCollapsed) return
    const range = sel.getRangeAt(0)
    if (!editor.contains(range.startContainer)) return
    const at = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentNode
    if (at.closest('.math-editor-wrapper')) return
    const space = spaceBefore(range.startContainer, range.startOffset)
    if (!space) return // an ordinary first space
    stop(e)
    if (e.repeat) return // a held-down space types one space and nothing more
    let removed = false
    if (atLineStart(space.node, space.index)) {
      const { node } = space
      const parent = node.parentNode
      if (node.data.length === 1) {
        const index = [...parent.childNodes].indexOf(node)
        const before = sibling(node.previousSibling, 'previousSibling')
        const after = sibling(node.nextSibling, 'nextSibling')
        node.remove()
        // The space was all its line had. The line stays a line without it, the way the browser keeps an empty
        // line: with a <br> of its own (so it is still there if the formula is closed empty).
        const lineEnds = !after || (after.nodeType === 1 && BLOCK.test(after.nodeName))
        if (lineEnds && (before || parent !== editor)) parent.insertBefore(doc.createElement('br'), parent.childNodes[index] || null)
        setCaret(parent, index)
      } else {
        node.deleteData(0, 1)
        setCaret(node, 0)
      }
      removed = true
    }
    if (!removed) watchPeriod(editor, space.node, space.index)
    send(() => key(editor, 'e', { code: 'KeyE', ctrlKey: true, keyCode: 69, which: 69 }))
    if (removed) changed(editor)
  }

  // ---- macOS "Add period with double-space"
  // The system turns the space before a second space into ". ", whatever the page did with the key itself. In the
  // editors two spaces mean a formula, so that period is never wanted (lawyki: "always away"). It is refused as it
  // comes (beforeinput), and if a browser puts it in anyway, it is taken out again next to the space it replaced.
  const PERIOD = /^\.[\s ]$/
  let watched = null // { editor, node, index, until }: the space a double space just used
  function watchPeriod(editor, node, index) {
    watched = { editor, node, index, char: node.data[index] || ' ', until: Date.now() + 1500 }
  }
  const inEditor = (t) => t?.closest?.('.rich-text-editor')
  function onBeforeInput(e) {
    if (e.inputType !== 'insertText' && e.inputType !== 'insertReplacementText') return
    if (!inEditor(e.target) || !PERIOD.test(e.data || '')) return
    e.preventDefault()
  }
  function takePeriodOut() {
    const w = watched
    if (!w || Date.now() > w.until || !w.node.isConnected) return
    const d = w.node.data
    // "word␣" became "word.␣" (or "word. " before the formula): the period goes, the space stays
    for (const i of [w.index, w.index - 1]) {
      if (i >= 0 && d[i] === '.' && isSpace(d[i + 1])) {
        const sel = win.getSelection()
        const caretHere = sel?.focusNode === w.node && sel.focusOffset >= i
        w.node.replaceData(i, 2, w.char) // the space as it was (a no-break one at the end of a line)
        if (caretHere) setCaret(w.node, i + 1)
        watched = null
        changed(w.editor)
        return true
      }
    }
    return false
  }
  function onPeriodInput(e) {
    if (e.inputType !== 'insertText' && e.inputType !== 'insertReplacementText') return
    if (!inEditor(e.target)) return
    if (PERIOD.test(e.data || '')) {
      if (takePeriodOut()) return
      // not next to a double space we know of: put the space it replaced back in place of ". "
      const sel = win.getSelection()
      const n = sel?.focusNode
      const at = sel?.focusOffset ?? 0
      if (n?.nodeType === 3 && at >= 2 && n.data[at - 2] === '.' && isSpace(n.data[at - 1])) {
        n.replaceData(at - 2, 2, at === n.data.length && !n.nextSibling ? '\u00a0' : ' ')
        setCaret(n, at - 1)
        changed(inEditor(e.target))
      }
    }
  }

  // ---- in a formula: the parts of the open formula box around a node
  function boxOf(node) {
    const box = node.closest?.('.math-editor')
    const stub = box?.closest('.math-editor-wrapper')
    const editor = stub?.closest('.rich-text-editor')
    if (!box || !stub || !editor) return null
    const img = stub.previousElementSibling
    return {
      box,
      stub,
      editor,
      img: img && img.nodeName === 'IMG' ? img : null,
      field: box.querySelector('.math-editor-equation-field'),
      latex: box.querySelector('.math-editor-latex-field'),
    }
  }
  const formulaEmpty = (b) => {
    const root = b.field?.querySelector('.mq-root-block')
    return root ? root.classList.contains('mq-empty') : !(b.latex?.value || '').trim()
  }

  // closes the open formula the way Escape does (caret right after it); returns its picture, or null when it was
  // empty and is gone
  function close(b, from) {
    const empty = formulaEmpty(b)
    send(() => key(from, 'Escape', { code: 'Escape', keyCode: 27, which: 27 }))
    if (b.stub.isConnected) return undefined // the editor did not close it: leave everything as it is
    const img = b.img
    // an emptied formula leaves no picture behind (the editor decides this on what it knew one key earlier)
    if (img?.isConnected && (empty || !(img.getAttribute('alt') || '').trim())) {
      const parent = img.parentNode
      const index = [...parent.childNodes].indexOf(img)
      const before = sibling(img.previousSibling, 'previousSibling')
      img.remove()
      // back in the text it was opened from, when there is one
      if (before && before.nodeType === 3) setCaret(before, before.data.length)
      else setCaret(parent, index)
    }
    if (doc.activeElement !== b.editor) {
      const sel = win.getSelection()
      const keep = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null
      b.editor.focus()
      if (keep && b.editor.contains(keep.startContainer)) {
        sel.removeAllRanges()
        sel.addRange(keep)
      }
    }
    return img?.isConnected ? img : null
  }

  function closeWithSpace(b, from) {
    const img = close(b, from)
    if (img === undefined) return
    if (img) {
      const plan = spaceAfterPlan(img)
      if (plan.insert === 'node') {
        // at the end of a line a plain space would not show, so it is a no-break space, as the browser types it
        const text = doc.createTextNode(' ')
        img.after(text)
        setCaret(text, 1)
        watchPeriod(b.editor, text, 0)
      } else {
        if (plan.insert === 'text') plan.node.insertData(0, ' ')
        setCaret(plan.node, plan.offset)
        if (plan.node.nodeType === 3) watchPeriod(b.editor, plan.node, Math.max(0, plan.offset - 1))
      }
    }
    changed(b.editor)
  }

  function inFormula(e, b) {
    const target = e.target
    // Ctrl+E closes the formula it opened
    if (e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'e') {
      stop(e)
      armed = null
      if (!e.repeat) {
        close(b, target)
        changed(b.editor)
      }
      return
    }
    if (!enabled()) return
    if (!plainSpace(e)) {
      if (!modifierOnly(e)) armed = null
      return
    }
    const part = b.latex && b.latex.contains(target) ? b.latex : b.field
    if (!part) return
    if (armed !== part) {
      // a first space: it is typed as usual
      armed = e.repeat ? null : part
      return
    }
    if (e.repeat) return stop(e) // held down after the first: nothing more is typed
    armed = null
    if (part === b.latex) {
      const { value, selectionStart: at, selectionEnd: end } = b.latex
      if (at !== end || at < 1 || value[at - 1] !== ' ') {
        armed = part // the first space is not there (the field changed under it): this one is a first space again
        return
      }
      stop(e)
      const setter = Object.getOwnPropertyDescriptor(win.HTMLTextAreaElement.prototype, 'value').set
      setter.call(b.latex, value.slice(0, at - 1) + value.slice(at))
      b.latex.dispatchEvent(new win.Event('input', { bubbles: true }))
      return closeWithSpace(b, b.latex)
    }
    const space = mathSpaceBeforeCursor(b.field)
    if (!space) {
      armed = part // the first key did something else than type a space (it ended a command, say)
      return
    }
    stop(e)
    send(() => key(target, 'Backspace', { code: 'Backspace', keyCode: 8, which: 8 }))
    closeWithSpace(b, b.field)
  }

  function onKeyDown(e) {
    if (own || e.defaultPrevented) return
    const target = e.target
    if (!target?.closest) return
    const b = boxOf(target)
    if (b) return inFormula(e, b)
    armed = null
    if (!enabled() || !plainSpace(e)) return
    const editor = target.closest('.rich-text-editor')
    if (editor && editor === target && editor.isContentEditable) openFromText(e, editor)
  }
  const disarm = () => (armed = null)
  // every change in an editor, before the editor reads its content to save it
  const onInput = (e) => {
    const editor = e.target?.closest?.('.rich-text-editor')
    if (editor && editor === e.target) keepLineBreaks(editor)
  }

  doc.addEventListener('keydown', onKeyDown, true)
  doc.addEventListener('mousedown', disarm, true)
  doc.addEventListener('focusout', disarm, true)
  doc.addEventListener('input', onInput, true)
  doc.addEventListener('beforeinput', onBeforeInput, true)
  doc.addEventListener('input', onPeriodInput, true)
  return () => {
    doc.removeEventListener('beforeinput', onBeforeInput, true)
    doc.removeEventListener('input', onPeriodInput, true)
    doc.removeEventListener('input', onInput, true)
    doc.removeEventListener('keydown', onKeyDown, true)
    doc.removeEventListener('mousedown', disarm, true)
    doc.removeEventListener('focusout', disarm, true)
  }
}
