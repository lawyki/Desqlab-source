// The task on screen: the statement of the task last open, in a small window that floats over the other pages and over
// the figure builder. Off unless switched on in Settings (Look and language), and for now the owner's only (app.js).
// Moved by its top bar, sized by its corner; it remembers where it was. The cross closes it until a task is next open.
//
// setTask({ id, title, html }) (html is already sanitised), show(where) with 'task' on the task's own page, where only
// the figure builder brings it up, 'away' on any other, or null for not at all.

const KEY = 'desq-task-pin'
const at = { on: false, x: null, y: null, w: 380, h: 300 }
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

export const isOn = () => at.on === true
export function setOn(on) {
  at.on = Boolean(on)
  closed = false
  keep()
  show(where)
}
export function setTask(t) {
  task = t
  closed = false
  if (el) fill()
}
export function show(now) {
  where = now
  const on = Boolean(at.on && task && !closed && where)
  if (on && !el) build()
  if (!el) return
  el.classList.toggle('hidden', !on)
  el.classList.toggle('on-task', where === 'task')
  if (on) place()
}

function fill() {
  const a = el.querySelector('.tp-title')
  a.textContent = task.title
  a.href = '#' + task.id
  el.querySelector('.tp-body').innerHTML = task.html
}
function place() {
  const w = clamp(at.w, 260, window.innerWidth - 16)
  const h = clamp(at.h, 140, window.innerHeight - 16)
  el.style.width = `${w}px`
  el.style.height = `${h}px`
  el.style.left = `${clamp(at.x ?? window.innerWidth - w - 24, 8, window.innerWidth - w - 8)}px`
  el.style.top = `${clamp(at.y ?? window.innerHeight - h - 96, 8, window.innerHeight - h - 8)}px`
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
