// The two axes of a graph change places, with everything that is on it: what stood along x stands along y. A point
// (t, v) becomes (v, t), a function is the same curve seen the other way round, a fit is made anew of the points, and
// what was drawn is mirrored with its holds. No DOM. (Writing another quantity on an axis swaps nothing: that is the
// student's to do and to notice.)

import * as R from './realfn.js'
import { swappedGeo } from './graphgeo.js'

const p6 = (v) => Number(Number(v).toPrecision(6)) + 0
const PAIRS = [['xl', 'yl'], ['xu', 'yu'], ['xmin', 'ymin'], ['xmax', 'ymax'], ['sx', 'sy'], ['kx', 'ky']]
const OTHER = Object.fromEntries(PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]))
export const otherEnd = (k) => OTHER[k] || k

export function swappedAxes(a) {
  const out = { ...a }
  for (const [x, y] of PAIRS) {
    for (const [to, from] of [[x, y], [y, x]]) {
      if (a[from] === undefined) delete out[to]
      else out[to] = a[from]
    }
  }
  if (a.set) out.set = a.set.map(otherEnd)
  // (a table that the graph follows is read the other way round from now on)
  if (a.sw) delete out.sw
  else out.sw = true
  return out
}
// a stretch along x on a straight line, as the stretch along y that belongs to it
const along = (at, from, to) => {
  const ends = [from, to].map((x) => (x == null ? null : p6(at(x))))
  const down = at(1) < at(0)
  return { from: down ? ends[1] : ends[0], to: down ? ends[0] : ends[1] }
}

// g: the state of the builder (public/graphui.js), its axes as they are seen; through: the function of what goes
// through the points, or null; values: the letters' numbers. -> { g, lost: what could not come along }
export function swapped(g, { through = null, values = {}, set = [] } = {}) {
  const [a, b] = [g.axes, swappedAxes(g.axes)]
  const lost = new Set()
  const read = (f, q) => {
    try {
      return R.read(f, R.varOf(q.xl), q.yl, values, R.ownOf({ ...q, d: set }))
    } catch {
      return null
    }
  }
  const now = new Map() // the curves that are functions of the new x
  const curves = g.curves.map((c) => {
    const f = R.swapped(c.f, a.xl, a.yl)
    const [was, is] = [read(c.f, a), read(f, b)]
    const lies = Boolean(was && is && was.vertical == null && is.vertical == null)
    now.set(c.id, { was, is, lies })
    // its ends are on its own letter, and go along with it; a straight line reads them on x in both
    return { ...c, f, ...(lies ? along(was.at, c.from, c.to) : {}) }
  })
  const line = g.through === 'line' && through
  const steep = line && through(1) !== through(0)
  if (g.area) lost.add('area')
  let tan = null
  if (g.tan) {
    const q = g.tan.id === 'pts' ? { lies: through, was: { at: through } } : now.get(g.tan.id)
    if (q?.lies) tan = { id: g.tan.id, x: p6(q.was.at(g.tan.x)) }
    if (!tan || !Number.isFinite(tan.x)) (tan = null), lost.add('tangent')
  }
  let cut = { from: null, to: null }
  if (g.cut.from != null || g.cut.to != null) {
    if (steep) cut = along(through, g.cut.from, g.cut.to)
    else lost.add('ends')
  }
  // (y = ax is one again the other way round; any other chosen number belongs to the old equation)
  const fix = g.fix && g.through === 'line' && g.fix[0] == null && g.fix[1] === 0 ? g.fix : null
  if (g.fix && !fix) lost.add('terms')
  const span = (q, axis) => q[axis + 'max'] - q[axis + 'min']
  const held = (id) => now.get(id)?.lies
  return {
    lost: [...lost],
    g: {
      ...g,
      axes: b,
      curves,
      pts: g.pts.map(([x, y, name, tx, ty, on, out, pin]) => [y, x, name, ty, tx, held(on) ? on : null, out, pin]),
      pin: Array.isArray(g.pin) ? [g.pin[1], g.pin[0]] : g.pin,
      fix,
      eqAt: g.eqAt ? [g.eqAt[1], g.eqAt[0]] : null,
      cut,
      area: null,
      tan,
      // a picture is a sheet of paper under the graph: it stays where it is seen
      pics: g.pics.map((q) => ({ ...q, x: p6(b.xmin + ((q.x - a.xmin) / span(a, 'x')) * span(b, 'x')), y: p6(b.ymin + ((q.y - a.ymin) / span(a, 'y')) * span(b, 'y')), w: p6((q.w / span(a, 'x')) * span(b, 'x')), h: p6((q.h / span(a, 'y')) * span(b, 'y')) })),
      geo: g.geo && swappedGeo(g.geo, held, [span(a, 'x'), span(b, 'x')]),
    },
  }
}
