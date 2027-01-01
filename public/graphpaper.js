// The paper of the graph builder (public/graphui.js): a canvas that draws the same graph as public/figure.js does for
// the answer, but over the whole window and at every step of an animation. The part that goes into the answer is the
// frame: the paper that the floating panels leave free. The view is the axes' own xmin … ymax, laid on that frame.
//
// Everything that moves runs on one clock (tween, Paper.frame), so a page at rest draws nothing.

import * as F from './figure.js'
import { trace } from './realfn.js'
import { endsOf } from './cases.js'
import { outline } from './planecurve.js'
import { heldIn, labelOf } from './fitlabel.js'
import { readable } from './minitex.js'
import { drawMath, measureMath, texReady } from './texmath.js'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still')

// ---------------------------------------------------------------- the clock
const views = new Set()
const tweens = new Set()
let raf = 0
let last = 0
export const wake = () => {
  if (!raf) raf = requestAnimationFrame(tick)
}
function tick(now) {
  raf = 0
  const dt = clamp(now - last, 1, 50)
  last = now
  for (const w of tweens) {
    const k = clamp((now - w.t0) / w.dur, 0, 1)
    w.step(w.ease(k), k)
    if (k >= 1) {
      tweens.delete(w)
      w.done?.()
    }
  }
  let more = tweens.size > 0
  for (const v of views) more = v.frame(dt) || more
  if (more) wake()
}
export const out = (k) => 1 - (1 - k) ** 3
export const inOut = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)
// step(eased 0..1, plain 0..1) on every frame for dur milliseconds; the tween can be taken back with stop
export function tween(dur, step, { ease = inOut, done, wait = 0 } = {}) {
  const w = { t0: performance.now() + wait, dur, step, ease, done }
  if (still()) {
    step(1, 1)
    done?.()
  } else tweens.add(w)
  wake()
  return w
}
export const stop = (w) => tweens.delete(w)
export const watch = (v) => views.add(v)
export function leave(v) {
  views.delete(v)
  if (!views.size) tweens.clear()
}

// ---------------------------------------------------------------- colours, resolved for the theme in use
const NIGHT = ['#7fb0ff', '#f789b1', '#6dd18f', '#b79bf5', '#ffa26b', '#5fd0d8']
export function inkOf(el) {
  const s = getComputedStyle(el)
  const get = (n) => s.getPropertyValue(n).trim()
  const dark = document.documentElement.dataset.theme === 'dark'
  return { paper: get('--gr-white'), g1: get('--gr-g1'), g2: get('--gr-g2'), axis: get('--gr-axis'), muted: get('--gr-num'), ink: get('--gr-ink'), lead: get('--gr-lead'), dark, curves: dark ? NIGHT : F.CURVE_COLORS }
}

const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'
// a quantity with a unit behind it: { w, draw(x, y) }, y the baseline
export function measured(g, tex, unit, size) {
  const w = measureMath(g, tex, size).w
  const font = `${Math.round(size * 0.78)}px ${FONT}`
  g.font = font
  const u = unit ? g.measureText(unit).width + size * 0.28 : 0
  return {
    w: w + u,
    draw(x, y) {
      drawMath(g, tex, x, y, { size })
      g.font = font
      if (unit) g.fillText(unit, x + w + size * 0.28, y)
    },
  }
}

export class Paper {
  // inset(): the room the panels take, [top, right, bottom, left] in pixels; axes(): its axes; scene(): what to draw, put
  // together once for a drawing (it is a lot of work, and every point of a curve asks for the axes); after(): when drawn
  constructor(host, { inset, axes, scene, after }) {
    Object.assign(this, { host, inset, axes, scene, after })
    this.cv = host.insertBefore(document.createElement('canvas'), host.firstChild)
    this.g = this.cv.getContext('2d')
    this.ink = inkOf(host)
    this.old = null // the squares of the scale before, while they fade
    this.chop = [] // how far each axis is chopped into pieces (apart)
    this.mix = 1
    this.planes = new WeakMap() // what is seen of each equation and way of a point
    this.ro = new ResizeObserver(() => this.touch())
    this.ro.observe(host)
    this.mo = new MutationObserver(() => ((this.ink = inkOf(host)), this.touch()))
    this.mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    texReady(() => this.touch())
    watch(this)
    this.measure()
  }
  close() {
    leave(this)
    this.ro.disconnect()
    this.mo.disconnect()
  }
  touch() {
    this.dirty = true
    wake()
  }
  measure() {
    const d = Math.min(2, devicePixelRatio || 1)
    const [W, H] = [this.host.clientWidth, this.host.clientHeight]
    if (W !== this.W || H !== this.H || d !== this.d) {
      Object.assign(this, { W, H, d })
      this.cv.width = Math.round(W * d)
      this.cv.height = Math.round(H * d)
    }
    const [t, r, b, l] = this.inset(W, H)
    this.box = { l, r: Math.max(l + 60, W - r), t, b: Math.max(t + 60, H - b) }
  }
  X = (v) => this.box.l + ((v - this.a.xmin) / (this.a.xmax - this.a.xmin)) * (this.box.r - this.box.l)
  Y = (v) => this.box.b - ((v - this.a.ymin) / (this.a.ymax - this.a.ymin)) * (this.box.b - this.box.t)
  x = (p) => this.a.xmin + ((p - this.box.l) / (this.box.r - this.box.l)) * (this.a.xmax - this.a.xmin)
  y = (p) => this.a.ymin + ((this.box.b - p) / (this.box.b - this.box.t)) * (this.a.ymax - this.a.ymin)
  get a() {
    return this.axes()
  }
  frame(dt) {
    const more = this.scene().move?.(dt)
    if (this.dirty) {
      this.dirty = false
      this.measure()
      if (this.W && this.H) {
        this.paint()
        this.after?.()
      }
    }
    return more
  }
  // the place of the axes on the screen: at the edge of the frame when zero is outside it, as in the answer
  get cross() {
    return [clamp(this.X(0), this.box.l, this.box.r), clamp(this.Y(0), this.box.t, this.box.b)]
  }
  // the gaps open and close softly as zero goes out of sight and comes back
  apart(i, away, line) {
    const c = (this.chop[i] ||= { on: away, k: away ? 1 : 0 })
    if (c.on !== away) {
      const from = c.k
      c.on = away
      if (c.run) stop(c.run)
      c.run = tween(200, (k) => ((c.k = from + (away - from) * k), this.touch()))
    }
    this.g.setLineDash(c.k > 0.02 ? [24 - 11 * c.k, 11 * c.k] : [])
    line()
    this.g.setLineDash([])
  }
  squares(sx, sy, alpha) {
    const { g, W, H, X, Y, ink } = this
    const [x0, x1, y0, y1] = [this.x(0), this.x(W), this.y(H), this.y(0)]
    const lines = (stepX, stepY, color, skipX = 0, skipY = 0) => {
      g.strokeStyle = color
      g.beginPath()
      for (let k = Math.ceil(x0 / stepX), n = 0; k * stepX <= x1 && n < 600; k++, n++) {
        if (skipX && k % skipX === 0) continue
        const p = Math.round(X(k * stepX)) + 0.5
        g.moveTo(p, 0)
        g.lineTo(p, H)
      }
      for (let k = Math.ceil(y0 / stepY), n = 0; k * stepY <= y1 && n < 600; k++, n++) {
        if (skipY && k % skipY === 0) continue
        const p = Math.round(Y(k * stepY)) + 0.5
        g.moveTo(0, p)
        g.lineTo(W, p)
      }
      g.stroke()
    }
    g.lineWidth = 1
    g.globalAlpha = alpha
    if (!this.a.nogrid) {
      const [mx, my] = [F.minorOf(this.a, 'x', sx), F.minorOf(this.a, 'y', sy)]
      const [cw, ch] = [Math.abs(X(sx) - X(0)) / mx, Math.abs(Y(sy) - Y(0)) / my]
      if (cw >= 5 && ch >= 5) lines(sx / mx, sy / my, ink.g1, mx, my)
      lines(sx, sy, ink.g2)
    }
    g.globalAlpha = 1
  }
  numbers(sx, sy, alpha) {
    const { g, W, H, X, Y, ink, box } = this
    const [ax, ay] = this.cross
    const every = (n) => (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10 * Math.ceil(n / 10))
    const [x0, x1, y0, y1] = [this.x(0), this.x(W), this.y(H), this.y(0)]
    // (a number that would touch one that stands already is left out, as in the picture)
    const put = F.roomFor(6)
    const write = (text, x, y, align) => {
      const w = measureMath(g, text, 14).w
      const left = align === 'end' ? x - w : x - w / 2
      if (!put(left, y - 7, left + w, y + 7)) return
      g.globalAlpha = 0.82 * alpha
      g.fillStyle = ink.paper
      g.fillRect(left - 2, y - 8, w + 4, 16)
      g.globalAlpha = alpha
      g.fillStyle = ink.muted
      drawMath(g, text, left, y, { size: 14, base: 'middle' })
    }
    const said = (axis, v) => F.tickOn(this.a, axis, v)
    const wide = Math.max(measureMath(g, said('x', Math.round(x0 / sx) * sx), 14).w * 0.6, measureMath(g, said('x', Math.round(x1 / sx) * sx), 14).w, 14) + 16
    const [ex, ey] = [every(wide / Math.abs(X(sx) - X(0))), every(22 / Math.abs(Y(sy) - Y(0)))]
    const zero = Math.abs(ax - X(0)) < 1 && Math.abs(ay - Y(0)) < 1
    if (zero) write('0', ax - 8, ay + 15, 'end')
    for (let k = Math.ceil(x0 / sx), n = 0; k * sx <= x1 && n < 400; k++, n++) {
      const p = X(k * sx)
      if (k % ex || (zero && !k) || p < Math.max(12, box.l - 60) || p > W - 26) continue
      const text = said('x', k * sx)
      // (beside the other axis, never across it)
      if (Math.abs(p - ax) < measureMath(g, text, 14).w / 2 + 3) write(text, ax - 8, ay + 15, 'end')
      else write(text, p, ay + 15, 'middle')
    }
    for (let k = Math.ceil(y0 / sy), n = 0; k * sy <= y1 && n < 400; k++, n++) {
      const p = Y(k * sy)
      if (k % ey || (zero && !k) || p < box.t - 14 || p > box.b + 20) continue
      const off = Math.abs(p - ay)
      if (off > 1.5 && off < 10) continue
      write(said('y', k * sy), ax - 8, off < 10 ? ay - 11 : p, 'end')
    }
    g.globalAlpha = 1
  }
  line(x1, y1, x2, y2) {
    this.g.beginPath()
    this.g.moveTo(x1, y1)
    this.g.lineTo(x2, y2)
    this.g.stroke()
  }
  dot(x, y, r, fill, ring = '', width = 2) {
    const { g } = this
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    if (fill) (g.fillStyle = fill), g.fill()
    if (ring) (g.strokeStyle = ring), (g.lineWidth = width), g.stroke()
  }
  paint() {
    const { g, W, H, X, Y, ink } = this
    const s = this.scene()
    const a = s.axes
    g.setTransform(this.d, 0, 0, this.d, 0, 0)
    g.globalAlpha = 1
    g.fillStyle = ink.paper
    g.fillRect(0, 0, W, H)
    g.lineJoin = g.lineCap = 'round'
    // another scale takes over softly: its squares and numbers come in over the old ones as these go
    const now = [F.stepOf(a, 'x'), F.stepOf(a, 'y')]
    if (this.now && (now[0] !== this.now[0] || now[1] !== this.now[1])) {
      this.old = this.now
      this.mix = 0
      if (this.fade) stop(this.fade)
      this.fade = tween(220, (k) => ((this.mix = k), this.touch()), { done: () => (this.old = null) })
    }
    this.now = now
    if (this.old) this.squares(...this.old, 1 - this.mix)
    this.squares(...now, this.mix)
    if (s.pics) this.pictures(s.pics, now)
    const [ax, ay] = this.cross
    g.strokeStyle = g.fillStyle = ink.axis
    g.lineWidth = 1.5
    // an axis that stands at the edge because its zero is out of sight is not really there: it is chopped into pieces
    this.apart(1, Math.abs(ay - Y(0)) > 0.75, () => this.line(0, ay, W - 8, ay))
    this.apart(0, Math.abs(ax - X(0)) > 0.75, () => this.line(ax, H, ax, 8))
    for (const [x, y, dx, dy] of [[W - 1, ay, -9, 4], [ax, 1, 4, 9]]) {
      g.beginPath()
      g.moveTo(x, y)
      if (dx < 0) g.lineTo(x + dx, y + dy), g.lineTo(x + dx, y - dy)
      else g.lineTo(x + dx, y + dy), g.lineTo(x - dx, y + dy)
      g.fill()
    }
    if (this.old) this.numbers(...this.old, 1 - this.mix)
    this.numbers(...now, this.mix)

    if (s.area) this.shade(s)
    for (const c of s.curves) this.curve(c, s)
    if (s.tangent) this.tangent(s)
    if (s.geo) this.parts(s.geo)
    this.through(s)
    if (s.marks) this.marks(s.marks)
    const said = s.names ? this.names(s) : null
    s.pts.forEach((p, k) => {
      if (p[0] == null || p[1] == null) return
      const [x, y] = s.at(k).map((v, i) => (i ? Y(v) : X(v)))
      const r = 5 * (s.pop?.k === k ? s.pop.s : 1)
      if (k === s.chosen || k === s.over || s.held?.(k) || s.geo?.group?.p.has(k)) {
        g.globalAlpha = 0.15
        this.dot(x, y, 13, ink.ink)
        g.globalAlpha = 1
      }
      if (p[6] && s.leaves) this.dot(x, y, Math.max(0, r - 0.5), ink.paper, ink.ink, 1.6)
      else this.dot(x, y, Math.max(0, r), ink.ink, ink.paper)
      if (said) {
        const q = said.get(k)
        g.globalAlpha = s.names
        this.word(q.tex, q.x, q.y, ink.ink)
        g.globalAlpha = 1
      } else if (p[2]) this.word(p[2], x + 9, y - 11, ink.ink)
    })
    this.card = null
    if (s.label) this.label(s)
    if (s.ghost) {
      g.globalAlpha = 0.4
      this.dot(X(s.ghost[0]), Y(s.ghost[1]), 4, ink.ink)
      g.globalAlpha = 1
    }
    if (s.caught) this.dot(X(s.caught[0]), Y(s.caught[1]), 8.5, '', ink.ink, 1.6)
    for (const q of s.pics || []) if (q.on) this.around(q)
    for (const e of s.ends) this.dot(X(e.x), Y(e.y), e.held ? 7 : 5.5, ink.paper, e.color == null ? ink.ink : ink.curves[e.color], e.held ? 2.4 : 2)
    if (s.trace) this.follow(s.trace)
    // what stays outside the answer, shown while its button is pointed at
    if (s.framed) {
      const [l, r, t, b] = [X(s.frame.xmin) - 34, X(s.frame.xmax) + 34, Y(s.frame.ymax) - 36, Y(s.frame.ymin) + 30]
      g.strokeStyle = ink.lead
      g.globalAlpha = 0.35 + 0.5 * s.shade
      g.lineWidth = 1.5
      g.beginPath()
      g.roundRect(l, t, r - l, b - t, 8)
      g.stroke()
      g.globalAlpha = 1
    }
    if (s.shade > 0) {
      const [l, r, t, b] = [X(s.frame.xmin), X(s.frame.xmax), Y(s.frame.ymax), Y(s.frame.ymin)]
      g.globalAlpha = 0.5 * s.shade
      g.fillStyle = ink.g2
      g.beginPath()
      g.rect(0, 0, W, H)
      g.rect(l - 34, t - 36, r - l + 68, b - t + 66)
      g.fill('evenodd')
      g.globalAlpha = 1
    }
  }
  // over them the squares are only a trace, or a photo could not be seen
  pictures(pics, now) {
    const { g, X, Y } = this
    for (const q of pics) this.picture(q)
    g.save()
    g.beginPath()
    for (const q of pics) g.rect(X(q.x), Y(q.y + q.h), X(q.x + q.w) - X(q.x), Y(q.y) - Y(q.y + q.h))
    g.clip()
    this.squares(...now, 0.22)
    g.restore()
  }
  // a picture lies under everything, its place in the axes' own numbers; until it is here an empty place shows
  picture({ img, x, y, w, h, o }) {
    const { g, X, Y, ink } = this
    const [l, t] = [X(x), Y(y + h)]
    const box = [l, t, X(x + w) - l, Y(y) - t]
    if (img?.naturalWidth) {
      g.globalAlpha = o
      g.drawImage(img, ...box)
    } else (g.globalAlpha = 0.5), (g.fillStyle = ink.g2), g.fillRect(...box)
    g.globalAlpha = 1
  }
  // the selected one, with the corners that size it
  around({ x, y, w, h }) {
    const { g, X, Y, ink } = this
    const [l, t, r, b] = [X(x), Y(y + h), X(x + w), Y(y)]
    g.strokeStyle = ink.curves[0]
    g.lineWidth = 1.5
    g.strokeRect(l, t, r - l, b - t)
    for (const [cx, cy] of [[l, t], [r, t], [r, b], [l, b]]) this.dot(cx, cy, 5.5, ink.paper, ink.curves[0], 2)
  }
  word(text, x, y, color, size = 16) {
    const { g, ink } = this
    const tex = String(text).replace(/_(?!\{)([0-9A-Za-zΑ-Ωα-ω]+)/g, '_{$1}')
    const w = measureMath(g, tex, size).w
    g.globalAlpha *= 0.8
    g.fillStyle = ink.paper
    g.fillRect(x - 2, y - size * 0.55, w + 4, size * 1.1)
    g.globalAlpha /= 0.8
    g.fillStyle = color
    drawMath(g, tex, x, y, { size, base: 'middle' })
  }
  // the label of the fit, where the picture will have room for it too, or where it was put
  label(s) {
    const { g, X, Y, box, ink } = this
    const frame = [box.l, box.t, box.r, box.b]
    const card = labelOf(s.label.fit, s.label.near, s.label.axes, s.label.says, (q, size) => measureMath(g, q, size), 17)
    if (!card) return
    let at
    if (s.label.at) at = heldIn(X(s.label.at[0]), Y(s.label.at[1]), card.w, card.h, frame)
    else {
      const seen = s.pts.map((p, k) => (p[0] != null && p[1] != null ? s.at(k) : null)).filter(Boolean).map((p) => [X(p[0]), Y(p[1])])
      const cut = (c, f) => (v) => (this.x(v) < (c.from ?? -Infinity) || this.x(v) > (c.to ?? Infinity) ? NaN : Y(f(this.x(v))))
      const lines = [cut({ from: s.line.lo, to: s.line.hi }, s.line.at), () => Y(0), ...s.curves.filter((c) => c.vertical == null && c.now).map((c) => cut(c, c.now))]
      at = F.placeBlock(card.w, card.h, frame, seen.flatMap(([a, b]) => (s.names ? [[a, b], [a + 50, b - 14]] : [[a, b]])), lines, { up: X(0), over: s.cover })
    }
    const [x, y] = at
    this.card = [x, y, x + card.w, y + card.h]
    g.beginPath()
    g.roundRect(x, y, card.w, card.h, 8)
    g.fillStyle = ink.paper
    g.fill()
    g.fillStyle = g.strokeStyle = ink.ink
    g.globalAlpha = s.label.on ? 0.1 : 0.055
    g.fill()
    const stroke = ([x0, x1, h], width, o) => {
      g.globalAlpha = o
      g.lineWidth = width
      g.lineCap = 'round'
      g.beginPath()
      g.moveTo(x + x0, y + h)
      g.lineTo(x + x1, y + h)
      g.stroke()
    }
    stroke(card.line, 2.4, 1)
    if (card.rule) stroke(card.rule, 1, 0.16)
    g.globalAlpha = 1
    for (const q of card.words) drawMath(g, q.tex, x + q.x, y + q.y, { size: 17 })
  }
  // names with coordinates, a (2; 12): where each stands so that it covers nothing
  names(s) {
    const { g, X, Y, W, H } = this
    const names = F.namesOf(s.pts)
    const seen = s.pts.map((p, k) => ({ p, k })).filter(({ p }) => p[0] != null && p[1] != null).map(({ p, k }) => {
      const tex = `${names[k].replace(/_(?!\{)([0-9A-Za-zΑ-Ωα-ω]+)/g, '_{$1}')}${s.bare ? '' : `\\,${F.coordsText(p)}`}`
      const [x, y] = s.at(k)
      return { k, tex, x: X(x), y: Y(y), w: measureMath(g, tex, 16).w }
    })
    const lines = s.curves.filter((c) => c.vertical == null && c.p > 0).map((c) => (v) => {
      const x = this.x(v)
      return x < (c.from ?? -Infinity) || x > (c.to ?? Infinity) ? NaN : Y(c.now(x))
    })
    if (s.line) lines.push((v) => Y(s.line.at(this.x(v))))
    const at = F.placeTexts(seen.map((q) => [q.x, q.y, q.w]), 18, 11, lines, [Math.max(4, this.box.l - 60), 4, W - 4, H - 4])
    return new Map(seen.map((q, i) => [q.k, { tex: q.tex, x: at[i][0], y: at[i][1] }]))
  }
  // a function; a new one draws itself behind a bright tip
  curve(c, s) {
    const { g, W, H, X, Y, ink } = this
    if (c.p <= 0) return
    const color = ink.curves[c.color]
    g.strokeStyle = color
    g.lineWidth = 2.6
    g.globalAlpha = c.dim ? 0.35 : 1
    if (c.plane) return this.plane(c, color)
    if (c.vertical != null) {
      const [lo, hi] = [Math.max(this.y(H), c.from ?? -Infinity), Math.min(this.y(0), c.to ?? Infinity)]
      g.beginPath()
      if (hi > lo) for (const q of trace(c.turn || (() => c.vertical), lo, lo + (hi - lo) * c.p, Y, X, -20, W + 20, Math.min(560, Math.round(H / 2)))) q.forEach(([y, x], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
      g.stroke()
      if (c.turn && c.p >= 1) this.ends(c.turn, lo, hi, color, X, Y, (y, x) => [x, y])
      g.globalAlpha = 1
      return
    }
    const [lo, hi] = [Math.max(this.x(0), c.from ?? -Infinity), Math.min(this.x(W), c.to ?? Infinity)]
    if (!(hi > lo)) return
    const end = lo + (hi - lo) * c.p
    const pieces = trace(c.now, lo, end, X, Y, -20, H + 20, Math.min(560, Math.round(W / 2)))
    g.beginPath()
    for (const q of pieces) q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
    if (s.geo?.lit?.has(c.id)) {
      // selected, as a drawn line is
      g.globalAlpha = 0.22
      g.lineWidth = 10
      g.stroke()
      g.globalAlpha = c.dim ? 0.35 : 1
    }
    if (c.p >= 1) this.ends(c.now, lo, hi, color, Y, X, (x, y) => [x, y])
    if (c.p < 1) {
      const y = Y(c.now(end))
      if (Number.isFinite(y)) {
        this.dot(X(end), y, 5, color)
        g.globalAlpha = 0.2
        this.dot(X(end), y, 12, color)
      }
    } else if (c.name && !(s.curves.length === 1 && F.sameLabel(c.name, s.axes.yl)) && pieces.length) {
      // its name inside the frame, beside its right end
      const last = pieces.at(-1)
      const at = Math.min(last.at(-1)[0], this.box.r - 20)
      const p = last.reduce((m, q) => (Math.abs(q[0] - at) < Math.abs(m[0] - at) ? q : m))
      const before = last[Math.max(0, last.indexOf(p) - 8)]
      this.word(c.name, p[0] - 14, clamp(p[1] + (before[1] >= p[1] ? -14 : -18), this.box.t, this.box.b), color, 17)
    }
    g.globalAlpha = 1
  }
  // an equation, an area with its border, or the way of a point. What is seen of it is worked out again only when it changes
  plane(c, color) {
    const { g, W, H, X, Y } = this
    const view = { x0: this.x(0), x1: this.x(W), y0: this.y(H), y1: this.y(0), w: W, h: H }
    const way = c.plane.kind === 'path'
    const key = [...Object.values(view), c.from, c.to, way ? c.p : 1].join()
    let q = this.planes.get(c.plane)
    if (q?.key !== key) this.planes.set(c.plane, (q = { key, ...outline(c.plane, view, { from: c.from, to: c.to, share: way ? c.p : 1 }) }))
    const alpha = (c.dim ? 0.35 : 1) * (way ? 1 : c.p)
    const path = (all) => {
      g.beginPath()
      for (const l of all) l.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))))
    }
    if (q.fill.length) {
      path(q.fill)
      g.globalAlpha = alpha * 0.15
      g.fillStyle = color
      g.fill('evenodd')
    }
    g.globalAlpha = alpha
    for (const dash of [false, true]) {
      path(q.lines.filter((l) => l.dash === dash).map((l) => l.pts))
      g.setLineDash(dash ? [9, 7] : [])
      g.stroke()
    }
    g.setLineDash([])
    const tip = way && c.p < 1 && q.lines.at(-1)?.pts.at(-1)
    if (tip) this.dot(X(tip[0]), Y(tip[1]), 5, color)
    else if (c.name && c.p >= 1 && q.lines.length) {
      const l = q.lines.at(-1).pts
      const p = l[Math.floor(l.length * 0.8)]
      this.word(c.name, clamp(X(p[0]) + 12, this.box.l, this.box.r), clamp(Y(p[1]) - 12, this.box.t, this.box.b), color, 17)
    }
    g.globalAlpha = 1
  }
  // a dot where a piece of a function ends with its value, a ring where it ends without it
  ends(f, lo, hi, color, high, along, place) {
    const { g, ink } = this
    for (const e of f.cuts ? endsOf(f, lo, hi, (p, q) => Math.abs(high(p) - high(q)) < 1) : []) {
      const [x, y] = place(along(e.x), high(e.y))
      this.dot(x, y, 4.6, color)
      if (!e.on) this.dot(x, y, 2.8, ink.paper)
    }
  }
  shade(s) {
    const { g, X, Y, ink } = this
    const { c, from, to, till, text, unit, held } = s.area
    const color = ink.curves[c.color]
    const ay = this.cross[1]
    const h = (v) => {
      const y = c.now(v)
      return Number.isFinite(y) ? clamp(Y(y), -40, this.H + 40) : ay
    }
    if (till > from) {
      g.beginPath()
      g.moveTo(X(from), ay)
      for (let i = 0; i <= 160; i++) {
        const x = from + ((till - from) * i) / 160
        g.lineTo(X(x), h(x))
      }
      g.lineTo(X(till), ay)
      g.fillStyle = color
      g.globalAlpha = 0.15
      g.fill()
      g.globalAlpha = 1
    }
    g.strokeStyle = color
    g.lineWidth = 1.5
    for (const [i, v] of [from, to].entries()) {
      this.line(X(v), ay, X(v), h(v))
      this.dot(X(v), ay, held === i ? 8.5 : 7, ink.paper, color)
    }
    if (!text) return
    const m = (from + till) / 2
    const top = Math.max(this.box.t, Math.min(this.box.b, h(m)))
    const label = measured(g, text, unit, 20)
    if (X(till) - X(from) < label.w + 16 || Math.abs(top - ay) < 38) return
    g.fillStyle = color
    label.draw((X(from) + X(till) - label.w) / 2, (top + ay) / 2 + 6)
  }
  // the line that touches a curve; its place is a handle
  tangent(s) {
    const { g, W, H, X, Y, ink } = this
    const { x, y, k, color, text, grow, held, at: f } = s.tangent
    const on = (v) => y + k * (v - x)
    const [lo, hi] = [x + (this.x(0) - x) * grow, x + (this.x(W) - x) * grow]
    g.strokeStyle = ink.ink
    g.lineWidth = 1.6
    this.line(X(lo), Y(on(lo)), X(hi), Y(on(hi)))
    this.dot(X(x), Y(y), held ? 8.5 : 7, ink.paper, ink.curves[color])
    const w = measureMath(g, text[0], 17).w + 8
    const label = measured(g, ...text, 17)
    // clear of the curves, the numbers of the axis and the points
    const lines = [(p) => Y(on(this.x(p))), (p) => Y(f(this.x(p))), ...s.curves.filter((c) => c.now && c.vertical == null).map((c) => (p) => Y(c.now(this.x(p)))), () => this.cross[1], () => this.cross[1] + 15]
    const spots = s.pts.filter((p) => p[0] != null && p[1] != null).map((p) => [X(p[0]), Y(p[1]), 0])
    const [[tx, ty]] = F.placeTexts([[X(x), Y(y), Math.max(w, label.w)], ...spots], 20, 13, lines, [this.box.l - 40, 60, W - 8, H - 70])
    g.fillStyle = ink.paper
    g.globalAlpha = 0.8 * grow
    g.fillRect(tx - 3, ty - 10, label.w + 6, 20)
    g.globalAlpha = grow
    g.fillStyle = ink.ink
    label.draw(tx, ty + 6)
    g.globalAlpha = 1
  }
  // what is drawn on the graph (partsOf in public/graphgeo.js; the picture in the answer draws the same parts).
  // sel, over: the shape in hand and the one under the pointer, as { s } or { n }; ring: where the pen would settle
  // group: several of them; box: the selection box; gone: what the eraser took from a function; rub: the eraser
  parts({ parts, sel, over, near, ring, handles, group, box, gone, rub }) {
    const { g, ink } = this
    const colorOf = (q) => (q.c ? ink.curves[q.c - 1] : ink.ink)
    const path = (q) => {
      g.beginPath()
      if (q.t === 'oval') return g.ellipse(q.x, q.y, q.rx, q.ry, 0, 0, 7)
      const { pts } = q
      g.moveTo(...pts[0])
      if (!q.smooth || pts.length < 3) for (const p of pts.slice(1)) g.lineTo(...p)
      else for (let i = 1; i < pts.length - 1; i++) {
        const to = i === pts.length - 2 ? pts.at(-1) : [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]
        g.quadraticCurveTo(...pts[i], ...to)
      }
      if (q.close) g.closePath()
    }
    for (const q of parts) {
      if (q.t !== 'path' && q.t !== 'oval') continue
      path(q)
      g.fillStyle = g.strokeStyle = colorOf(q)
      if (q.fill) (g.globalAlpha = q.fill), g.fill()
      // a soft light behind the line that is in hand
      const lit = q.w && (q.s === sel?.s || group?.s.has(q.s) ? 0.22 : q.s === over?.s ? 0.12 : 0)
      if (lit && q.s != null) (g.globalAlpha = lit), (g.lineWidth = q.w + 9), g.stroke()
      g.globalAlpha = 1
      if (!q.w) continue
      g.lineWidth = q.w
      if (q.dash) g.setLineDash([7, 6])
      g.stroke()
      g.setLineDash([])
    }
    for (const q of parts) if (q.t === 'head') {
      const at = (d, s) => [q.x - q.size * Math.cos(q.a) + s * q.size * 0.42 * Math.sin(q.a), q.y - q.size * Math.sin(q.a) - s * q.size * 0.42 * Math.cos(q.a)]
      g.fillStyle = colorOf(q)
      g.beginPath()
      g.moveTo(q.x, q.y)
      g.lineTo(...at(0, 1))
      g.lineTo(...at(0, -1))
      g.fill()
    }
    for (const q of parts) if (q.t === 'dot') {
      const held = q.n === sel?.n || q.n === over?.n || group?.n.has(q.n)
      if (held) (g.globalAlpha = 0.15), this.dot(q.x, q.y, 13, colorOf(q)), (g.globalAlpha = 1)
      if (q.on) continue
      // the ends of what is in hand are handles; the others only show when the answer shows them too
      if (handles?.has(q.n)) this.dot(q.x, q.y, 5.5, ink.paper, colorOf(q))
      else if (q.open) this.dot(q.x, q.y, 4.5, ink.paper, colorOf(q))
      else if (q.own) this.dot(q.x, q.y, 4.5, colorOf(q), ink.paper)
      else if (near && !q.bare) (g.globalAlpha = 0.5), this.dot(q.x, q.y, 3, colorOf(q)), (g.globalAlpha = 1)
    }
    for (const q of parts) if (q.t === 'text') {
      const tex = readable(q.tex, q.words)
      q.wide = measureMath(g, tex, q.size).w
      if (q.s != null && (q.s === sel?.s || q.s === over?.s || group?.s.has(q.s)) && (q.words || group)) {
        g.globalAlpha = 0.12
        g.fillStyle = colorOf(q)
        g.beginPath()
        g.roundRect(q.x - 7, q.y - q.size * 0.85, q.wide + 14, q.size * 1.7, 6)
        g.fill()
        g.globalAlpha = 1
      }
      this.word(tex, q.side === 'start' ? q.x : q.side === 'end' ? q.x - q.wide : q.x - q.wide / 2, q.y, colorOf(q), q.size)
    }
    if (gone?.length) {
      g.strokeStyle = ink.paper
      g.lineWidth = 5
      g.globalAlpha = 0.82
      g.beginPath()
      for (const [p, ...rest] of gone) g.moveTo(...p), rest.forEach((q) => g.lineTo(...q))
      g.stroke()
      g.globalAlpha = 1
    }
    if (box) {
      g.fillStyle = ink.curves[0]
      g.globalAlpha = 0.13
      g.beginPath()
      g.roundRect(box[0], box[1], box[2] - box[0], box[3] - box[1], 4)
      g.fill()
      g.globalAlpha = 1
    }
    if (rub) {
      g.globalAlpha = rub.on ? 0.24 : 0.14
      this.dot(rub.x, rub.y, rub.r, ink.ink)
      g.globalAlpha = 1
    }
    if (ring) {
      const color = ring.c ? ink.curves[ring.c - 1] : ink.ink
      if (ring.on) (g.globalAlpha = 0.18), this.dot(ring.x, ring.y, 11, color), (g.globalAlpha = 1)
      this.dot(ring.x, ring.y, ring.on ? 5 : 3.5, color, ink.paper)
    }
  }
  // zeros, turning points and crossings: quiet rings, the one that is pointed at is full
  marks({ list, on, alpha }) {
    const { X, Y, g, ink } = this
    for (const m of list) {
      g.globalAlpha = m === on ? 1 : 0.75 * alpha
      this.dot(X(m.x), Y(m.y), m === on ? 5.5 : 4, m === on ? ink.muted : ink.paper, m === on ? ink.paper : ink.muted, 1.6)
    }
    g.globalAlpha = 1
  }
  // straight lines from point to point, a smooth curve, or what was fitted
  through(s) {
    const { g, W, X, Y, ink } = this
    if (s.through === 'none' || !s.line) return
    const pts = s.pts.map((p, k) => (p[0] != null && p[1] != null ? s.at(k) : null)).filter(Boolean)
    g.strokeStyle = ink.ink
    g.lineWidth = 1.8
    if (s.through === 'join') {
      const q = [...pts].sort((p, r) => p[0] - r[0])
      g.save()
      g.beginPath()
      g.rect(X(s.line.lo) - 0.5, 0, X(s.line.hi) - X(s.line.lo) + 1, this.H)
      g.clip()
      g.beginPath()
      q.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))))
      g.globalAlpha = s.throughIn
      g.stroke()
      g.restore()
      return
    }
    const [lo, end] = [Math.max(this.x(-20), s.line.lo), Math.min(this.x(W + 20), s.line.hi)]
    const hi = lo + (end - lo) * s.throughIn
    if (!(hi > lo)) return
    g.beginPath()
    for (const ps of trace(s.line.at, lo, hi, X, Y, -20, this.H + 20)) ps.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)))
    g.stroke()
  }
  // the dot on a curve at one place, its tangent and the way to both axes
  follow({ x, y, k, color }) {
    const { g, X, Y, ink } = this
    const [px, py] = [X(x), Y(y)]
    const [ax, ay] = this.cross
    g.lineWidth = 1.4
    if (k != null) {
      const m = (Y(k) - Y(0)) / (X(1) - X(0))
      const q = 64 / Math.hypot(1, m)
      g.strokeStyle = ink.ink
      g.globalAlpha = 0.75
      this.line(px - q, py - q * m, px + q, py + q * m)
    }
    g.strokeStyle = ink.ink
    g.globalAlpha = 0.4
    g.setLineDash([3, 4])
    this.line(px, py, px, ay)
    this.line(px, py, ax, py)
    g.setLineDash([])
    g.globalAlpha = 1
    this.dot(px, py, 6, ink.curves[color], ink.paper, 2.4)
  }
}
