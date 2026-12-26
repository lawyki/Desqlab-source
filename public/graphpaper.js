// The paper of the graph builder (public/graphui.js): a canvas that draws the same graph as public/figure.js does for
// the answer, but over the whole window and at every step of an animation. The part that goes into the answer is the
// frame: the paper that the floating panels leave free. The view is the axes' own xmin … ymax, laid on that frame.
//
// Everything that moves runs on one clock (tween, Paper.frame), so a page at rest draws nothing.

import * as F from './figure.js'
import { trace } from './realfn.js'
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
    this.mix = 1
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
      const [mx, my] = [F.minorOf(sx), F.minorOf(sy)]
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
    const write = (text, x, y, align) => {
      const w = measureMath(g, text, 14).w
      const left = align === 'end' ? x - w : x - w / 2
      g.globalAlpha = 0.82 * alpha
      g.fillStyle = ink.paper
      g.fillRect(left - 2, y - 8, w + 4, 16)
      g.globalAlpha = alpha
      g.fillStyle = ink.muted
      drawMath(g, text, left, y, { size: 14, base: 'middle' })
    }
    const wide = Math.max(measureMath(g, F.tickText(x0), 14).w * 0.6, measureMath(g, F.tickText(Math.round(x1 / sx) * sx), 14).w, 14) + 16
    const [ex, ey] = [every(wide / Math.abs(X(sx) - X(0))), every(22 / Math.abs(Y(sy) - Y(0)))]
    const zero = Math.abs(ax - X(0)) < 1 && Math.abs(ay - Y(0)) < 1
    for (let k = Math.ceil(x0 / sx), n = 0; k * sx <= x1 && n < 400; k++, n++) {
      const p = X(k * sx)
      if (k % ex || (zero && !k) || p < Math.max(12, box.l - 60) || p > W - 26) continue
      write(F.tickText(k * sx), p, ay + 15, 'middle')
    }
    for (let k = Math.ceil(y0 / sy), n = 0; k * sy <= y1 && n < 400; k++, n++) {
      const p = Y(k * sy)
      if (k % ey || (zero && !k) || p < box.t - 14 || p > box.b + 20) continue
      write(F.tickText(k * sy), ax - 8, p, 'end')
    }
    if (zero) write('0', ax - 8, ay + 15, 'end')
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
    const [ax, ay] = this.cross
    g.strokeStyle = g.fillStyle = ink.axis
    g.lineWidth = 1.5
    this.line(0, ay, W - 8, ay)
    this.line(ax, H, ax, 8)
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
    this.through(s)
    const said = s.names ? this.names(s) : null
    s.pts.forEach((p, k) => {
      if (p[0] == null || p[1] == null) return
      const [x, y] = [X(p[0]), Y(p[1])]
      const r = 5 * (s.pop?.k === k ? s.pop.s : 1)
      if (k === s.chosen || k === s.over) {
        g.globalAlpha = 0.15
        this.dot(x, y, 13, ink.ink)
        g.globalAlpha = 1
      }
      this.dot(x, y, Math.max(0, r), ink.ink, ink.paper)
      if (said) {
        const q = said.get(k)
        g.globalAlpha = s.names
        this.word(q.tex, q.x, q.y, ink.ink)
        g.globalAlpha = 1
      } else if (p[2]) this.word(p[2], x + 9, y - 11, ink.ink)
    })
    if (s.ghost) {
      g.globalAlpha = 0.4
      this.dot(X(s.ghost[0]), Y(s.ghost[1]), 4, ink.ink)
      g.globalAlpha = 1
    }
    if (s.trace) this.follow(s.trace)
    // what stays outside the answer, shown while its button is pointed at
    if (s.shade > 0) {
      const { l, r, t, b } = this.box
      g.globalAlpha = 0.5 * s.shade
      g.fillStyle = ink.g2
      g.beginPath()
      g.rect(0, 0, W, H)
      g.rect(l - 30, t - 34, r - l + 62, b - t + 66)
      g.fill('evenodd')
      g.globalAlpha = 1
    }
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
  // names with coordinates, a (2; 12): where each stands so that it covers nothing
  names(s) {
    const { g, X, Y, W, H } = this
    const names = F.namesOf(s.pts)
    const seen = s.pts.map((p, k) => ({ p, k })).filter(({ p }) => p[0] != null && p[1] != null).map(({ p, k }) => {
      const tex = `${names[k].replace(/_(?!\{)([0-9A-Za-zΑ-Ωα-ω]+)/g, '_{$1}')}\\,${F.coordsText(p)}`
      return { k, tex, x: X(p[0]), y: Y(p[1]), w: measureMath(g, tex, 16).w }
    })
    const lines = s.curves.filter((c) => c.vertical == null && c.p > 0).map((c) => (v) => {
      const x = this.x(v)
      return x < (c.from ?? -Infinity) || x > (c.to ?? Infinity) ? NaN : Y(c.now(x))
    })
    if (s.through === 'join') lines.push(F.joined(seen.map((q) => [q.x, q.y])))
    if (s.through === 'fit' && s.fit) lines.push((v) => Y(s.fit.slope * this.x(v) + s.fit.intercept))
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
    if (c.vertical != null) {
      this.line(X(c.vertical), H, X(c.vertical), H - H * c.p)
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
  // straight lines from point to point, or the fitted line
  through(s) {
    const { g, W, X, Y, ink } = this
    const pts = s.pts.filter((p) => p[0] != null && p[1] != null)
    if (pts.length < 2 || s.through === 'none') return
    g.strokeStyle = ink.ink
    g.lineWidth = 1.8
    if (s.through === 'join') {
      const q = [...pts].sort((p, r) => p[0] - r[0])
      g.beginPath()
      q.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1]))))
      g.globalAlpha = s.throughIn
      g.stroke()
      g.globalAlpha = 1
      return
    }
    if (!s.fit) return
    const at = (x) => s.fit.slope * x + s.fit.intercept
    const [lo, hi] = [this.x(0), this.x(0) + (this.x(W) - this.x(0)) * s.throughIn]
    this.line(X(lo), Y(at(lo)), X(hi), Y(at(hi)))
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
