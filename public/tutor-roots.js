// Where the roots of a quadratic are, also when the curve misses the x-axis: a picture that starts as the parabola of
// the school book, seen from the front, and turns so that the plane of complex numbers behind it shows.
//
// Over a complex x = p + iy a quadratic has a real value in two places only: on the real line (the parabola itself)
// and on the line through its lowest or highest point p, where f(p + iy) = f(p) - a·y². That second curve opens the
// other way. One of the two always meets the plane "f = 0", and the points where it does are the roots.
//
// Nothing here writes a number: the picture shows the idea and reads off no answer.
import { attachPlane, fitCanvas, screenColours } from './vizui.js'

const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const FRONT = { yaw: 0, tilt: 0.04 }
const SIDE = { yaw: 0.62, tilt: 0.42 }

// The picture in units of its own box: the peak at 0, the plane from -1 to 1 both ways, heights from -1 to 1.
// k: the height of the peak over the plane. lift moves it. -> { up, k, roots: [{ x, y }], real }
export function rootScene({ a, b, c }, lift = 0) {
  const peak = c - (b * b) / (4 * a)
  const s = Math.sqrt(Math.abs(peak / a)) // how far the roots are from the line through the peak
  const r = s > 1e-9 ? s * 1.9 : 1
  const up = Math.sign(a)
  const k = clamp(peak / (Math.abs(a) * r * r) + lift, -0.6, 0.6)
  const real = k * up < 1e-6
  const d = Math.sqrt(Math.abs(k))
  const roots = d < 1e-3 ? [{ x: 0, y: 0 }] : [-d, d].map((v) => (real ? { x: v, y: 0 } : { x: 0, y: v }))
  return { up, k, roots, real, zero: clamp(b / (2 * a) / r, -1e6, 1e6) }
}

// host: the card the figure goes into. still(): calm motion. -> { paint }
export function drawRoots(figure, p, { live, still, words }) {
  const canvas = figure.querySelector('canvas')
  const slider = figure.querySelector('input')
  let at = live && !still() ? { ...FRONT } : { ...SIDE }
  let lift = 0
  let turning = 0
  const paint = () => {
    const box = fitCanvas(canvas)
    if (!box) return
    const { w, h, k: px } = box
    const ctx = canvas.getContext('2d')
    const cs = getComputedStyle(canvas)
    const ink = screenColours(figure).ink
    const col = [0, 1, 2].map((i) => cs.getPropertyValue(`--k${i}`).trim() || ink)
    const scene = rootScene(p, lift)
    const [sy, cy, st, ct] = [Math.sin(at.yaw), Math.cos(at.yaw), Math.sin(at.tilt), Math.cos(at.tilt)]
    const size = Math.min(w / 2.75, h / 2.15)
    // x: the real line, y: the imaginary one (towards the viewer), z: the value
    const P = (x, y, z) => [w / 2 + (x * cy + y * sy) * size, h / 2 - (z * ct - (y * cy - x * sy) * st) * size]
    const line = (pts, { color, width = 1, alpha = 1, dash = [] }) => {
      ctx.globalAlpha = alpha
      ctx.strokeStyle = color
      ctx.lineWidth = width * px
      ctx.setLineDash(dash.map((v) => v * px))
      ctx.beginPath()
      pts.forEach((q, i) => (i ? ctx.lineTo(...P(...q)) : ctx.moveTo(...P(...q))))
      ctx.stroke()
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }
    // the two curves, cut at the plane so that what is under it is drawn before it and fainter
    const curve = (along, dir) => {
      const runs = { over: [], under: [] }
      let was = null
      for (let i = -80; i <= 80; i++) {
        const v = i / 80
        const z = scene.k + dir * v * v
        if (Math.abs(z) > 0.98) {
          was = null
          continue
        }
        const side = z >= 0 ? 'over' : 'under'
        const q = along(v, z)
        if (was?.side === side) runs[side].at(-1).push(q)
        else {
          if (was) runs[was.side].at(-1).push(q)
          runs[side].push([q])
        }
        was = { side }
      }
      return runs
    }
    const flat = curve((v, z) => [v, 0, z], scene.up)
    const deep = curve((v, z) => [0, v, z], -scene.up)
    const shown = clamp((Math.abs(sy) + Math.abs(st)) * 2.2 - 0.1, 0, 1) // from the front the second curve is only a line: it comes in with the turn
    ctx.clearRect(0, 0, w, h)
    ctx.lineJoin = ctx.lineCap = 'round'
    const both = (side, alpha) => {
      for (const q of deep[side]) line(q, { color: col[2], width: 2.4, alpha: alpha * shown })
      for (const q of flat[side]) line(q, { color: col[0], width: 2.6, alpha })
    }
    both('under', 0.45)
    ctx.beginPath()
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) ctx.lineTo(...P(x, y, 0))
    ctx.closePath()
    ctx.fillStyle = ink
    ctx.globalAlpha = 0.06
    ctx.fill()
    ctx.globalAlpha = 1
    for (let i = -4; i <= 4; i++) {
      line([[i / 4, -1, 0], [i / 4, 1, 0]], { color: ink, alpha: 0.07 })
      line([[-1, i / 4, 0], [1, i / 4, 0]], { color: ink, alpha: 0.07 })
    }
    line([[-1.12, 0, 0], [1.12, 0, 0]], { color: ink, width: 1.3, alpha: 0.5 })
    if (Math.abs(scene.zero) < 1) line([[scene.zero, -1.12, 0], [scene.zero, 1.12, 0]], { color: ink, width: 1.3, alpha: 0.5 * shown })
    line([[0, 0, 0], [0, 0, scene.k]], { color: ink, alpha: 0.35, dash: [3, 4] })
    both('over', 1)
    for (const r of scene.roots) {
      ctx.fillStyle = col[1]
      ctx.globalAlpha = scene.real ? 1 : shown
      ctx.beginPath()
      ctx.arc(...P(r.x, r.y, 0), 5 * px, 0, 7)
      ctx.fill()
    }
    ctx.globalAlpha = 0.75
    ctx.fillStyle = ink
    ctx.textAlign = 'center'
    ctx.font = `600 ${11.5 * px}px ${cs.fontFamily}`
    const name = (text, q, down = -7) => {
      const [x, y] = P(...q)
      ctx.fillText(text, clamp(x, 14 * px, w - 14 * px), clamp(y + down * px, 12 * px, h - 5 * px))
    }
    name('Re', [1.12, 0, 0])
    if (Math.abs(scene.zero) < 1 && shown > 0.5) name('Im', [scene.zero, 1.12, 0], 15)
    ctx.globalAlpha = 1
    canvas.setAttribute('aria-label', words(scene.real ? 'The curve meets the plane on the real line' : 'The curve misses the real line; the roots are beside it'))
  }
  const turn = (dx, dy) => {
    turning++
    at = { yaw: at.yaw + dx, tilt: clamp(at.tilt + dy, 0, 1.35) }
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
  slider.addEventListener('input', () => {
    lift = Number(slider.value) / 100
    paint()
  })
  // from the front, where it is the graph they know, to the side
  if (live && !still()) {
    const mine = turning
    let t0 = 0
    const step = (now) => {
      if (!canvas.isConnected || turning !== mine) return
      t0 ||= now
      const s = clamp((now - t0 - 900) / 1500, 0, 1)
      const e = s < 0.5 ? 4 * s ** 3 : 1 - (2 - 2 * s) ** 3 / 2
      at = { yaw: FRONT.yaw + (SIDE.yaw - FRONT.yaw) * e, tilt: FRONT.tilt + (SIDE.tilt - FRONT.tilt) * e }
      paint()
      if (s < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
  new ResizeObserver(paint).observe(canvas)
  return { paint }
}
