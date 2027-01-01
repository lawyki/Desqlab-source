// Ada and Alan (tutor-own.js): drops on springs with two eyes. Ada floats and spins, Alan takes a shape with 3 to 6 sides.
// What a Being does only says where its drops want to be, so anything can begin in the middle of anything else.
// It has a state (rest, think, glad, hear, wait, sleep: do()) and short acts on top (ACTS: act()).
// faceHtml(who) is a canvas that draws itself. A small one that only breathes draws 30 times a second, a sleeping one
// not at all, and with calm motion they stand still.
const TAU = Math.PI * 2
const TINT = { ada: '#ff86c4', alan: '#4bd3bf' }
const NEARER = { ada: '#ffaed8', alan: '#86e6d7' } // the drop that goes round it, while it is in front
const EYE = '15 24 38'
const SMALL = 64 // px: below this the eyes are a little larger, and it is drawn less often while it only breathes
const ROOM = 1.32 // the canvas is this much wider than the face, so that it can hop and let a drop go round it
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
const LOOK = 7.5
const eyeTime = (who, t) => (who === 'ada' ? t : t + 2.4) % LOOK
const blinks = (k) => (k > 1.6 && k < 1.74) || (k > 4.7 && k < 4.84) || (k > 4.98 && k < 5.1)
// the eyes stand open for a while, then they are > < again
const awake = (who, t) => (who === 'ada' ? t : t + 7) % 19 > 9.5

// ---------------------------------------------------------------- the acts
// k goes from 0 to 1: tall (1: round), lift (up is less than 0), yaw and nod (where it looks), roll (all the way round),
// tilt, wink, eye, moon (the angle of a drop around it), and what rest() gives. The springs follow.
const wave = (k, n = 1) => Math.sin(k * n * Math.PI * 2)
const bump = (k, a, b) => Math.sin(clamp((k - a) / (b - a)) * Math.PI)
export const ACTS = {
  look: [2.4, (k) => ({ eye: 'open', yaw: wave(k) * 0.62, nod: -0.12 * bump(k, 0, 1) })],
  up: [1.7, (k) => ({ eye: 'open', nod: -0.5 * bump(k, 0, 0.9), yaw: 0.3 * bump(k, 0.1, 1) })],
  wink: [0.75, (k) => ({ eye: 'open', wink: k > 0.25 && k < 0.7 ? 1 : 0, tilt: -0.12 * bump(k, 0, 1) })],
  tilt: [1.9, (k) => ({ eye: 'open', tilt: k < 0.5 ? 0.3 : k < 0.86 ? -0.22 : 0 })],
  stretch: [2.1, (k) => ({ eye: k < 0.72 ? 'shut' : 'open', tall: k < 0.22 ? 0.86 : k < 0.62 ? 1.17 : k < 0.72 ? 0.93 : 1, nod: k > 0.22 && k < 0.62 ? -0.3 : 0 })],
  hop: [1.05, (k) => ({ eye: 'happy', tall: k < 0.2 ? 0.8 : k < 0.5 ? 1.13 : k < 0.68 ? 0.86 : 1, lift: k > 0.2 && k < 0.5 ? -0.3 : 0 })],
  roll: [1.5, (k) => ({ eye: 'open', roll: ease(k), tall: 1 - 0.07 * bump(k, 0, 1) })],
  moon: [3.6, (k) => ({ eye: 'open', swell: -0.13, moon: k * 2, yaw: 0.55 * Math.sin(k * 2 * TAU - 0.5) * bump(k, -0.15, 1.15) })],
  swing: [2.2, (k) => ({ eye: 'happy', tilt: 0.42 * wave(k, 2) * (1 - k), yaw: 0.35 * wave(k, 2) * (1 - k) })], // Ada
  shapes: [2.6, (k) => ({ eye: 'open', sides: [3, 4, 5, 6, 6][Math.floor(k * 4.99)] })], // Alan goes through them all
  halves: [1.7, (k) => (k < 0.62 ? { face: 0, drops: Array.from({ length: DROPS }, (_, i) => [(i % 2 ? 1 : -1) * 0.52, 0, i < 2 ? 0.42 : 0.3]), size: 0, melt: 0.14 } : { eye: 'happy' })], // and divides once
  // when something happens to it
  hello: [1.5, (k) => ({ eye: 'happy', tall: k < 0.14 ? 0.82 : k < 0.36 ? 1.13 : k < 0.5 ? 0.88 : 1, lift: k > 0.14 && k < 0.36 ? -0.28 : 0, tilt: k > 0.45 ? 0.26 * wave((k - 0.45) / 0.55, 2) : 0 })],
  notice: [0.8, (k) => ({ eye: 'open', tall: k < 0.35 ? 1.12 : 1, lift: k < 0.35 ? -0.1 : 0 })],
  poke: [0.9, (k) => ({ eye: k < 0.3 ? 'shut' : 'happy', tall: k < 0.2 ? 0.76 : 1, tilt: 0.16 * wave(k, 2) * (1 - k) })],
  nod: [1.1, (k) => ({ eye: 'happy', nod: 0.45 * Math.max(0, wave(k, 2)) })],
  hm: [2.3, (k) => ({ eye: 'open', tilt: 0.3 * bump(k, 0, 1.1), yaw: 0.42 * bump(k, 0, 1), nod: -0.2 })],
  wake: [1.9, (k) => ({ eye: k < 0.55 ? 'shut' : 'open', tall: k < 0.2 ? 0.86 : k < 0.52 ? 1.16 : 1, tilt: k > 0.55 ? 0.2 * wave((k - 0.55) / 0.45, 2) : 0 })],
}
const SOLO = ['look', 'up', 'wink', 'tilt', 'stretch', 'hop', 'roll', 'moon']
const IDLE = { ada: [...SOLO, 'swing'], alan: [...SOLO, 'shapes', 'halves'] }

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
// it listens: open eyes, and it swells as a voice does
function hear(who, t, spin) {
  return { ...rest(who, t, spin), eye: 'open', swell: 0.05 * Math.sin(t * 7) + 0.03 * Math.sin(t * 11.3), tilt: 0.14 * Math.sin(t * 1.1), nod: 0.12 }
}
// the answer is with the grading, which is somebody else: it waits with the student, sways a little from side to side,
// and now and then looks over (wantOf), then back at them
function wait(who, t, s, spin) {
  return { ...rest(who, t, spin), eye: 'open', tilt: 0.13 * Math.sin(s * 1.9), nod: -0.1, tall: 1 + 0.02 * Math.sin(s * 3.8) }
}
// asleep it is round and low, breathes slowly, and a small bubble goes up at times
function sleep(s) {
  const k = (s % 4.4) / 4.4
  const drops = [[0, 0.05, 0.72]]
  if (s > 2 && k > 0.4) drops[1] = [mix(0.4, 0.74, (k - 0.4) / 0.6), mix(-0.3, -1.02, (k - 0.4) / 0.6), 0.15 * bump(k, 0.4, 1.02)]
  return { drops, melt: 0.12, eye: 'shut', tall: 1 + 0.045 * wave(k), nod: 0.25 }
}
const BURST = 0.5
const GLAD = 2.1
function glad(who, t, s, spin, turn0) {
  if (s > BURST) return { ...rest(who, t, spin), eye: 'happy', stiff: 16, damp: 0.52, lift: s > 0.95 && s < 1.15 ? -0.24 : 0, tall: s > 0.95 && s < 1.15 ? 1.1 : 1 }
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
  constructor(who, t = 0.9, random = Math.random) {
    Object.assign(this, { who, t, doing: 'rest', since: t, spin: [0, 0], turn0: 0, melt: 0.3, face: 1, low: 0, puff: [0, 0], want: null, leans: 0, keys: 0, random, doingNow: null, last: [], next: t + 2.5 + random() * 3, roll: 0, moon: null, out: false, carry: [0, 0] })
    // each on a spring: how tall it is, how far up, where the ball is turned to, how it leans, one eye shut, its size
    this.body = { tall: [1, 0], lift: [0, 0], yaw: [0, 0], nod: [0, 0], tilt: [0, 0], wink: [0, 0], swell: [0, 0], tx: [0, 0], ty: [0, 0] }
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
    this.stop()
    this.doing = ''
    this.do('glad')
  }
  // one of the ACTS; one that has begun gives way only to something that happens to it
  act(name, now = true) {
    if (this.doing === 'think' || (this.doing === 'glad' && now) || (!now && this.doingNow)) return
    if (this.doing === 'sleep') this.do('rest')
    this.stop()
    this.doingNow = { name, since: this.t }
    this.last = [name, ...this.last].slice(0, 3)
  }
  stop() {
    this.doingNow = null
    this.roll = 0
    this.next = this.t + 3.2 + this.random() * 4.2
  }
  // -1 … 1 each way: where it looks; null: nowhere in particular
  look(x, y) {
    this.want = x == null ? null : [x, y]
  }
  // a key was pressed: it leans in and feels it
  key() {
    this.keys = this.t + 1.2
    this.puff[1] += 0.35
  }
  // it only breathes: a few pictures a second are enough
  calm() {
    const quick = Object.values(this.body).some((o) => Math.abs(o[1]) > 0.12)
    return (this.doing === 'rest' || this.doing === 'sleep') && !this.doingNow && !this.want && this.t - this.since > 1 && this.t > this.keys + 0.4 && !quick && Math.abs(this.puff[1]) < 0.1 && Math.abs(this.way[0] - 1) < 0.02
  }
  step(dt) {
    for (let left = Math.min(dt, 0.2); left > 1e-6; left -= TICK) this.tick(Math.min(left, TICK))
  }
  tick(h) {
    this.t += h
    if (this.doing === 'glad' && this.t - this.since > GLAD) this.do('rest')
    const { who, t, doing } = this
    const s = t - this.since
    const spin = this.spin[0]
    let g = doing === 'think' ? think(who, s, this.turn0) : doing === 'glad' ? glad(who, t, s, spin, this.turn0) : doing === 'hear' ? hear(who, t, spin) : doing === 'wait' ? wait(who, t, s, spin) : doing === 'sleep' ? sleep(s) : rest(who, t, spin)
    if (doing === 'think') this.doingNow = null
    if (doing === 'rest' && !this.doingNow && !this.want && t > this.next && t > this.keys) {
      const list = IDLE[who].filter((a) => !this.last.includes(a))
      this.act(list[Math.floor(this.random() * list.length)])
    }
    if (this.doingNow) {
      const [name, since] = [this.doingNow.name, this.doingNow.since]
      const [len, at] = ACTS[name]
      if (t - since >= len) this.stop()
      else {
        g = { ...g, ...at((t - since) / len) }
        if (g.size === 0) g.sides = 0
        this.roll = (g.roll || 0) * TAU
      }
    }
    // the drop that goes round it is the last one, so that it never takes one the body needs
    this.moon = g.moon == null ? null : g.moon * TAU - Math.PI / 2
    if (this.moon != null) {
      const out = ease(bump(g.moon, 0, 2) * 2.6)
      const z = Math.sin(this.moon) // 1: nearest
      g.drops[DROPS - 1] = [Math.cos(this.moon) * mix(0.4, 1.03, out), (0.2 * z - 0.12) * out, mix(0.14, 0.19 * (1 + 0.28 * z), out)]
      this.out = out > 0.97
    }
    // carried: some of it is left behind
    const drag = Math.hypot(...this.carry)
    if (drag > 0.05 && doing !== 'think') g.drops[DROPS - 2] = [-this.carry[0] * 0.55, -this.carry[1] * 0.55, 0.4]
    const near = (from, goal, w) => from + (goal - from) * (1 - Math.exp(-w * h))
    if (g.turn != null) {
      this.spin[1] += (110 * (g.turn - this.spin[0]) - 14 * this.spin[1]) * h
    } else this.spin[1] = near(this.spin[1], g.drift || 0, 4)
    this.spin[0] += this.spin[1] * h
    const [w, z] = [g.stiff || 11, g.damp || 0.62]
    this.drops.forEach((d, i) => {
      const goal = g.drops[i] || [0, 0, 0.16] // waiting inside the body
      const moon = this.moon != null && i === DROPS - 1
      d.forEach((o, j) => pull(o, goal[j], moon ? 26 : w, moon ? 1 : z, h))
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
    const typing = t < this.keys
    const at = this.want && !this.doingNow?.name.match(/roll|moon/) ? this.want : null
    const b = this.body
    pull(b.tall, g.tall ?? 1, 17, 0.56, h)
    pull(b.lift, g.lift || 0, 15, 0.6, h)
    // acts one after another add up: it still stays inside its picture
    b.tall[0] = clamp(b.tall[0], 0.72, 1.2)
    b.lift[0] = clamp(b.lift[0], -0.24, 0.1)
    pull(b.yaw, at ? at[0] * 0.62 : g.yaw || 0, 13, 0.8, h)
    pull(b.nod, at ? at[1] * 0.5 : g.nod || 0, 13, 0.8, h)
    pull(b.tilt, g.tilt || 0, 13, 0.55, h)
    pull(b.wink, g.wink || 0, 34, 0.9, h)
    pull(b.swell, (g.swell || 0) + (at ? 0.05 : 0) + (doing === 'rest' ? 0.022 * Math.sin(t * 1.7) : 0), 20, 0.7, h)
    pull(b.tx, at ? at[0] : 0, 9, 0.8, h)
    pull(b.ty, at ? at[1] : 0, 9, 0.8, h)
    this.leans = near(this.leans, typing ? 0.09 : 0.04, 9)
    const shut = doing === 'think' || (blinks(eyeTime(who, t)) && doing !== 'glad' && !this.doingNow)
    const shape = EYES[shut ? 'shut' : g.eye || (at || typing || awake(who, t) ? 'open' : 'squeeze')]
    this.eyes.forEach((p, i) => p.forEach((o, j) => pull(o, shape[i][j], shut ? 60 : 30, 0.8, h)))
  }
  // how far a point is from the outline (less than 0: inside), as a function made once for each picture
  field() {
    const angle = this.spin[0] + this.body.tilt[0] * 0.6
    const [c, s] = [Math.cos(angle), Math.sin(angle)]
    const big = 1 + clamp(this.puff[0] * 0.35, -0.08, 0.08) + this.body.swell[0]
    const [tall, lift] = [this.body.tall[0], this.body.lift[0]]
    const [lx, ly] = [this.body.tx[0] * this.leans, this.body.ty[0] * this.leans]
    const drops = this.drops.map(([x, y, r], i) => {
      if ((this.moon != null && i === DROPS - 1) || (this.doing === 'sleep' && i === 1)) return [x[0], y[0], Math.max(0.001, r[0])] // not turned with the body
      return [x[0] * c - y[0] * s + lx, x[0] * s + y[0] * c + ly, Math.max(0.001, r[0] * big)]
    })
    if (this.moon != null && this.out) drops.pop() // on its own: paint() draws it
    const k = this.melt
    const size = this.size[0] * big
    const [from, to] = this.sides
    const way = this.way[0]
    return (x0, y0) => {
      const x = x0 * tall
      const y = (y0 - lift) / tall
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

// The outline: closed lines of points in the square -half … half, found on a grid of n by n cells (marching squares).
// Inside is on the left of a line, so a hole goes the other way round.
export function outline(field, n, half = ROOM) {
  const N = n + 1
  const at = (i) => ((i / n) * 2 - 1) * half
  const v = new Float64Array(N * N)
  // four by four points at a time: far from the outline their middle speaks for all of them
  const far = (3.7 * 2 * half) / n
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
  const R = w / 2 / ROOM
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.clearRect(0, 0, w, w)
  g.translate(w / 2, w / 2)
  const body = new Path2D()
  for (const line of outline(b.field(), clamp(Math.round(w / 3), 56, 120))) {
    line.forEach(([x, y], i) => (i ? body.lineTo(x * R, y * R) : body.moveTo(x * R, y * R))) // each drop is a line of its own
    body.closePath()
  }
  // the drop that goes round it: behind the body, or in front of the eyes
  const front = b.moon != null && Math.sin(b.moon) > 0
  const moon = () => {
    const [x, y, r] = b.drops[DROPS - 1]
    g.fillStyle = front ? NEARER[b.who] : TINT[b.who]
    g.beginPath()
    g.arc(x[0] * R, y[0] * R, Math.max(0, r[0]) * R, 0, TAU)
    g.fill()
  }
  if (b.moon != null && b.out && !front) moon()
  g.fillStyle = TINT[b.who]
  g.fill(body)
  if (b.face < 0.02) return
  const { tall, lift, yaw, nod, tilt, wink, tx, ty } = b.body
  const size = (css < SMALL * ROOM ? 1.18 : 1) * mix(0.6, 1, b.face)
  g.save()
  g.clip(body) // an eye that goes round the side goes behind it
  g.translate((b.drops[0][0][0] + tx[0] * b.leans) * R, ((b.drops[0][1][0] + ty[0] * b.leans - 0.02 + b.low) * tall[0] + lift[0]) * R)
  g.rotate(tilt[0])
  g.lineCap = g.lineJoin = 'round'
  g.lineWidth = R * 0.105 * size
  // the body is a ball: an eye has a place on it, and turns away with it
  const ball = b.who === 'ada' ? 0.74 : 0.64
  const apart = Math.asin((0.27 * size) / ball)
  const y0 = Math.sin(clamp(nod[0], -0.8, 0.8)) * ball * 0.62
  for (const d of [-1, 1]) {
    const angle = d * apart + yaw[0] + b.roll
    const wide = Math.cos(angle) / Math.cos(apart)
    if (wide < 0.04) continue
    g.strokeStyle = `rgb(${EYE} / ${b.face * clamp(wide * 4)})`
    const shut = d < 0 ? wink[0] : 0
    g.beginPath()
    b.eyes.forEach(([x, y], i) => {
      const [u, v] = [mix(x[0], EYES.shut[i][0], shut), mix(y[0], EYES.shut[i][1], shut)]
      g.lineTo((Math.sin(angle) * ball + (d * u * size * Math.min(wide, 1.1)) / tall[0]) * R, (y0 + v * size * tall[0]) * R)
    })
    g.stroke()
  }
  g.restore()
  if (b.out && front) moon()
}

// ---------------------------------------------------------------- the faces on the page
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('dq-still')
const all = () => document.querySelectorAll('canvas[data-face]')
// canvas → { b: its Being, seen: whether it was shown the last time, at: where it was, over: the pointer is on it }
const lives = new WeakMap()
const mouse = { x: 0, y: 0, at: -1e9, touch: false } // the pointer, and when it last moved
const glance = { on: null, until: 0, last: -1e9 } // the student writes in an answer: it looks there for a moment
const SLOW = 33 // ms between the pictures of one that only breathes
const TIRED = 100e3 // ms without anybody: it falls asleep
const DEEP = 45e3 // and later it stops altogether
const NEAR = 190 // px: a small one follows a pointer this near
let running = false
let alarm = 0
let last = 0
let used = 0 // when somebody last did something

export function faceHtml(who, cls = '') {
  setTimeout(start) // when it stands in the page
  return `<span class="own-face ${who}${cls ? ` ${cls}` : ''}"><canvas data-face="${who}" aria-hidden="true"></canvas></span>`
}
function start() {
  if (running) return
  clearTimeout(alarm)
  running = true
  requestAnimationFrame(frame)
}
const each = (what, root = document) => {
  if (still()) return
  for (const c of all()) if (root.contains(c) && lives.has(c)) what(lives.get(c).b, c)
  start()
}
// something went right: every face on the page bursts into drops and comes together again
export const cheer = () => each((b) => b.cheer())
// the points are here: it looks at them with the student
export const lookOver = (on) => (Object.assign(glance, { on, until: performance.now() + 1800 }), start())
// an answer has arrived: 'glad' when it holds, 'hm' with something to look at again, or else 'nod'. root: the chat it arrived in
export const react = (how, root) => each((b) => (how === 'glad' ? b.cheer() : (b.do('rest'), b.act(how))), root)

// what the page around it is doing
function stateOf(c, b, small, now) {
  if (c.closest('.tu-wait')) return 'think'
  if (b.doing === 'glad') return 'glad'
  if ((c.closest('.tutor') || document).querySelector('.tu-field.hearing:not(.noting)')) return 'hear'
  if (small && document.querySelector('#tab-grade .gw')?.checkVisibility?.()) return 'wait'
  return now - used > TIRED ? 'sleep' : 'rest'
}
// where to look, or nothing in particular
function wantOf(r, small, now) {
  const [x, y] = [r.left + r.width / 2, r.top + r.height / 2]
  const to = (px, py, far) => {
    const [u, v] = [(px - x) / far, (py - y) / far]
    const d = Math.max(1, Math.hypot(u, v))
    return [u / d, v / d]
  }
  if (now - mouse.at < (small ? 2600 : 6000) && (!small || Math.hypot(mouse.x - x, mouse.y - y) < NEAR)) return to(mouse.x, mouse.y, small ? 90 : 260)
  if (small && now % 4600 < 1500) {
    const e = document.querySelector('#tab-grade .gw .gw-ring')?.getBoundingClientRect()
    if (e?.width) return to(e.left + e.width / 2, e.top + e.height / 2, 260)
  }
  if (now < glance.until && glance.on?.isConnected) {
    const e = glance.on.getBoundingClientRect()
    return to(e.left + e.width / 2, Math.min(e.bottom, innerHeight), 260)
  }
  return []
}
function frame(now) {
  const dt = Math.min(60, Math.max(0, now - last)) / 1000
  last = now
  let quick = false
  let slow = false
  for (const c of all()) {
    const size = c.clientWidth / ROOM
    let m = lives.get(c)
    if (!size || (c.checkVisibility && !c.checkVisibility({ visibilityProperty: true }))) {
      if (m) m.seen = m.at = null
      continue
    }
    const fresh = !m || c.width !== Math.round(c.clientWidth * Math.min(devicePixelRatio || 1, 2))
    if (!m) lives.set(c, (m = { b: new Being(c.dataset.face), seen: null, at: null, over: false }))
    const { b } = m
    if (still()) {
      if (fresh || b.doing !== 'rest' || b.doingNow) paint(c, (m.b = new Being(b.who)))
      continue
    }
    const small = size < SMALL
    const r = c.getBoundingClientRect()
    const state = stateOf(c, b, small, now)
    if (b.doing === 'sleep' && state === 'rest') b.act('wake')
    else b.do(state)
    // the chat was opened, or it stands here for the first time
    if (!m.seen && m.seen !== undefined && !c.closest('.tu-wait, .own-fly')) b.act('hello', false)
    m.seen = now
    // asleep for long: nothing is drawn any more
    if (b.doing === 'sleep' && now - used > TIRED + DEEP && !fresh) continue
    b.look(...wantOf(r, small, now))
    // it is carried, or springs back to its edge
    if (m.at && dt > 0) {
      const v = [(r.left - m.at[0]) / size / dt / 9, (r.top - m.at[1]) / size / dt / 9]
      const d = Math.max(1, Math.hypot(...v))
      b.carry = small && c.closest('.tu-bubble') ? v.map((x, i) => mix(b.carry[i], x / d, 0.3)) : [0, 0]
    }
    m.at = [r.left, r.top]
    b.step(dt)
    paint(c, b)
    if (small && b.calm() && Math.hypot(...b.carry) < 0.05) slow = true
    else quick = true
  }
  if (quick) return requestAnimationFrame(frame)
  running = false
  // one that only breathes waits a little for its next picture. With none on the page there is nothing to do but to
  // look now and then whether one is shown again
  if (!still() && all().length) alarm = setTimeout(start, slow ? SLOW - 8 : 700)
}
if (typeof addEventListener === 'function') {
  const on = (type, f) => addEventListener(type, f, { passive: true, capture: true })
  const here = () => {
    const slept = performance.now() - used > TIRED
    used = performance.now()
    if (slept) start()
  }
  const faceOf = (e) => e.target.closest?.('.tu-bubble, .tu-who, .own-face, .own-stage label')?.querySelector('canvas[data-face]')
  on('pointermove', (e) => {
    here()
    Object.assign(mouse, { x: e.clientX, y: e.clientY, at: used })
  })
  for (const type of ['keydown', 'wheel', 'scroll', 'visibilitychange']) on(type, here)
  // the pointer comes to it: it notices. Fingers have no hover
  on('pointerover', (e) => {
    if (e.pointerType === 'touch' || still()) return
    const c = faceOf(e)
    if (!c || !lives.has(c) || faceOf({ target: e.relatedTarget || {} }) === c) return
    lives.get(c).b.act('notice', false)
    start()
  })
  // pressed: it gives way like a drop, and three times quickly makes it burst
  let pokes = []
  on('pointerdown', (e) => {
    here()
    const c = faceOf(e)
    if (!c || !lives.has(c) || still()) return
    pokes = [...pokes.filter((t) => used - t < 1400), used]
    if (pokes.length > 2) lives.get(c).b.cheer((pokes = []))
    else lives.get(c).b.act('poke')
    start()
  })
  on('input', (e) => {
    here()
    if (still()) return
    // it leans in while the student writes to it, and looks up when they begin to write an answer
    if (e.target.closest?.('.tu-write')) return each((b) => b.key(), e.target.closest('.tutor') || document)
    const host = e.target.closest?.('.editor-host')
    if (!host) return
    if (used - glance.last > 15e3) Object.assign(glance, { on: host, until: used + 1500 })
    glance.last = used
  })
}
