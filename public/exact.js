// Numbers worked out to about 330 digits, for Advanced precision in the Iterations tab (iterui.js): √2 or π/4 as
// themselves, and the fractions that come closest. A place is a pair of BigInts in units of 2^-POS (deep.js). No DOM.
//
//   exactly(src)         -> { tree, at: [x, y] } from a formula without z, or throws a C.FormulaError in words
//   onHeart(tree)        -> the place on the edge of the heart of the Mandelbrot set at that part of a full turn
//   fractions(v, most)   -> { list: [{ p, q, off }], whole }: the closest fractions, each closer than every fraction
//                           with a smaller number below the line. off: how far it is, whole: the last one is v itself
//   digits(v, places)    -> the number written out with so many decimals

import * as C from './cplx.js'
import { POS, longStep, refit, fromFix, Gone } from './deep.js'

const BITS = POS + 128 // what a few steps of arithmetic lose is well under these
const ONE = 1n << BigInt(POS)
const NONE = [0n, 0n]

function work(tree) {
  let v
  try {
    v = longStep(tree, BITS)(NONE, NONE)
  } catch (e) {
    if (e instanceof Gone) throw new C.FormulaError('This number is not finite.', 0)
    throw new C.FormulaError('This can be worked out to 16 digits only. Use roots, powers, $\\pi$, $e$, $i$ and functions such as $\\sin$ or $\\ln$.', 0)
  }
  // (nobody's picture goes further out, and the numbers would only get long)
  if (v.some((x) => Math.abs(fromFix(x, BITS)) > 1e6)) throw new C.FormulaError('This number is too large for the picture.', 0)
  // to the nearest: a whole number stays one
  const half = 1n << BigInt(BITS - POS - 1)
  return v.map((x) => refit(x + half, BITS, POS))
}
export function exactly(src) {
  const tree = C.parse(src)
  if (C.usesZ(tree)) throw new C.FormulaError('This should be a number, without $z$.', 0)
  return { tree, at: work(tree) }
}

// The edge of the heart of z² + c, where a step turns z by a part t of a full turn: c = e^(2πit)/2 − e^(4πit)/4. At
// t = p/q a disc grows out of it in which z goes round q values; at an irrational t there is none.
const n = (v) => ({ t: 'num', v, raw: String(v) })
const two = (t, a, b) => ({ t, a, b })
const turned = (t, k) => two('pow', { t: 'const', name: 'e' }, two('mul', two('mul', n(k), { t: 'const', name: 'pi' }), two('mul', { t: 'i' }, t)))
export const onHeart = (tree) => work(two('sub', two('div', turned(tree, 2), n(2)), two('div', turned(tree, 4), n(4))))

// The number as a whole part and one over the rest, again and again: a0 + 1/(a1 + 1/(a2 + …)), cut off after each
export function fractions(v, most = 24) {
  const list = []
  let [p, p0, q, q0] = [1n, 0n, 0n, 1n]
  let a = v
  let b = ONE // what is left of the number is a / b
  while (list.length < most) {
    let k = a / b
    if (a < 0n && k * b !== a) k--
    ;[p, p0, q, q0] = [k * p + p0, p, k * q + q0, q]
    // so long that the digits of the number would no longer tell
    if (q * q > ONE >> 80n) break
    const off = v * q - p * ONE
    const far = off < 0n ? -off : off
    // (1/3 can't be written in halves of halves: its last digit is off)
    const whole = far <= q << 8n
    list.push({ p, q, off: whole ? 0 : fromFix(far) / Number(q) })
    if (whole) return { list, whole }
    ;[a, b] = [b, a - k * b]
  }
  return { list, whole: false }
}

export function digits(v, places) {
  const ten = 10n ** BigInt(places)
  const far = v < 0n ? -v : v
  const s = ((far * ten + (ONE >> 1n)) >> BigInt(POS)).toString().padStart(places + 1, '0')
  const text = places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s
  return (v < 0n && /[1-9]/.test(s) ? '-' : '') + text
}
