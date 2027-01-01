// LaTeX typed by hand in a formula box. MathQuill knows a command only after a space or Enter, and takes { for a bracket.
//   - a half-typed command is finished before the formula closes, however it closes
//   - { after a command, ^ or _ goes into its place, and } comes out of it: \frac{1}{2}, x^{12}
//   - the _ and ^ of a sum or an integral go to the places it already has: \int_0^1
//   - _ twice puts a brace under what stands to the left or is selected (server/editor-underbrace.js)
//   - \{ is a brace, and \left( and \right) are the box's own brackets
//   - = := < > end the index, power, root or fraction that is being typed: v_0=15, x^2<9. Who wants them in there writes
//     { } or steps back in with an arrow
//   - sqrt(…) is a root, as in the calculator, and its ) comes out of it
//   - ^deg and a space are the degree mark, one sign: 30^deg is 30°. Until the space it is an ordinary exponent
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

// sqrt( typed as a word: the root, and the place under it
function root(b) {
  const at = b.field.querySelector('.mq-cursor')
  let [word, n] = ['', at?.previousElementSibling]
  for (; n?.matches('var') && word.length < 4; n = n.previousElementSibling) word = n.textContent + word
  const mf = word === 'sqrt' && !at.closest('.mq-text-mode') && boxOf(b)
  if (!mf?.cmd) return null
  erase(b, 4)
  mf.cmd('\\sqrt')
  return placeOf(b.field)
}

// ^deg and a space, in any MathQuill field (mf is its interface): true when the exponent has become the sign °
export function degreeMark(el, mf) {
  const cursor = el.querySelector('.mq-cursor')
  const place = cursor?.parentElement
  if (!place?.matches('.mq-sup') || cursor.nextElementSibling || place.textContent.replace(/\u200b/g, '') !== 'deg' || place.closest('.mq-supsub')?.parentElement?.matches('.mq-int') || !mf?.cmd) return false
  mf.keystroke('Backspace Backspace Backspace Backspace')
  mf.cmd('\\degree')
  return true
}

// Once for the page, for every editor on it, now and later. Before public/doublespace.js: what closes a formula there
// is an Escape, and that is heard here first.
export function attach(doc) {
  const braced = new WeakSet()
  const roots = new WeakSet() // opened with sqrt(
  const limits = new WeakSet() // the places of a sum or an integral that _ or ^ led to
  let index = null // { field, was }: the last key was a _ that began an index
  let stepped = null // the field whose place was entered with an arrow or a press
  const ENDS = '.mq-sub, .mq-sup, .mq-denominator, .mq-sqrt-stem'
  const leave = (b, key) => {
    for (let n = 0; n < 8; n++) {
      const place = placeOf(b.field)
      const cursor = place && b.field.querySelector('.mq-cursor')
      if (!place?.matches(ENDS) || cursor.nextElementSibling || !cursor.previousElementSibling || braced.has(place) || place.closest('.mq-int, .mq-large-operator')) return
      // lim x->0 and max x<3 are written in the index
      const base = place.matches('.mq-sub') && place.closest('.mq-supsub')?.previousElementSibling
      if (base && base.classList.contains('mq-operator-name') && /^[mxnp]$/.test(base.textContent)) return
      if (key === '>' && /^[-−]$/.test(cursor.previousElementSibling.textContent)) return
      press(b.keys, ...TAB)
      if (placeOf(b.field) === place) return
    }
  }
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
    if (/^(Arrow|Home|End)/.test(e.key)) stepped = b.field
    if (e.key.length !== 1 || !e.isTrusted || e.isComposing) return
    if (/^[_^/(]$/.test(e.key)) stepped = null
    const command = typed(b.field)
    if (/^[=:<>]$/.test(e.key) && !e.ctrlKey && !e.metaKey && stepped !== b.field && !command) leave(b, e.key)
    const name = command ? command.textContent.replace(/[^A-Za-z]/g, '') : ''
    if (command && !name && /[{}]/.test(e.key)) return erase(b, 1) // \{ : the brace itself is typed next
    if (/^(left|right)$/.test(name) && !/[A-Za-z]/.test(e.key)) {
      erase(b, name.length + 1)
      if (e.key !== ' ') return
    }
    if (e.key === ' ') {
      if (command || e.ctrlKey || e.metaKey || !degreeMark(b.field, boxOf(b))) return
    } else if (e.key === '(') {
      const place = !command && !typed(b.field) && root(b)
      if (!place) return
      roots.add(place)
    } else if (e.key === ')') {
      let place = placeOf(b.field)
      while (place && b.field.contains(place) && !roots.has(place) && !place.matches('.mq-paren + *')) place = place.parentElement
      if (!place || !roots.has(place)) return
      for (let i = 0; i < 12 && place.contains(placeOf(b.field)); i++) press(b.keys, ...TAB)
      roots.delete(place)
    } else if (e.key === '{') {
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
    stepped = e.target.closest?.('.math-editor-equation-field') || null
    const b = partsOf(doc.querySelector('.math-editor-equation-field .mq-latex-command-input'))
    if (b && !b.field.contains(e.target)) finish(b)
  }, true)
  // The focus goes without a press (Ctrl+K, another window). The editor hears of changes only while it has the focus, so it
  // gets it back for the moment that finishing the command takes, and closes after that.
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
