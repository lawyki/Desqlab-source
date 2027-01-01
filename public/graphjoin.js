// Functions that are drawn each on its own interval become one function in pieces: x(t) := { 1,8 m − ½gt² for 0 ≤ t < 0,6058 s, … }.
// Text and numbers, no DOM.
import { bodyIn, saysWhere, unitTex } from './realfn.js'

const p8 = (v) => Number(v.toPrecision(8)) + 0
// Where one ends and the next begins at the same place to the eye, the border is where the two really meet
function border(p, q, wide) {
  const b = (p.to + q.from) / 2
  const d = Math.max(Math.abs(p.to - q.from), wide * 1e-3)
  const h = (x) => p.at(x) - q.at(x)
  let [l, r] = [b - d, b + d]
  const [hl, hr] = [h(l), h(r)]
  if (!(hl * hr < 0)) return p.to
  for (let i = 0; i < 60; i++) {
    const m = (l + r) / 2
    if (h(m) * hl > 0) l = m
    else r = m
  }
  return (l + r) / 2
}
const lo = (c) => c.from ?? -Infinity
const hi = (c) => c.to ?? Infinity
// list: { f, from, to, at, units: has it any }. Can they be one function: two or more with ends of their own, one after the other?
export function canJoin(list) {
  if (list.length < 2 || list.some((c) => (c.from == null && c.to == null) || !(hi(c) > lo(c)) || c.units !== list[0].units || /\\begin/.test(c.f) || saysWhere(c.f))) return false
  const all = [...list].sort((a, b) => lo(a) - lo(b))
  const wide = Math.max(...all.flatMap((c) => [c.from, c.to]).filter(Number.isFinite)) - Math.min(...all.flatMap((c) => [c.from, c.to]).filter(Number.isFinite))
  return all.slice(1).every((c, k) => lo(c) >= hi(all[k]) - wide * 1e-3)
}
// -> the formula as LaTeX. x, y: the letters of the axes, xu: the unit of x, exact: may the border go to where they meet?
export function joined(list, { name, x, y, xu, exact = true }) {
  const all = [...list].sort((a, b) => lo(a) - lo(b))
  const ends = all.flatMap((c) => [c.from, c.to]).filter(Number.isFinite)
  const wide = Math.max(...ends) - Math.min(...ends)
  const bodies = all.map((c) => bodyIn(c.f, x, y))
  const comma = bodies.some((b) => /\d,\d/.test(b)) && !bodies.some((b) => /\d\.\d/.test(b))
  const said = (v) => (v ? String(p8(v)).replace(/e\+?(-?\d+)$/, '\\cdot10^{$1}').replace('.', comma ? ',' : '.') + (all[0].units && xu ? unitTex(xu) : '') : '0')
  const meets = all.map((c, k) => k > 0 && Math.abs(lo(c) - hi(all[k - 1])) <= wide * 1e-3)
  const at = all.map((c, k) => (meets[k] ? (exact ? border(all[k - 1], c, wide) : c.from) : c.from))
  const rows = all.map((c, k) => {
    const on = meets[k + 1]
    const end = on ? at[k + 1] : c.to
    const holds = c.from == null ? `${x}${on ? '<' : '\\le '}${said(end)}` : end == null ? `${x}\\ge ${said(at[k])}` : `${said(at[k])}\\le ${x}${on ? '<' : '\\le '}${said(end)}`
    return `${bodies[k]}&${holds}`
  })
  return `${name}\\left(${x}\\right):=\\begin{cases}${rows.join('\\\\')}\\end{cases}`
}
