// The graph builder: write functions, set points, choose what the axes show, their units and their scale. It makes a
// figure (public/figure.js: graph-paper axes, curves, data points, a fitted line, an area), so the graph sits in an
// answer, is saved, printed and graded like any other figure. It opens from the ribbon's Graph button, Ctrl+G, ⌘K or
// a click on such a graph in an editor.
//
// The paper fills the window (public/graphpaper.js) and the controls float over it. A letter in a formula becomes a
// slider. On the paper: a click sets a point (on the small squares, or on a curve that is near; Alt: anywhere), a
// point can be dragged and moved with the arrow keys, dragging the paper moves the view, the wheel zooms where the
// pointer is, dragging the numbers of an axis stretches it. A second picture opens below (public/graphmore.js).
// The answer gets the frame: the part of the paper that the panels leave free, from xmin to xmax and ymin to ymax.

import * as F from './figure.js'
import * as R from './realfn.js'
import { mathHtml } from './texmath.js'
import { dressSlider } from './slider.js'
import { Paper, tween, stop, still, out as easeOut } from './graphpaper.js'
import { More } from './graphmore.js'
import { cropped } from './figureui.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const p6 = (v) => Number(Number(v).toPrecision(6))
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const MAX_CURVES = 6
const MAX_POINTS = 60
// "2,5" and "−3" as numbers; '' and half-typed ones are null
const numberOf = (s) => {
  const t = String(s ?? '').trim().replace(',', '.').replace(/^[−–]/, '-')
  return t && Number.isFinite(Number(t)) ? p6(t) : null
}
const shown = (v) => (v == null ? '' : String(v).replace('-', '−').replace('.', ','))
const coord = (p, i) => (p[i] == null ? '' : F.coordText(p, i))
const digits = (v, n = 2) => F.tickText(Number(v.toFixed(n)) + 0)

const FRESH = {
  math: { x: 1.5, y: 1, w: 12, h: 8, xl: 'x', yl: 'y', xmin: -6, xmax: 6, ymin: -4, ymax: 4 },
  physics: { x: 1.5, y: 1, w: 12, h: 8, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 10, ymin: 0, ymax: 10 },
}
const icon = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const ICON = {
  x: icon('<path d="m4.5 4.5 7 7m0-7-7 7"/>'),
  plus: icon('<path d="M8 3.5v9M3.5 8h9"/>'),
  minus: icon('<path d="M3.5 8h9"/>'),
  play: icon('<path d="M5 3.2v9.6l7.5-4.8z"/>'),
  pause: icon('<path d="M5.5 3.5v9M10.5 3.5v9"/>'),
  area: icon('<path d="M2.5 13.5h11M3.5 13.5V9c2-4 5-5 9-5.5v10"/>'),
  more: icon('<rect x="2.5" y="2.5" width="11" height="5" rx="1.5"/><rect x="2.5" y="9.5" width="11" height="4" rx="1.5"/>'),
  all: icon('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>'),
  undo: icon('<path d="M5.5 3 2.5 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H6"/>'),
}
const VIEW = ['xmin', 'xmax', 'ymin', 'ymax']
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }
const HINT = 'Click to set a point, scroll to zoom, or drag the numbers of an axis to stretch it.'

let open = false
let told = false // the hint is read once per visit
export const isOpen = () => open
let leaveNow = null
// the page goes elsewhere (Back): closes with what is drawn, or without when nothing was changed
export const leave = () => leaveNow?.()

// Opens the builder. figure: a graph to change, or null for a new one; physics: a new one starts with time and speed;
// from: the element it grows out of. Resolves with the figure when it is inserted, or null when it is closed without.
export function edit(figure = null, { physics = false, from = null } = {}) {
  if (open) return Promise.resolve(null)
  open = true
  return new Promise((resolve) =>
    mount(F.clean(figure), physics, from, (out) => {
      open = false
      leaveNow = null
      resolve(out)
    })
  )
}

function mount(start, physics, opener, done) {
  const back = document.activeElement
  // ---- the graph: axes, functions as typed, letters with their values, points, what goes through them, an area
  let ids = 0
  const color = () => F.CURVE_COLORS.findIndex((_, c) => !g?.curves.some((q) => q.c === c))
  let g = null
  if (start) {
    const data = start.items.find((i) => i.t === 'data')
    const fit = start.items.find((i) => i.t === 'fit')
    const area = start.items.find((i) => i.t === 'area')
    const { p = [], ...axes } = start.items.find((i) => i.t === 'axes')
    const curves = start.items.filter((i) => i.t === 'curve')
    g = {
      axes,
      curves: curves.map((c, k) => ({ id: ++ids, c: c.c ?? k, f: c.f, from: c.from ?? null, to: c.to ?? null, off: Boolean(c.off) })),
      pts: (data?.pts || []).map((q) => [q[0], q[1], q[2] || '', q[3], q[4]]),
      names: Boolean(data?.names),
      through: fit ? 'fit' : data?.join ? 'join' : 'none',
      slope: Boolean(fit?.show),
      title: start.title,
      par: Object.fromEntries(p.map(([k, v, min, max]) => [k, { v, min, max }])),
      area: area ? { id: curves.findIndex((c) => c.id === area.curve) + 1, from: area.from, to: area.to } : null,
    }
  } else g = { axes: { t: 'axes', id: 'ax', graph: true, ...FRESH[physics ? 'physics' : 'math'] }, curves: [], pts: [], names: false, through: 'none', slope: false, par: {}, area: null }
  const newCurve = () => ({ id: ++ids, c: Math.max(0, color()), f: '', from: null, to: null, off: false })
  if (!g.curves.length) g.curves.push(newCurve())
  const varNow = () => R.varOf(g.axes.xl)
  const ready = (p) => p[0] != null && p[1] != null

  // ---- the functions as they are read: id -> { r, at, tex, err, names, now(x), p (how much of it is drawn), … }
  const live = new Map()
  const values = () => Object.fromEntries(Object.entries(g.par).map(([k, q]) => [k, q.v]))
  // reads every function again; one that changed goes over into its new shape
  function sync({ morph = true } = {}) {
    const seen = new Set()
    for (const c of g.curves) {
      seen.add(c.id)
      const L = live.get(c.id) || { p: 0, m: 1, names: [] }
      live.set(c.id, L)
      const src = c.f.trim()
      const names = src ? R.lettersOf(src, varNow(), g.axes.yl) : []
      const all = new Set([...names, ...g.curves.filter((q) => q !== c).flatMap((q) => live.get(q.id)?.names || [])])
      const key = JSON.stringify([src, varNow(), g.axes.yl, names.map((n) => g.par[n]?.v ?? 1)])
      if (key === L.key) continue
      L.key = key
      if (!src) {
        Object.assign(L, { r: null, now: null, err: '', tex: '', names: [], p: 0 })
        continue
      }
      let r
      try {
        if (all.size > F.MAX_LETTERS) throw new R.RealError(`A graph holds at most ${F.MAX_LETTERS} letters with a slider.`)
        for (const n of names) g.par[n] ??= { v: 1, min: -5, max: 5 }
        r = R.read(src, varNow(), g.axes.yl, values())
      } catch (e) {
        L.err = e.message
        continue
      }
      const old = L.now
      Object.assign(L, { r, err: '', tex: r.tex, names })
      if (r.vertical != null) L.now = r.at
      else if (old && morph && L.p >= 1 && !still()) {
        const from = L.blend ? L.blend(L.m) : old
        const at = r.at
        L.blend = (m) => (x) => {
          const [a, b] = [from(x), at(x)]
          return Number.isFinite(a) && Number.isFinite(b) ? a + (b - a) * m : m > 0.5 ? b : a
        }
        if (L.tween) stop(L.tween)
        L.m = 0
        L.now = (x) => (L.m >= 1 ? at(x) : L.blend(L.m)(x))
        L.tween = tween(380, (k) => ((L.m = k), draw()), { done: () => (L.blend = null) })
      } else {
        if (L.tween) stop(L.tween)
        Object.assign(L, { now: r.at, blend: null, m: 1 })
      }
      if (!old) appear(c.id)
    }
    for (const id of live.keys()) if (!seen.has(id)) live.delete(id)
    if (g.area && !seen.has(g.area.id)) g.area = null
  }
  // a function that is new draws itself from left to right
  function appear(id, wait = 0) {
    const L = live.get(id)
    if (!L) return
    if (L.coming) stop(L.coming)
    L.p = 0
    L.coming = tween(820, (k) => ((L.p = k), draw()), { wait })
  }
  const visible = () => g.curves.filter((c) => !c.off && live.get(c.id)?.now)
  const good = (c) => c && !c.off && live.get(c.id)?.r && !live.get(c.id).err && live.get(c.id).r.vertical == null
  // the function that the area, the motion and the second picture are about: the one last touched
  let sel = null
  const active = () => {
    const c = g.curves.find((q) => q.id === (g.area?.id ?? sel))
    return good(c) ? c : g.curves.find(good) || null
  }
  // where that function is drawn; time starts at zero when zero is on the axis
  function range(c = active()) {
    const a = { ...g.axes, ...dest }
    const s = F.stepOf(a, 'x')
    let [lo, hi] = [Math.ceil(a.xmin / s - 1e-9) * s, Math.floor(a.xmax / s + 1e-9) * s]
    if (lo < 0 && hi > 0) lo = 0
    if (!(hi > lo)) [lo, hi] = [a.xmin, a.xmax]
    return [Math.max(lo, c?.from ?? -Infinity), Math.min(hi, c?.to ?? Infinity)].map(p6)
  }

  function figure() {
    const used = new Set(g.curves.flatMap((c) => live.get(c.id)?.names || []))
    const p = Object.entries(g.par).filter(([k]) => used.has(k)).map(([k, q]) => [k, q.v, q.min, q.max])
    const ax = { ...g.axes, ...dest, ...(p.length ? { p } : {}) }
    if (!start) ax.h = tall
    const curves = g.curves.filter((c) => c.f.trim())
    const items = [ax, ...curves.map((c, k) => ({ t: 'curve', id: 'c' + (k + 1), axes: ax.id, f: c.f.trim(), from: c.from, to: c.to, off: c.off, ...(c.c === k ? {} : { c: c.c }) }))]
    const k = g.area ? curves.findIndex((c) => c.id === g.area.id) : -1
    if (k >= 0) items.push({ t: 'area', id: 's1', axes: ax.id, curve: 'c' + (k + 1), from: g.area.from, to: g.area.to })
    const pts = g.pts.filter(ready)
    if (pts.length) items.push({ t: 'data', id: 'd1', axes: ax.id, pts, join: g.through === 'join', names: g.names })
    const ls = g.through === 'fit' ? F.leastSquares(pts) : null
    if (ls) items.push({ t: 'fit', id: 'f1', axes: ax.id, data: 'd1', ...ls, show: g.slope })
    // room for the quantity and the unit at the end of the horizontal axis
    const right = Math.min(6, 0.6 + (ax.xl.length * 8 + (ax.xu ? ax.xu.length * 6.5 + 14 : 0)) / F.UNIT)
    return F.clean({ v: 1, title: g.title, w: ax.x + ax.w + right, h: ax.y + ax.h + 1.2, items })
  }

  const root = document.createElement('div')
  root.className = 'fig-modal gr-modal'
  root.innerHTML = `<div class="gr-dialog" role="dialog" aria-modal="true" aria-labelledby="gr-title">
    <div class="gr-stage">
      <div class="gr-paper" tabindex="0" role="application" aria-label="The graph. Click to set a point; the arrow keys move the chosen point, Delete removes it.">
        <div class="gr-tip" aria-hidden="true"></div></div>
      <button type="button" class="gr-axl" data-gr="ask-x" aria-label="Horizontal axis: quantity, unit and scale"></button>
      <button type="button" class="gr-axl" data-gr="ask-y" aria-label="Vertical axis: quantity, unit and scale"></button>
      <p class="gr-hint" aria-live="polite"></p>
      <div class="gr-bar" role="toolbar" aria-label="The graph"></div>
    </div>
    <div class="gr-more"></div>
    <div class="gr-side">
      <div class="gr-curves"></div><div class="gr-letters"></div>
      <div class="gr-area"></div><div class="gr-pts"></div><div class="gr-through"></div>
      <div class="gr-adds"><button type="button" class="gr-add" data-gr="curve">${ICON.plus}<span>Function</span></button><button type="button" class="gr-add" data-gr="point">${ICON.plus}<span>Point</span></button></div>
    </div>
    <header class="gr-head"><h2 id="gr-title">Graph</h2><span class="grow"></span>
      <button type="button" class="btn small ghost" data-gr="cancel">Cancel</button><button type="button" class="btn small primary" data-gr="done">${start ? 'Update graph' : 'Place in answer'}</button></header>
  </div>`
  document.body.appendChild(root)
  document.documentElement.classList.add('fig-open')
  const $ = (s) => root.querySelector(s)
  const dialog = $('.gr-dialog')
  const paper = $('.gr-paper')
  let sayTimer = 0
  const say = (t = '', bad = false) => {
    const h = $('.gr-hint')
    clearTimeout(sayTimer)
    if (t) h.textContent = t
    h.classList.toggle('bad', bad)
    h.classList.toggle('on', Boolean(t))
    if (bad) sayTimer = setTimeout(() => h.classList.remove('on'), 6000)
  }

  // ---- history: typing in one field is one step
  const undo = []
  const redo = []
  let step = null
  // the graph as it is, with the view where it is going
  const now = () => JSON.stringify(dest ? { ...g, axes: { ...g.axes, ...dest } } : g)
  const note = (what = null) => {
    if (what && what === step) return
    step = what
    undo.push(now())
    if (undo.length > 200) undo.shift()
    redo.length = 0
    bar()
  }
  const go = (from, to) => {
    if (!from.length) return
    to.push(now())
    const view = { ...g.axes }
    halt()
    g = JSON.parse(from.pop())
    // the view glides back too
    const want = Object.fromEntries(VIEW.map((k) => [k, g.axes[k]]))
    if (VIEW.some((k) => want[k] !== view[k])) {
      for (const k of VIEW) g.axes[k] = view[k]
      glide(want)
    }
    step = null
    chosen = -1
    time = null
    playing = false
    sync()
    panel()
    draw()
  }

  // ---- the paper
  let chosen = -1 // the point that was clicked last
  let over = -1 // the point under the pointer
  let ghost = null // where a click would set one
  let near = null // the curve under the pointer: { c, x }
  let drag = null
  let pop = null
  let shade = 0 // what the answer leaves out, shown while its button is pointed at
  let throughIn = 1
  let namesIn = 1
  let areaIn = 1
  let tall = g.axes.h
  const small = () => dialog.clientWidth <= 760
  const inset = (W) => (small() ? [104, 26, 86, 46] : [74, 56, 100, Math.min(W * 0.42, $('.gr-side').offsetWidth + 14 + 52)])

  const drawn = (c) => {
    const { now: at, r, p, err } = live.get(c.id)
    return { now: at, vertical: r?.vertical ?? null, name: r?.name, p, dim: Boolean(err), color: c.c, from: c.from, to: c.to }
  }
  // the area as it is now: up to the moment that plays
  function areaNow() {
    const c = g.area && g.curves.find((q) => q.id === g.area.id)
    if (!good(c) || live.get(c.id).p < 1) return null
    const [from, to] = [Math.max(g.area.from, c.from ?? -Infinity), Math.min(g.area.to, c.to ?? Infinity)]
    if (!(to > from)) return null
    const till = time != null ? clamp(time, from, to) : from + (to - from) * areaIn
    const v = till > from ? F.integral(live.get(c.id).now, from, till) : 0
    return { c: drawn(c), from, to, till, value: v, text: Number.isFinite(v) ? F.tickText(Number(v.toPrecision(3))) : '', unit: F.areaUnit(g.axes), held: drag?.kind === 'end' ? drag.k : null }
  }
  // the slope of a curve at a place, or null where it has a corner or a break
  function slopeAt(f, x) {
    const h = (g.axes.xmax - g.axes.xmin) * 1e-5
    const [a, b, c] = [f(x - h), f(x), f(x + h)]
    const [l, r] = [(b - a) / h, (c - b) / h]
    const size = (g.axes.ymax - g.axes.ymin) / (g.axes.xmax - g.axes.xmin)
    return Number.isFinite(l + r) && Math.abs(l - r) < 0.02 * (size + Math.abs(l + r)) ? (l + r) / 2 : null
  }
  function traced() {
    const c = time != null ? active() : near && g.curves.find((q) => q.id === near.id)
    if (!good(c) || drag?.kind === 'pt' || live.get(c.id).p < 1) return null
    const x = time ?? near.x
    const f = live.get(c.id).now
    const y = f(x)
    return Number.isFinite(y) ? { x, y, k: slopeAt(f, x), color: c.c } : null
  }
  const pap = new Paper(paper, {
    inset,
    axes: () => g.axes,
    scene: () => ({
      axes: g.axes, curves: visible().map(drawn), pts: g.pts, names: g.names ? namesIn : 0, chosen, over, pop, ghost: near || drag ? null : ghost, through: g.through, throughIn,
      fit: g.through === 'fit' ? F.leastSquares(g.pts.filter(ready)) : null, area: areaNow(), trace: traced(), shade, move,
    }),
    after: painted,
  })
  const more = new More($('.gr-more'), pap, () => {
    const c = active()
    const a = g.axes
    const kind = second()
    const L = c && live.get(c.id)
    const place = (t) => (kind === 'speed' ? F.integral(L.now, range(c)[0], t, 120) : L.now(t))
    place.summed = kind === 'speed'
    place.letter = kind === 'speed' ? (a.yl === 's' ? 'x' : 's') : a.yl
    place.unit = kind === 'speed' ? F.areaUnit(a) : a.yu
    return {
      kind: kind === 'plane' ? 'plane' : 'motion', curve: c && drawn(c), plain: kind === 'plane' && c ? L.r.plain() : null, at: time ?? (near && c && near.id === c.id ? near.x : null), range: range(c), axes: a, place,
      speed: (t) => (kind === 'speed' ? L.now(t) : (L.now(t + 1e-4) - L.now(t - 1e-4)) / 2e-4),
    }
  })
  const draw = () => {
    pap.touch()
    more.touch()
  }
  // which second picture fits these axes: speed or place against time, the plane for pure numbers, or none
  function second() {
    const { xl, xu = '', yl, yu = '' } = g.axes
    if (xl === 't') {
      if (/^(m|km|cm)\/(s|h)$/.test(yu) || (/^v/.test(yl) && !yu)) return 'speed'
      if (/^(m|km|cm|mm)$/.test(yu) || (/^[sxyh]$/.test(yl) && !yu)) return 'place'
    }
    return xu || yu ? null : 'plane'
  }
  // after each drawing: what stands on the paper as elements, and the numbers of the view for whoever reads the page
  let tipHtml = ''
  function painted() {
    const [ax, ay] = pap.cross
    const { l, r, t, b } = pap.box
    const place = (el, tex, u, x, y) => {
      const html = mathHtml(R.paramTex(tex || '')) + (u ? `<span class="gr-u" translate="no">(${esc(u)})</span>` : '')
      if (el.h !== html) (el.h = html), (el.innerHTML = html)
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
    }
    const [bx, by] = root.querySelectorAll('.gr-axl')
    place(bx, g.axes.xl, g.axes.xu, pap.W - bx.offsetWidth - 6, clamp(ay - 40, 60, pap.H - 90))
    place(by, g.axes.yl, g.axes.yu, clamp(ax + 8, 4, pap.W - by.offsetWidth - (small() ? 6 : 230)), small() ? 56 : 6)
    const tip = $('.gr-tip')
    const at = traced()
    tip.classList.toggle('on', Boolean(at))
    if (at) {
      const per = F.slopeUnit(g.axes)
      const q = (tex, u) => `<span>${mathHtml(tex)}${u ? `<span class="gr-u">${esc(u)}</span>` : ''}</span>`
      const html = q(`${R.paramTex(g.axes.xl)} = ${digits(at.x)}`, g.axes.xu) + q(`${R.paramTex(g.axes.yl)} = ${digits(at.y)}`, g.axes.yu) + (at.k == null ? '' : `<span class="gr-sl"><span>slope</span> ${mathHtml(digits(at.k))}${per ? `<span class="gr-u">${esc(per)}</span>` : ''}</span>`)
      if (html !== tipHtml) tip.innerHTML = tipHtml = html
      const [px, py, w] = [pap.X(at.x), pap.Y(at.y), tip.offsetWidth]
      let x = px + 18
      if (x + w > pap.W - 10) x = px - w - 18
      const y = py + 62 > b ? py - 56 : py + 20
      tip.style.transform = `translate(${Math.round(Math.max(small() ? 8 : l - 30, x))}px, ${Math.round(clamp(y, 56, pap.H - 60))}px)`
    }
    // a new graph gets the shape of its frame, from before the second picture opened
    if (!root.querySelector('.gr-dialog.two')) tall = clamp(Math.round((24 * (b - t)) / (r - l)) / 2, 6, 9)
    paper.dataset.view = VIEW.map((k) => p6(g.axes[k])).join(' ')
    paper.dataset.frame = [l, r, t, b].map(Math.round).join(' ')
    paper.dataset.curves = visible().filter((c) => live.get(c.id).p >= 1 && !live.get(c.id).err).length
    paper.dataset.rest = !dest && !playing && !drag ? '1' : ''
  }
  // the pointer in the axes' own numbers
  const where = (ev) => {
    const q = paper.getBoundingClientRect()
    const [px, py] = [ev.clientX - q.left, ev.clientY - q.top]
    return { px, py, x: pap.x(px), y: pap.y(py) }
  }
  const minor = (axis) => {
    const s = F.stepOf(g.axes, axis)
    return s / F.minorOf(s)
  }
  // what lies under the pointer: an end of the area, a point, the numbers of an axis, or the paper
  const under = (p, touch = false) => {
    const [ax, ay] = pap.cross
    const reach = touch ? 22 : 13
    const A = areaNow()
    if (A) for (const k of [0, 1]) if (Math.hypot(pap.X([A.from, A.to][k]) - p.px, ay - p.py) < reach) return { kind: 'end', k }
    let best = -1
    let bd = reach
    g.pts.forEach((q, k) => {
      const d = ready(q) ? Math.hypot(pap.X(q[0]) - p.px, pap.Y(q[1]) - p.py) : Infinity
      if (d < bd) (bd = d), (best = k)
    })
    if (best >= 0) return { kind: 'pt', k: best }
    if (p.py > ay + 5 && p.py < ay + 27 && Math.abs(p.px - pap.X(0)) > 20) return { kind: 'x' }
    if (p.px < ax - 5 && p.px > ax - 34 && Math.abs(p.py - pap.Y(0)) > 20) return { kind: 'y' }
    return { kind: 'pan' }
  }
  // where a click sets its point: the nearest small square, or the curve above or below it
  const settle = (p, free) => {
    if (free) return [Number(p.x.toPrecision(3)), Number(p.y.toPrecision(3))]
    const x = p6(Math.round(p.x / minor('x')) * minor('x')) + 0
    let y = p6(Math.round(p.y / minor('y')) * minor('y')) + 0
    let bd = 11
    for (const c of g.curves.filter(good)) {
      if (x < (c.from ?? -Infinity) || x > (c.to ?? Infinity)) continue
      const v = live.get(c.id).now(x)
      const d = Number.isFinite(v) ? Math.abs(pap.Y(v) - p.py) : Infinity
      if (d < bd) (bd = d), (y = p6(v))
    }
    return [x, y]
  }
  // the function whose graph is close to the pointer
  const nearest = (p) => {
    let [best, bd] = [null, 44]
    for (const c of g.curves.filter(good)) {
      if (p.x < (c.from ?? -Infinity) || p.x > (c.to ?? Infinity)) continue
      const v = live.get(c.id).now(p.x)
      const d = Number.isFinite(v) ? Math.abs(pap.Y(v) - p.py) : Infinity
      if (d < bd) (bd = d), (best = { id: c.id, x: p.x })
    }
    return best
  }

  // ---- moving the view: it glides after the hand and comes to rest on whole squares
  let gliding = null
  let chasing = null
  let dest = null // where the view is going
  let idle = 0
  const halt = () => {
    if (gliding) stop(gliding)
    clearTimeout(idle)
    gliding = chasing = dest = target = null
  }
  // every frame: the view goes most of the way that is left
  function move(dt) {
    if (!chasing) return false
    const k = still() ? 1 : 1 - Math.exp(-dt / 60)
    let far = false
    for (const [lo, hi] of [['xmin', 'xmax'], ['ymin', 'ymax']]) {
      const size = chasing[hi] - chasing[lo]
      for (const v of [lo, hi]) {
        g.axes[v] += (chasing[v] - g.axes[v]) * k
        if (Math.abs(chasing[v] - g.axes[v]) > size * 5e-4) far = true
      }
    }
    if (!far) Object.assign(g.axes, chasing), (chasing = null)
    draw()
    return far
  }
  function chase(to) {
    if (gliding) stop(gliding)
    gliding = target = null
    dest = to
    chasing = to
    dropSquares()
    draw()
    clearTimeout(idle)
    idle = setTimeout(rest, 260)
  }
  // an own square that no longer fits the scale is given up
  function dropSquares() {
    const a = { ...g.axes, ...dest }
    for (const [s, lo, hi] of [['sx', 'xmin', 'xmax'], ['sy', 'ymin', 'ymax']]) if (a[s] && ((a[hi] - a[lo]) / a[s] > 40 || (a[hi] - a[lo]) / a[s] < 2)) delete g.axes[s]
  }
  // the ends go to the nearest small squares
  function rest() {
    if (!root.isConnected || drag) return
    const a = { ...g.axes, ...dest }
    const to = {}
    for (const [axis, lo, hi] of [['x', 'xmin', 'xmax'], ['y', 'ymin', 'ymax']]) {
      const s = F.stepOf(a, axis)
      const q = s / F.minorOf(s)
      for (const k of [lo, hi]) to[k] = p6(Math.round(a[k] / q) * q) + 0
    }
    glide(to)
  }
  function glide(to, after) {
    clearTimeout(idle)
    if (gliding) stop(gliding)
    chasing = null
    const from = Object.fromEntries(VIEW.map((k) => [k, g.axes[k]]))
    dest = Object.fromEntries(VIEW.map((k) => [k, to[k] ?? g.axes[k]]))
    axesPanel()
    const goal = dest
    gliding = tween(280, (k) => {
      for (const v of VIEW) g.axes[v] = from[v] + (goal[v] - from[v]) * k
      draw()
    }, {
      done: () => {
        Object.assign(g.axes, goal)
        gliding = dest = null
        after?.()
        draw()
      },
    })
  }
  let target = null // where a zoom on its way is going, so that quick steps add up
  function zoom(way) {
    const a = target || { ...g.axes, ...dest }
    const to = {}
    for (const [axis, lo, hi, own] of [['x', 'xmin', 'xmax', 'sx'], ['y', 'ymin', 'ymax', 'sy']]) {
      const s = p6(own in a ? a[own] || F.gridStep(a[hi] - a[lo]) : F.gridStep(a[hi] - a[lo]))
      const [m, e] = s.toExponential(5).split('e').map(Number)
      const steps = [1, 2, 5, 10]
      const next = p6((way > 0 ? steps.find((v) => v > m + 1e-6) : m > 1 + 1e-6 ? steps.findLast((v) => v < m - 1e-6) : 0.5) * 10 ** e)
      const mid = a[lo] <= 0 && a[hi] >= 0 ? 0 : Math.round((a[lo] + a[hi]) / 2 / next) * next
      to[lo] = p6(mid + ((a[lo] - (mid && Math.round((a[lo] + a[hi]) / 2 / s) * s)) / s) * next)
      to[hi] = p6(mid + ((a[hi] - (mid && Math.round((a[lo] + a[hi]) / 2 / s) * s)) / s) * next)
      if (!(to[hi] > to[lo]) || Math.abs(to[hi]) > 1e9 || Math.abs(to[lo]) > 1e9 || next < 1e-9) return
      to[own] = a[own] ? next : undefined
    }
    note('zoom')
    byHand.clear()
    target = to
    for (const own of ['sx', 'sy']) {
      if (to[own]) g.axes[own] = to[own]
      else delete g.axes[own]
      delete to[own]
    }
    target = { ...to, sx: g.axes.sx, sy: g.axes.sy }
    glide(to, () => (target = null))
  }
  // room for a point that lies outside or right at the end of an axis: a quarter more than it needs, in whole squares.
  // Nothing goes below zero when everything is above it, and an end typed by hand stays while the points fit.
  const byHand = new Set()
  function makeRoom(which = g.pts) {
    const a = { ...g.axes, ...dest }
    const to = Object.fromEntries(VIEW.map((k) => [k, a[k]]))
    for (const [i, lo, hi, own] of [[0, 'xmin', 'xmax', 'sx'], [1, 'ymin', 'ymax', 'sy']]) {
      const vs = which.filter((p) => p[0] != null && p[1] != null).map((p) => p[i])
      if (!vs.length) continue
      const [min, max] = [Math.min(...vs), Math.max(...vs)]
      const edge = (a[hi] - a[lo]) * 1e-6
      const up = max > a[hi] + edge || (!byHand.has(hi) && max >= a[hi] - edge)
      const down = min < a[lo] - edge || (!byHand.has(lo) && min && min <= a[lo] + edge)
      if (!up && !down) continue
      let [l, h] = [Math.min(a[lo], min), Math.max(a[hi], max)]
      const more = (h - l) / 4
      if (up) h = max < 0 ? Math.min(0, max + more) : max + more
      if (down) l = min > 0 ? Math.max(0, min - more) : min - more
      if (g.axes[own] && (h - l) / g.axes[own] > 40) delete g.axes[own]
      for (const s of [g.axes[own] || F.gridStep((h - l) * 1.6), 0]) {
        const q = s || g.axes[own] || F.gridStep(h - l)
        if (up) h = Math.ceil(h / q - 1e-9) * q
        if (down) l = Math.floor(l / q + 1e-9) * q
      }
      if (up) to[hi] = p6(h)
      if (down) to[lo] = p6(l) + 0
    }
    if (VIEW.some((k) => to[k] !== a[k])) glide(to)
  }

  // everything there is, with room around it: the points, and the functions over the part of the axis that is seen
  function showAll() {
    const pts = g.pts.filter(ready)
    const a = { ...g.axes, ...dest }
    let [x0, x1] = pts.length ? [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))] : [a.xmin, a.xmax]
    if (pts.length) {
      if (x0 > 0 && x0 < x1) x0 = 0
      if (x1 < 0 && x0 < x1) x1 = 0
      const more = (x1 - x0) * 0.12 || (a.xmax - a.xmin) / 2
      if (x0) x0 -= more
      if (x1) x1 += more
    }
    const ys = []
    for (const c of g.curves.filter(good)) {
      const f = live.get(c.id).r.at
      const [lo, hi] = [Math.max(x0, c.from ?? -Infinity), Math.min(x1, c.to ?? Infinity)]
      for (let i = 0; i <= 100 && hi > lo; i++) ys.push(f(lo + ((hi - lo) * i) / 100))
    }
    const seen = ys.filter(Number.isFinite).sort((p, q) => p - q)
    // a function that runs off to infinity does not take the whole scale with it
    const [q1, q3] = [seen[Math.floor(seen.length * 0.15)], seen[Math.floor(seen.length * 0.85)]]
    const far = 3 * (q3 - q1)
    const all = [...pts.map((p) => p[1]), ...seen.filter((y) => !(far > 0) || (y >= q1 - far && y <= q3 + far)), 0]
    let [y0, y1] = [Math.min(...all), Math.max(...all)]
    if (!(y1 > y0)) [y0, y1] = [a.ymin, a.ymax]
    else {
      const more = (y1 - y0) * 0.12
      if (y0) y0 -= more
      if (y1) y1 += more
    }
    note('all')
    byHand.clear()
    for (const s of ['sx', 'sy']) delete g.axes[s]
    const [sx, sy] = [F.gridStep(x1 - x0), F.gridStep(y1 - y0)].map((s) => s / F.minorOf(s))
    glide({ xmin: p6(Math.floor(x0 / sx + 1e-6) * sx) + 0, xmax: p6(Math.ceil(x1 / sx - 1e-6) * sx) + 0, ymin: p6(Math.floor(y0 / sy + 1e-6) * sy) + 0, ymax: p6(Math.ceil(y1 / sy - 1e-6) * sy) + 0 })
  }

  // ---- the hand on the paper
  const fingers = new Map()
  const span = () => {
    const [p, q] = [...fingers.values()]
    return { d: Math.max(24, Math.hypot(p.px - q.px, p.py - q.py)), px: (p.px + q.px) / 2, py: (p.py + q.py) / 2 }
  }
  // the view that keeps the place (x, y) under the pixel (px, py), z times as wide and high
  const around = (v, x, y, px, py, zx, zy) => {
    const { l, r, t, b } = pap.box
    const [w, h] = [(v.xmax - v.xmin) * zx, (v.ymax - v.ymin) * zy]
    const xmin = x - ((px - l) / (r - l)) * w
    const ymin = y - ((b - py) / (b - t)) * h
    return { xmin, xmax: xmin + w, ymin, ymax: ymin + h }
  }
  const sane = (v) => v.xmax - v.xmin > 1e-6 && v.ymax - v.ymin > 1e-6 && Math.max(...VIEW.map((k) => Math.abs(v[k]))) < 1e9
  const CURSOR = { pt: 'grab', end: 'ew-resize', x: 'ew-resize', y: 'ns-resize' }
  paper.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return
    paper.focus({ preventScroll: true })
    closeAsk()
    if (!told) say()
    told = true
    pause(true)
    const p = where(ev)
    paper.setPointerCapture(ev.pointerId)
    fingers.set(ev.pointerId, p)
    if (fingers.size === 2) {
      if (!drag?.moved) note()
      halt()
      drag = { kind: 'pinch', moved: true, view: { ...g.axes }, from: span() }
      drag.at = [pap.x(drag.from.px), pap.y(drag.from.py)]
      return
    }
    const what = under(p, ev.pointerType !== 'mouse')
    chosen = what.kind === 'pt' ? what.k : -1
    drag = { ...what, p, moved: false, x: ev.clientX, y: ev.clientY }
    ghost = null
    markRow()
    draw()
  })
  paper.addEventListener('pointermove', (ev) => {
    const p = where(ev)
    if (fingers.has(ev.pointerId)) fingers.set(ev.pointerId, p)
    if (!drag) {
      if (ev.pointerType !== 'mouse') return
      const what = under(p)
      over = what.kind === 'pt' ? what.k : -1
      paper.style.cursor = CURSOR[what.kind] || ''
      near = what.kind === 'pan' && time == null ? nearest(p) : null
      ghost = what.kind === 'pan' ? settle(p, ev.altKey) : null
      return draw()
    }
    if (drag.kind === 'pinch') {
      if (fingers.size < 2) return
      const s = span()
      const to = around(drag.view, ...drag.at, s.px, s.py, drag.from.d / s.d, drag.from.d / s.d)
      if (sane(to)) Object.assign(g.axes, to)
      dropSquares()
      return draw()
    }
    if (!drag.moved) {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 4) return
      drag.moved = true
      note()
      halt()
      drag.view = { ...g.axes }
      if (drag.kind !== 'pt' && drag.kind !== 'end') byHand.clear()
      paper.style.cursor = drag.kind === 'pan' || drag.kind === 'pt' ? 'grabbing' : ''
      near = null
    }
    const v = drag.view
    if (drag.kind === 'pt') {
      const q = g.pts[drag.k]
      ;[q[0], q[1]] = settle(p, ev.altKey)
      pointValues(drag.k)
      fitNow()
    } else if (drag.kind === 'end') {
      const x = p6(Math.round(p.x / minor('x')) * minor('x')) + 0
      const [lo, hi] = [g.area.from, g.area.to]
      if (drag.k ? x > lo : x < hi) g.area[drag.k ? 'to' : 'from'] = x
      areaValues()
    } else if (drag.kind === 'pan') {
      const { l, r, t, b } = pap.box
      const dx = ((p.px - drag.p.px) / (r - l)) * (v.xmax - v.xmin)
      const dy = ((p.py - drag.p.py) / (b - t)) * (v.ymax - v.ymin)
      Object.assign(g.axes, { xmin: v.xmin - dx, xmax: v.xmax - dx, ymin: v.ymin + dy, ymax: v.ymax + dy })
    } else {
      // an axis is stretched from the place where the axes cross
      const [ax, ay] = pap.cross
      const [a0, a1] = drag.kind === 'x' ? [drag.p.px - ax, p.px - ax] : [drag.p.py - ay, p.py - ay]
      if (a0 * a1 <= 0) return
      const z = clamp(a0 / a1, 0.05, 20)
      drag.o ??= [pap.x(ax), pap.y(ay)]
      const to = around(v, ...drag.o, ax, ay, drag.kind === 'x' ? z : 1, drag.kind === 'y' ? z : 1)
      if (sane(to)) Object.assign(g.axes, to)
      dropSquares()
    }
    draw()
  })
  const lift = (ev) => {
    fingers.delete(ev.pointerId)
    const d = drag
    if (!d || (d.kind === 'pinch' && fingers.size)) return
    drag = null
    paper.style.cursor = ''
    draw()
    if (d.moved && d.kind === 'pan') {
      // to whole squares, as far as the view moved
      const to = {}
      for (const [lo, hi, axis] of [['xmin', 'xmax', 'x'], ['ymin', 'ymax', 'y']]) {
        const s = F.stepOf(d.view, axis)
        const by = Math.round((g.axes[lo] - d.view[lo]) / s) * s
        to[lo] = p6(d.view[lo] + by) + 0
        to[hi] = p6(d.view[hi] + by) + 0
      }
      return glide(to)
    }
    if (d.moved && 'x y pinch'.includes(d.kind)) return rest()
    if (d.moved || d.kind === 'pt' || d.kind === 'end' || ev.type === 'pointercancel') return
    if (g.pts.length >= MAX_POINTS) return say(`A graph holds at most ${MAX_POINTS} points.`, true)
    note()
    const [x, y] = settle(d.p, ev.altKey)
    const empty = g.pts.findIndex((q) => q[0] == null && q[1] == null)
    if (empty >= 0) g.pts[empty] = [x, y, g.pts[empty][2]]
    else g.pts.push([x, y, ''])
    chosen = empty >= 0 ? empty : g.pts.length - 1
    pointsPanel()
    land(chosen)
  }
  // a new point lands with a small swell
  function land(k) {
    tween(300, (_, t) => ((pop = { k, s: t < 1 ? 1 + 1.3 * Math.sin(t * Math.PI) * (1 - t) - (1 - t) ** 3 : 1 }), draw()), { done: () => (pop = null) })
  }
  paper.addEventListener('pointerup', lift)
  paper.addEventListener('pointercancel', lift)
  paper.addEventListener('pointerleave', () => {
    if (drag) return
    near = ghost = null
    over = -1
    draw()
  })
  paper.addEventListener('wheel', (ev) => {
    ev.preventDefault()
    if (drag) return
    const turn = clamp(ev.deltaMode ? ev.deltaY * 30 : ev.deltaY, -90, 90)
    const v = { ...g.axes, ...dest }
    const p = where(ev)
    const { l, r, t, b } = pap.box
    const z = Math.exp(turn * 0.0026)
    const to = around(v, v.xmin + ((p.px - l) / (r - l)) * (v.xmax - v.xmin), v.ymin + ((b - p.py) / (b - t)) * (v.ymax - v.ymin), p.px, p.py, z, z)
    if (!sane(to)) return
    note('wheel')
    byHand.clear()
    near = null
    chase(to)
  }, { passive: false })
  // the arrow keys: the chosen point goes one small square, with Shift a tenth of it. A point that was only just added
  // from the panel starts from the middle of the paper. Without a point they move the view.
  function nudge(by, fine) {
    const p = g.pts[chosen]
    if (!p) return
    note('nudge' + chosen)
    const k = fine ? 0.1 : 1
    const mid = (lo, hi, axis) => Math.round((g.axes[lo] + g.axes[hi]) / 2 / minor(axis)) * minor(axis)
    const fresh = p[0] == null && p[1] == null
    p[0] = p6((p[0] ?? mid('xmin', 'xmax', 'x')) + (fresh ? 0 : by[0] * k * minor('x'))) + 0
    p[1] = p6((p[1] ?? mid('ymin', 'ymax', 'y')) + (fresh ? 0 : by[1] * k * minor('y'))) + 0
    draw()
    pointValues(chosen)
    if (fresh) throughPanel(), paper.focus()
    else fitNow()
    makeRoom([p])
  }
  function walk(by) {
    note('walk')
    const a = { ...g.axes, ...dest }
    const [dx, dy] = [by[0] * F.stepOf(a, 'x'), by[1] * F.stepOf(a, 'y')]
    glide({ xmin: p6(a.xmin + dx) + 0, xmax: p6(a.xmax + dx) + 0, ymin: p6(a.ymin + dy) + 0, ymax: p6(a.ymax + dy) + 0 })
  }
  paper.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === '+' || e.key === '-') return e.preventDefault(), zoom(e.key === '-' ? 1 : -1)
    if (e.key === ' ' && g.axes.xl === 't') return e.preventDefault(), play()
    if (!g.pts[chosen] || (e.key !== 'Delete' && e.key !== 'Backspace')) return
    e.preventDefault()
    removePoint(chosen)
  })

  // ---- time: it runs along the axis of t, the dot, the area and the second picture follow
  let time = null
  let playing = false
  let run = null
  function play() {
    if (playing) return pause()
    const c = active()
    if (!c) return
    const A = areaNow()
    const [a, b] = A ? [A.from, A.to] : range(c)
    if (!(b > a)) return
    const from = time == null || time >= b || time < a ? a : time
    playing = true
    near = null
    time = from
    // seconds are seconds, up to eight of them
    const whole = g.axes.xu === 's' ? clamp((b - a) * 1000, 2500, 8000) : 5000
    run = tween((whole * (b - from)) / (b - a), (k) => ((time = from + (b - from) * k), draw()), {
      ease: (k) => k,
      done: () => {
        playing = false
        bar()
        run = setTimeout(() => ((time = null), draw()), 1500)
      },
    })
    bar()
  }
  function pause(clear = false) {
    if (typeof run === 'number') clearTimeout(run)
    else if (run) stop(run)
    run = null
    playing = false
    if (clear) time = null
    bar()
  }

  // ---- the bar under the paper
  let barHtml = ''
  function bar() {
    const c = active()
    const kind = second()
    const b = (id, name, svg, { on = null, off = false, bare = false } = {}) => `<button type="button" data-gr="${id}"${on == null ? '' : ` aria-pressed="${on}"`}${off ? ' disabled' : ''}${bare ? ` aria-label="${name}"` : ''}>${svg}${bare ? '' : `<span>${name}</span>`}</button>`
    const html = [
      g.axes.xl === 't' ? b('play', playing ? 'Pause' : 'Play', playing ? ICON.pause : ICON.play, { off: !c }) : '',
      b('area', 'Area', ICON.area, { on: Boolean(g.area), off: !c }),
      kind ? b('more', kind === 'plane' ? 'In the plane' : 'Motion', ICON.more, { on: dialog.classList.contains('two') }) : '',
      '<i></i>',
      b('out', 'Show more', ICON.minus, { bare: true }), b('in', 'Show less', ICON.plus, { bare: true }), b('all', 'Show all', ICON.all), b('undo', 'Undo', ICON.undo, { off: !undo.length }),
    ].join('')
    if (html === barHtml) return
    const host = $('.gr-bar')
    const had = host.contains(document.activeElement) && document.activeElement.dataset.gr
    host.innerHTML = barHtml = html
    if (had) host.querySelector(`[data-gr="${had}"]:not(:disabled)`)?.focus()
    if (!kind && dialog.classList.contains('two')) twoPictures(false)
  }
  function twoPictures(on = !dialog.classList.contains('two')) {
    dialog.classList.toggle('two', on)
    if (on) more.show()
    bar()
  }
  function toggleArea() {
    note()
    if (g.area) g.area = null
    else {
      const c = active()
      const [from, to] = range(c)
      if (!(to > from)) return
      g.area = { id: c.id, from, to }
      tween(520, (k) => ((areaIn = k), draw()), { ease: easeOut })
    }
    areaPanel()
    bar()
    draw()
  }

  // ---- the panel: functions
  function curvesPanel() {
    $('.gr-curves').innerHTML = g.curves.map((c, k) => `<div class="gr-curve" data-k="${k}">
      <button type="button" class="gr-dot" data-gr="hide" aria-label="${c.off ? 'Show this function' : 'Hide this function'}"></button>
      <div class="gr-line"><input class="gr-f" data-c="f" value="${esc(c.f)}" maxlength="${R.MAX_FORMULA}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Function" translate="no"><span class="gr-tex" translate="no"></span></div>
      <button type="button" class="gr-x" data-gr="del-curve" aria-label="Remove this function">${ICON.x}</button>
      <span class="gr-err"></span>
      <div class="gr-span"><span>from</span><input data-c="from" inputmode="text" autocomplete="off" value="${esc(shown(c.from))}" aria-label="The graph begins at"><span>to</span><input data-c="to" inputmode="text" autocomplete="off" value="${esc(shown(c.to))}" aria-label="The graph ends at"></div></div>`).join('')
    $('[data-gr="curve"]').hidden = g.curves.length >= MAX_CURVES
    readings()
  }
  // each function as it was understood, or what is wrong with it
  function readings() {
    root.querySelectorAll('.gr-curve').forEach((row, k) => {
      const c = g.curves[k]
      const L = live.get(c.id) || {}
      row.style.setProperty('--c', F.CURVE_COLORS[c.c])
      row.style.setProperty('--c-night', `var(--gr-c${c.c})`)
      const f = row.querySelector('.gr-f')
      f.placeholder = `${g.axes.yl || 'y'} = 2${varNow()} + 1`
      const err = L.err || (c.from != null && c.to != null && c.from >= c.to ? 'The graph has to begin before it ends.' : '')
      row.classList.toggle('blank', !c.f.trim())
      row.classList.toggle('off', c.off)
      row.classList.toggle('cut', c.from != null || c.to != null)
      row.classList.toggle('bad', Boolean(err))
      const tex = row.querySelector('.gr-tex')
      if (tex.dataset.src !== (L.tex || '')) (tex.dataset.src = L.tex || ''), (tex.innerHTML = L.tex ? mathHtml(L.tex) : '')
      const box = row.querySelector('.gr-err')
      if (box.dataset.en !== err) (box.dataset.en = err), (box.textContent = err)
      f.toggleAttribute('aria-invalid', Boolean(err))
    })
    bar()
  }

  // ---- the panel: a slider for every letter
  let lettersTimer = 0
  let cycle = null // the letter that runs by itself
  const lettersNow = () => [...new Set(g.curves.flatMap((c) => (c.off ? [] : live.get(c.id)?.names || [])))]
  // while a name such as sin is being typed, its letters are not letters yet
  function lettersSoon() {
    clearTimeout(lettersTimer)
    lettersTimer = setTimeout(lettersPanel, 450)
  }
  function lettersPanel() {
    clearTimeout(lettersTimer)
    const box = $('.gr-letters')
    const names = lettersNow()
    if (box.dataset.of !== names.join()) {
      box.dataset.of = names.join()
      if (cycle && !names.includes(cycle.n)) endCycle()
      box.innerHTML = names.map((n) => `<div class="gr-letter" data-l="${esc(n)}"><label><span class="gr-n">${mathHtml(`${R.paramTex(n)} =`)}</span><input data-v="value" inputmode="text" autocomplete="off" aria-label="Value of “${esc(n)}”"></label><input type="range" data-v="slide" aria-label="${esc(n)}"><button type="button" class="gr-x" data-gr="cycle" aria-pressed="false" aria-label="Run through the values">${ICON.play}</button></div>`).join('')
      for (const r of box.querySelectorAll('input[type="range"]')) dressSlider(r)
    }
    letterValues()
  }
  function letterValues() {
    for (const row of root.querySelectorAll('.gr-letter')) {
      const q = g.par[row.dataset.l]
      if (!q) continue
      const [text, slide] = row.querySelectorAll('input')
      if (text !== document.activeElement) text.value = shown(q.v)
      if (+slide.min !== q.min || +slide.max !== q.max || !slide.step) Object.assign(slide, { min: q.min, max: q.max, step: F.gridStep((q.max - q.min) / 20) })
      if (+slide.value !== q.v) slide.value = q.v
    }
  }
  function setLetter(n, v) {
    g.par[n].v = p6(v)
    sync({ morph: false })
    readings()
    areaValues()
    draw()
  }
  // a value that was typed gets a slider that reaches around it
  function reachFor(q) {
    const a = Math.abs(q.v)
    if (q.v <= q.max && q.v >= q.min && !(a && a < q.max / 50)) return
    const m = F.gridStep(a * 20)
    q.max = m
    q.min = -m
  }
  function endCycle() {
    if (cycle?.w) stop(cycle.w)
    cycle = null
    root.querySelectorAll('[data-gr="cycle"]').forEach((b) => (b.setAttribute('aria-pressed', 'false'), (b.innerHTML = ICON.play)))
  }
  function cycleLetter(n, button) {
    const same = cycle?.n === n
    endCycle()
    if (same || still()) return
    note()
    const { min, max, v } = g.par[n]
    const s = F.gridStep((max - min) / 20)
    // a wave through all of them, from where it stands
    const phase = Math.asin(clamp((2 * (v - min)) / (max - min) - 1, -1, 1))
    cycle = { n }
    const round = (from) => {
      if (cycle?.n !== n || !root.isConnected) return
      cycle.w = tween(6000, (k) => {
        setLetter(n, Math.round((min + ((max - min) * (1 + Math.sin(from + 2 * Math.PI * k))) / 2) / s) * s)
        letterValues()
      }, { ease: (k) => k, done: () => round(from) })
    }
    round(phase)
    button.setAttribute('aria-pressed', 'true')
    button.innerHTML = ICON.pause
  }

  // ---- the panel: the area
  function areaPanel() {
    const A = g.area
    $('.gr-area').innerHTML = A ? `<span>Area from</span><input data-s="from" inputmode="text" autocomplete="off" value="${esc(shown(A.from))}" aria-label="The area begins at"><span>to</span><input data-s="to" inputmode="text" autocomplete="off" value="${esc(shown(A.to))}" aria-label="The area ends at"><b class="gr-size"></b>` : ''
    areaValues()
  }
  function areaValues() {
    const box = $('.gr-size')
    if (!box || !g.area) return
    for (const k of ['from', 'to']) {
      const i = $(`[data-s="${k}"]`)
      if (i !== document.activeElement) i.value = shown(g.area[k])
    }
    const c = g.curves.find((q) => q.id === g.area.id)
    const v = good(c) ? F.integral(live.get(c.id).r.at, Math.max(g.area.from, c.from ?? -Infinity), Math.min(g.area.to, c.to ?? Infinity)) : NaN
    box.innerHTML = Number.isFinite(v) ? mathHtml(`= ${F.tickText(Number(v.toPrecision(4)))}`) + (F.areaUnit(g.axes) ? `<span class="gr-u" translate="no">${esc(F.areaUnit(g.axes))}</span>` : '') : ''
  }

  // ---- the panel: points
  function pointsPanel() {
    $('.gr-pts').innerHTML = g.pts.map((p, k) => `<div class="gr-pt" data-k="${k}"><span>(</span><input data-p="0" inputmode="text" autocomplete="off" value="${esc(coord(p, 0))}" aria-label="Horizontal coordinate"><span>;</span><input data-p="1" inputmode="text" autocomplete="off" value="${esc(coord(p, 1))}" aria-label="Vertical coordinate"><span>)</span><input class="gr-name" data-p="2" autocomplete="off" maxlength="12" value="${esc(p[2])}" placeholder="name" aria-label="Name of the point"><button type="button" class="gr-x" data-gr="del-point" aria-label="Remove this point">${ICON.x}</button></div>`).join('')
    $('[data-gr="point"]').hidden = g.pts.length >= MAX_POINTS
    markRow()
    throughPanel()
  }
  const markRow = () => root.querySelectorAll('.gr-pt').forEach((r, k) => {
    r.classList.toggle('on', k === chosen)
    if (k === chosen) r.scrollIntoView({ block: 'nearest' })
  })
  const pointValues = (k) => {
    const row = root.querySelector(`.gr-pt[data-k="${k}"]`)
    if (row) for (const i of [0, 1]) row.querySelector(`[data-p="${i}"]`).value = coord(g.pts[k], i)
  }
  function throughPanel() {
    const has = g.pts.filter(ready).length >= 2
    $('.gr-through').innerHTML = has
      ? `<div class="gr-seg" role="group" aria-label="Through the points">${[['none', 'Points'], ['join', 'Lines'], ['fit', 'Fitted line']].map(([id, name]) => `<button type="button" data-through="${id}" aria-pressed="${g.through === id}">${name}</button>`).join('')}</div>${g.through === 'fit' ? `<div class="gr-fit" translate="no"></div><label class="gr-check"><input type="checkbox" data-a="slope"${g.slope ? ' checked' : ''}><span>Write its slope</span></label>` : ''}`
      : ''
    if (g.pts.some(ready)) $('.gr-through').insertAdjacentHTML('beforeend', `<label class="gr-check"><input type="checkbox" data-a="names"${g.names ? ' checked' : ''}><span>Write names and coordinates</span></label>`)
    placeholders()
    fitNow()
  }
  // the letter a point without a name gets
  function placeholders() {
    const names = g.names ? F.namesOf(g.pts) : []
    root.querySelectorAll('.gr-pt .gr-name').forEach((el, k) => (el.placeholder = names[k] ?? 'name'))
  }
  // the fitted line as a formula
  function fitNow() {
    const box = $('.gr-fit')
    if (!box) return
    const ls = F.leastSquares(g.pts.filter(ready))
    const n = (v) => F.tickText(Number(v.toPrecision(3)))
    const per = F.slopeUnit(g.axes)
    box.innerHTML = ls ? mathHtml(`${R.paramTex(g.axes.yl)} = ${n(ls.slope)}${varNow()} ${ls.intercept < 0 ? '−' : '+'} ${n(Math.abs(ls.intercept))}`) + (per ? `<span class="gr-u">${esc(n(ls.slope))} ${esc(per)}</span>` : '') : ''
  }
  function removePoint(k) {
    note()
    g.pts.splice(k, 1)
    chosen = -1
    pointsPanel()
    draw()
  }

  // ---- an axis: a click on its quantity opens its quantity, unit and scale
  let asked = null
  function ask(axis, button) {
    if (asked === axis) return closeAsk(), button.focus()
    closeAsk()
    asked = axis
    const a = { ...g.axes, ...dest }
    const [q, u, lo, hi, s] = axis === 'x' ? ['xl', 'xu', 'xmin', 'xmax', 'sx'] : ['yl', 'yu', 'ymin', 'ymax', 'sy']
    const box = document.createElement('div')
    box.className = 'gr-ask'
    box.innerHTML = `<label><span>Quantity</span><input data-a="${q}" maxlength="12" autocomplete="off" value="${esc(a[q])}"></label><label><span>Unit</span><input data-a="${u}" maxlength="12" autocomplete="off" value="${esc(a[u] || '')}" placeholder="none"></label>
      <label><span>From</span><input data-a="${lo}" autocomplete="off" value="${esc(shown(p6(a[lo])))}"></label><label><span>To</span><input data-a="${hi}" autocomplete="off" value="${esc(shown(p6(a[hi])))}"></label><label><span>One square</span><input data-a="${s}" autocomplete="off" value="${esc(shown(a[s]))}" placeholder="${esc(shown(F.gridStep(a[hi] - a[lo])))}"></label>
      <label class="gr-check"><input type="checkbox" data-a="grid"${a.nogrid ? '' : ' checked'}><span>Show the grid</span></label>`
    $('.gr-stage').append(box)
    button.setAttribute('aria-expanded', 'true')
    const [r, h] = [button.getBoundingClientRect(), $('.gr-stage').getBoundingClientRect()]
    box.style.left = clamp(axis === 'x' ? r.right - h.left - box.offsetWidth : r.left - h.left, 8, h.width - box.offsetWidth - 8) + 'px'
    box.style.top = clamp(axis === 'x' ? r.top - h.top - box.offsetHeight - 8 : r.bottom - h.top + 6, 8, Math.max(8, h.height - box.offsetHeight - 8)) + 'px'
    const first = box.querySelector('input')
    first.focus()
    first.select()
  }
  function closeAsk() {
    if (!asked) return
    asked = null
    $('.gr-ask')?.remove()
    root.querySelectorAll('.gr-axl').forEach((b) => b.setAttribute('aria-expanded', 'false'))
  }
  // the open fields follow the view; the one that is being typed in stays as it is
  function axesPanel() {
    if (!asked) return
    const a = { ...g.axes, ...dest }
    for (const [k, v] of [['xmin', p6(a.xmin)], ['xmax', p6(a.xmax)], ['ymin', p6(a.ymin)], ['ymax', p6(a.ymax)], ['sx', a.sx], ['sy', a.sy]]) {
      const f = $(`.gr-ask [data-a="${k}"]`)
      if (!f) continue
      if (f !== document.activeElement) f.value = shown(v)
      if (k[0] === 's') f.placeholder = shown(k === 'sx' ? F.gridStep(a.xmax - a.xmin) : F.gridStep(a.ymax - a.ymin))
    }
  }
  function panel() {
    curvesPanel()
    lettersPanel()
    areaPanel()
    pointsPanel()
    axesPanel()
    bar()
  }

  root.addEventListener('input', (e) => {
    const el = e.target
    const { c, p, a, v: letter, s: end } = el.dataset
    const k = Number(el.closest('[data-k]')?.dataset.k)
    if (c) {
      note(`c${k}${c}`)
      g.curves[k][c] = c === 'f' ? el.value : numberOf(el.value)
      sel = g.curves[k].id
      sync()
      readings()
      areaPanel()
      if (c === 'f') lettersSoon()
    } else if (letter) {
      const n = el.closest('[data-l]').dataset.l
      const v = letter === 'slide' ? Number(el.value) : numberOf(el.value)
      el.toggleAttribute('aria-invalid', v == null)
      if (v == null) return
      endCycle()
      note(`l${n}`)
      setLetter(n, v)
      if (letter === 'value') reachFor(g.par[n])
      letterValues()
    } else if (end) {
      const v = numberOf(el.value)
      const ok = v != null && (end === 'from' ? v < g.area.to : v > g.area.from)
      el.toggleAttribute('aria-invalid', !ok)
      if (!ok) return
      note(`s${end}`)
      g.area[end] = v
      areaValues()
    } else if (p) {
      note(`p${k}${p}`)
      g.pts[k][p] = p === '2' ? el.value : numberOf(el.value)
      if (p !== '2') g.pts[k][3 + Number(p)] = el.value.trim().replace('.', ',')
      chosen = k
      markRow()
      throughPanel()
    } else if (a === 'grid' || a === 'slope' || a === 'names') {
      note()
      if (a === 'names') {
        g.names = el.checked
        placeholders()
        tween(260, (k) => ((namesIn = k), draw()))
      } else if (a === 'slope') g.slope = el.checked
      else if (el.checked) delete g.axes.nogrid
      else g.axes.nogrid = true
    } else if (a) {
      note(a)
      const ax = g.axes
      if (/^[xy][lu]$/.test(a)) {
        const before = varNow()
        ax[a] = el.value.trim()
        // the functions follow the new letter
        if (a === 'xl' && varNow() !== before) for (const cv of g.curves) cv.f = R.withLetter(cv.f, before, varNow(), ax.yl)
        sync({ morph: false })
        curvesPanel()
        lettersPanel()
        areaPanel()
        throughPanel()
      } else {
        const v = numberOf(el.value)
        const next = { ...ax, ...dest, [a]: v }
        if (/^s/.test(a)) {
          const n = v > 0 ? (a === 'sx' ? next.xmax - next.xmin : next.ymax - next.ymin) / v : 0
          if (n >= 1 && n <= 50) ax[a] = v
          else delete ax[a]
          el.toggleAttribute('aria-invalid', Boolean(el.value.trim()) && !ax[a])
        } else {
          const ok = v != null && next.xmax > next.xmin && next.ymax > next.ymin
          el.toggleAttribute('aria-invalid', !ok)
          if (!ok) return
          byHand.add(a)
          for (const [s, lo, hi] of [['sx', 'xmin', 'xmax'], ['sy', 'ymin', 'ymax']]) if (ax[s] && ((next[hi] - next[lo]) / ax[s] > 50 || (next[hi] - next[lo]) / ax[s] < 1)) delete ax[s]
          glide(Object.fromEntries(VIEW.map((q) => [q, next[q]])))
        }
      }
    } else return
    if (told) say()
    draw()
  })
  root.addEventListener('change', (e) => {
    step = null
    if (e.target.dataset.p && e.target.dataset.p !== '2') makeRoom([g.pts[Number(e.target.closest('[data-k]').dataset.k)]])
    if (e.target.dataset.c === 'f') lettersPanel()
  })
  root.addEventListener('focusin', (e) => {
    const k = e.target.closest?.('.gr-curve')?.dataset.k
    if (k == null) return
    sel = g.curves[k].id
    more.touch()
  })
  // measurements copied from a table: "x y" on each line becomes a point each
  root.addEventListener('paste', (e) => {
    const row = e.target.closest?.('.gr-pt')
    const text = e.clipboardData?.getData('text/plain') || ''
    if (!row || !/\d[\s;]+[-−\d]/.test(text)) return
    const rows = text.split('\n').map((l) => l.trim().replace(/^\(|\)$/g, '').split(/\s*[\t;]\s*|,\s+|\s+/).map(numberOf)).filter((r) => r[0] != null && r[1] != null)
    if (!rows.length) return
    e.preventDefault()
    note()
    const k = Number(row.dataset.k)
    g.pts.splice(k, g.pts[k][0] == null && g.pts[k][1] == null ? 1 : 0, ...rows.map((r) => [r[0], r[1], '']))
    g.pts.length = Math.min(g.pts.length, MAX_POINTS)
    chosen = -1
    pointsPanel()
    draw()
    makeRoom()
  })

  const addCurve = () => {
    if (g.curves.length >= MAX_CURVES) return
    note()
    g.curves.push(newCurve())
    sync()
    curvesPanel()
    draw()
    ;[...root.querySelectorAll('.gr-f')].at(-1).focus()
  }
  const addPoint = () => {
    if (g.pts.length >= MAX_POINTS) return
    note()
    g.pts.push([null, null, ''])
    chosen = -1
    pointsPanel()
    ;[...root.querySelectorAll('.gr-pt [data-p="0"]')].at(-1).focus()
  }
  root.addEventListener('click', (e) => {
    const through = e.target.closest('[data-through]')?.dataset.through
    if (through) {
      note()
      g.through = through
      throughPanel()
      root.querySelector(`[data-through="${through}"]`)?.focus()
      tween(420, (k) => ((throughIn = k), draw()))
      return
    }
    const button = e.target.closest('[data-gr]')
    const what = button?.dataset.gr
    const k = Number(button?.closest('[data-k]')?.dataset.k)
    if (!what) return
    if (what === 'ask-x' || what === 'ask-y') return ask(what.at(-1), button)
    closeAsk()
    if (what === 'cancel') return finish(false)
    if (what === 'done') return finish(true)
    if (what === 'curve') return addCurve()
    if (what === 'point') return addPoint()
    if (what === 'in' || what === 'out') return zoom(what === 'out' ? 1 : -1)
    if (what === 'all') return showAll()
    if (what === 'undo') return go(undo, redo)
    if (what === 'play') return play()
    if (what === 'area') return toggleArea()
    if (what === 'more') return twoPictures()
    if (what === 'cycle') return cycleLetter(button.closest('[data-l]').dataset.l, button)
    if (what === 'del-point') return removePoint(k)
    if (what === 'hide') {
      const c = g.curves[k]
      if (!c.f.trim()) return
      note()
      c.off = !c.off
      if (!c.off) appear(c.id)
      curvesPanel()
      lettersPanel()
      root.querySelectorAll('.gr-dot')[k].focus()
      return draw()
    }
    if (what === 'del-curve') {
      note()
      g.curves.splice(k, 1)
      if (!g.curves.length) g.curves.push(newCurve())
      sync()
      panel()
      draw()
    }
  })
  root.addEventListener('pointerdown', (e) => {
    if (asked && !e.target.closest('.gr-ask, .gr-axl')) closeAsk()
  })
  // what the answer gets: the rest of the paper steps back while the button is pointed at
  const doneButton = $('[data-gr="done"]')
  const reveal = (on) => {
    const from = shade
    if (root.reveal) stop(root.reveal)
    root.reveal = tween(200, (k) => ((shade = from + (on - from) * k), pap.touch()))
  }
  doneButton.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && reveal(1))
  doneButton.addEventListener('pointerleave', () => reveal(0))
  // Ctrl+Z and Ctrl+Y, wherever the focus is (public/edithistory.js)
  root.addEventListener('dq-history', (e) => (e.detail === 'redo' ? go(redo, undo) : go(undo, redo)))
  root.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key === 'Enter') return e.preventDefault(), finish(true)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (asked) return closeAsk(), paper.focus()
      if (e.target.tagName === 'INPUT') return paper.focus()
      return finish(false)
    }
    const by = !mod && !e.altKey && ARROWS[e.key]
    if (by) {
      if (e.target.type === 'range') return
      // in a point's own numbers up and down change the number; in an empty one every arrow is about the point
      const field = e.target.closest('.gr-pt [data-p="0"], .gr-pt [data-p="1"]')
      const up = field && by[1] !== 0
      if (field && (up || !field.value)) {
        chosen = Number(field.closest('[data-k]').dataset.k)
        markRow()
        e.preventDefault()
        nudge(up && field.value ? (field.dataset.p === '0' ? [by[1], 0] : [0, by[1]]) : by, e.shiftKey)
      } else if (e.target.tagName !== 'INPUT' && (g.pts[chosen] || e.target === paper)) {
        e.preventDefault()
        if (g.pts[chosen]) nudge(by, e.shiftKey)
        else walk(by)
      }
      return
    }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault()
      const { c, p, a } = e.target.dataset
      const k = Number(e.target.closest('[data-k]')?.dataset.k)
      if (a && asked) return closeAsk(), paper.focus()
      if (c) {
        lettersPanel()
        return g.curves[k].f.trim() && k === g.curves.length - 1 ? addCurve() : root.querySelectorAll('.gr-f')[k + 1]?.focus()
      }
      if (p === '0') return e.target.closest('.gr-pt').querySelector('[data-p="1"]').focus()
      if (p) {
        makeRoom([g.pts[k]])
        return k === g.pts.length - 1 ? addPoint() : root.querySelectorAll('.gr-pt [data-p="0"]')[k + 1]?.focus()
      }
      return paper.focus()
    }
    // Tab stays in the dialog (and may go to the task that floats beside it)
    if (e.key === 'Tab') {
      const all = [...root.querySelectorAll('button, input, .gr-paper')].filter((x) => x.offsetParent && !x.disabled)
      const [first, last] = [all[0], all.at(-1)]
      if (e.shiftKey ? e.target === first : e.target === last) e.preventDefault(), (e.shiftKey ? last : first).focus()
    }
  })

  // ---- opening and closing: the window grows out of what was pressed, and goes back into its place in the answer
  function fly(rect, away, after) {
    const r = dialog.getBoundingClientRect()
    if (still() || !rect?.width || rect.bottom < 0 || rect.top > innerHeight) return after?.()
    const small1 = { transform: `translate(${rect.left - r.left}px, ${rect.top - r.top}px) scale(${rect.width / r.width}, ${rect.height / r.height})`, opacity: away ? 0.3 : 0 }
    const full = { transform: 'none', opacity: 1 }
    const w = dialog.animate(away ? [full, small1] : [small1, full], { duration: away ? 320 : 380, easing: away ? 'cubic-bezier(0.5, 0, 0.3, 1)' : 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: away ? 'forwards' : 'none' })
    w.onfinish = () => after?.()
  }
  let warned = false
  function finish(save) {
    if (save) {
      const k = [...root.querySelectorAll('.gr-err')].findIndex((x) => x.dataset.en)
      if (k >= 0) {
        root.querySelectorAll('.gr-f')[k].focus()
        return say('One function can’t be read yet: mend it or remove it.', true)
      }
      Object.assign(g.axes, dest)
      halt()
    } else if (undo.length && !warned) {
      warned = true
      return say('This closes the graph without your changes. Press Cancel again to close it.', true)
    }
    const drawn = save ? figure() : null
    const out = drawn && cropped(drawn)
    endCycle()
    pause(true)
    halt()
    clearTimeout(lettersTimer)
    clearTimeout(sayTimer)
    pap.close()
    more.close()
    dialog.inert = true
    root.classList.add('closing')
    document.documentElement.classList.remove('fig-open')
    const gone = () => root.remove()
    back?.focus?.({ preventScroll: true })
    done(out)
    if (!out || still()) return setTimeout(gone, 160)
    // the picture stands in the answer a moment later: the window lands on it
    const src = encodeURIComponent(F.toJson(out))
    let tries = 0
    const look = () => {
      const img = [...document.querySelectorAll('.editor-host img')].find((i) => i.getAttribute('src')?.includes(src))
      const r = img?.getBoundingClientRect()
      if (r?.width > 40 && r.height > 40) return fly(r, true, gone)
      if (++tries > 14) return gone()
      requestAnimationFrame(look)
    }
    requestAnimationFrame(look)
  }

  leaveNow = () => {
    if (undo.length) finish(true)
    warned = true
    if (open) finish(false)
  }
  sync({ morph: false })
  panel()
  g.curves.forEach((c, k) => live.get(c.id).now && appear(c.id, 220 + k * 140))
  if (!told) say(HINT)
  draw()
  fly(opener?.getBoundingClientRect?.(), false)
  // at once, so the first key is the graph's, and again after what opened it (⌘K) has put the focus back
  const first = () => (start ? paper : $('.gr-f')).focus({ preventScroll: true })
  first()
  requestAnimationFrame(first)
}
