// The bar over the writing: which tools it shows and in what order (chosen with the wrench, public/arrange.js, and kept
// in the layout as `bar`), and the size of a heading, which slides out of the Heading button.
// A button keeps its place and its element; only its order in the bar and the class rb-off change.

import { HEAD_SIZE, HEAD_SIZES, headSize } from './display.js'
import { holdScroll } from './holdscroll.js'
import { still } from './motion.js'

// in the order of the bar; off: not in it until someone puts it there
export const TOOLS = [
  { id: 'typeset', name: 'Typeset' },
  { id: 'center', name: 'Center' },
  { id: 'table', name: 'Table' },
  { id: 'figure', name: 'Figure' },
  { id: 'graph', name: 'Graph' },
  { id: 'space', name: '3D' },
  { id: 'picture', name: 'Picture' },
  { id: 'calc', name: 'Calculator' },
  { id: 'sheet', name: 'Spreadsheet' },
  { id: 'heading', name: 'Heading' },
  { id: 'formulas', name: 'Formula sheet' },
  { id: 'lens', name: 'Lens' },
  { id: 'print', name: 'Print' },
  { id: 'copy', name: 'Copy link' },
  { id: 'image', name: 'Save as image' },
  { id: 'lang', name: 'Language' },
  { id: 'duplicate', name: 'Duplicate', off: true },
  { id: 'formula', name: 'Formula', off: true },
  { id: 'text', name: 'Text', off: true },
  { id: 'arrows', name: 'Arrows ⇒ ⇔', off: true },
]
const IDS = TOOLS.map((t) => t.id)
const OFF = TOOLS.filter((t) => t.off).map((t) => t.id)
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

// What is stored: { order, off }, or null for the bar as it comes. A tool that is newer than the stored bar stands behind
// the one it follows in TOOLS, and shows unless it is one of the rare ones.
export function cleanBar(x) {
  if (!x || typeof x !== 'object' || !Array.isArray(x.order)) return null
  const order = [...new Set(x.order.filter((id) => IDS.includes(id)))]
  const known = new Set(order)
  IDS.forEach((id, i) => {
    if (!known.has(id)) order.splice(i ? order.indexOf(IDS[i - 1]) + 1 : 0, 0, id)
  })
  const wanted = Array.isArray(x.off) ? x.off : []
  const off = IDS.filter((id) => (known.has(id) ? wanted.includes(id) : OFF.includes(id)))
  return same(order, IDS) && same(off, OFF) ? null : { order, off }
}
export const barOf = (bar) => cleanBar(bar) || { order: IDS, off: OFF }
// the bar with one tool put in or taken out
export function switched(bar, id) {
  const { order, off } = barOf(bar)
  return cleanBar({ order, off: off.includes(id) ? off.filter((x) => x !== id) : [...off, id] })
}
// the bar with `id` in front of `next` (null: at the end)
export function moved(bar, id, next) {
  const { order, off } = barOf(bar)
  const rest = order.filter((x) => x !== id)
  rest.splice(next ? rest.indexOf(next) : rest.length, 0, id)
  return cleanBar({ order: rest, off })
}

// ---------------------------------------------------------------- the bar on the page
const $ = (s, r = document) => r.querySelector(s)
const box = () => document.getElementById('ribbon')
const toolEl = (id) => box().querySelector(`:scope > [data-bar="${id}"]`)
const reduce = still
const SETTLE = { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }

export function showBar(bar) {
  const el = box()
  if (!el) return
  const { order, off } = barOf(bar)
  const now = [...el.querySelectorAll(':scope > [data-bar]')].map((x) => x.dataset.bar)
  if (!same(now, order)) {
    const had = el.contains(document.activeElement) ? document.activeElement : null
    el.prepend(...order.map(toolEl).filter(Boolean))
    had?.focus({ preventScroll: true })
  }
  for (const id of IDS) toolEl(id)?.classList.toggle('rb-off', off.includes(id))
}

// ---------------------------------------------------------------- choosing what it shows, while Arrange is on
let edit = null // { get, set, pop, add }
let held = null
const MINUS = '<span class="rb-rm" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M4.5 8h7"/></svg></span>'
const PLUS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 2v8M2 6h8"/></svg>'
const TICK = '<i class="ts-tick" aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.5 6.2 5 8.5l4.5-5"/></svg></i>'
const seen = (x) => x.getClientRects().length > 0
const shown = () => [...box().querySelectorAll(':scope > [data-bar]')].filter(seen)
// a tool that the page has no use for (Lens in a task without it, Print in a document) is not offered
function useful(id) {
  const el = toolEl(id)
  if (!el) return false
  const off = el.classList.contains('rb-off')
  el.classList.remove('rb-off')
  const yes = seen(el)
  el.classList.toggle('rb-off', off)
  return yes
}
// everything that changes the bar goes through here: the tools glide to their new places
function change(bar, came = null) {
  const before = new Map(shown().map((x) => [x, x.getBoundingClientRect().left]))
  edit.set(bar)
  drawPick()
  long()
  if (reduce()) return
  for (const x of shown()) {
    const dx = before.has(x) ? before.get(x) - x.getBoundingClientRect().left : 0
    if (x.dataset.bar === came) x.animate([{ opacity: 0, scale: 0.8 }, { opacity: 1, scale: 1 }], SETTLE)
    else if (Math.abs(dx) > 0.5) x.animate([{ translate: `${dx}px` }, { translate: '0px' }], SETTLE)
  }
}
export function startEdit({ get, set }) {
  const el = box()
  if (!el || edit) return
  closeSize()
  closeCalculator()
  const add = document.createElement('button')
  add.type = 'button'
  add.className = 'ts-add rb-add'
  add.title = 'Choose what the bar shows'
  add.setAttribute('aria-label', add.title)
  add.setAttribute('aria-expanded', 'false')
  add.innerHTML = PLUS
  const pop = document.createElement('div')
  pop.className = 'ts-pop rb-pop'
  pop.hidden = true
  pop.setAttribute('role', 'group')
  pop.setAttribute('aria-label', 'In this bar')
  edit = { get, set, pop, add }
  for (const x of el.querySelectorAll(':scope > [data-bar]')) x.insertAdjacentHTML('beforeend', MINUS)
  el.append(add)
  long()
  sizes = new ResizeObserver(long)
  sizes.observe(el)
  el.addEventListener('touchmove', keep, { passive: false })
  document.body.append(pop)
  holdScroll(pop)
  el.addEventListener('click', onEditClick, true)
  el.addEventListener('pointerdown', onEditPointer)
  el.addEventListener('keydown', onEditKey, true)
  pop.addEventListener('click', (e) => {
    const id = e.target.closest('[data-bar-pick]')?.dataset.barPick
    if (!id) return
    change(switched(edit.get(), id), id)
    toolEl(id).classList.contains('rb-off') || toolEl(id).scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
}
export function stopEdit() {
  if (!edit) return
  const el = box()
  held?.()
  sizes.disconnect()
  el.removeEventListener('touchmove', keep)
  el.classList.remove('rb-long')
  el.removeEventListener('click', onEditClick, true)
  el.removeEventListener('pointerdown', onEditPointer)
  el.removeEventListener('keydown', onEditKey, true)
  el.querySelectorAll('.rb-rm').forEach((x) => x.remove())
  edit.add.remove()
  edit.pop.remove()
  edit = null
}
// drawn once and then only changed, so the row that was pressed keeps the focus
function drawPick() {
  if (!edit || edit.pop.hidden) return
  const { order, off } = barOf(edit.get())
  const ids = order.filter(useful)
  const rows = [...ids.filter((id) => !OFF.includes(id)), ...ids.filter((id) => OFF.includes(id))]
  if (!same([...edit.pop.querySelectorAll('[data-bar-pick]')].map((b) => b.dataset.barPick), rows)) {
    edit.pop.innerHTML = `<div class="ts-pop-h">In this bar</div>${rows.map((id) => `<button type="button" class="ts-pick" data-bar-pick="${id}"><span>${TOOLS.find((t) => t.id === id).name}</span>${TICK}</button>`).join('')}`
  }
  for (const b of edit.pop.querySelectorAll('[data-bar-pick]')) b.setAttribute('aria-pressed', String(!off.includes(b.dataset.barPick)))
}
function openPick() {
  const { pop, add } = edit
  pop.hidden = false
  add.setAttribute('aria-expanded', 'true')
  drawPick()
  const r = add.getBoundingClientRect()
  pop.style.top = `${Math.round(r.bottom + 10)}px`
  pop.style.left = `${Math.round(Math.max(12, Math.min(innerWidth - pop.offsetWidth - 12, r.right - pop.offsetWidth)))}px`
  pop.querySelector('button')?.focus({ preventScroll: true })
}
// Escape in Arrange closes this first
export function closePick() {
  if (!edit || edit.pop.hidden) return false
  edit.pop.hidden = true
  edit.add.setAttribute('aria-expanded', 'false')
  edit.add.focus({ preventScroll: true })
  return true
}
function onEditClick(e) {
  e.preventDefault()
  e.stopPropagation()
  if (e.target.closest('.rb-add')) return edit.pop.hidden ? openPick() : closePick()
  if (e.target.closest('.rb-rm')) change(switched(edit.get(), e.target.closest('[data-bar]').dataset.bar))
}
// by keyboard: ← and → move the tool that has the focus, Delete or Backspace takes it out
function onEditKey(e) {
  const el = e.target.closest('[data-bar]')
  if (!el) return
  const list = shown()
  const i = list.indexOf(el)
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault()
    change(switched(edit.get(), el.dataset.bar))
    const next = shown()[Math.min(i, list.length - 2)]
    ;(next?.matches('button') ? next : next?.querySelector('button') || edit.add).focus()
    return
  }
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
  if (!d) return
  e.preventDefault()
  e.stopPropagation()
  if (!list[i + d]) return
  change(moved(edit.get(), el.dataset.bar, (d > 0 ? list[i + 2] : list[i - 1])?.dataset.bar || null))
}
// A bar that is longer than the screen is scrolled by a finger, and a tool is taken by a finger that rests on it
const long = () => box().classList.toggle('rb-long', box().scrollWidth > box().clientWidth + 1)
const REST = 260
let sizes = null
let taken = false
// what is taken no longer scrolls the bar (listened for all the time: one that comes with the press is heard too late)
const keep = (e) => taken && e.cancelable && e.preventDefault()
// A tool is pulled along the bar and the others make room for it: transforms only, the order changes at the end.
function onEditPointer(e) {
  const el = e.target.closest('[data-bar]')
  // (its minus covers half of a small tool for a finger: a pull from there takes the tool too, a tap is a click)
  if (!el || e.button !== 0 || (e.pointerType === 'mouse' && e.target.closest('.rb-rm'))) return
  e.preventDefault()
  const list = shown()
  const from = list.indexOf(el)
  const at = list.map((x) => x.getBoundingClientRect())
  const gap = at[1] ? at[1].left - at[0].right : 0
  const room = at[from].width + gap
  let to = from
  let on = false
  taken = e.pointerType === 'mouse' || !box().classList.contains('rb-long')
  const rest = taken ? 0 : setTimeout(() => ((taken = true), el.classList.add('rb-held')), REST)
  const mv = (ev) => {
    if (ev.pointerId !== e.pointerId) return
    const dx = ev.clientX - e.clientX
    if (!taken) return Math.abs(dx) > 9 && end()
    if (!on && Math.abs(dx) < (e.pointerType === 'mouse' ? 4 : 9)) return
    on = true
    el.classList.add('rb-held')
    const x = Math.max(at[0].left - at[from].left - 8, Math.min(at.at(-1).right - at[from].right + 8, dx))
    el.style.translate = `${x}px`
    // it stands where its leading edge has passed the middle of a neighbour
    to = from
    while (to < list.length - 1 && at[from].right + x > at[to + 1].left + at[to + 1].width / 2) to++
    while (to > 0 && to <= from && at[from].left + x < at[to - 1].left + at[to - 1].width / 2) to--
    list.forEach((it, i) => {
      if (it !== el) it.style.translate = i > from && i <= to ? `${-room}px` : i < from && i >= to ? `${room}px` : ''
    })
  }
  const end = () => {
    held = null
    clearTimeout(rest)
    taken = false
    window.removeEventListener('pointermove', mv)
    window.removeEventListener('pointerup', up)
    window.removeEventListener('pointercancel', end)
    const was = list.map((x) => x.getBoundingClientRect().left)
    list.forEach((x) => (x.style.translate = ''))
    el.classList.remove('rb-held')
    return was
  }
  const up = () => {
    const was = end()
    if (!on) return
    if (to !== from) edit.set(moved(edit.get(), el.dataset.bar, (to > from ? list[to + 1] : list[to])?.dataset.bar || null))
    if (reduce()) return
    list.forEach((x, i) => {
      const dx = was[i] - x.getBoundingClientRect().left
      if (Math.abs(dx) > 0.5) x.animate([{ translate: `${dx}px` }, { translate: '0px' }], SETTLE)
    })
  }
  held = end
  window.addEventListener('pointermove', mv)
  window.addEventListener('pointerup', up)
  window.addEventListener('pointercancel', end)
}

// ---------------------------------------------------------------- the size of a heading
// Under the pointer (or the keyboard's focus) the Heading button stays where it is and a slider comes out of its side;
// what stands behind it moves over. Without room on the right it comes out on the left, over what is there.
const TRACK = [12, 60] // what the slider covers; the number beside it takes HEAD_SIZES
const place = (n) => Math.max(0, Math.min(1, (n - TRACK[0]) / (TRACK[1] - TRACK[0])))
// Comes out of the side of its button where there is room: el is the tool's box in the bar, with its width in --w.
function comeOut(el) {
  el.classList.add('still')
  const WIDE = parseFloat(getComputedStyle(el).getPropertyValue('--w')) + 8 // the room it takes, and a little air
  const [bar, me] = [box().getBoundingClientRect(), el.getBoundingClientRect()]
  const right = bar.right - me.right - WIDE
  const left = right < 0 && me.left - bar.left >= WIDE
  el.classList.toggle('left', left)
  void el.offsetWidth // the side is settled before it comes out
  el.classList.remove('still')
  el.classList.add('open')
  // a phone has room for it on neither side: the bar is pulled along
  if (right < 0 && !left) box().scrollBy({ left: -right, behavior: reduce() ? 'auto' : 'smooth' })
}
let sizeUi = null
let last = HEAD_SIZE // the size a new heading gets: the one that was chosen last in this document
let lastIn = null

function closeSize() {
  sizeUi?.close()
}
export const nextSize = () => last

// The Calculator button where there are two: a press brings out “In the answer” and “Floating”, and the next press
// anywhere puts them away. floats(): the floating one is open.
let two = null
export function askCalculator(floats) {
  if (edit) return
  two ||= bindTwo($('#ribbon .rb-calc'))
  two.toggle(floats)
}
export const closeCalculator = () => two?.close()
function bindTwo(el) {
  const button = $('.btn', el)
  let timer = 0
  const close = () => {
    if (!el.classList.contains('open')) return
    el.classList.remove('open')
    button.setAttribute('aria-expanded', 'false')
    timer = setTimeout(() => el.classList.add('left'), 400) // when it is in again it gives the bar nothing to scroll to
  }
  document.addEventListener('pointerdown', (e) => el.contains(e.target) || close())
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !el.classList.contains('open')) return
    e.preventDefault()
    e.stopPropagation()
    close()
  }, true)
  el.addEventListener('focusout', (e) => e.relatedTarget && !el.contains(e.relatedTarget) && el.contains(e.target) && close())
  return {
    close,
    toggle(floats) {
      if (el.classList.contains('open')) return close()
      clearTimeout(timer)
      closeSize()
      $('[data-rb="calc-float"]', el).setAttribute('aria-pressed', String(floats()))
      comeOut(el)
      button.setAttribute('aria-expanded', 'true')
    },
  }
}

// hooks: doc() the document's id; now() the size of the heading the caret is in, or null; set(size, whole) makes the
// caret's line a heading of that size (whole: the end of a change, one step for undo); ready() closes an open formula
export function bindHeading({ doc, now, set, ready }) {
  const el = $('#ribbon .rb-head')
  const track = $('.rb-track', el)
  const num = $('.rb-num', el)
  let size = HEAD_SIZE
  let timer = 0
  let drag = false
  const show = (n) => {
    size = n
    el.style.setProperty('--at', place(n).toFixed(4))
    if (num !== document.activeElement) num.value = n
    track.setAttribute('aria-valuenow', n)
  }
  const read = () => {
    if (doc() !== lastIn) {
      lastIn = doc()
      last = HEAD_SIZE
    }
    show(now() ?? last)
  }
  const choose = (n, whole = true) => {
    n = headSize(n)
    last = n
    show(n)
    set(n, whole)
  }
  const open = () => {
    clearTimeout(timer)
    if (edit || el.classList.contains('open')) return
    read()
    comeOut(el)
  }
  const close = () => {
    clearTimeout(timer)
    if (drag || !el.classList.contains('open')) return
    el.classList.remove('open')
    timer = setTimeout(() => el.classList.add('left'), 400) // when it is in again
  }
  const later = (fn, ms) => {
    clearTimeout(timer)
    timer = setTimeout(fn, ms)
  }
  sizeUi = { close }
  const inUse = () => drag || el.contains(document.activeElement) && document.activeElement.matches(':focus-visible, input')
  // a pointer that only passes over the bar opens nothing
  el.addEventListener('pointerenter', (e) => e.pointerType !== 'touch' && later(open, 70))
  el.addEventListener('pointerleave', (e) => e.pointerType !== 'touch' && later(() => inUse() || close(), 180))
  el.addEventListener('focusin', (e) => e.target.matches(':focus-visible') && open())
  el.addEventListener('focusout', (e) => el.contains(e.relatedTarget) || el.matches(':hover') || close())
  // a finger has no hover: a tap on Heading brings it out (not a finger that scrolls the bar), a press anywhere else puts
  // it away
  let finger = false
  document.addEventListener('pointerdown', (e) => {
    if (el.contains(e.target)) finger = e.pointerType === 'touch'
    else if (el.classList.contains('open')) close()
  })
  document.addEventListener('selectionchange', () => {
    if (el.classList.contains('open') && !drag && !el.contains(document.activeElement)) read()
  })
  // the caret stays in the text
  el.addEventListener('mousedown', (e) => e.target !== num && e.preventDefault())
  el.addEventListener('click', (e) => {
    if (finger) open()
    const step = Number(e.target.closest('[data-size]')?.dataset.size)
    if (!step || edit) return
    ready()
    choose(size + step)
  })
  track.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || edit) return
    ready()
    drag = true
    track.setPointerCapture(e.pointerId)
    el.classList.add('drag')
    const r = track.getBoundingClientRect()
    let frame = 0
    let want = size
    // at most one size a frame
    const to = (ev) => {
      want = Math.round(TRACK[0] + Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * (TRACK[1] - TRACK[0]))
      frame ||= requestAnimationFrame(() => {
        frame = 0
        if (want !== size) choose(want, false)
      })
    }
    const up = () => {
      cancelAnimationFrame(frame)
      track.removeEventListener('pointermove', to)
      track.removeEventListener('pointerup', up)
      track.removeEventListener('pointercancel', up)
      drag = false
      el.classList.remove('drag')
      choose(want)
      if (!finger && !el.matches(':hover')) later(close, 180)
    }
    to(e)
    track.addEventListener('pointermove', to)
    track.addEventListener('pointerup', up)
    track.addEventListener('pointercancel', up)
  })
  const stay = (at, fn) => {
    fn()
    at.focus({ preventScroll: true })
  }
  track.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 6, PageDown: -6 }[e.key]
    if (!by || edit) return
    e.preventDefault()
    e.stopPropagation()
    stay(track, () => choose(size + by))
  })
  // Safari takes the selection away again when the button of the mouse comes up
  let fresh = false
  num.addEventListener('focus', () => (num.select(), (fresh = true)))
  num.addEventListener('mouseup', (e) => (fresh && (e.preventDefault(), num.select()), (fresh = false)))
  num.addEventListener('keydown', (e) => {
    e.stopPropagation() // a letter in here is no key of the page
    const by = { ArrowUp: 1, ArrowDown: -1 }[e.key]
    if (by) {
      e.preventDefault()
      num.value = headSize((parseInt(num.value, 10) || size) + by)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const n = parseInt(num.value, 10)
      choose(n > 0 ? n : size) // the caret is back in the text
      num.value = size
    } else if (e.key === 'Escape') {
      num.value = size
      set(null)
    }
  })
  num.addEventListener('blur', () => ((num.value = size), (fresh = false)))
  track.setAttribute('aria-valuemin', HEAD_SIZES[0])
  track.setAttribute('aria-valuemax', HEAD_SIZES[1])
  show(HEAD_SIZE)
  return { read }
}
