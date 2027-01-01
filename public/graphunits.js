// Another unit of the same kind on an axis (m, then cm): what stands on the graph keeps its size, so its numbers change.
// A formula without units is numbers only and stays as it is written. No DOM.

import { axisUnit, sameDim } from './unitsize.js'

const p6 = (v) => Number(Number(v).toPrecision(6)) + 0
const cold = (u) => String(u).includes('°C')

// how a number in one unit reads in the other: [times, plus], or null when they are not two units of one kind
export function between(from, to) {
  const [a, b] = [axisUnit(from), axisUnit(to)]
  if (!a || !b || !sameDim(a.dim, b.dim)) return null
  const plus = cold(from) === cold(to) || !a.dim[4] ? 0 : cold(from) ? 273.15 : -273.15
  return a.size === b.size && !plus ? null : [Number((a.size / b.size).toPrecision(12)), plus]
}
export const backwards = ([times, plus]) => [1 / times, -plus / times]

// g: the state of the builder (public/graphui.js); axis: x or y; united(id): has that function units? -> what changes in g
export function converted(g, axis, [times, plus], united) {
  const i = axis === 'x' ? 0 : 1
  const go = (v) => (v == null ? v : p6(v * times + plus))
  const place = (q) => q.map((v, k) => (k === i ? go(v) : v))
  const a = { ...g.axes, [axis + 'min']: go(g.axes[axis + 'min']), [axis + 'max']: go(g.axes[axis + 'max']) }
  // squares of 0,0166 h help nobody
  const step = a['s' + axis]
  if (step && Number.isInteger(Math.round(Math.log10(times) * 1e9) / 1e9)) a['s' + axis] = p6(step * times)
  else delete a['s' + axis]
  const mine = (id) => id === 'pts' || united(id)
  delete a['k' + axis]
  const ends = (q) => (i ? q : { ...q, from: go(q.from), to: go(q.to) })
  // the numbers of a line that were chosen: slope and place; those of another curve can't all be said in the new unit
  const fix = g.fix && (g.fix.every((v) => !v) ? g.fix : g.through === 'line' && !plus ? g.fix.map((v, k) => (v == null ? v : p6(i ? v * times : k ? v : v / times))) : null)
  return {
    axes: a,
    pts: g.pts.map((p) => (p[i] == null ? p : Object.assign([...p], { [i]: go(p[i]), [3 + i]: '' }))),
    curves: g.curves.map((c) => (united(c.id) ? ends(c) : c)),
    cut: ends(g.cut),
    fix,
    pin: Array.isArray(g.pin) ? place(g.pin) : g.pin === 'o' && plus ? null : g.pin,
    eqAt: g.eqAt && place(g.eqAt),
    area: g.area && mine(g.area.id) ? ends(g.area) : g.area,
    tan: g.tan && !i && mine(g.tan.id) ? { ...g.tan, x: go(g.tan.x) } : g.tan,
    pics: g.pics.map((q) => ({ ...q, [axis]: go(q[axis]), [i ? 'h' : 'w']: p6(q[i ? 'h' : 'w'] * times) })),
    geo: g.geo && {
      nodes: g.geo.nodes.map((q) => Object.assign([...q], { [i]: go(q[i]) })),
      shapes: g.geo.shapes.map(({ w, ...s }) => (s.p ? { ...s, p: s.p.map((v, k) => (k % 2 === i ? go(v) : v)) } : s)),
    },
  }
}
