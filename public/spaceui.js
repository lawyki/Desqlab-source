// The 3D builder: points, lines, planes, solids, curves and surfaces in space, seen from any side. It makes a figure
// (public/figure.js, one item `space`), so the drawing sits in an answer, is saved, printed and graded like any other
// figure. It opens from the ribbon's 3D button, ⌘K or a click on such a drawing in an editor.
//
// The paper fills the window and the controls float over it, as in the graph builder (graph.css has the look of both).
// Select turns the view with a pull from an empty place, moves what is pulled, and shows round handles for its height
// and size. A tool asks for places and things one by one (public/spacetools.js); what is under the pointer lights up
// (public/spacepick.js). A place is pressed on the floor and pulled up for its height. The field at the top left takes
// a point, a plane, a ball, a surface or a curve as it is written (public/spaceread.js).
// Everything that moves runs on the graph paper's clock, so at rest nothing is drawn.

import * as F from './figure.js'
import * as S from './space.js'
import * as T from './spacetools.js'
import { build, camera, colorOf, framed, LIGHT, NIGHT, rangeOf } from './spacedraw.js'
import { grid, lit, onAxis, onLevel, picker } from './spacepick.js'
import { onCanvas } from './spacepaper.js'
import { fnOf, read, texOf } from './spaceread.js'
import { strayKey } from './builderkeys.js'
import { hold as holdFull, quietly, touchFirst } from './fullview.js'
import { flick, papers, slop, speedOf } from './paperhand.js'
import { leave as unwatch, still, stop, tween, wake, watch } from './graphpaper.js'
import { mathLine } from './mathline.js'
import { mathHtml, texReady } from './texmath.js'
import { dressSlider } from './slider.js'
import { trimTex } from './display.js'
import { t as word, uiLang } from './i18n.js'
import { flies, fliesHome, follow } from './motion.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const icon = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const ICON = {
  x: icon('<path d="m4.5 4.5 7 7m0-7-7 7"/>'),
  plus: icon('<path d="M8 3.5v9M3.5 8h9"/>'),
  minus: icon('<path d="M3.5 8h9"/>'),
  all: icon('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>'),
  undo: icon('<path d="M5.5 3 2.5 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H6"/>'),
  redo: icon('<path d="m10.5 3 3 3-3 3M13.5 6H6a3.5 3.5 0 0 0 0 7h4"/>'),
  eye: icon('<path d="M1.8 8S4 3.8 8 3.8 14.2 8 14.2 8 12 12.2 8 12.2 1.8 8 1.8 8z"/><circle cx="8" cy="8" r="1.9"/>'),
  parts: icon('<g fill="currentColor" stroke="none"><circle cx="3.5" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="12.5" cy="8" r="1.3"/></g>'),
  bin: icon('<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5"/>'),
}
const there = (name) => (uiLang() === 'fi' && T.HERE[name]) || word(name)
// the end of a tag, and the name behind it
const titled = (name) => (uiLang() === 'fi' && T.HERE[name] ? ` translate="no">${T.HERE[name]}` : `>${esc(name)}`)
const COLOR_NAMES = ['Black', 'Blue', 'Pink', 'Green', 'Violet', 'Orange', 'Teal']
const PAUSE = 900 // ms without a change that end a step of typing, as in the answer (public/edithistory.js)
const rad = (v) => (v * Math.PI) / 180
const deg = (v) => Math.round((v * 18000) / Math.PI) / 100
const LOOK = { corner: [30, 22], front: [0, 0], side: [90, 0], top: [0, 90] }
const HINT = 'Choose a tool below, or write a plane or a surface on the left. A pull from an empty place turns the view.'
const HINT_TOUCH = 'Choose a tool below, or write a plane or a surface. One finger turns the view, two move and zoom it.'
const typing = (el) => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'range'].includes(el.type))
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }

let open = false
let told = false // the hint is read once per visit
export const isOpen = () => open
let leaveNow = null
// the page goes elsewhere (Back): closes with what is drawn, or without when nothing was changed
export const leave = () => leaveNow?.()

// What is being drawn is kept in this tab until it stands in the answer, as in the graph builder
const DRAFT = 'desq-space-draft'
function draft() {
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT))
    const fig = F.clean(d?.fig)
    return F.spaceOf(fig) ? { from: d.from, fig } : null
  } catch {
    return null
  }
}
const keepDraft = (from, fig) => {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify({ from, fig }))
  } catch {}
}
export const settled = () => {
  try {
    sessionStorage.removeItem(DRAFT)
  } catch {}
}
// a drawing that had nowhere to go: the next new one offers it
export const keep = (fig) => keepDraft('', fig)

// Opens the builder. figure: a 3D drawing to change, or null for a new one; from: the element it grows out of. Resolves
// with the figure when it is inserted, or null when it is closed without.
export function edit(figure = null, { from = null } = {}) {
  if (open) return Promise.resolve(null)
  open = true
  return new Promise((resolve) =>
    mount(F.clean(figure), from, (out) => {
      open = false
      leaveNow = null
      resolve(out)
    })
  )
}

function mount(start, opener, done) {
  const back = document.activeElement
  const was = F.spaceOf(start)
  // ---- the scene, and what follows from it (worked out once after a change)
  let g = { o: was ? was.o : [], bare: Boolean(was?.bare), open: Boolean(was?.open) }
  let solved = null
  let reach = null
  const G = () => (solved ||= S.solve(g.o))
  const range = () => (reach ||= rangeOf(g.o, G()))
  let sel = null
  const it = () => g.o.find((i) => i.id === sel)
  let ids = 0
  const newId = () => {
    do ids++
    while (g.o.some((i) => i.id === `i${ids}`))
    return `i${ids}`
  }

  const root = document.createElement('div')
  root.className = 'fig-modal gr-modal sp-modal'
  root.innerHTML = `<div class="gr-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-title">
    <div class="gr-stage">
      <div class="gr-paper" tabindex="0" role="application" aria-label="The drawing in space. The arrow keys turn the view or move what is selected, Delete removes it."><canvas></canvas></div>
      <div class="gr-dock"><p class="gr-hint" aria-live="polite"></p>
        <div class="sp-all" hidden><input class="gr-in" data-sp="find" autocomplete="off" spellcheck="false" placeholder="${word('Find a tool')}" aria-label="Find a tool"><div class="sp-parts"></div></div>
        <div class="gr-bar"><div class="gr-draw"></div><div class="gr-tools" role="toolbar" aria-label="The drawing"></div></div></div>
    </div>
    <div class="gr-more"></div>
    <div class="gr-side">
      <div class="gr-last"></div>
      <section><div class="sp-write"><div class="gr-line"><span class="gr-ph"><span>such as</span> <span translate="no">${mathHtml('x+2y-z=4')}</span></span><span class="gr-mf" translate="no"></span></div><button type="button" class="gr-x" data-sp="add" aria-label="Add it">${ICON.plus}</button></div>
        <p class="gr-err sp-err" role="alert"></p><div class="sp-list"></div></section>
      <section class="sp-own" hidden></section>
    </div>
    <header class="gr-head"><h2 id="sp-title">3D drawing</h2>
      <div class="sp-views" role="group" aria-label="Look from">${['Corner', 'Front', 'Side', 'Top'].map((v) => `<button type="button" data-view="${v.toLowerCase()}"${titled(v)}</button>`).join('')}<i></i><button type="button" data-show="bare">Axes</button><button type="button" data-show="open"${titled('Floor')}</button></div><span class="grow"></span>
      <button type="button" class="btn small ghost" data-sp="cancel">Cancel</button><button type="button" class="btn small primary" data-sp="done">${start ? 'Update drawing' : 'Place in answer'}</button></header>
  </div>`
  document.body.appendChild(root)
  const release = holdFull(root)
  document.documentElement.classList.add('fig-open')
  const $ = (q) => root.querySelector(q)
  const dialog = $('.gr-dialog')
  const paper = $('.gr-paper')
  const cv = $('canvas')
  const pen = cv.getContext('2d')
  let sayTimer = 0
  const say = (t = '', bad = false) => {
    const h = $('.gr-hint')
    clearTimeout(sayTimer)
    if (t) h.textContent = t
    h.classList.toggle('bad', bad)
    h.classList.toggle('on', Boolean(t))
    // what went wrong has been read by then, and the step of the tool is said again
    if (t && (bad || tool === 'select')) sayTimer = setTimeout(() => (tool === 'select' ? h.classList.remove('on') : hint()), bad ? 5000 : 9000)
  }

  // ---- history: one press takes back one step, a run of typing ends at a pause. Turning the view is no step.
  const undo = []
  const redo = []
  let last = JSON.stringify(g)
  let step = null
  let stepAt = 0
  let holding = false
  const note = (what = null) => {
    const now = JSON.stringify(g)
    if (now === last) return
    const at = performance.now()
    if (!(what && what === step && (holding || at - stepAt < PAUSE))) {
      undo.push(last)
      if (undo.length > 200) undo.shift()
      redo.length = 0
    }
    step = what
    stepAt = at
    last = now
    if (offer) lastPanel((offer = null))
    keepSoon()
    bar()
  }
  // after any change of the scene: draw it, and what: a step of history
  const changed = (what) => {
    solved = reach = null
    note(what)
    list()
    own()
    strip()
    draw()
  }
  const go = (from, to) => {
    if (!from.length) return
    to.push(last)
    last = from.pop()
    g = JSON.parse(last)
    solved = reach = step = null
    if (!it()) sel = null
    picks = []
    keepSoon()
    panel()
    draw()
  }
  root.addEventListener('pointerdown', () => (holding = true), true)
  for (const end of ['pointerup', 'pointercancel']) root.addEventListener(end, () => (holding = false), true)
  root.addEventListener('focusout', () => (step = null))
  const kept = draft()
  const began = start ? F.toJson(start) : ''
  let offer = kept && (start ? kept.from === began : true) && F.toJson(kept.fig) !== began ? kept.fig : null
  let keepTimer = 0
  const keepSoon = () => {
    clearTimeout(keepTimer)
    keepTimer = setTimeout(keepNow, 400)
  }
  function keepNow() {
    clearTimeout(keepTimer)
    if (undo.length && g.o.length) keepDraft(began, figure())
  }
  function lastPanel() {
    $('.gr-last').innerHTML = offer ? `${start ? '<span>Your last changes did not reach the answer.</span>' : ''}<button type="button" class="gr-add" data-sp="last">${ICON.undo}<span>${start ? 'Bring them back' : 'Your last drawing'}</span></button>` : ''
  }
  function bringBack() {
    const s = F.spaceOf(offer)
    g = { o: s.o, bare: Boolean(s.bare), open: Boolean(s.open) }
    sel = null
    ;[view.yaw, view.pitch] = [rad(s.view[0]), rad(s.view[1])]
    changed()
    panel()
    showAll()
    paper.focus()
  }
  function figure() {
    const angles = { yaw: rad(deg(view.yaw)), pitch: rad(deg(view.pitch)) }
    const show = { axes: !g.bare, floor: !g.open }
    const f = framed(g.o, angles, 460, 380, show)
    const [w, h] = [Math.ceil(f.w + 24), Math.ceil(f.h + 24)]
    const r = (v) => Math.round(v * 100) / 100
    return F.clean({
      ...(start?.title && { title: start.title }),
      w: Math.ceil(w / F.UNIT),
      h: Math.ceil(h / F.UNIT),
      crop: [0, 0, w, h],
      items: [{ id: 'sp', t: 'space', view: [deg(view.yaw), deg(view.pitch), r(f.view.s), r(f.view.x + 12), r(f.view.y + 12)], ...(g.bare && { bare: true }), ...(g.open && { open: true }), o: g.o }],
    })
  }

  // ---- the paper
  const view = { yaw: rad(was ? was.view[0] : LOOK.corner[0]), pitch: rad(was ? was.view[1] : LOOK.corner[1]), s: 54, x: 0, y: 0 }
  let [W, H] = [0, 0]
  let tool = 'select'
  let picks = []
  let hover = null
  let hold = null
  let gliding = null
  let dirty = false
  const dark = () => document.documentElement.dataset.theme === 'dark'
  const pap = {
    frame() {
      if (!dirty) return false
      dirty = false
      paint()
      return false
    },
  }
  const draw = () => {
    dirty = true
    wake()
  }
  let stopFlick = () => {}
  const halt = () => {
    stopFlick()
    if (gliding) stop(gliding)
    gliding = null
  }
  const glide = (ms, each, after) => {
    halt()
    const me = tween(ms, (k) => (each(k), draw()), { done: () => (gliding === me && (gliding = null), after?.(), draw()) })
    if (!still()) gliding = me
  }
  const ask = () => T.next(tool, picks, { planes: g.o.filter((i) => !i.off && G().get(i.id)?.t === 'plane').length })

  function paint() {
    if (!W) return
    const ink = dark() ? NIGHT : LIGHT
    const moving = Boolean((hold?.went && hold.k !== 'raise') || gliding)
    const d = sharpness(moving)
    pen.setTransform(d, 0, 0, d, 0, 0)
    pen.fillStyle = ink.paper
    pen.fillRect(0, 0, W, H)
    onCanvas(pen, build(g.o, view, { G: G(), sel, range: range(), quick: moving, axes: !g.bare, floor: !g.open }), ink)
    const { to } = camera(view)
    const spots = picks.filter((p) => p.kind === 'place')
    const over = [...picks, ...(hover ? [hover] : [])].filter((p) => p.kind !== 'place').flatMap((p) => lit(p.s, view))
    const all = [...spots, ...(hover?.kind === 'place' ? [hover] : [])].map((p) => to(p.p))
    if (spots.length && all.length > 1) over.push({ k: 'line', pts: ['plane', 'poly', 'circle3'].includes(tool) && all.length > 2 ? [...all, all[0]] : all, color: 'blue', w: 2, dash: [6, 5] })
    if (hover?.kind === 'place' && typeof hover.ref[0] === 'number' && Math.abs(hover.p[2]) > 1e-6) over.push({ k: 'line', pts: [to(hover.p), to([hover.p[0], hover.p[1], 0])], color: 'axis', w: 1.2, dash: [3, 4] })
    for (const [i, q] of all.entries()) over.push({ k: 'dot', at: q, r: 4.6, color: 'blue', ring: i === spots.length && typeof hover?.ref?.[0] !== 'number' })
    if (hover?.kind === 'place') over.push({ k: 'text', at: [all.at(-1)[0] + 13, all.at(-1)[1] + 18], text: S.coords(hover.p), color: 'blue', size: 16, back: true })
    onCanvas(pen, over, ink)
    for (const h of knobs()) {
      const q = to(h.p)
      disc(q, 7.5, ink.paper, ink.blue)
      if (h.up) chevrons(q, h.dir(), ink.blue)
    }
    // where the origin stands and how far a unit goes, for the tests
    if (!moving) paper.dataset.view = [view.yaw, view.pitch, view.s, view.x, view.y].map((v) => v.toFixed(4)).join(' ')
  }
  // On a slow computer the paper has fewer pixels while it moves, and all of them again at rest
  const full = () => Math.min(2, devicePixelRatio || 1)
  let [paintedAt, slow] = [0, 0]
  function sharpness(moving) {
    const now = performance.now()
    const gap = now - paintedAt
    paintedAt = now
    if (moving && gap < 200) slow = Math.max(0, Math.min(8, slow + (gap > 26 ? 1 : -0.5)))
    const d = moving && slow > 3 ? 1 : full()
    const w = Math.round(W * d)
    if (cv.width !== w) [cv.width, cv.height] = [w, Math.round(H * d)]
    return d
  }
  function disc(q, r, fill, line) {
    pen.beginPath()
    pen.arc(...q, r, 0, 7)
    pen.fillStyle = fill
    pen.fill()
    pen.strokeStyle = line
    pen.lineWidth = 2.4
    pen.stroke()
  }
  // the two arrow tips that say which way a handle is pulled
  function chevrons(q, u, color) {
    pen.strokeStyle = color
    pen.lineWidth = 2
    pen.beginPath()
    for (const s of [1, -1]) {
      const [x, y] = [q[0] + u[0] * 15 * s, q[1] + u[1] * 15 * s]
      pen.moveTo(x - u[0] * 4 * s - u[1] * 4, y - u[1] * 4 * s + u[0] * 4)
      pen.lineTo(x, y)
      pen.lineTo(x - u[0] * 4 * s + u[1] * 4, y - u[1] * 4 * s - u[0] * 4)
    }
    pen.stroke()
  }

  // The round handles of what is selected: { p, axis (it is pulled along) or level, up (with arrow tips), set(place) }
  let grabbed = null // of several places the one that was pulled last has the handle for its height
  function knobs() {
    const s = it()
    const shape = s && G().get(s.id)
    if (!shape || s.off || tool !== 'select' || s.open) return []
    const { to, eye } = camera(view)
    const dir = (v) => () => {
      const [a, b] = [to([0, 0, 0]), to(v)]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
    }
    const Z = [0, 0, 1]
    const seen = (v) => Math.abs(S.dot(v, eye)) < 0.985
    const size = (v) => Math.max(0.5, grid(v))
    const out = []
    if (s.t === 'solid' && s.kind === 'raise') {
      const z = shape.F.z
      const o = S.middleOf(shape)
      const top = shape.round ? S.cornersOf(shape)[1] : shape.tip ? shape.pts.at(-1) : S.add(shape.pts.slice(0, shape.base.length).reduce(S.add).map((v) => v / shape.base.length), S.mul(z, shape.h))
      if (o && seen(z)) out.push({ p: top, axis: z, up: 1, dir: dir(z), set: (p) => (s.h = Math.sign(s.h || 1) * size(S.dot(S.sub(p, top), z) + Math.abs(s.h))) })
    } else if (s.t === 'solid') {
      if (s.h && seen(Z)) out.push({ p: S.add(s.at, [0, 0, s.h]), axis: Z, up: 1, dir: dir(Z), set: (p) => (s.h = size(p[2] - s.at[2])) })
      if (s.w) {
        out.push({ p: S.add(s.at, [s.w / 2, 0, 0]), axis: [1, 0, 0], set: (p) => (s.w = size(2 * Math.abs(p[0] - s.at[0]))) })
        out.push({ p: S.add(s.at, [0, s.d / 2, 0]), axis: [0, 1, 0], set: (p) => (s.d = size(2 * Math.abs(p[1] - s.at[1]))) })
      } else {
        const a = Math.abs(eye[0]) > 0.7 ? [0, 1, 0] : [1, 0, 0]
        const k = s.a ? s.a / Math.sqrt(3) : s.r
        out.push({ p: S.add(s.at, S.mul(a, k)), axis: a, set: (p) => ((k) => (s.a ? (s.a = size(k * Math.sqrt(3))) : (s.r = size(k))))(Math.abs(S.dot(S.sub(p, s.at), a))) })
      }
    } else if (s.t === 'plane' && s.eq && seen(shape.n)) {
      const { n } = shape
      const L = Math.hypot(...s.eq.slice(0, 3))
      out.push({ p: S.sheetOf(shape).centre, axis: n, up: 1, dir: dir(n), set: (p) => (s.eq[3] = L === 1 ? grid(S.dot(p, n)) : Math.round(S.dot(p, s.eq) * 2) / 2 + 0) })
    } else {
      const own = T.ownPlaces(s)
      const at = Math.min(grabbed ?? own.length - 1, own.length - 1)
      own.forEach(([key, i], k) => {
        const p = i === null ? s[key] : s[key][i]
        const put = (q) => (i === null ? (s[key] = q) : (s[key][i] = q))
        if (s.t !== 'point') out.push({ p, k, set: (q) => put([grid(q[0]), grid(q[1]), p[2]]) })
        if (k !== at || !seen(Z)) return
        const o = 34 / (view.s * Math.cos(view.pitch))
        out.push({ p: S.add(p, [0, 0, o]), k, axis: Z, up: 1, dir: dir(Z), set: (q) => put([p[0], p[1], grid(q[2] - o)]) })
      })
    }
    return out
  }
  const knobAt = (X, Y, reach = 17) => {
    const { to } = camera(view)
    const list = knobs()
    let [best, near] = [-1, reach]
    list.forEach((h, i) => {
      const q = to(h.p)
      const d = Math.hypot(q[0] - X, q[1] - Y)
      if (d < near) [best, near] = [i, d]
    })
    return best
  }

  // ---- the hand
  // what the tool in hand would take here
  function under(X, Y) {
    const st = ask()
    if (T.PULLED.includes(tool)) return { kind: 'place', ...freeSpot(X, Y) }
    if (!st) return null
    const p = picker(g.o, G(), view)
    const good = (q) => q && (!st.only || st.only(q.s, g.o.find((i) => i.id === q.ref))) && q
    for (const w of st.want) {
      const q = w === 'place' ? p.place(X, Y, { quarters: true }) || (tool === 'point' && onSurface(p, X, Y)) || { kind: 'place', ...freeSpot(X, Y) } : w === 'spot' ? p.place(X, Y) : w === 'line' ? good(p.line(X, Y)) : w === 'plane' ? p.plane(X, Y) : p.any(X, Y, st.only || undefined)
      if (q) return q
    }
    return null
  }
  const freeSpot = (X, Y) => {
    const p = onLevel(view, 0, X, Y).map(grid)
    return { p, ref: p }
  }
  const onSurface = (p, X, Y) => {
    const q = p.any(X, Y, (s) => s.t === 'mesh' && s.f)
    if (!q) return null
    const [x, y] = q.p.map(grid)
    const at = [x, y, Number(q.s.f(x, y).toPrecision(6))]
    return at.every(Number.isFinite) && { kind: 'place', p: at, ref: at }
  }
  const spot = (e) => {
    const r = paper.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const turnBy = (dx, dy) => {
    view.yaw -= dx * 0.0085
    view.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, view.pitch + dy * 0.0085))
    draw()
  }
  const slide = (dx, dy) => {
    view.x += dx
    view.y += dy
    draw()
  }
  // one finger is the mouse, two move and zoom, and what the first one had begun is taken back (paperhand.js)
  papers(paper, {
    cancel() {
      const h = hold
      hold = hover = null
      if (h && ['grow', 'knob', 'carry'].includes(h.k) && JSON.stringify(g) !== last) {
        g = JSON.parse(last)
        solved = reach = null
        if (!it()) sel = null
        panel()
      }
      draw()
    },
    view({ from, to, scale }) {
      halt()
      view.x += to[0] - from[0]
      view.y += to[1] - from[1]
      zoom(scale, ...to)
    },
    end: (speed) => (stopFlick = flick(speed, slide)),
  })
  paper.addEventListener('contextmenu', (e) => e.preventDefault())
  paper.addEventListener('mousedown', (e) => e.button === 1 && e.preventDefault())
  paper.addEventListener('pointerdown', (e) => {
    const [X, Y] = spot(e)
    paper.focus({ preventScroll: true })
    closeParts()
    try {
      paper.setPointerCapture(e.pointerId)
    } catch {} // a pointer made by a script
    halt()
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) return (hold = { k: 'move', X, Y, x: view.x, y: view.y })
    const turn = { k: 'turn', X, Y, yaw: view.yaw, pitch: view.pitch, track: [[performance.now(), e.clientX, e.clientY]] }
    if (e.button === 2) return (hold = turn)
    if (tool === 'select') {
      const k = knobAt(X, Y, e.pointerType === 'mouse' ? 17 : 26)
      if (k >= 0) {
        const h = knobs()[k]
        const q = camera(view).to(h.p)
        if (h.k !== undefined) grabbed = h.k
        // (the handle for the height may have come to this place, so the list is another one now)
        const now = knobs().findIndex((x) => x.k === h.k && Boolean(x.up) === Boolean(h.up) && S.len(S.sub(x.p, h.p)) < 1e-9)
        return (hold = { k: 'knob', i: now, off: [q[0] - X, q[1] - Y], X, Y })
      }
      const f = picker(g.o, G(), view).any(X, Y)
      hold = { ...turn, found: f?.ref || null }
      const i = f && g.o.find((q) => q.id === f.ref)
      const from = i && (i.t === 'point' || (i.t === 'text' && typeof i.at?.[0] === 'number') || (i.t === 'solid' && i.id === sel) ? i.p || i.at : null)
      if (from) hold = { k: 'carry', id: i.id, from: [...from], a: onLevel(view, from[2], X, Y), X, Y, found: i.id }
      return
    }
    const q = under(X, Y)
    if (T.PULLED.includes(tool)) {
      const kind = tool === 'cube' ? 'box' : tool
      const s = { id: newId(), t: 'solid', kind, at: [...q.p], ...S.START[kind], ...(tool === 'cube' && { h: 4 }) }
      if (kind === 'sphere') s.at[2] += s.r
      g.o.push(s)
      if (S.cleanScene(g.o).length < g.o.length) return g.o.pop(), say('The drawing is full: remove something first.', true)
      sel = s.id
      solved = reach = null
      hold = { k: 'grow', s, p: q.p, X, Y, cube: tool === 'cube' }
      return draw()
    }
    if (q?.kind === 'place') hold = { k: 'raise', q, X, Y, free: typeof q.ref[0] === 'number' }
    else hold = { k: 'press', q, X, Y, turn }
    hover = q
    draw()
  })
  paper.addEventListener('pointermove', (e) => {
    const [X, Y] = spot(e)
    if (!hold) {
      if (gliding) return
      const had = hover
      hover = tool === 'select' ? null : under(X, Y)
      if (hover || had) draw()
      if (e.pointerType === 'mouse') paper.style.cursor = tool !== 'select' ? 'crosshair' : knobAt(X, Y) >= 0 || picker(g.o, G(), view).any(X, Y) ? 'pointer' : 'grab'
      return
    }
    let [dx, dy] = [X - hold.X, Y - hold.Y]
    if (!hold.went && Math.hypot(dx, dy) < slop(e)) return
    // (it begins where the finger is by now, so nothing jumps by the way it took to be sure)
    if (hold.k === 'press') hold = { ...hold.turn } // a pull with a tool in hand turns the view too
    if (!hold.went && hold.k === 'turn') Object.assign(hold, { X, Y }), (dx = dy = 0)
    hold.went = true
    if (hold.k === 'turn') {
      hover = null
      hold.track.push([performance.now(), e.clientX, e.clientY])
      view.yaw = hold.yaw - dx * 0.0085
      view.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, hold.pitch + dy * 0.0085))
      looked(null)
    } else if (hold.k === 'move') {
      view.x = hold.x + dx
      view.y = hold.y + dy
    } else if (hold.k === 'knob') {
      const h = knobs()[hold.i]
      if (h) h.set(h.axis ? onAxis(view, h.p, h.axis, X + hold.off[0], Y + hold.off[1]) : onLevel(view, h.p[2], X + hold.off[0], Y + hold.off[1]))
      moved()
    } else if (hold.k === 'carry') {
      const i = g.o.find((q) => q.id === hold.id)
      const p = onLevel(view, hold.from[2], X, Y)
      if (sel !== hold.id) (sel = hold.id), panel()
      i[i.p ? 'p' : 'at'] = [grid(hold.from[0] + p[0] - hold.a[0]), grid(hold.from[1] + p[1] - hold.a[1]), hold.from[2]]
      moved()
    } else if (hold.k === 'raise' && hold.free) {
      const z = grid(onAxis(view, hold.q.p, [0, 0, 1], hold.X, Y)[2])
      const p = [hold.q.p[0], hold.q.p[1], z]
      hover = { kind: 'place', p, ref: p }
    } else if (hold.k === 'grow') {
      const p = onLevel(view, hold.p[2], X, Y)
      const [a, b] = [Math.abs(p[0] - hold.p[0]), Math.abs(p[1] - hold.p[1])]
      const { s } = hold
      const r = Math.max(0.5, grid(Math.hypot(a, b)))
      if (hold.cube) s.w = s.d = s.h = Math.max(1, Math.round(2 * Math.max(a, b)))
      else if (s.w) (s.w = Math.max(1, Math.round(a * 2))), (s.d = Math.max(1, Math.round(b * 2)))
      else if (s.a) s.a = r * 2
      else s.r = r
      if (s.kind === 'sphere') s.at = [hold.p[0], hold.p[1], hold.p[2] + s.r]
      moved()
    }
    draw()
  })
  // while something is pulled only its numbers change in the panel
  const moved = () => {
    solved = reach = null
    // on a phone a new row would push the paper away under the finger: it waits until the hand is lifted
    if (hold.k === 'grow' && dialog.clientWidth < 760) return
    list()
    own()
  }
  const lift = (e) => {
    const h = hold
    hold = null
    if (!h) return
    const cancelled = e.type === 'pointercancel'
    if (h.k === 'turn' || h.k === 'carry') {
      if (!h.went && !cancelled && e.button === 0) choose(h.found ?? null)
    }
    if (h.k === 'turn' && h.went && e.pointerType === 'touch' && !cancelled) stopFlick = flick(speedOf(h.track, performance.now()), turnBy)
    if (h.k === 'raise' && !cancelled) take(hover || h.q)
    if (h.k === 'press' && !cancelled) h.q ? take(h.q) : say(ask()?.say || '', true)
    if (h.k === 'grow') pick('select')
    if (['knob', 'carry', 'grow'].includes(h.k)) changed()
    if (h.k === 'grow') showAll(true)
    if (h.k === 'raise') hover = null
    draw()
  }
  paper.addEventListener('pointerup', lift)
  paper.addEventListener('pointercancel', lift)
  paper.addEventListener('pointerleave', () => {
    if (hold || !hover) return
    hover = null
    draw()
  })
  paper.addEventListener('wheel', (e) => {
    e.preventDefault()
    halt()
    zoom(Math.exp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0014)), ...spot(e))
  }, { passive: false })
  let zoomed = false // by hand: then the size of the drawing is left alone
  function zoom(k, X, Y) {
    zoomed = true
    const s = Math.max(6, Math.min(400, view.s * k))
    const q = s / view.s
    Object.assign(view, { s, x: X - (X - view.x) * q, y: Y - (Y - view.y) * q })
    draw()
  }
  function choose(id) {
    if (sel === id) return
    sel = id
    grabbed = null
    panel()
    draw()
  }

  // ---- the tools: one pick after the other, until there is something to make
  function take(q) {
    const { to } = camera(view)
    const near = (a, b) => Math.hypot(to(a)[0] - to(b)[0], to(a)[1] - to(b)[1]) < 12
    if (tool === 'poly' && picks.length > 2 && near(q.p, picks[0].p)) return finishShape()
    if (tool === 'path' && picks.length > 1 && near(q.p, picks.at(-1).p)) return finishShape()
    if (tool === 'net') return unfold(g.o.find((i) => i.id === q.ref), q.s)
    if (tool === 'measure') {
      const i = g.o.find((x) => x.id === q.ref)
      const key = i.t === 'point' ? 'xyz' : 'm'
      i[key] ? delete i[key] : (i[key] = true)
      sel = i.id
      return changed()
    }
    picks.push(q)
    if (tool === 'section') return cutIt()
    if (ask() && !(['poly', 'path'].includes(tool) && picks.length === 12)) return hint(), draw()
    finishShape()
  }
  function finishShape() {
    const now = T.make(tool, picks, g.o, newId)
    if (now.say !== undefined) {
      picks = ['poly', 'path'].includes(tool) && picks.length < 3 ? picks : []
      hint()
      if (now.say) say(now.say, true)
      return draw()
    }
    picks = []
    put(now)
    if (tool === 'text') $('.sp-own [data-n="s"]')?.select()
    else if (tool === 'raise' || T.WRITTEN.includes(tool)) pick('select')
    else hint()
  }
  function put({ add, sel: id }) {
    g.o.push(...S.cleanScene([...g.o, ...add]).slice(g.o.length))
    sel = id
    grabbed = null
    changed()
    panel()
    // what reaches out of sight is brought into it
    if (add.some((i) => i.t !== 'point')) showAll(true)
  }
  function cutIt() {
    const body = g.o.find((i) => i.id === picks[0].ref)
    const planes = g.o.filter((i) => !i.off && G().get(i.id)?.t === 'plane')
    const cuts = (p) => g.o.some((i) => i.t === 'cut' && i.of === body.id && i.plane === p.id)
    let p = picks[1] ? planes.find((i) => i.id === picks[1].ref) : planes.length === 1 ? planes[0] : null
    if (!picks[1] && planes.length > 1) {
      const chosen = it()
      if (planes.includes(chosen) && !cuts(chosen)) p = chosen
      else if (planes.some((q) => !cuts(q))) return hint(), draw()
    }
    if (!picks[1] && p && (cuts(p) || !S.solve([...g.o, { id: 'q', t: 'cut', of: body.id, plane: p.id }]).get('q'))) p = null
    const add = []
    if (!p) add.push((p = T.planeFor(G().get(body.id), g.o, newId)))
    add.push({ id: newId(), t: 'cut', of: body.id, plane: p.id })
    picks = []
    const next = S.cleanScene([...g.o, ...add])
    if (next.length < g.o.length + add.length) return hint(), say('The drawing is full: remove something first.', true), draw()
    if (!S.solve(next).get(add.at(-1).id)) return hint(), say('These two don’t meet.', true), draw()
    delete body.open
    put({ add, sel: p.eq ? p.id : add.at(-1).id })
    pick('select')
    if (p.eq) say('Pull the round handle to move the cut.')
  }
  function unfold(i, s) {
    if (s.round === 'sphere') return say('A sphere has no net: it can’t be laid flat.', true)
    if (!S.hasNet(s)) return say('This solid has no net here: a corner of its base points inwards.', true)
    sel = i.id
    pick('select')
    const from = i.open || 0
    const to = from > 0.5 ? 0 : 1
    const a = { ...view }
    i.open = to || 0.001
    solved = reach = null
    const b = fitted(view)
    i.open = from
    const { id } = i
    const own_ = () => g.o.find((x) => x.id === id)
    glide(900, (k) => {
      const x = own_()
      if (!x) return
      x.open = from + (to - from) * k
      solved = reach = null
      if (to) for (const q of ['s', 'x', 'y']) view[q] = a[q] + (b[q] - a[q]) * k
      const r = $('.sp-own [data-n="open"]')
      if (r) r.value = x.open
    }, () => {
      const x = own_()
      if (x && !to) delete x.open
      changed()
    })
  }
  function pick(id) {
    tool = id
    picks = []
    hover = null
    closeParts()
    $('.gr-stage').classList.toggle('drawing', id !== 'select')
    paper.style.cursor = id === 'select' ? '' : 'crosshair'
    if (id === 'surface') return pick('select'), write.focus(), say('Write the surface, such as z = x² − y², and press Enter.')
    if (T.WRITTEN.includes(id)) return finishShape()
    bar()
    strip()
    hint()
    draw()
  }
  const hint = () => (tool === 'select' ? say() : say(ask()?.say || T.next(tool, [])?.say || 'Press where its middle stands and pull out its size.'))

  // ---- the view
  const room = () => (dialog.clientWidth < 760 ? [14, 60, W - 14, H - 150] : [334, 78, W - 34, H - (dialog.clientWidth < 1330 ? 210 : 180)])
  function fitted(v) {
    const [x, y, X, Y] = room()
    const f = framed(g.o, v, Math.max(80, X - x), Math.max(80, Y - y), { big: 110, axes: !g.bare, floor: !g.open })
    return { ...v, s: f.view.s, x: f.view.x + x + (X - x - f.w) / 2, y: f.view.y + y + (Y - y - f.h) / 2 }
  }
  // gently: only when something stands outside the paper
  function showAll(gently = false) {
    const b = fitted(view)
    if (gently && b.s > view.s * 0.8) return
    zoomed = false
    const a = { ...view }
    glide(360, (t) => {
      for (const k of ['s', 'x', 'y']) view[k] = a[k] + (b[k] - a[k]) * t
    })
  }
  function lookFrom(k) {
    const a = { ...view }
    const [yaw, pitch] = LOOK[k].map(rad)
    const b = fitted({ ...view, yaw, pitch })
    const turn = Math.atan2(Math.sin(yaw - a.yaw), Math.cos(yaw - a.yaw))
    looked(k)
    glide(520, (t) => {
      view.yaw = a.yaw + turn * t
      view.pitch = a.pitch + (pitch - a.pitch) * t
      for (const q of ['s', 'x', 'y']) view[q] = a[q] + (b[q] - a[q]) * t
    })
  }
  const looked = (k) => root.querySelectorAll('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === k))

  // ---- the bar: every common tool by its name, the rest under All parts
  const toolHtml = (id) => {
    const t = T.TOOLS[id]
    return `<button type="button" class="fig-tool" data-tool="${id}" aria-pressed="${id === tool}">${icon(t.icon)}<span class="tn"${titled(t.name)}</span>${t.key ? `<kbd>${t.key}</kbd>` : ''}</button>`
  }
  let barHtml = ''
  function bar() {
    const b = (id, name, svg, off = false) => `<button type="button" data-sp="${id}" aria-label="${name}"${off ? ' disabled' : ''}>${svg}</button>`
    const row = (r) => r.map((l) => l.map(toolHtml).join('')).join('<i></i>')
    const sight = T.ROWS.flat(2)
    const html = `<div class="gr-row">${row(T.ROWS[0])}</div><div class="gr-row">${row(T.ROWS[1])}<i></i>${sight.includes(tool) ? '' : toolHtml(tool)}<button type="button" class="fig-tool" data-sp="parts" aria-expanded="${!$('.sp-all').hidden}">${ICON.parts}<span class="tn">All parts</span></button><i></i>${b('out', 'Show more', ICON.minus)}${b('in', 'Show less', ICON.plus)}${b('all', 'Show all', ICON.all)}<i></i>${b('undo', 'Undo', ICON.undo, !undo.length)}${b('redo', 'Redo', ICON.redo, !redo.length)}</div>`
    if (html === barHtml) return
    const host = $('.gr-tools')
    const had = host.contains(document.activeElement) && document.activeElement.dataset
    const scrolled = [...host.children].map((q) => q.scrollLeft)
    host.innerHTML = barHtml = html
    scrolled.forEach((v, i) => v && (host.children[i].scrollLeft = v))
    if (had) host.querySelector(had.tool ? `[data-tool="${had.tool}"]` : `[data-sp="${had.sp}"]:not(:disabled)`)?.focus()
  }
  function parts() {
    const q = $('[data-sp="find"]').value.trim().toLowerCase()
    const found = (id) => [T.TOOLS[id].name, there(T.TOOLS[id].name)].some((n) => n.toLowerCase().includes(q))
    const html = Object.entries(T.GROUPS).map(([name, l]) => {
      const s = l.filter(found)
      return s.length ? `<section><h4${titled(name)}</h4>${s.map((id) => `<button type="button" data-tool="${id}">${icon(T.TOOLS[id].icon)}<span${titled(T.TOOLS[id].name)}</span></button>`).join('')}</section>` : ''
    }).join('')
    $('.sp-parts').innerHTML = html || '<p>No tool has that name.</p>'
  }
  function openParts() {
    $('.sp-all').hidden = false
    $('[data-sp="find"]').value = ''
    parts()
    bar()
    $('[data-sp="find"]').focus()
  }
  function closeParts() {
    if ($('.sp-all').hidden) return
    $('.sp-all').hidden = true
    bar()
  }

  // ---- the panel: what is written, the list, the numbers of what is selected
  // A formula field that also works without the editor package: { tex(), set(tex), focus(), blank() }
  function formula(el, label, { edit = () => {}, enter = () => {} }) {
    let quiet = true
    const f = mathLine(el, { edit: () => quiet || edit(), enter })
    if (f) {
      f.config({ autoOperatorNames: 'sin cos tan cot arcsin arccos arctan sinh cosh tanh ln lg log exp abs' })
      Object.assign(el.querySelector('textarea') || {}, { ariaLabel: word(label) })
      quiet = false
      return { tex: () => trimTex(f.latex()), focus: () => f.focus(), set: (t) => ((quiet = true), f.latex(t), (quiet = false)) }
    }
    const input = document.createElement('input')
    input.className = 'gr-f'
    input.setAttribute('aria-label', word(label))
    input.autocomplete = 'off'
    el.replaceWith(input)
    input.addEventListener('input', () => edit())
    input.addEventListener('keydown', (e) => e.key === 'Enter' && (e.stopPropagation(), enter()))
    return { tex: () => input.value.trim(), focus: () => input.focus(), set: (t) => (input.value = t) }
  }
  const err = (t = '') => ($('.sp-err').textContent = t)
  const write = formula($('.sp-write .gr-mf'), 'Write a point, a plane, a sphere, a surface or a curve', {
    edit: () => {
      err()
      $('.sp-write').classList.toggle('blank', !write.tex())
    },
    enter: () => written(),
  })
  $('.sp-write').classList.add('blank')
  function written() {
    const tex = write.tex()
    if (!tex) return write.focus()
    const r = read(tex)
    if (!r || r.say) return err(r?.say || 'This can’t be read yet. Try x + 2y − z = 4 or z = x² − y².')
    const n = { id: newId(), ...r }
    if (n.t === 'point') Object.assign(n, { name: r.name && !g.o.some((i) => i.name === r.name) ? r.name : T.freeNames(g.o)[0], drop: true })
    if (n.t === 'plane') n.name = T.planeName(g.o)
    if (S.cleanScene([...g.o, n]).length <= g.o.length) return err('The drawing is full: remove something first.')
    write.set('')
    $('.sp-write').classList.add('blank')
    put({ add: [n], sel: n.id })
    write.focus()
  }

  // what stands behind the name in the list: [text] or a formula as { tex }
  function second(i, s) {
    if (!s) return i.t === 'cut' || i.t === 'meet' || i.meet ? 'They don’t meet' : 'Nothing is left of it'
    if (i.t === 'surface') return { tex: i.f ? `z=${texOf(i.f)}` : texOf(i.eq) }
    if (i.t === 'turn') return { tex: `y=${texOf(i.f)}` }
    if (i.t === 'curve') return { tex: `(${i.f.map(texOf).join(';\\ ')})` }
    if (i.t === 'text') return i.s
    if (s.t === 'point') return S.coords(s.p)
    if (s.t === 'plane') return S.planeText(s.e)
    if (s.t === 'solid') {
      const k = s.F.k
      if (s.round) return `r = ${S.num(s.r * k)}${s.h ? `, h = ${S.num(s.h * k)}` : ''}`
      let o = i
      while (o.t === 'image') o = g.o.find((x) => x.id === o.of)
      return o.w ? [o.w, o.d, o.h].map((v) => S.num(v * k)).join(' × ') : o.a ? `a = ${S.num(o.a * k)}` : `h = ${S.num(s.h * k)}`
    }
    if (s.t === 'angle') return `${S.num(s.deg)}°`
    if (s.t === 'line') return s.kind === 'vector' ? S.coords(S.sub(s.b, s.a)) : s.gap || s.kind === 'segment' ? S.num(S.len(S.sub(s.b, s.a))) : ''
    if (s.r) return `r = ${S.num(s.r)}`
    return ''
  }
  const inks = (i, s) => {
    const c = colorOf(i, s)
    return `--c:${LIGHT[c]};--c-night:${NIGHT[c]}`
  }
  let rows = ''
  function list() {
    const html = g.o.map((i) => {
      const s = G().get(i.id)
      const b = second(i, s)
      // a section and a curve where things meet say what they are
      const kind = i.t === 'cut' && s?.name ? s.name : S.titleOf(i, s)
      const tail = b.tex ? `<span translate="no">${mathHtml(b.tex)}</span>` : /^(They|Nothing)/.test(b) ? `<span>${b}</span>` : `<span translate="no">${esc(b)}</span>`
      return `<div class="gr-curve sp-it${i.id === sel ? ' on' : ''}${i.off ? ' off' : ''}" data-id="${i.id}" style="${inks(i, s)}"><button type="button" class="gr-dot" data-sp="eye" aria-label="${i.off ? 'Show it' : 'Hide it'}">${ICON.eye}</button><button type="button" class="sp-nm" data-sp="row" aria-pressed="${i.id === sel}"><b${titled(kind)}</b>${i.name ? `<i translate="no">${mathHtml(i.name)}</i>` : ''}${tail}</button><button type="button" class="gr-x" data-sp="del" aria-label="Remove it">${ICON.x}</button></div>`
    }).join('')
    if (html === rows) return
    const host = $('.sp-list')
    const had = host.contains(document.activeElement) && [document.activeElement.closest('[data-id]')?.dataset.id, document.activeElement.dataset.sp]
    host.innerHTML = rows = html
    if (had) host.querySelector(`[data-id="${had[0]}"] [data-sp="${had[1]}"]`)?.focus({ preventScroll: true })
  }

  // the numbers of what is selected: [name, label, value]
  function numbersOf(i) {
    const xyz = (key, p) => ['x', 'y', 'z'].map((l, k) => [`${key}.${k}`, l, p[k]])
    if (i.t === 'solid') {
      const size = i.kind === 'raise' ? [['h', 'Height', i.h]] : i.a ? [['a', 'Edge', i.a]] : [...(i.w ? [['w', 'Along x', i.w], ['d', 'Along y', i.d]] : [['r', i.n ? 'To a corner' : 'Radius', i.r]]), ...(i.h ? [['h', 'Height', i.h]] : []), ...(i.n ? [['n', 'Sides', i.n]] : [])]
      return [size, ...(i.at ? [xyz('at', i.at)] : [])]
    }
    if (i.t === 'turn' || i.t === 'curve') return [[['from', 'From', i.from], ['to', 'To', i.to]]]
    if (i.t === 'image' && i.v !== undefined) return [[['v', i.by === 'line' ? 'Angle in degrees' : 'How many times', i.v]]]
    return T.ownPlaces(i).map(([key, k]) => Object.assign(xyz(k === null ? key : `${key}.${k}`, k === null ? i[key] : i[key][k]), { of: k === null ? '' : `Point ${k + 1}` }))
  }
  const value = (i, path) => path.split('.').reduce((v, k) => v?.[k], i)
  const FORMULAS = { surface: ['f', 'eq'], turn: ['f'], curve: ['f.0', 'f.1', 'f.2'] }
  const LEAD = { surface: { f: 'z=' }, turn: { f: 'y=' }, curve: { 'f.0': 'x=', 'f.1': 'y=', 'f.2': 'z=' } }
  let ownFor = ''
  let ownFields = {}
  function own() {
    const i = it()
    const box = $('.sp-own')
    const s = i && G().get(i.id)
    const rowsOf = i ? numbersOf(i) : []
    const forms = i ? (FORMULAS[i.t] || []).filter((k) => value(i, k) !== undefined) : []
    const slide = i?.t === 'solid' && s && S.hasNet(s) ? 'open' : i?.t === 'turn' ? 'a' : ''
    const plane = i?.t === 'plane' && i.eq
    box.hidden = !i || !(rowsOf.length || forms.length || slide || plane || i.t === 'text')
    const key = box.hidden ? '' : [i.id, i.t, rowsOf.flat().map((n) => n[0] + n[1]), forms, slide].join()
    if (key !== ownFor) {
      ownFor = key
      ownFields = {}
      const field = ([k, label, v]) => `<label><span>${label}</span><input data-n="${k}" autocomplete="off" spellcheck="false" value="${esc(S.num(v, 7))}"></label>`
      box.innerHTML = box.hidden ? '' : `${forms.map((k) => `<div class="gr-line sp-form"><span class="sp-lead" translate="no">${LEAD[i.t][k] ? mathHtml(LEAD[i.t][k]) : ''}</span><span class="gr-mf" data-f="${k}" translate="no"></span></div>`).join('')}${plane ? `<label class="sp-wide"><span>Equation</span><input data-n="eq" autocomplete="off" spellcheck="false" value="${esc(S.planeText(i.eq))}"></label>` : ''}${i.t === 'text' ? `<label class="sp-wide"><span>Text</span><input data-n="s" maxlength="80" autocomplete="off" value="${esc(i.s)}"></label>` : ''}${rowsOf.map((r) => `${r.of ? `<h4>${r.of}</h4>` : ''}<div class="sp-nums">${r.map(field).join('')}</div>`).join('')}${slide ? `<label class="sp-slide"><span>${slide === 'open' ? 'Unfold' : 'How far round'}</span><input type="range" min="${slide === 'open' ? 0 : 0.01}" max="1" step="any" data-n="${slide}" value="${i[slide] || 0}"></label>` : ''}`
      if (slide) dressSlider($(`.sp-own [data-n="${slide}"]`))
      for (const k of forms) {
        const f = (ownFields[k] = formula(box.querySelector(`[data-f="${k}"]`), 'Formula', { edit: () => formulaTyped(k, f), enter: () => paper.focus() }))
        f.set(texOf(value(i, k)))
        f.was = value(i, k)
      }
      return
    }
    // the same thing: only the numbers that changed, and never the field that is written in
    for (const el of box.querySelectorAll('[data-n]')) {
      if (el === document.activeElement && el.type !== 'range') continue
      const k = el.dataset.n
      const v = k === 'eq' ? S.planeText(i.eq) : k === 's' ? i.s : el.type === 'range' ? String(i[k] || 0) : S.num(value(i, k), 7)
      if (el.value !== v) el.value = v
      el.removeAttribute('aria-invalid')
    }
    for (const k in ownFields) if (ownFields[k].was !== value(i, k)) ownFields[k].set(texOf((ownFields[k].was = value(i, k))))
  }
  const setIn = (i, path, v) => {
    const l = path.split('.')
    const end = l.pop()
    l.reduce((o, k) => o[k], i)[end] = v
  }
  function formulaTyped(k, f) {
    const i = it()
    if (!i) return
    const tex = f.tex()
    const good = tex.length <= 160 && (k === 'eq' ? tex.split('=').length === 2 && tex.split('=').every((q) => fnOf(q)) : fnOf(tex, i.t === 'curve' ? 't' : i.t === 'turn' ? 'x' : 'xyz'))
    root.querySelector(`.sp-form:focus-within`)?.classList.toggle('bad', !good)
    if (!good) return
    f.was = tex
    setIn(i, k, tex)
    changed(`f${k}`)
  }
  root.addEventListener('input', (e) => {
    const k = e.target.dataset.n
    if (e.target.dataset.sp === 'find') return parts()
    if (e.target.dataset.d === 'name') {
      const i = it()
      const v = e.target.value.trim()
      v ? (i.name = v) : delete i.name
      return changed('name')
    }
    const i = k && it()
    if (!i) return
    const bad = (b) => (e.target.toggleAttribute('aria-invalid', b), b)
    if (e.target.type === 'range') {
      halt()
      i[k] = Number(e.target.value)
      if (k === 'open' && !i.open) delete i.open
      return changed(k)
    }
    if (k === 's') {
      if (bad(!e.target.value.trim())) return
      i.s = e.target.value
      return changed('s')
    }
    if (k === 'eq') {
      const r = read(e.target.value)
      if (bad(r?.t !== 'plane')) return
      i.eq = r.eq
      return changed('eq')
    }
    const v = T.typed(e.target.value)
    const size = ['w', 'd', 'h', 'r', 'a'].includes(k)
    if (bad(v === null || (size && !(i.kind === 'raise' ? v : v > 0)) || (size && Math.abs(v) > 100) || (k === 'n' && !(Number.isInteger(v) && v >= 3 && v <= 12)) || (k === 'from' && !(v < i.to)) || (k === 'to' && !(v > i.from)) || (k === 'v' && !v) || (i.t === 'turn' && Math.abs(v) > 20) || (k === 'v' && i.by === 'scale' && Math.abs(v) > 20))) return
    if (k === 'n') delete i.names
    setIn(i, k, v)
    changed(k)
  })

  // ---- over the tools: what is selected, its colour, and what can be said about it, as words
  function wordsOf(i, s) {
    const l = []
    const add = (id, name, on) => l.push([id, name, on])
    if (s.t === 'solid') {
      if (!s.round) add('names', 'Name the corners', Boolean(i.names))
      if (i.t === 'solid') add('m', 'Write its size', i.m)
      if (i.kind === 'raise') add('tip', 'To a tip', i.tip)
      add('cut', 'Cut it')
    }
    if (s.t === 'line' && i.t !== 'gap') {
      if (i.t === 'vector') add('steps', 'Components', i.steps)
      if (['segment', 'vector'].includes(s.kind)) add('m', 'Write its length', i.m)
      if (i.t !== 'vector') add('dash', 'Dashed', i.dash)
    }
    if (s.t === 'path' && s.area) add('m', 'Write its area', i.m)
    if (s.t === 'mesh' && s.volume) add('m', 'Write its volume', i.m)
    if (s.t === 'point') {
      add('xyz', 'Write its coordinates', i.xyz)
      add('drop', 'Lines to the axes', i.drop)
    }
    if (i.by === 'perp' && G().thing(i.to)?.t === 'line') {
      add('asplane', 'Plane', i.t === 'plane')
      add('asline', 'Line', i.t === 'line')
    }
    if (i.t === 'circle' && i.pts.length === 2) add('way', 'Another direction')
    if (i.t === 'turn') {
      add('roundx', 'Round the x axis', i.axis === 'x')
      add('roundy', 'Round the y axis', i.axis === 'y')
    }
    return l
  }
  let stripHtml = ''
  function strip() {
    const i = it()
    const s = i && G().get(i.id)
    const c = i && colorOf(i, s)
    const html = !i ? '' : `<b${titled(S.titleOf(i, s))}</b>${i.t === 'text' || i.t === 'gap' ? '' : `<input class="gr-in" data-d="name" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(i.name || '')}" placeholder="${word('name')}" aria-label="Its name" translate="no">`}<div class="gr-look">${COLOR_NAMES.map((name, k) => `<button type="button" class="gr-sw" data-ink="${k}" aria-label="${name}" aria-pressed="${S.COLORS[k] === c}" style="--c:${LIGHT[S.COLORS[k]]};--c-night:${NIGHT[S.COLORS[k]]}"></button>`).join('')}</div>${s ? wordsOf(i, s).map(([id, name, on]) => `<button type="button" class="gr-sw gr-word" data-word="${id}"${on === undefined && (id === 'cut' || id === 'way') ? '' : ` aria-pressed="${Boolean(on)}"`}><span${titled(name)}</span></button>`).join('') : ''}<button type="button" class="gr-sw gr-word" data-word="bin">${ICON.bin}<span>Remove</span></button>`
    if (html === stripHtml) return
    const host = $('.gr-draw')
    const at = host.contains(document.activeElement) ? document.activeElement : null
    if (at?.dataset.d === 'name') return (stripHtml = '') // it is written in; the rest comes with the next change
    const had = at && (at.dataset.word ? `[data-word="${at.dataset.word}"]` : `[data-ink="${at.dataset.ink}"]`)
    host.innerHTML = stripHtml = html
    if (had) host.querySelector(had)?.focus({ preventScroll: true })
  }
  function sayWord(id) {
    const i = it()
    const s = i && G().get(i.id)
    if (!i) return
    if (id === 'bin') return remove(i.id)
    if (id === 'cut') {
      tool = 'section'
      picks = [{ ref: i.id, kind: 'solid', s }]
      return cutIt()
    }
    if (id === 'names') i.names ? delete i.names : (i.names = T.freeNames(g.o, s.pts.length))
    else if (id === 'asline' || id === 'asplane') {
      i.t = id === 'asline' ? 'line' : 'plane'
      if (!G().get(i.id) || !S.solve(g.o).get(i.id)) {
        i.t = id === 'asline' ? 'plane' : 'line'
        return say('The point is on the line, so there is more than one perpendicular here.', true)
      }
      id === 'asline' ? delete i.name : (i.name = T.planeName(g.o))
    } else if (id === 'way') {
      const l = ['z', 'x', 'y']
      for (let k = 0; k < 3; k++) {
        i.n = l[(l.indexOf(i.n) + 1) % 3]
        if (S.solve(g.o).get(i.id)) break
      }
    } else if (id === 'roundx' || id === 'roundy') i.axis = id.at(-1)
    else i[id] ? delete i[id] : (i[id] = true)
    changed()
  }
  function remove(id) {
    g.o = T.without(g.o, id)
    if (!it()) sel = null
    picks = []
    changed()
    panel()
    if (!g.o.length || (!zoomed && fitted(view).s > view.s * 1.5)) showAll()
  }
  function panel() {
    list()
    own()
    strip()
    bar()
    for (const b of root.querySelectorAll('[data-show]')) b.setAttribute('aria-pressed', !g[b.dataset.show])
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    const d = b?.dataset
    if (!d) return
    if (d.tool) return pick(d.tool === tool ? 'select' : d.tool), paper.focus({ preventScroll: true })
    if (d.view) return lookFrom(d.view)
    if (d.show) {
      g[d.show] = !g[d.show]
      changed()
      return panel()
    }
    if (d.ink && it()) return (it().c = Number(d.ink)), changed()
    if (d.word) return sayWord(d.word)
    const row = b.closest('[data-id]')?.dataset.id
    switch (d.sp) {
      case 'cancel': return finish(false)
      case 'done': return finish(true)
      case 'add': return written()
      case 'last': return bringBack()
      case 'undo': return go(undo, redo)
      case 'redo': return go(redo, undo)
      case 'in': return halt(), zoom(1.25, W / 2, H / 2)
      case 'out': return halt(), zoom(0.8, W / 2, H / 2)
      case 'all': return showAll()
      case 'parts': return $('.sp-all').hidden ? openParts() : closeParts()
      case 'del': return remove(row)
      case 'row':
        if (tool !== 'select') pick('select')
        return choose(sel === row ? null : row)
      case 'eye': {
        const i = g.o.find((x) => x.id === row)
        i.off ? delete i.off : (i.off = true)
        return changed()
      }
    }
  })

  // ---- keys
  root.addEventListener('dq-history', (e) => (e.detail === 'redo' ? go(redo, undo) : go(undo, redo)))
  const keys = (e) => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key === 'Enter') return e.preventDefault(), finish(true)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (!$('.sp-all').hidden) return closeParts(), paper.focus()
      if (typing(e.target)) return paper.focus()
      if (picks.length) return (picks = []), hint(), draw()
      if (tool !== 'select') return pick('select')
      if (sel) return choose(null)
      return finish(false)
    }
    if (e.key === 'Enter' && e.target.dataset?.sp === 'find') {
      e.preventDefault()
      return $('.sp-parts [data-tool]')?.click()
    }
    if (e.key === 'Enter' && typing(e.target)) {
      if (e.target.tagName === 'INPUT') e.preventDefault(), paper.focus()
      return
    }
    if (e.key === 'Tab') {
      const all = [...root.querySelectorAll('button, input, textarea, .gr-paper')].filter((x) => (x.offsetParent || x.tagName === 'TEXTAREA') && !x.disabled && !x.hidden)
      const [first, end] = [all[0], all.at(-1)]
      if (e.shiftKey ? e.target === first : e.target === end) e.preventDefault(), (e.shiftKey ? end : first).focus()
      return
    }
    if (typing(e.target) || mod || e.altKey) return
    if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return
    if (e.key === 'Enter' && picks.length > 1 && ['poly', 'path'].includes(tool)) return e.preventDefault(), finishShape()
    if (e.key === '+' || e.key === '-') return e.preventDefault(), halt(), zoom(e.key === '-' ? 0.8 : 1.25, W / 2, H / 2)
    if ((e.key === 'Delete' || e.key === 'Backspace') && sel) return e.preventDefault(), remove(sel)
    const by = ARROWS[e.key]
    if (by && e.target.type !== 'range') return e.preventDefault(), nudge(by, e.shiftKey)
    const id = Object.keys(T.TOOLS).find((k) => T.TOOLS[k].key === e.key.toUpperCase())
    if (!id) return
    e.preventDefault()
    e.stopPropagation()
    pick(id)
  }
  // The arrow keys move what is selected along the axis that points most that way on the paper, with Shift up and down;
  // with nothing selected they turn the view.
  function nudge([x, y], shift) {
    const i = it()
    const p = i && (i.p || (typeof i.at?.[0] === 'number' && i.t !== 'plane' && i.at))
    if (!p) {
      halt()
      view.yaw -= x * 0.09
      view.pitch = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, view.pitch + y * 0.09))
      looked(null)
      return draw()
    }
    if (shift && y) p[2] = grid(p[2] + y / 2)
    else {
      const { right, up } = camera(view)
      const way = [0, 1].map((k) => right[k] * x + up[k] * y)
      const k = Math.abs(way[0]) > Math.abs(way[1]) ? 0 : 1
      p[k] = grid(p[k] + Math.sign(way[k] || 1) / 2)
    }
    changed('nudge')
  }
  root.addEventListener('keydown', keys)
  const lost = (e) => {
    if (!strayKey(e, root)) return
    paper.focus({ preventScroll: true })
    keys(e)
    if (e.defaultPrevented) e.stopPropagation()
  }
  window.addEventListener('keydown', lost, true)

  // ---- opening and closing: the window grows out of what was pressed, and goes back into its place in the answer
  const fly = (rect, away, after) => flies(dialog, rect, away, after)
  let warned = false
  function finish(save) {
    halt()
    if (save && !g.o.length) return say('There is nothing to place yet.', true)
    const out = save ? figure() : null
    if (out && !F.fits(out)) return say('This drawing is too large for an answer. Remove something first.', true)
    if (!save && undo.length && !warned) {
      warned = true
      return say('This closes the drawing without your changes. Press Cancel again to close it.', true)
    }
    if (undo.length) keepNow()
    release()
    clearTimeout(keepTimer)
    clearTimeout(sayTimer)
    window.removeEventListener('pagehide', keepNow)
    window.removeEventListener('keydown', lost, true)
    unwatch(pap)
    sized.disconnect()
    themed.disconnect()
    dialog.inert = true
    root.classList.add('closing', ...(out && !still() ? ['home'] : []))
    document.documentElement.classList.remove('fig-open')
    const gone = () => root.remove()
    if (back?.focus) quietly(back)
    done(out)
    if (!out || still()) return setTimeout(gone, 160)
    fliesHome(dialog, encodeURIComponent(F.toJson(out)), gone)
  }
  leaveNow = () => {
    if (undo.length && g.o.length) keepNow(), finish(true)
    warned = true
    if (open) finish(false)
  }
  window.addEventListener('pagehide', keepNow)

  const sized = new ResizeObserver(() => {
    const [w, h] = [paper.clientWidth, paper.clientHeight]
    if (!w || !h) return
    const first = !W
    if (!first) (view.x += (w - W) / 2), (view.y += (h - H) / 2)
    ;[W, H] = [w, h]
    if (first) Object.assign(view, fitted(view))
    paint() // at once: a canvas with a new size is empty
  })
  sized.observe(paper)
  const themed = new MutationObserver(draw)
  themed.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  texReady(draw)
  watch(pap)
  if (was) for (const k in LOOK) if (LOOK[k][0] === was.view[0] && LOOK[k][1] === was.view[1]) looked(k)
  if (!was) looked('corner')
  lastPanel()
  panel()
  if (!told) say(touchFirst() ? HINT_TOUCH : HINT)
  told = true
  for (const box of [$('.gr-side'), ...root.querySelectorAll('.gr-side > section')]) follow(box, { quiet: 600 })
  for (const box of [$('.gr-dock'), $('.gr-bar')]) follow(box, { quiet: 600, end: true })
  fly(opener?.getBoundingClientRect?.(), false)
  const first = () => paper.focus({ preventScroll: true })
  first()
  requestAnimationFrame(first)
}
