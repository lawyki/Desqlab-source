// The coloured paths of the starting points in the Iterations tab (public/iterui.js): how they look and are drawn.
// No DOM besides the canvas context that is handed in.
//
//   LOOK, readLook(saved)      marks 'fade' | 'num' | 'both', steps (faint after so many), line 'line' | 'dash' |
//                              'dots', width, dot; readLook makes a stored one safe
//   strength(n, look)          how strong step n is drawn, 1 at the first one
//   length(look)               how many steps are drawn at all
//   fromSlider(v), toSlider(n) the slider 0..100 runs over 5..1000 steps, finer at the short end
//   clip(...)                  the part of a line inside the picture, or null
//   drawPath(ctx, o)           draws one path

export const MARKS = ['fade', 'num', 'both']
export const LINES = ['line', 'dash', 'dots']
export const LOOK = { marks: 'fade', steps: 100, line: 'line', width: 1.4, dot: 2.6 }
export const MOST = 12 // starting points at a time
// they have to be seen on the pale far field and on the dark inside of a set, in both looks
export const COLOURS = {
  light: ['#e8437a', '#12a06c', '#9468f0', '#ee6c2b', '#0e9fc4', '#cf4bd0', '#7f9a12'],
  dark: ['#ff7fae', '#62dba8', '#c3a2ff', '#ff9d66', '#5fd3f0', '#f08cf0', '#c5dc5a'],
}
export const NAMES = ['Rose', 'Green', 'Violet', 'Orange', 'Cyan', 'Magenta', 'Lime']
export const colourOf = (c, dark) => COLOURS[dark ? 'dark' : 'light'][c % NAMES.length]

const LO = 5
const HI = 1000
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const num = (v, lo, hi, or) => (Number.isFinite(v) ? clamp(v, lo, hi) : or)
export function readLook(s) {
  s = s && typeof s === 'object' ? s : {}
  return {
    marks: MARKS.includes(s.marks) ? s.marks : LOOK.marks,
    steps: Math.round(num(s.steps, LO, HI, LOOK.steps)),
    line: LINES.includes(s.line) ? s.line : LOOK.line,
    width: num(s.width, 0.5, 5, LOOK.width),
    dot: num(s.dot, 1, 7, LOOK.dot),
  }
}
export function fromSlider(v) {
  const n = LO * (HI / LO) ** (clamp(v, 0, 100) / 100)
  const by = n < 20 ? 1 : n < 100 ? 5 : n < 200 ? 10 : 50
  return Math.round(n / by) * by
}
export const toSlider = (n) => (100 * Math.log(clamp(n, LO, HI) / LO)) / Math.log(HI / LO)

const FAINT = 0.06 // what is left after `steps` steps
export const strength = (n, look) => (look.marks === 'num' ? (n <= look.steps ? 1 : 0) : FAINT ** (Math.max(0, n - 1) / look.steps))
// (with the fade a little further, down to where nothing can be seen)
export const length = (look) => (look.marks === 'num' ? look.steps : Math.ceil(look.steps * 1.35))

// Liang and Barsky. A dashed line a million pixels long would hold the browser up, so nothing outside is drawn.
export function clip(x0, y0, x1, y1, W, H, m = 8) {
  const dx = x1 - x0
  const dy = y1 - y0
  let a = 0
  let b = 1
  for (const [p, q] of [[-dx, x0 + m], [dx, W + m - x0], [-dy, y0 + m], [dy, H + m - y0]]) {
    if (p === 0) {
      if (!(q >= 0)) return null
    } else if (p < 0) a = Math.max(a, q / p)
    else b = Math.min(b, q / p)
  }
  return a <= b ? [x0 + a * dx, y0 + a * dy, x0 + b * dx, y0 + b * dy] : null
}

const BANDS = 24 // steps of nearly the same strength are drawn together
// pts: [x0, y0, x1, y1, …]; X, Y: to pixels; k: pixels per CSS pixel; W, H: the picture; halo: the colour behind a
// number; font: of the numbers; taken: the places of numbers already written, shared by all paths
export function drawPath(ctx, { pts, X, Y, k, W, H, colour, look, halo, font, taken = [] }) {
  const n = Math.min(pts.length / 2 - 1, length(look))
  if (n < 1) return
  const at = (q) => [X(pts[2 * q]), Y(pts[2 * q + 1])]
  const inside = (x, y, m = 0) => x >= -m && y >= -m && x <= W + m && y <= H + m
  const band = (q) => Math.ceil(strength(q, look) * BANDS)
  ctx.save()
  ctx.lineJoin = ctx.lineCap = 'round'
  ctx.strokeStyle = ctx.fillStyle = colour
  ctx.lineWidth = look.width * k
  if (look.line === 'dash') ctx.setLineDash([look.width * 2.2 * k, (look.width * 2 + 2.6) * k])
  // the late, faint steps first: an orbit that settles comes back to the same places, and the first visit shows
  for (let hi = n; hi >= 1; ) {
    const b = band(hi)
    let lo = hi
    while (lo > 1 && band(lo - 1) === b) lo--
    ctx.globalAlpha = b / BANDS
    if (look.line !== 'dots') {
      ctx.globalAlpha *= 0.8
      ctx.beginPath()
      for (let q = lo; q <= hi; q++) {
        const s = clip(...at(q - 1), ...at(q), W, H, 8 * k)
        if (!s) continue
        ctx.moveTo(s[0], s[1])
        ctx.lineTo(s[2], s[3])
      }
      ctx.stroke()
      ctx.globalAlpha = b / BANDS
    }
    ctx.beginPath()
    for (let q = lo; q <= hi; q++) {
      const [x, y] = at(q)
      if (!inside(x, y, 8 * k)) continue
      ctx.moveTo(x + look.dot * k, y)
      ctx.arc(x, y, look.dot * k, 0, 7)
    }
    ctx.fill()
    hi = lo - 1
  }
  if (look.marks !== 'fade') {
    // the early steps get their numbers first; one that would lie on another is left out
    ctx.setLineDash([])
    ctx.font = `${12 * k}px ${font}`
    ctx.textBaseline = 'alphabetic'
    ctx.strokeStyle = halo
    ctx.lineWidth = 3 * k
    for (let q = 1; q <= n; q++) {
      if (strength(q, look) < 0.3) break
      const [x, y] = at(q)
      if (!inside(x, y)) continue
      const w = String(q).length * 6.4 * k
      const h = 11 * k
      const d = (look.dot + 2.5) * k
      const spot = [[x + d, y - d], [x - d - w, y - d], [x + d, y + d + 8 * k], [x - d - w, y + d + 8 * k]].find(([l, t]) => l > 0 && l + w < W && t - h > 0 && t < H && !taken.some((o) => l < o[0] + o[2] && o[0] < l + w && t - h < o[1] && o[1] - o[3] < t))
      if (!spot) continue
      taken.push([...spot, w + 5 * k, h + 2 * k])
      // (never see-through: on the dark inside a faint number with its halo is a grey smudge)
      ctx.globalAlpha = 1
      ctx.strokeText(q, ...spot)
      ctx.fillText(q, ...spot)
    }
  }
  ctx.restore()
}
// the starting point itself: a full dot with a rim, so it is found among the steps
export function drawStart(ctx, x, y, { k, colour, dark, chosen }) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, (chosen ? 6.4 : 5.4) * k, 0, 7)
  ctx.fillStyle = colour
  ctx.fill()
  ctx.lineWidth = 2 * k
  ctx.strokeStyle = dark ? '#0d1721' : '#ffffff'
  ctx.stroke()
  ctx.restore()
}
