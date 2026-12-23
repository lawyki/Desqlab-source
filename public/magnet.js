// The pull of Desqlab AI's mark (public/tutor.js) on a mouse that comes near. Three things answer it, each on its own
// spring, so they never move as one stiff piece:
//   the body   leans out to meet the pointer
//   the skin   bends: the side that faces the pointer swells towards it, the waist narrows
//   the dots   drift like filings, the ones nearest to the pointer the furthest
// Out of reach the hold breaks, and each swings back in its own time. At rest nothing runs and nothing is measured.
// The arithmetic is plain and tested in Node; only createMagnet touches the page.

export const REACH = 140
const R = 26 // of the button, in its own 52 x 52 box

// Where the body goes for a pointer (dx, dy) from its resting middle: further with the distance, until the hold gives
// way near the edge of its reach. [0, 0] when out of reach.
export function lean(dx, dy) {
  const d = Math.hypot(dx, dy)
  if (d >= REACH) return [0, 0]
  const k = 0.34 * (1 - (d / REACH) ** 3)
  return [dx * k, dy * k]
}
// How far the skin swells: not at all under the pointer, most when it is just outside
export function swell(dx, dy) {
  const d = Math.hypot(dx, dy)
  if (d >= REACH || d < 1) return [0, 0]
  const near = Math.min(Math.max((d - 12) / 40, 0), 1)
  const k = (13 * near * near * (3 - 2 * near) * (1 - (d / REACH) ** 4)) / d
  return [dx * k, dy * k]
}

// how much a point at the angle a faces the direction (x, y): 1 straight at it, 0 on the far side
const faces = (a, x, y, m) => ((1 + (Math.cos(a) * x + Math.sin(a) * y) / m) / 2) ** 3

// The outline of the button with the swell (bx, by), as an SVG path: a circle when it is zero
const N = 24
export function skin(bx, by) {
  const m = Math.hypot(bx, by)
  const pts = []
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI
    let x = R + (R - 0.5) * Math.cos(a)
    let y = R + (R - 0.5) * Math.sin(a)
    if (m > 0.01) {
      const w = faces(a, bx, by, m)
      const across = (Math.cos(a) * -by + Math.sin(a) * bx) / m // the waist gives what the tip takes
      const thin = -0.22 * m * across
      x += bx * w + (-by / m) * thin
      y += by * w + (bx / m) * thin
    }
    pts.push([x, y])
  }
  const at = (i) => pts[(i + N) % N]
  const c = 1 / 5.957 // makes the curve through 24 points of a circle that circle
  const f = (n) => n.toFixed(2)
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < N; i++) {
    const [a, b, e, g] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${f(b[0] + (e[0] - a[0]) * c)} ${f(b[1] + (e[1] - a[1]) * c)} ${f(e[0] - (g[0] - b[0]) * c)} ${f(e[1] - (g[1] - b[1]) * c)} ${f(e[0])} ${f(e[1])}`
  }
  return d + 'Z'
}

// A point on a spring. step() moves it on by dt seconds towards (tx, ty) and says whether it is still moving
export function spring(stiff, damp) {
  const s = { x: 0, y: 0, vx: 0, vy: 0 }
  s.step = (tx, ty, dt) => {
    const n = Math.max(1, Math.ceil(dt * 240)) // small steps: the same swing at 60 and at 144 frames
    const h = dt / n
    for (let i = 0; i < n; i++) {
      s.vx += ((tx - s.x) * stiff - s.vx * damp) * h
      s.vy += ((ty - s.y) * stiff - s.vy * damp) * h
      s.x += s.vx * h
      s.y += s.vy * h
    }
    if (Math.hypot(tx - s.x, ty - s.y) > 0.04 || Math.hypot(s.vx, s.vy) > 0.6) return true
    s.x = tx
    s.y = ty
    s.vx = s.vy = 0
    return false
  }
  return s
}

// line: what stays in place, with the mark at its right end. off(): no pull now. calm(): the line is out, so gently
export function createMagnet({ line, button, off, calm }) {
  const paths = button.querySelectorAll('.tu-skin path')
  const mid = button.querySelector('.tu-mid')
  const dots = [...button.querySelectorAll('.tu-ring circle')]
  const body = spring(210, 15)
  const swollen = spring(170, 9)
  const drift = spring(120, 8.5)
  let to = [0, 0]
  let bend = [0, 0]
  let quiet = false
  let last = 0
  let frame = 0

  function draw() {
    button.style.translate = `${body.x.toFixed(2)}px ${body.y.toFixed(2)}px`
    const d = skin(swollen.x, swollen.y)
    for (const p of paths) p.setAttribute('d', d)
    const m = Math.hypot(drift.x, drift.y)
    const move = (node, w) => (node.style.translate = m < 0.02 ? '' : `${(drift.x * w).toFixed(2)}px ${(drift.y * w).toFixed(2)}px`)
    dots.forEach((n, i) => move(n, m < 0.02 ? 0 : 0.25 + 0.75 * faces((i * Math.PI) / 3 - Math.PI / 2, drift.x, drift.y, m)))
    move(mid, 0.5)
  }
  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    const moving = [body.step(...to, dt), swollen.step(...bend, dt), drift.step(...(quiet ? [0, 0] : bend.map((v) => v * 0.42)), dt)].some(Boolean)
    draw()
    frame = moving ? requestAnimationFrame(tick) : 0
  }
  function aim(a, b, q = false) {
    to = a
    bend = b
    quiet = q
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  const resting = () => !to[0] && !to[1] && !bend[0] && !bend[1]
  const letGo = () => resting() || aim([0, 0], [0, 0])
  function pull(e) {
    if (e.pointerType !== 'mouse') return
    // most of the page is far away: nothing is measured there, nor while something is dragged
    if (e.buttons || e.clientX < innerWidth - 320 || e.clientY < innerHeight - 380 || off()) return letGo()
    const r = line.getBoundingClientRect()
    const x = e.clientX - (r.right - r.height / 2)
    const y = e.clientY - (r.top + r.height / 2)
    if (Math.hypot(x, y) >= REACH) return letGo()
    const q = calm()
    const part = q ? 0.3 : 1
    aim(lean(x, y).map((v) => v * part), swell(x, y).map((v) => v * part), q) // with the line out the ring is turned: the dots rest
  }
  window.addEventListener('pointermove', pull, { passive: true })
  document.documentElement.addEventListener('pointerleave', letGo)
  draw()
  return { letGo }
}
