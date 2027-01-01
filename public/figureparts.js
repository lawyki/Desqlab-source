// The ready-made parts of a figure (public/figure.js): a car, a beaker, a bar magnet, an atom. Each is one item
// { t: 'part', kind, x, y, w, h, rot, flip, label, n, v, u } with x, y its middle, and one entry here: its size, the
// words for the grader, and its drawing. A new part needs nothing else but its name in public/figureui.js and its Finnish.
//
// A drawing is a list of strokes in a box from −1 to 1 (y down), stretched to the part's size with lines that keep their
// width. A stroke is [style, path], [style, 'o', x, y, r] for a circle that stays round (r of the shorter half side),
// ['>', x1, y1, x2, y2] for an arrow, or ['x', text, x, y, size]. Styles: l line, t thin, b thick, d dashed and thin,
// w filled with paper, g pale, s shaded, k ink, a color
// (#c62a47): filled with it. Plain JavaScript, no DOM.

const INK = '#1d2433'
const SOFT = '#5b6474'
const PAPER = '#ffffff'
const PALE = '#eef1f6'
// the light that is on in a traffic light: the colors of public/figure.js
const LIGHTS = { red: '#c62a47', yellow: '#d4621c', green: '#1c8248' }
const n1 = (v) => String(Math.round(v * 100) / 100)
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i, n))
const spread = (n, i, a = -1, b = 1) => (n < 2 ? (a + b) / 2 : a + ((b - a) * i) / (n - 1))
// typed numbers: "-13,6; -3,4" and "-13.6, -3.4" are both two of them
export const valuesOf = (v) => {
  const t = String(v ?? '').replace(/−/g, '-')
  const list = /;/.test(t) || /\d,\d+\s*,\s/.test(t) ? t.split(/;|,\s/).map((s) => s.replace(',', '.')) : /\d\.\d|,\s/.test(t) ? t.split(',') : t.split(/[,\s]+/)
  return list.map((s) => s.trim()).filter(Boolean).map(Number).filter(Number.isFinite).slice(0, 12)
}
const said = (v) => String(v).replace('-', '−')

// a line of waves from (x0, y) to (x1, y): `at` gives the height at 0..1
const waveLine = (x0, x1, y, at, steps = 60) => `M${range(steps + 1, (i) => `${n1(x0 + ((x1 - x0) * i) / steps)} ${n1(y + at(i / steps))}`).join('L')}`
// balls of a nucleus, from the middle outwards
const cluster = (n) => {
  const r = 0.86 / (Math.sqrt(n) + 0.35)
  const at = range(n, (i) => [Math.sqrt(i + (n < 5 ? 0.75 : 0.35)) * r * 1.02 * Math.cos(i * 2.39996), Math.sqrt(i + (n < 5 ? 0.75 : 0.35)) * r * 1.02 * Math.sin(i * 2.39996)])
  return at.reverse().map(([x, y], i) => [(n - 1 - i) % 2 ? 'w' : 'p', 'o', x, y, Math.min(0.95, r * 1.08)])
}
const hook = (y0, y1) => `M0 ${y0}V${y1 - 0.12}Q0 ${y1} .28 ${y1}Q.5 ${y1} .5 ${y1 - 0.09}`

// a field that points into the page or out of it: the marks stand a square apart, however large it is
const marks = (one) => (W, H) => {
  const [nx, ny] = [W, H].map((v) => Math.max(1, Math.round(v / 24)))
  return range(ny, (j) => range(nx, (i) => one(spread(nx, i, -1 + 1 / nx, 1 - 1 / nx), spread(ny, j, -1 + 1 / ny, 1 - 1 / ny), 4 / (W / 2), 4 / (H / 2)))).flat(2)
}
const cross = (x, y, a, b) => [['l', `M${n1(x - a)} ${n1(y - b)}L${n1(x + a)} ${n1(y + b)}M${n1(x - a)} ${n1(y + b)}L${n1(x + a)} ${n1(y - b)}`]]
const flask = [['l', 'M-1 -1Q-.86 -.96 -.86 -.82V.88Q-.86 1 -.7 1H.7Q.86 1 .86 .88V-.82Q.86 -.96 1 -1']]
const gate = (body, inputs, not) => [['l', `${inputs === 1 ? 'M-1 0H-.55' : 'M-1 -.5H-.5M-1 .5H-.5'}M${not ? 0.74 : 0.6} 0H1`], ['w', body], ...(not ? [['w', 'o', 0.66, 0, 0.14]] : [])]
const AND = 'M-.6 -.9H0C.8 -.9 .8 .9 0 .9H-.6Z'
const OR = 'M-.7 -.9H-.2C.2 -.9 .5 -.5 .6 0C.5 .5 .2 .9 -.2 .9H-.7Q-.35 0 -.7 -.9Z'
// a mirror's curve with its back hatched
const curved = (hollow) => (W, H) => {
  const x = (y) => (hollow ? 0.8 - 1.4 * y * y : -0.8 + 1.4 * y * y)
  return [['b', `M${range(25, (i) => `${n1(x(spread(25, i)))} ${n1(spread(25, i))}`).join('L')}`], ...range(Math.max(4, Math.round(H / 9)), (i, n) => {
    const y = spread(n, i, -0.92, 0.92)
    return ['t', `M${n1(x(y))} ${n1(y)}L${n1(x(y) + 6 / (W / 2))} ${n1(y + 4 / (H / 2))}`]
  })]
}

// kind: { w, h: how large a new one is, said: its name for the grader, d: the drawing or a function of its size in pixels,
// keep: its sides keep their ratio, sits: it stands on slopes and surfaces, mid: its label is written in it,
// way: [words, direction]: where it points before it is turned,
// n: [least, most, usual, name] of a number it has, v: [usual, name] of values, u: [usual, name] of a unit }
export const PARTS = {
  // ---- motion
  ball: { w: 1, h: 1, keep: true, sits: true, mid: true, said: 'ball', d: [['w', 'o', 0, 0, 1]] },
  beam: { w: 6, h: 0.3, said: 'beam', d: [['w', 'M-1 -1H1V1H-1Z']] },
  support: { w: 0.9, h: 0.8, said: 'support (a pivot under a beam)', d: [['w', 'M0 -1L.85 1H-.85Z'], ['l', 'M-1 1H1']] },
  pendulum: { w: 2, h: 3.4, said: 'pendulum', d: (W, H) => [['l', 'M-.5 -1H.5'], ...range(5, (i) => ['t', `M${n1(-0.4 + i * 0.2)} -1L${n1(-0.4 + i * 0.2 + 5 / (W / 2))} ${n1(-1 - 6 / (H / 2))}`]), ['d', 'M0 -1V.86'], ['l', 'M0 -1L.72 .68'], ['p', 'o', 0.72, 0.76, 0.22]] },
  cart: { w: 2, h: 0.8, sits: true, said: 'cart', d: [['w', 'M-1 -.9H1V.4H-1Z'], ['w', 'o', -0.6, 0.55, 0.45], ['w', 'o', 0.6, 0.55, 0.45]] },
  weight: { w: 0.7, h: 1, said: 'hanging weight', d: [['l', 'M0 -.42V-.55Q-.3 -.6 -.3 -.78Q-.3 -1 0 -1Q.3 -1 .3 -.8'], ['w', 'M-.8 -.42H.8L1 1H-1Z']] },
  person: { w: 0.9, h: 2, sits: true, said: 'person', d: [['l', 'M0 -.52V.22M-.8 .02L0 -.38L.8 .02M-.6 1L0 .22L.6 1'], ['w', 'o', 0, -0.76, 0.5]] },
  car: { w: 3, h: 1.2, sits: true, said: 'car', d: [['w', 'M-1 .6V.08Q-1 -.12 -.84 -.15L-.6 -.2L-.36 -.82Q-.3 -1 -.16 -1H.24Q.38 -1 .46 -.84L.68 -.2L.88 -.1Q1 -.04 1 .14V.6Z'], ['t', 'M-.44 -.22L-.22 -.76H-.02V-.22ZM.08 -.76H.28L.52 -.22H.08Z'], ['w', 'o', -0.56, 0.62, 0.38], ['w', 'o', 0.58, 0.62, 0.38], ['k', 'o', -0.56, 0.62, 0.1], ['k', 'o', 0.58, 0.62, 0.1]] },
  bicycle: { w: 2.6, h: 1.6, sits: true, said: 'bicycle', d: [['l', 'M-.56 .3L-.06 .34L.36 -.42H-.2L-.56 .3M-.06 .34L-.27 -.72M.56 .3L.31 -.84M.31 -.84L.17 -.92M.31 -.84H.46'], ['b', 'M-.38 -.74H-.16'], ['l', 'o', -0.56, 0.3, 0.7], ['l', 'o', 0.56, 0.3, 0.7]] },
  boat: { w: 3, h: 2.4, said: 'boat', d: [['w', 'M-1 .48H1L.72 1H-.68Z'], ['l', 'M-.04 .48V-1'], ['w', 'M.04 -.94L.72 .32H.04Z'], ['w', 'M-.12 -.8V.32H-.62Z']] },
  directions: { w: 1.6, h: 1.6, keep: true, said: 'the positive directions x (right) and y (up)', d: (W, H, it) => [['>', -0.8, 0.8, 0.9, 0.8], ['>', -0.8, 0.8, -0.8, -0.9], ['x', 'x', 1.12, 0.8, 14], ['x', 'y', -0.8, -1.16, 14]] },
  three: { w: 4, h: 4, keep: true, said: 'three directions at right angles to each other', d: (W, H, it) => {
    const r = 6.5 / (W / 2)
    const ends = threeEnds(it)
    // the third from the edge of its sign, a dot or a cross; the names beyond the ends
    const from = [0, 0, (r * 1.2) / 0.72]
    return [...ends.map(([x, y], i) => ['>', x * from[i], y * from[i], x, y]), ['w', 'o', 0, 0, r], ...(it.rc ? [['l', `M${n1(-r * 0.7)} ${n1(-r * 0.7)}L${n1(r * 0.7)} ${n1(r * 0.7)}M${n1(-r * 0.7)} ${n1(r * 0.7)}L${n1(r * 0.7)} ${n1(-r * 0.7)}`]] : [['k', 'o', 0, 0, r * 0.32]]), ...ends.flatMap(([x, y], i) => {
      // (a word stands further out beside an arrow that lies than over one that stands)
      const lies = Math.abs(Math.cos(Math.atan2(-y, x) + ((it.rot || 0) * Math.PI) / 180))
      const long = (it[NAMES[i]] || '').replace(/\\[a-z]+/gi, 'a').replace(/[${}_^]/g, '').length
      const k = 1 + (12 + Math.max(0, long - 2) * 3.6 * lies) / (W / 2) / Math.hypot(x, y)
      return it[NAMES[i]] ? [['x', it[NAMES[i]], x * k, y * k, 15]] : []
    })]
  } },
  // ---- people and vehicles, and the places round them: only what a task needs to be seen, none of it says anything
  runner: { w: 1.5, h: 2, sits: true, said: 'running person', d: [['l', 'M.2 -.5L-.05 .1L.5 .34L.3 .97H.55M-.05 .1L-.3 .58L-.92 .62M.18 -.42L.5 -.08L.86 -.3M.18 -.42L-.4 -.34L-.56 .04'], ['w', 'o', 0.32, -0.76, 0.3]] },
  skier: { w: 2.4, h: 2, sits: true, said: 'skier', d: [['b', 'M-1 1H.86Q.98 .99 1 .86'], ['l', 'M.24 -.42L-.22 .16L.2 .5L-.06 .98M.2 -.32L.34 .06L.62 -.02M.68 -.1L-.3 .82'], ['w', 'o', 0.36, -0.72, 0.27]] },
  parachutist: { w: 3, h: 4.8, said: 'person with an open parachute', d: [['t', 'M-1 -.42L-.06 .42M-.36 -.42L-.02 .42M.36 -.42L.02 .42M1 -.42L.06 .42'], ['w', 'M-1 -.42C-1 -1.18 1 -1.18 1 -.42Q.68 -.54 .36 -.42Q0 -.54 -.36 -.42Q-.68 -.54 -1 -.42Z'], ['t', 'M-.36 -.42Q-.34 -.86 0 -.99Q.34 -.86 .36 -.42'], ['l', 'M0 .58V.78M-.2 .5L0 .62L.2 .5M-.14 1L0 .78L.14 1'], ['w', 'o', 0, 0.5, 0.13]] },
  truck: { w: 4.6, h: 1.9, sits: true, said: 'truck', d: [['w', 'M-1 -1H.3V.62H-1Z'], ['w', 'M.34 -.56H.68Q.74 -.56 .77 -.48L.92 -.04Q1 0 1 .12V.62H.34Z'], ['t', 'M.44 -.4H.66L.8 -.02H.44ZM.3 .36H-1'], ['w', 'o', -0.7, 0.66, 0.34], ['w', 'o', -0.34, 0.66, 0.34], ['w', 'o', 0.68, 0.66, 0.34], ['k', 'o', -0.7, 0.66, 0.09], ['k', 'o', -0.34, 0.66, 0.09], ['k', 'o', 0.68, 0.66, 0.09]] },
  bus: { w: 5.2, h: 1.9, sits: true, said: 'bus', d: [['w', 'M-1 .66V-.82Q-1 -1 -.93 -1H.88Q.95 -1 .97 -.8L1 .1V.66Z'], ['t', 'M-.92 -.72H-.62V-.12H-.92ZM-.54 -.72H-.24V-.12H-.54ZM-.16 -.72H.14V-.12H-.16ZM.22 -.72H.52V-.12H.22ZM.62 .66V-.72H.8V.66M.88 -.72H.96V-.02H.88Z'], ['w', 'o', -0.62, 0.68, 0.32], ['w', 'o', 0.42, 0.68, 0.32], ['k', 'o', -0.62, 0.68, 0.09], ['k', 'o', 0.42, 0.68, 0.09]] },
  train: { w: 6.4, h: 1.9, sits: true, said: 'train', d: [['w', 'M-1 .62V-.9Q-1 -1 -.97 -1H.5C.76 -1 .9 -.4 1 .3V.62Z'], ['t', 'M-.92 -.62H-.72V-.1H-.92ZM-.34 -.62H-.14V-.1H-.34ZM-.06 -.62H.14V-.1H-.06ZM.22 -.62H.42V-.1H.22ZM-.62 .62V-.62H-.44V.62M.6 -.62H.72Q.82 -.4 .87 -.1H.6ZM-1 .24H.98'], ['w', 'o', -0.8, 0.76, 0.24], ['w', 'o', -0.6, 0.76, 0.24], ['w', 'o', 0.5, 0.76, 0.24], ['w', 'o', 0.7, 0.76, 0.24]] },
  sled: { w: 2.2, h: 0.8, sits: true, said: 'sled', d: [['w', 'M-1 -.62H.62V-.28H-1Z'], ['l', 'M-.7 -.28V.92M.3 -.28V.92'], ['b', 'M-1 .94H.6C1 .94 1.05 -.1 .92 -.5Q.84 -.72 .62 -.5']] },
  plane: { w: 6, h: 2.1, said: 'airplane', d: [['w', 'M-.74 -.08L-.86 -1H-.98L-1 .02Q-.98 .28 -.7 .36L-.3 .46H.66Q1 .42 1 .22Q.96 -.02 .7 -.08Z'], ['t', 'M.74 -.06L.76 .12H.97'], ...range(8, (i) => ['k', 'o', -0.52 + i * 0.145, 0.1, 0.05]), ['w', 'M.2 .28H-.1L-.42 1H-.28Z'], ['w', 'M-.72 .04H-.88L-1 .16H-.84Z']] },
  helicopter: { w: 4.8, h: 2.3, said: 'helicopter', d: [['b', 'M-.42 -.98H1'], ['l', 'M.3 -.98V-.58M.12 .5V.9M.62 .5V.9M-.14 .94H.8Q.9 .94 .92 .8'], ['w', 'M-.06 -.44Q0 -.58 .14 -.58H.42C.76 -.58 .96 -.2 .96 .12C.96 .4 .8 .52 .6 .52H.14C-.08 .52 -.14 .28 -.24 .12L-.86 -.12L-.98 -.5H-.86L-.74 -.28L-.12 -.2Z'], ['t', 'M.42 -.42Q.76 -.36 .82 .06H.42Z'], ['l', 'o', -0.9, -0.3, 0.26]] },
  rocket: { w: 1.4, h: 4, said: 'rocket', way: ['its nose towards', 90], d: [['w', 'M-.5 .16L-1 .6V.86L-.46 .62ZM.5 .16L1 .6V.86L.46 .62Z'], ['w', 'M0 -1C.44 -.72 .54 -.34 .5 .16L.42 .68H-.42L-.5 .16C-.54 -.34 -.44 -.72 0 -1Z'], ['w', 'M-.24 .68H.24L.34 .8H-.34Z'], ['l', 'o', 0, -0.36, 0.26], ['t', 'M-.34 -.62H.34M-.18 .84L0 1L.18 .84']] },
  satellite: { w: 3.4, h: 1.3, said: 'satellite', d: [['l', 'M-.3 .1H.3M0 -.5V-.74'], ['w', 'M-1 -.36H-.34V.56H-1ZM.34 -.36H1V.56H.34Z'], ['t', 'M-.78 -.36V.56M-.56 -.36V.56M.56 -.36V.56M.78 -.36V.56M-1 .1H-.34M.34 .1H1'], ['w', 'M-.18 -.5H.18V.76H-.18Z'], ['l', 'M-.16 -1Q0 -.52 .16 -1']] },
  balloon: { w: 3, h: 4.4, said: 'hot air balloon', d: [['l', 'M-.3 .34L-.16 .76M.3 .34L.16 .76'], ['w', 'M-.3 .4C-.5 .12 -1 -.04 -1 -.42C-1 -.8 -.56 -1 0 -1C.56 -1 1 -.8 1 -.42C1 -.04 .5 .12 .3 .4Z'], ['t', 'M-.12 .4C-.24 .1 -.42 -.1 -.42 -.44C-.42 -.76 -.24 -.94 0 -1C.24 -.94 .42 -.76 .42 -.44C.42 -.1 .24 .1 .12 .4'], ['w', 'M-.2 .76H.2L.16 1H-.16Z']] },
  road: { w: 10, h: 1.6, said: 'road', d: (W) => { const n = Math.max(2, Math.round(W / 34)); return [['g0', 'M-1 -1H1V1H-1Z'], ['l', 'M-1 -1H1M-1 1H1'], ['b', range(n, (i) => `M${n1(-1 + (2 * (i + 0.25)) / n)} 0H${n1(-1 + (2 * (i + 0.75)) / n)}`).join('')]] } },
  rails: { w: 10, h: 0.4, said: 'railway track', d: (W) => { const n = Math.max(3, Math.round(W / 17)); return [...range(n, (i) => ['w', `M${n1(-1 + (2 * (i + 0.25)) / n)} -.2H${n1(-1 + (2 * (i + 0.75)) / n)}V1H${n1(-1 + (2 * (i + 0.25)) / n)}Z`]), ['b', 'M-1 -.6H1']] } },
  trafficlight: { w: 0.9, h: 3.6, sits: true, said: 'traffic light', v: ['red', 'Light\u200b', ['red', 'yellow', 'green', 'none']], tell: (n, it) => (it.v === 'none' ? 'no light on' : `${it.v} light on`), d: (W, H, it) => [['b', 'M0 .16V1M-.44 1H.44'], ['w', 'M-.82 -1H.82Q1 -1 1 -.95V.11Q1 .16 .82 .16H-.82Q-1 .16 -1 .11V-.95Q-1 -1 -.82 -1Z'], ...['red', 'yellow', 'green'].map((c, i) => [it.v === c ? LIGHTS[c] : 'l', 'o', 0, -0.77 + i * 0.35, 0.58])] },
  roadsign: { w: 1.2, h: 3.2, sits: true, said: 'round road sign', v: ['50', 'On the sign'], tell: (n, it) => (it.v ? `it says ${it.v}` : 'empty'), d: (W, H, it) => [['b', 'M0 -.3V1'], ['w', 'o', 0, -0.625, 1], ['t', 'o', 0, -0.625, 0.78], ...(it.v ? [['x', it.v, 0, -0.625, Math.max(7, Math.min(24, (W * 0.95) / Math.max(2, it.v.length))), 'mid']] : [])] },
  streetlamp: { w: 1.6, h: 4.8, sits: true, said: 'street lamp', d: [['b', 'M-.7 1V-.72Q-.7 -.97 -.1 -.97H.3M-1 1H-.4'], ['w', 'M.2 -1H.9L1 -.9H.1Z'], ['t', 'M.26 -.84L.14 -.74M.55 -.84V-.72M.84 -.84L.96 -.74']] },
  house: { w: 4, h: 3.6, sits: true, said: 'house', d: [['w', 'M.42 -.62V-.96H.62V-.44Z'], ['w', 'M-.8 -.2H.8V1H-.8Z'], ['w', 'M-1 -.14L0 -1L1 -.14Z'], ['l', 'M.2 1V.24H.54V1'], ['t', 'M-.56 .16H-.1V.6H-.56ZM-.33 .16V.6M-.56 .38H-.1']] },
  tower: { w: 2.6, h: 6.4, sits: true, said: 'tall building', d: (W, H) => {
    const [nx, ny] = [Math.max(2, Math.round(W / 17)), Math.max(2, Math.round(H / 21) - 1)]
    const [a, b] = [5 / (W / 2), 5.5 / (H / 2)]
    return [['w', 'M-1 -1H1V1H-1Z'], ['t', range(ny, (j) => range(nx, (i) => { const [x, y] = [-1 + (2 * (i + 0.5)) / nx, -1 + (2 * (j + 0.6)) / (ny + 1)]; return `M${n1(x - a)} ${n1(y - b)}H${n1(x + a)}V${n1(y + b)}H${n1(x - a)}Z` })).flat().join('')], ['l', `M${n1(-7 / (W / 2))} 1V${n1(1 - 17 / (H / 2))}H${n1(7 / (W / 2))}V1`]]
  } },
  tree: { w: 2.4, h: 3.6, sits: true, said: 'tree', d: [['w', 'M-.13 1L-.08 .1H.08L.13 1Z'], ['w', 'M-.42 .36C-.92 .42 -1.12 .02 -.82 -.18C-1.1 -.52 -.78 -.8 -.46 -.72C-.34 -1.08 .34 -1.08 .46 -.72C.78 -.8 1.1 -.52 .82 -.18C1.12 .02 .92 .42 .42 .36C.24 .5 -.24 .5 -.42 .36Z'], ['t', 'M-.06 .34L-.3 .06M.06 .34L.3 -.02M0 .3V-.14']] },
  spruce: { w: 2, h: 3.8, sits: true, said: 'spruce', d: [['w', 'M-.12 1V.7H.12V1Z'], ['w', 'M0 -1L.42 -.5H.24L.7 .08H.44L1 .74H-1L-.44 .08H-.7L-.24 -.5H-.42Z']] },
  hill: { w: 8, h: 2.6, said: 'hill', d: [['g', 'M-1 1C-.56 1 -.5 -1 0 -1C.5 -1 .56 1 1 1Z']] },
  mountain: { w: 7, h: 4, said: 'mountain', d: [['g', 'M-1 1L-.28 -.72L-.1 -.98L.06 -.8L.34 -.22L.5 -.36L1 1Z'], ['w', 'M-.38 -.48L-.28 -.72L-.1 -.98L.06 -.8L.2 -.5L.08 -.6L-.04 -.42L-.16 -.6L-.26 -.42Z']] },
  cliff: { w: 5, h: 5, said: 'cliff with a vertical face', d: [['g', 'M-1 -1H.6V1H-1Z'], ['t', 'M.6 -.6L.4 -.5L.46 -.3M.6 .1L.3 .2L.38 .46M-.3 -.2L-.1 -.1L-.2 .14M-.7 .4L-.46 .5M.6 .66L.46 .74']] },
  bridge: { w: 9, h: 2.6, said: 'bridge', d: [['g', 'M-1 -.6H1V1H.8C.74 -.5 -.74 -.5 -.8 1H-1Z'], ['l', 'M-1 -1H1'], ['t', range(13, (i) => `M${n1(spread(13, i, -0.98, 0.98))} -1V-.6`).join('')]] },
  water: { w: 8, h: 1.6, said: 'water', d: (W, H) => { const n = Math.max(2, Math.round(W / 26)); const top = waveLine(-1, 1, -1 + 3 / (H / 2), (t) => (-3 / (H / 2)) * Math.cos(2 * Math.PI * n * t), 12 * n); return [['g0', `${top}V1H-1Z`], ['l', top]] } },
  dam: { w: 6, h: 3, said: 'dam with water on its left', d: [['g0', 'M-1 -.7H.12V1H-1Z'], ['t', 'M-1 -.7H.12M-.8 -.5H-.6M-.4 -.3H-.2'], ['w', 'M.1 -1H.34L.8 1H.1Z'], ['l', 'M-1 1H1']] },
  stairs: { w: 4, h: 2.6, said: 'stairs', n: [2, 20, 5, 'Number of steps'], tell: (n) => `${n} steps`, d: (W, H, it) => [['g', `M-1 1${range(it.n, (i, n) => `V${n1(1 - (2 * (i + 1)) / n)}H${n1(-1 + (2 * (i + 1)) / n)}`).join('')}V1Z`]] },
  ladder: { w: 0.8, h: 4, said: 'ladder', d: (W, H) => [['l', range(Math.max(3, Math.round(H / 11)), (i, n) => `M-1 ${n1(-1 + (2 * (i + 0.5)) / n)}H1`).join('')], ['b', 'M-1 -1V1M1 -1V1']] },
  lift: { w: 2, h: 3.6, said: 'lift (elevator car) on its cable', d: [['l', 'M0 -1V-.66'], ['w', 'M-1 -.66H1V1H-1Z'], ['t', 'M-.72 1V-.42H.72V1M0 -.42V1'], ['k', 'M-.3 -.66H.3V-.74H-.3Z']] },
  crane: { w: 6, h: 6, sits: true, said: 'crane', d: [['t', 'M-.42 -1L-.92 -.68M-.42 -1L.8 -.68M.62 -.6V.1'], ['w', 'M-.52 -.68H-.32V.96H-.52Z'], ['t', range(8, (i) => `M-.52 ${n1(-0.56 + i * 0.19)}L-.32 ${n1(-0.46 + i * 0.19)}L-.52 ${n1(-0.37 + i * 0.19)}`).join('')], ['w', 'M-.98 -.7H.96V-.6H-.98Z'], ['w', 'M-.96 -.6H-.74V-.38H-.96Z'], ['l', 'M-.42 -1V-.7M.62 .1Q.62 .15 .67 .15Q.72 .15 .72 .1'], ['b', 'M-.7 .97H-.14']] },
  windturbine: { w: 3.6, h: 5.6, sits: true, said: 'wind turbine', d: [['w', 'M-.05 -.32H.05L.1 1H-.1Z'], ['w', 'M0 -.36L-.1 -.62L0 -1L.07 -.62ZM0 -.36L.4 -.32L.98 .02L.36 -.16ZM0 -.36L-.32 -.14L-.98 .02L-.46 -.3Z'], ['w', 'o', 0, -0.36, 0.09]] },
  sun: { w: 2, h: 2, keep: true, said: 'Sun', d: [['w', 'o', 0, 0, 0.54], ['l', range(12, (i) => { const a = (Math.PI * i) / 6; return `M${n1(0.7 * Math.cos(a))} ${n1(0.7 * Math.sin(a))}L${n1((i % 2 ? 0.88 : 1) * Math.cos(a))} ${n1((i % 2 ? 0.88 : 1) * Math.sin(a))}` }).join('')]] },
  moon: { w: 1.2, h: 1.2, keep: true, said: 'Moon', d: [['w', 'o', 0, 0, 1], ['t', 'o', -0.34, -0.3, 0.24], ['t', 'o', 0.36, 0.16, 0.3], ['t', 'o', -0.24, 0.5, 0.16], ['t', 'o', 0.3, -0.54, 0.12]] },
  earth: { w: 2.6, h: 2.6, keep: true, said: 'Earth', d: [['w', 'o', 0, 0, 1], ['s', 'M-.62 -.68C-.3 -.9 .02 -.86 -.02 -.6C-.06 -.4 -.34 -.42 -.4 -.18C-.3 0 0 0 0 .26C0 .52 -.26 .56 -.3 .84C-.5 .6 -.42 .3 -.62 .12C-.8 0 -.94 -.24 -.62 -.68ZM.36 -.72C.6 -.66 .84 -.4 .9 -.12C.72 -.02 .8 .3 .56 .4C.36 .3 .46 0 .3 -.1C.14 -.24 .2 -.6 .36 -.72Z']] },
  cloud: { w: 3, h: 1.6, said: 'cloud', d: [['w', 'M-.62 .92C-1.12 .92 -1.12 .1 -.68 .06C-.68 -.5 -.3 -.66 -.12 -.4C.02 -1.14 .62 -1.06 .6 -.24C1.1 -.3 1.16 .92 .62 .92Z']] },
  lightning: { w: 1, h: 2.4, said: 'lightning', d: [['w', 'M.24 -1L-.72 .12H-.08L-.4 1L.76 -.26H.1L.62 -1Z']] },
  swing: { w: 3.2, h: 3.2, sits: true, said: 'swing', d: [['b', 'M-.76 -.96H.76'], ['l', 'M-.76 -.96L-1 1M-.76 -.96L-.52 1M.76 -.96L1 1M.76 -.96L.52 1'], ['t', 'M-.24 -.96V.5M.24 -.96V.5'], ['b', 'M-.32 .52H.32']] },
  slide: { w: 4.4, h: 3, sits: true, said: 'playground slide', d: [['l', 'M-.98 1L-.78 -.62M-.72 1L-.56 -.62M-.93 .6H-.68M-.89 .24H-.64M-.84 -.12H-.6M-.8 -.44H-.58M-.78 -.62V-1H-.56V-.62M.1 1V.34'], ['b', 'M-.82 -.62H-.56C-.2 -.6 .12 .82 .66 .82H1']] },
  trampoline: { w: 3.6, h: 1, sits: true, said: 'trampoline', d: [['l', 'M-.92 -.8L-.72 1M.92 -.8L.72 1M-.4 -.72L-.3 1M.4 -.72L.3 1'], ['t', 'M-.98 -.86Q0 -.46 .98 -.86'], ['b', 'M-1 -.9H1']] },
  hoop: { w: 1.8, h: 4.2, sits: true, said: 'basketball hoop', way: ['it opens towards', 0], d: [['b', 'M-.8 1V-.72H-.2M-1 1H-.5'], ['w', 'M-.24 -1H-.06V-.54H-.24Z'], ['b', 'M-.06 -.62H.9'], ['t', 'M.04 -.62L.24 -.34H.68L.88 -.62M.3 -.62L.56 -.34M.62 -.62L.36 -.34M.14 -.48H.78']] },
  goal: { w: 4, h: 2.2, sits: true, said: 'goal', d: [['t', `${range(11, (i) => `M${n1(spread(11, i))} -1V1`).join('')}${range(6, (i) => `M-1 ${n1(spread(6, i))}H1`).join('')}`], ['b', 'M-1 1V-1H1V1']] },
  looptrack: { w: 7, h: 4, said: 'track with a loop', d: [['l', 'M-1 -1C-.76 -.1 -.6 1 -.3 1H1'], ['l', 'o', 0.12, 0.28, 0.72]] },
  bucket: { w: 1.2, h: 1.2, sits: true, said: 'bucket', d: [['l', 'M-.9 -.4C-.8 -1.2 .8 -1.2 .9 -.4'], ['w', 'M-1 -.4H1L.7 1H-.7Z'], ['t', 'M-.94 -.12H.94']] },
  hammer: { w: 1.2, h: 2.6, said: 'hammer', d: [['w', 'M-.14 -.7H.14L.2 1H-.2Z'], ['w', 'M-.8 -1H-.5V-.94H.4Q.8 -.94 1 -.62Q.6 -.7 .4 -.68H-.5V-.62H-.8Z']] },
  wrench: { w: 3, h: 0.8, said: 'wrench', d: [['w', 'M-1 -.52L-.82 -1H-.68Q-.5 -.96 -.44 -.36H.72Q1 -.3 1 0Q1 .3 .72 .36H-.44Q-.5 .96 -.68 1H-.82L-1 .52L-.76 .3V-.3Z'], ['l', 'o', 0.84, 0, 0.18]] },
  // ---- meters
  thermometer: { w: 0.5, h: 2.6, said: 'thermometer', d: (W, H) => [['w', 'M-.42 .8V-.9Q-.42 -1 0 -1Q.42 -1 .42 -.9V.8Z'], ['k', 'o', 0, 1 - 8 / H * 1.6, 0.98], ['b', 'M0 .8V-.25'], ...range(6, (i) => ['t', `M.42 ${n1(-0.82 + i * 0.24)}H1`])] },
  forcemeter: { w: 0.7, h: 2.8, said: 'force meter (spring scale)', d: [['w', 'M-.7 -.76H.7V.42H-.7Z'], ['l', 'o', 0, -0.88, 0.42], ...range(6, (i) => ['t', `M-.7 ${n1(-0.58 + i * 0.17)}H${i % 2 ? -0.25 : 0.05}`]), ['b', 'M.3 -.76V-.2'], ['l', hook(0.42, 1)]] },
  scales: { w: 2, h: 1, sits: true, said: 'scales', d: [['l', 'M0 -.75V-.3'], ['w', 'M-1 -1H1V-.72H-1Z'], ['w', 'M-.72 -.3H.72L1 1H-1Z'], ['t', 'M-.42 .1H.42V.66H-.42Z']] },
  gauge: { w: 1.2, h: 1.6, said: 'pressure gauge', d: [['l', 'M-.16 .5V1M.16 .5V1'], ['w', 'o', 0, -0.25, 1], ['l', 'M0 -.25L.45 -.62'], ['k', 'o', 0, -0.25, 0.1], ['x', 'p', 0, 0.12, 12], ...range(5, (i) => { const a = Math.PI * (1.15 - i * 0.325); return ['t', `M${n1(0.95 * Math.cos(a))} ${n1(-0.25 - 0.71 * Math.sin(a))}L${n1(0.78 * Math.cos(a))} ${n1(-0.25 - 0.585 * Math.sin(a))}`] })] },
  stopwatch: { w: 1.2, h: 1.5, said: 'stopwatch', d: [['b', 'M-.2 -.96H.2'], ['l', 'M0 -.96V-.6M.66 -.66L.8 -.8'], ['w', 'o', 0, 0.2, 1], ['l', 'M0 .2V-.38M0 .2L.34 .44'], ['k', 'o', 0, 0.2, 0.09]] },
  ruler: { w: 4, h: 0.6, said: 'ruler', d: (W) => [['w', 'M-1 -1H1V1H-1Z'], ...range(Math.max(3, Math.round(W / 6)) - 1, (i, n) => ['t', `M${n1(-1 + (2 * (i + 1)) / (n + 1))} -1V${(i + 1) % 4 ? -0.5 : 0}`])] },
  tape: { w: 2.6, h: 1.2, said: 'tape measure', d: (W, H) => [['w', 'M-.2 .5H1V.86H-.2Z'], ['t', range(7, (i) => `M${n1(0.1 + i * 0.13)} .5V${i % 2 ? 0.68 : 0.76}`).join('')], ['b', 'M1 .44V1'], ['w', 'M-1 -.7Q-1 -1 -.86 -1H-.34Q-.08 -1 -.08 -.4V.7Q-.08 1 -.2 1H-.86Q-1 1 -1 .7Z'], ['l', 'o', -0.55, 0, 0.5]] },
  geiger: { w: 3, h: 1, said: 'Geiger counter', d: [['l', 'M.1 0H.4'], ['w', 'M-1 -.45H.1V.45H-1Z'], ['d', 'M-.94 0H.1'], ['w', 'M.4 -1H1V1H.4Z'], ['x', 'GM', 0.7, 0, 12]] },
  // ---- heat and matter in vessels
  flame: { w: 0.8, h: 1.2, said: 'flame', d: [['w', 'M0 1C-.85 1 -1.05 .3 -.62 -.2C-.5 .02 -.4 .08 -.26 .1C-.4 -.4 -.12 -.8 .16 -1C.12 -.5 .98 -.25 .86 .42C.78 .84 .42 1 0 1Z'], ['t', 'M0 .98C-.4 .9 -.36 .48 0 .22C.4 .5 .4 .9 0 .98Z']] },
  hotplate: { w: 2.4, h: 0.7, said: 'hot plate', sits: true, d: [['w', 'M-.8 -1H.8V-.6H-.8Z'], ['w', 'M-1 -.6H1V1H-1Z'], ['l', 'o', 0.6, 0.2, 0.42], ['l', 'M.6 .2V-.2'], ['t', 'M-.7 .2H.2']] },
  kettle: { w: 2, h: 1.7, sits: true, said: 'kettle', d: [['l', 'M-.42 -.62C-.42 -1.1 .42 -1.1 .42 -.62'], ['w', 'M.5 -.1L.92 -.5L1 -.36L.66 .4Z'], ['w', 'M-.56 -.5H.42C.7 .1 .74 .5 .66 1H-.8C-.88 .5 -.84 .1 -.56 -.5Z'], ['t', 'M-.6 -.4H.46'], ['k', 'o', -0.07, -0.58, 0.09]] },
  ice: { w: 1.2, h: 1.2, sits: true, mid: true, said: 'piece of ice', d: [['g', 'M-.8 -1H.78Q1 -1 1 -.78V.8Q1 1 .8 1H-.78Q-1 1 -1 .8V-.8Q-1 -1 -.8 -1Z'], ['t', 'M-.7 -.3L-.3 -.7M-.7 .1L-.52 -.08M.4 .74L.74 .4']] },
  beaker: { w: 1.6, h: 2, sits: true, said: 'beaker', n: [0, 100, 60, 'Filled (%)'], tell: (n) => `${n} % full`, d: (W, H, it) => [...(it.n ? [['g0', `M-.86 ${n1(1 - it.n * 0.018)}H.86V.88Q.86 1 .7 1H-.7Q-.86 1 -.86 .88Z`], ['t', `M-.86 ${n1(1 - it.n * 0.018)}H.86`]] : []), ...flask] },
  calorimeter: { w: 2.2, h: 2.4, said: 'calorimeter (insulated vessel with a lid and a thermometer)', d: [['s', 'M-1 -.55V1H1V-.55H.74V.76H-.74V-.55Z'], ['l', 'M-1 -.55V1H1V-.55H.74V.76H-.74V-.55Z'], ['g0', 'M-.74 -.1H.74V.76H-.74Z'], ['t', 'M-.74 -.1H.74'], ['w', 'M-1 -.72H1V-.55H-1Z'], ['w', 'M-.08 -1H.08V.4H-.08Z'], ['k', 'o', 0, 0.42, 0.13], ['b', 'M0 .4V-.3']] },
  gascylinder: { w: 2, h: 2.8, said: 'cylinder with a piston and gas', n: [10, 90, 60, 'Gas (%)'], tell: (n) => `the gas fills ${n} % of it`, d: (W, H, it) => {
    const top = 0.94 - it.n * 0.0165
    return [['l', 'M-1 -.8V1H1V-.8'], ['w', `M-.97 ${n1(top - 0.12)}H.97V${n1(top)}H-.97Z`], ['l', `M0 ${n1(top - 0.12)}V-1M-.3 -1H.3`], ...range(14, (i) => ['k', 'o', -0.85 + ((i * 0.7549 + 0.3) % 1) * 1.7, top + 0.06 + ((i * 0.5698 + 0.5) % 1) * (0.86 - top), 0.045])]
  } },
  utube: { w: 1.6, h: 2.4, said: 'U-tube manometer', n: [-80, 80, 40, 'Difference (%)'], tell: (n) => (n ? `the liquid stands higher on the ${n > 0 ? 'right' : 'left'}` : 'the liquid is level'), d: (W, H, it) => [['g0', `M-1 ${n1(it.n * 0.006)}V.3C-1 1.23 1 1.23 1 .3V${n1(-it.n * 0.006)}H.6V.3C.6 .72 -.6 .72 -.6 .3V${n1(it.n * 0.006)}Z`], ['t', `M-1 ${n1(it.n * 0.006)}H-.6M.6 ${n1(-it.n * 0.006)}H1`], ['l', 'M-1 -1V.3C-1 1.23 1 1.23 1 .3V-1M-.6 -1V.3C-.6 .72 .6 .72 .6 .3V-1']] },
  particles: { w: 2.4, h: 2.4, said: 'box with particles', n: [1, 60, 12, 'Particles'], tell: (n) => `${n} particles`, d: (W, H, it) => [['w', 'M-1 -1H1V1H-1Z'], ...range(it.n, (i) => ['p', 'o', -0.86 + ((i * 0.7549 + 0.3) % 1) * 1.72, -0.86 + ((i * 0.5698 + 0.5) % 1) * 1.72, 0.075])] },
  transfer: { w: 1.6, h: 1.2, said: 'block arrow (energy transfer)', way: ['it points', 0], d: [['w', 'M-1 -.46H.05V-1L1 0L.05 1V.46H-1Z']] },
  bars: { w: 4, h: 3, said: 'bar chart of energies', v: ['3, 5, 2', 'Values'], names: ['E_k, E_p, Q', 'Names'], tell: (n, it) => `bars ${valuesOf(it.v).map((v, i) => `${(it.u || '').split(/[,;]/)[i]?.trim() || i + 1} = ${v}`).join(', ')}`, d: (W, H, it) => {
    const vs = valuesOf(it.v)
    const [hi, lo] = [Math.max(0, ...vs, 0.001), Math.min(0, ...vs)]
    const y = (v) => 0.98 - (1.8 * (v - lo)) / (hi - lo)
    const names = (it.u || '').split(/[,;]/).map((s) => s.trim())
    const wide = 2 / Math.max(1, vs.length)
    return [['>', -1, 1, -1, -1.08], ...vs.flatMap((v, i) => [['g', `M${n1(-1 + wide * (i + 0.2))} ${n1(y(0))}V${n1(y(v))}H${n1(-1 + wide * (i + 0.8))}V${n1(y(0))}Z`], ...(names[i] ? [['x', names[i], -1 + wide * (i + 0.5), 1 + 13 / (H / 2), 13]] : [])]), ['l', `M-1 ${n1(y(0))}H1`]]
  } },
  // ---- waves, sound and light
  pulse: { w: 4, h: 1, said: 'wave pulse', way: ['it moves', 0], d: () => [['l', waveLine(-1, 1, 0.9, (t) => -1.8 * Math.exp(-(((t - 0.45) / 0.09) ** 2)))], ['>', 0.35, -0.55, 0.85, -0.55]] },
  standing: { w: 6, h: 1.4, said: 'standing wave on a string with fixed ends', n: [1, 8, 3, 'Loops'], tell: (n) => `${n} loop${n > 1 ? 's' : ''}`, d: (W, H, it) => [['l', waveLine(-1, 1, 0, (t) => -Math.sin(Math.PI * it.n * t), 24 * it.n)], ['d', waveLine(-1, 1, 0, (t) => Math.sin(Math.PI * it.n * t), 24 * it.n)], ['b', 'M-1 -.6V.6M1 -.6V.6']] },
  openpipe: { w: 5, h: 1, said: 'pipe open at both ends with its standing wave', n: [1, 6, 1, 'Harmonic'], tell: (n) => `harmonic ${n}`, d: (W, H, it) => [1, -1].map((s) => [s > 0 ? 't' : 'd', waveLine(-1, 1, 0, (t) => 0.86 * s * Math.cos(Math.PI * it.n * t), 24 * it.n)]).concat([['l', 'M-1 -1H1M-1 1H1']]) },
  closedpipe: { w: 5, h: 1, said: 'pipe closed at one end with its standing wave', n: [1, 6, 1, 'Resonance'], tell: (n) => `resonance ${n}: ${2 * n - 1} quarter wavelength${n > 1 ? 's' : ''}`, d: (W, H, it) => [1, -1].map((s) => [s > 0 ? 't' : 'd', waveLine(-1, 1, 0, (t) => 0.86 * s * Math.cos(Math.PI * (it.n - 0.5) * t), 24 * it.n)]).concat([['l', 'M-1 -1H1V1H-1']]) },
  fork: { w: 0.7, h: 2, said: 'tuning fork', d: [['w', 'M-1 -1H-.6V0Q-.6 .22 0 .22Q.6 .22 .6 0V-1H1V.05Q1 .45 .2 .5V1H-.2V.5Q-1 .45 -1 .05Z']] },
  speaker: { w: 1.4, h: 1.4, said: 'loudspeaker', way: ['its sound goes', 0], d: [['w', 'M-1 -.35H-.55L.05 -.95V.95L-.55 .35H-1Z'], ['l', 'M-.55 -.35V.35'], ['t', 'M.3 -.4Q.52 0 .3 .4M.56 -.65Q.92 0 .56 .65M.82 -.9Q1.3 0 .82 .9']] },
  planefronts: { w: 3, h: 2.4, said: 'plane wavefronts', way: ['they move', 0], n: [2, 14, 5, 'Wavefronts'], tell: (n) => `${n} wavefronts`, d: (W, H, it) => [...range(it.n, (i, n) => ['l', `M${n1(spread(n, i, -1, 0.7))} -1V1`]), ['>', 0.45, 0, 1, 0]] },
  roundfronts: { w: 3, h: 3, keep: true, said: 'circular wavefronts from a point source', n: [1, 12, 4, 'Wavefronts'], tell: (n) => `${n} wavefronts`, d: (W, H, it) => [...range(it.n, (i, n) => ['l', 'o', 0, 0, (i + 1) / n]), ['k', 'o', 0, 0, 0.06]] },
  slits: { w: 0.3, h: 4, said: 'barrier with slits', n: [1, 8, 2, 'Slits'], tell: (n) => `${n} slit${n > 1 ? 's' : ''}`, d: (W, H, it) => {
    const gap = Math.min(0.14, 0.5 / it.n)
    const at = range(it.n, (i, n) => (n === 1 ? 0 : spread(n, i, -Math.min(0.75, 0.16 * (n - 1)), Math.min(0.75, 0.16 * (n - 1)))))
    return [-1, ...at.map((y) => y + gap / 2)].map((y, i) => ['k', `M-1 ${n1(y)}H1V${n1(i < at.length ? at[i] - gap / 2 : 1)}H-1Z`])
  } },
  grating: { w: 0.3, h: 3, said: 'diffraction grating', d: (W, H) => range(Math.max(6, Math.round(H / 5)), (i, n) => ['b', `M0 ${n1(-1 + (2 * i) / n)}V${n1(-1 + (2 * (i + 0.55)) / n)}`]) },
  screen: { w: 0.3, h: 4, said: 'screen', d: (W, H) => [['b', 'M-1 -1V1'], ...range(Math.max(4, Math.round(H / 9)), (i, n) => { const y = -0.95 + (1.9 * i) / n; return ['t', `M-1 ${n1(y)}L1 ${n1(y + 8 / H)}`] })] },
  hollowmirror: { w: 0.8, h: 3, said: 'concave mirror', way: ['its hollow side towards', 180], d: curved(true) },
  roundmirror: { w: 0.8, h: 3, said: 'convex mirror', way: ['its round side towards', 180], d: curved(false) },
  glassprism: { w: 2.4, h: 2, said: 'glass prism', d: [['g', 'M0 -1L1 1H-1Z']] },
  glassblock: { w: 3, h: 1.4, said: 'glass block', d: [['g', 'M-1 -1H1V1H-1Z']] },
  eye: { w: 1.2, h: 0.8, said: 'eye', d: [['w', 'M-1 0Q0 -1.7 1 0Q0 1.7 -1 0Z'], ['l', 'o', 0, 0, 0.68], ['k', 'o', 0, 0, 0.3]] },
  bulb: { w: 1, h: 1.5, said: 'light source', d: [['w', 'M-.3 .42C-.3 .1 -.86 -.02 -.86 -.42C-.86 -.76 -.46 -1 0 -1C.46 -1 .86 -.76 .86 -.42C.86 -.02 .3 .1 .3 .42Z'], ['t', 'M-.14 .42L-.3 -.3L0 -.12L.3 -.3L.14 .42'], ['w', 'M-.3 .42H.3V.86H-.3Z'], ['t', 'M-.3 .64H.3'], ['l', 'M-.12 1H.12']] },
  laser: { w: 2, h: 0.6, said: 'laser', way: ['its beam goes', 0], d: [['w', 'M-1 -1H.72V1H-1Z'], ['k', 'M.72 -.4H1V.4H.72Z'], ['t', 'M-.7 -1V1']] },
  // ---- electricity and magnetism
  positive: { w: 0.8, h: 0.8, keep: true, said: 'positive point charge', d: [['w', 'o', 0, 0, 1], ['l', 'M-.45 0H.45M0 -.45V.45']] },
  negative: { w: 0.8, h: 0.8, keep: true, said: 'negative point charge', d: [['w', 'o', 0, 0, 1], ['l', 'M-.45 0H.45']] },
  plusplate: { w: 4, h: 0.4, said: 'positively charged plate', d: (W) => [['w', 'M-1 -1H1V1H-1Z'], ...range(Math.max(2, Math.round(W / 16)), (i, n) => { const x = -1 + (2 * (i + 0.5)) / n; return ['t', `M${n1(x - 5 / W)} 0H${n1(x + 5 / W)}M${n1(x)} -.52V.52`] })] },
  minusplate: { w: 4, h: 0.4, said: 'negatively charged plate', d: (W) => [['w', 'M-1 -1H1V1H-1Z'], ...range(Math.max(2, Math.round(W / 16)), (i, n) => { const x = -1 + (2 * (i + 0.5)) / n; return ['t', `M${n1(x - 5 / W)} 0H${n1(x + 5 / W)}`] })] },
  outofpage: { w: 0.6, h: 0.6, keep: true, said: 'vector or current out of the page', d: [['w', 'o', 0, 0, 1], ['k', 'o', 0, 0, 0.3]] },
  intopage: { w: 0.6, h: 0.6, keep: true, said: 'vector or current into the page', d: [['w', 'o', 0, 0, 1], ['l', 'M-.7 -.7L.7 .7M-.7 .7L.7 -.7']] },
  fieldin: { w: 4, h: 3, said: 'uniform field into the page', d: marks(cross) },
  fieldout: { w: 4, h: 3, said: 'uniform field out of the page', d: (W, H) => marks((x, y) => [['k', 'o', x, y, 2.6 / (Math.min(W, H) / 2)]])(W, H) },
  fieldside: { w: 4, h: 3, said: 'uniform field, its lines along the arrows', n: [2, 12, 4, 'Field lines'], way: ['the field points', 0], tell: (n) => `${n} field lines`, d: (W, H, it) => range(it.n, (i, n) => ['>', -1, spread(n, i), 1, spread(n, i)]) },
  fieldradial: { w: 3, h: 3, keep: true, said: 'radial field', n: [4, 24, 8, 'Field lines'], v: ['out', 'Direction', ['out', 'in']], tell: (n, it) => `${n} field lines pointing ${it.v === 'in' ? 'in' : 'out'}`, d: (W, H, it) => range(it.n, (i, n) => { const a = (2 * Math.PI * i) / n; const p = [0.22, 1].map((r) => [r * Math.cos(a), r * Math.sin(a)]); return ['>', ...(it.v === 'in' ? [...p[1], ...p[0]] : p.flat())] }) },
  fieldround: { w: 3, h: 3, keep: true, said: 'circular field lines', n: [1, 8, 3, 'Field lines'], v: ['counterclockwise', 'Direction', ['counterclockwise', 'clockwise']], tell: (n, it) => `${n} circles, ${it.v}`, d: (W, H, it) => range(it.n, (i, n) => { const r = (i + 1) / n; const s = it.v === 'clockwise' ? 1 : -1; return [['l', 'o', 0, 0, r], ['h', r, 0, Math.PI * (s > 0 ? 0.5 : -0.5)], ['h', -r, 0, Math.PI * (s > 0 ? -0.5 : 0.5)]] }).flat() },
  fielddipole: { w: 5, h: 4, said: 'field of a dipole', way: ['its lines leave towards', 0], d: () => [...[0.34, 0.62, 0.98].flatMap((k) => [-1, 1].map((s) => ['l', `M.3 0C${n1(0.3 + k * 0.62)} ${n1(s * k * 1.3)} ${n1(-0.3 - k * 0.62)} ${n1(s * k * 1.3)} -.3 0`])), ...[0.34, 0.62, 0.98].flatMap((k) => [-1, 1].map((s) => ['h', -0.04, s * k * 0.975, Math.PI])), ['>', 0.3, 0, 1, 0], ['>', -1, 0, -0.3, 0]] },
  barmagnet: { w: 3, h: 0.8, said: 'bar magnet', way: ['its N pole towards', 180], d: [['w', 'M-1 -1H1V1H-1Z'], ['s', 'M-1 -1H0V1H-1Z'], ['l', 'M0 -1V1'], ['x', 'N', -0.5, 0, 15], ['x', 'S', 0.5, 0, 15]] },
  horseshoe: { w: 2, h: 2.2, said: 'horseshoe magnet', way: ['its N pole on the side of', 180], d: [['w', 'M-1 1V-.1C-1 -1.3 1 -1.3 1 -.1V1H.45V-.1C.45 -.6 -.45 -.6 -.45 -.1V1Z'], ['s', 'M-1 1V.5H-.45V1Z'], ['l', 'M-1 .5H-.45M.45 .5H1'], ['x', 'N', -0.725, 0.75, 13], ['x', 'S', 0.725, 0.75, 13]] },
  compass: { w: 1.2, h: 1.2, keep: true, said: 'compass', way: ['its needle points', 90], d: [['w', 'o', 0, 0, 1], ['k', 'M0 -.82L.2 0H-.2Z'], ['w', 'M0 .82L.2 0H-.2Z']] },
  solenoid: { w: 4, h: 1.4, said: 'coil (solenoid)', n: [2, 20, 7, 'Turns'], tell: (n) => `${n} turns`, d: (W, H, it) => solenoid(it.n, false) },
  coresolenoid: { w: 5, h: 1.4, said: 'coil with an iron core', n: [2, 20, 7, 'Turns'], tell: (n) => `${n} turns`, d: (W, H, it) => solenoid(it.n, true) },
  ironcore: { w: 3, h: 2.4, said: 'iron core', d: [['g', 'M-1 -1H1V1H-1ZM-.6 -.5V.5H.6V-.5Z']] },
  transformer: { w: 3.6, h: 2.6, said: 'transformer with an iron core', d: [['g', 'M-.6 -1H.6V1H-.6ZM-.3 -.55V.55H.3V-.55Z'], ...[-1, 1].flatMap((s) => [['l', `${range(s < 0 ? 5 : 3, (i, n) => { const y = spread(n, i, s < 0 ? -0.36 : -0.24, s < 0 ? 0.36 : 0.24); return `M${s * 0.68} ${n1(y - 0.05)}L${s * 0.24} ${n1(y + 0.05)}` }).join('')}M${s} ${s < 0 ? -0.41 : -0.29}H${s * 0.68}M${s} ${s < 0 ? 0.31 : 0.19}H${s * 0.68}`]])] },
  loop: { w: 2, h: 1.6, said: 'wire loop', d: [['l', 'M-.16 1V.78C-1.3 .78 -1.3 -1 0 -1C1.3 -1 1.3 .78 .16 .78V1']] },
  // ---- matter and radiation
  proton: { w: 0.7, h: 0.7, keep: true, said: 'proton', d: [['p', 'o', 0, 0, 1], ['x', 'p^+', 0, 0, 12]] },
  neutron: { w: 0.7, h: 0.7, keep: true, said: 'neutron', d: [['w', 'o', 0, 0, 1], ['x', 'n', 0, 0, 12]] },
  electron: { w: 0.6, h: 0.6, keep: true, said: 'electron', d: [['w', 'o', 0, 0, 1], ['x', 'e^-', 0, 0, 11]] },
  positron: { w: 0.6, h: 0.6, keep: true, said: 'positron', d: [['w', 'o', 0, 0, 1], ['x', 'e^+', 0, 0, 11]] },
  alpha: { w: 0.9, h: 0.9, keep: true, said: 'alpha particle', d: [['p', 'o', 0, -0.46, 0.5], ['p', 'o', 0, 0.46, 0.5], ['w', 'o', -0.46, 0, 0.5], ['w', 'o', 0.46, 0, 0.5]] },
  nucleus: { w: 1.6, h: 1.6, keep: true, said: 'nucleus', n: [2, 60, 14, 'Nucleons'], tell: (n) => `${n} nucleons drawn`, d: (W, H, it) => cluster(it.n) },
  atom: { w: 3, h: 3, keep: true, said: 'atom model with electrons on shells', v: ['2, 4', 'Electrons on the shells'], tell: (n, it) => `electrons on the shells: ${valuesOf(it.v).join(', ')}`, d: (W, H, it) => {
    const vs = valuesOf(it.v).map((x) => Math.max(0, Math.min(18, Math.round(x)))).slice(0, 6)
    return [['p', 'o', 0, 0, 0.13], ...vs.flatMap((k, i) => {
      const r = 0.3 + (0.64 * (i + 1)) / vs.length
      return [['t', 'o', 0, 0, r], ...range(k, (j) => ['k', 'o', r * Math.cos((2 * Math.PI * j) / k + i * 0.6), -r * Math.sin((2 * Math.PI * j) / k + i * 0.6), 0.05])]
    })]
  } },
  photon: { w: 2.4, h: 0.5, said: 'photon or radiation (a wavy arrow)', way: ['it goes', 0], d: (W) => { const n = Math.max(2, Math.round(W / 14)); const x1 = 1 - 20 / W; return [['l', waveLine(-1, x1, 0, (t) => -0.8 * Math.sin(2 * Math.PI * n * t), 16 * n)], ['>', x1, 0, 1, 0]] } },
  levels: { w: 3, h: 4.5, said: 'energy level diagram', v: ['-13.6, -3.4, -1.51, -0.85, 0', 'Energies'], u: ['eV', 'Unit'], tell: (n, it) => `levels at ${valuesOf(it.v).join(', ')}${it.u ? ` ${it.u}` : ''}`, d: (W, H, it) => {
    const vs = [...new Set(valuesOf(it.v))].sort((a, b) => a - b)
    const [lo, hi] = [vs[0] ?? 0, vs.at(-1) ?? 1]
    const y = (v) => (hi > lo ? 0.96 - (1.72 * (v - lo)) / (hi - lo) : 0)
    let last = Infinity
    return [['>', -1, 1, -1, -1], ['x', 'E', -1 + 13 / (W / 2), -0.98, 14], ...(it.u ? [['x', `(${it.u})`, -1 + (24 + it.u.length * 3) / (W / 2), -0.98, 11, 'plain']] : []), ...vs.flatMap((v) => {
      // a number that would stand on the one below it is left out
      const room = (last - y(v)) * (H / 2) >= 11
      if (room) last = y(v)
      return [['l', `M-1 ${n1(y(v))}H1`], ...(room ? [['x', said(v), -1 - 6 / (W / 2), y(v), 11, 'end']] : [])]
    })]
  } },
  // ---- logic
  and: { w: 2, h: 1.2, said: 'AND gate', d: gate(AND, 2) },
  or: { w: 2, h: 1.2, said: 'OR gate', d: gate(OR, 2) },
  not: { w: 2, h: 1.2, said: 'NOT gate', d: gate('M-.55 -.8L.55 0L-.55 .8Z', 1, true) },
  nand: { w: 2, h: 1.2, said: 'NAND gate', d: gate(AND.replace(/ \.8 -\.9/, ' .7 -.9').replace(' .8 .9', ' .7 .9'), 2, true) },
  nor: { w: 2, h: 1.2, said: 'NOR gate', d: gate(OR.replace('.6 0', '.5 0').replace('.5 -.5', '.4 -.5').replace('.5 .5', '.4 .5'), 2, true) },
  // ---- shapes and marks
  ellipse: { w: 4, h: 2.4, said: 'ellipse', shape: true, d: [['e']] },
  parabola: { w: 4, h: 3, said: 'parabola', shape: true, d: [['l', 'M-1 -1Q0 3 1 -1']] },
  brace: { w: 3, h: 0.5, said: 'brace', d: (W) => { const a = Math.min(0.3, 9 / (W / 2)); return [['l', `M-1 -1Q-1 0 ${n1(-1 + a)} 0H${n1(-a)}Q0 0 0 1Q0 0 ${n1(a)} 0H${n1(1 - a)}Q1 0 1 -1`]] } },
}
// Three directions: na, nb, nc are their names, ra, rb, rc say that one points the other way. The first two lie on the
// page; the third stands out of it or goes into it, drawn aslant where it is clear of them. Their ends in the box, y down.
export const NAMES = ['na', 'nb', 'nc']
export function threeEnds(it) {
  const [a, b] = [it.ra ? -1 : 1, it.rb ? 1 : -1]
  const c = it.rc ? 0.51 : -0.51
  return [[a, 0], [0, b], [a * c, b * c]]
}
function solenoid(n, core) {
  const [a, b] = core ? [-0.62, 0.62] : [-0.86, 0.86]
  const step = (b - a) / n
  // the front of each turn; its back shows only without a core
  const front = range(n, (i) => `M${n1(a + step * i)} .6L${n1(a + step * (i + 0.5))} -.6`).join('')
  const back = range(n - 1, (i) => `M${n1(a + step * (i + 0.5))} -.6L${n1(a + step * (i + 1))} .6`).join('')
  return [...(core ? [['g', 'M-1 -.42H1V.42H-1Z']] : [['t', back]]), ['l', front], ['l', `M${n1(a)} .6V1M${n1(b - step / 2)} -.6V-1`]]
}

// drawn as one is used to seeing them: a corner sizes these without changing their shape
for (const k of ['cart', 'weight', 'person', 'car', 'bicycle', 'boat', 'runner', 'skier', 'parachutist', 'truck', 'bus', 'train', 'sled', 'plane', 'helicopter', 'rocket', 'satellite', 'balloon', 'trafficlight', 'roadsign', 'streetlamp', 'house', 'tree', 'spruce', 'crane', 'windturbine', 'cloud', 'lightning', 'swing', 'slide', 'trampoline', 'hoop', 'goal', 'looptrack', 'bucket', 'hammer', 'wrench', 'tape', 'kettle', 'scales', 'gauge', 'stopwatch', 'geiger', 'flame', 'hotplate', 'fork', 'speaker', 'eye', 'bulb', 'laser', 'horseshoe', 'transformer', 'and', 'or', 'not', 'nand', 'nor']) PARTS[k].ratio = true

export const isPart = (k) => Object.hasOwn(PARTS, k)
// (words only: what stands in a list of choices is one of them)
export function cleanPart(raw, num, str) {
  const p = PARTS[raw.kind]
  const it = { w: num(raw.w, 0.2, 40, p.w), h: num(raw.h, 0.1, 40, p.h) }
  if (p.keep) it.w = it.h = Math.max(it.w, it.h)
  if (raw.flip) it.flip = true
  if (p.n) it.n = Math.round(num(raw.n, p.n[0], p.n[1], p.n[2]))
  if (p.v) it.v = p.v[2] ? (p.v[2].includes(raw.v) ? raw.v : p.v[0]) : raw.v == null ? p.v[0] : str(raw.v, 80)
  if (raw.kind === 'three') {
    for (const k of NAMES) if (raw[k]) it[k] = str(raw[k], 40)
    // turned over, the first points the other way
    if (Boolean(raw.ra) !== Boolean(raw.flip)) it.ra = 1
    for (const k of ['rb', 'rc']) if (raw[k]) it[k] = 1
    delete it.flip
  }
  const word = p.u || p.names
  if (word) it.u = raw.u == null ? word[0] : str(raw.u, 80)
  return it
}
export const partWords = (it) => {
  const p = PARTS[it.kind]
  return `${p.said}${p.tell ? ` (${p.tell(it.n, it)})` : ''}`
}

// ---------------------------------------------------------------- drawing
const NUMBERS = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, Z: 0 }
// a path in the box −1..1 -> one in pixels
function stretched(d, a, b, m) {
  return d.replace(/([MLHVQCZ])([^MLHVQCZ]*)/g, (_, c, rest) => {
    const v = (rest.match(/-?\d*\.?\d+/g) || []).map(Number)
    if (!NUMBERS[c]) return c
    return c + v.map((x, i) => n1(c === 'H' || (c !== 'V' && i % 2 === 0) ? x * a * m : x * b)).join(' ')
  })
}
// The strokes of a part around (0, 0), as SVG. W, H in pixels. text(words, x, y, size, anchor, plain) and head(x, y,
// angle) come from public/figure.js, which knows letters and arrowheads.
export function partStrokes(it, W, H, { text, head, fill = '', dash = '' }) {
  const p = PARTS[it.kind]
  const [a, b, m] = [W / 2, H / 2, it.flip ? -1 : 1]
  const least = Math.min(a, b)
  const list = typeof p.d === 'function' ? p.d(W, H, it) : p.d
  const pen = (w, more = '') => `stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"${more}`
  const looks = {
    l: `fill="none" ${pen(1.6, dash)}`, t: `fill="none" ${pen(1.1)}`, b: `fill="none" ${pen(2.6)}`, d: `fill="none" stroke="${SOFT}" stroke-width="1.1" stroke-dasharray="4 3"`,
    w: `fill=${fill || `"${PAPER}"`} ${pen(1.6, dash)}`, g: `fill="${PALE}" fill-rule="evenodd" ${pen(1.6)}`, g0: `fill="${PALE}" stroke="none"`, s: `fill="${INK}" fill-opacity="0.16" stroke="none"`, k: `fill="${INK}" stroke="none"`,
    p: `fill="${SOFT}" fill-opacity="0.55" ${pen(1.1)}`,
  }
  return list.map((s) => {
    if (s[0] === 'e') return `<ellipse rx="${n1(a)}" ry="${n1(b)}" ${fill ? looks.w : looks.l}/>`
    if (s[0] === 'x') return text(s[1], s[2] * a * m, s[3] * b, s[4], s[5] === 'end' ? (m < 0 ? 'start' : 'end') : 'middle', s[5] === 'plain' || s[5] === 'end')
    if (s[0] === 'h') return head(s[1] * a * m, s[2] * b, m < 0 ? Math.PI - s[3] : s[3])
    if (s[0] === '>') {
      const [x1, y1, x2, y2] = [s[1] * a * m, s[2] * b, s[3] * a * m, s[4] * b]
      const t = Math.atan2(y2 - y1, x2 - x1)
      return `<path d="M${n1(x1)} ${n1(y1)}L${n1(x2 - 5 * Math.cos(t))} ${n1(y2 - 5 * Math.sin(t))}" ${looks.l}/>${head(x2, y2, t)}`
    }
    looks[s[0]] ||= `fill="${s[0]}" ${pen(1.6)}`
    if (s[1] === 'o') return `<circle cx="${n1(s[2] * a * m)}" cy="${n1(s[3] * b)}" r="${n1(s[4] * least)}" ${looks[s[0]]}/>`
    return `<path d="${stretched(s[1], a, b, m)}" ${looks[s[0]]}/>`
  }).join('')
}
