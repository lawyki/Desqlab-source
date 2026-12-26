// The task on screen: the statement of the task last open, in a small window that floats over the Visualizers and over
// the figure and graph builders, the tools one works a task with. Leaving the task for any other page puts it away. On for everyone until it is switched off, in Settings (Look and language) or in a builder.
// Moved by its top bar, sized by its corner; it remembers where it was. The cross closes it until a task is next open.
//
// offer(builder) puts a Show task button in the head of a builder that just opened.
//
// setTask({ id, title(), html() }) (html is already sanitised; both are asked again when the language changes, refresh)
// or null for nothing to show,
// show(where) with 'task' on the task's own page, where only a builder brings it up, 'away' in the Visualizers, or null for not at all.

const KEY = 'desq-task-pin'
const at = { on: true, x: null, y: null, w: 380, h: null } // h: null, as high as the task needs (up to 300)
try {
  Object.assign(at, JSON.parse(localStorage.getItem(KEY) || '{}'))
} catch {}
const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(at))
  } catch {}
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

let el = null
let task = null
let closed = false
let where = null

export const isOn = () => at.on !== false
export const taskId = () => task?.id
export const refresh = () => el && task && fill()
export function setOn(on) {
  at.on = Boolean(on)
  closed = false
  keep()
  show(where)
}
export function setTask(t) {
  task = t
  closed = false
  if (el && task) {
    fill()
    if (!el.classList.contains('hidden')) place()
  }
}
export function show(now) {
  where = now
  const on = shown()
  mark()
  if (on && !el) build()
  if (!el) return
  el.classList.toggle('hidden', !on)
  el.classList.toggle('on-task', where === 'task')
  if (on) place()
}

const shown = () => Boolean(isOn() && task && !closed && where)

// the button in the head of the figure and graph builders: the same switch as in Settings, where it is needed
let button = null
export function offer(builder) {
  const gap = builder?.querySelector(':is(.fig-head, .gr-head) .grow')
  if (!gap) return
  button = document.createElement('button')
  button.type = 'button'
  button.className = 'btn small ghost tp-show'
  // the drawing keeps the focus, and with it its keys
  button.onmousedown = (e) => e.preventDefault()
  button.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && e.stopPropagation()
  button.onclick = () => setOn(!shown())
  gap.after(button)
  mark()
  if (el && shown()) place()
}
function mark() {
  if (!button?.isConnected) return (button = null)
  button.textContent = shown() ? 'Hide task' : 'Show task'
}

function fill() {
  const a = el.querySelector('.tp-title')
  a.textContent = task.title()
  a.href = '#' + task.id
  el.querySelector('.tp-body').innerHTML = task.html()
}
function place() {
  const w = clamp(at.w, 260, window.innerWidth - 16)
  el.style.width = `${w}px`
  el.style.height = at.h ? `${clamp(at.h, 140, window.innerHeight - 16)}px` : ''
  el.style.maxHeight = at.h ? '' : `${Math.min(300, window.innerHeight - 16)}px`
  const h = el.offsetHeight
  el.style.left = `${clamp(at.x ?? window.innerWidth - w - 24, 8, window.innerWidth - w - 8)}px`
  // until it is moved by hand: at the bottom, but over the graph paper under its buttons, as the second picture's own
  // buttons and the name of the axis are at the bottom there
  const y = document.querySelector('.gr-modal:not(.closing)') ? 80 : window.innerHeight - h - 96
  el.style.top = `${clamp(at.y ?? y, 8, window.innerHeight - h - 8)}px`
}
function build() {
  el = document.createElement('aside')
  el.className = 'task-pin hidden'
  el.setAttribute('aria-label', 'The task on screen')
  el.innerHTML = `<header class="tp-head"><a class="tp-title" translate="no"></a><button type="button" class="ibtn" aria-label="Close"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></header>
    <div class="tp-body stmt-view" tabindex="0"></div><span class="tp-grip" aria-hidden="true"></span>`
  document.body.append(el)
  fill()
  el.querySelector('button').onclick = () => {
    closed = true
    show(where)
  }
  // moving, sizing and closing it leave the keys to what was being drawn
  el.addEventListener('mousedown', (e) => !e.target.closest('.tp-body') && e.preventDefault())
  let drag = null
  el.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('.tp-grip')
    if (e.button > 0 || (!grip && (e.target.closest('a, button') || !e.target.closest('.tp-head')))) return
    e.preventDefault()
    const b = el.getBoundingClientRect()
    drag = { id: e.pointerId, grip, x: e.clientX, y: e.clientY, left: b.left, top: b.top, w: b.width, h: b.height }
    el.setPointerCapture(e.pointerId)
    el.classList.add('moving')
  })
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    at.x = drag.left + (drag.grip ? 0 : dx)
    at.y = drag.top + (drag.grip ? 0 : dy)
    if (drag.grip) {
      at.w = clamp(drag.w + dx, 260, window.innerWidth - drag.left - 8)
      at.h = clamp(drag.h + dy, 140, window.innerHeight - drag.top - 8)
    }
    place()
  })
  const end = (e) => {
    if (e.pointerId !== drag?.id) return
    drag = null
    const b = el.getBoundingClientRect()
    at.x = b.left
    at.y = b.top
    el.classList.remove('moving')
    keep()
  }
  el.addEventListener('pointerup', end)
  el.addEventListener('pointercancel', end)
  window.addEventListener('resize', () => !el.classList.contains('hidden') && place())
}
