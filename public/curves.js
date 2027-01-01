// Curves that something draws: the cardioid and its relatives (public/curvesui.js shows them). No DOM: shared by the
// browser and the tests.
//
//   rolling(k, d, inside)   a pen on a wheel that rolls round a circle. The wheel's radius is 1, the circle's is k, the
//                           pen stands d from the wheel's centre (1: on its rim)
//   chords(m, n)            n points on a circle, a line from point j to point m·j. The lines touch the curve
//   polar(src)              r as a function of the angle θ, written by hand
//
// Each gives { end, closed, at(t) -> [x, y] }: t runs from 0 to end (an angle in radians), and at() is where the pen is.
//
// The lines j → m·j touch the curve of a wheel with k = m − 1. The body of the Mandelbrot set is the cardioid itself
// (c = z − z² with |2z| < 1), and that of z^(k+1) + c the curve with k cusps; bodyScale(k) carries one onto the other.

import * as C from './cplx.js'

const TAU = 2 * Math.PI
const gcd = (a, b) => (b ? gcd(b, a % b) : a)
// k comes in tenths: 2,5 -> [5, 2]
export function ratio(k) {
  const a = Math.round(k * 10)
  const g = gcd(a, 10)
  return [a / g, 10 / g]
}
const near = (a, b) => Math.abs(a - b) < 1e-9

// ---------------------------------------------------------------- a wheel on a circle
export function rolling(k, d = 1, inside = false) {
  const [cusps, turns] = ratio(k)
  const way = inside ? k - 1 : k + 1 // how far the wheel's centre is from the middle
  const spin = inside ? -way : way // how fast the pen turns about it
  const sign = inside ? 1 : -1 // at t = 0 the pen is where the wheel touches
  const at = (t) => [way * Math.cos(t) + sign * d * Math.cos(spin * t), way * Math.sin(t) + sign * d * Math.sin(spin * t)]
  const end = TAU * turns
  const rim = near(d, 1)
  const speed = (t) => Math.hypot(way * Math.sin(t) + sign * d * spin * Math.sin(spin * t), way * Math.cos(t) + sign * d * spin * Math.cos(spin * t))
  return {
    end,
    turns,
    closed: true,
    cusps: rim && way > 0 ? cusps : 0,
    at,
    centre: (t) => [way * Math.cos(t), way * Math.sin(t)],
    pen: (t) => spin * t + (inside ? 0 : Math.PI), // the direction from the wheel's centre to the pen
    reach: inside ? Math.max(k, way + d) : Math.max(k + 2, k + 1 + d),
    length: rim ? 8 * way * turns : integral(speed, end, 720 * turns),
    // in units of π, where the curve does not cross itself
    area: rim && turns === 1 ? (inside ? (k - 1) * (k - 2) : (k + 1) * (k + 2)) : null,
  }
}
// Simpson's rule (n even)
function integral(f, end, n) {
  let s = f(0) + f(end)
  for (let j = 1; j < n; j++) s += (j % 2 ? 4 : 2) * f((end * j) / n)
  return (s * end) / n / 3
}
export function rollingName(k, d, inside) {
  if (near(d, 0)) return 'Circle'
  const rim = near(d, 1)
  if (inside) {
    if (near(k, 2)) return rim ? 'Straight line' : 'Ellipse'
    if (rim && near(k, 3)) return 'Deltoid'
    if (rim && near(k, 4)) return 'Astroid'
    return rim ? 'Hypocycloid' : 'Hypotrochoid'
  }
  if (near(k, 1)) return rim ? 'Cardioid' : 'Limaçon'
  if (rim && near(k, 2)) return 'Nephroid'
  if (rim && near(k, 5)) return 'Ranunculoid'
  return rim ? 'Epicycloid' : 'Epitrochoid'
}
// the equation of the curve, as LaTeX for x and y
export function rollingTex(k, d, inside) {
  const way = inside ? k - 1 : k + 1
  const num = (v) => {
    if (near(v * 20, Math.round(v * 20)) && !near(v, Math.round(v))) {
      const a = Math.round(v * 20)
      const g = gcd(a, 20)
      return `\\frac{${a / g}}{${20 / g}}`
    }
    return String(Math.round(v * 1e6) / 1e6)
  }
  const times = (v) => (near(v, 1) ? '' : num(v) + ' ')
  // a circle twice as wide: both parts turn equally fast and become one
  if (inside && near(k, 2)) return { x: `${times(1 + d)}\\cos t`, y: near(d, 1) ? '0' : `${d > 1 ? '-' : ''}${times(Math.abs(1 - d))}\\sin t` }
  const term = (f, sign) => (near(d, 0) ? '' : ` ${sign} ${times(d)}\\${f} ${times(way)}t`)
  return { x: `${times(way)}\\cos t${term('cos', inside ? '+' : '-')}`, y: `${times(way)}\\sin t${term('sin', '-')}` }
}

// The curve with k cusps as the edge of the body of the set of z^(k+1) + c: c = scale · point
export const bodyScale = (k) => (k + 1) ** (-1 / k - 1)
// how many steps z^p + c takes to leave, 0 to max (max: it stays)
export function escape(p, cx, cy, max = 70) {
  let x = 0
  let y = 0
  for (let n = 0; n < max; n++) {
    if (x * x + y * y > 16) return n
    let a = x
    let b = y
    for (let j = 1; j < p; j++) {
      const t = a * x - b * y
      b = a * y + b * x
      a = t
    }
    x = a + cx
    y = b + cy
  }
  return max
}

// ---------------------------------------------------------------- lines across a circle
// Point 0 is on the left, so that the cardioid lies as it does in the Mandelbrot set.
export function chords(m, n) {
  const on = (t) => [-Math.cos(t), -Math.sin(t)]
  const whole = near(m, Math.round(m))
  return {
    end: TAU,
    turns: 1,
    closed: whole,
    cusps: whole ? Math.round(m) - 1 : 0,
    // the curve the lines touch, where the line from the angle t touches it
    at: (t) => {
      const [a, b] = on(t)
      const [c, d] = on(m * t)
      return [(m * a + c) / (m + 1), (m * b + d) / (m + 1)]
    },
    point: (j) => on((TAU * j) / n),
    line: (j) => [on((TAU * j) / n), on((TAU * m * j) / n)],
    // the number the line from j goes to, counted round the circle
    to: (j) => {
      const v = (((m * j) % n) + n) % n
      return near(v, n) ? 0 : v
    },
    reach: 1,
  }
}
export const chordsName = (m) => (near(m, Math.round(m)) ? rollingName(Math.round(m) - 1, 1, false) : 'Between two curves')

// ---------------------------------------------------------------- r as a function of the angle
const PARTS = /arcsin|arccos|arctan|sinh|cosh|tanh|sqrt|theta|sin|cos|tan|cot|exp|abs|log|ln|pi|[a-z]/gi
export function polarTree(src) {
  const s = String(src ?? '')
    .replace(/^\s*r\s*(?:\\left)?(?:\(\s*(?:θ|\\theta|t)\s*(?:\\right)?\))?\s*=/, '')
    .replace(/\\(?:var)?theta(?![a-zA-Z])|[θϑ]/g, ' z ')
    .replace(/\\?[a-zA-Z]+/g, (w) => (w[0] === '\\' ? w : w.replace(PARTS, (p) => (/^(theta|t|x)$/i.test(p) ? 'z' : p))))
  try {
    return C.parse(s)
  } catch (e) {
    if (e instanceof C.FormulaError && /variable/.test(e.message)) throw new C.FormulaError('The only letter here is the angle $θ$.', e.at)
    throw e
  }
}
export function polar(tree) {
  const fn = C.compile(tree)
  const r = (t) => {
    const [a, b] = fn.at(t, 0)
    return Number.isFinite(a) && Math.abs(b) <= 1e-7 * (1 + Math.abs(a)) ? a : NaN
  }
  // Closed after n half turns: r is the same again, or, after an odd number of them, its opposite
  let half = 0
  for (let n = 1; n <= 48 && !half; n++) {
    let same = 0
    let seen = 0
    for (let j = 0; j < 60; j++) {
      const t = 0.0137 + j * 0.7531
      const a = r(t)
      const b = r(t + n * Math.PI) * (n % 2 ? -1 : 1)
      if (Number.isNaN(a) && Number.isNaN(b)) same++
      else if (Math.abs(a - b) <= 1e-6 * (1 + Math.abs(a))) same++, seen++
      else break
    }
    if (same === 60 && seen) half = n
  }
  const end = half ? half * Math.PI : 3 * TAU
  // how far out it is worth looking: all of it, or the near part of a curve that runs off
  const all = []
  for (let j = 0; j <= 1500; j++) {
    const v = Math.abs(r((end * j) / 1500))
    if (Number.isFinite(v)) all.push(v)
  }
  all.sort((a, b) => a - b)
  const top = all.at(-1) || 0
  const usual = all[Math.floor(all.length * 0.6)] || 0
  const reach = (usual > 0 && top > 8 * usual ? 4 * usual : top) || 1
  return {
    end,
    turns: end / TAU,
    closed: Boolean(half),
    cusps: 0,
    empty: !all.length,
    r,
    at: (t) => {
      const v = r(t)
      return [v * Math.cos(t), v * Math.sin(t)]
    },
    reach,
  }
}

// ---------------------------------------------------------------- the points of a curve, for drawing
// [x0, y0, x1, y1, …]: n + 1 of them, t in equal steps; NaN where there is nothing
export function trace(c, n) {
  const out = new Float64Array(2 * (n + 1))
  for (let j = 0; j <= n; j++) {
    const [x, y] = c.at((c.end * j) / n)
    const far = Math.hypot(x, y) > 40 * c.reach
    out[2 * j] = far ? NaN : x
    out[2 * j + 1] = far ? NaN : y
  }
  return out
}

// ---------------------------------------------------------------- where to begin
export const ROLLS = [
  { name: 'Cardioid', k: 1, d: 1 },
  { name: 'Nephroid', k: 2, d: 1 },
  { name: 'Limaçon', k: 1, d: 1.7 },
  { name: 'Deltoid', k: 3, d: 1, inside: true },
  { name: 'Astroid', k: 4, d: 1, inside: true },
  { name: 'Straight line', k: 2, d: 1, inside: true },
  { name: 'Spirograph', k: 3.4, d: 1.5, inside: true },
]
export const TABLES = [2, 3, 4, 6]
export const POLARS = [
  { src: '1 - cos θ', name: 'Cardioid', note: 'The cardioid again, from its cusp: $r$ is $0$ to the right and grows to $2$ on the left.' },
  { src: '1 - 2cos θ', name: 'Limaçon', note: 'Where $r$ is negative the pen is on the other side of the middle. That makes the small loop.' },
  { src: 'sin(3θ)', name: 'Rose curve', note: 'With an odd number there are as many petals, with an even number twice as many. Try $\\sin 4θ$.' },
  { src: 'sqrt(cos(2θ))', name: 'Lemniscate', note: 'The sign of infinity. Where $\\cos 2θ$ is negative there is no root, and nothing is drawn.' },
  { src: '1/(2 - cos θ)', name: 'Ellipse', note: 'The path of a planet. The sun is where $r$ is measured from, not in the middle of the ellipse.' },
  { src: 'θ/2', name: 'Spiral', note: 'The spiral of Archimedes: the gap between two turns is always the same.' },
  { src: 'e^(cos θ) - 2cos(4θ) + sin(θ/12)^5', name: 'Butterfly', note: 'Found by Temple Fay in 1989. It takes twelve turns to close.' },
]
// what to see in a curve of the first two ways, by its name
export const NOTES = {
  Cardioid: 'The heart curve: a wheel rolls round another of the same size. Its name is Greek for heart.',
  Nephroid: 'The wheel is half as wide as the circle, so its pen comes down twice: two cusps. Nephroid means shaped like a kidney.',
  Ranunculoid: 'Five cusps, named after the buttercup with its five petals.',
  Limaçon: 'The wheel of the cardioid, with the pen off its rim. Inside the rim the cusp turns soft, outside it a loop grows.',
  Deltoid: 'The wheel rolls inside a circle three times as wide. A stick of the right length can turn all the way round in it and always touch its edge.',
  Astroid: 'A ladder that slides down a wall always touches this curve.',
  'Straight line': 'A wheel inside a circle twice as wide: its rim goes straight back and forth. Take the pen off the rim and it is an ellipse.',
  Ellipse: 'Inside a circle twice as wide, every pen off the rim draws an ellipse.',
  Circle: 'The pen is in the middle of the wheel, so it only goes round.',
  Epicycloid: 'The top number of $\\frac{R}{r}$ says how many cusps there are, the bottom one how many turns it takes to close.',
  Hypocycloid: 'The top number of $\\frac{R}{r}$ says how many cusps there are, the bottom one how many turns it takes to close.',
  Epitrochoid: 'The pen is off the rim: closer in it draws waves, further out it draws loops.',
  Hypotrochoid: 'The curves of the Spirograph toy: the pen is off the rim of a wheel that rolls inside a ring.',
}
export const TABLE_NOTES = {
  2: 'Every point $n$ is joined to $2n$. Nobody draws the cardioid: the lines leave it. Light from one point on the rim of a round cup is thrown back along these very lines.',
  3: 'Every point $n$ is joined to $3n$. This is the bright curve in a cup of coffee when the light comes from far away.',
  whole: 'The times table of $m$ gives a curve with $m - 1$ cusps.',
  part: 'Between two whole numbers one cusp is on its way in. Slide $m$ slowly and watch it come.',
}
