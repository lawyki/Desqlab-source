// The Curves tab of the visualizers: a wheel that rolls round a circle with a pen on it, lines that join n to 2n on a
// circle, and r as a function of the angle. The mathematics is in curves.js.
//
// One number says how far the drawing has come (st.t, from 0 to the curve's end), and one clock (tick) moves everything.
//
// createCurves({ host, formulaSrc, toast, colours }) -> { show(), hide(), redraw(), state(), picture(look) }

import * as C from './cplx.js'
import * as V from './curves.js'
import { formulaBox, copyPicture, savePicture, fitCanvas, tag, PAPER } from './vizui.js'
import { mathHtml, richTag, setRich, setMath, drawMath, numTex } from './texmath.js'
import { dressSlider } from './slider.js'
import { NIGHT, pickMenu, SAVE_LOOKS } from './looks.js'

const KEY = 'desq-viz-curves'
const TAU = 2 * Math.PI
const WAYS = [['roll', 'Rolling circle'], ['table', 'Lines in a circle'], ['polar', 'Polar equation']]
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const near = (a, b) => Math.abs(a - b) < 1e-9
const rgba = (hex, a) => {
  const h = hex.replace('#', '')
  const n = parseInt(h.length === 3 ? h.replace(/./g, '$&$&') : h.slice(0, 6), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
const still = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// a number in tenths or twentieths, as a fraction where that says more
const ratioTex = (k) => {
  const [a, b] = V.ratio(k)
  return b === 1 ? String(a) : `\\frac{${a}}{${b}}`
}

export function createCurves({ host, formulaSrc, toast, colours }) {
  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '{}')
    } catch (e) {
      return {}
    }
  })()
  const numOr = (v, lo, hi, d) => (Number.isFinite(v) ? clamp(v, lo, hi) : d)
  const st = {
    way: WAYS.some(([w]) => w === saved.way) ? saved.way : 'roll',
    k: numOr(saved.k, 1, 9, 1),
    d: numOr(saved.d, 0, 2, 1),
    inside: saved.inside === true,
    set: saved.set === true, // the Mandelbrot set behind the curve
    m: numOr(saved.m, 2, 10, 2),
    n: Math.round(numOr(saved.n, 10, 300, 120)),
    touch: saved.touch === true, // the curve the lines touch
    src: typeof saved.src === 'string' ? saved.src : V.POLARS[0].src,
    tree: null,
    t: 0, // how far it is drawn
    over: -1, // the point whose line is lit (Lines in a circle)
    play: null, // { from, t0, ms }
    grow: 0, // the time of the last step while m grows
    shown: false,
    greeted: false,
    raf: 0,
    last: 0,
    view: null, // { cx, cy, r }: glides to where() when the curve changes
    glow: 0, // how much of the set shows, 0 to 1
  }
  if (st.inside) st.k = Math.max(1.5, st.k)
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ way: st.way, k: st.k, d: st.d, inside: st.inside, set: st.set, m: st.m, n: st.n, touch: st.touch, src: st.src }))
    } catch (e) {}
  }
  const slide = (id, text, min, max, step) => `<label class="it-depth sq-slide">${richTag(text, 'span', 'class="it-q"')}<input type="range" data-s="${id}" min="${min}" max="${max}" step="${step}" /><output data-r="${id}"></output></label>`
  host.innerHTML = `<div class="viz-fig cu-fig">
      <canvas class="viz-base cu-pic" tabindex="0" role="img" aria-label="The curve and what draws it. Drag round the picture or use the arrow keys to turn it."></canvas>
      <span class="sq-tag cu-tag" data-r="tag"></span>
    </div>
    <div class="viz-side cu-side">
      <div class="viz-intro"><p class="eyebrow">The cardioid and its relatives</p><h2 data-r="title"></h2><p data-r="note"></p></div>
      <div class="seg it-kind cu-ways" role="radiogroup" aria-label="What draws the curve">${WAYS.map(([w, name]) => `<button type="button" role="radio" data-way="${w}">${name}</button>`).join('')}</div>
      <div class="cu-draw">
        <button type="button" class="btn primary" data-a="draw"><svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path class="go" d="M5 3.2v9.6l7.6-4.8Z" fill="currentColor" stroke="none"/><path class="halt" d="M4.500 3.500h2.500v9h-2.500zM9 3.500h2.500v9H9z" fill="currentColor" stroke="none"/></svg><span>Draw</span></button>
        <input type="range" data-s="t" min="0" max="1" step="0.001" aria-label="How much is drawn" />
      </div>
      <div class="cu-form" data-form="roll">
        <div class="it-tpls" role="group" aria-label="Curves">${V.ROLLS.map((r, i) => `<button type="button" class="viz-chip" data-roll="${i}">${r.name}</button>`).join('')}</div>
        <div class="seg cu-in" role="group" aria-label="The wheel rolls"><button type="button" data-in="0">Outside</button><button type="button" data-in="1">Inside</button></div>
        ${slide('k', '$\\frac{R}{r}$, how many times wider the circle is than the wheel', 1, 9, 0.1)}
        ${slide('d', 'The pen, from the middle of the wheel ($0$) past its rim ($1$)', 0, 2, 0.05)}
        <div class="viz-toggles"><button type="button" class="viz-chip" data-a="set">Show the Mandelbrot set</button></div>
      </div>
      <div class="cu-form" data-form="table">
        <div class="it-tpls" role="group" aria-label="Curves">${V.TABLES.map((m) => `<button type="button" class="viz-chip" data-table="${m}">${mathHtml(`n \\mapsto ${m}n`)}</button>`).join('')}<button type="button" class="viz-chip" data-a="grow">${richTag('Let $m$ grow')}</button></div>
        ${slide('m', '$m$: every point $n$ is joined to $m n$', 2, 10, 0.01)}
        ${slide('n', 'Points on the circle', 10, 300, 1)}
        <div class="viz-toggles"><button type="button" class="viz-chip" data-a="touch">The curve they touch</button></div>
      </div>
      <div class="cu-form" data-form="polar"><div data-slot="formula"></div></div>
      <dl class="viz-read cu-read"></dl>
      <div class="viz-actions">
        <div class="viz-btns"><button type="button" class="btn" data-a="copy">Copy picture</button><button type="button" class="btn" data-a="save">Save as PNG</button></div>
      </div>
    </div>`
  const q = (name) => host.querySelector(`[data-r="${name}"]`)
  const act = (name) => host.querySelector(`[data-a="${name}"]`)
  const pic = host.querySelector('.cu-pic')
  const read = host.querySelector('.cu-read')
  const inp = {}
  for (const el of host.querySelectorAll('[data-s]')) inp[el.dataset.s] = dressSlider(el)

  // ------------------------------------------------ the curve as it is set now
  let cur = null // what curves.js gives
  let pts = null // its points, for drawing
  let steps = 0
  let home = null // the part of the plane a polar curve needs
  const make = () => {
    if (st.way === 'roll') cur = V.rolling(st.k, st.d, st.inside)
    else if (st.way === 'table') cur = V.chords(st.m, st.n)
    else if (st.tree) cur = V.polar(st.tree)
    else return
    // enough points for the smallest arc to look round
    steps = Math.min(9000, Math.round(cur.turns * (st.way === 'roll' ? 60 * (st.k + 4) : 720)))
    pts = V.trace(cur, steps)
    home = null
  }
  const named = () => {
    if (st.way === 'roll') return V.rollingName(st.k, st.d, st.inside)
    if (st.way === 'table') return V.chordsName(st.m)
    return polarOf()?.name || 'Your own curve'
  }
  const polarOf = () => {
    const norm = st.tree && C.toText(st.tree)
    return V.POLARS.find((p) => C.toText(V.polarTree(p.src)) === norm)
  }
  // the set lies behind a curve that is the edge of its body: a whole number of cusps, a wheel outside, the pen on its rim
  const fits = () => st.way === 'roll' && !st.inside && near(st.d, 1) && near(st.k, Math.round(st.k))
  // the part of the plane to show
  function where() {
    if (st.way === 'table') return { cx: 0, cy: 0, r: st.n <= 40 ? 1.2 : 1.1 }
    if (st.way === 'roll') return st.set && fits() ? setView(Math.round(st.k)) : { cx: 0, cy: 0, r: 1.08 * cur.reach }
    if (home) return home
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0
    for (let j = 0; j <= steps; j++) {
      const x = pts[2 * j]
      const y = pts[2 * j + 1]
      if (!(Math.hypot(x, y) <= 1.01 * cur.reach)) continue
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
    return (home = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r: 0.56 * Math.max(x1 - x0, y1 - y0, 0.1) })
  }
  const setView = (k) => {
    const s = V.bodyScale(k)
    return k === 1 ? { cx: -0.63 / s, cy: 0, r: 1.45 / s } : { cx: 0, cy: 0, r: Math.max(1.36 / s, 1.04 * (k + 2)) }
  }

  // ------------------------------------------------ the words and numbers beside it
  function words() {
    host.querySelectorAll('[data-way]').forEach((b) => {
      const on = b.dataset.way === st.way
      b.setAttribute('aria-checked', String(on))
      b.tabIndex = on ? 0 : -1
    })
    host.querySelectorAll('[data-form]').forEach((f) => (f.hidden = f.dataset.form !== st.way))
    host.querySelectorAll('[data-roll]').forEach((b) => {
      const r = V.ROLLS[+b.dataset.roll]
      b.setAttribute('aria-pressed', String(near(r.k, st.k) && near(r.d, st.d) && Boolean(r.inside) === st.inside))
    })
    host.querySelectorAll('[data-table]').forEach((b) => b.setAttribute('aria-pressed', String(near(+b.dataset.table, st.m))))
    host.querySelectorAll('[data-in]').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.in === '1') === st.inside)))
    act('set').setAttribute('aria-pressed', String(st.set && fits()))
    act('touch').setAttribute('aria-pressed', String(st.touch))
    const name = named()
    q('title').textContent = name
    q('tag').textContent = name
    const whole = near(st.m, Math.round(st.m))
    setRich(q('note'), st.way === 'polar' ? polarOf()?.note || 'The pen is at the distance $r$ from the middle, in the direction $θ$. Write any $r$ you like.' : st.way === 'table' ? V.TABLE_NOTES[whole ? (V.TABLE_NOTES[Math.round(st.m)] ? Math.round(st.m) : 'whole') : 'part'] : st.set && fits() ? (near(st.k, 1) ? 'The body of the Mandelbrot set is a cardioid, exactly. Every $c$ inside it gives a sequence $z^2 + c$ that settles on one number.' : `The same set for $z^${st.k > 8.5 ? '{10}' : Math.round(st.k) + 1} + c$: its body has this curve as its edge.`) : V.NOTES[name])
    // the sliders
    inp.k.min = st.inside ? '1.5' : '1'
    for (const id of ['k', 'd', 'm', 'n']) if (document.activeElement !== inp[id] || +inp[id].value !== st[id]) inp[id].value = String(st[id])
    setMath(q('k'), ratioTex(st.k))
    setMath(q('d'), numTex(st.d))
    setMath(q('m'), C.fmtNum(st.m, 2))
    setMath(q('n'), String(st.n))
    rows()
  }
  let shape = ''
  // the readout: [label, name, wide]; a label with $ is a formula. Its rows are made again only when they are others
  function rows() {
    const list = st.way === 'roll' ? [['$x =$', 'x', 1], ['$y =$', 'y', 1], ...(cur.cusps ? [['cusps', 'cusps']] : []), ['turns to close', 'turns'], ['length', 'length'], ...(cur.area == null || cur.area === 0 ? [] : [['area', 'area']])] : st.way === 'table' ? [['line', 'line', 1], ...(near(st.m, Math.round(st.m)) ? [['cusps', 'cusps']] : [])] : [['$θ =$', 'th'], ['$r =$', 'rad'], ...(cur?.closed ? [['turns to close', 'turns']] : [])]
    const now = list.map((l) => l[1]).join()
    if (now !== shape) {
      shape = now
      read.innerHTML = list.map(([label, id, wide]) => `${richTag(label, 'dt', label[0] === '$' ? '' : 'class="plain"')}<dd${wide ? ' class="wide"' : ''} data-v="${id}"></dd>`).join('')
    }
    if (!cur) return
    const put = (id, tex) => {
      const el = read.querySelector(`[data-v="${id}"]`)
      if (el) setMath(el, tex)
    }
    put('cusps', String(cur.cusps))
    put('turns', numTex(cur.turns))
    if (st.way === 'roll') {
      const e = V.rollingTex(st.k, st.d, st.inside)
      put('x', e.x)
      put('y', e.y)
      put('length', near(cur.length, Math.round(cur.length * 20) / 20) ? numTex(cur.length) : '≈ ' + C.fmtNum(cur.length, 2))
      if (cur.area) put('area', `${near(cur.area, 1) ? '' : cur.area}\\pi`)
    }
    moving()
  }
  // the numbers that change while it is drawn
  function moving() {
    const put = (id, tex) => {
      const el = read.querySelector(`[data-v="${id}"]`)
      if (el) setMath(el, tex)
    }
    if (st.way === 'table') {
      const j = lit()
      const to = cur.to(j)
      const v = st.m * j
      const round = v - to
      const f = (x) => C.fmtNum(x, 2)
      put('line', `${j} \\mapsto ${f(st.m)} \\cdot ${j}${round > 1e-6 ? ` - ${f(round)}` : ''} = ${f(to)}`)
    } else if (st.way === 'polar' && cur) {
      const t = st.t
      const r = cur.r(t)
      put('th', `${C.fmtNum((t * 180) / Math.PI, 0)}°`)
      put('rad', Number.isFinite(r) ? C.fmtNum(r, 3) : '—')
    }
  }
  // the line that is read: the one under the pointer, or the last one drawn
  const lit = () => (st.over >= 0 ? st.over : Math.min(st.n - 1, Math.max(0, Math.ceil((st.t / TAU) * st.n) - 1)))

  // something about the curve changed: it stands complete, unless it is to be drawn from the start
  function changed({ draw: again = false } = {}) {
    const part = cur ? st.t / cur.end : 1
    make()
    if (!cur) return
    st.t = part * cur.end
    st.over = -1
    keep()
    words()
    if (again) play()
    else soon()
  }
  function play() {
    if (!cur) return
    st.grow = 0
    if (still()) {
      st.t = cur.end
      st.play = null
      return soon()
    }
    const from = st.t >= cur.end - 1e-6 ? 0 : st.t
    const whole = st.way === 'table' ? 5200 : Math.min(14000, 3600 + 1400 * Math.max(0, cur.turns - 1))
    st.play = { from, t0: 0, ms: whole * (1 - from / cur.end) }
    st.t = from
    soon()
  }
  const halt = () => {
    st.play = null
    st.grow = 0
  }

  // ------------------------------------------------ the clock
  function soon() {
    if (!st.raf && st.shown) st.raf = requestAnimationFrame(tick)
  }
  function tick(now) {
    st.raf = 0
    if (!st.shown || !cur) return
    const dt = st.last ? Math.min(60, now - st.last) : 16
    let more = false
    if (st.play) {
      st.play.t0 ||= now
      const u = clamp((now - st.play.t0) / st.play.ms, 0, 1)
      // it sets off and comes to rest softly
      const e = u - Math.sin(TAU * u) / (TAU * 1.6)
      st.t = st.play.from + (cur.end - st.play.from) * (u < 1 ? e : 1)
      if (u < 1) more = true
      else st.play = null
    }
    if (st.grow) {
      st.m = Math.min(10, st.m + dt * 0.00028)
      cur = V.chords(st.m, st.n)
      pts = V.trace(cur, steps)
      words()
      if (st.m >= 10) st.grow = 0
      else more = true
    }
    // the view and the set behind glide to where they belong
    const to = where()
    if (!st.view || still()) st.view = to
    else {
      const a = 1 - Math.exp(-dt / 90)
      const v = st.view
      const far = Math.abs(Math.log(to.r / v.r)) + Math.hypot(to.cx - v.cx, to.cy - v.cy) / to.r
      st.view = far < 0.002 ? to : { cx: v.cx + (to.cx - v.cx) * a, cy: v.cy + (to.cy - v.cy) * a, r: v.r * (to.r / v.r) ** a }
      if (far >= 0.002) more = true
    }
    const want = st.set && fits() ? 1 : 0
    if (want) ready(Math.round(st.k))
    const up = want && !back.done ? 0 : want
    if (st.glow !== up) {
      st.glow = still() ? up : up > st.glow ? Math.min(1, st.glow + dt / 420) : Math.max(0, st.glow - dt / 200)
      more = true
    }
    if (want && !back.done) more = true
    draw()
    st.last = more ? now : 0
    if (more) soon()
  }

  // ------------------------------------------------ the set behind the curve, counted a few rows at a time
  const back = { k: 0, cv: null, y: 0, done: false, a: null }
  const SIDE = 640
  function ready(k) {
    if (back.k !== k) {
      Object.assign(back, { k, y: 0, done: false, a: new Uint8ClampedArray(SIDE * SIDE), cv: null, key: '' })
      st.glow = 0
    }
    if (back.done) return
    const v = setView(k)
    const s = V.bodyScale(k)
    const t0 = performance.now()
    while (back.y < SIDE && performance.now() - t0 < 9) {
      const y = v.cy + v.r - ((back.y + 0.5) * 2 * v.r) / SIDE
      for (let i = 0; i < SIDE; i++) {
        const n = V.escape(k + 1, (v.cx - v.r + ((i + 0.5) * 2 * v.r) / SIDE) * s, y * s)
        back.a[back.y * SIDE + i] = n >= 70 ? 255 : Math.min(200, Math.max(0, n - 2) * 9)
      }
      back.y++
    }
    back.done = back.y >= SIDE
  }
  // the counted set in a colour
  function setIn(col) {
    const key = col.first
    if (back.key === key) return back.cv
    const n = parseInt(col.first.replace('#', '').slice(0, 6), 16)
    const img = new ImageData(SIDE, SIDE)
    for (let j = 0, p = 0; j < back.a.length; j++, p += 4) {
      img.data[p] = n >> 16
      img.data[p + 1] = (n >> 8) & 255
      img.data[p + 2] = n & 255
      img.data[p + 3] = back.a[j]
    }
    back.cv = document.createElement('canvas')
    back.cv.width = back.cv.height = SIDE
    back.cv.getContext('2d').putImageData(img, 0, 0)
    back.key = key
    return back.cv
  }

  // ------------------------------------------------ drawing
  // the whole picture in a W × W box; k: pixels per CSS pixel
  function paint(ctx, W, k, col, view) {
    const s = W / (2 * view.r)
    const X = (x) => (x - view.cx + view.r) * s
    const Y = (y) => (view.cy + view.r - y) * s
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    if (st.glow > 0 && back.done) {
      const v = setView(back.k)
      ctx.globalAlpha = st.glow * (col.dark ? 0.42 : 0.24)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(setIn(col), X(v.cx - v.r), Y(v.cy + v.r), 2 * v.r * s, 2 * v.r * s)
      ctx.globalAlpha = 1
    }
    if (st.way === 'roll') rollPic(ctx, X, Y, s, k, col)
    else if (st.way === 'table') tablePic(ctx, X, Y, s, k, col)
    else polarPic(ctx, X, Y, s, k, col, W)
    ctx.restore()
  }
  const dot = (ctx, x, y, r) => {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, TAU)
    ctx.fill()
  }
  // the curve: as a line up to t, and after that as dots
  function curve(ctx, X, Y, k, colour, t, width = cur.turns > 4 ? 1.8 : 3) {
    const upTo = (t / cur.end) * steps
    ctx.strokeStyle = ctx.fillStyle = colour
    ctx.lineWidth = width * k
    ctx.beginPath()
    let pen = false
    const put = (x, y) => {
      if (Number.isNaN(x) || Number.isNaN(y)) return (pen = false)
      if (pen) ctx.lineTo(X(x), Y(y))
      else ctx.moveTo(X(x), Y(y))
      pen = true
    }
    for (let j = 0; j <= upTo; j++) put(pts[2 * j], pts[2 * j + 1])
    if (upTo < steps) put(...cur.at(t))
    ctx.stroke()
    if (upTo >= steps) return
    ctx.globalAlpha = 0.45
    ctx.beginPath()
    let left = 0
    for (let j = 1; j <= steps; j++) {
      const x = X(pts[2 * j])
      const y = Y(pts[2 * j + 1])
      const d = Math.hypot(x - X(pts[2 * j - 2]), y - Y(pts[2 * j - 1]))
      if (Number.isNaN(d)) continue
      left -= d
      if (left > 0) continue
      left = 8 * k
      if (j < upTo) continue
      ctx.moveTo(x + 1.1 * k, y)
      ctx.arc(x, y, 1.1 * k, 0, TAU)
    }
    ctx.fill()
    ctx.globalAlpha = 1
  }
  function rollPic(ctx, X, Y, s, k, col) {
    // Both rims carry dots at the same distance along the rim, ten on the wheel. They meet one by one: nothing slips.
    const rim = (cx, cy, r, from, n, colour) => {
      ctx.strokeStyle = rgba(colour, 0.5)
      ctx.lineWidth = 1.25 * k
      ctx.beginPath()
      ctx.arc(X(cx), Y(cy), r * s, 0, TAU)
      ctx.stroke()
      ctx.fillStyle = colour
      for (let j = 0; j < n; j++) dot(ctx, X(cx + r * Math.cos(from + (TAU * j) / n)), Y(cy + r * Math.sin(from + (TAU * j) / n)), clamp(0.055 * s, 1.2 * k, 2.4 * k))
    }
    ctx.fillStyle = rgba(col.ink, col.dark ? 0.06 : 0.035)
    dot(ctx, X(0), Y(0), st.k * s)
    rim(0, 0, st.k, 0, Math.round(10 * st.k), col.muted)
    const [cx, cy] = cur.centre(st.t)
    const a = cur.pen(st.t)
    ctx.fillStyle = rgba(col.second, col.dark ? 0.16 : 0.13)
    dot(ctx, X(cx), Y(cy), s)
    curve(ctx, X, Y, k, col.first, st.t)
    rim(cx, cy, 1, a, 10, col.second)
    // the arm from the middle of the wheel to the pen
    const [px, py] = cur.at(st.t)
    ctx.strokeStyle = col.second
    ctx.lineWidth = 2 * k
    ctx.beginPath()
    ctx.moveTo(X(cx), Y(cy))
    ctx.lineTo(X(px), Y(py))
    ctx.stroke()
    ctx.fillStyle = col.second
    dot(ctx, X(cx), Y(cy), 2.4 * k)
    pen(ctx, X(px), Y(py), k, col)
  }
  function pen(ctx, x, y, k, col) {
    ctx.fillStyle = col.panel
    dot(ctx, x, y, 7 * k)
    ctx.fillStyle = col.first
    dot(ctx, x, y, 5 * k)
  }
  function tablePic(ctx, X, Y, s, k, col) {
    const count = Math.min(st.n, Math.ceil((st.t / TAU) * st.n - 1e-9))
    ctx.strokeStyle = rgba(col.muted, 0.6)
    ctx.lineWidth = 1.25 * k
    ctx.beginPath()
    ctx.arc(X(0), Y(0), s, 0, TAU)
    ctx.stroke()
    // the more lines, the thinner: together they are about as dark
    ctx.strokeStyle = rgba(col.first, clamp(0.3 + 14 / st.n, 0.34, 0.8))
    ctx.lineWidth = clamp(0.8 + 14 / st.n, 0.85, 1.6) * k
    ctx.beginPath()
    for (let j = 0; j < count; j++) {
      const [a, b] = cur.line(j)
      ctx.moveTo(X(a[0]), Y(a[1]))
      ctx.lineTo(X(b[0]), Y(b[1]))
    }
    ctx.stroke()
    ctx.fillStyle = col.muted
    for (let j = 0; j < st.n; j++) {
      const [x, y] = cur.point(j)
      dot(ctx, X(x), Y(y), (st.n > 160 ? 1.1 : 2) * k)
      if (st.n <= 40) drawMath(ctx, String(j), X(1.09 * x), Y(1.09 * y), { size: 13 * k, align: 'center', base: 'middle' })
    }
    if (st.touch) curve(ctx, X, Y, k, col.second, st.t, 2.5)
    // the line that is read
    if (st.over >= 0 || st.t < TAU) {
      const [a, b] = cur.line(lit())
      ctx.strokeStyle = ctx.fillStyle = col.second
      ctx.lineWidth = 2.5 * k
      ctx.beginPath()
      ctx.moveTo(X(a[0]), Y(a[1]))
      ctx.lineTo(X(b[0]), Y(b[1]))
      ctx.stroke()
      dot(ctx, X(a[0]), Y(a[1]), 5 * k)
      dot(ctx, X(b[0]), Y(b[1]), 3.5 * k)
    }
  }
  function polarPic(ctx, X, Y, s, k, col, W) {
    // rings and rays about the middle
    const step = C.tickStep(cur.reach)
    const out = Math.hypot(W, W) / s
    ctx.strokeStyle = rgba(col.ink, col.dark ? 0.16 : 0.1)
    ctx.lineWidth = 1 * k
    ctx.beginPath()
    for (let r = step; r < out && r < 40 * step; r += step) {
      ctx.moveTo(X(r), Y(0))
      ctx.arc(X(0), Y(0), r * s, 0, TAU)
    }
    for (let j = 0; j < 12; j++) {
      ctx.moveTo(X(0), Y(0))
      ctx.lineTo(X(out * Math.cos((j * TAU) / 12)), Y(out * Math.sin((j * TAU) / 12)))
    }
    ctx.stroke()
    ctx.fillStyle = col.muted
    // the distances, on the side with more room
    const side = W - X(0) >= X(0) ? 1 : -1
    for (let r = step; r < 1.2 * cur.reach; r += step) drawMath(ctx, step >= 0.5 ? numTex(r) : C.fmtNum(r, 2), X(side * r) + 4 * k, Y(0) + 4 * k, { size: 12.5 * k, base: 'top' })
    curve(ctx, X, Y, k, col.first, st.t)
    const r = cur.r(st.t)
    if (Number.isNaN(r)) return
    const [px, py] = cur.at(st.t)
    // The angle's own direction, and the pen on it. Below 0 it is on the other side: the direction stays, as dots
    ctx.strokeStyle = col.second
    ctx.lineWidth = 2 * k
    if (r < 0) {
      ctx.setLineDash([1 * k, 6 * k])
      ctx.beginPath()
      ctx.moveTo(X(0), Y(0))
      ctx.lineTo(X(-px), Y(-py))
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.beginPath()
    ctx.moveTo(X(0), Y(0))
    ctx.lineTo(X(px), Y(py))
    ctx.stroke()
    ctx.fillStyle = col.second
    dot(ctx, X(0), Y(0), 3 * k)
    pen(ctx, X(px), Y(py), k, col)
  }
  function draw() {
    const f = fitCanvas(pic, 2.4e6, 1)
    if (!f || !cur) return
    const ctx = pic.getContext('2d')
    ctx.clearRect(0, 0, f.w, f.h)
    paint(ctx, Math.min(f.w, f.h), f.k, colours(), st.view)
    inp.t.value = String(st.t / cur.end)
    act('draw').classList.toggle('on', Boolean(st.play))
    act('draw').querySelector('span').textContent = st.play ? 'Stop' : 'Draw'
    act('grow').setAttribute('aria-pressed', String(Boolean(st.grow)))
    moving()
    host.dataset.cuDrawn = String(+(host.dataset.cuDrawn || 0) + 1)
  }

  // ------------------------------------------------ the form
  const box = formulaBox({
    id: 'viz-cu-formula',
    formulaSrc,
    prefix: 'r =',
    label: 'r, a formula in the angle θ',
    read: V.polarTree,
    names: { z: 'θ', tex: '\\theta' },
    examples: V.POLARS.map(({ src }) => ({ src })),
    keys: [
      ['\\theta', '\\theta ', 7],
      ['\\sin', '\\sin ', 5],
      ['\\cos', '\\cos ', 5],
      ['e^{x}', 'e^{}', 3],
      ['\\pi', '\\pi ', 4],
    ],
    onChange: (fn, tree, src, extra) => {
      st.tree = tree
      st.src = src
      if (st.way === 'polar') changed({ draw: Boolean(extra?.example) })
    },
  })
  host.querySelector('[data-slot="formula"]').replaceWith(box.el)

  function setWay(way) {
    if (st.way === way) return
    halt()
    st.way = way
    cur = null
    st.view = null
    st.t = 0
    make()
    changed({ draw: true })
  }
  const ways = host.querySelector('.cu-ways')
  ways.addEventListener('click', (e) => {
    const b = e.target.closest('[data-way]')
    if (b) setWay(b.dataset.way)
  })
  ways.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    setWay(WAYS[(WAYS.findIndex(([w]) => w === st.way) + step + WAYS.length) % WAYS.length][0])
    ways.querySelector('[aria-checked="true"]').focus()
  })
  const whole = () => {
    halt()
    if (cur) st.t = cur.end
  }
  inp.t.addEventListener('input', () => {
    if (!cur) return
    halt()
    st.t = +inp.t.value * cur.end
    soon()
  })
  for (const id of ['k', 'd', 'm', 'n'])
    inp[id].addEventListener('input', () => {
      whole()
      st[id] = Math.round(+inp[id].value * 1000) / 1000
      // a whole m is easy to stop at
      if (id === 'm' && Math.abs(st.m - Math.round(st.m)) < 0.03) st.m = Math.round(st.m)
      changed()
    })
  host.querySelector('.cu-side').addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const { roll, table, a } = b.dataset
    if (roll != null) {
      const r = V.ROLLS[+roll]
      whole()
      Object.assign(st, { k: r.k, d: r.d, inside: Boolean(r.inside) })
      changed({ draw: true })
    } else if (table != null) {
      whole()
      st.m = +table
      changed({ draw: true })
    } else if (b.dataset.in != null) {
      whole()
      st.inside = b.dataset.in === '1'
      if (st.inside) st.k = Math.max(1.5, st.k)
      changed()
    } else if (a === 'draw') {
      if (st.play) {
        halt()
        soon()
      } else play()
    } else if (a === 'grow') {
      const on = !st.grow
      whole()
      if (on) {
        if (st.m >= 10) st.m = 2
        st.grow = 1
      }
      changed()
    } else if (a === 'touch') {
      st.touch = !st.touch
      changed()
    } else if (a === 'set') {
      st.set = !(st.set && fits())
      if (st.set && !fits()) {
        whole()
        Object.assign(st, { k: Math.round(st.k), d: 1, inside: false })
      }
      changed()
    } else if (a === 'copy' && cur) copyPicture(picture(), toast)
    else if (a === 'save' && cur) pickMenu(b, SAVE_LOOKS.slice(0, 2), (look) => savePicture(picture(look), `desq-${named().normalize('NFD').replace(/[^a-zA-Z ]/g, '').toLowerCase().replace(/ /g, '-')}${look === 'paper' ? '' : '-' + look}.png`))
  })

  // ------------------------------------------------ the picture under the hand: a drag round the middle turns it
  const angle = (e) => {
    const b = pic.getBoundingClientRect()
    const v = st.view
    const x = v.cx - v.r + ((e.clientX - b.left) / b.width) * 2 * v.r
    const y = v.cy + v.r - ((e.clientY - b.top) / b.height) * 2 * v.r
    return { a: Math.atan2(y, x), r: Math.hypot(x, y) }
  }
  const turn = (by) => {
    halt()
    // a finished curve that is turned on begins again
    if (by > 0 && st.t >= cur.end - 1e-9) st.t = 0
    st.t = clamp(st.t + by, 0, cur.end)
    soon()
  }
  let held = null
  pic.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || !e.isPrimary || !cur || !st.view) return
    held = { id: e.pointerId, a: angle(e).a }
    st.over = -1
    pic.classList.add('grabbing')
    try {
      pic.setPointerCapture(e.pointerId)
    } catch (err) {}
  })
  pic.addEventListener('pointermove', (e) => {
    if (!cur || !st.view) return
    const p = angle(e)
    if (held) {
      if (e.pointerId !== held.id) return
      const by = Math.atan2(Math.sin(p.a - held.a), Math.cos(p.a - held.a))
      held.a = p.a
      if (by) turn(by)
      return
    }
    // Lines in a circle: the pointer near the circle lights the line of the nearest point
    if (st.way !== 'table' || e.pointerType === 'touch' || st.play || st.grow) return
    const j = p.r > 0.8 && p.r < 1.25 ? ((Math.round(((p.a + Math.PI) / TAU) * st.n) % st.n) + st.n) % st.n : -1
    if (j !== st.over) {
      st.over = j
      soon()
    }
  })
  const drop = (e) => {
    if (e.pointerId !== held?.id) return
    held = null
    pic.classList.remove('grabbing')
  }
  pic.addEventListener('pointerup', drop)
  pic.addEventListener('pointercancel', drop)
  pic.addEventListener('lostpointercapture', drop)
  pic.addEventListener('pointerleave', () => {
    if (st.over < 0) return
    st.over = -1
    soon()
  })
  pic.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || !cur) return
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (by) turn((by * Math.PI) / (e.shiftKey ? 6 : 60))
    else if (e.key === 'Home' || e.key === 'End') {
      halt()
      st.t = e.key === 'Home' ? 0 : cur.end
      soon()
    } else if (e.key === ' ') act('draw').click()
    else return
    e.preventDefault()
  })

  // what the picture shows, as a formula for its corner
  const formula = () => {
    if (st.way === 'table') return `n \\mapsto ${C.fmtNum(st.m, 2)}n`
    if (st.way === 'polar') return `r = ${C.named({ z: '\\theta' }, () => C.toTex(st.tree))}`
    return `x = ${V.rollingTex(st.k, st.d, st.inside).x}`
  }
  function picture(look = 'paper') {
    const col = look === 'night' ? NIGHT : PAPER
    const W = 1200
    const cv = document.createElement('canvas')
    cv.width = cv.height = W
    const ctx = cv.getContext('2d')
    ctx.fillStyle = col.panel
    ctx.fillRect(0, 0, W, W)
    paint(ctx, W, 1.7, col, where())
    tag(ctx, formula(), 20, 20, 1.7, col)
    return cv
  }

  box.set(st.src)
  if (!st.tree) box.set(V.POLARS[0].src)
  make()
  st.t = cur.end
  words()
  return {
    show() {
      st.shown = true
      // the first time it is seen it draws itself
      if (!st.greeted) {
        st.greeted = true
        st.t = 0
        play()
      } else soon()
    },
    hide() {
      st.shown = false
      if (st.play && cur) st.t = cur.end
      halt()
      cancelAnimationFrame(st.raf)
      st.raf = 0
      st.last = 0
    },
    redraw: soon,
    state: () => ({ way: st.way, k: st.k, d: st.d, inside: st.inside, set: st.set && fits(), m: st.m, n: st.n, src: st.src, at: cur ? st.t / cur.end : 0, name: named(), says: `${named()}\n${st.way === 'roll' ? `A pen on a wheel that rolls ${st.inside ? 'inside' : 'round'} a circle ${st.k} times as wide, ${st.d} of its radius from its middle` : st.way === 'table' ? `${st.n} points on a circle, each n joined to ${st.m}n` : `r = ${st.src}`}` }),
    picture,
  }
}
