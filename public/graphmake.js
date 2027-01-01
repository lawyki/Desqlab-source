// The constructions of the graph builder that stand in its Catalog only (public/graphtools.js), beside the tools of the bar
// (public/graphdraw.js): what each asks for and what it makes. No DOM. Each makes ordinary shapes and nodes of
// public/graphgeo.js that hang on what was pressed, so they follow it.
import * as G from './graphgeo.js'
import * as Q from './graphforms.js'

const p6 = (v) => Number(Number(v).toPrecision(6)) + 0
const DOT = (x, y) => `<circle cx="${x}" cy="${y}" r="1.3" fill="currentColor" stroke="none"/>`
const THIN = (d) => `<path d="${d}" stroke-dasharray="1.8 1.6"/>`

// a number that is asked for before it is drawn, and can be changed afterwards
const LENGTH = { label: 'Length', value: 5, min: 1e-9, max: 1e9 }
const RADIUS = { label: 'Radius', value: 3, min: 1e-9, max: 1e9 }
const SIZE = { label: 'Degrees', value: 60, min: 0.1, max: 359.9 }
const TURN = { label: 'Degrees', value: 90, min: -360, max: 360 }
const TIMES = { label: 'Times', value: 2, min: -100, max: 100 }
const SIDES = { label: 'Sides', value: 6, min: 3, max: G.MAX_CORNERS, whole: true }

// n: how many places it needs. line: the first press may take a side or a line, which counts as two of them (must: it has to).
// make({ g, n, at, ask, look, whole }): g: the construction to write into, n: the nodes, at(i): where a node stands,
// ask: the number, look: its colour, whole: every place is there and it is meant (not only shown on the way)
export const MAKES = {
  inter: { name: 'Intersection', icon: `<path d="M2 12.5 13 3M2.5 4.5l11 7"/><circle cx="7.7" cy="7.7" r="2" fill="currentColor"/>`, hint: 'Click where two things cross, or one thing and then the other for every place where they meet.' },
  heavy: { name: 'Centroid', n: 3, icon: `<path d="M8 2.5 14 13H2z"/>${THIN('M8 2.5V13M2 13l9-5.2')}<circle cx="8" cy="9.5" r="1.7" fill="currentColor"/>`, hint: 'Click the three corners of a triangle: its center of mass becomes a point.', make({ g, n, at, look, whole }) {
    const p = n.map(at)
    const o = g.nodes.push([p6((p[0][0] + p[1][0] + p[2][0]) / 3), p6((p[0][1] + p[1][1] + p[2][1]) / 3), whole ? G.nextName(g) : '', 'b', ...n]) - 1
    g.shapes.push({ k: 'dot', n: [o], ...look })
  } },
  hor: { name: 'Horizontal line', n: 1, icon: `<path d="M1.5 8h13"/>${DOT(8, 8)}`, hint: 'Click a point the line goes through.', make: (o) => level(o, 1, 0) },
  ver: { name: 'Vertical line', n: 1, icon: `<path d="M8 1.5v13"/>${DOT(8, 8)}`, hint: 'Click a point the line goes through.', make: (o) => level(o, 0, 1) },
  way: { name: 'Open line', n: Infinity, icon: `<path d="M2 12l4-7 4 5 4-7"/>${DOT(2, 12)}${DOT(6, 5)}${DOT(10, 10)}${DOT(14, 3)}`, hint: 'Click point after point, and the last one again to end it.', make({ g, n, look }) {
    const own = n.filter((v, i) => v !== n[i - 1])
    if (own.length > 1) g.shapes.push({ k: 'way', n: own, ...look })
  } },
  same: { name: 'Vector from a point', icon: `<path d="M2 9.5 8 3M5 3h3v3"/><path d="M7 14l6-6.5M10 7.5h3v3"/>`, hint: 'Click a vector, then where the same one begins.' },
  fixseg: { name: 'Segment of a length', n: 2, round: true, ask: LENGTH, icon: `<path d="M3 12.5 13 6"/>${DOT(3, 12.5)}${DOT(13, 6)}<path d="M3 7.5l8-5.2M2.4 6.6l1.2 1.8M10.4 1.4l1.2 1.8"/>`, hint: 'Pull from its beginning in its direction. Its length is the number above.', make({ g, n, at, ask, look }) {
    const [a, b] = n.map(at)
    if (a[0] === b[0] && a[1] === b[1]) return
    const u = Math.atan2(b[1] - a[1], b[0] - a[0])
    g.shapes.push({ k: 'seg', n: [n[0], polar(g, n[0], a, u, ask)], m: true, ...look })
  } },
  height: { name: 'Height', n: 3, line: true, round: true, icon: `<path d="M2 13h12L9.5 2.5z"/>${THIN('M9.5 2.5V13')}<path d="M9.5 11h-2v2"/>`, hint: 'Click a side or a line, then the point its height comes from.', make({ g, n, at, look }) {
    const [a, b, p] = n
    const f = G.footOf(at(p), at(a), at(b))
    const foot = g.nodes.push([...f.map(p6), '', 'f', p, a, b]) - 1
    g.shapes.push({ k: 'seg', n: [p, foot], ...look })
    // the square stands on the side where there is more of the line
    const long = Math.hypot(at(a)[0] - f[0], at(a)[1] - f[1]) > Math.hypot(at(b)[0] - f[0], at(b)[1] - f[1]) ? a : b
    g.shapes.push({ k: 'angle', n: [long, foot, p], ...look })
  } },
  dist: { name: 'Distance', n: 2, round: true, icon: '<path d="M2 11.5 13.5 5M2 11.5l3.2-.2M2 11.5l1.4-2.9M13.5 5l-3.2.2M13.5 5l-1.4 2.9"/>', hint: 'Click two points, or a point and a line. A click on a segment measures it.', make: ({ g, n, look }) => n[0] !== n[1] && g.shapes.push({ k: 'gap', n, m: true, ...look }) },
  three: { name: 'Circle through 3 points', n: 3, round: true, icon: `<circle cx="8" cy="8" r="5.5"/>${DOT(3.2, 5.3)}${DOT(12.8, 5.3)}${DOT(8, 13.5)}`, hint: 'Click three points of the circle.', make: (o) => shape(o, 'three') },
  inc: { name: 'Circle in a triangle', n: 3, round: true, icon: '<path d="M8 1.5 14.5 13.5h-13z"/><circle cx="8" cy="9.6" r="3.5"/>', hint: 'Click the three corners of the triangle.', make: (o) => shape(o, 'inc') },
  comp: { name: 'Compass', n: 3, line: true, round: true, icon: `<path d="M8 2.5 4.5 13M8 2.5l3.5 8"/><path d="M3 11.5c2.8 3 7.5 3 10.5-.5"/>`, hint: 'Click a segment or two points for the radius, then the center.', make: ({ g, n, look }) => n[0] !== n[1] && g.shapes.push({ k: 'comp', n: [n[2], n[0], n[1]], ...look }) },
  fixcirc: { name: 'Circle with a radius', n: 1, round: true, ask: RADIUS, icon: `<circle cx="8" cy="8" r="5.5"/>${DOT(8, 8)}<path d="M8 8h5.5"/>`, hint: 'Click the center. Its radius is the number above.', make({ g, n, at, ask, look }) {
    g.shapes.push({ k: 'circle', n: [n[0], polar(g, n[0], at(n[0]), 0, ask)], ...look })
  } },
  semi: { name: 'Semicircle', n: 2, round: true, icon: `<path d="M2.5 11a5.5 5.5 0 0 1 11 0"/>${DOT(2.5, 11)}${DOT(13.5, 11)}`, hint: 'Pull from one end to the other.', make: (o) => shape(o, 'semi') },
  hole: { name: 'Open point', n: 1, icon: '<path d="M1.5 12.5 6 9.7M10 7.3l4.5-3.8"/><circle cx="8" cy="8.5" r="2.3"/>', hint: 'Click where a graph ends without its last point, or where a point is missing.', make: ({ g, n, look }) => g.shapes.push({ k: 'dot', n, h: true, ...look }) },
  brace: { name: 'Brace', n: 2, icon: '<path d="M2 11.5c0-3 1-3 3-3s3 0 3-3c0 3 1 3 3 3s3 0 3 3"/>', hint: 'Pull from one end of what it holds to the other, then write its label.', make: ({ g, n, look }) => n[0] !== n[1] && g.shapes.push({ k: 'brace', n, ...look }) },
  arc: { name: 'Arc', n: 3, round: true, icon: `<path d="M13 9.5A9 9 0 0 0 5.5 2.5"/>${DOT(4, 12)}${DOT(13, 9.5)}${DOT(5.5, 2.5)}`, hint: 'Click the center, then where the arc begins and where it ends.', make: (o) => shorter(o) },
  arc3: { name: 'Arc through 3 points', n: 3, round: true, icon: `<path d="M2 11.5a6.6 6.6 0 0 1 12 0"/>${DOT(2, 11.5)}${DOT(7, 5)}${DOT(14, 11.5)}`, hint: 'Click where it begins, a point on it and where it ends.', make: (o) => shape(o, 'arc3') },
  sector: { name: 'Sector', n: 3, round: true, icon: '<path d="M3 13 13.2 9.5A10.5 10.5 0 0 0 6.5 2.8z"/>', hint: 'Click the center, then where the arc begins and where it ends.', make: (o) => shorter(o, { e: 1, f: true }) },
  ell: { name: 'Ellipse', n: 3, round: true, icon: `<ellipse cx="8" cy="8" rx="6.5" ry="4.2"/>${DOT(4.6, 8)}${DOT(11.4, 8)}`, hint: 'Click the two foci, then a point of the ellipse.', make: (o) => shape(o, 'ell') },
  para: { name: 'Parabola', n: 3, line: true, must: true, round: true, icon: `<path d="M3 2.5c1 11 9 11 10 0"/>${DOT(8, 7.2)}${THIN('M2.5 13.7h11')}`, hint: 'Click a line, the directrix, then the focus.', make: ({ g, n, look }) => g.shapes.push({ k: 'para', n: [n[2], n[0], n[1]], ...look }) },
  hyp: { name: 'Hyperbola', n: 3, round: true, icon: `<path d="M2.5 2.5C6.5 6 6.5 10 2.5 13.5M13.5 2.5c-4 3.5-4 7.5 0 11"/>${DOT(3, 8)}${DOT(13, 8)}`, hint: 'Click the two foci, then a point of the hyperbola.', make: (o) => shape(o, 'hyp') },
  con5: { name: 'Conic through 5 points', n: 5, icon: `<ellipse cx="8" cy="8" rx="6.3" ry="4.5" transform="rotate(-20 8 8)"/>${DOT(2.5, 11)}${DOT(4.7, 5)}${DOT(11, 3)}${DOT(13.6, 7)}${DOT(8, 12.5)}`, hint: 'Click five points: an ellipse, a parabola or a hyperbola goes through them.', make: (o) => shape(o, 'con5') },
  reg: { name: 'Regular polygon', n: 2, round: true, ask: SIDES, icon: `<path d="M8 2 13.2 5v6L8 14l-5.2-3V5z"/>${DOT(8, 8)}`, hint: 'Pull from its center to a corner. The number above says how many sides it has.', make({ g, n, at, ask, look }) {
    if (n[0] === n[1]) return
    g.shapes.push({ k: 'poly', n: corners(g, n[0], n[1], at, ask), f: true, ...look })
  } },
  square: { name: 'Square', n: 2, round: true, icon: '<path d="M3 3h10v10H3z"/>', hint: 'Pull along one side of it. The square stands to the left of the way you go.', make({ g, n, at, look }) {
    const [a, b] = n
    if (a === b) return
    const [p, q] = n.map(at)
    const turned = (i, x, o, y, u) => g.nodes.push([...G.imageAt('t', x, y, u).map(p6), '', 't', i, o, u]) - 1
    g.shapes.push({ k: 'poly', n: [a, b, turned(a, p, b, q, -90), turned(b, q, a, p, 90)], f: true, ...look })
  } },
  slant: { name: 'Parallelogram', n: 3, icon: '<path d="M5 3.5h9.5L11 12.5H1.5z"/>', hint: 'Click three corners: the fourth finds its place.', make({ g, n, at, look }) {
    if (new Set(n).size < 3) return
    const [a, b, d] = n.map(at)
    const mid = g.nodes.push([p6((a[0] + d[0]) / 2), p6((a[1] + d[1]) / 2), '', 'm', n[0], n[2]]) - 1
    const last = g.nodes.push([p6(a[0] + d[0] - b[0]), p6(a[1] + d[1] - b[1]), '', 'h', n[1], mid]) - 1
    g.shapes.push({ k: 'poly', n: [...n, last], f: true, ...look })
  } },
  fixang: { name: 'Angle of a size', n: 2, round: true, ask: SIZE, icon: '<path d="M14 13H2.5L10 3.5"/><path d="M8.5 13a6 6 0 0 0-2.3-4.7"/><circle cx="13" cy="4" r="1.3"/>', hint: 'Click a point on one side, then the corner. Its size is the number above.', make({ g, n, at, ask, look }) {
    if (n[0] === n[1]) return
    const [p, o] = n.map(at)
    const t = g.nodes.push([...G.imageAt('t', p, o, ask).map(p6), '', 't', n[0], n[1], ask]) - 1
    for (const w of [n[0], t]) if (!g.shapes.some((s) => G.isLine(s) && s.n.includes(w) && s.n.includes(n[1]))) g.shapes.push({ k: 'seg', n: [n[1], w], ...look })
    g.shapes.push({ k: 'angle', n: [n[0], n[1], t], m: true, ...(ask > 180 ? { o: true } : {}), ...look })
  } },
  turn: { name: 'Rotate', round: true, ask: TURN, icon: '<path d="M13 8a5 5 0 1 1-1.7-3.8M11.8 1.7v2.9H8.9"/><circle cx="8" cy="8" r="1.3" fill="currentColor"/>', hint: 'Click what to rotate, then the point it turns round.' },
  grow: { name: 'Enlarge', ask: TIMES, icon: `<path d="M5 8.5h3v3H5z"/><path d="M5 2.5h8.5V11"/>${THIN('M2 14.5 13.5 2.5')}`, hint: 'Click what to enlarge, then the point it grows from.' },
  norm: { name: 'Normal', round: true, icon: '<path d="M2 12.5c3-7 8-7 12-3.5"/><path d="M7.4 2l1.8 12M8.6 9.7l2-.3-.3-1.8"/>', hint: 'Click a graph or a curve: the line stands square to it there.' },
  sec: { name: 'Secant', n: 2, icon: `<path d="M2 13.5C3 4 9 2.5 14 5.5"/><path d="M1.5 11.5 14.5 3"/>${DOT(3, 10.5)}${DOT(12, 4.6)}`, hint: 'Pull from one point of a graph to another: the slope is the average rate of change between them.', make: ({ g, n, look }) => n[0] !== n[1] && g.shapes.push({ k: 'line', n, m: 'k', ...look }) },
}
const shape = ({ g, n, look }, k, more = {}) => new Set(n).size === n.length && g.shapes.push({ k, n, ...more, ...look })
// the smaller part of the circle is meant until the other one is chosen
const shorter = (o, more = {}) => {
  const [c, a, b] = o.n.map(o.at)
  const w = (Math.atan2(b[1] - c[1], b[0] - c[0]) - Math.atan2(a[1] - c[1], a[0] - c[0]) + 4 * Math.PI) % (2 * Math.PI)
  return shape(o, 'arc', { ...(w > Math.PI + 1e-9 ? { o: true } : {}), ...more })
}
const level = ({ g, n, at, look, step }, x, y) => {
  const p = at(n[0])
  const [dx, dy] = [x * step[0], y * step[1]]
  g.shapes.push({ k: 'line', n: [n[0], g.nodes.push([p6(p[0] + dx), p6(p[1] + dy), '', 's', n[0], dx, dy]) - 1], ...look })
}
const polar = (g, i, p, u, r) => g.nodes.push([p6(p[0] + r * Math.cos(u)), p6(p[1] + r * Math.sin(u)), '', 'w', i, G.p10(u), p6(r)]) - 1
// the corners of a regular polygon round the node o, the first of them the node a
const corners = (g, o, a, at, count) => Array.from({ length: count }, (_, k) => {
  const u = G.p10((360 * k) / count)
  return k ? g.nodes.push([...G.imageAt('t', at(a), at(o), u).map(p6), '', 't', a, o, u]) - 1 : a
})

// ---- the numbers of a drawn shape that can be typed
// how a polygon was made from its center: { o, a }, or null
function regular(geo, s) {
  const [a, ...rest] = s.n
  const o = geo.nodes[rest[0]]?.[5]
  return s.k === 'poly' && rest.every((i, k) => { const q = geo.nodes[i]; return q[3] === 't' && q[4] === a && q[5] === o && Math.abs(q[6] - (360 * (k + 1)) / s.n.length) < 0.01 }) ? { a, o } : null
}
// -> { label, value: the number it is held at or null while it is free, now: what it measures, min, max, whole }, or null
export function numberOf(geo, places, i, even = true) {
  const s = geo.shapes[i]
  if (!s || s.n.some((j) => !places[j])) return null
  const q = s.n.map((j) => geo.nodes[j])
  const image = q[0]
  if (['t', 'e'].includes(image?.[3]) && q.every((w) => w[3] === image[3] && w[5] === image[5] && w[6] === image[6]) && !s.n.includes(image[4])) return { ...(image[3] === 't' ? TURN : TIMES), value: image[6], now: image[6] }
  const own = regular(geo, s)
  if (own) return { ...SIDES, value: s.n.length, now: s.n.length }
  if (!even) return null
  // the end that would be held goes round the other one, so that one may not hang on it
  const loose = (k, on) => (!q[k][3] || (q[k][3] === 'w' && q[k][4] === s.n[on])) && !G.hangsOn(geo, s.n[on], s.n[k])
  if (['seg', 'vec', 'circle'].includes(s.k) && loose(1, 0)) return { ...(s.k === 'circle' ? RADIUS : LENGTH), value: q[1][3] === 'w' ? q[1][6] : null, now: G.measureOf(s, places) }
  if (s.k === 'angle' && (!q[2][3] || (q[2][3] === 't' && q[2][4] === s.n[0] && q[2][5] === s.n[1])) && ![0, 1].some((k) => G.hangsOn(geo, s.n[k], s.n[2]))) return { ...SIZE, value: q[2][3] ? G.measureOf(s, places) : null, now: G.measureOf(s, places) }
  return null
}
// the construction with that number, or with nothing held (v: null)
export function withNumber(geo, places, i, v) {
  const s = geo.shapes[i]
  const next = { nodes: [...geo.nodes], shapes: [...geo.shapes] }
  const last = s.n.at(-1)
  const q = next.nodes[last]
  const set = (k, ...by) => (next.nodes[k] = [places[k][0], places[k][1], next.nodes[k][2] || '', ...by])
  const own = regular(geo, s)
  if (own) {
    if (v == null) return null
    next.shapes[i] = { ...s, n: corners(next, own.o, own.a, (k) => places[k], Math.round(v)) }
    return G.without(next, () => false)
  }
  if (['t', 'e'].includes(next.nodes[s.n[0]][3]) && s.k !== 'angle') {
    if (v == null) return null
    for (const k of s.n) set(k, ...next.nodes[k].slice(3, 6), p6(v))
    return next
  }
  if (s.k === 'angle') {
    const [a, o] = s.n
    if (v == null) return (next.nodes[last] = [...places[last].map(p6), ...(q[2] ? [q[2]] : [])]), next
    // to the side where it stands now
    const [u, w] = [a, last].map((k) => [places[k][0] - places[o][0], places[k][1] - places[o][1]])
    const way = q[3] === 't' ? Math.sign(q[6]) * (Math.abs(q[6]) > 180 === Boolean(s.o) ? 1 : -1) : (u[0] * w[1] - u[1] * w[0] < 0 ? -1 : 1) * (s.o ? -1 : 1)
    set(last, 't', a, o, p6((way || 1) * v))
    const { o: _, ...rest } = s
    next.shapes[i] = v > 180 ? { ...rest, o: true } : rest
    return next
  }
  if (v == null) return (next.nodes[last] = [...places[last].map(p6), ...(q[2] ? [q[2]] : [])]), next
  const [a, b] = [places[s.n[0]], places[last]]
  set(last, 'w', s.n[0], q[3] === 'w' ? q[5] : G.p10(Math.atan2(b[1] - a[1], b[0] - a[0])), p6(v))
  return next
}

// ---- where two things meet. A thing is { s: a shape's number } or { id: a curve }; curve(id) -> its function
// span: [from, to], what is seen of the horizontal axis -> places that stay where the two meet: [[x, y, '', kind, …], …]
export function meetings(geo, places, [f, g], curve, span) {
  if (f.id == null && g.id == null) return G.meet(G.formAt(geo.shapes[f.s], places), G.formAt(geo.shapes[g.s], places)).flatMap((p, k) => (p ? [[...p.map(p6), '', 'x', f.s, g.s, k]] : []))
  if (f.id == null) [f, g] = [g, f]
  const [a, b] = [curve(f.id), g.id != null ? curve(g.id) : G.formAt(geo.shapes[g.s], places)]
  if (!a || !b) return []
  const wide = p6(span[1] - span[0])
  return Q.crossings(a, b, span[0], span[1], 480).slice(0, 12).map((p) => [...p.map(p6), '', 'i', f.id, g.id ?? g.s, wide])
}
