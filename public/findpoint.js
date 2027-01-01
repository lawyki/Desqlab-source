// "Find a point" in the Iterations tab (iterui.js): what is typed or pasted, read digit by digit into the long whole
// numbers of deep.js. A plain number keeps about 16 digits, too few far in.
//
//   readPoint(text, exact) -> [x, y] in units of 2^-POS. Takes −0,75 + 0,1i, −0.75 + 0.1i, two numbers beside each other
//                      (also with Re and Im before them), and any number the formula fields know, like e^{2\pi i/3}/4
//                      exact: another reader for those, which gives long numbers (exact.js)
//   readZoom(text)  -> how many times closer (1000, 1e30, 10^30), or null when nothing is written
// Both throw a FormulaError that says what is wrong.

import { FormulaError } from './cplx.js'
import { readNumber } from './iterate.js'
import { POS, toFix } from './deep.js'

const HOW = 'Write a point, for example $−0,75 + 0,1i$.'
export const FAR = 50 // no picture is wider than this
const N = '(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?'
const PLACES = 400 // digits after the point that can matter

// decimal digits to a long number, without a plain number in between
export function longOf(text) {
  const m = /^([+-]?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/.exec(text.replace(/\s/g, ''))
  if (!m || !(m[2] + m[3])) throw new RangeError('not a number')
  const e = Number(m[4] || 0)
  const whole = m[2].replace(/^0+/, '')
  if (whole.length + e > 20 && /[1-9]/.test(m[2] + m[3])) throw new RangeError('too large')
  const frac = m[3].slice(0, Math.max(0, PLACES + Math.max(0, e)))
  const shift = e - frac.length
  let v = shift < -4 * PLACES ? 0n : BigInt(whole + frac || '0') << BigInt(POS)
  v = shift >= 0 ? v * 10n ** BigInt(Math.min(shift, 2 * PLACES)) : v / 10n ** BigInt(Math.min(-shift, 4 * PLACES))
  return m[1] === '-' ? -v : v
}

const clean = (text) =>
  String(text ?? '')
    .replace(/[−–—]/g, '-')
    .replace(/[\s\u00a0\u2009\u202f]+/g, ' ')
    .replace(/\s*(?:[×·*]|\\cdot|\\times)\s*10\s*\^\s*\{?\s*([+-]?\d+)\s*\}?/g, 'e$1')
    .trim()

const one = (s) => (s === '' || s === '+' || s === '-' ? s + '1' : s) // i is 1i
const SHAPES = [
  [new RegExp(`^([+-]? ?${N}) ?([+-]) ?(${N})? ?\\*? ?i$`), (m) => [m[1], m[2] + one(m[3] || '')]],
  [new RegExp(`^([+-]? ?${N}) ?([+-]) ?i ?\\*? ?(${N})$`), (m) => [m[1], m[2] + m[3]]],
  [new RegExp(`^([+-]? ?(?:${N})?) ?\\*? ?i ?([+-] ?${N})$`), (m) => [m[2], one(m[1].trim())]],
  [new RegExp(`^([+-]? ?(?:${N})?) ?\\*? ?i$`), (m) => ['0', one(m[1].trim())]],
  [new RegExp(`^([+-]? ?${N})$`), (m) => [m[1], '0']],
  [new RegExp(`^([+-]? ?${N})[ ;]+([+-]? ?${N}) ?\\*? ?i?$`), (m) => [m[1], m[2]]],
]

export function readPoint(text, exact = null) {
  const src = clean(text)
  if (!src) throw new FormulaError(HOW, 0)
  let s = src
    .toLowerCase()
    .replace(/\\(?:mathrm|operatorname) ?\{ ?(i|re|im) ?\}/g, '$1')
    .replace(/\b(?:real|re|imaginary|imag|im|x|y|c|z(?:_?\{?0\}?)?) ?(?:\( ?[cz] ?\))? ?[:=]/g, ' ')
    .replace(/j/g, 'i')
    .replace(/, /g, ' ; ')
    .replace(/ +/g, ' ')
    .trim()
  if (/^\([^()]*\)$/.test(s)) s = s.slice(1, -1).trim()
  let at = null
  // a comma is a decimal comma, unless that makes no sense: then it stands between the two parts
  for (const t of [s.replace(/,/g, '.'), s.replace(/,/g, ' ')]) {
    for (const [shape, parts] of SHAPES) {
      const m = shape.exec(t)
      if (!m) continue
      try {
        at = parts(m).map(longOf)
      } catch (e) {
        throw tooFar()
      }
      break
    }
    if (at) break
  }
  // (numbers with only a space between them would be multiplied)
  if (!at && /[\d.] [\d.]/.test(s.replace(/,/g, '.'))) throw new FormulaError(HOW, 0)
  if (!at && exact) {
    try {
      at = exact(src)
    } catch (e) {
      if (!(e instanceof FormulaError)) throw e
    }
  }
  at ||= other(src).map((v) => {
    if (Math.abs(v) > FAR) throw tooFar()
    return toFix(v)
  })
  const edge = BigInt(FAR) << BigInt(POS)
  if (at.some((v) => v > edge || v < -edge)) throw tooFar()
  return at
}
// what else the formula fields can work out, with the digits of a plain number (their messages are about functions of z)
function other(src) {
  try {
    return readNumber(src)
  } catch (e) {
    throw e instanceof FormulaError ? new FormulaError(HOW, 0) : e
  }
}
const tooFar = () => new FormulaError('That point is too far away: nothing is drawn there.', 0)

const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹'
export function readZoom(text) {
  const s = clean(text)
    .toLowerCase()
    .replace(/10([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/, (m, up) => `10^${[...up].map((c) => RAISED.indexOf(c)).join('')}`)
    .replace(/\\times|[ ×x*]/g, '')
    .replace(/^10\^\{?(\d+)\}?$/, '1e$1')
    .replace(',', '.')
  if (!s) return null
  const v = new RegExp(`^${N}$`).test(s) ? Number(s) : 0
  if (!(v > 0)) throw new FormulaError('Write the zoom as a number, for example $1000$ or $10^{12}$.', 0)
  return Math.min(v, 1e300)
}
