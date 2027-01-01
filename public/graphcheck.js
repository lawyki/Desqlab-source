// "Check a solution" of the graph builder in maths (public/graphui.js): puts the student's own number into both sides of
// an equation and says whether they are equal. It never looks for a solution. No DOM.

import * as R from './realfn.js'

const near = (a, b, e) => Math.abs(a - b) <= e * Math.max(Math.abs(a), Math.abs(b), 1e-9)
// eq: "x^2 - 3x = 4", also with the functions of the graph, "f(x) = 0" (given: [{ name, at }]); at: "3", "sqrt(2)"
// -> null while something is missing, { error } or { x, left, right, same: 'yes' | 'nearly' | 'no' }
export function check(eq, at, { x = 'x', y = 'y', values = {}, given = [], own = null } = {}) {
  const sides = String(eq || '').split('=').map((s) => s.trim())
  if (!String(eq || '').trim() || !String(at || '').trim()) return null
  if (sides.length !== 2 || !sides.every(Boolean)) return { error: 'Write an equation, for example x^2 = 4.' }
  try {
    const own = R.read(String(at).replace(/^\s*[A-Za-zα-ω]\s*=/, ''), x, y, {})
    const v = own.at(0)
    if (!Number.isFinite(v) || own.at(1) !== v) return { error: 'Your solution has to be a number.' }
    const [left, right] = sides.map((s) => {
      const f = /^([A-Za-z])\s*(?:\(\s*([A-Za-zα-ω])\s*\))?$/.exec(s)
      const known = f && (f[2] === x || (!f[2] && f[1] === y)) && given.find((g) => g.name === f[1])
      return (known || R.read(s, x, y, values, own)).at(v)
    })
    if (![left, right].every(Number.isFinite)) return { error: 'One side has no value there.' }
    const small = Math.abs(left - right) <= 1e-11 // 0 with what is left of rounding
    return { x: v, left, right, same: small || near(left, right, 1e-9) ? 'yes' : near(left, right, 5e-3) ? 'nearly' : 'no' }
  } catch (e) {
    if (e instanceof R.RealError) return { error: e.message }
    throw e
  }
}

// a graph with an area or a tangent from the whole builder: these give an integral or a derivative
export const measured = (fig) => (fig?.items || []).some((it) => ['area', 'tangent'].includes(it.t) || (it.t === 'geo' && (it.shapes || []).some((s) => s.k === 'area')))
