// The floating calculator: a small window over any page, which stays until it is closed, also over a reload. It has one
// or two modes (rule(), which the page calls when a task opens): decimals, worked out here (public/plaincalc.js), and in
// physics the lines of the CAS calculator too (public/calcui.js, `float`). It never writes into the answer.
//
// Decimals: the result stands under the line while it is written, Enter puts it in the line's place, and the next sign
// goes on from it.
//
// The line is an ordinary text field, so the cursor, selecting and copying are the browser's own; whatever is written,
// by the keyboard or with the keys, goes through write(). A finger gets the keys of the window, not the phone's.
//
// Moved by its top; it remembers where it was, and whether angles are degrees or radians.

import { still } from './motion.js'
import { touchFirst } from './fullview.js'
import { tidy, typed, lastOne, closed, evaluate, show, kept, asOne, fromTex, MAX_LENGTH } from './plaincalc.js'

const KEY = 'desq-plain-calc'
const at = { x: null, y: null, deg: true, open: false, cas: false }
try {
  Object.assign(at, JSON.parse(localStorage.getItem(KEY) || '{}'))
} catch {}
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(at))
  } catch {}
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))
const ICON = {
  x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7"/></svg>',
  back: '<svg viewBox="0 0 20 16" aria-hidden="true"><path d="M7 2.5h9.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H7L2 8zM9.5 5.8l4.4 4.4m0-4.4-4.4 4.4"/></svg>',
  copy: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>',
  ok: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7"/></svg>',
}
// the small keys: [what it writes, its face, its name] and the same with Inv pressed
const SMALL = [
  [['inv', 'Inv', 'Inverse functions']],
  [['sin(', 'sin', 'Sine'], ['arcsin(', 'sin<sup>−1</sup>', 'Inverse sine']],
  [['cos(', 'cos', 'Cosine'], ['arccos(', 'cos<sup>−1</sup>', 'Inverse cosine']],
  [['tan(', 'tan', 'Tangent'], ['arctan(', 'tan<sup>−1</sup>', 'Inverse tangent']],
  [['ln(', 'ln', 'Natural logarithm'], ['e^', 'e<sup>x</sup>', 'e to the power']],
  [['log(', 'log', 'Logarithm, base 10'], ['10^', '10<sup>x</sup>', '10 to the power']],
  [['deg', '', '']],
  [['²', 'x<sup>2</sup>', 'Square'], ['³', 'x<sup>3</sup>', 'Cube']],
  [['^', 'x<sup>y</sup>', 'Exponent']],
  [['√', '√', 'Square root']],
  [['π', 'π', 'Pi']],
  [['e', 'e', 'The number e'], ['!', 'n!', 'Factorial']],
]
const BIG = [
  ['clear', 'C', 'Clear', 'fn'], ['(', '(', '', 'fn'], [')', ')', '', 'fn'], ['÷', '÷', 'Divided by', 'op'],
  ['7', '7'], ['8', '8'], ['9', '9'], ['×', '×', 'Times', 'op'],
  ['4', '4'], ['5', '5'], ['6', '6'], ['−', '−', 'Minus', 'op'],
  ['1', '1'], ['2', '2'], ['3', '3'], ['+', '+', 'Plus', 'op'],
  ['0', '0'], ['.', '.', 'Decimal point'], ['back', ICON.back, 'Delete', 'num'], ['=', '=', 'Equals', 'eq'],
]
const FACE = ([id, face, name = '', kind = 'num']) => `<button type="button" class="pc-k ${kind}" data-k="${id}"${name ? ` aria-label="${name}"` : ''} tabindex="-1"><span translate="no">${face}</span></button>`

let el = null
let input, under, past, note, copyBtn
let mark = '.'
let inv = false
let fresh = false // the line is a result: a digit begins a new line, a sign goes on from it
let value = null // what the line is worth now
let known = new Map() // results that stand rounded in the line, with all their digits
let lines = [] // what was worked out, for the arrow keys: [text]
let seen = 0 // where among them the arrows are
let steps = [] // undo: [text, caret, auto]
let auto = -1 // the place behind a bracket that came with its word: sin(
let back = null // where the cursor was in the answer
let modes = ['dec'] // what it may be now: 'dec', 'cas'; null: it may not be open (part A, a task done by hand)
let mount = null // (host, leave) -> the CAS lines, or false when the formula box is not there
let cas = null
const phone = () => matchMedia('(max-width: 760px)').matches
const isCas = () => Boolean(modes?.includes('cas') && (at.cas || modes.length === 1))

export const isOpen = () => Boolean(el && !el.hidden)
export const hasFocus = () => isOpen() && el.contains(document.activeElement)

// makeCas: see mount
export const connect = (makeCas) => (mount = makeCas)
// What may stand in it now. One that was open comes back by itself where it may be again, without taking the cursor.
export function rule(next, { comma = mark === ',' } = {}) {
  modes = next
  mark = comma ? ',' : '.'
  if (!next) return hide()
  if (at.open && !isOpen() && !phone()) show0()
  else if (isOpen()) {
    const was = el.getBoundingClientRect()
    draw()
    seat(was)
  }
}
// from: the button it belongs to; tex: a formula to begin with; comma: the decimal mark is one
export function open({ from = null, tex = '', comma = false } = {}) {
  if (!modes) return
  mark = comma ? ',' : '.'
  const sel = getSelection()
  const field = document.activeElement?.closest?.('.rich-text-editor')
  back = field ? { field, range: sel.rangeCount && field.contains(sel.getRangeAt(0).startContainer) ? sel.getRangeAt(0).cloneRange() : null } : back
  const line = fromTex(tex)
  show0(from)
  at.open = true
  keep()
  if (isCas()) return touchFirst() || cas.focus()
  if (line) set(line.replaceAll('.', mark))
  input.focus({ preventScroll: true })
  if (!line) input.select()
}
function show0(from = null) {
  if (!el) build()
  const was = el.hidden
  el.hidden = false
  draw()
  if (!was) return
  el.classList.remove('out')
  place(from)
  document.dispatchEvent(new Event('dq-window')) // the mark of Desq AI makes room (public/tutor.js)
}
// the window as its mode wants it
function draw() {
  const box = el.querySelector('.pc-cas')
  if (isCas() && !cas) cas = mount?.(box, () => close())
  if (isCas() && !cas) modes = ['dec']
  const on = isCas()
  el.classList.toggle('with-cas', on)
  box.hidden = !on
  el.querySelector('.pc-modes').hidden = modes.length < 2
  for (const b of el.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String((b.dataset.mode === 'cas') === on))
  el.querySelector('[data-k="."] span').textContent = mark
}
// another mode is wider: it grows to the left, and its top stays where it is
function seat(was) {
  if (phone() || Math.abs(was.width - el.offsetWidth) < 1) return
  const x = clamp(was.right - el.offsetWidth, 8, Math.max(8, innerWidth - el.offsetWidth - 8))
  el.style.left = `${x}px`
  el.style.top = `${clamp(was.top, 8, Math.max(8, innerHeight - el.offsetHeight - 8))}px`
  if (at.x == null) return
  at.x = x
  keep()
}
function turn(mode) {
  if ((mode === 'cas') === isCas()) return
  const was = el.getBoundingClientRect()
  at.cas = mode === 'cas'
  draw()
  keep()
  seat(was)
  const now = el.getBoundingClientRect()
  if (!still()) el.animate([{ width: `${was.width}px`, height: `${was.height}px`, left: `${was.left}px`, overflow: 'hidden' }, { width: `${now.width}px`, height: `${now.height}px`, left: `${now.left}px`, overflow: 'hidden' }], { duration: 240, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  if (!isCas()) input.focus({ preventScroll: true })
  else if (!touchFirst()) cas.focus()
}
function hide() {
  if (!isOpen()) return
  el.hidden = true
  document.dispatchEvent(new Event('dq-window'))
}
export function close({ focus = true } = {}) {
  if (!isOpen()) return
  const mine = hasFocus()
  at.open = false
  keep()
  hide()
  if (focus && mine && back?.field.isConnected) {
    back.field.focus({ preventScroll: true })
    if (back.range?.startContainer.isConnected) {
      const sel = getSelection()
      sel.removeAllRanges()
      sel.addRange(back.range)
    }
  }
  back = null
}

// ---- the line
const plain = () => input.value.replaceAll(',', '.')
function set(text, caret = text.length, own = -1) {
  auto = own
  input.value = text
  input.setSelectionRange(caret, caret)
  changed()
}
const remember = () => {
  const now = [input.value, input.selectionStart, auto]
  if (steps.at(-1)?.[0] !== now[0]) steps.push(now)
  if (steps.length > 200) steps.shift()
}
// key: one of the window's keys
function write(what, key = false) {
  if (!what) return
  remember()
  let [a, b] = [input.selectionStart, input.selectionEnd]
  let text = input.value
  const alone = fresh && a === b && b === text.length
  if (alone) {
    if (/^[²³^!°%]/.test(what)) text = asOne(text)
    else if (!/^[+\-−–*×·/÷:x]/.test(what)) text = ''
    a = b = text.length
  }
  const next = typed(text, a, b, what, { mark, auto: alone ? -1 : auto, key })
  set(next.text, next.caret, next.auto)
}
function erase() {
  const [a, b] = [input.selectionStart, input.selectionEnd]
  if (a === b && !a) return
  remember()
  const word = a === b ? lastOne(input.value.slice(0, a)) : 0
  const to = a - word
  set(input.value.slice(0, to) + input.value.slice(b), to, a === b && auto <= to ? auto : -1)
}
function clear() {
  if (!input.value) put(past, '')
  remember()
  set('')
}
// A new text goes into the text node that is there: a node put in or taken out makes the browser go through the styles of
// the whole page again (their :has() rules), 4 ms for a key that is worked out in 0.1.
const put = (node, text) => {
  if (node.firstChild.data !== text) node.firstChild.data = text
}
function changed() {
  fresh = false
  seen = lines.length
  const r = evaluate(plain(), { deg: at.deg, known })
  value = r.value ?? null
  // a number alone says itself
  const same = /^−?[\d.]*$/.test(plain())
  put(under, value == null || same ? '' : show(value, mark))
  el.classList.toggle('trig', Boolean(r.trig))
  tell(r.odd ? r.error : '') // what it can't read is said at once, the rest only after Enter
  fit()
}
function equals() {
  const text = closed(input.value)
  if (!text || fresh) return
  const r = evaluate(plain(), { deg: at.deg, known })
  if (r.value == null) return tell(r.error || '', true)
  if (lines.at(-1) !== text) lines.push(text)
  if (lines.length > 50) lines.shift()
  const out = show(r.value, mark)
  const whole = kept(r.value)
  if (whole) known.set(...whole)
  remember()
  if (out !== text) put(past, text)
  set(out)
  value = r.value
  put(under, '')
  el.classList.toggle('trig', Boolean(r.trig))
  fresh = true
  replay(input, 'pc-up')
}
// ↑ ↓: the lines that were worked out
function older(by) {
  const to = clamp(seen + by, 0, lines.length)
  if (to === seen) return
  remember()
  set(lines[to] || '')
  seen = to
}
function undo() {
  const was = steps.pop()
  if (was) set(...was)
}
function tell(text, shake) {
  put(note, text)
  if (shake) replay(el.querySelector('.pc-screen'), 'pc-no')
}
function replay(node, name) {
  node.classList.remove(name)
  void node.offsetWidth
  node.classList.add(name)
}
// a long line gets smaller, then scrolls
function fit() {
  const n = input.value.length
  const size = `${n <= 13 ? 32 : n <= 17 ? 25 : n <= 22 ? 20 : 17}px`
  if (input.style.fontSize !== size) input.style.fontSize = size
  if (n > 22 && input.selectionStart === n) input.scrollLeft = 1e5 // asks the browser for a layout, so only when needed
}
let copied = 0
async function copy() {
  const text = value == null ? '' : show(value, mark)
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    return
  }
  copyBtn.innerHTML = ICON.ok
  copyBtn.classList.add('done')
  clearTimeout(copied)
  copied = setTimeout(() => {
    copyBtn.innerHTML = ICON.copy
    copyBtn.classList.remove('done')
  }, 1100)
}

// ---- the keys
function press(id) {
  if (id === 'clear') clear()
  else if (id === 'back') erase()
  else if (id === '=') equals()
  else if (id === 'inv') {
    inv = !inv
    faces()
  } else if (id === 'deg') {
    at.deg = !at.deg
    keep()
    faces()
    if (!fresh) changed()
  } else write(id, true)
}
function faces() {
  SMALL.forEach((k, i) => {
    const b = el.querySelectorAll('.pc-small .pc-k')[i]
    const [id, face, name] = k[inv ? 1 : 0] || k[0]
    b.dataset.k = id
    if (id === 'deg') {
      b.firstChild.textContent = at.deg ? 'Deg' : 'Rad'
      b.setAttribute('aria-label', at.deg ? 'Angles in degrees' : 'Angles in radians')
      return
    }
    b.firstChild.innerHTML = face
    b.setAttribute('aria-label', name)
    if (id === 'inv') b.setAttribute('aria-pressed', String(inv))
  })
  el.querySelector('.pc-unit').textContent = at.deg ? 'Deg' : 'Rad'
}
const KEYS = { '*': '×', x: '×', '/': '÷', ':': '÷', '-': '−', ',': '.', Enter: '=', '=': '=', Backspace: 'back' }
function light(key) {
  const b = el.querySelector(`[data-k="${CSS.escape(KEYS[key] || key)}"]`)
  if (!b) return
  b.classList.add('down')
  setTimeout(() => b.classList.remove('down'), 110)
}

function place(from) {
  if (phone()) return (el.style.left = el.style.top = '')
  const [w, h] = [el.offsetWidth, el.offsetHeight]
  const b = from?.getBoundingClientRect()
  // until it is moved: under its button, at the right edge of the page, clear of Grade answer and of the mark of Desq AI
  const grade = document.querySelector('#results .actions')?.getBoundingClientRect()
  const top = Math.max(b?.height ? b.bottom + 12 : 120, grade?.height && grade.bottom < 240 ? grade.bottom + 12 : 0)
  const x = at.x ?? window.innerWidth - w - 24
  const y = at.y ?? top
  el.style.left = `${clamp(x, 8, Math.max(8, window.innerWidth - w - 8))}px`
  el.style.top = `${clamp(y, 8, Math.max(8, window.innerHeight - h - (at.y == null ? 88 : 8)))}px`
}

function build() {
  el = document.createElement('section')
  el.className = 'plain-calc'
  el.hidden = true
  el.setAttribute('role', 'dialog')
  el.setAttribute('aria-label', 'Calculator')
  el.innerHTML = `<header class="pc-head"><span class="pc-modes" role="group" aria-label="Calculator"><button type="button" data-mode="dec">Decimals</button><button type="button" data-mode="cas" translate="no">CAS</button></span><span class="pc-unit" translate="no" aria-hidden="true"></span><i></i><button type="button" class="pc-ib" data-pc="copy" aria-label="Copy the result">${ICON.copy}</button><button type="button" class="pc-ib" data-pc="close" aria-label="Close">${ICON.x}</button></header>
    <div class="pc-cas" hidden></div>
    <div class="pc-screen"><button type="button" class="pc-past" translate="no" tabindex="-1"></button>
      <input class="pc-line" type="text" inputmode="none" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" maxlength="${MAX_LENGTH}" placeholder="0" aria-label="Line of the calculator" />
      <output class="pc-under" translate="no" aria-live="polite"></output></div>
    <p class="pc-note" aria-live="polite"></p>
    <div class="pc-small">${SMALL.map(([k]) => FACE([...k, 'small'])).join('')}</div>
    <div class="pc-big">${BIG.map(FACE).join('')}</div>`
  document.body.append(el)
  input = el.querySelector('.pc-line')
  under = el.querySelector('.pc-under')
  past = el.querySelector('.pc-past')
  note = el.querySelector('.pc-note')
  copyBtn = el.querySelector('[data-pc="copy"]')
  for (const node of [past, under, note]) node.append(document.createTextNode(''))
  faces()

  // what the keyboard writes takes the same way as the keys; the rest (delete a word, cut) is the browser's
  input.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'deleteContentBackward') return e.preventDefault(), erase()
    if (e.inputType === 'historyUndo') return e.preventDefault(), undo()
    const text = e.data ?? e.dataTransfer?.getData('text/plain')
    if (e.inputType.startsWith('insert') && !e.isComposing) {
      e.preventDefault()
      if (text?.trim() || /log[₀-₉]+$/.test(input.value.slice(0, input.selectionStart))) write(text.trim().replace(/(.)=$/, '$1') || ' ')
    } else remember()
  })
  input.addEventListener('input', () => {
    const next = tidy(input.value, input.selectionStart, mark)
    set(next.text, next.caret)
  })
  input.addEventListener('pointerdown', () => (auto = -1))
  el.addEventListener('keydown', (e) => {
    const cmd = e.ctrlKey || e.metaKey
    if (e.target.closest('.pc-cas') || (isCas() && e.key !== 'Escape')) return cmd || e.stopPropagation() // its own keys
    if (/^(Arrow|Home|End)/.test(e.key)) auto = -1
    if (e.key === 'Escape') close()
    else if (cmd && e.key === 'Enter') close() // the keys that open it also lead back
    else if (cmd && e.key.toLowerCase() === 'z') undo()
    else if (cmd && e.key.toLowerCase() === 'c' && input.selectionStart === input.selectionEnd) copy()
    else if (e.target !== input) return e.stopPropagation()
    else if (e.key === 'Enter' || e.key === '=') equals()
    else if (e.key === 'ArrowUp') older(-1)
    else if (e.key === 'ArrowDown') older(1)
    else {
      if (!cmd && !e.altKey) light(e.key)
      // ⌘K and the like still reach the page
      if (!cmd) e.stopPropagation()
      return
    }
    if (!cmd) light(e.key)
    e.preventDefault()
    e.stopPropagation()
  })
  // a key answers when the finger goes down, not when it is lifted; held down, Delete goes on
  let held = 0
  const letGo = () => clearTimeout(held)
  el.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.pc-k')
    if (!b || e.button > 0) return
    e.preventDefault()
    input.focus({ preventScroll: true })
    press(b.dataset.k)
    letGo()
    if (b.dataset.k === 'back') {
      const again = () => (erase(), (held = setTimeout(again, 60)))
      held = setTimeout(again, 420)
    }
  })
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, letGo)
  // the line keeps the cursor whatever is pressed
  el.addEventListener('mousedown', (e) => e.target !== input && !e.target.closest('.pc-cas') && e.preventDefault())
  el.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b || b.closest('.pc-cas')) return
    if (b.dataset.mode) return turn(b.dataset.mode)
    if (b.classList.contains('pc-k')) return e.detail === 0 && press(b.dataset.k) // a screen reader's press
    if (b.dataset.pc === 'close') return close()
    if (b.dataset.pc === 'copy') return copy()
    if (b === past && past.textContent) {
      remember()
      set(past.textContent)
      input.focus({ preventScroll: true })
    }
  })

  // ---- moved by its top
  const head = el.querySelector('.pc-head')
  let drag = null
  head.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || e.target.closest('button') || phone()) return
    const b = el.getBoundingClientRect()
    drag = { id: e.pointerId, dx: e.clientX - b.left, dy: e.clientY - b.top }
    head.setPointerCapture(e.pointerId)
  })
  head.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return
    at.x = e.clientX - drag.dx
    at.y = e.clientY - drag.dy
    place()
  })
  const end = (e) => {
    if (e.pointerId !== drag?.id) return
    drag = null
    const b = el.getBoundingClientRect()
    if (at.x != null) [at.x, at.y] = [b.left, b.top]
    keep()
  }
  head.addEventListener('pointerup', end)
  head.addEventListener('pointercancel', end)
  window.addEventListener('resize', () => isOpen() && place())
  // the sheet of a phone stands on the keyboard, which would lie over it
  const vv = window.visualViewport
  const lift = () => (el.style.bottom = phone() && isCas() && hasFocus() && vv.scale < 1.01 ? `${Math.max(0, innerHeight - vv.height - vv.offsetTop)}px` : '')
  for (const type of ['resize', 'scroll']) vv?.addEventListener(type, () => isOpen() && lift())
}
