// The second picture of the graph builder (public/graphui.js), under the paper and on the same horizontal axis:
//   motion   what a graph of time means: a dot goes along a line, with a mark at equal times
//   zeros    the complex plane coloured by the direction of f(z); the zeros of the graph stand right above theirs
//   planes   the grid of the plane carried by f, with the graph's axis in the curve's colour
// The colours and the arithmetic of the complex plane are the visualizers' (public/cplx.js).

import * as C from './cplx.js'
import { tickText } from './figure.js'
import { raised } from './minitex.js'
import { drawMath, measureMath, mathHtml } from './texmath.js'
import { watch, leave, wake, tween } from './graphpaper.js'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const nice = (raw) => {
  const p = 10 ** Math.floor(Math.log10(raw))
  const m = raw / p
  return (m <= 1.0001 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p
}
const round = (v, d = 2) => Number(v.toFixed(d)) + 0
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')

export class More {
  // look(): { kind: 'motion' | 'plane', curve, plain, at, range, axes, speed }
  constructor(host, paper, look) {
    Object.assign(this, { host, paper, look, mode: 'zeros', bend: 1 })
    host.innerHTML = `<canvas aria-hidden="true"></canvas><div class="gr-cap"><p class="gr-say"></p><div class="gr-seg" role="group" aria-label="Picture"><button type="button" data-more="zeros">Zeros</button><button type="button" data-more="planes">Two planes</button></div></div>`
    this.cv = host.firstChild
    this.g = this.cv.getContext('2d')
    this.low = document.createElement('canvas')
    this.words = host.querySelector('.gr-say')
    this.seg = host.querySelector('.gr-seg')
    this.seg.addEventListener('click', (e) => {
      const m = e.target.closest('[data-more]')?.dataset.more
      if (m) this.show(m)
    })
    this.ro = new ResizeObserver(() => this.touch())
    this.ro.observe(host)
    watch(this)
  }
  close() {
    leave(this)
    this.ro.disconnect()
  }
  show(mode = this.mode) {
    this.mode = mode
    if (mode === 'planes') tween(1400, (k) => ((this.bend = k), this.touch()))
    this.touch()
  }
  touch() {
    this.dirty = true
    wake()
  }
  frame() {
    if (!this.dirty) return false
    this.dirty = false
    this.paint()
    return this.dirty
  }
  tell(html) {
    if (this.said === html) return
    this.said = html
    this.words.innerHTML = html
  }
  paint() {
    const d = Math.min(2, devicePixelRatio || 1)
    const [W, H] = [this.host.clientWidth, this.host.clientHeight]
    if (!W || H < 24) return
    if (this.cv.width !== Math.round(W * d) || this.cv.height !== Math.round(H * d)) {
      this.cv.width = Math.round(W * d)
      this.cv.height = Math.round(H * d)
    }
    const { g } = this
    this.ink = this.paper.ink
    g.setTransform(d, 0, 0, d, 0, 0)
    g.globalAlpha = 1
    g.clearRect(0, 0, W, H)
    const s = this.look()
    this.seg.hidden = s.kind !== 'plane'
    for (const b of this.seg.children) b.setAttribute('aria-pressed', b.dataset.more === this.mode)
    this.host.dataset.shows = ''
    if (!s.curve) return this.tell('Write a function, and its picture appears here.')
    if (s.kind === 'motion') return this.motion(W, H, s)
    if (this.key !== s.plain) {
      this.key = s.plain
      try {
        this.fn = s.plain ? C.compile(C.parse(s.plain)) : null
      } catch {
        this.fn = null
      }
    }
    if (!this.fn) return this.tell('This function has no picture in the plane yet.')
    if (this.mode === 'zeros') this.zeros(W, H, s)
    else this.planes(W, H, s)
  }
  dot(x, y, r, fill, ring, width = 2.4) {
    const { g } = this
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fillStyle = fill
    g.fill()
    if (ring) (g.strokeStyle = ring), (g.lineWidth = width), g.stroke()
  }

  motion(W, H, { curve, at, range, axes, place, speed }) {
    const { g, ink, paper } = this
    const [t0, t1] = range
    let [lo, hi] = [0, 0]
    for (let i = 0; i <= 40; i++) {
      const s = place(t0 + ((t1 - t0) * i) / 40)
      if (Number.isFinite(s)) (lo = Math.min(lo, s)), (hi = Math.max(hi, s))
    }
    if (hi - lo < 1e-9) hi = lo + 1
    // the scale eases after the numbers rather than jumping with them
    const want = [lo - (hi - lo) * 0.04, hi + (hi - lo) * 0.06]
    this.scale = this.scale ? this.scale.map((q, i) => q + (want[i] - q) * 0.25) : want
    if (this.scale.some((q, i) => Math.abs(q - want[i]) > (hi - lo) * 1e-3)) this.touch()
    else this.scale = want
    const [a, b] = this.scale
    const [l, r] = [Math.min(paper.box.l, W * 0.4), Math.max(paper.box.r, W * 0.6)]
    const X = (s) => l + ((s - a) / (b - a)) * (r - l)
    const y = Math.round(H * 0.42)
    const color = ink.curves[curve.color]
    g.fillStyle = ink.axis
    g.fillRect(l - 14, y + 16, r - l + 28, 1.5)
    const step = nice(((b - a) / (r - l)) * 74)
    for (let k = Math.ceil(a / step); k * step <= b; k++) {
      g.fillStyle = ink.axis
      g.fillRect(X(k * step) - 0.5, y + 16, 1, 6)
      g.fillStyle = ink.muted
      drawMath(g, tickText(k * step), X(k * step), y + 35, { size: 14, align: 'center', base: 'middle' })
    }
    const t = clamp(at ?? t1, t0, t1)
    const every = Math.max(1, nice((t1 - t0) / 24))
    const beat = t1 - t0 < 3 ? nice((t1 - t0) / 10) : every
    g.fillStyle = color
    for (let k = 0; t0 + k * beat <= t + 1e-9; k++) {
      const s = place(t0 + k * beat)
      g.globalAlpha = 0.28
      if (Number.isFinite(s)) this.dot(X(s), y, 8, color)
    }
    g.globalAlpha = 1
    const s = place(t)
    if (!Number.isFinite(s)) return this.tell('The graph has no value here.')
    this.dot(X(s), y, 13, color)
    // the arrow of the velocity: a fifth of the line for the fastest moment
    const v = speed(t)
    let top = 0
    for (let i = 0; i <= 40; i++) top = Math.max(top, Math.abs(speed(t0 + ((t1 - t0) * i) / 40)) || 0)
    const L = clamp((v / (top || 1)) * (r - l) * 0.16, 8 - X(s), W - 8 - X(s))
    if (Math.abs(L) > 5) {
      const [x, sg, yy] = [X(s), Math.sign(L), y - 25]
      g.strokeStyle = g.fillStyle = ink.ink
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(x, yy)
      g.lineTo(x + L, yy)
      g.stroke()
      g.beginPath()
      g.moveTo(x + L + 7 * sg, yy)
      g.lineTo(x + L - 3 * sg, yy - 5)
      g.lineTo(x + L - 3 * sg, yy + 5)
      g.fill()
    }
    this.host.dataset.shows = 'motion'
    const of = (q, n, u) => `<span class="gr-q">${mathHtml(`${q} = ${n}`)}${u ? ` <span translate="no">${esc(raised(u))}</span>` : ''}</span>`
    this.tell(`${of(axes.xl, tickText(round(t, 1)), axes.xu)}${of(place.letter, tickText(Number(s.toPrecision(3))), place.unit)}<span>${place.summed ? 'The way gone is the area under the graph.' : 'The arrow is the velocity: the slope of the graph.'}</span>`)
  }

  zeros(W, H, { curve, at }) {
    const { g, ink, paper } = this
    const [x0, x1] = [paper.x(0), paper.x(W)]
    const k = (x1 - x0) / W
    const [w, h] = [Math.max(2, Math.round(W / 2)), Math.max(2, Math.round(H / 2))]
    const n = w * h
    if (this.low.width !== w || this.low.height !== h || !this.img) {
      this.low.width = w
      this.low.height = h
      this.img = this.low.getContext('2d').createImageData(w, h)
      this.rows = [0, 1, 2, 3].map(() => new Float64Array(n))
      this.key2 = ''
    }
    if (this.lutDark !== ink.dark) (this.lut = C.phaseLut(ink.dark)), (this.lutDark = ink.dark)
    const [xs, ys, re, im] = this.rows
    for (let j = 0, i = 0; j < h; j++) for (let q = 0; q < w; q++, i++) (xs[i] = x0 + (q + 0.5) * (W / w) * k), (ys[i] = (H / 2 - (j + 0.5) * (H / h)) * k)
    this.fn.many(xs, ys, n, re, im)
    C.shadeGrid(re, im, w, h, this.img.data, this.lut, { bands: true, lines: false })
    this.low.getContext('2d').putImageData(this.img, 0, 0)
    g.imageSmoothingQuality = 'high'
    g.globalAlpha = ink.dark ? 0.75 : 0.62
    g.drawImage(this.low, 0, 0, W, H)
    g.globalAlpha = 1
    const Y = (y) => H / 2 - y / k
    g.fillStyle = ink.axis
    g.fillRect(0, Math.round(H / 2) - 0.75, W, 1.5)
    const zs = this.findZeros(x0, x1, (H / 2) * k)
    for (const [x, y] of zs) {
      const [px, py] = [paper.X(x), Y(y)]
      if (!y) {
        g.strokeStyle = ink.ink
        g.globalAlpha = 0.5
        g.setLineDash([3, 4])
        g.lineWidth = 1.4
        g.beginPath()
        g.moveTo(px, 0)
        g.lineTo(px, py - 7)
        g.stroke()
        g.setLineDash([])
        g.globalAlpha = 1
      }
      this.dot(px, py, 6.5, ink.paper, ink.ink)
      if (zs.length > 6) continue
      const text = this.name(x, y)
      const m = measureMath(g, text, 16)
      const up = py < 46 ? 1 : -1
      g.globalAlpha = 0.86
      g.fillStyle = ink.paper
      g.beginPath()
      g.roundRect(px + 12, py + up * 16 - 13, m.w + 14, 26, 7)
      g.fill()
      g.globalAlpha = 1
      g.fillStyle = ink.ink
      drawMath(g, text, px + 19, py + up * 16, { size: 16, base: 'middle' })
    }
    if (at != null) this.dot(paper.X(at), H / 2, 5.5, ink.curves[curve.color])
    const real = zs.filter((z) => !z[1]).length
    const off = zs.length - real
    this.host.dataset.shows = `zeros ${real} ${off}`
    this.tell(off && !real ? 'The graph never touches the axis here. Its zeros are off the real line.' : off ? 'Some zeros stand under the graph’s own, the others are off the real line.' : real ? 'Each zero of the graph stands right above its place in the plane.' : 'There are no zeros in this part of the plane.')
  }
  // the numbers of the axes above it: 1.41, −2, 1 + 1.41i
  name(x, y) {
    const n = (v) => tickText(round(v))
    if (!y) return n(x)
    const im = `${Math.abs(round(y)) === 1 ? '' : tickText(Math.abs(round(y)))}i`
    return round(x) ? `${n(x)} ${y < 0 ? '−' : '+'} ${im}` : `${y < 0 ? '−' : ''}${im}`
  }
  // Newton's method from a few places of the part that is seen
  findZeros(x0, x1, top) {
    const key = `${this.key}|${x0.toPrecision(5)}|${x1.toPrecision(5)}|${top.toPrecision(5)}`
    if (key === this.zeroKey) return this.found
    const size = x1 - x0
    const found = []
    for (let a = 0; a < 13 && found.length < 24; a++) {
      for (let b = 0; b < 5; b++) {
        let x = x0 + ((a + 0.37) / 13) * size
        let y = ((b - 2.13) / 2.5) * top
        const e = size * 1e-7
        for (let i = 0; i < 30; i++) {
          const [u, v] = this.fn.at(x, y)
          const [p, q] = this.fn.at(x + e, y)
          const [dr, di] = [(p - u) / e, (q - v) / e]
          const m = dr * dr + di * di
          if (!(m > 1e-24)) break
          x -= (u * dr + v * di) / m
          y -= (v * dr - u * di) / m
        }
        const [u, v] = this.fn.at(x, y)
        if (!(Math.hypot(u, v) < 1e-6) || !(x > x0 && x < x1 && Math.abs(y) < top)) continue
        if (Math.abs(x) < size * 1e-6) x = 0
        if (Math.abs(y) < size * 1e-4) y = 0
        if (!found.some((z) => Math.hypot(z[0] - x, z[1] - y) < size * 1e-3)) found.push([x, y])
      }
    }
    this.zeroKey = key
    return (this.found = found)
  }

  planes(W, H, { curve, at, axes }) {
    const { g, ink } = this
    const b = this.bend
    const R = 2
    const mid = Math.round((axes.xmin + axes.xmax) / 2)
    // scaled to the bent grid, without the few points that fly off
    const seen = [[], []]
    for (let i = 0; i <= 16; i++) {
      for (let j = 0; j <= 16; j++) {
        const q = this.fn.at(mid - R + i / 4, -R + j / 4)
        if (Number.isFinite(q[0] + q[1])) seen[0].push(q[0]), seen[1].push(q[1])
      }
    }
    const reach = (l) => {
      l.sort((p, q) => p - q)
      return l.length ? [l[(l.length * 0.004) | 0], l[Math.min(l.length - 1, Math.ceil(l.length * 0.996))]] : [-1, 1]
    }
    const [bx, by] = seen.map(reach)
    const left = Math.min(this.paper.box.l, W * 0.4)
    const [w, cx0] = [W - left, (W + left) / 2]
    const k1 = Math.min((w * 0.86) / (bx[1] - bx[0] || 1), (H * 0.86) / (by[1] - by[0] || 1))
    const k = Math.exp(Math.log((H * 0.86) / (2 * R)) * (1 - b) + Math.log(k1) * b)
    const cx = ((bx[0] + bx[1]) / 2) * b + mid * (1 - b)
    const cy = ((by[0] + by[1]) / 2) * b
    const P = (x, y) => {
      const [u, v] = this.fn.at(x, y)
      return [cx0 + (x + (u - x) * b - cx) * k, H / 2 - (y + (v - y) * b - cy) * k]
    }
    const run = (across, c, color, width, alpha) => {
      g.strokeStyle = color
      g.lineWidth = width
      g.globalAlpha = alpha
      g.beginPath()
      let up = true
      for (let i = 0; i <= 120; i++) {
        const s = -R + (i / 120) * 2 * R
        const [x, y] = across ? P(mid + s, c) : P(mid + c, s)
        if (!Number.isFinite(x + y) || Math.abs(x) > 1e4 || Math.abs(y) > 1e4) {
          up = true
          continue
        }
        if (up) g.moveTo(x, y)
        else g.lineTo(x, y)
        up = false
      }
      g.stroke()
      g.globalAlpha = 1
    }
    for (let i = -8; i <= 8; i++) {
      const whole = i % 4 === 0
      if (i) run(true, i / 4, ink.lead, whole ? 1.4 : 0.8, whole ? 0.7 : 0.35)
      run(false, i / 4, ink.muted, whole ? 1.4 : 0.8, whole ? 0.7 : 0.35)
    }
    run(true, 0, ink.curves[curve.color], 3.2, 1)
    if (at != null && Math.abs(at - mid) <= R) {
      const [x, y] = P(at, 0)
      if (Number.isFinite(x + y)) this.dot(x, y, 6, ink.curves[curve.color], ink.paper)
    }
    this.host.dataset.shows = 'planes'
    this.tell('The thick line is the horizontal axis after the function has moved it.')
  }
}
