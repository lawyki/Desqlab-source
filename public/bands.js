// The pictures in the header bands of Mathematics and Physics (Today and the visitor's start page), drawn as inline SVG
// at the band's own size, the way Assembly draws its joined lines (public/assemblyui.js):
//
//   Mathematics  the graph of y = x³ − 4x as one clean line with a soft light under it, its two lobes as faint planes,
//                its three zeros (−2, 0, 2) marked on a hairline axis, and a few lattice dots beside the curve only.
//                The curve draws itself in (like Assembly's lines).
//   Physics      no lattice: a field of dots laid out by the golden angle (as in a sunflower), with three arms of a
//                vortex (logarithmic spirals) drawn as clean fading lines with the dots that lie on them; dots grow towards the centre with
//                a small fixed wobble and fade out softly before every edge. It turns in once, from its centre.
//
// Why inline (2026-12-18): the old pictures were CSS mask images (lattice-curve.svg, lattice-waves.svg) fetched on
// first use, so a band showed up empty and filled in late; the Physics layer was a turned tile larger than the band
// whose dots ran to the band's edge and sat over a still grid. Inline pictures are there with the band's first frame,
// and everything is drawn inside the band with room to spare.
//
// art(space, { w, h, from, to, still }) -> SVG markup, or '' for a space without a picture
//   w, h      the band's size in px
//   from, to  the free stretch between the text on the left and a card on the right (px from the band's left edge)
//   still     draw without the entry animation (a redraw after a resize)

const r2 = (x) => Math.round(x * 100) / 100
// a small fixed wobble (0..1) per dot, so equal dots are not all the same
const wob = (i, j) => {
  const s = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453
  return s - Math.floor(s)
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const smooth = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}

// ---------------------------------------------------------------- Mathematics
export const f = (x) => x * x * x - 4 * x
// the graph's window: x from −2.3 to 2.3 (where y = ±2.97), y from −3.5 to 3.5 (the bends are ±3.08 at x = ±2/√3)
const XW = 2.3
const YW = 3.5

let uid = 0

// The picture in the lit language (2026-12-18): no lattice of its own (the panel behind already carries the dotted
// facet). The curve is one clean line that fades out at both ends, with a soft light under it; the two lobes between
// the curve and the axis are faint planes that are brightest at the curve; the axis is a hairline with unit ticks; a
// few dots of the lattice remain only right beside the curve.
function mathArt({ w, h, from, to, still }) {
  const pad = Math.max(18, Math.round(h * 0.14))
  // the graph sits in the free stretch, as wide as looks right for the band's height
  const gw = clamp(to - from, 160, h * 3.2)
  const gx = Math.round(from + (to - from - gw) / 2)
  const sx = (x) => gx + ((x + XW) / (2 * XW)) * gw
  const sy = (y) => pad + ((YW - y) / (2 * YW)) * (h - 2 * pad)
  const pts = []
  for (let k = 0; k <= 160; k++) {
    const x = -XW + (2 * XW * k) / 160
    pts.push([sx(x), sy(f(x))])
  }
  const dots = []
  // what is left of the lattice: only the dots beside the curve, aligned to the band's right edge
  const x0 = (w - 12) % 24
  for (let i = 0, x = x0; x < w; i++, x += 24) {
    for (let j = 0, y = 12; y < h; j++, y += 24) {
      if (x < from - 24) continue
      let d = Infinity
      for (const [px, py] of pts) d = Math.min(d, Math.hypot(px - x, py - y))
      const near = Math.exp(-((d / 22) ** 2))
      if (near < 0.12) continue
      const a = smooth(from - 24, from + 72, x)
      dots.push(`<circle class="bn" style="--d:${r2(((x - gx) / gw) * 0.7)}s" cx="${x}" cy="${y}" r="${r2(0.9 + 1.1 * near)}" opacity="${r2(a * near * 0.8)}"/>`)
    }
  }
  const line = (a, b, n = 60) => {
    let d = ''
    for (let k = 0; k <= n; k++) {
      const x = a + ((b - a) * k) / n
      d += `${k ? 'L' : 'M'}${r2(sx(x))} ${r2(sy(f(x)))}`
    }
    return d
  }
  const path = pts.map(([x, y], k) => `${k ? 'L' : 'M'}${r2(x)} ${r2(y)}`).join('')
  const id = `bnd${++uid}`
  const y0 = r2(sy(0))
  const lobes = `<path class="bf" fill="url(#${id}u)" d="${line(-2, 0)}Z"/><path class="bf" fill="url(#${id}d)" d="${line(0, 2)}Z"/>`
  const zeros = [-2, 0, 2].map((z, k) => `<g class="bz" style="--d:${r2(0.55 + k * 0.12)}s"><circle class="bzh" cx="${r2(sx(z))}" cy="${y0}" r="7"/><circle class="bzc" cx="${r2(sx(z))}" cy="${y0}" r="2.6"/></g>`).join('')
  let ticks = ''
  for (const t of [-1, 1]) ticks += `M${r2(sx(t))} ${r2(y0 - 3)}v6`
  const axis = `<path class="ba" stroke="url(#${id}a)" d="M${r2(sx(-XW))} ${y0}H${r2(sx(XW))}${ticks}"/>`
  const ends = `<stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".14" stop-color="currentColor"/><stop offset=".86" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/>`
  const span = `gradientUnits="userSpaceOnUse" x1="${r2(sx(-XW))}" y1="0" x2="${r2(sx(XW))}" y2="0"`
  const defs = `<defs><linearGradient id="${id}c" ${span}>${ends}</linearGradient><linearGradient id="${id}a" ${span}>${ends}</linearGradient>
    <linearGradient id="${id}u" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity="1"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
    <linearGradient id="${id}d" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity="1"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>`
  return `<svg class="band-art math${still ? ' still' : ''}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">
    ${defs}<g class="bfs">${lobes}</g><g class="bd">${dots.join('')}</g>${axis}<path class="bg" stroke="url(#${id}c)" d="${path}"/><path class="bc" stroke="url(#${id}c)" pathLength="1" d="${path}"/>${zeros}</svg>`
}

// ---------------------------------------------------------------- Physics
const GOLDEN = Math.PI * (3 - Math.sqrt(5)) // 137.5°
// three arms winding out like a vortex: a dot swells the closer it lies to an arm (a logarithmic spiral)
const ARMS = 3
const PITCH = 0.42 // tan of the arms' pitch angle: smaller winds tighter

function physicsArt({ w, h, from, to, still }) {
  // the spiral's centre in the free stretch; it is wider than the band, so its arms sweep through the band and fade
  // out softly before every edge
  const cx = Math.round(from + (to - from) * 0.56)
  const cy = Math.round(h / 2)
  const R = clamp(Math.min((to - from) * 0.55, Math.max(h * 1.9, 260)), 140, 460)
  const s = 7.4 // the field's spacing: neighbours lie about 1.8 s apart
  const N = Math.floor((R / s) ** 2)
  const edge = Math.max(14, h * 0.14)
  const dots = []
  for (let k = 1; k <= N; k++) {
    const r = s * Math.sqrt(k)
    const t = k * GOLDEN
    const x = cx + r * Math.cos(t)
    const y = cy + r * Math.sin(t)
    // soft edges: fade before the band's top and bottom, before the free stretch ends, and at the spiral's rim
    const a = smooth(-2, edge, y) * smooth(-2, edge, h - y) * smooth(from - 24, from + 72, x) * smooth(0, 48, to + 24 - x) * (1 - smooth(R * 0.62, R, r))
    if (a < 0.05) continue
    // closeness to an arm: the phase of a point against the spiral θ = ln(r) / PITCH, three times round
    const ph = ARMS * (t - Math.log(r / 6) / PITCH)
    const arm = Math.pow((Math.cos(ph) + 1) / 2, 3)
    const centre = 1 - smooth(0, R * 0.75, r)
    // the field stays quiet and small; the arms carry the picture
    const rad = 0.7 + 0.3 * centre + 1.7 * arm * (0.55 + 0.45 * centre) + 0.15 * wob(k, 3)
    const op = a * (0.14 + 0.86 * arm)
    if (op < 0.06 || arm < 0.6) continue
    dots.push(`<circle cx="${r2(x)}" cy="${r2(y)}" r="${r2(rad)}" opacity="${r2(op)}"${arm > 0.5 ? ' class="bs"' : ''}/>`)
  }
  // the arms themselves as clean lines (the lit language): r = 6·e^(PITCH·(θ − 2πn/3)), fading out towards the rim
  let arms = ''
  for (let n = 0; n < ARMS; n++) {
    let d = ''
    for (let k = 0, r = 14; r <= R * 0.9; k++, r *= 1.035) {
      const t = Math.log(r / 6) / PITCH + (2 * Math.PI * n) / ARMS
      d += `${k ? 'L' : 'M'}${r2(cx + r * Math.cos(t))} ${r2(cy + r * Math.sin(t))}`
    }
    arms += `<path class="bg" stroke="url(#${'bnd' + (uid + 1)})" d="${d}"/><path class="bc" stroke="url(#${'bnd' + (uid + 1)})" d="${d}"/>`
  }
  const id = `bnd${++uid}`
  const defs = `<defs><radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r2(R * 0.9)}"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".16" stop-color="currentColor" stop-opacity=".95"/><stop offset=".5" stop-color="currentColor" stop-opacity=".7"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>`
  return `<svg class="band-art physics${still ? ' still' : ''}" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" focusable="false">
    ${defs}<g class="bt" style="transform-origin:${cx}px ${cy}px">${arms}${dots.join('')}</g></svg>`
}

// The example answer's own graph on the visitor's start page: y = x³ − 4x with its zeros, and the solution of
// x³ − 4x ≥ 0 marked on the axis, [−2, 0] and [2, ∞), the answer the example's last line gives.
export function demoPlot({ w = 440, h = 96 } = {}) {
  const X = 2.6
  const sx = (x) => r2(((x + X) / (2 * X)) * w)
  const sy = (y) => r2(h / 2 - (y / 4.2) * (h / 2 - 6))
  let d = ''
  for (let k = 0; k <= 120; k++) {
    const x = -X + (2 * X * k) / 120
    const y = clamp(f(x), -4.6, 4.6)
    d += `${k ? 'L' : 'M'}${sx(x)} ${sy(y)}`
  }
  const y0 = sy(0)
  const on = (a, b) => `<path class="dp-on" d="M${sx(a)} ${y0}H${sx(b)}"/>`
  const zero = (z) => `<circle class="dp-z" cx="${sx(z)}" cy="${y0}" r="3.4"/><text class="dp-t" x="${sx(z)}" y="${r2(y0 + 17)}">${z < 0 ? '−' + -z : z}</text>`
  const id = `dp${++uid}`
  return `<svg class="dp" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="The graph of y = x³ − 4x; x³ − 4x ≥ 0 when −2 ≤ x ≤ 0 or x ≥ 2">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".08" stop-color="currentColor"/><stop offset=".92" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
    <path class="dp-ax" stroke="url(#${id})" d="M0 ${y0}H${w}"/>${on(-2, 0)}${on(2, X)}<path class="dp-c" stroke="url(#${id})" d="${d}"/>${[-2, 0, 2].map(zero).join('')}</svg>`
}

export function art(space, o) {
  const w = Math.round(o.w)
  const h = Math.round(o.h)
  if (!(w > 120 && h > 60)) return ''
  const from = clamp(Math.round(o.from ?? w * 0.4), 0, w)
  const to = clamp(Math.round(o.to ?? w - 24), from + 120, w)
  if (space === 'math') return mathArt({ w, h, from, to, still: o.still })
  if (space === 'physics') return physicsArt({ w, h, from, to, still: o.still })
  return ''
}
