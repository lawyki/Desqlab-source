// LaTeX typed by hand in a formula box. The box (MathQuill) knows a command only once a space or Enter follows it, and
// takes every { for a bracket of its own. So "\sqrt" followed by Enter was handed over as a command without its
// argument, which cannot be drawn, and \sqrt{x+5} came out with the braces under the root. Here:
//   - a command that is still being typed is finished before the formula closes, however it closes
//   - { after a command, ^ or _ goes into its place, and } comes out of it: \frac{1}{2}, x^{12}
//   - the _ and ^ of a sum or an integral go to the places it already has: \int_0^1, \sum_{k=1}^{n}
//   - _ twice puts a brace under what stands to the left, back to the last =, or under what is selected, and the
//     writing goes on in its label (the brace itself: server/editor-underbrace.js)
//   - \{ is a brace, and \left( and \right) are the brackets that the box fits to size by itself
const press = (node, key, code) => node.dispatchEvent(new KeyboardEvent('keydown', { key, code: key, keyCode: code, which: code, bubbles: true, cancelable: true }))
const TAB = ['Tab', 9]
const BACK = ['Backspace', 8]

const typed = (field) => field.querySelector('.mq-latex-command-input.mq-hasCursor') || field.querySelector('.mq-latex-command-input')
const placeOf = (field) => field.querySelector('.mq-cursor')?.parentElement
// an empty place that a command waits to have filled (not between brackets, where a brace is a brace)
function waits(place) {
  if (!place || place.classList.contains('mq-root-block') || place.closest('.mq-latex-command-input')) return false
  if (place.previousElementSibling?.classList.contains('mq-paren') || place.nodeName === 'TD') return false
  return [...place.childNodes].every((n) => (n.nodeType === 3 ? !/[^\s\u200b]/.test(n.data) : n.classList.contains('mq-cursor')))
}

// the formula box around a node: its field, and MathQuill's textarea that hears the keys
const partsOf = (node) => {
  const field = node?.closest?.('.math-editor-equation-field')
  const keys = field?.querySelector('textarea')
  return keys ? { field, keys } : null
}
// finishes the command that is being typed in a box (what partsOf gives); true when a place now waits to be filled
export function finish(b) {
  if (!b || !typed(b.field)) return false
  press(b.keys, ...TAB)
  return waits(placeOf(b.field))
}
// the same for the formula that is open inside an element
export const finishIn = (root) => finish(partsOf(root.querySelector('.math-editor-equation-field')))
const erase = (b, n) => {
  for (; n > 0; n--) press(b.keys, ...BACK)
}

// Has MathQuill the brace? (another version of the editor package may be served without it)
const boxOf = (b) => globalThis.MathQuill?.getInterface?.(2)?.(b.field)
// The second _ straight after the first. The first one has already gone into an index: "new", an empty one that is taken
// back; "old", the index that the letter had (x_n); "picked", one that swallowed what was selected.
function brace(b, was) {
  const mf = boxOf(b)
  if (!mf?.cmd) return false
  if (was === 'new') erase(b, 1)
  if (was === 'old') press(b.keys, ...TAB)
  // still in an index (x_n): the brace goes under the whole, not under the n
  for (let i = 0; was !== 'picked' && i < 6 && placeOf(b.field)?.matches('.mq-sub, .mq-sup, .mq-sup-inner'); i++) press(b.keys, ...TAB)
  mf.cmd('\\underbraceleft')
  return true
}

// Once for the page, for every editor on it, now and later. Before public/doublespace.js: what closes a formula there
// is an Escape, and that is heard here first.
export function attach(doc) {
  const braced = new WeakSet()
  const limits = new WeakSet() // the places of a sum or an integral that _ or ^ led to
  let index = null // { field, was }: the last key was a _ that began an index
  doc.addEventListener('keydown', (e) => {
    const b = partsOf(e.target)
    if (!b) return
    if (/^(Shift|AltGraph|CapsLock)$/.test(e.key)) return
    const first = index
    index = null
    if (e.key === '_' && e.isTrusted && !e.isComposing && !e.repeat) {
      const place = placeOf(b.field)
      if (first?.field === b.field && place?.matches('.mq-sub') && brace(b, first.was === 'picked' ? 'picked' : waits(place) ? 'new' : 'old')) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      if (!typed(b.field) && !place?.closest('.mq-text-mode')) index = { field: b.field, was: b.field.querySelector('.mq-selection') ? 'picked' : '' }
    }
    if (e.key === 'Escape') return void finish(b)
    if (e.key.length !== 1 || !e.isTrusted || e.isComposing) return
    const command = typed(b.field)
    const name = command ? command.textContent.replace(/[^A-Za-z]/g, '') : ''
    if (command && !name && /[{}]/.test(e.key)) return erase(b, 1) // \{ : the brace itself is typed next
    if (/^(left|right)$/.test(name) && !/[A-Za-z]/.test(e.key)) {
      erase(b, name.length + 1)
      if (e.key !== ' ') return
    }
    if (e.key === '{') {
      if (command) finish(b)
      const place = placeOf(b.field)
      if (!waits(place)) return
      braced.add(place)
    } else if (e.key === '}') {
      if (command) finish(b)
      let place = placeOf(b.field)
      while (place && b.field.contains(place) && !braced.has(place)) place = place.parentElement
      if (!place || !braced.has(place)) return
      // out of what stands inside it first: \sqrt{x^2}
      for (let i = 0; i < 12 && place.contains(placeOf(b.field)); i++) press(b.keys, ...TAB)
      braced.delete(place)
    } else if (e.key === '_' || e.key === '^') {
      if (/^(int|sum|prod|coprod|oint)$/.test(name)) finish(b)
      let place = placeOf(b.field)
      const one = limits.has(place) && !braced.has(place) && place.querySelectorAll(':scope > :not(.mq-cursor)').length === 1 // \int_0^
      const own = waits(place) && place.closest('.mq-int, .mq-large-operator')
      if (!own && !(one && e.key === '^')) return
      if (e.key === '^' && !limits.has(place)) {
        // from the lower place, empty (\int^1) or done, to the upper one
        if (!place.closest('.mq-sup, .mq-to')) press(b.keys, ...TAB)
      } else if (one) press(b.keys, ...TAB)
      place = placeOf(b.field)
      limits.add(place)
    } else return
    e.preventDefault()
    e.stopPropagation()
  }, true)
  // a press beside it closes the formula too: this is heard before the focus goes, and so before the editor hears it
  doc.addEventListener('pointerdown', (e) => {
    const b = partsOf(doc.querySelector('.math-editor-equation-field .mq-latex-command-input'))
    if (b && !b.field.contains(e.target)) finish(b)
  }, true)
  // The focus goes without a press: Search opens (Ctrl+K), or another window comes to the front. The editor would close
  // on what it knew before the command was finished, and it hears of changes only while it has the focus. So it gets the
  // focus back for the moment that takes, and closes after that.
  doc.addEventListener('focusout', (e) => {
    const b = partsOf(e.target)
    if (!b || e.target !== b.keys || !typed(b.field)) return
    e.stopImmediatePropagation()
    setTimeout(() => {
      if (!b.keys.isConnected) return
      const to = doc.activeElement
      if (to !== b.keys) b.keys.focus({ preventScroll: true })
      finish(b)
      setTimeout(() => {
        if (to !== b.keys && to !== doc.activeElement) to.focus({ preventScroll: true })
        else b.keys.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      })
    })
  }, true)
}
