// Drawing on the graph (the tools in the bar of the graph builder, public/graphui.js): lines, shapes, angles, marks,
// text and a pen. What is drawn is a construction (public/graphgeo.js) in the axes' own numbers: a corner that was set
// on a point, a curve or a crossing stays on it, and what hangs on a point follows it.
//
// Press and pull, or click place by click; the tool stays in hand until V or Esc. The last thing drawn is selected:
// its colour, what is written beside it and its name are in the panel. The figure builder has the same keys.
// With Ctrl held two tools are another one (`OTHER`): Select draws a box, the pen is the eraser.

import * as F from './figure.js'
import * as G from './graphgeo.js'
import * as M from './graphgroup.js'
import * as Q from './graphforms.js'
import { MAKES, meetings, numberOf, withNumber } from './graphmake.js'
import { imaged, tangents, canImage, X_AXIS, Y_AXIS } from './graphmirror.js'
import { cleaned, evenly } from './graphhold.js'
import { t as word, uiLang } from './i18n.js'
import { slop } from './paperhand.js'

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const p6 = (v) => Number(Number(v).toPrecision(6)) + 0
const svg = (d) => `<svg viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`
const DOT = (x, y) => `<circle cx="${x}" cy="${y}" r="1.3" fill="currentColor" stroke="none"/>`
export const TOOLS = {
  move: { name: 'Select', key: 'V', icon: '<path d="M4 2.5v10l3-3 2 4.5 1.6-.7-2-4.4H13z"/>' },
  seg: { name: 'Segment', key: 'L', icon: `<path d="M3.5 12.5l9-9"/>${DOT(3.5, 12.5)}${DOT(12.5, 3.5)}`, hint: 'Pull a line from end to end.' },
  line: { name: 'Line', key: 'I', icon: `<path d="M1.5 14.5l13-13"/>${DOT(5, 11)}${DOT(11, 5)}`, hint: 'Pull from one point of the line to another.' },
  ray: { name: 'Ray', icon: `<path d="M3.5 12.5l11-11"/>${DOT(3.5, 12.5)}${DOT(9.5, 6.5)}`, hint: 'Pull from where the ray begins.' },
  vec: { name: 'Vector', key: 'A', icon: '<path d="M3 13 12.5 3.5M8 3.5h4.5V8"/>', hint: 'Pull from the tail to the tip.' },
  perp: { name: 'Perpendicular', icon: '<path d="M2 11.5h12M8 2v12M8 9h2.5v2.5"/>', hint: 'Click a line, then the point it goes through.' },
  par: { name: 'Parallel', icon: '<path d="M2 11 11 2M5 14l9-9"/>', hint: 'Click a line, then the point it goes through.' },
  half: { name: 'Perp. bisector', icon: `<path d="M3 11.5 13 8.5M6.2 2.5l3.4 11"/>${DOT(3, 11.5)}${DOT(13, 8.5)}`, hint: 'Click two points: the line goes through their middle, square to them.' },
  bis: { name: 'Bisector', icon: '<path d="M13 3 3 12.5h11"/><path d="M3 12.5l11-5" stroke-dasharray="1.8 1.6"/>', hint: 'Click three points, the corner of the angle second.' },
  poly: { name: 'Polygon', key: 'G', icon: '<path d="M8 2.5 13.5 7l-2.2 6H4.7L2.5 7z"/>', hint: 'Click the corners, and the first one again to close it.' },
  rect: { name: 'Rectangle', key: 'R', icon: '<path d="M2.5 4h11v8h-11z"/>', hint: 'Pull from corner to corner.' },
  circle: { name: 'Circle', key: 'C', icon: `<circle cx="8" cy="8" r="5.5"/>${DOT(8, 8)}`, hint: 'Pull from the center to the edge.' },
  dot: { name: 'Point', key: 'P', icon: '<circle cx="8" cy="8" r="2.4" fill="currentColor"/>', hint: 'Click where the point goes. It stays on a function, and any point can be dragged.' },
  mid: { name: 'Midpoint', icon: `<path d="M2.5 13.5l11-11"/><circle cx="8" cy="8" r="2" fill="currentColor"/>`, hint: 'Click a segment, two points, or a circle for its center.' },
  angle: { name: 'Angle', key: 'N', icon: '<path d="M13.5 12.5h-11L11 4M8 12.5a6 6 0 0 0-1.6-3.9"/>', hint: 'Click inside an angle to mark it, or click three points with the corner second.' },
  mirror: { name: 'Mirror', key: 'M', icon: '<path d="M8 1.5v13" stroke-dasharray="1.8 1.6"/><path d="M6 4.5v7H1.8zM10 4.5v7h4.2z"/>', hint: 'Click what to mirror, then a line, an axis or a point.' },
  shift: { name: 'Shift', icon: '<path d="M2 13.5V9.8h3.7v3.7zM10.3 6.2V2.5H14v3.7z"/><path d="M6.8 8.9 9 6.7M7 6.6h2.1v2.1"/>', hint: 'Click what to shift, then a vector, or pull a new one.' },
  steps: { name: 'Slope', key: 'S', icon: '<path d="M2 13.5 14 2.5"/><path d="M4.5 11.2h7V4.8" stroke-dasharray="1.8 1.6"/>', hint: 'Pull from one point of the graph to another.' },
  guides: { name: 'To the axes', key: 'O', icon: `<path d="M3 2v11h11"/><path d="M3 6h7v7" stroke-dasharray="1.6 1.6"/>${DOT(10, 6)}`, hint: 'Click a point of the graph: dashed lines show its values on the axes.' },
  span: { name: 'Span', key: 'H', icon: '<path d="M2.5 8h11M5 5.5 2.5 8 5 10.5M11 5.5 13.5 8 11 10.5M1.5 3v10M14.5 3v10"/>', hint: 'Pull from one end to the other, across or up: a period, an amplitude, a change.' },
  band: { name: 'Band', key: 'B', icon: '<path d="M5 2v12M11 2v12" stroke-dasharray="1.8 1.6"/><path d="M5 2h6v12H5z" fill="currentColor" fill-opacity="0.25" stroke="none"/><path d="M1.5 8H5M11 8h3.5"/>', hint: 'Pull across from where it begins to where it ends, or up for a band of heights.' },
  note: { name: 'Note', key: 'Q', icon: '<path d="M6.5 9.5 2.5 13.5M2.5 10v3.5H6M7 3h7M7 6h7"/>', hint: 'Pull from what you mean to where the words go, then write them.' },
  text: { name: 'Text', key: 'T', icon: '<path d="M4 4h8M8 4v9"/>', hint: 'Click where the text goes. A formula stands between $ signs.' },
  area: { name: 'Area', key: 'F', icon: '<path d="M2.5 13.5h11M3.5 13.5V9c2-4 5-5 9-5.5v10"/><path d="M6 13.5V8.2M9 13.5V5.6"/>', hint: 'Press inside a closed place to fill and measure it, or pull from where the area begins to where it ends.' },
  tan: { name: 'Tangent', key: 'E', icon: '<path d="M2 11.5C5 3.5 9 3.5 14 9"/><path d="M2.5 6.5 13.5 3"/>', hint: 'Press on a graph, and pull along it to move the tangent. On a circle, pull out from it for both tangents through a point.' },
  cut: { name: 'Cut', key: 'X', icon: '<path d="M2.5 11.5C5 3 9.5 3 13.5 9.5" stroke-dasharray="1.8 1.6"/><path d="M5.2 6.1C7.3 4.3 9.2 4.6 11 6.3M5.2 3.5v9M11 3.5v9"/>', hint: 'Pull an end of a graph to where it should begin or end, or press on the graph: the nearer end comes there.' },
  keys: { name: 'Zeros and peaks', key: 'Z', icon: `<path d="M2 12.5C4 1.5 7 1.5 8.5 8s3 6 5.5-1.5"/>${DOT(5.6, 4.2)}${DOT(8.6, 8.4)}`, hint: 'Press on a graph: its zeros, highest and lowest points and crossings become points.' },
  pen: { name: 'Pen', key: 'D', icon: '<path d="m3 13 .8-3.2 7-7 2.4 2.4-7 7zM9.3 4.3l2.4 2.4"/>', hint: 'Draw by hand. Hold still at the end, and it becomes a clean line or shape. With Ctrl the pen is the eraser.' },
  pic: { name: 'Picture', icon: '<rect x="2" y="3" width="12" height="10" rx="1.5"/><path d="m2.5 11.5 3.3-3.6 2.6 2.7 2-1.9 3.1 2.8"/><circle cx="10.6" cy="6" r="1" fill="currentColor" stroke="none"/>' },
  erase: { name: 'Eraser', key: 'W', icon: '<path d="M6.2 13.5h7.3M9.4 3 13 6.6l-6 6.1a1.6 1.6 0 0 1-2.3 0L3 11a1.6 1.6 0 0 1 0-2.3L8.2 3a.9.9 0 0 1 1.2 0zM6 5.4l4.6 4.6"/>', hint: 'Rub over what should go. Lines of the pen lose only the piece you rub.' },
  ...MAKES, // only in the Catalog
}
// what a tool is while Ctrl is held: only where the two belong together
const BOX = { name: 'Box', icon: '<path d="M3 5V3h2M7 3h2M11 3h2v2M13 7v2M13 11v2h-2M9 13H7M5 13H3v-2M3 9V7"/>' }
const OTHER = { move: BOX, pen: TOOLS.erase }
// every tool is in sight, in two rows: what one measures and writes with, and what one draws
const ROWS = [
  [['move', 'dot'], ['cut', 'area', 'tan', 'steps', 'guides', 'keys'], ['text', 'pen', 'erase', 'pic']],
  [['seg', 'line', 'ray', 'vec'], ['perp', 'par', 'half', 'mid'], ['poly', 'rect', 'circle'], ['angle', 'span', 'band', 'note'], ['bis'], ['mirror', 'shift']],
]
const BARRED = ROWS.flat(2)
const CROWDED = ['band', 'note'] // beside the round tools there is no room for these: the Catalog and their keys have them
const ROUND = ['circle', 'perp', 'half', 'bis', ...Object.keys(MAKES).filter((id) => MAKES[id].round)] // these have no meaning when the axes measure different things
const SOLVES = ['area', 'tan', 'keys', 'norm', 'sec'] // not where the graph must not solve the task
const INKED = ['dot', 'mid', 'angle', 'steps', 'guides', 'text', 'span', 'band', 'note', 'hole', 'brace', 'pen', 'inter', 'heavy', 'dist', 'gap'] // black until another colour is chosen
const IMAGES = ['mirror', 'shift', 'turn', 'grow'] // first what, then by what
const COLORS = ['Black', 'Blue', 'Pink', 'Green', 'Violet', 'Orange', 'Teal']
const MARKS = {
  dash: '<path d="M2 8h3m2.5 0h3M13 8h1"/>',
  fill: '<rect x="3" y="4" width="10" height="8" rx="1" fill="currentColor" fill-opacity="0.3"/>',
  equal: '<path d="M2 8h12M7 5.5v5M9.5 5.5v5"/>',
  twice: '<rect x="2.5" y="2.5" width="8" height="8" rx="1.5"/><path d="M13.5 6v6a1.5 1.5 0 0 1-1.5 1.5H6"/>',
  ring: '<path d="M2 8h3.5M10.5 8H14"/><circle cx="8" cy="8" r="2.5"/>',
  tip: '<path d="M3 13A9.5 9.5 0 0 1 12 4.5M8.8 3l3.6 1.4-2 3.3"/>',
  flip: '<path d="M2.5 6.5c0-2 1-2 2.7-2S8 4.5 8 2.5c0 2 1 2 2.8 2s2.7 0 2.7 2M2.5 9.5c0 2 1 2 2.7 2s2.8 0 2.8 2c0-2 1-2 2.8-2s2.7 0 2.7-2"/>',
  other: '<path d="M8 8h6M8 8l4-4.5M9.8 6a3 3 0 1 0 .7 2"/>',
  sector: MAKES.sector.icon,
  chord: '<path d="M3 5.5C4 11 12 14 13.5 8z"/>',
  bin: '<path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.5M9 7v3.5"/>',
}
// words that mean something else on other pages (a line is not a stroke here): their Finnish is said here
const HERE = { Line: 'Suora', Ray: 'Puolisuora', Circle: 'Ympyrä', Box: 'Rajaus', Mirror: 'Peilaus', Height: 'Korkeusjana', Compass: 'Harppi', Normal: 'Normaali' }
const titled = (name) => (uiLang() === 'fi' && HERE[name] ? ` translate="no">${HERE[name]}` : `>${name}`)
export const nameIn = (name) => (uiLang() === 'fi' && HERE[name]) || '' // only where the dictionary has another word
const NAMES = { ...Object.fromEntries(Object.entries(TOOLS).map(([k, t]) => [k, t.name])), steps: 'Slope triangle', guides: 'To the axes', gap: 'Distance' }
const SAID = { l: 'Length', k: 'Slope', r: 'Radius', d: 'Diameter', c: 'Circumference', a: 'Area', g: 'Angle', q: 'Equation' }
const WRITES = { seg: 'Write its length', vec: 'Write its length', way: 'Write its length', gap: 'Write its length', poly: 'Write its area', rect: 'Write its area', angle: 'Write its size', area: 'Write its size', span: 'Write its size', steps: 'Write the changes', guides: 'Write the values' }

// c: what the graph builder lends: { geo(), set(geo), axes(), pap, pts(), eased(), curves(), markAt(p), minor(axis),
// note(what), draw(), say(text, bad), bar(), focus(), panel (the element), stage, square(on), fits(geo), slide(key, from, to), slip(key) }
// curves(whole graphs), points and the question about a function: wholes(), takePoints(list), movePoints([k, x, y] …),
// addPoints(list), choose(k), turn(ids)
let clip = null // what was copied last: it can be put into another graph too
let puts = 0 // how many times it was put down
export function drawing(c) {
  let tool = 'move'
  let picks = [] // the places of what is being drawn: nodes as they will be added, or the numbers of nodes that exist
  let corner = null // the construction with the angle the pointer is in
  let fresh = false // the first place was set by this very press
  let from = null // where the pointer went down
  let pull = null // what is being dragged with the Select tool
  let hover = null // where the next place would be
  let stroke = null // the pen's line, in pixels
  let clean = null // the shape it became while the pen was held still: { k, places, from, to, t }
  let still = 0 // the timer of that
  let resting = null
  let sel = null // { s } or { n }
  let what = null // what is mirrored or moved: { s: numbers of shapes } or { n }
  let first = null // what was pressed first: { s: a shape } or { id: a function }
  let asked = {} // the numbers that were typed for a tool
  let extra = null // the tool from the Catalog that stands in the bar
  let touch = null // the circle a tangent is pulled from
  let many = null // several things at once: { s, p }, the numbers of shapes and of measured points
  let box = null // the selection box: { from, to, keep, hit }
  let rub = null // the eraser on its way
  let gone = null // the functions that were rubbed at, until it is said what becomes of them: { id, color, lines, gone }
  let spared = new Set() // the ones that stay functions
  let ctrl = false
  let over = null
  let seen = [] // the parts as they were drawn last
  let inks = { draw: 6, mark: 0 }
  let writing = null

  const pap = c.pap
  const empty = { nodes: [], shapes: [] }
  const geo = () => c.geo() || empty
  const curveOf = (id) => c.curves().find((q) => q.id === id)?.now
  const placesOf = (g, eased) => G.placesOf(g, { pts: eased ? c.eased() : c.pts(), curve: curveOf, slip: eased ? (i) => c.slip('n' + i) : null })
  const alike = () => (c.axes().xu || '') === (c.axes().yu || '')
  const barred = (id) => BARRED.includes(id) && !(alike() && CROWDED.includes(id))
  const usable = (id) => (alike() || !ROUND.includes(id)) && !(c.plain && SOLVES.includes(id))
  const kindOf = (id) => (id === 'mid' ? 'dot' : id)
  const askOf = () => asked[tool] ?? MAKES[tool]?.ask?.value
  const count = () => MAKES[tool]?.n ?? (tool === 'mid' ? 2 : tool === 'poly' ? Infinity : G.takes(tool))
  const free = (q) => !q[3]

  // ---- where a place goes: { q: the node it makes, or its number when it is one that exists, x, y, on: it holds on to something }
  function place(p, loose = false, skip = null) {
    const { X, Y } = pap
    const g = geo()
    const at = placesOf(g)
    const away = (x, y) => Math.hypot(X(x) - p.px, Y(y) - p.py)
    let [best, bd] = [null, 13]
    const take = (d, x, y, q) => d < bd && ((bd = d), (best = { x, y, q, on: true }))
    if (loose) return { x: p6(p.x), y: p6(p.y), q: [p6(p.x), p6(p.y)] }
    at.forEach((w, i) => w && i !== skip && !G.hangsOn(g, i, skip) && take(away(...w), ...w, i))
    c.pts().forEach((w, k) => w[0] != null && w[1] != null && take(away(w[0], w[1]) + 0.01, w[0], w[1], [w[0], w[1], '', 'p', k]))
    if (best) return best
    const forms = g.shapes.map((s, i) => ({ i, s, f: skip != null && s.n.some((j) => j === skip || G.hangsOn(g, j, skip)) ? null : G.formAt(s, at) })).filter((w) => w.f)
    const near = forms.map((w) => {
      const u = G.onForm(w.f, p.x, p.y, Math.abs(X(1) - X(0)), Math.abs(Y(1) - Y(0)))
      const q = G.atForm(w.f, u)
      return { ...w, u, q, d: away(...q) }
    }).filter((w) => w.d < 15)
    // where two of them cross, or one crosses a curve
    bd = 12
    near.forEach((a, k) => near.slice(k + 1).forEach((b) => G.meet(a.f, b.f).forEach((w, which) => w && take(away(...w), ...w, [...w.map(p6), '', 'x', a.i, b.i, which]))))
    // (such a place goes along when one of the two changes)
    const [r, wide] = [14 / Math.abs(X(1) - X(0)), p6(c.axes().xmax - c.axes().xmin)]
    for (const a of c.plain ? [] : near) for (const q of c.curves()) for (const [x, y] of Q.crossings(q.now, a.f, p.x - r, p.x + r, 24)) if (inside(q, x)) take(away(x, y), x, y, [p6(x), p6(y), '', 'i', q.id, a.i, wide])
    const m = c.markAt(p)
    if (m) {
      const q = c.curves().find((w) => Math.abs(Y(w.now(m.x)) - Y(m.y)) < 1)
      take(away(m.x, m.y), m.x, m.y, q ? [m.x, m.y, '', 'c', q.id] : [m.x, m.y])
    }
    if (best) return best
    const w = c.crossing(p)
    if (w) return { x: w.x, y: w.y, q: w.id != null ? [w.x, w.y, '', 'c', w.id] : [w.x, w.y], on: true }
    const [mx, my] = [c.minor('x'), c.minor('y')]
    let [gx, gy] = [p6(Math.round(p.x / mx) * mx), p6(Math.round(p.y / my) * my)]
    // a width ends level with a marked place, however far from it: peak to peak is a whole period
    if (tool === 'span' || tool === 'band') {
      const level = (now, k, at, to) => c.marks().reduce(([v, d], m) => (Math.abs(at(m[k]) - to) < d ? [m[k], Math.abs(at(m[k]) - to)] : [v, d]), [now, 9])[0]
      ;[gx, gy] = [level(gx, 'x', X, p.px), level(gy, 'y', Y, p.py)].map(p6)
    }
    bd = 11
    for (const q of c.curves()) {
      const y = inside(q, gx) ? q.now(gx) : NaN
      if (Number.isFinite(y)) take(Math.abs(Y(y) - p.py), gx, y, [gx, y, '', 'c', q.id])
    }
    if (best) return best
    bd = 8
    for (const w of near) {
      // a corner of a square that lies on it comes first
      const u = G.onForm(w.f, gx, gy)
      const q = G.atForm(w.f, u)
      const exact = Math.hypot(X(q[0]) - X(gx), Y(q[1]) - Y(gy)) < 0.5
      const [v, z] = exact ? [u, q] : [w.u, w.q]
      take(w.d, ...z, [...z.map(p6), '', 'o', w.i, v])
    }
    return best || { x: gx, y: gy, q: [gx, gy] }
  }
  const inside = (q, x) => x >= (q.from ?? -Infinity) && x <= (q.to ?? Infinity)
  // ---- what is being drawn, together with what there is
  // places: nodes to add or numbers -> the construction with them, and their numbers
  function withNodes(g, places) {
    const nodes = [...g.nodes]
    const n = places.map((q) => {
      if (typeof q === 'number') return q
      const same = nodes.findIndex((w, i) => i >= g.nodes.length && w[0] === q[0] && w[1] === q[1])
      return same >= 0 ? same : nodes.push([...q]) - 1
    })
    return { g: { nodes, shapes: [...g.shapes] }, n }
  }
  function build(places, whole) {
    const { g, n } = withNodes(geo(), places)
    const add = (s) => g.shapes.push(s) - 1
    const look = { ...(inkNow() ? { c: inkNow() } : {}) }
    const two = n.length > 1 && n[0] !== n[1]
    if (MAKES[tool]) {
      const at = placesOf(g)
      const left = tool === 'dist' && hover?.foot && [n[0], ...hover.foot]
      if (left && new Set(left).size === 3) g.shapes.push({ k: 'gap', n: [n[0], g.nodes.push([...G.footOf(...left.map((i) => at[i])).map(p6), '', 'f', ...left]) - 1], m: true, ...look })
      else if (n.length < count() && tool !== 'way') new Set(n).size > 1 && add({ k: 'way', n, d: true, ...look })
      else MAKES[tool].make({ g, n, at: (i) => at[i], ask: askOf(), look, whole, step: [p6(5 * c.minor('x')), p6(5 * c.minor('y'))] })
      return (whole && g.shapes.length > geo().shapes.length && G.without(g, () => false)) || g
    }
    if (tool === 'poly') {
      const own = n.filter((v, i) => n.indexOf(v) === i)
      if (own.length > 2) add({ k: 'poly', n: own, f: true, ...look })
      else if (two) add({ k: 'seg', n: own, ...look })
    } else if (tool === 'angle') {
      if (n.length < 3) two && add({ k: 'seg', n: n.slice(0, 2), ...look })
      else if (new Set(n).size === 3) {
        // its sides are drawn too, unless they are there
        const joined = (a, b) => g.shapes.some((s) => (s.k === 'poly' ? s.n.some((v, i) => [v, s.n[(i + 1) % s.n.length]].sort().join() === [a, b].sort().join()) : G.isLine(s) && s.n.includes(a) && s.n.includes(b)))
        for (const w of [0, 2]) if (!joined(n[1], n[w])) add({ k: 'seg', n: [n[1], n[w]], ...look })
        add({ k: 'angle', n, ...lettered(g, n), ...look })
      }
    } else if (tool === 'mid') {
      if (two) {
        const at = placesOf(g)
        const [a, b] = [at[n[0]], at[n[1]]]
        g.nodes.push([p6((a[0] + b[0]) / 2), p6((a[1] + b[1]) / 2), whole ? G.nextName(g) : '', 'm', n[0], n[1]])
        add({ k: 'dot', n: [g.nodes.length - 1], ...look })
      }
    } else if (tool === 'dot') {
      if (whole && !g.nodes[n[0]][2]) g.nodes[n[0]] = Object.assign([...g.nodes[n[0]]], { 2: G.nextName(g, c.pts().map((p) => p[2])) })
      if (!g.shapes.some((s) => s.k === 'dot' && s.n[0] === n[0])) add({ k: 'dot', n, ...look })
    } else if (tool === 'perp' || tool === 'par') {
      if (n.length === 3) add({ k: tool, n: [n[2], n[0], n[1]], ...look })
    } else if (n.length === G.takes(tool) && (n.length === 1 || two)) add({ k: tool, n, ...(tool === 'span' ? { m: true } : {}), ...((tool === 'span' || tool === 'band') && upwards(g, n) ? { o: true } : {}), ...(tool === 'rect' ? { f: true } : {}), ...(tool === 'steps' || tool === 'guides' ? { m: true } : {}), ...look })
    return g
  }
  // an angle gets a letter. What it measures is written only when asked for
  // (a right angle has its square and needs no letter)
  const lettered = (g, n) => {
    const at = placesOf(g)
    const l = !G.squared(n.map((i) => at[i]), G.measureOf({ k: 'angle', n }, at), alike()) && G.nextAngle(g)
    return l ? { l } : {}
  }
  // is a span or a band pulled upwards? Goes by what is seen
  const upwards = (g, n) => { const [p, q] = n.map((i) => placesOf(g)[i]); return Math.abs(pap.Y(q[1]) - pap.Y(p[1])) > Math.abs(pap.X(q[0]) - pap.X(p[0])) }
  // the angle the pointer is in, beside a corner or a crossing
  function cornerHere(p) {
    const [ux, uy] = pixel()
    const near = G.cornerAt(geo(), placesOf(geo()), c.plain ? [] : c.curves().map((q) => ({ id: q.id, at: q.now, lo: q.from ?? -Infinity, hi: q.to ?? Infinity })), [p.x, p.y], { wide: 1 / ux, high: 1 / uy, far: 52, span: wideNow() })
    if (!near) return null
    const { g, n } = G.withCorner(geo(), near)
    g.shapes.push({ k: 'angle', n, ...lettered(g, n), ...(inkNow() ? { c: inkNow() } : {}) })
    return g
  }
  const inkNow = () => inks[INKED.includes(tool) ? 'mark' : 'draw']
  // the side of a shape under the pointer, as two nodes
  function sideAt(p) {
    const g = geo()
    const at = placesOf(g)
    let [best, bd] = [null, 12]
    for (const s of g.shapes) {
      const pairs = s.k === 'poly' ? s.n.map((v, i) => [v, s.n[(i + 1) % s.n.length]]) : s.k === 'way' ? s.n.slice(1).map((v, i) => [s.n[i], v]) : ['seg', 'line', 'ray', 'vec'].includes(s.k) ? [s.n] : []
      for (const [a, b] of pairs) {
        if (!at[a] || !at[b]) continue
        const f = G.formAt({ k: s.k === 'line' || s.k === 'ray' ? s.k : 'seg', n: [0, 1] }, [at[a], at[b]])
        if (!f) continue
        const q = G.atForm(f, G.onForm(f, p.x, p.y, Math.abs(pap.X(1) - pap.X(0)), Math.abs(pap.Y(1) - pap.Y(0))))
        const d = Math.hypot(pap.X(q[0]) - p.px, pap.Y(q[1]) - p.py)
        if (d < bd) (bd = d), (best = [a, b])
      }
    }
    return best
  }
  function finish(places) {
    const g = build(places, true)
    const added = g.shapes.length - geo().shapes.length
    picks = []
    hover = null
    if (added > 0) keep(g, { s: g.shapes.length - 1 })
    c.draw()
  }
  // a new construction takes the place of the old one
  function keep(g, now = sel, what = null) {
    if (g && (g.nodes.length > G.MAX_NODES || g.shapes.filter((s) => s.k !== 'pen').length > G.MAX_SHAPES || g.shapes.length > G.MAX_SHAPES + G.MAX_STROKES || (g.shapes.length > geo().shapes.length && !c.fits(g)))) return c.say('This graph is full. Place it in the answer and start another one.', true)
    const was = geo().shapes.length
    c.note(what)
    c.set(g)
    sel = now
    many = null
    c.say()
    const k = g?.shapes[now?.s]
    if (k && alike() && ([...ROUND, 'angle'].includes(k.k) || (g.shapes.length > was && ROUND.includes(tool)))) c.square()
    panel()
    c.draw()
    return true
  }

  // ---- tools
  function pick(id) {
    if (id === 'pic') return c.picture()
    if (id !== 'move' && !usable(id)) return
    // what is selected already is what is meant
    const held = sel?.n != null ? { n: sel.n } : group() && { s: new Set([...group().s].filter((i) => canImage(geo().shapes[i]))) }
    what = IMAGES.includes(id) && held && (held.n != null || held.s.size) ? held : null
    write(null)
    picks = []
    hover = stroke = first = corner = null
    tool = id
    if (!barred(id)) extra = id
    spared = new Set()
    if (gone) (gone = null), c.turn(null)
    if (id !== 'move') sel = many = null
    c.say(what ? NEXT[id] : TOOLS[id].hint || '')
    c.stage.classList.toggle('drawing', id !== 'move')
    panel()
    c.bar()
    c.focus()
    c.draw()
  }
  const NEXT = { mirror: 'Now click a line, an axis or a point.', shift: 'Now click a vector, or pull a new one.', turn: 'Now click the point it turns round.', grow: 'Now click the point it grows from.', inter: 'Now click what it meets.', same: 'Now click where the vector begins.' }
  // ---- Mirror and Move by vector: first what, then by what
  // what the pointer says to mirror in: { r: a line or an axis } or { h: a place }
  function mirrorAt(p, loose) {
    const g = geo()
    const own = what.s ? [...what.s] : []
    const q = place(p, loose)
    if (tool !== 'mirror') return { h: q }
    if (q.on && (typeof q.q === 'number' || q.q[3] === 'p' || q.q[3] === 'x')) return { h: q }
    const hit = G.hitGeo(seen.filter((w) => w.s != null && G.isLine(g.shapes[w.s]) && !(own.length === 1 && own[0] === w.s)), p.px, p.py, 10)
    if (hit?.s < g.shapes.length) return { r: hit.s }
    if (Math.hypot(pap.X(0) - p.px, pap.Y(0) - p.py) < 10) return { h: { x: 0, y: 0, q: [0, 0], on: true } }
    if (Math.abs(pap.Y(0) - p.py) < 9) return { r: X_AXIS }
    if (Math.abs(pap.X(0) - p.px) < 9) return { r: Y_AXIS }
    return { h: q }
  }
  // the construction with the picture in it
  function mirrored(by, whole) {
    let g = geo()
    let how = by
    if (by.h) {
      const w = withNodes(g, [by.h.q])
      g = w.g
      how = tool === 'turn' ? { t: w.n[0], u: askOf() } : tool === 'grow' ? { e: w.n[0], u: askOf() } : { h: w.n[0] }
      // the point it was mirrored in is seen
      if (whole && !g.shapes.some((s) => s.n.includes(w.n[0]))) g.shapes.push({ k: 'dot', n: [w.n[0]] })
    }
    return imaged(g, placesOf(g), what, how)
  }
  const slanted = (i) => { const f = G.formAt(geo().shapes[i], placesOf(geo())); return f && Math.min(...f.d.map(Math.abs)) > 1e-9 * Math.max(...f.d.map(Math.abs)) }
  function finishImage(r) {
    const s = r.added
    if (!s.length) return c.draw()
    what = null
    picks = []
    hover = null
    if (keep(r.geo, s.length === 1 ? { s: s[0] } : null) && s.length > 1) take(new Set(s), new Set())
    c.say(TOOLS[tool].hint)
    c.draw()
  }
  function imageDown(p, ev) {
    if (!what) {
      const hit = G.hitGeo(seen, p.px, p.py, ev.pointerType === 'mouse' ? 9 : 16)
      const ok = hit && (hit.n != null || canImage(geo().shapes[hit.s]))
      if (!ok) return c.say(tool !== 'shift' ? 'Click a drawn shape or a point first.' : 'Click a drawn shape or a point first, then the vector.', true)
      // a corner stands for its shape where it has only one
      const of = hit.n != null ? geo().shapes.flatMap((s, i) => (s.n.includes(hit.n) && canImage(s) ? [i] : [])) : [hit.s]
      what = of.length === 1 ? { s: new Set(of) } : hit.n != null ? { n: hit.n } : { s: new Set([hit.s]) }
      hover = null
      c.say(NEXT[tool])
      return c.draw()
    }
    if (tool !== 'shift') {
      const by = mirrorAt(p, ev.altKey)
      if (by.r >= 0 && !alike() && slanted(by.r)) return c.say('A slanted mirror needs the same unit on both axes.', true)
      const turned = tool === 'turn' || (by.r >= 0 && slanted(by.r))
      finishImage(mirrored(by, true))
      if (turned) c.square()
      return
    }
    const g = geo()
    const hit = G.hitGeo(seen.filter((w) => g.shapes[w.s]?.k === 'vec'), p.px, p.py, 10)
    if (hit && !what.s?.has(hit.s)) return finishImage(imaged(g, placesOf(g), what, { v: hit.s }))
    hover = place(p, ev.altKey)
    picks = [hover.q]
    fresh = true
    c.draw()
  }
  // the vector as it is pulled, and what it moves
  function shifted() {
    const { g, n } = withNodes(geo(), [picks[0], hover.q])
    const v = g.shapes.push({ k: 'vec', n, ...(inks.draw ? { c: inks.draw } : {}) }) - 1
    return n[0] === n[1] ? { geo: g, added: [] } : imaged(g, placesOf(g), what, { v })
  }
  // ---- the tangents of a circle: at the place on its edge, or both through a place outside
  function circleAt(p) {
    if ((tool !== 'tan' && tool !== 'norm') || !usable('circle')) return null
    const g = geo()
    const hit = G.hitGeo(seen.filter((w) => Q.isCurved(g.shapes[w.s]) && (w.t === 'oval' || w.w)).map((w) => ({ ...w, fill: 0 })), p.px, p.py, 11)
    return hit ? hit.s : null
  }
  function touching(p, loose) {
    const g = geo()
    const f = G.formAt(g.shapes[touch], placesOf(g))
    if (!f) return null
    const [ux] = pixel()
    const out = f.o && f.lo == null && (Math.hypot(p.x - f.o[0], p.y - f.o[1]) - f.r) / ux > 14
    let q = out ? place(p, loose) : null
    if (!q || Math.hypot(q.x - f.o[0], q.y - f.o[1]) <= f.r * (1 + 1e-9)) {
      const u = G.onForm(f, p.x, p.y, 1 / ux, 1 / pixel()[1])
      const on = G.atForm(f, u)
      q = { x: on[0], y: on[1], q: [...on.map(p6), '', 'o', touch, G.p10(u)], on: true, edge: true }
    }
    hover = { ...q, p, loose }
    const w = withNodes(g, [q.q])
    const r = tangents(w.g, placesOf(w.g), touch, w.n[0], q.edge, wideNow())
    for (const i of r.added) if (inks.draw) r.geo.shapes[i].c = inks.draw
    return r
  }
  const wideNow = () => p6(c.axes().xmax - c.axes().xmin)
  // ---- on a graph: the place of a function nearest to the pointer, as a node that stays on it. id: only on that one
  function graphAt(p, loose, id = null) {
    const q = place(p, loose)
    const its = typeof q.q === 'number' ? geo().nodes[q.q] : q.q
    if (its[3] === 'c' && (id == null || its[4] === id)) return { ...q, id: its[4] }
    let [best, bd] = [null, id == null ? 16 : Infinity]
    for (const w of c.curves()) {
      if (id != null && w.id !== id) continue
      // (a steep graph is near sideways)
      for (let k = -12; k <= 12; k++) {
        const x = Math.min(w.to ?? Infinity, Math.max(w.from ?? -Infinity, id == null ? pap.x(p.px + k) : p.x))
        const d = Math.hypot(pap.X(x) - p.px, pap.Y(w.now(x)) - p.py)
        if (d < bd) (bd = d), (best = { x, y: w.now(x), id: w.id })
      }
    }
    if (!best) return null
    const x = loose ? best.x : fine(best.x, pixel()[0])
    const y = c.curves().find((w) => w.id === best.id).now(x)
    return Number.isFinite(y) ? { x, y, q: [p6(x), p6(y), '', 'c', best.id], on: true, id: best.id } : null
  }
  // Normal: square to a graph, or to a circle and the other curves -> { geo, added }
  function normalAt(p, loose) {
    const g = geo()
    const s = circleAt(p)
    const look = inks.draw ? { c: inks.draw } : {}
    let at = null
    if (s != null) {
      const f = G.formAt(g.shapes[s], placesOf(g))
      const u = G.onForm(f, p.x, p.y, 1 / pixel()[0], 1 / pixel()[1])
      const on = G.atForm(f, u)
      at = { x: on[0], y: on[1], q: [...on.map(p6), '', 'o', s, G.p10(u)], on: true }
    } else at = graphAt(p, loose)
    if (!at) return null
    const { g: next, n } = withNodes(g, [at.q])
    const step = next.nodes.push([p6(at.x), p6(at.y), '', 'j', n[0], s ?? at.id, wideNow()]) - 1
    const added = [next.shapes.push({ k: 'perp', n: [n[0], n[0], step], ...look }) - 1]
    return placesOf(next)[step] ? { geo: next, added, at } : null
  }
  // ---- Intersection: the lines, circles and graphs under the pointer, the nearest first
  function thingsAt(p) {
    const g = geo()
    const at = placesOf(g)
    const [ux, uy] = pixel()
    const out = g.shapes.flatMap((s, i) => {
      const f = G.formAt(s, at)
      if (!f) return []
      const q = G.atForm(f, G.onForm(f, p.x, p.y, 1 / ux, 1 / uy))
      return [{ s: i, d: Math.hypot(pap.X(q[0]) - p.px, pap.Y(q[1]) - p.py) }]
    })
    if (!c.plain) for (const w of c.curves()) {
      let d = Infinity
      for (let k = -12; k <= 12; k++) if (inside(w, pap.x(p.px + k))) d = Math.min(d, Math.hypot(k, pap.Y(w.now(pap.x(p.px + k))) - p.py))
      out.push({ id: w.id, d })
    }
    return out.filter((w) => w.d < 12).sort((a, b) => a.d - b.d)
  }
  function meetAt(a, b, near = null) {
    const g = geo()
    const { xmin, xmax } = c.axes()
    let list = meetings(g, placesOf(g), [a, b], curveOf, [xmin, xmax]).filter((q) => [a, b].every((w) => w.id == null || inside(c.curves().find((v) => v.id === w.id), q[0])))
    const far = (q) => Math.hypot(pap.X(q[0]) - near.px, pap.Y(q[1]) - near.py)
    if (near) list = list.filter((q) => far(q) < 18).sort((q, w) => far(q) - far(w)).slice(0, 1)
    return list
  }
  function interDown(p) {
    const near = thingsAt(p)
    const here = !first && near.length > 1 ? meetAt(near[0], near[1], p) : []
    if (!near.length) return c.say(first ? NEXT.inter : 'Click a line, a circle or a graph.', true)
    const it = near.find((w) => !first || w.s !== first.s || w.id !== first.id)
    if (!it) return
    if (!first && !here.length) return (first = it), c.say(NEXT.inter), c.draw()
    const list = here.length ? here : meetAt(first, it)
    first = null
    if (!list.length) return c.say('These two do not meet here.', true), c.draw()
    const at = placesOf(geo())
    // a point that is there already is not made twice
    const old = (q) => geo().shapes.some((s) => s.k === 'dot' && at[s.n[0]] && Math.hypot(pap.X(at[s.n[0]][0]) - pap.X(q[0]), pap.Y(at[s.n[0]][1]) - pap.Y(q[1])) < 0.5)
    const next = { nodes: [...geo().nodes], shapes: [...geo().shapes] }
    const added = list.filter((q) => !old(q)).map((q) => {
      const named = [...q]
      named[2] = G.nextName(next, c.pts().map((w) => w[2]))
      return next.shapes.push({ k: 'dot', n: [next.nodes.push(named) - 1], ...(inks.mark ? { c: inks.mark } : {}) }) - 1
    })
    c.say(TOOLS.inter.hint)
    if (added.length && keep(next, added.length === 1 ? { s: added[0] } : null) && added.length > 1) take(new Set(added), new Set())
    c.draw()
  }
  // ---- Vector from a point: the same vector once more, from there
  function sameFrom(q) {
    const { g, n } = withNodes(geo(), [q.q])
    const v = G.formAt(g.shapes[first.s], placesOf(g))
    const tip = g.nodes.push([p6(q.x + v.d[0]), p6(q.y + v.d[1]), '', 'v', n[0], first.s]) - 1
    return { geo: g, added: [g.shapes.push({ k: 'vec', n: [n[0], tip], ...(inks.draw ? { c: inks.draw } : {}) }) - 1] }
  }
  function sameDown(p, ev) {
    if (!first) {
      const hit = G.hitGeo(seen.filter((w) => geo().shapes[w.s]?.k === 'vec'), p.px, p.py, 11)
      if (!hit) return c.say('Click a vector first.', true)
      first = { s: hit.s }
      c.say(NEXT.same)
      return c.draw()
    }
    const r = sameFrom(place(p, ev.altKey))
    first = hover = null
    c.say(TOOLS.same.hint)
    keep(r.geo, { s: r.added[0] })
  }
  // where the next place of the tool in hand would be
  function aimAt(p, loose) {
    if (tool === 'sec') return graphAt(p, loose, picks.length ? (typesNumber(picks[0]) ? geo().nodes[picks[0]] : picks[0])[4] : null)
    const q = place(p, loose)
    // Distance ends square to a line
    if (tool !== 'dist' || !picks.length || typesNumber(q.q)) return q
    const side = sideAt(p)
    if (!side || side.includes(picks[0])) return q
    const { g, n } = withNodes(geo(), [picks[0]])
    const at = placesOf(g)
    const [x, y] = G.footOf(at[n[0]], at[side[0]], at[side[1]])
    return { x, y, q: [p6(x), p6(y)], on: true, foot: side }
  }
  // both faces of a tool with a second one are there, so the button only rolls from one to the other (.ctrl in public/figure.css)
  const other = (id, what) => (OTHER[id] ? `<span class="tn-2" aria-hidden="true">${what}</span>` : '')
  const button = (id) => `<button type="button" class="fig-tool${OTHER[id] ? ' fig-two' : ''}" data-tool="${id}" aria-pressed="${id === tool}">${svg(TOOLS[id].icon)}<span class="tn"${titled(TOOLS[id].name)}</span>${other(id, `${svg(OTHER[id]?.icon)}<span class="tn"${titled(OTHER[id]?.name)}</span>`)}${TOOLS[id].key ? `<kbd>${TOOLS[id].key}</kbd>` : ''}</button>`
  const usables = (ids) => ids.filter((id) => usable(id))
  const rows = () => ROWS.map((row, i) => [...row.map((group) => group.filter(barred)), ...(i && extra && !barred(extra) ? [[extra]] : [])].map((group) => group.filter(usable).map(button).join('')).filter(Boolean).join('<i></i>'))

  const modded = (ev) => Boolean(ev.ctrlKey || ev.metaKey)
  // Ctrl went down or up: the button of the tool in hand shows what it is now
  function setCtrl(on) {
    const to = Boolean(on && OTHER[tool])
    if (to === ctrl) return
    ctrl = to
    c.stage.closest('.gr-dialog').classList.toggle('ctrl', to)
    if (tool === 'pen' || box) c.draw()
  }

  // ---- several things at once
  // f: functions, by their id. The box never takes one, a click with Ctrl does
  const group = () => many || (sel?.s != null ? { s: new Set([sel.s]), p: new Set(), f: new Set() } : null)
  // one thing alone is selected as ever
  function take(s, p, f = new Set()) {
    sel = many = null
    if (s.size + p.size > 1 || f.size) many = { s, p, f }
    else if (s.size) sel = { s: [...s][0] }
    c.choose(!s.size && p.size === 1 ? [...p][0] : -1)
    panel()
    c.draw()
  }
  const inBox = () => {
    const b = M.boxOf(box.from, box.to)
    const s = M.boxed(seen, geo(), b)
    geo().shapes.forEach((q, i) => {
      const at = q.k === 'area' && placesOf(geo())[q.n[0]]
      if (at && pap.X(at[0]) > b[0] && pap.X(at[0]) < b[2] && pap.Y(at[1]) > b[1] && pap.Y(at[1]) < b[3]) s.add(i)
    })
    const p = c.pts().flatMap((q, k) => (q[0] != null && q[1] != null && pap.X(q[0]) >= b[0] && pap.X(q[0]) <= b[2] && pap.Y(q[1]) >= b[1] && pap.Y(q[1]) <= b[3] ? [k] : []))
    return { s: new Set([...box.keep.s, ...s]), p: new Set([...box.keep.p, ...p]), f: box.keep.f }
  }
  function boxUp() {
    const { hit, keep, moved } = box
    const now = inBox()
    box = null
    if (moved) return take(now.s, now.p, now.f)
    // Ctrl and a click takes one thing more, or lets it go
    if (!hit) return c.draw()
    const [s, p, f] = [new Set(keep.s), new Set(keep.p), new Set(keep.f)]
    const [set, i] = hit.f != null ? [f, hit.f] : hit.p != null ? [p, hit.p] : [s, hit.s]
    set.has(i) ? set.delete(i) : set.add(i)
    take(s, p, f)
  }
  // the group goes along: from the places it had when it was taken
  function carry(was, dx, dy) {
    c.set(M.moved(was.geo, was.group.s, dx, dy, was.at))
    if (was.group.f?.size) c.moveCurves(was.curves, dx, dy)
    c.movePoints([...was.group.p].map((k) => [k, was.pts[k][0] + dx, was.pts[k][1] + dy]))
  }
  // a pixel in the axes' own numbers, and a number as fine as the screen shows it
  const pixel = () => [Math.abs(pap.x(1) - pap.x(0)), Math.abs(pap.y(1) - pap.y(0))]
  const fine = (v, px) => {
    const ten = Math.floor(Math.log10(px))
    const by = [5, 2, 1].find((m) => Number(`${m}e${ten}`) <= px) || 1
    return Number(Number(`${Math.round(v / Number(`${by}e${ten}`)) * by}e${ten}`).toPrecision(6)) + 0
  }
  const steps = (g, q) => q.p.size > 0 || q.f?.size > 0 || M.onSquares(g, q.s)
  function copy() {
    const q = group()
    if (!q) return false
    const pts = [...q.p].map((k) => c.pts()[k].slice(0, 2))
    const own = M.copyOf(geo(), q.s, placesOf(geo())) || empty // an area alone is not copied
    if (!own.shapes.length && !pts.length) return false
    clip = { geo: own, pts }
    puts = 0
    // a picture that was copied before is no longer what a paste means
    navigator.clipboard?.writeText('Desq').catch(() => {})
    return true
  }
  function paste() {
    if (!clip) return false
    puts++
    let [dx, dy] = [puts * 2 * c.minor('x'), -puts * 2 * c.minor('y')]
    // where it came from may be out of sight, or in another graph
    const at = [...G.placesOf(clip.geo, { pts: [], curve: () => null }), ...clip.geo.shapes.flatMap((s) => (s.p ? s.p.flatMap((v, i) => (i % 2 ? [] : [[v, s.p[i + 1]]])) : [])), ...clip.pts].filter(Boolean)
    const [l, r, b, t] = [0, 1].flatMap((i) => [Math.min(...at.map((w) => w[i])), Math.max(...at.map((w) => w[i]))])
    const seenAt = (x, y) => pap.X(x) > 40 && pap.X(x) < pap.W - 40 && pap.Y(y) > 40 && pap.Y(y) < pap.H - 40
    if (!seenAt((l + r) / 2 + dx, (b + t) / 2 + dy)) {
      const to = (axis, px, mid) => Math.round((px - mid) / c.minor(axis)) * c.minor(axis) + (puts % 8) * c.minor(axis)
      ;[dx, dy] = [to('x', pap.x((pap.box.l + pap.box.r) / 2), (l + r) / 2), to('y', pap.y((pap.box.t + pap.box.b) / 2), (b + t) / 2)]
    }
    const { geo: g, added } = M.pasted(geo(), clip.geo, dx, dy, c.pts().map((p) => p[2]))
    if (!c.room(clip.pts.length) || (added.length && !keep(g, null))) return true
    const p = clip.pts.length ? c.addPoints(clip.pts.map(([x, y]) => [p6(x + dx), p6(y + dy)])) : []
    take(new Set(added), new Set(p))
    return true
  }
  // Ctrl with a letter, true when it was one of these
  function combo(e) {
    const k = e.key.toLowerCase()
    if (e.altKey || e.shiftKey) return false
    if (k === 'a') {
      if (tool !== 'move') pick('move')
      take(new Set(geo().shapes.keys()), new Set(c.pts().flatMap((q, i) => (q[0] != null && q[1] != null ? [i] : []))))
      return true
    }
    if (k === 'c') return copy()
    if (k === 'x') return copy() && (remove(), true)
    if (k === 'v') return false // (the paste itself follows: it may bring a picture)
    if (k === 'd') return Boolean(group() && (copy() ? paste() : true))
    return false
  }

  // ---- the eraser: what it touches goes. A function has to be asked about first, so it is only seen going
  const REACH = 13
  function rubDown(p, ev) {
    gone = null
    c.turn(null)
    rub = { at: p, r: ev.pointerType === 'mouse' ? REACH : REACH + 7, lines: new WeakMap(), graphs: c.wholes().filter((q) => !spared.has(q.id)).map((q) => ({ id: q.id, color: q.color, lines: M.traceOf(q, pap), gone: [] })) }
    rubTo(p)
  }
  function rubTo(p) {
    const way = M.wayOf(rub.at, p, rub.r)
    // one rub is one step, however much went
    const first = () => rub.noted || ((rub.noted = true), c.note())
    rub.at = hover = { ...p, q: [p6(p.x), p6(p.y)] }
    for (const q of rub.graphs) {
      const w = M.wipeAlong(q.lines, way, rub.r)
      if (w) (q.lines = w.left), q.gone.push(...w.gone)
    }
    const near = c.pts().flatMap((q, k) => (q[0] != null && q[1] != null && way.some(([x, y]) => Math.hypot(pap.X(q[0]) - x, pap.Y(q[1]) - y) < rub.r + 3) ? [k] : []))
    if (near.length) first(), c.takePoints(near)
    const g = geo()
    const at = placesOf(g)
    const drop = M.touched(partsNow(g, at), g, way, rub.r)
    const [ux, uy] = pixel()
    const next = { nodes: [...g.nodes], shapes: [...g.shapes] }
    g.shapes.forEach((s, i) => {
      if (!M.PIECES.includes(s.k)) return
      // (a line that was not touched keeps its pixels for the whole rub)
      const line = s.k === 'seg' ? s.n.map((j) => at[j] && [pap.X(at[j][0]), pap.Y(at[j][1]), ...at[j].slice(0, 2)]) : rub.lines.get(s) || M.drawnLine(s.p.flatMap((v, k) => (k % 2 ? [] : [[pap.X(v), pap.Y(s.p[k + 1]), v, s.p[k + 1]]])))
      if (line.some((q) => !q)) return
      if (s.k === 'pen') rub.lines.set(s, line)
      const w = M.wipeAlong([line], way, rub.r)
      if (!w) return
      drop.add(i)
      const place = (q) => (q.cut ? [fine(q[2], ux), fine(q[3], uy)] : [q[2], q[3]])
      w.left.forEach((q, k) => {
        if (s.k === 'pen') {
          const piece = { ...s, p: G.simplify(q, 0.35).flatMap(place) }
          rub.lines.set(piece, q)
          return next.shapes.push(piece)
        }
        const n = [q[0], q.at(-1)].map((e) => (e.cut ? next.nodes.push(place(e)) - 1 : s.n[e === line[0] ? 0 : 1]))
        next.shapes.push({ ...s, n, l: k ? '' : s.l })
      })
    })
    if (drop.size) {
      first()
      c.set(G.without(next, (s, i) => drop.has(i), at))
    }
    c.draw()
  }
  function rubUp() {
    const hit = rub.graphs.filter((q) => q.gone.length)
    rub = null
    gone = hit.length ? hit : null
    if (gone) c.turn(gone.map((q) => q.id))
    c.draw()
  }
  // the answer to the question: a drawing without the pieces that were rubbed, or the function as it was
  function turned(yes) {
    const list = gone
    gone = null
    if (!list) return
    if (!yes) return list.forEach((q) => spared.add(q.id)), c.draw()
    const [ux, uy] = pixel()
    // only what is in sight: the frame of the answer goes round everything that is drawn
    const { l, r, t, b } = pap.box
    const lines = list.flatMap((q) => q.lines.flatMap((line) => M.inside(line, [l - 32, t - 24, r + 32, b + 24])).map((line) => ({ k: 'pen', n: [], p: G.simplify(line, 0.35).flatMap((w) => [fine(w[2], ux), fine(w[3], uy)]), ...(q.color == null ? {} : { c: q.color + 1 }) }))).filter((s) => s.p.length > 3)
    c.note()
    c.dropGraphs(list.map((q) => q.id))
    if (!keep(thinner({ nodes: geo().nodes, shapes: [...geo().shapes, ...lines] }), null)) c.takeBack()
  }
  // when the address is full the strokes lose the points that show least, so the pen goes on
  function thinner(g) {
    const [ux, uy] = pixel()
    for (const off of [1.6, 2.4, 3.6, 5]) if (!c.fits(g)) g = G.thinned(g, off, 1 / ux, 1 / uy)
    return g
  }

  // ---- the hand. Each says whether it took the press. pt: the measured point under it
  let before = { picks: [], fresh: false } // as it was when the hand came down
  function down(p, ev, pt = null) {
    write(null)
    from = p
    before = { picks: [...picks], fresh }
    if (tool === 'move' && modded(ev)) {
      const hit = pt != null ? { p: pt } : G.hitGeo(seen, p.px, p.py)
      const s = hit?.n != null ? geo().shapes.findIndex((q) => q.n.includes(hit.n)) : hit?.s
      const own = group()
      const curve = c.curveAt(p)
      box = { from: p, to: p, hit: pt != null ? hit : s >= 0 ? { s } : curve != null ? { f: curve } : null, keep: { f: new Set(own?.f), s: new Set(own?.s), p: new Set(own?.p ?? (c.chosen() >= 0 ? [c.chosen()] : [])) } }
      return true
    }
    if (tool === 'erase' || (tool === 'pen' && modded(ev))) return rubDown(p, ev), true
    if (tool === 'move' && many) {
      const curve = pt == null ? c.curveAt(p) : null
      const hit = pt != null ? { p: pt } : G.hitGeo(seen, p.px, p.py, ev.pointerType === 'mouse' ? 8 : 16) || (many.f.has(curve) ? { f: curve } : null)
      const own = hit && (hit.f != null || (hit.p != null ? many.p.has(hit.p) : hit.s != null ? many.s.has(hit.s) : [...many.s].some((i) => geo().shapes[i].n.includes(hit.n))))
      if (own) {
        pull = { ...hit, group: many, curves: c.formulas(many.f), moved: false, geo: geo(), at: placesOf(geo()), pts: c.pts().map((q) => [...q]) }
        c.draw()
        return true
      }
      if (pt != null) return (many = null), panel(), false
    }
    if (pt != null) return false
    if (tool === 'move') {
      const hit = G.hitGeo(seen, p.px, p.py, ev.pointerType === 'mouse' ? 8 : 16)
      if (!hit) return false
      if (hit.s != null && geo().shapes[hit.s].k === 'area') {
        sel = { s: hit.s }
        many = null
        panel()
        c.draw()
        return 'still'
      }
      pull = { ...hit, moved: false, geo: geo(), at: placesOf(geo()) }
      if (hit.s != null) pull.group = { s: new Set([hit.s]), p: new Set(), f: new Set() }
      sel = hit.n != null ? { n: hit.n } : { s: hit.s }
      many = null
      panel()
      c.draw()
      return true
    }
    if (tool === 'pen') {
      stroke = [[p.px, p.py]]
      clean = resting = null
      return true
    }
    if (tool === 'area') return true
    if (tool === 'tan') {
      touch = circleAt(p)
      if (touch != null) touching(p, ev.altKey), c.draw()
      return touch != null
    }
    if (IMAGES.includes(tool)) return imageDown(p, ev), true
    if (tool === 'inter') return interDown(p), true
    if (tool === 'same') return sameDown(p, ev), true
    if (tool === 'norm') {
      const r = normalAt(p, ev.altKey)
      hover = null
      if (r) keep(r.geo, { s: r.added[0] })
      else c.say('Press on a graph, a circle or another curve.', true)
      return true
    }
    hover = aimAt(p, ev.altKey)
    if (!hover) return c.say('Press on a graph.', true), true
    const must = tool === 'perp' || tool === 'par' || MAKES[tool]?.must
    if (must || tool === 'mid' || tool === 'dist' || MAKES[tool]?.line) {
      const side = !picks.length && (must || typeof hover.q !== 'number') && sideAt(p)
      // the center of a round shape
      const round = tool === 'mid' && !side && !picks.length && typeof hover.q !== 'number' && hover.q[3] === 'o' && Q.isCurved(geo().shapes[hover.q[4]]) ? hover.q[4] : null
      if (round != null) {
        const g = { nodes: [...geo().nodes], shapes: [...geo().shapes] }
        const f = G.formAt(g.shapes[round], placesOf(g))
        if (f.conic !== 'par') {
          const n = g.nodes.push([...(f.o || f.m).map(p6), G.nextName(g, c.pts().map((w) => w[2])), 'y', round]) - 1
          return keep({ nodes: g.nodes, shapes: [...g.shapes, { k: 'dot', n: [n], ...(inks.mark ? { c: inks.mark } : {}) }] }, { s: g.shapes.length }), true
        }
      }
      if (side) {
        if (tool === 'mid' || tool === 'dist') return finish(side), true
        picks = side
        fresh = true
        return true
      }
      if (must && !picks.length) return c.say('Click a line first.', true), true
    }
    if (tool === 'angle' && !picks.length && typeof hover.q === 'number') {
      const arms = G.armsOf(geo(), hover.q)
      if (arms) return finish([arms[0], hover.q, arms[1]]), true
    }
    fresh = !picks.length
    corner = fresh && tool === 'angle' ? cornerHere(p) : null
    if (fresh) picks = [hover.q]
    c.draw()
    return true
  }
  function move(p, ev, coalesced = []) {
    if (pull) return drag(p, ev)
    if (box) {
      box.to = p
      box.moved ||= Math.hypot(p.px - from.px, p.py - from.py) > 4
      return c.draw()
    }
    if (rub) {
      // (a quick hand turns within one frame)
      for (const q of coalesced.length ? coalesced : [p]) rubTo(q)
      return
    }
    if (tool === 'erase' || (tool === 'pen' && ctrl)) return (hover = { ...p, q: [p6(p.x), p6(p.y)] }), c.draw()
    if (clean) {
      if (clean.k !== 'seg' || clean.t < 1) return
      const end = place(p, ev.altKey)
      if (end.x === clean.start.x && end.y === clean.start.y) return
      clean.places[1] = end.q
      clean.to = [clean.to[0], inPixels(end)]
      return c.draw()
    }
    if (stroke) {
      for (const q of coalesced.length ? coalesced : [p]) if (Math.hypot(q.px - stroke.at(-1)[0], q.py - stroke.at(-1)[1]) > 2) stroke.push([q.px, q.py])
      rests()
      return c.draw()
    }
    if (tool === 'move') return
    if (tool === 'tan') return touch != null && touching(p, ev.altKey), (hover = touch == null ? null : hover), c.draw()
    if (tool === 'norm') return (hover = normalAt(p, ev.altKey)?.at || null), hover && Object.assign(hover, { p, loose: ev.altKey }), c.draw()
    if (tool === 'inter' || (tool === 'same' && !first)) {
      over = thingsAt(p).find((w) => w.s != null && (tool === 'inter' || geo().shapes[w.s].k === 'vec')) || null
      hover = null
      return c.draw()
    }
    if (IMAGES.includes(tool) && !picks.length) {
      // before the first click what lies under the pointer lights up, then the picture is there before the second
      over = what ? null : G.hitGeo(seen, p.px, p.py)
      const by = what && tool !== 'shift' && mirrorAt(p, ev.altKey)
      hover = by ? { ...(by.h || p), by, line: !by.h } : null
      return c.draw()
    }
    if (tool === 'area') {
      hover = { x: p.x, y: p.y, q: [p6(p.x), p6(p.y)] }
      if (from && wide(p)) c.span(from.x, p.x, from.y, false)
      return c.draw()
    }
    const last = hover
    hover = aimAt(p, ev.altKey)
    if (tool === 'angle' && !from) corner = picks.length || typesNumber(hover.q) ? null : cornerHere(p)
    else if (corner && Math.hypot(p.px - from.px, p.py - from.py) > 6) corner = null
    // the end glides to the place it settled on
    if (last && hover && picks.length && !MAKES[tool] && !typesNumber(hover.q)) c.slide('n' + nextNode(), [last.x, last.y], [hover.x, hover.y])
    c.draw()
  }
  const wide = (p) => Math.abs(p.px - from.px) > 12
  const typesNumber = (q) => typeof q === 'number'
  const nextNode = () => MAKES[tool] ? -1 : geo().nodes.length + picks.filter((q) => !typesNumber(q)).length
  function up(p, ev) {
    const start = from
    from = null
    if (box) return boxUp()
    if (rub) return rubUp()
    if (pull) {
      const d = pull
      pull = null
      // a click on one of several takes that one alone
      if (!d.moved && d.group === many && many) return take(new Set(d.p != null || d.f != null ? [] : [d.s ?? geo().shapes.findIndex((s) => s.n.includes(d.n))]), new Set(d.p != null ? [d.p] : []), new Set(d.f != null ? [d.f] : []))
      if (!d.moved) return c.draw()
      settleDown()
      return c.draw()
    }
    clearTimeout(still)
    if (clean) {
      stroke = null
      finishClean()
      return c.draw()
    }
    if (stroke) {
      const line = G.simplify(stroke)
      stroke = null
      if (line.length > 1) finishPen(line)
      return c.draw()
    }
    if (tool === 'area') return start && (Math.abs(p.px - start.px) > 12 ? c.span(start.x, p.x, start.y) : fillAt(p))
    if (tool === 'tan') {
      const r = touch != null && touching(p, ev.altKey)
      touch = null
      hover = null
      if (r?.added.length) {
        keep(r.geo, r.added.length === 1 ? { s: r.added[0] } : null)
        if (r.added.length > 1) take(new Set(r.added), new Set())
      }
      return c.draw()
    }
    if (tool === 'move' || !picks.length || !hover) return
    const slack = ev.pointerType === 'mouse' ? 6 : 14 // a finger that taps rolls a little
    if (tool === 'shift') {
      const far = Math.hypot(p.px - start.px, p.py - start.py) > slack
      if (fresh && !far) return (fresh = false), c.draw()
      const r = shifted()
      if (r.added.length) finishImage(r)
      return c.draw()
    }
    const pulled = Math.hypot(p.px - start.px, p.py - start.py) > slack
    if (count() === 1) return tool === 'text' ? write(hover) : finish(picks)
    if (fresh && !pulled && corner) {
      const g = corner
      cancel()
      return keep(g, { s: g.shapes.length - 1 }), c.draw()
    }
    corner = null
    if (fresh && !pulled) return (fresh = false), c.draw()
    fresh = false
    if (tool === 'perp' || tool === 'par') return finish([...picks, hover.q])
    const same = picks.findIndex((q) => (typesNumber(q) || typesNumber(hover.q) ? q === hover.q : q[0] === hover.q[0] && q[1] === hover.q[1]))
    if (tool === 'way' && same >= 0) return picks.length > 1 ? finish(same === picks.length - 1 ? picks : [...picks, hover.q]) : c.draw()
    if (tool === 'poly' || tool === 'way') {
      if (same >= 0) return picks.length > 2 ? finish(picks) : c.draw()
      picks.push(hover.q)
      if (picks.length >= G.MAX_CORNERS) return finish(picks)
      return c.draw()
    }
    if (same >= 0 && !hover.foot) return c.draw()
    picks.push(hover.q)
    if (tool === 'note' && picks.length > 1) return write(hover, false, picks[0])
    if (picks.length >= count()) finish(picks)
    else c.draw()
  }
  // Area: whatever closes the place that was pressed. A drawn shape counts as whole where only the axis divides it
  function fillAt(p) {
    const g = geo()
    const at = placesOf(g)
    const here = [p6(p.x), p6(p.y)]
    const around = G.shapeAround(g, at, here)
    const whole = around >= 0 && G.closedAt(g, at, here, c.graphs(), c.axes(), null, false)
    const its = around >= 0 && G.measureOf(g.shapes[around], at)
    if (whole && (whole.open || Math.abs(whole.size - (g.shapes[around].k === 'circle' ? Math.PI * its * its : its)) < 1e-3 * whole.size)) return keep({ nodes: g.nodes, shapes: g.shapes.map((s, i) => (i === around ? { ...s, m: true, f: true } : s)) }, { s: around })
    const graphs = c.graphs()
    let r = G.closedAt(g, at, here, graphs, c.axes())
    // measured points that are not joined yet: under them means under the lines through them
    if (r.open && c.canJoin()) {
      const more = G.closedAt(g, at, here, c.graphs(true), c.axes())
      if (!more.open) (r = more), c.join()
    }
    if (r.open) return c.say({
      above: 'Nothing closes this place from above. Draw a line there, or draw around the place with Polygon.',
      below: 'Nothing closes this place from below. Draw a line there, or draw around the place with Polygon.',
      left: 'Nothing closes this place on the left. Pull from where the area begins to where it ends.',
      right: 'Nothing closes this place on the right. Pull from where the area begins to where it ends.',
    }[r.open], true)
    const same = g.shapes.findIndex((s) => s.k === 'area' && at[s.n[0]] && at[s.n[0]][0] > r.from && at[s.n[0]][0] < r.to && Math.abs(size(g, at, s) - r.size) < 1e-6 * r.size)
    if (same >= 0) return (sel = { s: same }), panel(), c.draw()
    c.say(TOOLS.area.hint)
    keep({ nodes: [...g.nodes, here], shapes: [...g.shapes, { k: 'area', n: [g.nodes.length], m: true, w: [p6(r.from), p6(r.to)], ...(inks.draw ? { c: inks.draw } : {}) }] }, { s: g.shapes.length })
  }
  const size = (g, at, s) => G.closedAt(g, at, at[s.n[0]], c.graphs(), c.axes(), s.w).size ?? NaN
  // ---- held still for a moment the stroke becomes the shape it was meant to be, and the end of a line can still move
  const HOLD = 480
  function rests() {
    const p = stroke.at(-1)
    if (resting && Math.hypot(p[0] - resting[0], p[1] - resting[1]) < 5) return
    resting = p
    clearTimeout(still)
    still = setTimeout(cleanUp, HOLD)
  }
  const pointAt = ([px, py]) => ({ px, py, x: pap.x(px), y: pap.y(py) })
  const inPixels = (q) => [pap.X(q.x), pap.Y(q.y)]
  function cleanUp() {
    const k = stroke && cleaned(stroke)
    if (!k) return
    const [ux, uy] = pixel()
    if (k.k === 'round') {
      // a circle has the same scale on both axes, and `keep` makes it so; where they are far apart it stays a line of the pen
      const o = place(pointAt(k.o))
      const r = Math.max(1, Math.round((k.rx * ux + k.ry * uy) / 2 / c.minor('x'))) * c.minor('x')
      const true_ = alike() && k.rx === k.ry && Math.max(ux / uy, uy / ux) < 1.6
      const [cx, cy] = true_ ? inPixels(o) : k.o
      const [rx, ry] = true_ ? [r / ux, r / uy] : [k.rx, k.ry]
      const a = Math.atan2((stroke[0][1] - k.o[1]) / k.ry, (stroke[0][0] - k.o[0]) / k.rx)
      const way = Math.sign(stroke.reduce((sum, p, i) => (i ? sum + (stroke[i - 1][0] - k.o[0]) * (p[1] - k.o[1]) - (p[0] - k.o[0]) * (stroke[i - 1][1] - k.o[1]) : 0), 0)) || 1
      const to = Array.from({ length: 64 }, (_, i) => [cx + rx * Math.cos(a + (way * i * Math.PI) / 31.5), cy + ry * Math.sin(a + (way * i * Math.PI) / 31.5)])
      clean = { k: true_ ? 'circle' : 'pen', places: true_ ? [o.q, [p6(o.x + r), p6(o.y)]] : null, to }
    } else {
      const at = k.p.map((p) => place(pointAt(p)))
      if (new Set(at.map((q) => `${q.x} ${q.y}`)).size < at.length || (k.k === 'rect' && (at[0].x === at[1].x || at[0].y === at[1].y))) return
      const p = at.map(inPixels)
      const round = k.k === 'rect' ? [p[0], [p[1][0], p[0][1]], p[1], [p[0][0], p[1][1]]] : p
      clean = { k: k.k, places: at.map((q) => q.q), start: at[0], to: k.k === 'seg' ? p : fromNear([...round, round[0]]) }
    }
    clean.from = evenly(stroke)
    clean.t = 0
    const now = clean
    c.tween(200, (t) => ((now.t = t), c.draw()))
  }
  // a closed line turned so that it begins where the hand began, and goes the way the hand went
  function fromNear(loop) {
    const [even, hand] = [evenly(loop), evenly(stroke)]
    const n = even.length - 1
    let [best, bd] = [even, Infinity]
    for (const line of [even, [...even].reverse()]) for (let i = 0; i < n; i++) {
      const turned = Array.from({ length: n + 1 }, (_, j) => line[(i + j) % n])
      const d = turned.reduce((sum, p, j) => sum + Math.hypot(p[0] - hand[j][0], p[1] - hand[j][1]), 0)
      if (d < bd) (bd = d), (best = turned)
    }
    return best
  }
  // on its way from the hand's line to the clean one
  const cleanLine = () => {
    const to = clean.to.length === clean.from.length ? clean.to : evenly(clean.to, clean.from.length)
    return clean.t >= 1 ? clean.to : clean.from.map((p, i) => [p[0] + (to[i][0] - p[0]) * clean.t, p[1] + (to[i][1] - p[1]) * clean.t])
  }
  function finishClean() {
    const { k, places, to } = clean
    clean = null
    if (k === 'pen') return finishPen(to)
    const { g, n } = withNodes(geo(), places)
    if (k !== 'poly' && n[0] === n[1]) return
    g.shapes.push({ k, n, ...(inkNow() ? { c: inkNow() } : {}) })
    keep(g, { s: g.shapes.length - 1 })
  }
  function finishPen(line) {
    const [ux, uy] = pixel()
    const p = line.flatMap(([x, y]) => [fine(pap.x(x), ux), fine(pap.y(y), uy)])
    keep(thinner({ nodes: geo().nodes, shapes: [...geo().shapes, { k: 'pen', n: [], p, ...(inkNow() ? { c: inkNow() } : {}) }] }), null)
  }
  // Select: a node goes where the pointer is, shapes go along with it by whole small squares,
  // and what the hand drew, or wrote, anywhere
  function drag(p, ev) {
    if (!pull.moved) {
      if (Math.hypot(p.px - from.px, p.py - from.py) < slop(ev)) return
      pull.moved = true
      c.note()
    }
    const g = pull.geo
    const was = placesOf(geo())
    if (pull.n == null || pull.group) {
      const [ux, uy] = pixel()
      const free = ev.altKey || !steps(g, pull.group)
      const by = (v, px, axis) => (free ? fine(v, px) : Math.round(v / c.minor(axis)) * c.minor(axis))
      const [dx, dy] = [by(p.x - from.x, ux, 'x'), by(p.y - from.y, uy, 'y')]
      const last = pull.by || [0, 0]
      if (dx === last[0] && dy === last[1]) return
      carry(pull, dx, dy)
      // the lines of the pen glide with the corners
      if (!free) for (const i of pull.group.s) if (g.shapes[i].k === 'pen') c.slide('s' + i, last, [dx, dy])
      pull.by = [dx, dy]
      return glide(was)
    }
    const next = { nodes: [...g.nodes], shapes: [...g.shapes] }
    const put = (i, x, y) => {
      const q = [...next.nodes[i]]
      if (q[3] === 'c') q[0] = p6(x)
      else if (q[3] === 'o') {
        const f = G.formAt(g.shapes[q[4]], pull.at)
        if (f) q[5] = G.onForm(f, x, y, Math.abs(pap.X(1) - pap.X(0)), Math.abs(pap.Y(1) - pap.Y(0)))
      } else if (q[3] === 'w') q[5] = G.p10(Math.atan2(y - pull.at[q[4]][1], x - pull.at[q[4]][0]))
      else if (!q[3]) [q[0], q[1]] = [p6(x), p6(y)]
      next.nodes[i] = q
    }
    const q = g.nodes[pull.n]
    const to = free(q) || q[3] === 'w' ? place(p, ev.altKey, pull.n) : { x: ev.altKey ? p.x : Math.round(p.x / c.minor('x')) * c.minor('x'), y: p.y }
    if (q[3] === 'c') {
      const m = !ev.altKey && c.markAt(p)
      put(pull.n, m ? m.x : to.x, 0)
    } else put(pull.n, q[3] === 'o' ? p.x : to.x, to.y)
    c.set(next)
    glide(was)
  }
  // the corners glide from where they were
  function glide(was) {
    const g = geo()
    placesOf(g).forEach((w, i) => w && was[i] && !G.follows(g.nodes[i]) && (w[0] !== was[i][0] || w[1] !== was[i][1]) && c.slide('n' + i, was[i], w))
    c.draw()
  }
  // the places are kept as they stand now
  function settleDown() {
    const g = geo()
    const at = placesOf(g)
    c.set({ shapes: g.shapes, nodes: g.nodes.map((q, i) => (at[i] ? Object.assign([...q], { 0: p6(at[i][0]), 1: p6(at[i][1]) }) : q)) })
  }
  function hoverAt(p, ev) {
    if (tool === 'move') {
      if (p && ev && modded(ev)) {
        const id = G.hitGeo(seen, p.px, p.py) ? null : c.curveAt(p)
        return (over = id != null ? { f: id } : null), false
      }
      const hit = p && G.hitGeo(seen, p.px, p.py)
      over = hit || null
      return Boolean(hit)
    }
    if (p) move(p, ev)
    else hover = null
    return true
  }
  // a second finger: only this press is taken back, the corners placed before it stay
  function drop() {
    const { picks: had, fresh: was } = before
    const on = from
    cancel()
    if (on) (picks = had), (fresh = was)
    c.draw()
  }
  function boxFrom(p) {
    const own = group()
    from = p
    box = { from: p, to: p, hit: null, keep: { s: new Set(own?.s), p: new Set(own?.p), f: new Set(own?.f) } }
  }
  function cancel() {
    picks = []
    clearTimeout(still)
    stroke = clean = pull = hover = from = box = rub = touch = first = corner = null
    fresh = false
  }

  // ---- keys: true when it was one of these
  function key(e) {
    if (e.key === 'Escape') {
      if (writing) write(null, true)
      else if (picks.length || stroke || touch != null || first) cancel(), c.say(TOOLS[tool].hint || '')
      else if (what) (what = hover = null), c.say(TOOLS[tool].hint)
      else if (tool !== 'move') pick('move')
      else if (sel || many) (sel = many = null), panel()
      else return false
      c.draw()
      return true
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false
    if (e.key === 'Enter') {
      if ((tool === 'poly' && picks.length > 2) || (tool === 'way' && picks.length > 1)) return finish(picks), true
      const field = sel && (c.panel.querySelector('[data-d="label"], [data-d="name"]'))
      return field ? (field.focus(), field.select(), true) : false
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (picks.length > 1) return picks.pop(), c.draw(), true
      return sel || many ? (remove(), true) : false
    }
    const id = Object.keys(TOOLS).find((t) => TOOLS[t].key === e.key.toUpperCase())
    if (id && !e.shiftKey) return pick(id), true
    if (sel?.s != null || many || tool !== 'move') {
      if (/^[1-7]$/.test(e.key)) return paint(Number(e.key) - 1), true
      if (sel?.s != null && e.key === '8') return toggle('d'), true
      if (sel?.s != null && e.key === '9') return toggle('f'), true
    }
    return false
  }
  // the arrow keys move what is selected by one small square, with Shift by a tenth of it
  function nudge(by, fine) {
    if (!sel && !many) return false
    const g = geo()
    const [dx, dy] = [by[0] * c.minor('x') * (fine ? 0.1 : 1), by[1] * c.minor('y') * (fine ? 0.1 : 1)]
    const next = { nodes: [...g.nodes], shapes: [...g.shapes] }
    const at = placesOf(g)
    const put = (i, x, y) => {
      const q = [...next.nodes[i]]
      if (q[3] === 'c') q[0] = p6(x)
      else if (!q[3]) [q[0], q[1]] = [p6(x), p6(y)]
      next.nodes[i] = q
    }
    c.note('nudge-geo')
    if (sel?.n != null) at[sel.n] && put(sel.n, at[sel.n][0] + dx, at[sel.n][1] + dy), c.set(next)
    else carry({ geo: g, at, group: group(), curves: c.formulas(group().f), pts: c.pts() }, dx, dy)
    settleDown()
    c.draw()
    return true
  }
  function remove() {
    const g = geo()
    const at = placesOf(g)
    if (many) {
      const { s, p, f } = many
      c.note()
      if (f.size) c.dropGraphs([...f])
      if (keep(G.without(g, (q, i) => s.has(i), at), null) && p.size) c.takePoints([...p])
      return c.focus()
    }
    const { s, n } = sel
    // an angle that was drawn with its sides, and a point, go with what they are part of
    keep(G.without(g, (q, i) => (n != null ? q.n.includes(n) : i === s), at), null)
    c.focus()
  }

  // ---- the panel: what is selected, or how the next thing will look
  const swatches = (now) => COLORS.map((name, i) => `<button type="button" class="gr-sw" data-ink="${i}" aria-label="${name}" aria-pressed="${i === now}" style="--c:${i ? F.CURVE_COLORS[i - 1] : '#1d2126'};--c-night:${i ? `var(--gr-c${i - 1})` : 'var(--gr-ink)'}"></button>`).join('')
  function panel() {
    const g = geo()
    if (sel && !(sel.s != null ? g.shapes[sel.s] : g.nodes[sel.n])) sel = null
    if (many) {
      many.f = new Set([...many.f].filter((id) => c.curveInk(id) != null))
      if (!many.f.size && many.s.size + many.p.size < 2) return take(many.s, many.p)
      const inks = new Set([...[...many.s].map((i) => g.shapes[i]?.c || 0), ...[...many.f].map((id) => c.curveInk(id) + 1)])
      const html = `<b><span>Selected</span> <span translate="no">${many.s.size + many.p.size + many.f.size}</span></b>${many.s.size + many.f.size ? `<div class="gr-look">${swatches(inks.size === 1 ? [...inks][0] : -1)}</div>` : ''}<button type="button" class="gr-sw gr-word" data-mark="twice">${svg(MARKS.twice)}<span>Duplicate</span></button><button type="button" class="gr-sw gr-word" data-mark="bin">${svg(MARKS.bin)}<span>Remove</span></button>`
      if (c.panel.was !== html) c.panel.innerHTML = c.panel.was = html
      return
    }
    const s = sel?.s != null ? g.shapes[sel.s] : null
    const node = sel?.n != null ? g.nodes[sel.n] : null
    const mark = (id, name, on) => `<button type="button" class="gr-sw gr-word" data-mark="${id}" aria-pressed="${Boolean(on)}">${svg(MARKS[id])}<span>${name}</span></button>`
    const extra = !s ? '' : [
      ['text', 'note', 'span', 'band', 'brace', 'dot', 'angle', 'pen', 'guides', 'area'].includes(s.k) ? '' : mark('dash', 'Dashed', s.d),
      G.isClosed(s) ? mark('fill', 'Shaded', s.f) : '',
      Q.isArc(s) ? mark('sector', 'Sector', s.e === 1) + mark('chord', 'Chord', s.e === 2) : '',
      ['seg', 'angle'].includes(s.k) ? mark('equal', 'Equal marks', s.q) : '',
      G.canTip(s) && s.k !== 'dot' ? mark('tip', 'Arrow', s.h) : '',
      s.k === 'brace' ? mark('flip', 'The other side', s.o) : '',
      s.k === 'angle' ? mark('other', 'The other angle', s.o) : Q.isArc(s) ? mark('other', 'The other part', s.o) : '',
    ].join('')
    // one thing to write is a tick, several are a choice of one or none
    const says = s ? sayable(s) : []
    const writes = says.length > 1 || (says.length && !WRITES[s.k]) ? `<span class="gr-says"><span>Write</span>${says.map((k) => `<button type="button" class="gr-sw gr-word" data-mark="says-${k}" aria-pressed="${Boolean(s.m) && G.saysOf(s) === k}"><span>${SAID[k]}</span></button>`).join('')}</span>` : s && WRITES[s.k] && (says.length || !G.SAYS[s.k]) && (s.k !== 'angle' || (alike() && !c.plain)) ? `<label class="gr-check"><input type="checkbox" data-d="m"${s.m ? ' checked' : ''}><span>${WRITES[s.k]}</span></label>` : ''
    const corners = s && !['dot', 'text', 'note', 'span', 'band', 'pen', 'area', 'guides', 'perp', 'par'].includes(s.k) ? `<label class="gr-check"><input type="checkbox" data-d="names"${s.n.every((i) => g.nodes[i][2] || G.hidden(g.nodes[i], g.nodes)) ? ' checked' : ''}><span>Name its points</span></label>` : ''
    const label = s && s.k !== 'dot' && s.k !== 'pen' && s.k !== 'guides' && s.k !== 'steps' ? `<input class="gr-in" data-d="label" maxlength="${G.WORDED.includes(s.k) ? 120 : 40}" autocomplete="off" spellcheck="false" value="${esc(s.l)}" placeholder="${word(G.WORDED.includes(s.k) ? 'text' : 'label')}" aria-label="${G.WORDED.includes(s.k) ? 'Text' : 'Label'}" translate="no">` : ''
    const at = node || (s?.k === 'dot' ? g.nodes[s.n[0]] : null)
    const name = at ? `<input class="gr-in" data-d="name" maxlength="12" autocomplete="off" spellcheck="false" value="${esc(at[2])}" placeholder="${word('name')}" aria-label="Name of the point" translate="no">` : ''
    const dot = g.shapes[dotNow()]
    const num = (q, id, value, hint) => (q ? `<label class="gr-num"><span>${q.label}</span><input class="gr-in" data-d="${id}" inputmode="decimal" autocomplete="off" spellcheck="false" value="${value == null ? '' : String(Number(value.toPrecision(6)))}" placeholder="${hint}" translate="no"></label>` : '')
    const held = s && numberOf(g, placesOf(g), sel.s, alike())
    const size = held ? num(held, 'num', held.value, held.now == null ? '' : F.sayNumber(held.now)) : ''
    const html = s || node
      ? `<b${titled(s ? (s.k === 'arc' && s.e === 1 ? 'Sector' : NAMES[s.k]) : 'Point')}</b>${label}${name}${size}${dot ? mark('ring', 'Open point', dot.h) : ''}${s ? `<div class="gr-look">${swatches(s.c || 0)}</div>` : ''}${extra}${writes}${corners}<button type="button" class="gr-sw gr-word" data-mark="bin">${svg(MARKS.bin)}<span>Remove</span></button>`
      : !['move', 'dot', 'tan', 'keys', 'cut', 'erase', 'mirror', 'turn', 'grow', 'inter'].includes(tool) || MAKES[tool]?.ask ? `${MAKES[tool]?.ask ? num(MAKES[tool].ask, 'ask', askOf(), '') : ''}${tool === 'turn' || tool === 'grow' ? '' : `<b>Color</b><div class="gr-look">${swatches(inkNow())}</div>`}` : ''
    if (c.panel.was !== html) c.panel.innerHTML = c.panel.was = html
  }
  // the shape that shows the selected point, or -1
  const dotNow = () => geo().shapes.findIndex((s, i) => s.k === 'dot' && (sel?.n != null ? s.n[0] === sel.n : i === sel?.s))
  // what can be written beside a shape on these axes
  const sayable = (s) => (G.SAYS[s.k] || []).filter((k) => (k === 'q' || k === 'k' ? !c.plain : k === 'a' ? G.isClosed(s) && G.areaOf(s, placesOf(geo())) != null : alike()))
  // a number as it is typed, or null
  const typedNumber = (text, q) => {
    const v = Number(text.trim().replace(/[\u2212\u2013]/g, '-').replace(',', '.'))
    return text.trim() && Number.isFinite(v) && v >= q.min && v <= q.max && v !== 0 && (!q.whole || Number.isInteger(v)) ? v : null
  }
  const change = (s, by, what) => keep({ nodes: geo().nodes, shapes: geo().shapes.map((q, i) => (i === s ? { ...q, ...by } : q)) }, sel, what)
  function paint(i) {
    if (i >= COLORS.length) return
    if (many) {
      const was = many
      if (keep({ nodes: geo().nodes, shapes: geo().shapes.map((q, k) => (was.s.has(k) ? { ...q, c: i } : q)) }, null)) {
        if (was.f.size && i) c.paintCurves([...was.f], i - 1)
        take(was.s, was.p, was.f)
      }
      return
    }
    const kind = sel?.s != null ? geo().shapes[sel.s].k : tool
    inks[INKED.includes(kind) ? 'mark' : 'draw'] = i
    if (sel?.s != null) change(sel.s, { c: i })
    else panel(), c.draw()
  }
  const toggle = (k) => {
    const s = geo().shapes[sel.s]
    if (k === 'f' && !G.isClosed(s)) return
    change(sel.s, { [k]: !s[k] })
  }
  c.panel.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const again = b.dataset.ink != null ? `[data-ink="${b.dataset.ink}"]` : `[data-mark="${b.dataset.mark}"]`
    if (b.dataset.ink != null) paint(Number(b.dataset.ink))
    else if (b.dataset.mark === 'bin') return remove()
    else if (b.dataset.mark === 'twice') {
      const f = many?.f
      if (copy()) paste()
      if (f?.size) take(new Set(many?.s), new Set(many?.p), new Set(c.twinCurves([...f])))
      return c.focus()
    }
    else if (b.dataset.mark === 'dash') toggle('d')
    else if (b.dataset.mark === 'fill') toggle('f')
    else if (b.dataset.mark === 'other' || b.dataset.mark === 'flip') toggle('o')
    else if (b.dataset.mark === 'tip') toggle('h')
    else if (b.dataset.mark === 'ring') change(dotNow(), { h: !geo().shapes[dotNow()].h })
    else if (b.dataset.mark === 'sector' || b.dataset.mark === 'chord') {
      const s = geo().shapes[sel.s]
      const e = b.dataset.mark === 'sector' ? 1 : 2
      change(sel.s, s.e === e ? { e: undefined, f: undefined, ...(s.m === 'a' ? { m: undefined } : {}) } : { e })
    } else if (b.dataset.mark?.startsWith('says-')) {
      const [s, k] = [geo().shapes[sel.s], b.dataset.mark.slice(5)]
      change(sel.s, { m: s.m && G.saysOf(s) === k ? undefined : k })
    } else if (b.dataset.mark === 'equal') change(sel.s, { q: ((geo().shapes[sel.s].q || 0) + 1) % 4 })
    c.panel.querySelector(again)?.focus({ preventScroll: true })
  })
  c.panel.addEventListener('input', (e) => {
    const d = e.target.dataset.d
    if (!d) return
    e.stopPropagation()
    const g = geo()
    if (d === 'ask' || d === 'num') {
      const q = d === 'ask' ? MAKES[tool].ask : numberOf(g, placesOf(g), sel.s, alike())
      const text = e.target.value
      const v = typedNumber(text, q)
      e.target.toggleAttribute('aria-invalid', v == null && Boolean(text.trim()))
      if (d === 'ask') return v != null && ((asked[tool] = v), c.draw())
      // (an empty field lets it go again)
      const next = v != null || !text.trim() ? withNumber(g, placesOf(g), sel.s, v) : null
      if (!next || !c.fits(next)) return
      c.note('geo-num')
      c.set(next)
      return c.draw()
    }
    if (d === 'm') return change(sel.s, { m: e.target.checked })
    if (d === 'names') {
      const next = { nodes: [...g.nodes], shapes: g.shapes }
      for (const i of g.shapes[sel.s].n) {
        const q = [...next.nodes[i]]
        if (G.hidden(q, next.nodes)) continue
        if (!e.target.checked) q[2] = ''
        else if (!q[2]) q[2] = G.nextName(next, c.pts().map((p) => p[2]))
        next.nodes[i] = q
      }
      return keep(next)
    }
    // the field stays as it is while one writes in it
    const text = e.target.value
    c.note('geo-' + d)
    if (d === 'label') c.set({ nodes: g.nodes, shapes: g.shapes.map((q, i) => (i === sel.s ? { ...q, l: text } : q)) })
    else {
      const n = sel.n ?? g.shapes[sel.s].n[0]
      c.set({ shapes: g.shapes, nodes: g.nodes.map((q, i) => (i === n ? Object.assign([...q], { 2: text.trim() }) : q)) })
    }
    c.draw()
  })
  c.panel.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset.d || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    c.focus()
  })

  // ---- a text is written where it will stand
  // of: what a note points at
  function write(at, drop = false, of = null) {
    if (!writing && !at) return
    if (writing) {
      const { el, place: where, of: its } = writing
      const text = el.value.trim()
      writing = null
      el.remove()
      if (text && !drop) {
        const { g, n } = withNodes(geo(), its != null ? [its, where.q] : [where.q])
        g.shapes.push({ k: its != null ? 'note' : 'text', n, l: text, ...(inks.mark ? { c: inks.mark } : {}) })
        keep(g, { s: g.shapes.length - 1 })
      }
    }
    picks = []
    hover = null
    if (!at) return
    const el = document.createElement('input')
    Object.assign(el, { className: 'gr-write', maxLength: 120, autocomplete: 'off', spellcheck: false, ariaLabel: 'Text', placeholder: 'text' })
    el.translate = false
    // a text hangs on nothing
    writing = { el, of, place: { ...at, q: [p6(at.x), p6(at.y)] } }
    c.stage.append(el)
    follow()
    const size = () => (el.style.width = Math.max(90, el.value.length * 9 + 34) + 'px')
    size()
    el.addEventListener('input', (e) => (e.stopPropagation(), size()))
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      write(null, e.key === 'Escape')
      c.focus()
      c.draw()
    })
    // the press that opened it takes the focus first
    requestAnimationFrame(() => el.focus({ preventScroll: true }))
  }
  function follow() {
    if (!writing) return
    const { el, place: at, of } = writing
    // (the words of a note stand away from its arrow)
    const q = of != null && (typesNumber(of) ? placesOf(geo())[of] : of)
    const [dx, dy] = q ? [pap.X(q[0]) - pap.X(at.x), pap.Y(q[1]) - pap.Y(at.y)] : [-1, 0]
    const back = Math.abs(dx) < Math.abs(dy) * 0.8 ? 0.5 : dx < 0 ? 0 : 1
    el.style.transform = `translate(${Math.round(pap.X(at.x) - 9 + back * 18)}px, ${Math.round(pap.Y(at.y) - 19)}px)${back ? ` translateX(${-100 * back}%)` : ''}`
  }

  // ---- what the paper draws
  const partsNow = (g, at) => (!g.nodes.length && !g.shapes.length ? [] : G.partsOf(g, at, {
    X: pap.X, Y: pap.Y, box: [-30, -30, pap.W + 30, pap.H + 30], k: 1.2, say: F.sayNumber, axes: c.axes(), areaUnit: F.areaUnit(c.axes()), foot: pap.cross, graphs: g.shapes.some((s) => s.k === 'area') ? c.graphs(false, true) : [], loose: true, top: 124,
  }))
  function scene() {
    const rubs = rub || tool === 'erase' || (tool === 'pen' && ctrl && !stroke)
    const one = MAKES[tool]?.n === 1 // it is there before the press
    const drafting = tool !== 'move' && (picks.length || one) && hover
    const pointed = writing?.of != null && withNodes(geo(), [writing.of, writing.place.q])
    if (pointed) pointed.g.shapes.push({ k: 'note', n: pointed.n, ...(inks.mark ? { c: inks.mark } : {}) })
    const ahead = pointed ? { geo: pointed.g } : tool === 'angle' && corner ? { geo: corner } : touch != null && hover?.p ? touching(hover.p, hover.loose) : tool === 'norm' ? hover?.p && normalAt(hover.p, hover.loose) : tool === 'same' && first && hover ? sameFrom(hover) : IMAGES.includes(tool) && what && hover?.by && !(hover.by.r >= 0 && !alike() && slanted(hover.by.r)) ? mirrored(hover.by, false) : tool === 'shift' && what && picks.length && hover ? shifted() : null
    let g = ahead ? ahead.geo : drafting && !['text', 'area', 'same', ...IMAGES].includes(tool) ? build(one ? [hover.q] : [...picks, ...(count() === 1 ? [] : [hover.q])], false) : geo()
    follow()
    if (g.shapes.some((s, i) => s.k === 'pen' && c.slip('s' + i))) g = { nodes: g.nodes, shapes: g.shapes.map((s, i) => {
      const by = s.k === 'pen' && c.slip('s' + i)
      return by ? { ...s, p: s.p.map((v, k) => v + by[k % 2]) } : s
    }) }
    seen = partsNow(g, placesOf(g, true))
    if (stroke) seen.push({ t: 'path', pts: clean ? cleanLine() : stroke, smooth: !clean || clean.t < 1, w: 2.9, c: inkNow() })
    const held = (what?.n != null ? what : null) || sel || (pull && !pull.group && { n: pull.n })
    const handles = new Set(sel?.s != null ? geo().shapes[sel.s]?.n : [])
    const all = box?.moved ? inBox() : first?.s != null ? { s: new Set([first.s]), p: new Set(), f: new Set() } : what?.s ? { s: what.s, p: new Set(), f: new Set() } : many
    const lights = new Set(all ? [...all.s].flatMap((i) => (geo().shapes[i]?.k === 'dot' ? geo().shapes[i].n : [])) : [])
    const end = hover && c.slip('n' + nextNode())
    return {
      lit: new Set([...(all?.f || []), ...(over?.f != null ? [over.f] : [])]),
      parts: seen, sel: held, over, near: tool !== 'move' || over, handles,
      group: all && { ...all, n: lights }, box: box?.moved ? M.boxOf(box.from, box.to) : null, rub: rubs && hover ? { x: hover.px, y: hover.py, r: rub?.r || REACH, on: Boolean(rub) } : null,
      gone: (rub?.graphs || gone || []).flatMap((q) => q.gone.map((line) => line.map((w) => [pap.X(w[2]), pap.Y(w[3])]))),
      ring: hover && !hover.line && !corner && !(IMAGES.includes(tool) && !what) && !rubs && !['pen', 'area', 'move'].includes(tool) ? { x: pap.X(hover.x + (end?.[0] || 0)), y: pap.Y(hover.y + (end?.[1] || 0)), on: hover.on, c: inkNow() } : null,
    }
  }

  return {
    down, move, up, circleAt, hoverAt, cancel, drop, boxFrom, paste, usables,
    inks: () => tool === 'pen' || tool === 'erase',
    // it sets a place, so the finger must not hide it
    aims: () => Boolean(pull || touch != null || (from && !box && !rub && !stroke && !['move', 'area', 'pen', 'erase'].includes(tool))), key, combo, setCtrl, turned, nudge, scene, panel, pick, place, rows,
    get tool() { return tool },
    get busy() { return Boolean(picks.length || stroke || pull || box || rub || touch != null) },
    get selected() { return sel || many },
    // there is something to draw although nothing was drawn yet
    get shows() { return tool !== 'move' || Boolean(many || box) },
    get boxing() { return Boolean(box) },
    holds: (k, curve) => Boolean(many?.p.has(k) || many?.f.has(curve)),
    placesNow: () => placesOf(geo()),
    // a click on the empty paper lets go of what was selected
    letGo() {
      if (!sel && !many) return false
      sel = many = null
      panel()
      return true
    },
    closed: () => (cancel(), write(null)),
    reset() {
      cancel()
      sel = over = many = gone = what = first = null
      panel()
    },
    // the units of the axes changed: a tool may have lost its meaning
    check() {
      if (!usable(tool)) pick('move')
      panel()
    },
  }
}
