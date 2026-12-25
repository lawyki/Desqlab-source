// The graph builder: write functions, set points, choose what the axes show, their units and their scale. It makes a
// figure (public/figure.js: graph-paper axes, curves, data points, a fitted line), so the graph sits in an answer,
// is saved, printed and graded like any other figure. It opens from the ribbon's Graph button, Ctrl+Shift+G, ⌘K or a
// click on such a graph in an editor.
//
// On the paper: a click sets a point (on the small squares, or on a curve that is near; Alt: anywhere), a point can
// be dragged, dragging the paper moves the view and comes to rest on whole squares, the wheel and − + change the
// scale. What is seen is what the answer gets.

import * as F from './figure.js'
import * as R from './realfn.js'
import { mathHtml } from './texmath.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const p6 = (v) => Number(Number(v).toPrecision(6))
const PAD = 14
const MAX_CURVES = 6
const MAX_POINTS = 60
// "2,5" and "−3" as numbers; '' and half-typed ones are null
const numberOf = (s) => {
  const t = String(s ?? '').trim().replace(',', '.').replace(/^[−–]/, '-')
  return t && Number.isFinite(Number(t)) ? p6(t) : null
}
const shown = (v) => (v == null ? '' : String(v).replace('-', '−'))

const FRESH = {
  math: { x: 1.5, y: 1, w: 12, h: 8, xl: 'x', yl: 'y', xmin: -6, xmax: 6, ymin: -4, ymax: 4 },
  physics: { x: 1.5, y: 1, w: 12, h: 8, xl: 't', xu: 's', yl: 'v', yu: 'm/s', xmin: 0, xmax: 10, ymin: 0, ymax: 10 },
}
const ICON = {
  x: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 4.5 7 7m0-7-7 7"/></svg>',
  plus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9"/></svg>',
  minus: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8h9"/></svg>',
}

let open = false
export const isOpen = () => open

// Opens the builder. figure: a graph to change, or null for a new one; physics: a new one starts with time and speed.
// Resolves with the figure when it is inserted, or null when it is closed without.
export function edit(figure = null, { physics = false } = {}) {
  if (open) return Promise.resolve(null)
  open = true
  return new Promise((resolve) =>
    mount(F.clean(figure), physics, (out) => {
      open = false
      resolve(out)
    })
  )
}

function mount(start, physics, done) {
  const back = document.activeElement
  // ---- the graph: axes, functions as typed, points, what goes through the points
  let g
  if (start) {
    const data = start.items.find((i) => i.t === 'data')
    const fit = start.items.find((i) => i.t === 'fit')
    g = {
      axes: start.items.find((i) => i.t === 'axes'),
      curves: start.items.filter((i) => i.t === 'curve').map((c) => ({ f: c.f, from: c.from ?? null, to: c.to ?? null })),
      pts: (data?.pts || []).map((p) => [p[0], p[1], p[2] || '']),
      through: fit ? 'fit' : data?.join ? 'join' : 'none',
      slope: Boolean(fit?.show),
      title: start.title,
    }
  } else g = { axes: { t: 'axes', id: 'ax', graph: true, ...FRESH[physics ? 'physics' : 'math'] }, curves: [], pts: [], through: 'none', slope: false }
  if (!g.curves.length) g.curves.push({ f: '', from: null, to: null })
  const varNow = () => R.varOf(g.axes.xl)

  function figure() {
    const ax = g.axes
    const items = [ax, ...g.curves.filter((c) => c.f.trim()).map((c, k) => ({ t: 'curve', id: 'c' + (k + 1), axes: ax.id, f: c.f.trim(), from: c.from, to: c.to }))]
    const pts = g.pts.filter((p) => p[0] != null && p[1] != null)
    if (pts.length) items.push({ t: 'data', id: 'd1', axes: ax.id, pts, join: g.through === 'join' })
    const ls = g.through === 'fit' ? F.leastSquares(pts) : null
    if (ls) items.push({ t: 'fit', id: 'f1', axes: ax.id, data: 'd1', ...ls, show: g.slope })
    // room for the quantity and the unit at the end of the horizontal axis
    const right = Math.min(6, 0.6 + (ax.xl.length * 8 + (ax.xu ? ax.xu.length * 6.5 + 14 : 0)) / F.UNIT)
    return F.clean({ v: 1, title: g.title, w: ax.x + ax.w + right, h: ax.y + ax.h + 1.2, items })
  }

  const root = document.createElement('div')
  root.className = 'fig-modal gr-modal'
  root.innerHTML = `<div class="gr-dialog" role="dialog" aria-modal="true" aria-labelledby="gr-title">
    <header class="gr-head"><h2 id="gr-title">Graph</h2><span class="grow"></span>
      <button type="button" class="btn small ghost" data-gr="cancel">Cancel</button><button type="button" class="btn small primary" data-gr="done">${start ? 'Update graph' : 'Insert graph'}</button></header>
    <div class="gr-body">
      <div class="gr-panel">
        <section><h3>Functions</h3><div class="gr-curves"></div><button type="button" class="gr-add" data-gr="curve">${ICON.plus}<span>Add a function</span></button></section>
        <section><h3>Points</h3><div class="gr-pts"></div><button type="button" class="gr-add" data-gr="point">${ICON.plus}<span>Add a point</span></button>
          <div class="gr-through"></div></section>
        <section><h3>Axes</h3><div class="gr-axes"></div></section>
      </div>
      <div class="gr-stage"><div class="gr-paper" tabindex="0" role="application" aria-label="The graph. Click to set a point; the arrow keys move the chosen point, Delete removes it."></div>
        <div class="gr-zoom"><button type="button" data-gr="out" aria-label="Show more">${ICON.minus}</button><button type="button" data-gr="in" aria-label="Show less">${ICON.plus}</button></div>
        <p class="gr-hint" aria-live="polite"></p></div>
    </div></div>`
  document.body.appendChild(root)
  document.documentElement.classList.add('fig-open')
  const $ = (s) => root.querySelector(s)
  const paper = $('.gr-paper')
  const HINT = 'Click the paper to set a point. Drag to move the view.'
  const say = (t = HINT, bad = false) => {
    $('.gr-hint').textContent = t
    $('.gr-hint').classList.toggle('bad', bad)
  }

  // ---- history: typing in one field is one step
  const undo = []
  const redo = []
  let step = null
  const note = (what = null) => {
    if (what && what === step) return
    step = what
    undo.push(JSON.stringify(g))
    if (undo.length > 200) undo.shift()
    redo.length = 0
  }
  const go = (from, to) => {
    if (!from.length) return
    to.push(JSON.stringify(g))
    g = JSON.parse(from.pop())
    step = null
    chosen = -1
    panel()
    draw()
  }

  // ---- the paper
  let chosen = -1 // the point that was clicked last
  let drag = null
  let size = [1, 1]
  function draw() {
    const fig = figure()
    paper.innerHTML = F.render(fig, { ids: true, transparent: true })
    const svg = paper.querySelector('svg')
    size = [Number(svg.getAttribute('width')), Number(svg.getAttribute('height'))]
    svg.insertAdjacentHTML('beforeend', '<g class="gr-over"></g>')
    over()
  }
  const toPx = (x, y) => {
    const a = g.axes
    const [fx, fy] = F.toFig(a, x, y)
    return [PAD + fx * F.UNIT, size[1] - PAD - fy * F.UNIT]
  }
  // what lies on top while working: a ring around the chosen point, and where a click would set one
  function over(at = null) {
    const layer = paper.querySelector('.gr-over')
    if (!layer) return
    let s = ''
    const p = g.pts[chosen]
    if (p && p[0] != null && p[1] != null) {
      const [x, y] = toPx(p[0], p[1])
      s += `<circle class="gr-ring" cx="${x}" cy="${y}" r="7"/>`
    }
    if (at) {
      const [x, y] = toPx(at[0], at[1])
      const text = `(${F.tickText(at[0])}, ${F.tickText(at[1])})`
      const left = x > size[0] - 90
      s += `<circle class="gr-ghost" cx="${x}" cy="${y}" r="3.2"/><text class="gr-at" x="${x + (left ? -9 : 9)}" y="${y + 15}" text-anchor="${left ? 'end' : 'start'}">${esc(text)}</text>`
    }
    layer.innerHTML = s
  }
  // the pointer in the axes' own numbers
  const where = (ev) => {
    const r = paper.querySelector('svg').getBoundingClientRect()
    const k = Math.min(r.width / size[0], r.height / size[1])
    const px = (ev.clientX - r.left - (r.width - size[0] * k) / 2) / k
    const py = (ev.clientY - r.top - (r.height - size[1] * k) / 2) / k
    const [x, y] = F.toData(g.axes, (px - PAD) / F.UNIT, (size[1] - PAD - py) / F.UNIT)
    return { x, y, px, py }
  }
  const within = (p) => p.x >= g.axes.xmin && p.x <= g.axes.xmax && p.y >= g.axes.ymin && p.y <= g.axes.ymax
  const minor = (axis) => {
    const s = F.stepOf(g.axes, axis)
    return s / F.minorOf(s)
  }
  const pointAt = (p) => {
    let best = -1
    let bd = 11
    g.pts.forEach((q, k) => {
      if (q[0] == null || q[1] == null) return
      const [x, y] = toPx(q[0], q[1])
      const d = Math.hypot(x - p.px, y - p.py)
      if (d < bd) (bd = d), (best = k)
    })
    return best
  }
  // where a click sets its point: the nearest small square, or the curve above or below it
  const settle = (p, free) => {
    const a = g.axes
    const clamp = (v, lo, hi) => p6(Math.max(lo, Math.min(hi, v)))
    if (free) return [clamp(Number(p.x.toPrecision(3)), a.xmin, a.xmax), clamp(Number(p.y.toPrecision(3)), a.ymin, a.ymax)]
    const x = clamp(Math.round(p.x / minor('x')) * minor('x'), a.xmin, a.xmax) + 0
    let y = clamp(Math.round(p.y / minor('y')) * minor('y'), a.ymin, a.ymax) + 0
    let bd = 8
    for (const c of g.curves) {
      const r = R.tryRead(c.f, varNow(), a.yl)
      if (!r || r.vertical != null || x < (c.from ?? -Infinity) || x > (c.to ?? Infinity)) continue
      const v = r.at(x)
      if (!Number.isFinite(v) || v < a.ymin || v > a.ymax) continue
      const d = Math.abs(toPx(x, v)[1] - p.py)
      if (d < bd) (bd = d), (y = p6(v))
    }
    return [x, y]
  }

  // ---- moving the view: it glides, and rests on whole squares
  const VIEW = ['xmin', 'xmax', 'ymin', 'ymax']
  let gliding = 0
  function glide(to, after) {
    cancelAnimationFrame(gliding)
    const from = Object.fromEntries(VIEW.map((k) => [k, g.axes[k]]))
    const end = () => {
      Object.assign(g.axes, to)
      draw()
      axesPanel()
      after?.()
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return end()
    const t0 = performance.now()
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / 180)
      if (t >= 1 || !root.isConnected) return end()
      const e = 1 - (1 - t) ** 3
      for (const k of VIEW) g.axes[k] = from[k] + (to[k] - from[k]) * e
      draw()
      gliding = requestAnimationFrame(frame)
    }
    gliding = requestAnimationFrame(frame)
  }
  let target = null // where a zoom on its way is going, so that quick steps add up
  function zoom(way) {
    const a = target || g.axes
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
    target = to
    for (const own of ['sx', 'sy']) {
      if (to[own]) g.axes[own] = to[own]
      else delete g.axes[own]
      delete to[own]
    }
    target = { ...to, sx: g.axes.sx, sy: g.axes.sy }
    glide(to, () => (target = null))
  }
  // room for a typed point that lies outside, in whole squares
  function makeRoom() {
    const a = g.axes
    const to = { xmin: a.xmin, xmax: a.xmax, ymin: a.ymin, ymax: a.ymax }
    for (const [i, lo, hi, axis] of [[0, 'xmin', 'xmax', 'x'], [1, 'ymin', 'ymax', 'y']]) {
      const vs = g.pts.filter((p) => p[0] != null && p[1] != null).map((p) => p[i])
      if (!vs.length || (Math.min(...vs) >= a[lo] && Math.max(...vs) <= a[hi])) continue
      const own = axis === 'x' ? 'sx' : 'sy'
      const [l, h] = [Math.min(a[lo], ...vs), Math.max(a[hi], ...vs)]
      if ((h - l) / F.stepOf(a, axis) > 40) delete a[own]
      const s = a[own] || F.gridStep(h - l)
      to[lo] = p6(Math.floor(l / s + 1e-9) * s)
      to[hi] = p6(Math.ceil(h / s - 1e-9) * s)
    }
    if (VIEW.some((k) => to[k] !== a[k])) glide(to)
  }

  paper.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0) return
    paper.focus()
    const p = where(ev)
    const k = pointAt(p)
    chosen = k
    drag = { p, k, moved: false, x: ev.clientX, y: ev.clientY, view: { ...g.axes } }
    paper.setPointerCapture(ev.pointerId)
    over()
    markRow()
  })
  paper.addEventListener('pointermove', (ev) => {
    const p = where(ev)
    if (!drag) return ev.pointerType === 'mouse' && over(within(p) && pointAt(p) < 0 ? settle(p, ev.altKey) : null)
    if (!drag.moved) {
      if (Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 4) return
      drag.moved = true
      cancelAnimationFrame(gliding)
      note()
      paper.classList.toggle('panning', drag.k < 0)
    }
    if (drag.k >= 0) {
      const [x, y] = settle(p, ev.altKey)
      const q = g.pts[drag.k]
      if (q[0] === x && q[1] === y) return
      q[0] = x
      q[1] = y
      draw()
      over([x, y])
      return pointValues(drag.k)
    }
    const v = drag.view
    const dx = ((p.px - drag.p.px) / (v.w * F.UNIT)) * (v.xmax - v.xmin)
    const dy = ((p.py - drag.p.py) / (v.h * F.UNIT)) * (v.ymax - v.ymin)
    Object.assign(g.axes, { xmin: v.xmin - dx, xmax: v.xmax - dx, ymin: v.ymin + dy, ymax: v.ymax + dy })
    draw()
  })
  const lift = (ev) => {
    const d = drag
    drag = null
    paper.classList.remove('panning')
    if (!d) return
    if (d.moved && d.k < 0) {
      // to whole squares, as far as the view moved
      const to = {}
      for (const [lo, hi, axis] of [['xmin', 'xmax', 'x'], ['ymin', 'ymax', 'y']]) {
        const s = F.stepOf(d.view, axis)
        const by = Math.round((g.axes[lo] - d.view[lo]) / s) * s
        to[lo] = p6(d.view[lo] + by)
        to[hi] = p6(d.view[hi] + by)
      }
      return glide(to)
    }
    if (d.moved || d.k >= 0 || ev.type === 'pointercancel' || !within(d.p)) return
    if (g.pts.length >= MAX_POINTS) return say(`A graph holds at most ${MAX_POINTS} points.`, true)
    note()
    const [x, y] = settle(d.p, ev.altKey)
    const empty = g.pts.findIndex((q) => q[0] == null && q[1] == null)
    if (empty >= 0) g.pts[empty] = [x, y, g.pts[empty][2]]
    else g.pts.push([x, y, ''])
    chosen = empty >= 0 ? empty : g.pts.length - 1
    pointsPanel()
    draw()
  }
  paper.addEventListener('pointerup', lift)
  paper.addEventListener('pointercancel', lift)
  paper.addEventListener('pointerleave', () => drag || over())
  let turned = 0
  paper.addEventListener('wheel', (ev) => {
    ev.preventDefault()
    if (drag) return
    turned += ev.deltaMode ? ev.deltaY * 30 : ev.deltaY
    if (Math.abs(turned) < 90) return
    zoom(turned > 0 ? 1 : -1)
    turned = 0
  }, { passive: false })
  paper.addEventListener('keydown', (e) => {
    const p = g.pts[chosen]
    const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]
    if (e.key === '+' || e.key === '-') return e.preventDefault(), zoom(e.key === '-' ? 1 : -1)
    if (!p || (!by && e.key !== 'Delete' && e.key !== 'Backspace')) return
    e.preventDefault()
    if (!by) return removePoint(chosen)
    note('nudge' + chosen)
    p[0] = p6((p[0] ?? 0) + by[0] * minor('x')) + 0
    p[1] = p6((p[1] ?? 0) + by[1] * minor('y')) + 0
    draw()
    pointValues(chosen)
  })

  // ---- the panel: functions
  const colorOf = (k) => F.CURVE_COLORS[g.curves.slice(0, k).filter((c) => c.f.trim()).length % F.CURVE_COLORS.length]
  function curvesPanel() {
    $('.gr-curves').innerHTML = g.curves.map((c, k) => `<div class="gr-curve" data-k="${k}">
      <span class="gr-dot"></span><input class="gr-f" data-c="f" value="${esc(c.f)}" maxlength="${R.MAX_FORMULA}" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Function" translate="no">
      <button type="button" class="gr-x" data-gr="del-curve" aria-label="Remove this function">${ICON.x}</button>
      <div class="gr-read"><span class="gr-tex" translate="no"></span><span class="gr-err"></span></div>
      <div class="gr-span"><span>from</span><input data-c="from" inputmode="text" autocomplete="off" value="${esc(shown(c.from))}" aria-label="The graph begins at"><span>to</span><input data-c="to" inputmode="text" autocomplete="off" value="${esc(shown(c.to))}" aria-label="The graph ends at"></div></div>`).join('')
    $('[data-gr="curve"]').hidden = g.curves.length >= MAX_CURVES
    readings()
  }
  // under each function: how it was understood, or what is wrong with it
  function readings() {
    root.querySelectorAll('.gr-curve').forEach((row, k) => {
      const c = g.curves[k]
      row.style.setProperty('--c', colorOf(k))
      row.classList.toggle('empty', !c.f.trim())
      const f = row.querySelector('.gr-f')
      f.placeholder = `${g.axes.yl || 'y'} = 2${varNow()} + 1`
      let tex = ''
      let err = ''
      if (c.f.trim()) {
        try {
          tex = R.read(c.f, varNow(), g.axes.yl).tex
        } catch (e) {
          err = e.message
        }
      }
      if (!err && c.from != null && c.to != null && c.from >= c.to) err = 'The graph has to begin before it ends.'
      row.querySelector('.gr-tex').innerHTML = tex ? mathHtml(tex) : ''
      const box = row.querySelector('.gr-err')
      if (box.dataset.en !== err) (box.dataset.en = err), (box.textContent = err)
      f.toggleAttribute('aria-invalid', Boolean(err))
    })
  }

  // ---- the panel: points
  function pointsPanel() {
    $('.gr-pts').innerHTML = g.pts.map((p, k) => `<div class="gr-pt" data-k="${k}"><span>(</span><input data-p="0" inputmode="text" autocomplete="off" value="${esc(shown(p[0]))}" aria-label="Horizontal coordinate"><span>;</span><input data-p="1" inputmode="text" autocomplete="off" value="${esc(shown(p[1]))}" aria-label="Vertical coordinate"><span>)</span><input class="gr-name" data-p="2" autocomplete="off" maxlength="12" value="${esc(p[2])}" placeholder="name" aria-label="Name of the point"><button type="button" class="gr-x" data-gr="del-point" aria-label="Remove this point">${ICON.x}</button></div>`).join('')
    $('[data-gr="point"]').hidden = g.pts.length >= MAX_POINTS
    markRow()
    throughPanel()
  }
  const markRow = () => root.querySelectorAll('.gr-pt').forEach((r, k) => r.classList.toggle('on', k === chosen))
  const pointValues = (k) => {
    const row = root.querySelector(`.gr-pt[data-k="${k}"]`)
    if (row) for (const i of [0, 1]) row.querySelector(`[data-p="${i}"]`).value = shown(g.pts[k][i])
  }
  function throughPanel() {
    const ready = g.pts.filter((p) => p[0] != null && p[1] != null).length >= 2
    $('.gr-through').innerHTML = ready
      ? `<span class="gr-l">Through the points</span><div class="gr-seg" role="group" aria-label="Through the points">${[['none', 'Nothing'], ['join', 'Lines'], ['fit', 'Fitted line']].map(([id, name]) => `<button type="button" data-through="${id}" aria-pressed="${g.through === id}">${name}</button>`).join('')}</div>${g.through === 'fit' ? `<label class="gr-check"><input type="checkbox" data-a="slope"${g.slope ? ' checked' : ''}><span>Write its slope</span></label>` : ''}`
      : ''
  }
  function removePoint(k) {
    note()
    g.pts.splice(k, 1)
    chosen = -1
    pointsPanel()
    draw()
  }

  // ---- the panel: axes
  function axesPanel() {
    const a = g.axes
    const row = (name, q, u, lo, hi, s, axis) => `<div class="gr-axis"><h4>${name}</h4>
      <label><span>Quantity</span><input data-a="${q}" maxlength="12" autocomplete="off" value="${esc(a[q])}"></label><label><span>Unit</span><input data-a="${u}" maxlength="12" autocomplete="off" value="${esc(a[u] || '')}" placeholder="none"></label>
      <label><span>From</span><input data-a="${lo}" autocomplete="off" value="${esc(shown(p6(a[lo])))}"></label><label><span>To</span><input data-a="${hi}" autocomplete="off" value="${esc(shown(p6(a[hi])))}"></label><label><span>One square</span><input data-a="${s}" autocomplete="off" value="${esc(shown(a[s]))}" placeholder="${esc(shown(F.gridStep(a[hi] - a[lo])))}" data-axis="${axis}"></label></div>`
    // a field that is being typed in stays as it is
    const now = root.contains(document.activeElement) && document.activeElement.closest('.gr-axes') ? document.activeElement : null
    if (now) {
      for (const [k, v] of [['xmin', p6(a.xmin)], ['xmax', p6(a.xmax)], ['ymin', p6(a.ymin)], ['ymax', p6(a.ymax)], ['sx', a.sx], ['sy', a.sy]]) {
        const f = $(`[data-a="${k}"]`)
        if (f !== now) f.value = shown(v)
        if (k[0] === 's') f.placeholder = shown(k === 'sx' ? F.gridStep(a.xmax - a.xmin) : F.gridStep(a.ymax - a.ymin))
      }
      return
    }
    $('.gr-axes').innerHTML = row('Horizontal', 'xl', 'xu', 'xmin', 'xmax', 'sx', 'x') + row('Vertical', 'yl', 'yu', 'ymin', 'ymax', 'sy', 'y') + `<label class="gr-check"><input type="checkbox" data-a="grid"${a.nogrid ? '' : ' checked'}><span>Show the grid</span></label>`
  }
  function panel() {
    curvesPanel()
    pointsPanel()
    axesPanel()
  }

  root.addEventListener('input', (e) => {
    const el = e.target
    const { c, p, a } = el.dataset
    const k = Number(el.closest('[data-k]')?.dataset.k)
    if (c) {
      note(`c${k}${c}`)
      g.curves[k][c] = c === 'f' ? el.value : numberOf(el.value)
      readings()
    } else if (p) {
      note(`p${k}${p}`)
      g.pts[k][p] = p === '2' ? el.value : numberOf(el.value)
      chosen = k
      markRow()
      throughPanel()
    } else if (a === 'grid' || a === 'slope') {
      note()
      if (a === 'slope') g.slope = el.checked
      else if (el.checked) delete g.axes.nogrid
      else g.axes.nogrid = true
    } else if (a) {
      note(a)
      const ax = g.axes
      if (/^[xy][lu]$/.test(a)) {
        const before = varNow()
        ax[a] = el.value.trim()
        if (a === 'xl' && varNow() !== before) {
          // the functions follow the new letter
          for (const cv of g.curves) cv.f = R.withLetter(cv.f, before, varNow(), ax.yl)
          curvesPanel()
        } else readings()
      } else {
        const v = numberOf(el.value)
        const next = { ...ax, [a]: v }
        if (/^s/.test(a)) {
          const n = v > 0 ? (a === 'sx' ? ax.xmax - ax.xmin : ax.ymax - ax.ymin) / v : 0
          if (n >= 1 && n <= 50) ax[a] = v
          else delete ax[a]
          el.toggleAttribute('aria-invalid', Boolean(el.value.trim()) && !ax[a])
        } else {
          const ok = v != null && next.xmax > next.xmin && next.ymax > next.ymin
          el.toggleAttribute('aria-invalid', !ok)
          if (!ok) return
          cancelAnimationFrame(gliding)
          ax[a] = v
          for (const [s, lo, hi] of [['sx', 'xmin', 'xmax'], ['sy', 'ymin', 'ymax']]) if (ax[s] && ((ax[hi] - ax[lo]) / ax[s] > 50 || (ax[hi] - ax[lo]) / ax[s] < 1)) delete ax[s]
          axesPanel()
        }
      }
    } else return
    say()
    draw()
  })
  root.addEventListener('change', (e) => {
    step = null
    if (e.target.dataset.p && e.target.dataset.p !== '2') makeRoom()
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
    g.curves.push({ f: '', from: null, to: null })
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
      return draw()
    }
    const what = e.target.closest('[data-gr]')?.dataset.gr
    const k = Number(e.target.closest('[data-k]')?.dataset.k)
    if (what === 'cancel') return finish(false)
    if (what === 'done') return finish(true)
    if (what === 'curve') return addCurve()
    if (what === 'point') return addPoint()
    if (what === 'in' || what === 'out') return zoom(what === 'out' ? 1 : -1)
    if (what === 'del-point') return removePoint(k)
    if (what === 'del-curve') {
      note()
      g.curves.splice(k, 1)
      if (!g.curves.length) g.curves.push({ f: '', from: null, to: null })
      curvesPanel()
      draw()
    }
  })
  root.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key === 'Enter') return e.preventDefault(), finish(true)
    if (mod && !e.altKey && e.key.toLowerCase() === 'z') return e.preventDefault(), e.shiftKey ? go(redo, undo) : go(undo, redo)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (e.target.tagName === 'INPUT') return paper.focus()
      return finish(false)
    }
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
      e.preventDefault()
      const { c, p } = e.target.dataset
      const k = Number(e.target.closest('[data-k]')?.dataset.k)
      if (c) return g.curves[k].f.trim() && k === g.curves.length - 1 ? addCurve() : root.querySelectorAll('.gr-f')[k + 1]?.focus()
      if (p === '0') return e.target.closest('.gr-pt').querySelector('[data-p="1"]').focus()
      if (p) {
        makeRoom()
        return k === g.pts.length - 1 ? addPoint() : root.querySelectorAll('.gr-pt [data-p="0"]')[k + 1]?.focus()
      }
    }
    // Tab stays in the dialog (and may go to the task that floats beside it)
    if (e.key === 'Tab') {
      const all = [...root.querySelectorAll('button, input, .gr-paper')].filter((x) => x.offsetParent && !x.disabled)
      const [first, last] = [all[0], all.at(-1)]
      if (e.shiftKey ? e.target === first : e.target === last) e.preventDefault(), (e.shiftKey ? last : first).focus()
    }
  })

  let asked = false
  function finish(save) {
    if (save) {
      const k = [...root.querySelectorAll('.gr-err')].findIndex((x) => x.dataset.en)
      if (k >= 0) {
        root.querySelectorAll('.gr-f')[k].focus()
        return say('One function can’t be read yet: mend it or remove it.', true)
      }
      cancelAnimationFrame(gliding)
      if (target) for (const v of VIEW) g.axes[v] = target[v]
    } else if (undo.length && !asked) {
      asked = true
      return say('This closes the graph without your changes. Press Cancel again to close it.', true)
    }
    const out = save ? figure() : null
    root.classList.add('closing')
    document.documentElement.classList.remove('fig-open')
    setTimeout(() => root.remove(), 160)
    back?.focus?.()
    done(out)
  }

  panel()
  draw()
  say()
  requestAnimationFrame(() => (start ? paper : $('.gr-f')).focus())
}
