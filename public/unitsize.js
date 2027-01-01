// How big a unit is: what the graph builder counts with when a function of physics has units in it, and how it reads
// the unit on an axis. The units and the constants are those of checker/units.py (test/unitsize.test.mjs compares
// them); public/units.js says which letters of a line they are. No DOM.

import { QUANTITIES, unitOf as powersOf } from './quantities.js'

// name: [how many of the SI's, the powers of kg, m, s, A, K, mol]
const BASE = {
  g: [1e-3, 1], t: [1e3, 1], m: [1, 0, 1], s: [1, 0, 0, 1], min: [60, 0, 0, 1], h: [3600, 0, 0, 1], A: [1, 0, 0, 0, 1], K: [1, 0, 0, 0, 0, 1], mol: [1, 0, 0, 0, 0, 0, 1],
  Hz: [1, 0, 0, -1], N: [1, 1, 1, -2], J: [1, 1, 2, -2], W: [1, 1, 2, -3], Pa: [1, 1, -1, -2], Wh: [3600, 1, 2, -2], eV: [1.602176634e-19, 1, 2, -2], cal: [4.184, 1, 2, -2], bar: [1e5, 1, -1, -2], atm: [101325, 1, -1, -2],
  C: [1, 0, 0, 1, 1], V: [1, 1, 2, -3, -1], Ω: [1, 1, 2, -3, -2], F: [1, -1, -2, 4, 2], T: [1, 1, 0, -2, -1], Wb: [1, 1, 2, -2, -1], H: [1, 1, 2, -2, -2], l: [1e-3, 0, 3], L: [1e-3, 0, 3],
  Bq: [1, 0, 0, -1], Gy: [1, 0, 2, -2], Sv: [1, 0, 2, -2], Mkm: [1e9, 0, 1], Gkm: [1e12, 0, 1], Coul: [1, 0, 0, 1, 1], sec: [1, 0, 0, 1], rad: [1], ly: [9460730472580800, 0, 1], mmHg: [133.322387415, 1, -1, -2], rpm: [1 / 60, 0, 0, -1], '°C': [1, 0, 0, 0, 0, 1],
}
const PREFIX = { p: 1e-12, n: 1e-9, µ: 1e-6, m: 1e-3, c: 1e-2, d: 1e-1, h: 1e2, k: 1e3, M: 1e6, G: 1e9, T: 1e12 }
const FIXED = {
  g: [9.81, 0, 1, -2], GC: [6.6743e-11, -1, 3, -2], c: [299792458, 0, 1, -1], N_A: [6.02214076e23, 0, 0, 0, 0, 0, -1], k_B: [1.380649e-23, 1, 2, -2, 0, -1], m_e: [9.1093837e-31, 1], m_p: [1.67262192e-27, 1],
  m_n: [1.6749275e-27, 1], m_u: [1.66053907e-27, 1], h_P: [6.62607015e-34, 1, 2, -1], q_e: [1.602176634e-19, 0, 0, 1, 1], R_m: [8.314462618, 1, 2, -2, 0, -1, -1],
  '\\sigma_B': [5.670374419e-8, 1, 0, -3, 0, -4], '\\varepsilon_0': [8.8541878e-12, -1, -3, 4, 2], '\\mu_0': [1.25663706e-6, 1, 1, -2, -2],
}
// only on an axis: nobody writes them in a formula here
const AXIS = { d: [86400, 0, 0, 1], a: [31557600, 0, 0, 1], '°': [1], '%': [1], dB: [1], 1: [1] }
const of = (row) => ({ size: row[0], dim: Array.from({ length: 6 }, (_, i) => row[i + 1] || 0) })
export const NONE = [0, 0, 0, 0, 0, 0]
export const sameDim = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9)
export const constantSize = (name) => (FIXED[name] ? of(FIXED[name]) : null)
export function unitSize(name) {
  const w = name.replace('μ', 'µ').replace('Ω', 'Ω')
  if (Object.hasOwn(BASE, w)) return of(BASE[w])
  const [p, rest] = [PREFIX[w[0]], BASE[w.slice(1)]]
  if (!p || !rest) return null
  const u = of(rest)
  return { size: Number((u.size * p).toPrecision(12)), dim: u.dim }
}

const UP = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁻': '-' }
function wordSize(w) {
  const u = Object.hasOwn(AXIS, w) ? of(AXIS[w]) : unitSize(w)
  if (u) return u
  for (let n = w.length - 1; n > 0; n--) {
    const [a, b] = [unitSize(w.slice(0, n)), wordSize(w.slice(n))]
    if (a && b) return { size: a.size * b.size, dim: a.dim.map((v, i) => v + b.dim[i]) }
  }
  return null
}
// the unit of an axis, "km/h", "m/s²", "J/(kg·K)", as { size, dim }; null when there is none or Desq doesn't know it
export function axisUnit(text) {
  const s = String(text || '').trim().replace(/[⁰¹²³⁴⁻]+/g, (m) => '^' + [...m].map((c) => UP[c]).join('')).replace(/ohm/gi, 'Ω')
  if (!s || !powersOf(text)) return null
  const out = { size: 1, dim: [...NONE] }
  for (const [k, part] of s.split('/').entries()) {
    for (const w of part.replace(/[()]/g, ' ').split(/[·*⋅\s]+/).filter(Boolean)) {
      const [, name, power = '1'] = /^([^\d^]+|1)\^?(-?\d+)?$/.exec(w) || []
      const u = name && wordSize(name)
      if (!u) return null
      const by = Number(power) * (k ? -1 : 1)
      out.size *= u.size ** by
      out.dim = out.dim.map((v, i) => v + by * u.dim[i])
    }
  }
  return out
}
// the unit an empty axis gets for these powers: one of those that were typed, else the usual one of the SI
const RAISED = { 2: '²', 3: '³', 4: '⁴' }
export function unitFor(dim, typed = []) {
  if (sameDim(dim, NONE)) return ''
  const own = typed.find((n) => sameDim(unitSize(n)?.dim || NONE, dim))
  if (own) return own
  // a force over time is an impulse: N·s, as long as nobody wrote a mass
  if (typed.includes('N') && !typed.includes('kg') && sameDim(axisUnit('N·s').dim, dim)) return 'N·s'
  for (const q of QUANTITIES) {
    const u = q.units.find((x) => axisUnit(x)?.size === 1 && x !== '°C')
    if (u && sameDim(axisUnit(u).dim, dim)) return u
  }
  if (!dim.every(Number.isInteger)) return ''
  const side = (by) => ['kg', 'm', 's', 'A', 'K', 'mol'].flatMap((n, i) => (dim[i] * by > 0 ? [n + (RAISED[dim[i] * by] || (dim[i] * by > 1 ? `^${dim[i] * by}` : ''))] : []))
  const [up, down] = [side(1), side(-1)]
  return `${up.join('·') || '1'}${down.length ? `/${down.length > 1 ? `(${down.join('·')})` : down[0]}` : ''}`
}
// the letter an empty axis gets for these powers, when the function has no name: s for metres
export const letterFor = (dim) => QUANTITIES.find((q) => q.units.length && sameDim(axisUnit(q.units[0])?.dim || NONE, dim))?.letters[0] || ''
