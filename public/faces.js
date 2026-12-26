// Ada and Alan (public/tutor-own.js): a drop of water each and two eyes, > <. Ada is a drop that floats and wobbles,
// Alan one that takes a shape with 3, 4, 5, 6 sides. While they think the drop comes apart: Ada's drops spin like a
// skater, faster when they are pulled in, and Alan counts, one drop dividing at a time. A Being is a handful of round
// drops on springs; what it does only says where they want to be, so anything can begin in the middle of anything else.
// A face is a canvas in the page, faceHtml(who); it draws itself. Big ones, and one that thinks, are always alive. A
// small one rests between short moves, so that a mark in the corner costs nothing most of the time. With calm motion
// they stand still.
const TAU = Math.PI * 2
const TINT = { ada: '#ff86c4', alan: '#4bd3bf' }
const EYE = '15 24 38'
const SMALL = 64 // px: below this the eyes are a little larger, and the face rests
const REST = 5200 // ms between the moves of a small one
const DROPS = 7 // 0 is the body, the others come out of it
const TICK = 1 / 240

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const ease = (x) => {
  const c = clamp(x)
  return c * c * (3 - 2 * c)
}
const mix = (a, b, k) => a + (b - a) * k

// ---------------------------------------------------------------- the eyes
// an eye is three points; this is the right one, the left is its mirror image
const EYES = {
  squeeze: [[0.085, -0.13], [-0.085, 0], [0.085, 0.13]],
  open: [[0, -0.13], [0, 0], [0, 0.13]],
  happy: [[-0.115, 0.055], [0, -0.07], [0.115, 0.055]],
  shut: [[-0.105, 0], [0, 0.012], [0.105, 0]],
}
// now and then it looks round by itself, and it blinks
const LOOK = 7.5
const eyeTime = (who, t) => (who === 'ada' ? t : t + 2.4) % LOOK
const looksRound = (k) => k > 3.4 && k < 5.8
const blinks = (k) => (k > 1.6 && k < 1.74) || (k > 4.7 && k < 4.84)

// ---------------------------------------------------------------- where the drops want to be
// → { drops: [x, y, radius] each, sides: Alan's shape, melt: how far two drops reach for each other, face: 0 without
//     eyes, turn: the angle to stand at, or drift: how fast to turn, stiff and damp: the springs }
const PUSH = 5 // s between the pushes that make Ada swing
const HOLD = 2.6 // s that Alan keeps a shape
const COUNT = 5 // turns in five steps while he counts
const SIDES = [5, 6, 3, 4]
// the sides, how far one is from the middle, how round the corners are
const SHAPE = { 3: [0.24, 0.3], 4: [0.33, 0.3], 5: [0.38, 0.29], 6: [0.45, 0.24] }
const BEAT = 0.66
const PARTS = [2, 3, 4, 5, 6, 1]
const PART = { 1: [0.66, 0], 2: [0.42, 0.45], 3: [0.35, 0.53], 4: [0.3, 0.58], 5: [0.265, 0.62], 6: [0.235, 0.64] } // radius, distance
const ring = (i, n, d) => [Math.cos((i / n) * TAU - Math.PI / 2) * d, Math.sin((i / n) * TAU - Math.PI / 2) * d]

function rest(who, t, spin) {
  if (who === 'alan') {
    const n = SIDES[Math.floor(t / HOLD) % SIDES.length]
    // a triangle is wide further down
    return { drops: [[0, 0, 0.5]], sides: n, melt: 0.2, low: n === 3 ? 0.1 : 0, turn: Math.round(spin / (TAU / n)) * (TAU / n) }
  }
  const k = t % PUSH
  const push = Math.exp(-k * 0.9) * ease(k / 0.2)
  const drops = [[0, 0.02 * Math.sin(t * 1.3), 0.7]]
  for (let i = 0; i < 3; i++) {
    const a = t * (0.35 + i * 0.09) + (i / 3) * TAU
    const d = 0.33 + 0.05 * Math.sin(t * 1.4 + i * 2) + 0.12 * push * Math.sin(k * 6 + i * 2.1)
    drops.push([Math.cos(a) * d, Math.sin(a) * d, 0.42])
  }
  return { drops, melt: 0.34 }
}
function think(who, s, turn0) {
  const drops = []
  if (who === 'alan') {
    const j = Math.floor(s / BEAT)
    const n = PARTS[j % PARTS.length]
    const [r, d] = PART[n]
    // the ones that are not out yet wait inside the last one, so the next is a division
    for (let i = 0; i < DROPS; i++) drops.push([...ring(Math.min(i, n - 1), n, d), i < n ? r : r * 0.7])
    return { drops, melt: n === 1 ? 0.3 : 0.16, face: 0, turn: turn0 + ((j + 1) * TAU) / COUNT, stiff: 15 }
  }
  const k = 0.5 - 0.5 * Math.cos(s * 2.6 + 0.9) // 0: pulled in, 1: let go
  const d = mix(0.27, 0.66, ease(k))
  for (let i = 0; i < DROPS; i++) drops.push([...ring(i, 5, d * (1 + 0.07 * Math.sin((i / 5) * TAU * 2 + s * 3))), mix(0.33, 0.235, k) * (i < 5 ? 1 : 0.6)])
  return { drops, melt: mix(0.3, 0.14, k), face: 0, drift: 0.62 / (d * d + 0.05), stiff: 16, damp: 0.7 }
}
const BURST = 0.5
const GLAD = 2.1
function glad(who, t, s, spin, turn0) {
  if (s > BURST) return { ...rest(who, t, spin), eye: 'happy', stiff: 16, damp: 0.52 }
  const drops = []
  for (let i = 0; i < DROPS; i++) drops.push([...ring(i, 6, 0.65), i < 6 ? 0.22 : 0.12])
  return { drops, melt: 0.14, face: 0, eye: 'happy', turn: turn0 + TAU / 3, stiff: 17, damp: 0.7 }
}

// ---------------------------------------------------------------- one of them
// a value on a spring: [where it is, how fast it goes]
const pull = (o, goal, w, z, h) => {
  o[1] += (w * w * (goal - o[0]) - 2 * z * w * o[1]) * h
  o[0] += o[1] * h
}
export class Being {
  constructor(who, t = 0.9) {
    Object.assign(this, { who, t, doing: 'rest', since: t, spin: [0, 0], turn0: 0, melt: 0.3, face: 1, low: 0, puff: [0, 0], aim: [0, 0], want: [0, 0], leans: 0, near: 0, keys: 0 })
    const g = rest(who, t, 0)
    this.drops = Array.from({ length: DROPS }, (_, i) => (g.drops[i] || [0, 0, 0.16]).map((v) => [v, 0]))
    this.eyes = EYES.squeeze.map((p) => p.map((v) => [v, 0]))
    this.sides = [g.sides || 3, g.sides || 3] // from … to
    this.way = [1, 0] // how far on the way
    this.size = [g.sides ? 1 : 0, 0] // of the shape
    this.low = g.low || 0
  }
  do(what) {
    if (what === this.doing) return
    this.doing = what
    this.since = this.t
    this.turn0 = Math.round(this.spin[0] / (TAU / COUNT)) * (TAU / COUNT)
  }
  cheer() {
    this.doing = ''
    this.do('glad')
  }
  // -1 … 1 each way: where it looks
  look(x, y) {
    this.want = [x, y]
  }
  // a key was pressed: it leans in and feels it
  key() {
    this.keys = this.t + 1.2
    this.puff[1] += 0.35
  }
  // a moment at which it can stop without looking caught in the middle of something
  calm() {
    const k = eyeTime(this.who, this.t)
    const eyesStill = !looksRound(k) && !(k > 1.5 && k < 2) && !(k > 5.7 && k < 6.2)
    const settled = this.who === 'ada' ? this.t % PUSH > 3.2 : this.t % HOLD > 1
    return this.doing === 'rest' && this.t - this.since > 1 && this.t > this.keys + 0.4 && eyesStill && settled
  }
  step(dt) {
    for (let left = Math.min(dt, 0.2); left > 1e-6; left -= TICK) this.tick(Math.min(left, TICK))
  }
  tick(h) {
    this.t += h
    if (this.doing === 'glad' && this.t - this.since > GLAD) this.do('rest')
    const { who, t, doing } = this
    const s = t - this.since
    const g = doing === 'think' ? think(who, s, this.turn0) : doing === 'glad' ? glad(who, t, s, this.spin[0], this.turn0) : rest(who, t, this.spin[0])
    const near = (from, goal, w) => from + (goal - from) * (1 - Math.exp(-w * h))
    if (g.turn != null) {
      this.spin[1] += (110 * (g.turn - this.spin[0]) - 14 * this.spin[1]) * h
    } else this.spin[1] = near(this.spin[1], g.drift || 0, 4)
    this.spin[0] += this.spin[1] * h
    const [w, z] = [g.stiff || 11, g.damp || 0.62]
    this.drops.forEach((d, i) => {
      const goal = g.drops[i] || [0, 0, 0.16] // waiting inside the body
      d.forEach((o, j) => pull(o, goal[j], w, z, h))
    })
    if (g.sides && g.sides !== this.sides[1]) {
      this.sides = [this.size[0] < 0.05 ? g.sides : this.sides[1], g.sides]
      this.way[0] = 0
    }
    pull(this.way, 1, 11, 0.6, h)
    pull(this.size, g.sides ? 1 : 0, g.stiff || 13, g.sides ? z : 1, h)
    pull(this.puff, 0, 16, 0.4, h)
    this.melt = near(this.melt, g.melt, 9)
    // the eyes close before it comes apart, and open when the body is back in the middle
    const home = Math.hypot(this.drops[0][0][0], this.drops[0][1][0]) < 0.26
    const seen = home ? g.face ?? 1 : 0
    this.face = near(this.face, seen, seen ? 9 : 26)
    this.low = near(this.low, g.low || 0, 9)
    const k = eyeTime(who, t)
    const typing = t < this.keys
    const at = Math.hypot(...this.want) > 0.05
    const own = !at && doing === 'rest' && looksRound(k)
    this.aim[0] = near(this.aim[0], at ? this.want[0] : own ? Math.sin((k - 3.4) * 2.6) * 0.75 : 0, 9)
    this.aim[1] = near(this.aim[1], at ? this.want[1] : 0, 9)
    this.leans = near(this.leans, typing ? 0.09 : 0.03, 9)
    const shut = doing === 'think' || (blinks(k) && doing !== 'glad')
    const shape = EYES[g.eye || (shut ? 'shut' : at || own || typing ? 'open' : 'squeeze')]
    this.eyes.forEach((p, i) => p.forEach((o, j) => pull(o, shape[i][j], shut ? 60 : 30, 0.8, h)))
  }
  // how far a point is from the outline (less than 0: inside), as a function made once for each picture
  field() {
    const [c, s] = [Math.cos(this.spin[0]), Math.sin(this.spin[0])]
    const big = 1 + this.puff[0] * 0.35
    const [lx, ly] = [this.aim[0] * this.leans, this.aim[1] * this.leans]
    const drops = this.drops.map(([x, y, r]) => [x[0] * c - y[0] * s + lx, x[0] * s + y[0] * c + ly, Math.max(0.001, r[0] * big)])
    const k = this.melt
    const size = this.size[0] * big
    const [from, to] = this.sides
    const way = this.way[0]
    return (x, y) => {
      let d = 9
      const join = (e) => {
        const m = Math.max(k - Math.abs(d - e), 0) / k
        d = Math.min(d, e) - m * m * k * 0.25
      }
      for (const [a, b, r] of drops) join(Math.hypot(x - a, y - b) - r)
      if (size > 0.03) {
        const [u, v] = [(x - lx) / size, (y - ly) / size]
        const [p, q] = [u * c + v * s, v * c - u * s]
        join(mix(toSide(p, q, from), toSide(p, q, to), way) * size)
      }
      return d
    }
  }
}
// the distance to a shape of n equal sides with round corners, one corner up
function toSide(x, y, n) {
  const [far, round] = SHAPE[n]
  const s = TAU / n
  const a = Math.atan2(y, x) + Math.PI / 2
  const b = a - Math.floor(a / s) * s - s / 2
  const l = Math.hypot(x, y)
  const u = l * Math.cos(b) - far
  const v = Math.max(l * Math.abs(Math.sin(b)) - Math.tan(s / 2) * far, 0)
  return (u > 0 || v > 0 ? Math.hypot(Math.max(u, 0), v) : u) - round
}

// The outline: closed lines of points in the square -1 … 1, found on a grid of n by n cells (marching squares).
// Inside is on the left of a line, so a hole goes the other way round.
export function outline(field, n) {
  const N = n + 1
  const at = (i) => (i / n) * 2 - 1
  const v = new Float64Array(N * N)
  // four by four points at a time: far from the outline their middle speaks for all of them
  const far = (3.5 * 2) / n
  for (let J = 0; J < N; J += 4) {
    for (let I = 0; I < N; I += 4) {
      const d = field(at(I + 1.5), at(J + 1.5))
      for (let j = J; j < Math.min(J + 4, N); j++) for (let i = I; i < Math.min(I + 4, N); i++) v[j * N + i] = Math.abs(d) > far ? d : field(at(i), at(j))
    }
  }
  // the edge of the square is always outside, so that every line closes
  for (let i = 0; i < N; i++) for (const p of [i, n * N + i, i * N, i * N + n]) v[p] = Math.max(v[p], 1e-6)
  // the point on an edge of the grid: 2 * place for the one to the right, + 1 for the one down
  const point = (e) => {
    const p = e >> 1
    const [i, j] = [p % N, Math.floor(p / N)]
    const a = v[p]
    const k = a / (a - v[p + (e & 1 ? N : 1)])
    return e & 1 ? [at(i), at(j + k)] : [at(i + k), at(j)]
  }
  const next = new Map()
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const p = j * N + i
      const inside = [v[p] < 0, v[p + 1] < 0, v[p + N + 1] < 0, v[p + N] < 0] // clockwise from the top left
      if (inside[0] === inside[1] && inside[1] === inside[2] && inside[2] === inside[3]) continue
      const edge = [2 * p, 2 * (p + 1) + 1, 2 * (p + N), 2 * p + 1]
      const outs = [] // edges where the way round the cell leaves the inside, and where it comes back in
      const ins = []
      for (let c = 0; c < 4; c++) if (inside[c] !== inside[(c + 1) % 4]) (inside[c] ? outs : ins).push(c)
      // two corners across from each other: the middle says whether they hang together
      const joined = outs.length > 1 && field(at(i + 0.5), at(j + 0.5)) < 0
      for (const o of outs) {
        const back = (c) => (joined ? c - o + 4 : o - c + 4) % 4
        const c = ins.length > 1 ? ins.reduce((a, b) => (back(a) < back(b) ? a : b)) : ins[0]
        next.set(edge[o], edge[c])
      }
    }
  }
  const lines = []
  while (next.size) {
    const line = []
    let e = next.keys().next().value
    while (next.has(e)) {
      line.push(point(e))
      const to = next.get(e)
      next.delete(e)
      e = to
    }
    lines.push(line)
  }
  return lines
}

function paint(cv, b) {
  const css = cv.clientWidth
  const w = Math.round(css * Math.min(devicePixelRatio || 1, 2))
  if (!w) return
  if (cv.width !== w || cv.height !== w) cv.width = cv.height = w
  const g = cv.getContext('2d')
  const R = w / 2
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, w, w)
  g.translate(R, R)
  g.fillStyle = TINT[b.who]
  g.beginPath()
  for (const line of outline(b.field(), clamp(Math.round(w / 3), 48, 108))) {
    line.forEach(([x, y], i) => (i ? g.lineTo(x * R, y * R) : g.moveTo(x * R, y * R))) // each drop is a line of its own
    g.closePath()
  }
  g.fill()
  if (b.face < 0.02) return
  const size = (css < SMALL ? 1.18 : 1) * mix(0.6, 1, b.face)
  g.translate((b.drops[0][0][0] + b.aim[0] * (0.12 + b.leans)) * R, (b.drops[0][1][0] + b.aim[1] * (0.08 + b.leans) - 0.02 + b.low) * R)
  g.lineCap = g.lineJoin = 'round'
  g.lineWidth = R * 0.105 * size
  g.strokeStyle = `rgb(${EYE} / ${b.face})`
  for (const d of [-1, 1]) {
    g.beginPath()
    for (const [x, y] of b.eyes) g.lineTo(d * (0.27 + x[0]) * size * R, y[0] * size * R)
    g.stroke()
  }
}

// ---------------------------------------------------------------- the faces on the page
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still')
const all = () => document.querySelectorAll('canvas[data-face]')
const lives = new WeakMap() // canvas → { b: its Being, until: it moves at least to this time, wake: when it moves again }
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
// something went right: every face on the page bursts into drops and comes together again
export function cheer() {
  if (still()) return
  for (const c of all()) lives.get(c)?.b.cheer()
  start()
}
function frame(now) {
  const dt = Math.min(60, Math.max(0, now - last)) / 1000
  last = now
  let moving = false
  let next = Infinity
  for (const c of all()) {
    const size = c.clientWidth
    if (!size || (c.checkVisibility && !c.checkVisibility({ visibilityProperty: true }))) continue
    let m = lives.get(c)
    const fresh = !m || c.width !== Math.round(size * Math.min(devicePixelRatio || 1, 2))
    if (!m) lives.set(c, (m = { b: new Being(c.dataset.face), until: 2, wake: 0 }))
    const { b } = m
    if (still()) {
      if (fresh || b.doing !== 'rest') paint(c, (m.b = new Being(b.who)))
      continue
    }
    if (c.closest('.tu-wait')) b.do('think')
    if (size < SMALL && b.t > m.until && b.calm()) {
      m.wake ||= now + REST
      if (now < m.wake) {
        if (fresh) paint(c, b)
        next = Math.min(next, m.wake)
        continue
      }
      m.wake = 0
      m.until = b.t + 1.6
    }
    m.wake = 0
    moving = true
    if (size >= SMALL && mouse[0]) {
      const r = c.getBoundingClientRect()
      const x = (mouse[0] - r.left - size / 2) / 260
      const y = (mouse[1] - r.top - size / 2) / 260
      const d = Math.max(1, Math.hypot(x, y))
      b.look(x / d, y / d)
    }
    b.step(dt)
    paint(c, b)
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
  // it leans in while the student writes to it
  addEventListener('input', (e) => {
    if (!e.target.closest?.('.tu-write') || still()) return
    for (const c of all()) lives.get(c)?.b.key()
    start()
  }, { passive: true })
}
