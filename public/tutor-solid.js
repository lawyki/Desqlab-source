// A curve that turns around the x-axis into a solid (the "solid" part of Desq AI). One slider turns the curve, the
// other moves a slice: its radius is the height of the curve there, which is where the volume comes from.
//
// Nothing here writes a number: the picture shows the idea and reads off no answer.
import { attachPlane, fitCanvas, screenColours } from './vizui.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const FRONT = { yaw: 0, tilt: 0 }
const SIDE = { yaw: -0.5, tilt: 0.32 }
const [ALONG, AROUND] = [80, 48]

// the curve in units of its own box: x from -1 to 1 at most, r the height of the curve. Both have the same scale, so the
// solid has its real shape, unless it would be a needle or a plate. A gap in the curve is a null.
export function profile(f, from, to, n = ALONG) {
  const ys = Array.from({ length: n + 1 }, (_, i) => f(from + ((to - from) * i) / n))
  const top = Math.max(1e-9, ...ys.filter(Number.isFinite).map(Math.abs))
  const half = (to - from) / 2
  let [sx, sr] = [1 / half, 0.8 / top]
  const ratio = top / half
  if (ratio > 0.12 && ratio < 6) sx = sr = Math.min(sx, sr)
  return ys.map((y, i) => (Number.isFinite(y) ? { x: ((2 * i) / n - 1) * half * sx, r: y * sr } : null))
}

// figure: the card with a canvas and the two sliders. still(): calm motion. -> { paint }
export function drawSolid(figure, f, p, { live, still, words }) {
  const canvas = figure.querySelector('canvas')
  const [spin, slice] = figure.querySelectorAll('input')
  const pts = profile(f, p.from, p.to)
  const moving = live && !still()
  let at = moving ? { ...FRONT } : { ...SIDE }
  let touched = 0
  if (moving) spin.value = 0
  const paint = () => {
    const box = fitCanvas(canvas)
    if (!box) return
    const { w, h, k: px } = box
    const ctx = canvas.getContext('2d')
    const cs = getComputedStyle(canvas)
    const ink = screenColours(figure).ink
    const [blue, orange] = [0, 1].map((i) => cs.getPropertyValue(`--k${i}`).trim() || ink)
    const [sy, cy, st, ct] = [Math.sin(at.yaw), Math.cos(at.yaw), Math.sin(at.tilt), Math.cos(at.tilt)]
    const size = Math.min(w / 2.5, h / 2)
    // x: along the axis, y: up, z: towards the viewer -> the place on the canvas and how near it is
    const P = (x, y, z) => {
      const near = z * cy - x * sy
      return [w / 2 + (x * cy + z * sy) * size, h / 2 - (y * ct - near * st) * size, near * ct + y * st]
    }
    const turned = (Number(spin.value) / 100) * 2 * Math.PI
    const on = (q, a) => P(q.x, q.r * Math.cos(a), q.r * Math.sin(a))
    const path = (list, color, width, alpha) => {
      ctx.strokeStyle = color
      ctx.lineWidth = width * px
      ctx.globalAlpha = alpha
      ctx.beginPath()
      let pen = false
      for (const q of list) {
        if (q) pen ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])
        pen = Boolean(q)
      }
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    ctx.clearRect(0, 0, w, h)
    ctx.lineJoin = ctx.lineCap = 'round'
    const steps = Math.max(1, Math.round((turned / (2 * Math.PI)) * AROUND))
    const faces = []
    if (turned) for (let i = 0; i < ALONG; i++) {
      const [q, r] = [pts[i], pts[i + 1]]
      if (!q || !r) continue
      for (let j = 0; j < steps; j++) {
        const [a, b] = [(turned * j) / steps, (turned * (j + 1)) / steps]
        const c = [on(q, a), on(r, a), on(r, b), on(q, b)]
        // lighter where it looks up
        faces.push({ c, near: (c[0][2] + c[1][2] + c[2][2] + c[3][2]) / 4, light: 0.5 + 0.5 * Math.cos((a + b) / 2) * Math.sign(q.r + r.r || 1) })
      }
    }
    faces.sort((a, b) => a.near - b.near)
    const face = ({ c, light }) => {
      ctx.fillStyle = blue
      ctx.globalAlpha = 0.2 - 0.12 * light
      ctx.beginPath()
      for (const [x, y] of c) ctx.lineTo(x, y)
      ctx.fill()
      ctx.globalAlpha = 1
    }
    const cut = pts[Math.round((Number(slice.value) / 100) * ALONG)]
    const middle = cut ? P(cut.x, 0, 0)[2] : 0
    const back = faces.filter((x) => x.near < middle)
    back.forEach(face)
    path([P(-1.15, 0, 0), P(1.15, 0, 0)], ink, 1.3, 0.5)
    if (cut) {
      const rim = Array.from({ length: steps + 1 }, (_, j) => on(cut, (turned * j) / steps))
      ctx.fillStyle = orange
      ctx.globalAlpha = 0.42
      ctx.beginPath()
      for (const [x, y] of [P(cut.x, 0, 0), ...rim]) ctx.lineTo(x, y)
      ctx.fill()
      ctx.globalAlpha = 1
      if (turned) path(rim, orange, 1.4, 0.9)
      path([P(cut.x, 0, 0), on(cut, 0)], orange, 2.6, 1)
    }
    faces.slice(back.length).forEach(face)
    if (turned && turned < 6.2) path(pts.map((q) => q && on(q, turned)), blue, 1.8, 0.6)
    path(pts.map((q) => q && on(q, 0)), blue, 2.6, 1)
    canvas.setAttribute('aria-label', words('The curve turned around the x-axis, with one slice of the solid'))
  }
  const turn = (dx, dy) => {
    touched++
    at = { yaw: at.yaw + dx, tilt: clamp(at.tilt + dy, -1.2, 1.2) }
    paint()
  }
  attachPlane(canvas, {
    pan: (dx, dy) => turn(dx * 3.2, dy * 2.2),
    key: (k) => {
      const by = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[k]
      if (by) turn(...by)
      return Boolean(by)
    },
  })
  spin.addEventListener('input', () => (touched++, paint()))
  slice.addEventListener('input', paint)
  // from the front, where it is the graph they know, to the side, and then once around
  if (moving) {
    let t0 = 0
    const ease = (s) => (s < 0.5 ? 4 * s ** 3 : 1 - (2 - 2 * s) ** 3 / 2)
    const step = (now) => {
      if (!canvas.isConnected || touched) return
      t0 ||= now
      const [a, b] = [ease(clamp((now - t0 - 700) / 1100, 0, 1)), ease(clamp((now - t0 - 1400) / 1900, 0, 1))]
      at = { yaw: SIDE.yaw * a, tilt: SIDE.tilt * a }
      spin.value = 100 * b
      paint()
      if (b < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  new ResizeObserver(paint).observe(canvas)
  return { paint }
}
