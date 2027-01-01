// Things in an answer (graphs, figures, calculators, tables, pictures) are laid out where they stand: pulled to another
// place, side by side, sized at the corner. A graph is stretched at its sides, and its axes are cut there with Crop or Ctrl. While one is pulled a copy of the text shows how the
// page will be, and the real text changes once, at the end, as one step for undo.
// What is stored is the text's own: the line it stands on and its mark (display.js), or the figure (figurecut.js).

import { quietly } from './fullview.js'
import { LEFT, MARK, MOST_IN_ROW, OWN, ROW, SIDE, canMove, classesOf, isThing, linesOf, moveThing, placeThing, rowWidths, stripMarks } from './display.js'
import * as Cut from './figurecut.js'
import { clean, figureOfSrc, isFigureSrc, isGraph, render, tickText } from './figure.js'
import { frameOf } from './graphframe.js'
import { still } from './motion.js'
import { isPicture, sizeOfPicture, withSize } from './picfile.js'

const SLACK = 5 // px a press may move and still be a press
const MAGNET = 7
const GAP = 16 // between two things in a row (figure.css)
const PLACES = [['', 'Left'], [MARK, 'Middle'], [SIDE, 'Right']]
const phone = () => matchMedia('(max-width: 760px)').matches
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const fieldOf = (n) => (n?.nodeType === 1 ? n : n?.parentElement)?.closest?.('.editor-host .rich-text-editor') || null
const things = (field) => [...field.querySelectorAll('img')].filter((i) => canMove(i) && !i.closest('.math-editor-wrapper, .pl-text'))
function thingOf(t) {
  if (t?.nodeName !== 'IMG' || !canMove(t) || t.closest('.math-editor-wrapper, .pl-text') || t.classList.contains('cas-open')) return null
  const field = fieldOf(t)
  // a table among words is a formula of theirs
  return field && (isThing(t) || lineOf(field, t)?.things) ? t : null
}

let api = null // { step(field), changed(field), put(img, fig), resize(img, src), measure(fig), draw(img), mayDraw(img), busy() }
let hovered = null
let shown = null // the thing the handles are on
let at = null // the thing the words are for
let box = null // the handles
let bar = null
let cropping = null // the thing whose edges are cut, not stretched (the word Crop)
let ctrl = false // the same while Ctrl is held
let going = null // what the hand does now: { end(done) }
let frame = 0

// the thing the caret stands at
function atCaret() {
  const sel = document.getSelection()
  if (!sel?.isCollapsed || !sel.anchorNode) return null
  const field = fieldOf(sel.anchorNode)
  if (!field || document.activeElement !== field) return null
  const { anchorNode: n, anchorOffset: o } = sel
  if (n.nodeType === 1) for (const x of [n.childNodes[o - 1], n.childNodes[o]]) if (thingOf(x) && lineOf(field, x)?.things) return x
  const line = (n.nodeType === 1 ? n : n.parentElement).closest('.dq-display, .dq-side')
  const own = line && !stripMarks(line.textContent).trim() ? [...line.querySelectorAll('img')] : []
  return own.length === 1 ? thingOf(own[0]) : null
}
const lineOf = (field, img) => linesOf(field).find((l) => l.nodes.some((n) => n === img || n.contains(img)))

function build() {
  box = document.createElement('div')
  box.className = 'pl'
  box.setAttribute('aria-hidden', 'true') // the keys and the words do the same
  box.innerHTML = '<i class="pl-e" data-e="l"></i><i class="pl-e" data-e="r"></i><i class="pl-e" data-e="t"></i><i class="pl-e" data-e="b"></i><i class="pl-c"></i>'
  bar = document.createElement('div')
  bar.className = 'pl-bar'
  bar.setAttribute('role', 'toolbar')
  bar.setAttribute('aria-label', 'Where it stands')
  bar.innerHTML = `<span class="pl-grip" title="Move"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v12M2 8h12M8 2 6.4 3.8M8 2l1.6 1.8M8 14l-1.6-1.8M8 14l1.6-1.8M2 8l1.8-1.6M2 8l1.8 1.6M14 8l-1.8-1.6M14 8l-1.8 1.6"/></svg></span>${PLACES.map(([, name], i) => `<button type="button" tabindex="-1" data-pl="${i}">${name}</button>`).join('')}<button type="button" tabindex="-1" data-pl="text">Text beside</button><button type="button" tabindex="-1" data-pl="crop">Crop</button><button type="button" tabindex="-1" data-pl="fit">Fit to graph</button><button type="button" tabindex="-1" data-pl="row">Side by side</button><button type="button" tabindex="-1" data-pl="draw">Draw on it</button>`
  // a press here never takes the caret out of the answer
  for (const el of [box, bar]) el.addEventListener('mousedown', (e) => e.preventDefault())
  box.addEventListener('pointerdown', (e) => {
    const edge = e.target.dataset.e
    if (e.button || !shown || !(edge || e.target.classList.contains('pl-c'))) return
    e.preventDefault()
    if (edge && box.classList.contains('crop')) cut(shown, edge, e)
    else if (!edge) size(shown, e)
    else if (graphOf(shown)) stretch(shown, edge, e)
  })
  bar.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.pl-grip') || !at || e.button) return
    e.preventDefault()
    e.target.setPointerCapture?.(e.pointerId)
    watch(at, e, 0)
  })
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('[data-pl]')
    if (!b || !at) return
    const img = at
    if (b.dataset.pl === 'draw') return api.draw(img)
    if (b.dataset.pl === 'row') return join(img)
    if (b.dataset.pl === 'fit') return fit(img)
    if (b.dataset.pl === 'crop') {
      cropping = cropping === img ? null : img
      return later()
    }
    if (b.dataset.pl === 'text') return change(img, (field) => placeThing(field, img, lineOf(field, img)?.run === LEFT ? '' : LEFT))
    change(img, (field) => (lineOf(field, img)?.things?.length > 1 ? out(field, img, PLACES[b.dataset.pl][0]) : placeThing(field, img, PLACES[b.dataset.pl][0])))
  })
}

// The axes around what is drawn, at a readable size: what the builder gives a new graph
function fit(img) {
  const fig = graphOf(img)
  const a = fig?.items.find((i) => i.t === 'axes')
  if (!a) return
  cropping = null
  const bare = { ...a, set: undefined, sx: undefined, sy: undefined }
  const swap = (axes) => ({ ...fig, crop: undefined, k: fig.k < 0.8 ? undefined : fig.k, items: fig.items.map((i) => (i === a ? axes : i)) })
  const next = { ...bare, ...frameOf(clean(swap(bare)), { plain: api.plain?.(img) }) }
  if (!a.eq && (a.w < 10 || a.h < 6)) Object.assign(next, { w: Math.max(a.w, 18), h: Math.max(a.h, 10) })
  const out = swap(next)
  redraw(img, () => api.put(img, api.measure(clean({ ...out, w: fig.w + next.w - a.w, h: fig.h + next.h - a.h }))))
}
const graphOf = (img) => {
  const f = isFigureSrc(img.getAttribute('src')) && figureOfSrc(img.getAttribute('src'))
  return f && isGraph(f) ? f : null
}
// Where its line stands on this screen: on a phone nothing stands beside the text
const standOf = (run = '') => (phone() && run.includes(SIDE) ? MARK : run)

// ---------------------------------------------------------------- one change of the text
function change(img, act) {
  const field = fieldOf(img)
  if (!field) return false
  const from = img.getBoundingClientRect()
  api.step(field)
  if (!act(field)) return false
  api.changed(field)
  quietly(field)
  document.getSelection().collapse(img.parentNode, [...img.parentNode.childNodes].indexOf(img) + 1)
  glide(img, from)
  later()
  return true
}
// the thing goes from where it was seen last to where it stands now
function glide(img, from) {
  const to = img.getBoundingClientRect()
  if (still() || !to.width || (Math.abs(from.left - to.left) < 1 && Math.abs(from.top - to.top) < 1 && Math.abs(from.width - to.width) < 1)) return
  img.animate([{ transformOrigin: '0 0', transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
}
// a thing that glides has its handles and words when it is there
function onItsWay(img) {
  const ways = img.getAnimations()
  if (ways.length) setTimeout(later, 30)
  return ways.length > 0
}
// out of a row, to a line of its own under it
function out(field, img, run) {
  const lines = linesOf(field)
  return moveThing(field, img, { before: lines[lines.findIndex((l) => l.nodes.includes(img)) + 1] || null, run })
}
// the line of things next to the one of `img` that has room for one more: { img, after }
function neighbour(field, img, ways = [-1, 1]) {
  const lines = linesOf(field)
  const at = lines.findIndex((l) => l.nodes.includes(img))
  if (lines[at]?.things?.length !== 1) return null
  for (const way of ways) {
    const l = lines[at + way]
    if (l?.things && l.things.length < MOST_IN_ROW) return { img: way < 0 ? l.things.at(-1) : l.things[0], after: way < 0 }
  }
  return null
}
const join = (img) => change(img, (field) => {
  const beside = neighbour(field, img)
  return beside && moveThing(field, img, { beside })
})
// Alt+↑ and Alt+↓: past the next line of words, and with another thing first beside it, then past it
function step(img, way) {
  return change(img, (field) => {
    const lines = linesOf(field)
    const at = lines.findIndex((l) => l.nodes.includes(img))
    if (at < 0) return false
    const row = lines[at].things?.length > 1
    if (row) return moveThing(field, img, { before: way < 0 ? lines[at] : lines[at + 1] || null, run: MARK })
    const beside = phone() ? null : neighbour(field, img, [way])
    if (beside) return moveThing(field, img, { beside })
    const to = at + (way < 0 ? -1 : 2)
    if (to < 0 || to > lines.length) return false
    return moveThing(field, img, { before: lines[to] || null, run: lines[at].run })
  })
}

// ---------------------------------------------------------------- the handles
function later() {
  if (!frame) frame = requestAnimationFrame(show)
}
function show() {
  frame = 0
  if (going || landing) return
  const caret = api.busy() ? null : atCaret()
  words(caret)
  const img = api.busy() ? null : hovered?.isConnected && thingOf(hovered) ? hovered : caret
  if (!img) return off()
  const host = img.closest('.editor-host')
  if (!box) build()
  if (box.parentNode !== host) host.append(box)
  const [h, r] = [host.getBoundingClientRect(), img.getBoundingClientRect()]
  // (a picture that is still on its way gets its handles when it is here)
  if (!r.width && !img.complete) img.addEventListener('load', later, { once: true })
  if (!r.width || onItsWay(img)) return off()
  if (shown !== img) {
    if (shown) seen.unobserve(shown)
    seen.observe(img)
    shown = img
  }
  const fig = isFigureSrc(img.getAttribute('src'))
  const line = lineOf(fieldOf(img), img)
  const crop = fig && (ctrl || cropping === img)
  if (fig && box.dataset.of !== img.getAttribute('src') + r.width) {
    // a graph's handles stand at the ends of its axes, any other figure's at the picture's edges
    const f = figureOfSrc((box.dataset.of = img.getAttribute('src')))
    box.dataset.of += r.width
    const [k, e] = [r.width / (f.crop || Cut.wholePage(f))[2], Cut.edgesOf(f)]
    for (const s of 'lrtb') box.style.setProperty('--' + s, Math.round(e[s] * k) + 'px')
    box.classList.toggle('graph', isGraph(f))
  }
  box.classList.toggle('fig', fig)
  box.classList.toggle('pic', isPicture(img.getAttribute('src')))
  box.classList.toggle('crop', crop)
  // an edge that the line holds in its place can't be pulled
  const stand = standOf(line?.run)
  box.classList.toggle('side', stand === SIDE)
  box.classList.toggle('mid', stand.includes(MARK) && !stand.includes(SIDE))
  box.classList.toggle('alone', line?.things?.length === 1)
  Object.assign(box.style, { left: r.left - h.left + 'px', top: r.top - h.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  box.classList.add('on')
}
// The words stand at the thing the caret is at, whatever the pointer is over
function words(img) {
  const host = img?.closest('.editor-host')
  const line = img && lineOf(fieldOf(img), img)
  const r = img?.getBoundingClientRect()
  if (cropping && cropping !== img) cropping = null
  if (!line?.things || !r.width || onItsWay(img)) return bar?.classList.remove('on')
  if (!box) build()
  if (bar.parentNode !== host) host.append(bar)
  const h = host.getBoundingClientRect()
  const row = line.things.length > 1
  bar.querySelectorAll('[data-pl]').forEach((b) => {
    if (b.dataset.pl === 'row') b.hidden = row || phone() || !neighbour(fieldOf(img), img)
    else if (b.dataset.pl === 'draw') b.hidden = !isPicture(img.getAttribute('src')) || !api.mayDraw(img)
    else if (b.dataset.pl === 'crop') {
      b.hidden = !isFigureSrc(img.getAttribute('src'))
      b.setAttribute('aria-pressed', String(cropping === img))
    } else if (b.dataset.pl === 'fit') b.hidden = !graphOf(img)
    else if (b.dataset.pl === 'text') {
      b.hidden = row || phone() || !(line.run === '' || line.run === LEFT)
      b.setAttribute('aria-pressed', String(line.run === LEFT))
    } else {
      b.setAttribute('aria-pressed', String(!row && PLACES[b.dataset.pl][0] === (line.run === LEFT ? '' : line.run)))
      b.hidden = b.dataset.pl === '2' && phone()
    }
  })
  // beside the thing where the line is empty, else under it
  const w = bar.offsetWidth
  const free = !row && !line.run && h.right - r.right > w + 28
  Object.assign(bar.style, free ? { left: r.right - h.left + 14 + 'px', top: r.top - h.top + 'px' } : { left: clamp(r.left - h.left + r.width / 2 - w / 2, 0, Math.max(0, h.width - w)) + 'px', top: r.bottom - h.top + 10 + 'px' })
  bar.classList.add('on')
  at = img
}
function off() {
  if (shown) seen.unobserve(shown)
  shown = null
  box?.classList.remove('on')
}
function hide() {
  off()
  bar?.classList.remove('on')
}
const seen = new ResizeObserver(later)

// ---------------------------------------------------------------- the hand
// Follows a pointer until it is let go. move(e) is called once a frame at most.
function follow(e, { move, end }) {
  let last = null
  let tick = 0
  const run = () => {
    tick = 0
    if (last) move(last)
  }
  const on = (ev) => {
    if (ev.pointerId !== e.pointerId) return
    last = ev
    if (!tick) tick = requestAnimationFrame(run)
  }
  const stop = (done) => {
    if (!going) return
    cancelAnimationFrame(tick)
    if (done && last) move(last)
    removeEventListener('pointermove', on, true)
    removeEventListener('pointerup', up, true)
    removeEventListener('pointercancel', cancel, true)
    removeEventListener('keydown', key, true)
    document.documentElement.classList.remove('pl-hand')
    going = null
    end(done)
    later()
  }
  const up = (ev) => ev.pointerId === e.pointerId && stop(true)
  const cancel = (ev) => ev.pointerId === e.pointerId && stop(false)
  const key = (ev) => {
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    ev.stopPropagation()
    stop(false)
  }
  addEventListener('pointermove', on, true)
  addEventListener('pointerup', up, true)
  addEventListener('pointercancel', cancel, true)
  addEventListener('keydown', key, true)
  document.documentElement.classList.add('pl-hand')
  going = { stop, again: () => last && !tick && (tick = requestAnimationFrame(run)) }
}
// the press that ends a pull is no press on the figure
function noClick() {
  const eat = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }
  addEventListener('click', eat, { capture: true, once: true })
  setTimeout(() => removeEventListener('click', eat, true), 60)
}
// a press on a thing becomes a pull when it goes further than a hand trembles
function watch(img, e, slack = SLACK) {
  const quiet = (ev) => ev.preventDefault() // no text is selected on the way
  const on = (ev) => {
    if (ev.pointerId !== e.pointerId || Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < slack) return
    off()
    if (img.isConnected) pull(img, e, ev)
  }
  const off = () => {
    removeEventListener('pointermove', on, true)
    removeEventListener('pointerup', off, true)
    removeEventListener('pointercancel', off, true)
    removeEventListener('selectstart', quiet, true)
  }
  addEventListener('pointermove', on, true)
  addEventListener('pointerup', off, true)
  addEventListener('pointercancel', off, true)
  addEventListener('selectstart', quiet, true)
}

// A finger that rests on a thing lifts it. One that goes on at once scrolls the page, as everywhere.
const REST = 380
function rest(img, e) {
  let up = false
  const hold = (ev) => up && ev.preventDefault() // no scrolling and no menu once the thing is in the hand
  const on = (ev) => !up && ev.pointerId === e.pointerId && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 9 && off()
  const second = (ev) => ev.pointerId !== e.pointerId && (up ? going?.stop(false) : off())
  const off = () => {
    clearTimeout(timer)
    removeEventListener('touchmove', hold, { capture: true })
    removeEventListener('contextmenu', hold, true)
    removeEventListener('pointermove', on, true)
    removeEventListener('pointerdown', second, true)
    removeEventListener('pointerup', off, true)
    removeEventListener('pointercancel', off, true)
  }
  const timer = setTimeout(() => {
    if (going || api.busy() || !img.isConnected) return off()
    up = true
    pull(img, e, e)
  }, REST)
  addEventListener('touchmove', hold, { capture: true, passive: false })
  addEventListener('contextmenu', hold, true)
  addEventListener('pointermove', on, true)
  addEventListener('pointerdown', second, true)
  addEventListener('pointerup', off, true)
  addEventListener('pointercancel', off, true)
}

const part = (host, name) => {
  const el = document.createElement('div')
  el.className = name
  el.setAttribute('aria-hidden', 'true')
  host.append(el)
  return el
}
const scroller = (el) => {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) if (n.scrollHeight > n.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(n).overflowY)) return n
  return document.scrollingElement
}

// ---------------------------------------------------------------- the text while a thing is pulled
// A copy of the text, a block for each line, shown in place of the real one: the line of the pulled thing goes from place
// to place in it and the others make room, so the student sees the finished page all the time. The real text, its undo and
// its saves know nothing of it. Where a thing can go is measured once, in the text without the thing: no place depends on
// the place it has now, so nothing flickers.
function preview(field, img) {
  const host = field.closest('.editor-host')
  // asked once: each question makes the browser go through the styles
  const [small, calm] = [phone(), still()]
  const doc = host.ownerDocument
  const lines = linesOf(field)
  const from = lines.findIndex((l) => l.nodes.includes(img))
  const alone = lines[from].things?.length === 1
  const [h, f] = [host.getBoundingClientRect(), field.getBoundingClientRect()]
  const text = field.cloneNode(false)
  text.removeAttribute('id')
  text.classList.add('pl-text')
  text.inert = true
  text.setAttribute('aria-hidden', 'true')
  text.setAttribute('contenteditable', 'false')
  Object.assign(text.style, { left: f.left - h.left - host.clientLeft + 'px', top: f.top - h.top - host.clientTop + 'px', width: f.width + 'px', minHeight: f.height + 'px' })
  const bare = (t) => {
    const c = t.cloneNode()
    c.classList.remove(OWN, 'pl-gone')
    if (isThing(t)) c.style.width = isPicture(t.getAttribute('src')) && sizeOfPicture(t.getAttribute('src')) ? sizeOfPicture(t.getAttribute('src'))[0] + 'px' : ''
    return c
  }
  const lineOfThings = (list, run) => {
    const el = doc.createElement('div')
    el.className = classesOf(run).join(' ')
    if (run) el.append(run)
    el.append(...list)
    if (list.length > 1) {
      el.classList.add(ROW)
      rowWidths(list.map((i) => i.getAttribute('src'))).forEach((w, i) => w && (list[i].style.width = w + 'px'))
    } else if (!run && isThing(list[0])) list[0].classList.add(OWN)
    return el
  }
  const rows = lines.map((l, i) => {
    let el
    const rest = i === from && l.things ? l.things.filter((t) => t !== img) : null
    if (rest) el = rest.length ? lineOfThings(rest.map(bare), MARK) : null
    else {
      el = doc.createElement('div')
      if (l.run) {
        el.className = l.block.className
        el.style.cssText = l.block.style.cssText
      }
      for (const n of l.nodes) if (n !== img) el.append(n.cloneNode(true))
      if (l.br) el.append(l.br.cloneNode())
    }
    if (el) text.append(el)
    return { line: l, el, things: rest || l.things }
  })
  const kept = rows.filter((r) => r.el)
  host.append(text)
  host.classList.add('pl-live')

  // ---- the places, in the text without the thing
  const at = (r) => ({ left: r.left - h.left, right: r.right - h.left, top: r.top - h.top, bottom: r.bottom - h.top })
  const cs = getComputedStyle(field)
  const col = { left: f.left - h.left + parseFloat(cs.paddingLeft), right: f.right - h.left - parseFloat(cs.paddingRight) }
  const gaps = []
  const beside = []
  let low = f.top - h.top + parseFloat(cs.paddingTop)
  for (const r of kept) {
    const b = at(r.el.getBoundingClientRect())
    const side = r.line.run.includes(SIDE)
    if (!side || small) {
      gaps.push({ before: r, y: b.top })
      low = Math.max(low, b.bottom)
    }
    if (side || small || !r.things?.length || r.things.length >= MOST_IN_ROW) continue
    beside.push({ row: r, own: r.line === lines[from], boxes: [...r.el.querySelectorAll('img')].map((i) => at(i.getBoundingClientRect())) })
  }
  gaps.push({ before: null, y: low })

  // ---- showing one of them
  const here = bare(img)
  here.classList.add('pl-here')
  const room = field.style.minHeight
  let tall = 0
  let mine = null // the line of the thing in the copy
  let joined = null // { row, el }: a line that is a row now
  const lead = (el) => {
    const n = el.querySelector('img') || el
    if (n !== el) return n.getBoundingClientRect()
    const range = doc.createRange()
    range.selectNodeContents(el)
    return range.getClientRects()[0] || el.getBoundingClientRect()
  }
  const seen = () => kept.map((r) => {
    const el = joined?.row === r ? joined.el : r.el
    const b = el.getBoundingClientRect()
    return b.bottom > -200 && b.top < innerHeight + 200 ? { r, at: lead(el) } : null
  }).filter(Boolean)
  function show(to) {
    const was = calm || !(mine || joined) ? [] : seen()
    for (const r of kept) r.move?.cancel()
    if (joined) joined.el.replaceWith(joined.row.el)
    mine?.remove()
    mine = joined = null
    here.style.width = bare(img).style.width
    here.classList.remove(OWN)
    if (to.beside) {
      const list = to.beside.row.things.map(bare)
      list.splice(to.beside.slot, 0, here)
      joined = { row: to.beside.row, el: lineOfThings(list, MARK) }
      to.beside.row.el.replaceWith(joined.el)
    } else {
      mine = lineOfThings([here], to.run)
      if (!to.run) mine.append(doc.createElement('br'))
      to.before ? to.before.el.before(mine) : text.append(mine)
    }
    const news = was.map((w) => lead(joined?.row === w.r ? joined.el : w.r.el))
    was.forEach(({ r, at: a }, i) => {
      const [x, y] = [a.left - news[i].left, a.top - news[i].top]
      if (Math.abs(x) < 1 && Math.abs(y) < 1) return
      const el = joined?.row === r ? joined.el : r.el
      r.move = el.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
    })
    const high = text.offsetHeight
    if (high !== tall) field.style.setProperty('min-height', (tall = high) + 'px', 'important')
  }
  return {
    small, calm, lines, from, alone, col, gaps, beside, show, here,
    after: alone ? rows[from + 1] : null, // the line after its own place
    slot: lines[from].things ? lines[from].things.indexOf(img) : -1,
    run: lines[from].run,
    end() {
      text.remove()
      host.classList.remove('pl-live')
      field.style.minHeight = room
    },
  }
}

// The place for a thing whose picture is at `g` ({ left, top, w, h }, from the host's corner): the one where it would
// move least. Beside another thing when it is held next to it, else a line of its own.
function placeFor(t, g, last) {
  const mid = g.left + g.w / 2
  const wide = t.col.right - t.col.left
  const middle = (t.col.left + t.col.right) / 2
  for (const b of t.beside) {
    const box = { left: b.boxes[0].left, right: b.boxes.at(-1).right, top: Math.min(...b.boxes.map((q) => q.top)), bottom: Math.max(...b.boxes.map((q) => q.bottom)) }
    const high = box.bottom - box.top
    const off = g.top - box.top
    const near = Math.max(24, Math.min(high, g.h) / 2) + (last?.beside?.row === b.row ? 8 : 0)
    // a small thing can be held anywhere along a tall one, but over and under a row there has to be room for the lines
    const next = b.boxes.length > 1 ? high * 0.6 : b.row !== t.after && (mid > box.right || mid < box.left) ? high - g.h / 2 : 0
    if (off > Math.max(near, next) || off < (b.boxes.length > 1 && !b.own ? Math.min(20, high * 0.15) : -near)) continue
    if (b.boxes.length > 1) {
      const ends = [box.left, ...b.boxes.slice(1).map((q, i) => (b.boxes[i].right + q.left) / 2), box.right]
      return { beside: { row: b.row, slot: ends.reduce((m, x, i) => (Math.abs(x - mid) < Math.abs(ends[m] - mid) ? i : m), 0) } }
    }
    if (b.row !== t.after) {
      // a line of its own only when it is held over the other thing, not next to it
      const bm = (box.left + box.right) / 2
      if (g.left > bm || mid > box.right) return { beside: { row: b.row, slot: 1 } }
      if (g.left + g.w < bm || mid < box.left) return { beside: { row: b.row, slot: 0 } }
      continue
    }
    // The next line of its own place has come up to where it was, so a move to the side can mean both: it goes where it
    // would move least, beside the other (at one height) or on a line of its own
    const one = Math.min(high, g.h)
    const [mw, bw] = [(g.w / g.h) * one, ((box.right - box.left) / high) * one]
    const all = Math.min(wide, mw + bw + GAP)
    const ways = [[middle + all / 2 - mw / 2, { beside: { row: b.row, slot: 1 } }], [middle, null]]
    ways.push(box.left - t.col.left > 40 || b.own ? [middle - all / 2 + mw / 2, { beside: { row: b.row, slot: 0 } }] : [t.col.left + g.w / 2, null])
    const best = ways.reduce((m, q) => (Math.abs(q[0] - mid) < Math.abs(m[0] - mid) ? q : m))[1]
    if (best) return best
  }
  const stay = (q) => (last && !last.beside && last.before === q.before ? 5 : 0)
  const gap = t.gaps.reduce((m, q) => (Math.abs(q.y - g.top) - stay(q) < Math.abs(m.y - g.top) - stay(m) ? q : m))
  const half = Math.min(g.w, wide / 2)
  // from beside the text to the other edge it stays beside the text
  const left = t.run.includes(SIDE) ? LEFT : ''
  const runs = [[left, t.col.left, g.left], [MARK, middle, mid], ...(t.small ? [] : [[SIDE, t.col.right - half / 2, g.left + g.w - half / 2]])]
  runs.sort((p, q) => (q[0] === t.run) - (p[0] === t.run)) // as wide as the column, all are one: it keeps its own
  const run = runs.reduce((p, q) => (Math.abs(q[1] - q[2]) < Math.abs(p[1] - p[2]) - 1 ? q : p))[0]
  return { before: gap.before, run }
}

let landing = null // the copy of the text stands a moment longer, until the pulled thing has arrived
function pull(img, first, now) {
  landing?.()
  const field = fieldOf(img)
  const host = field.closest('.editor-host')
  const roll = scroller(host)
  let h = host.getBoundingClientRect()
  const r = img.getBoundingClientRect()
  hide()
  const t = preview(field, img)
  let most = null // how far the page goes: the thing in the hand, held under its end, must not make it longer
  const ghost = part(host, 'pl-ghost')
  const copy = img.cloneNode()
  copy.removeAttribute('class')
  copy.style.cssText = 'width:100%;height:100%;margin:0'
  ghost.append(copy)
  const at = { left: r.left - h.left, top: r.top - h.top }
  Object.assign(ghost.style, { left: at.left + 'px', top: at.top + 'px', width: r.width + 'px', height: r.height + 'px' })
  let to = null
  let speed = 0
  let rolling = 0
  const turn = () => {
    rolling = 0
    if (!going || !speed) return
    const top = roll.scrollTop
    if (speed > 0 && most === null) {
      ghost.style.display = 'none'
      most = roll.scrollHeight - roll.clientHeight
      ghost.style.display = ''
    }
    roll.scrollTop = speed > 0 ? Math.max(top, Math.min(most, top + speed)) : top + speed
    if (roll.scrollTop === top) return
    going.again()
    rolling = requestAnimationFrame(turn)
  }
  const aim = (e) => {
    h = host.getBoundingClientRect()
    const left = r.left - first.clientX + e.clientX - h.left
    const top = r.top - first.clientY + e.clientY - h.top
    ghost.style.transform = `translate(${left - at.left}px, ${top - at.top}px)`
    // near the edge of the window the page comes along
    const [up, down] = [120 - e.clientY, e.clientY - innerHeight + 90]
    speed = up > 0 ? -Math.min(16, up / 5) : down > 0 ? Math.min(16, down / 5) : 0
    if (speed && !rolling) rolling = requestAnimationFrame(turn)
    const next = placeFor(t, { left, top: top - (isThing(img) ? 8 : 0), w: r.width, h: r.height }, to)
    if (to && next.before === to.before && next.run === to.run && next.beside?.row === to.beside?.row && next.beside?.slot === to.beside?.slot) return
    t.show((to = next))
    most = null
  }
  follow(first, {
    move: aim,
    end(done) {
      cancelAnimationFrame(rolling)
      noClick()
      const own = t.lines[t.from]
      const index = (row) => t.lines.indexOf(row.line)
      // its own place again: nothing to undo
      const next = t.lines.slice(t.from + 1).find((l) => !l.run.includes(SIDE) || t.small) || null
      const same = to && (to.beside ? to.beside.row.line === own && to.beside.slot === t.slot : t.alone && (to.before?.line || null) === next && to.run === t.run)
      let moved = false
      if (done && to && !same && img.isConnected && field.isConnected) {
        api.step(field)
        if (to.beside) {
          const list = to.beside.row.things
          moved = moveThing(field, img, { beside: to.beside.slot ? { img: list[to.beside.slot - 1], after: true } : { img: list[0], after: false } })
        } else moved = t.alone && (to.before?.line || null) === next ? placeThing(field, img, to.run) : moveThing(field, img, { before: to.before ? t.lines[index(to.before)] : null, run: to.run })
        if (moved) {
          api.changed(field)
          quietly(field)
          document.getSelection().collapse(img.parentNode, [...img.parentNode.childNodes].indexOf(img) + 1)
        }
      }
      if (!moved) t.show({ ...back(t, next) })
      // the thing goes the last bit, then the real text is there again
      const [a, b] = [ghost.getBoundingClientRect(), t.here.getBoundingClientRect()]
      ghost.classList.add('land')
      ghost.style.transform = ''
      Object.assign(ghost.style, { left: b.left - h.left + 'px', top: b.top - h.top + 'px', width: b.width + 'px', height: b.height + 'px' })
      const way = ghost.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: t.calm ? 0 : 200, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' })
      const land = () => {
        if (landing !== land) return
        landing = null
        for (const k of ['keydown', 'pointerdown', 'beforeinput']) removeEventListener(k, land, true)
        t.end()
        ghost.remove()
        later()
      }
      landing = land
      for (const k of ['keydown', 'pointerdown', 'beforeinput']) addEventListener(k, land, true)
      way.finished.then(land, land)
    },
  })
  aim(now)
}
// the place it came from
const back = (t, next) => {
  const row = (l) => t.gaps.find((g) => g.before?.line === l)?.before || null
  return t.slot >= 0 && !t.alone ? { beside: { row: t.beside.find((b) => b.own)?.row, slot: t.slot } } : { before: next && row(next), run: t.run }
}

// ---------------------------------------------------------------- the edges and the corner
const signOf = { l: -1, r: 1, t: -1, b: 1 }
function cut(img, side, e) {
  const fig = figureOfSrc(img.getAttribute('src'))
  if (!fig) return
  const host = img.closest('.editor-host')
  const [h, r] = [host.getBoundingClientRect(), img.getBoundingClientRect()]
  const across = side === 'l' || side === 'r'
  const scale = r.width / (fig.crop || Cut.wholePage(fig))[2]
  const stops = Cut.stopsOf(fig, side)
  const [least, most] = stops ? [stops[0].by, stops.at(-1).by] : Cut.reachOf(fig, side)
  const veil = part(host, 'pl-veil')
  const edge = part(host, `pl-cut ${across ? 'v' : 'h'}`)
  const say = part(host, 'pl-say')
  let stop = null
  let by = 0
  hide()
  const base = { left: r.left - h.left, top: r.top - h.top }
  const inset = Cut.edgesOf(fig)[side] * scale
  const move = (ev) => {
    const d = ((across ? ev.clientX - e.clientX : ev.clientY - e.clientY) * signOf[side]) / scale
    by = clamp(d, least, most)
    if (stops) by = (stop = Cut.nearest(stops, by)).by
    const px = by * scale
    const low = side === 'l' || side === 't'
    const size = across ? r.width : r.height
    // from the picture's left or top: where the edge is now. A graph's is an end of its axis.
    const at = low ? inset - px : size - inset + px
    const [a, b] = px > 0 ? (low ? [at, inset] : [size - inset, at]) : low ? [0, at] : [at, size]
    veil.classList.toggle('more', px > 0)
    Object.assign(veil.style, across ? { left: base.left + a + 'px', top: base.top + 'px', width: b - a + 'px', height: r.height + 'px' } : { left: base.left + 'px', top: base.top + a + 'px', width: r.width + 'px', height: b - a + 'px' })
    Object.assign(edge.style, across ? { left: base.left + at - 1.5 + 'px', top: base.top + 'px', height: r.height + 'px' } : { left: base.left + 'px', top: base.top + at - 1.5 + 'px', width: r.width + 'px' })
    // the end of the axis, beside the hand
    if (stops) {
      say.textContent = tickText(stop.value)
      Object.assign(say.style, across ? { left: base.left + at + 'px', top: base.top - 10 + 'px' } : { left: base.left + r.width + 8 + 'px', top: base.top + at + 'px' })
    }
  }
  if (!stops) say.remove()
  follow(e, {
    move,
    end(done) {
      noClick()
      for (const el of [veil, edge, say]) el.remove()
      if (!done || Math.abs(by) < 0.5 || !img.isConnected) return
      const next = stops ? api.measure(Cut.cutGraph(fig, side, stop.value)) : Cut.cutPage(fig, side, by)
      redraw(img, () => api.put(img, next))
    },
  })
  move(e)
}
function redraw(img, put) {
  const field = fieldOf(img)
  api.step(field)
  put()
  quietly(field)
  document.getSelection().collapse(img.parentNode, [...img.parentNode.childNodes].indexOf(img) + 1)
}
// A graph is pulled wider or higher: more paper for the same axes, drawn anew in each frame, so lines and words stay
// sharp and as they are. The text around it makes room at once; the answer itself changes at the end.
function stretch(img, side, e) {
  const fig = graphOf(img)
  if (!fig) return
  const field = fieldOf(img)
  const host = field.closest('.editor-host')
  let r = img.getBoundingClientRect()
  const [w0, h0] = [r.width, r.height]
  const cs = getComputedStyle(field)
  const col = field.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const run = lineOf(field, img)?.run || ''
  const stand = standOf(run)
  const most = stand.includes(SIDE) ? col / 2 : col
  const others = things(field).filter((t) => t !== img).map((t) => t.getBoundingClientRect())
  const wides = [['Full width', col], ['½', (col - GAP) / 2], ['⅓', (col - 2 * GAP) / 3], ['⅔', ((col - 2 * GAP) / 3) * 2 + GAP], ...others.map((q) => ['=', q.width])].filter((s) => s[1] <= most + 0.5)
  const highs = others.map((q) => ['=', q.height])
  const snap = (v, list) => list.filter((s) => Math.abs(s[1] - v) < MAGNET).sort((a, b) => Math.abs(a[1] - v) - Math.abs(b[1] - v))[0]
  hide()
  const say = part(host, 'pl-say')
  const live = part(host, 'pl-live-graph')
  // (an animation holds its place: nothing of it can get into what is saved)
  const held = img.animate({ opacity: [0, 0] }, { duration: 1, fill: 'both' })
  const both = fig.items.some((i) => i.t === 'axes' && i.eq)
  let next = fig
  const move = (ev) => {
    const dx = (ev.clientX - e.clientX) * (side === 'l' ? -1 : 1) * (stand === MARK ? 2 : 1)
    const dy = ev.clientY - e.clientY
    let [w, h] = [w0, h0]
    let near = null
    if (side === 'b') h = (near = snap(h0 + dy, highs))?.[1] ?? h0 + dy
    else {
      w = w0 + dx
      w = (near = snap(w, wides))?.[1] ?? Math.min(w, most)
    }
    if (both) side === 'b' ? (w = Math.min(most, (h * w0) / h0)) : (h = (w * h0) / w0)
    next = Cut.stretched(fig, w, h)
    const [sw, sh] = Cut.shownSize(next)
    const k = Math.min(1, most / sw)
    held.effect.setKeyframes({ opacity: [0, 0], width: [sw * k + 'px', sw * k + 'px'], height: [sh * k + 'px', sh * k + 'px'] })
    live.innerHTML = render(next)
    const base = host.getBoundingClientRect()
    r = img.getBoundingClientRect()
    Object.assign(live.style, { left: r.left - base.left + 'px', top: r.top - base.top + 'px', width: r.width + 'px', height: r.height + 'px' })
    const name = near ? near[0] : side === 'b' ? '' : `${Math.round((r.width / col) * 100)} %`
    say.hidden = !name
    if (say.textContent !== name) say.textContent = name
    say.style.transform = `translate(${(side === 'l' ? r.left : r.right) - base.left}px, ${r.bottom - base.top + 8}px) translate(${side === 'l' || stand === SIDE ? 0 : -100}%, 0)`
  }
  follow(e, {
    move,
    end(done) {
      noClick()
      say.remove()
      const clear = () => {
        clearTimeout(late)
        img.removeEventListener('load', clear)
        live.remove()
        held.cancel()
        later()
      }
      let late = 0
      const [was, now] = [fig, next].map((f) => f.items.find((i) => i.t === 'axes'))
      if (!done || !img.isConnected || (was.w === now.w && was.h === now.h)) return clear()
      // what was drawn in the hand stays until its own picture is here
      img.addEventListener('load', clear)
      late = setTimeout(clear, 1500)
      redraw(img, () => api.put(img, api.measure(next)))
    },
  })
  move(e)
}
function size(img, e) {
  const src = img.getAttribute('src')
  const fig = figureOfSrc(src)
  const pic = isPicture(src)
  if (!fig && !pic) return
  const field = fieldOf(img)
  const host = field.closest('.editor-host')
  const [h, r] = [host.getBoundingClientRect(), img.getBoundingClientRect()]
  const [w0, h0] = pic ? sizeOfPicture(src) || [r.width, r.height] : Cut.shownSize({ ...fig, k: 1 })
  const cs = getComputedStyle(field)
  const col = field.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)
  const run = lineOf(field, img)?.run || ''
  const wide = run.includes(SIDE) && !phone() ? col / 2 : col
  const [least, most] = pic ? [Math.min(60, r.width), wide] : [w0 * Cut.MIN_K, Math.min(wide, w0 * Cut.MAX_K)]
  // it stops at a part of the column, and where it is as wide or as high as another thing
  const stops = [['Full width', col], ['½', (col - GAP) / 2], ['⅓', (col - 2 * GAP) / 3], ['⅔', ((col - 2 * GAP) / 3) * 2 + GAP]]
  for (const t of things(field)) {
    if (t === img) continue
    const q = t.getBoundingClientRect()
    stops.push(['=', q.width], ['=', (q.height * w0) / h0])
  }
  const say = part(host, 'pl-say')
  hide()
  const middle = run === MARK
  const right = run === SIDE && !phone()
  img.classList.add('pl-size')
  img.style.transformOrigin = `${middle ? '50%' : right ? '100%' : '0'} 0`
  let w = r.width
  const move = (ev) => {
    const dx = (ev.clientX - e.clientX) * (middle ? 2 : right ? -1 : 1)
    const dy = ((ev.clientY - e.clientY) * w0) / h0
    w = clamp(r.width + (Math.abs(dx) > Math.abs(dy) ? dx : dy), least, most)
    const near = stops.filter((s) => s[1] <= most + 0.5 && Math.abs(s[1] - w) < MAGNET).sort((a, b) => Math.abs(a[1] - w) - Math.abs(b[1] - w))[0]
    if (near) w = near[1]
    img.style.transform = `scale(${w / r.width})`
    const name = near ? near[0] : `${Math.round((w / col) * 100)} %`
    if (say.textContent !== name) say.textContent = name
    const x = r.left - h.left + (middle ? (r.width + w) / 2 : right ? r.width - w : w)
    say.style.transform = `translate(${x}px, ${r.top - h.top + (w * h0) / w0 + 8}px) translate(${right ? 0 : -100}%, 0)`
  }
  follow(e, {
    move,
    end(done) {
      noClick()
      say.remove()
      const clear = () => {
        img.classList.remove('pl-size')
        img.style.transform = img.style.transformOrigin = ''
      }
      if (!done || !img.isConnected || Math.abs(w - r.width) < 1) return clear()
      // the pulled size stays until its own picture is here, so nothing jumps between the two
      img.addEventListener('load', clear, { once: true })
      setTimeout(clear, pic ? 0 : 1500)
      if (pic) redraw(img, () => api.resize(img, withSize(src, w, (w * h0) / w0)))
      else redraw(img, () => api.put(img, Cut.sized(fig, w / w0)))
    },
  })
  move(e)
}

export function attach(doc, hooks) {
  api = hooks
  doc.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || going) return
    const img = thingOf(e.target)
    if (img === hovered) return
    if (!img && e.target.closest?.('.pl, .pl-bar')) return
    hovered = img
    later()
  })
  doc.addEventListener('pointerdown', (e) => {
    const img = !e.button && e.isPrimary && !going && !api.busy() && thingOf(e.target)
    if (img) e.pointerType === 'touch' ? rest(img, e) : watch(img, e)
  }, true)
  // the browser's own pulling of pictures ended in nothing: the editor package lets no picture be dropped
  doc.addEventListener('dragstart', (e) => thingOf(e.target) && e.preventDefault(), true)
  const held = (e) => {
    if (e.key !== 'Control' && e.key !== 'Meta' && !(ctrl && e.type === 'blur')) return
    ctrl = e.type === 'keydown'
    if (shown) later()
  }
  doc.addEventListener('keydown', held, true)
  doc.addEventListener('keyup', held, true)
  addEventListener('blur', held)
  doc.addEventListener('keydown', (e) => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    const img = atCaret()
    if (!img) return
    e.preventDefault()
    e.stopPropagation()
    step(img, e.key === 'ArrowUp' ? -1 : 1)
  }, true)
  doc.addEventListener('selectionchange', later)
  doc.addEventListener('focusout', () => setTimeout(later, 0))
  doc.addEventListener('input', later, true)
  addEventListener('resize', later)
}
export const refresh = later
