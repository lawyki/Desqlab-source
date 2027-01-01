// The task on screen: the statement of the task last open in a small window over the Visualizers and the builders. It
// remembers its place and size; any other page puts it away. Switched off in Settings or in a builder. Its second tab is
// what was written in the answer until then, to read from while one draws.
//   offer(builder)                     puts a Show task button in a builder's head
//   setTask({ id, title(), html(), answers })   answers: [{ label, html(), here }] of the parts, here: the one being
//                                      written; html already sanitised; null: nothing to show
//   show(where)                        'task' (only a builder brings it up), 'away' (the Visualizers) or null

import { lands } from './motion.js'

const KEY = 'desq-task-pin'
const at = { v: 2, on: true, x: null, y: null, w: null, h: null, tab: 'question', all: false } // null: as seat() says, and as high as the task needs
try {
  const was = JSON.parse(localStorage.getItem(KEY) || '{}')
  // places from before it had a home at the bottom left are let go once
  Object.assign(at, was, was.v === 2 ? {} : { v: 2, x: null, y: null, w: null, h: null })
} catch {}
// a height that was set by hand before the window grew: half as much again, once
if (at.h && !at.tall) at.h = Math.round(at.h * 1.5)
at.tall = 1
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
let tab = at.tab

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
  else leaveRoom(null)
}

const shown = () => Boolean(isOn() && task && !closed && where)

// the button in the head of the figure and graph builders: the same switch as in Settings, where it is needed
let button = null
export function offer(builder) {
  const gap = builder?.querySelector(':is(.fig-head, .gr-head, .cas-end) .grow')
  if (!gap) return
  gap.parentNode.querySelector('.tp-show')?.remove() // (the figure builder again, after the grapher over it)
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
  const { answers = [] } = task
  const written = answers.some((p) => p.html)
  const mine = written && (tab === 'answer' || !task.html())
  el.querySelector('.tp-tabs').hidden = !written || !task.html()
  for (const b of el.querySelectorAll('.tp-tabs button')) {
    const on = (b.dataset.tab === 'answer') === mine
    b.setAttribute('aria-selected', String(on))
    b.tabIndex = on ? 0 : -1
  }
  const body = el.querySelector('.tp-body')
  body.setAttribute('aria-label', mine ? 'My answer' : 'Question')
  if (!mine) return (body.innerHTML = task.html())
  // the part in hand; the others when they are asked for, or while nothing is written in it
  const here = answers.find((p) => p.here)
  const rest = answers.some((p) => p !== here && p.html)
  const list = answers.filter((p) => p === here || ((at.all || !here) && p.html))
  body.innerHTML = list.map((p) => (p.label ? `<h3>${p.label})</h3>` : '') + (p.html ? `<div class="tp-mine" translate="no">${p.html}</div>` : '<p class="tp-none">Nothing written here yet.</p>')).join('') + (here && rest ? `<button type="button" class="btn small ghost tp-all">${at.all ? 'Only this part' : 'Show the other parts'}</button>` : '')
}
function turn(to) {
  if (to === tab) return
  tab = at.tab = to
  keep()
  fill()
  el.querySelector('.tp-body').scrollTop = 0
  place()
}
// Where it stands in a window that draws until it is moved by hand: at the bottom left, under what is written there and
// beside the tools, or over them where they are too wide. null: in no such window, or in one too low for both
function seat() {
  const root = document.querySelector('.fig-modal:not(.closing, .under)')
  const sheet = root?.querySelector('.cas-sheet:not([hidden], .graphs) .cs-cells')
  const frame = root?.querySelector('.cs-graph:not([hidden]) .gr-dialog') || sheet || root?.querySelector('.gr-dialog, .fig-dialog, .cas.full')
  if (!frame || frame.offsetHeight < (sheet ? 320 : 600)) return null
  // offsets, because the window may still be growing: what is inside it is measured against it
  const box = { left: 0, top: 0 }
  for (let x = frame; x; x = x.offsetParent) (box.left += x.offsetLeft), (box.top += x.offsetTop)
  const now = frame.getBoundingClientRect()
  const inside = (v, side, size) => ((v - now[side]) * frame[size]) / (now[side === 'left' ? 'width' : 'height'] || 1)
  const tools = sheet ? null : root.querySelector('.gr-bar, .fig-tools, .cas-keys:not([hidden])')
  watch(tools)
  const bar = tools?.getBoundingClientRect()
  const left = sheet ? 58 : 14
  const free = bar ? inside(bar.left, 'left', 'offsetWidth') - left - 14 : 380
  const w = clamp(free < 300 ? 306 : free, 306, 380)
  const bottom = free < 300 ? inside(bar.top, 'top', 'offsetHeight') - 12 : frame.offsetHeight - 14
  return { frame, w, x: box.left + left, bottom: box.top + bottom, low: frame.offsetHeight - bottom, high: Math.round(bottom * 0.46) }
}
// the tools get wider with what is drawn (Motion comes with a function), and then the window makes room
let watched = null
const wider = globalThis.ResizeObserver && new ResizeObserver(() => watched?.isConnected && shown() && glide())
function watch(tools) {
  if (watched === tools) return
  wider?.disconnect()
  watched = tools
  if (tools) wider?.observe(tools)
}
// it stands over the page, so only its picture has to go the way
function glide() {
  const [x, y] = [el.offsetLeft, el.offsetTop]
  place()
  const [dx, dy] = [x - el.offsetLeft, y - el.offsetTop]
  if (Math.hypot(dx, dy) > 1) lands(el, { x: dx, y: dy, ms: 280, seen: true })
}
let roomIn = null // the window whose left panel leaves room for it
function leaveRoom(frame, px) {
  if (roomIn && roomIn !== frame) roomIn.style.removeProperty('--tp-h')
  roomIn = frame
  frame?.style.setProperty('--tp-h', `${Math.round(px)}px`)
}
function place() {
  const home = at.x === null && where === 'task' ? seat() : null
  const w = clamp(at.w ?? home?.w ?? 380, 260, window.innerWidth - 16)
  el.style.width = `${w}px`
  el.style.height = at.h ? `${clamp(at.h, 140, window.innerHeight - 16)}px` : ''
  el.style.maxHeight = at.h ? '' : `${home ? home.high : Math.max(300, Math.round((window.innerHeight - 96) * 0.72))}px`
  const h = el.offsetHeight
  // in a low window over the paper under its buttons; elsewhere at the bottom right, over the marks of Desq AI
  const y = home ? home.bottom - h : where === 'task' ? 80 : window.innerHeight - h - (document.querySelector('.tutor.second') ? 156 : 96)
  el.style.left = `${clamp(at.x ?? home?.x ?? window.innerWidth - 24 - w, 8, window.innerWidth - w - 8)}px`
  el.style.top = `${clamp(at.y ?? y, 8, Math.max(8, window.innerHeight - h - 8))}px`
  leaveRoom(home?.frame, home ? home.low + h + 26 : 0)
  more()
}
// text that goes on below the edge fades out there, instead of ending in the middle of a line
function more() {
  const b = el.querySelector('.tp-body')
  b.classList.toggle('more', b.scrollTop + b.clientHeight < b.scrollHeight - 4)
}
const tabHtml = (id, name, icon) => `<button type="button" class="f-part" role="tab" data-tab="${id}" aria-controls="tp-body"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true">${icon}</svg><span class="f-now">${name}</span></button>`
function build() {
  el = document.createElement('aside')
  el.className = 'task-pin hidden'
  el.setAttribute('aria-label', 'The task on screen')
  el.innerHTML = `<header class="tp-head"><a class="tp-title" translate="no"></a><button type="button" class="ibtn" aria-label="Close"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg></button></header>
    <div class="finder tp-tabs" role="tablist" aria-label="What the window shows">${tabHtml('question', 'Question', '<path d="M4 2.5h8v11H4zM6.3 5.8h3.4M6.3 8h3.4M6.3 10.2h2"/>')}${tabHtml('answer', 'My answer', '<path d="M3 13l.7-2.9L10.6 3.2a1.3 1.3 0 0 1 1.9 0l.3.3a1.3 1.3 0 0 1 0 1.9L5.9 12.3z"/>')}</div>
    <div class="tp-body stmt-view selectable" id="tp-body" role="tabpanel" tabindex="0"></div><span class="tp-grip" aria-hidden="true"></span>`
  document.body.append(el)
  fill()
  const body = el.querySelector('.tp-body')
  body.addEventListener('scroll', more, { passive: true })
  // formulas and pictures come later than the text
  body.addEventListener('load', () => !el.classList.contains('hidden') && place(), true)
  const tabs = el.querySelector('.tp-tabs')
  tabs.addEventListener('click', (e) => e.target.closest('button') && turn(e.target.closest('button').dataset.tab))
  tabs.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    turn(tab === 'question' ? 'answer' : 'question')
    tabs.querySelector('[aria-selected="true"]').focus()
  })
  body.addEventListener('click', (e) => {
    if (!e.target.closest('.tp-all')) return
    at.all = !at.all
    keep()
    fill()
    place()
  })
  el.querySelector('.tp-head button').onclick = () => {
    closed = true
    show(where)
  }
  // moving, sizing and closing it leave the keys to what was being drawn
  el.addEventListener('mousedown', (e) => (!e.target.closest('.tp-body') || e.target.closest('.tp-all')) && e.preventDefault())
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
