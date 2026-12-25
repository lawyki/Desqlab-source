// LaTeX typed by hand in a formula box. The box (MathQuill) knows a command only once a space or Enter follows it, and
// takes every { for a bracket of its own. So "\sqrt" followed by Enter was handed over as a command without its
// argument, which cannot be drawn, and \sqrt{x+5} came out with the braces under the root. Here:
//   - a command that is still being typed is finished before the formula closes, however it closes
//   - { after a command, ^ or _ goes into its place, and } comes out of it: \frac{1}{2}, x^{12}
//   - the _ and ^ of a sum or an integral go to the places it already has: \int_0^1, \sum_{k=1}^{n}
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

// host: what holds the editor, made once for the page. -> { finish }: finishes the command being typed; true when a place now waits
export function attach(host) {
  const braced = new WeakSet()
  const limits = new WeakSet() // the places of a sum or an integral that _ or ^ led to
  const parts = () => {
    const field = host.querySelector('.math-editor-equation-field')
    const keys = field?.querySelector('textarea')
    return keys ? { field, keys } : null
  }
  const finish = () => {
    const b = parts()
    if (!b || !typed(b.field)) return false
    press(b.keys, ...TAB)
    return waits(placeOf(b.field))
  }
  const erase = (b, n) => {
    for (; n > 0; n--) press(b.keys, ...BACK)
  }
  host.addEventListener('keydown', (e) => {
    if (e.key.length !== 1 || !e.isTrusted || e.isComposing) return
    const b = parts()
    if (!b || !b.field.contains(e.target)) return
    const command = typed(b.field)
    const name = command ? command.textContent.replace(/[^A-Za-z]/g, '') : ''
    if (command && !name && /[{}]/.test(e.key)) return erase(b, 1) // \{ : the brace itself is typed next
    if (/^(left|right)$/.test(name) && !/[A-Za-z]/.test(e.key)) {
      erase(b, name.length + 1)
      if (e.key !== ' ') return
    }
    if (e.key === '{') {
      if (command) finish()
      const place = placeOf(b.field)
      if (!waits(place)) return
      braced.add(place)
    } else if (e.key === '}') {
      if (command) finish()
      let place = placeOf(b.field)
      while (place && b.field.contains(place) && !braced.has(place)) place = place.parentElement
      if (!place || !braced.has(place)) return
      // out of what stands inside it first: \sqrt{x^2}
      for (let i = 0; i < 12 && place.contains(placeOf(b.field)); i++) press(b.keys, ...TAB)
      braced.delete(place)
    } else if (e.key === '_' || e.key === '^') {
      if (/^(int|sum|prod|coprod|oint)$/.test(name)) finish()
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
  host.ownerDocument.addEventListener('pointerdown', (e) => {
    const b = parts()
    if (b && !b.field.contains(e.target)) finish()
  }, true)
  // The focus goes without a press: Search opens (Ctrl+K), or another window comes to the front. The editor would close
  // on what it knew before the command was finished, and it hears of changes only while it has the focus. So it gets the
  // focus back for the moment that takes, and closes after that.
  host.addEventListener('focusout', (e) => {
    const b = parts()
    if (!b || e.target !== b.keys || !typed(b.field)) return
    e.stopImmediatePropagation()
    setTimeout(() => {
      if (!b.keys.isConnected) return
      const to = document.activeElement
      if (to !== b.keys) b.keys.focus({ preventScroll: true })
      finish()
      setTimeout(() => {
        if (to !== b.keys && to !== document.activeElement) to.focus({ preventScroll: true })
        else b.keys.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      })
    })
  }, true)
  return { finish }
}
