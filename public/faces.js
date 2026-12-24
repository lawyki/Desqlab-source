// Ada and Alan (public/tutor-own.js): one flat shape each and two eyes, > <. Ada is a drop that floats and wobbles,
// Alan a shape that gains a side at a time. A face is a canvas in the page, faceHtml(who); it draws itself.
// Big ones, and one that thinks, are always alive. A small one rests between short moves, so that a mark in the
// corner costs nothing most of the time. With calm motion they stand still.
const TAU = Math.PI * 2
const TINT = { ada: '#ff9a5a', alan: '#4bd3bf' }
const EYE = '#0f1826'
const SMALL = 64 // px: below this the eyes are a little larger, and the face rests
const REST = 5200 // ms between the moves of a small one

const ease = (x) => {
  const c = Math.min(1, Math.max(0, x))
  return c * c * (3 - 2 * c)
}
const spring = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(9 * x) * (1 - x))

// a drop without weight: pushed every five seconds it swings between long, three-cornered and round
const PUSH = 5
function drop(t) {
  const k = t % PUSH
  const a = Math.exp(-k * 0.75) * ease(k / 0.18)
  const long = 0.028 * Math.sin(t * 1.7) + 0.12 * a * Math.sin(k * 6.2)
  const three = 0.03 * Math.sin(t * 1.1 + 1) + 0.06 * a * Math.sin(k * 9)
  return { r: (h) => 0.84 * (1 + long * Math.cos(2 * h) + three * Math.cos(3 * (h - t * 0.25))), low: 0, round: 0 }
}
// 3, 4, 5, 6, 7 sides and round again
const SIDES = [5, 6, 7, 3, 4]
const HOLD = 2.6
const sizeOf = (n) => (n === 3 ? 0.7 : n === 4 ? 0.66 : 0.6)
const lowOf = (n) => (n === 3 ? 0.13 : 0) // a triangle is wide further down
function polygon(n, h) {
  const s = TAU / n
  return Math.cos(Math.PI / n) / Math.cos((((h % s) + s) % s) - s / 2)
}
function sides(t) {
  const i = Math.floor(t / HOLD)
  const k = spring((t - i * HOLD) / 0.9)
  const a = SIDES[(i + SIDES.length - 1) % SIDES.length]
  const b = SIDES[i % SIDES.length]
  return {
    r: (h) => sizeOf(a) * polygon(a, h + Math.PI / 2) * (1 - k) + sizeOf(b) * polygon(b, h + Math.PI / 2) * k,
    low: lowOf(a) * (1 - k) + lowOf(b) * k,
    round: 0.5,
  }
}
// an eye is three points: ">" at rest, "|" when it looks round, "–" in a blink
const LOOK = 7.5
const eyeTime = (who, t) => (who === 'ada' ? t : t + 2.4)
function eyes(t) {
  const k = t % LOOK
  const look = ease((k - 3.4) / 0.22) * (1 - ease((k - 5.8) / 0.22))
  const wink = (s) => 1 - ease((k - s) / 0.08) * (1 - ease((k - s - 0.1) / 0.1))
  return { bend: 1 - look, tall: wink(4.7) * wink(1.6), glance: look * Math.sin((k - 3.4) * 2.6) * 0.5 }
}
// a moment at which it can stop without looking caught in the middle of something
export function calm(who, t) {
  const k = eyeTime(who, t) % LOOK
  const open = k < 1.5 || (k > 1.9 && k < 3.3) || k > 6.1
  return open && (who === 'ada' ? t % PUSH > 3.2 : t % HOLD > 1)
}
// the outline (its radius at an angle) and the eyes at a time, for the drawing and the tests
export const poseOf = (who, t) => ({ ...(who === 'ada' ? drop(t) : sides(t)), eyes: eyes(eyeTime(who, t)) })

function paint(cv, who, t, aim) {
  const css = cv.clientWidth
  const w = Math.round(css * Math.min(devicePixelRatio || 1, 2))
  if (!w) return
  if (cv.width !== w || cv.height !== w) cv.width = cv.height = w
  const g = cv.getContext('2d')
  const R = w / 2
  const { r, low, round, eyes: e } = poseOf(who, t)
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, w, w)
  g.translate(R, R)
  g.lineCap = g.lineJoin = 'round'
  g.fillStyle = g.strokeStyle = TINT[who]
  g.lineWidth = R * round
  g.beginPath()
  for (let i = 0; i < 240; i++) {
    const h = (i / 240) * TAU
    g.lineTo(r(h) * R * Math.cos(h), r(h) * R * Math.sin(h))
  }
  g.closePath()
  g.fill()
  if (round) g.stroke()
  const s = css < SMALL ? 1.18 : 1
  const x = (aim[0] * 0.1 + e.glance * 0.12) * R
  const y = (aim[1] * 0.08 - 0.02 + low) * R
  g.strokeStyle = EYE
  g.lineWidth = R * 0.105 * s
  for (const d of [-1, 1]) {
    const cx = x + d * 0.27 * R * s
    const wide = 0.085 * R * s * (e.bend + (1 - e.tall) * (1 - e.bend))
    const tall = 0.135 * R * s * e.tall
    g.beginPath()
    g.moveTo(cx + d * wide, y - tall)
    g.lineTo(cx - d * wide, y)
    g.lineTo(cx + d * wide, y + tall)
    g.stroke()
  }
}

// ---------------------------------------------------------------- the faces on the page
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still')
const all = () => document.querySelectorAll('canvas[data-face]')
const lives = new WeakMap() // canvas → { t: its own time, aim, until: it moves at least to this time, wake: when it moves again }
const mouse = [0, 0]
let running = false
let alarm = 0
let last = 0

export function faceHtml(who, cls = '') {
  setTimeout(start) // when it stands in the page
  return `<span class="own-face ${who}${cls ? ` ${cls}` : ''}"><canvas data-face="${who}" aria-hidden="true"></canvas></span>`
}
function start() {
  if (running) return
  clearTimeout(alarm)
  running = true
  last = performance.now()
  requestAnimationFrame(frame)
}
function frame(now) {
  const dt = Math.min(60, Math.max(0, now - last)) / 1000
  last = now
  let moving = false
  let next = Infinity
  for (const c of all()) {
    const size = c.clientWidth
    if (!size || (c.checkVisibility && !c.checkVisibility({ visibilityProperty: true }))) continue
    const who = c.dataset.face
    const m = lives.get(c) || { t: 0.9, aim: [0, 0], until: 2, wake: 0 }
    const fresh = !lives.has(c) || c.width !== Math.round(size * Math.min(devicePixelRatio || 1, 2))
    lives.set(c, m)
    if (still()) {
      if (fresh) paint(c, who, 1, [0, 0])
      continue
    }
    const busy = c.closest('.tu-wait')
    if (size < SMALL && !busy && m.t > m.until && calm(who, m.t)) {
      m.wake ||= now + REST
      if (now < m.wake) {
        if (fresh) paint(c, who, m.t, m.aim)
        next = Math.min(next, m.wake)
        continue
      }
      m.wake = 0
      m.until = m.t + 1.6
    }
    moving = true
    m.t += dt * (busy ? 3 : 1)
    if (size >= SMALL && mouse[0]) {
      const b = c.getBoundingClientRect()
      const x = (mouse[0] - b.left - size / 2) / 260
      const y = (mouse[1] - b.top - size / 2) / 260
      const d = Math.max(1, Math.hypot(x, y))
      const k = Math.min(1, dt * 4)
      m.aim[0] += (x / d - m.aim[0]) * k
      m.aim[1] += (y / d - m.aim[1]) * k
    }
    paint(c, who, m.t, m.aim)
  }
  if (moving) return requestAnimationFrame(frame)
  running = false
  // nothing moves: no frames at all until the next one wakes. One that is shown again meanwhile is found then too
  if (all().length && !still()) alarm = setTimeout(start, Math.min(1500, Math.max(50, next - now)))
}
if (typeof addEventListener === 'function') {
  addEventListener('pointermove', (e) => {
    mouse[0] = e.clientX
    mouse[1] = e.clientY
  }, { passive: true })
}
