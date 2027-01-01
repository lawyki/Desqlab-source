// Pictures of what is drawn on a graph: mirrored in a line, an axis or a point, or moved by a vector. No DOM. Each corner of
// the new shape hangs on its own corner of the old one (kinds r, h and v in public/graphgeo.js), so it follows.
import * as G from './graphgeo.js'

const p6 = (v) => Number(Number(v).toPrecision(6)) + 0
export const X_AXIS = -1
export const Y_AXIS = -2
const LEFT_OUT = ['area', 'text', 'steps', 'guides', 'span', 'band', 'note'] // these say something about their own place
export const canImage = (s) => Boolean(s) && !LEFT_OUT.includes(s.k)

// how: { r: a line's number or an axis } | { h: a node's number } | { v: a vector's number }. of: { s: numbers of shapes } or
// { n: one node } or { t | e: a node's number, u: how many degrees, or how many times }. -> { geo, added: the numbers of the new shapes }
export function imaged(geo, places, of, how) {
  const [kind, by] = Object.entries(how)[0]
  const about = ['h', 't', 'e'].includes(kind) // a place, not a line
  const out = { nodes: [...geo.nodes], shapes: [...geo.shapes] }
  const made = new Map()
  const node = (i) => {
    if (!made.has(i)) {
      const [x, y] = G.imageAt(kind, places[i], about ? places[by] : by < 0 ? by : G.formAt(geo.shapes[by], places), how.u) || places[i]
      const name = out.nodes[i][2]
      const prime = name && name.length < 11 && !out.nodes.some((q) => q[2] === name + "'") ? name + "'" : ''
      made.set(i, out.nodes.push([p6(x), p6(y), prime, kind, i, by, ...(how.u == null ? [] : [how.u])]) - 1)
    }
    return made.get(i)
  }
  // the other corner of a rectangle: the x of one, the y of the other
  const corner = (a, b) => out.nodes.push([places[a][0], places[b][1], '', 'q', a, b]) - 1
  const line = (kind === 'r' && by >= 0) || kind === 't'
  const added = []
  const shapes = of.n != null ? [{ k: 'dot', n: [of.n] }] : [...of.s].map((i) => geo.shapes[i]).filter(canImage)
  for (const s of shapes) {
    if (s.n.some((i) => !places[i])) continue
    const { m, l, q, ...look } = s
    let to
    if (s.k === 'pen') {
      const form = about ? places[by] : by < 0 ? by : G.formAt(geo.shapes[by], places)
      const p = s.p.flatMap((v, k) => (k % 2 ? [] : (G.imageAt(kind, [v, s.p[k + 1]], form, how.u) || [v, s.p[k + 1]]).map(p6)))
      to = { ...look, p }
    } else if (s.k === 'rect' && line) {
      // turned, it is no longer square to the axes
      const [a, b] = s.n
      const four = [a, corner(b, a), b, corner(a, b)]
      four.forEach((i) => (places[i] ||= [out.nodes[i][0], out.nodes[i][1]]))
      to = { ...look, k: 'poly', n: four.map(node) }
    } else to = kind === 'r' ? G.overturned({ ...look, n: s.n.map(node) }) : { ...look, n: s.n.map(node) }
    added.push(out.shapes.push(to) - 1)
  }
  return { geo: out, added }
}

// the tangents of a circle: at one of its points, or both from a point outside. at: a node's number. -> { geo, added }
export function tangents(geo, places, circle, at, on, wide = 1) {
  const out = { nodes: [...geo.nodes], shapes: [...geo.shapes] }
  // at one of its places it goes the way the curve goes there
  if (on) {
    if (geo.shapes[circle].k === 'circle') return { geo: out, added: [out.shapes.push({ k: 'perp', n: [at, geo.shapes[circle].n[0], at] }) - 1] }
    const step = out.nodes.push([...places[at].map(p6), '', 'j', at, circle, wide]) - 1
    return { geo: out, added: [out.shapes.push({ k: 'line', n: [at, step] }) - 1] }
  }
  const form = G.formAt(geo.shapes[circle], places)
  const added = [0, 1].flatMap((which) => {
    const p = G.touchOf(places[at], form, which)
    if (!p) return []
    const t = out.nodes.push([p6(p[0]), p6(p[1]), '', 'g', at, circle, which]) - 1
    return [out.shapes.push({ k: 'line', n: [at, t] }) - 1]
  })
  return { geo: out, added }
}
