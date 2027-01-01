// The task's picture, kept in view: once it has scrolled out of sight it stands in the right column, under the grading.
// Where there is no such column (a phone, a narrow window, Focus) or Desq AI's chat lies over it, it is a small
// picture in the corner of the page. A press makes it large, another press puts it back.
//   init({ page, column, dock })    the task page, the column of the grading, the corner of the page (index.html)
//   follow(id, places)              the task and where its pictures are: [{ name, view, box }], in the order of the page

const KEY = 'desq-pic-pin' // '0': off
const NARROW = '(max-width: 1280px)' // the width up to which the grading has no column (style.css)
const CROSS = '<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8"/></svg>'

// Which pictures are out of sight, and which of them is meant. Tops and bottoms count from the top of what is seen of
// the page. A picture leaves when four fifths of it are gone and is back when nearly half of it is, so it never
// flickers at the edge.
//   pics: [{ top, bottom, part }], away: those that were out of sight, here: the part being read (0: the introduction)
export function gone(pics, away = new Set()) {
  return new Set(pics.map((_, i) => i).filter((i) => {
    const p = pics[i]
    return p.bottom > p.top && p.bottom < (p.bottom - p.top) * (away.has(i) ? 0.45 : 0.2)
  }))
}
// the part's own picture, else the introduction's, else the nearest above
export function meant(pics, away, here) {
  const list = [...away]
  for (const part of [here, 0]) {
    const own = list.filter((i) => pics[i].part === part)
    if (own.length) return own.at(-1)
  }
  return list.at(-1) ?? -1
}

let at = null // { page, column, dock, ribbon }
let el = null
let id = null
let places = []
let pics = [] // { img, part }
let away = new Set()
let picked = null // { i, here }: chosen by hand, until another part is read
let closed = false
let large = false
let shown = -1 // the picture in the card
let hereNow = 0
let going = null // it is fading out
let now = '' // what the card shows, so that nothing is written twice
let frame = 0
let narrow = false
let off = false
try {
  off = localStorage.getItem(KEY) === '0'
} catch {}

export const isOn = () => !off
export function setOn(on) {
  off = !on
  closed = false
  try {
    if (on) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, '0')
  } catch {}
  soon()
}

export function init(where) {
  at = { ...where, ribbon: where.page.querySelector('.ribbon') }
  const sized = () => {
    narrow = matchMedia(NARROW).matches
    if (pics.length) soon()
  }
  window.addEventListener('resize', sized) // Settings, Page size sends it too
  sized()
  // the desktop scrolls the page's pane, a phone the document: both are heard here
  document.addEventListener('scroll', (e) => pics.length && (e.target === document || e.target.contains(at.page)) && soon(), { passive: true, capture: true })
  const sizes = new ResizeObserver(() => pics.length && soon())
  sizes.observe(at.page)
  sizes.observe(at.column)
}

export function follow(task, list) {
  if (task !== id) {
    closed = large = false
    picked = null
    away = new Set()
  }
  id = task
  places = list
  pics = places.flatMap((p, part) => [...p.view.querySelectorAll('img:not([src*="/math.svg"])')].map((img) => ({ img, part })))
  if (pics.length && at) ready()
  soon()
}

// a column beside the page with room for it, and no chat over that
function roomy() {
  const col = at.column.getBoundingClientRect()
  return !narrow && col.width >= 260 && col.height >= 460 && !chatOf?.matches('.open:not(.left)')
}
const soon = () => (frame ||= requestAnimationFrame(look))
// everything is read first and written after, and only when something changed
function look() {
  frame = 0
  if (!at) return
  if (off || closed || !pics.length) return show(-1)
  const edge = at.ribbon.getBoundingClientRect().bottom
  const seen = pics.map(({ img, part }) => {
    const r = img.getBoundingClientRect()
    return { top: r.top - edge, bottom: r.bottom - edge, part }
  })
  // a formula drawn as a picture or an icon is no picture of the task
  away = new Set([...gone(seen, away)].filter((i) => seen[i].bottom - seen[i].top >= 48))
  let here = 0
  places.forEach((p, part) => part && p.box.getBoundingClientRect().top - edge < (window.innerHeight - edge) * 0.4 && (here = part))
  if (picked && (picked.here !== here || !away.has(picked.i))) picked = null
  watch()
  const room = roomy()
  show(picked ? picked.i : meant(seen, away, here), room, here)
}

let chatOf = null
function watch() {
  if (chatOf?.isConnected) return
  chatOf = document.querySelector('.tutor')
  if (chatOf) new MutationObserver(() => pics.length && soon()).observe(chatOf, { attributes: true, attributeFilter: ['class'] })
}

// Shown and hidden through its own style, never by a class, an attribute or a new element: the page's many :has() rules
// are looked through again after each of those, and that is a dropped frame while the page scrolls.
const seenNow = () => el.style.display !== 'none'
function show(i, room = false, here = 0) {
  if (i < 0) {
    if (now) leave()
    now = ''
    large = false
    return
  }
  const kind = large ? 'large' : room ? 'column' : 'small'
  const next = JSON.stringify([kind, i, here, [...away]])
  if (next === now) return
  now = next
  const was = seenNow() && !going ? el.getBoundingClientRect() : null
  const moved = was && el.dataset.kind !== kind
  going?.cancel()
  going = null
  put(kind)
  fill(i, here)
  if (!was) {
    el.style.display = ''
    if (el.parentNode === at.dock) at.dock.style.display = 'flex'
    if (!still()) el.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: OUT })
  }
  if (moved) glide(was)
  document.dispatchEvent(new Event('dq-window')) // the mark of Desq AI makes room (public/tutor.js)
}
const OUT = 'cubic-bezier(0.16, 1, 0.3, 1)'
const still = () => document.documentElement.classList.contains('dq-still') || matchMedia('(prefers-reduced-motion: reduce)').matches

function put(kind) {
  const host = kind === 'column' ? at.column : at.dock
  if (el.dataset.kind !== kind) {
    el.dataset.kind = kind
    const press = el.querySelector('.pp-pic')
    press.setAttribute('aria-label', kind === 'large' ? 'Make the picture smaller' : 'Make the picture larger')
    press.setAttribute('aria-expanded', String(kind === 'large'))
  }
  if (el.parentNode !== host) host.append(el)
  at.dock.style.display = host === at.dock && seenNow() ? 'flex' : ''
}
function fill(i, here) {
  if (shown !== i) {
    shown = i
    const from = pics[i].img
    const img = el.querySelector('img')
    if (img.getAttribute('src') !== from.getAttribute('src')) {
      img.src = from.getAttribute('src')
      img.alt = from.alt
    }
    const name = el.querySelector('.pp-name')
    if (name.dataset.of !== places[pics[i].part].name) name.textContent = name.dataset.of = places[pics[i].part].name
  }
  hereNow = here
  const which = el.querySelector('.pp-which')
  which.style.display = away.size > 1 ? '' : 'none'
  if (away.size < 2) return
  let n = 0
  for (const b of which.children) {
    const k = Number(b.dataset.pic)
    b.style.display = away.has(k) ? '' : 'none'
    if (!away.has(k)) continue
    n++
    if (b.textContent !== String(n)) {
      b.textContent = n
      b.setAttribute('aria-label', `Picture ${n}`)
    }
    if (b.getAttribute('aria-pressed') !== String(k === i)) b.setAttribute('aria-pressed', String(k === i))
  }
}
// from where it stood to where it stands: only a transform moves
function glide(was) {
  if (still()) return
  const is = el.getBoundingClientRect()
  if (!is.width || !was.width) return
  el.animate(
    [{ transformOrigin: '0 0', transform: `translate(${was.left - is.left}px, ${was.top - is.top}px) scale(${was.width / is.width}, ${was.height / is.height})` }, { transformOrigin: '0 0', transform: 'none' }],
    { duration: 260, easing: OUT },
  )
}
function leave() {
  if (!seenNow()) return
  const end = () => {
    going = null
    el.style.display = 'none'
    at.dock.style.display = ''
    document.dispatchEvent(new Event('dq-window'))
  }
  if (still()) return end()
  going = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' })
  going.onfinish = () => (going?.cancel(), end())
}

function build() {
  el = document.createElement('aside')
  el.className = 'pic-pin'
  el.style.display = 'none'
  el.setAttribute('aria-label', "The task's picture")
  el.innerHTML = `<header class="pp-head"><span class="pp-name"></span><span class="pp-which seg"></span><button type="button" class="ibtn pp-close" aria-label="Close">${CROSS}</button></header>
    <button type="button" class="pp-pic"><img alt=""></button>`
  // the caret stays in the answer
  el.addEventListener('mousedown', (e) => e.preventDefault())
  el.addEventListener('click', (e) => {
    const which = e.target.closest('[data-pic]')
    if (which) picked = { i: Number(which.dataset.pic), here: hereNow }
    else if (e.target.closest('.pp-close')) closed = true
    else if (e.target.closest('.pp-pic')) large = !large
    else return
    look()
  })
}
// made when the task opens, with a button for each of its pictures, so that scrolling finds it ready
function ready() {
  if (!el) build()
  shown = -1
  now = ''
  el.querySelector('.pp-which').innerHTML = pics.map((_, k) => `<button type="button" data-pic="${k}" aria-pressed="false"></button>`).join('')
  if (!seenNow()) {
    put(roomy() ? 'column' : 'small')
    fill(0, 0)
  }
}
