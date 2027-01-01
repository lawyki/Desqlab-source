// A function in pieces, \begin{cases}x^2&0\le x<2\\4&x\ge 2\end{cases}, cut into its rows and conditions, and where its
// graph ends and jumps. Text and numbers only: public/realfn.js reads the formulas in it (checker/pieces.py is the same
// for the calculator).

const OPEN = /\\begin\s*\{d?cases\}/g
const CLOSE = /\\end\s*\{d?cases\}/g
const SIGN = /\\(?:leqslant|geqslant|leq|geq|neq|le|ge|ne|lt|gt)(?![A-Za-z])|[<>=≤≥≠]/g
const KIND = { leqslant: '<=', leq: '<=', le: '<=', '≤': '<=', geqslant: '>=', geq: '>=', ge: '>=', '≥': '>=', neq: '!=', ne: '!=', '≠': '!=', lt: '<', gt: '>' }
const WORD = (w) => new RegExp(`\\\\(?:text|mathrm|operatorname)\\s*\\{\\s*(?:${w})\\s*\\}`, 'g')
const [OR, AND, IF, REST] = [WORD('or|tai'), WORD('and|ja'), WORD('if|when|for|kun|jos'), WORD('otherwise|else|elsewhere|muuten|muulloin|muualla')]
const blank = (m) => ' '.repeat(m.length)

export const hasCases = (tex) => /\\begin\s*\{d?cases\}/.test(tex)
// what a reader of units sees: no commands of the brace, and a sign wherever one thing ends
export const plainCases = (tex) => tex.replace(/\\begin\s*\{d?cases\}[^]*\\end\s*\{d?cases\}/, (all) => all.replace(OPEN, blank).replace(CLOSE, blank).replace(/\\\\|\\(?:lor|land)(?![a-z])/g, (m) => '+'.padStart(m.length)).replace(/&/g, '+').replace(SIGN, (m) => '+'.padStart(m.length)))
export const withoutCases = (tex) => (hasCases(tex) ? tex.replace(/\\begin\s*\{d?cases\}[^]*\\end\s*\{d?cases\}/, blank) : tex)

// the places in s between a and b that a sign parts, outside of brackets
function parts(s, a, b, sign) {
  const out = []
  let [depth, from] = [0, a]
  for (let i = a; i < b; i++) {
    if (s.startsWith(sign, i) && !depth) out.push([from, i]), (from = i + sign.length), (i = from - 1)
    else if (s[i] === '\\') i++
    else if (s[i] === '{') depth++
    else if (s[i] === '}') depth--
  }
  return [...out, [from, b]]
}
// The brace that begins at `at` in s -> { end, rows: [{ f: [from, to], when }] }, null when it never closes. when: null for
// all the rest, else [[[a, sign, b], …], …]: one of these lists has to hold; a and b are places in text, s without its words
export function casesAt(s, at) {
  OPEN.lastIndex = at
  const start = at + OPEN.exec(s)[0].length
  CLOSE.lastIndex = start
  const close = CLOSE.exec(s)
  if (!close) return null
  const text = s.replace(OR, (m) => '\\lor'.padStart(m.length)).replace(AND, (m) => '\\land'.padStart(m.length)).replace(IF, blank).replace(REST, blank)
  const rows = parts(text, start, close.index, '\\\\').map(([a, b]) => {
    const [f, ...rest] = parts(text, a, b, '&')
    return { f, when: rest.length ? conditions(text, rest[0][0], b) : null, open: !rest.some(([p, q]) => s.slice(p, q).trim()) }
  })
  return { end: close.index + close[0].length, rows, text }
}
function conditions(t, a, b) {
  if (!t.slice(a, b).trim()) return null
  return parts(t, a, b, '\\lor').map(([p, q]) => parts(t, p, q, '\\land').flatMap(([from, to]) => {
    const signs = [...t.slice(from, to).matchAll(SIGN)].map((m) => ({ from: from + m.index, to: from + m.index + m[0].length, is: KIND[m[0].replace('\\', '')] || m[0] }))
    const ends = [from, ...signs.map((q) => q.to)]
    const sides = ends.map((x, k) => [x, signs[k]?.from ?? to])
    if (!signs.length) return [null]
    return signs.map((q, k) => [sides[k], q.is, sides[k + 1]])
  }))
}

// does a stand to b as the sign says? Two sides that only differ by the last digit are the same
export function stands(a, sign, b) {
  const near = a === b || Math.abs(a - b) <= 1e-12 * (Math.abs(a) + Math.abs(b))
  if (sign === '=') return near
  if (sign === '!=') return !near && !Number.isNaN(a - b)
  if (sign.length > 1 && near) return true
  return !near && (sign[0] === '<' ? a < b : a > b)
}

// ---- what a graph minds: f.cuts are the places where another piece begins
const off = (c) => 1e-9 * Math.max(Math.abs(c), 1e-6)
// f between two of its cuts, with its ends taken from the inside
export const within = (f, a, b) => {
  const e = Math.min((b - a) / 1000, Math.max(off(a), off(b)))
  return (x) => f(Math.min(b - e, Math.max(a + e, x)))
}
// [[from, to], …]: from a to b, cut where f changes its formula
export function stretches(f, a, b) {
  const xs = [a, ...(f.cuts || []).filter((c) => c > a && c < b), b]
  return xs.slice(1).map((x, k) => [xs[k], x])
}
// from where to where a function in pieces has values: -∞ or ∞ when it goes on
export function spanOf(f) {
  const xs = f.cuts || []
  if (!xs.length) return [-Infinity, Infinity]
  const e = (x) => Math.max(off(x), 1e-7 * (xs.at(-1) - xs[0]))
  const has = (x) => Number.isFinite(f(x))
  const lo = has(xs[0] - e(xs[0])) ? -Infinity : xs.find((x) => has(x) || has(x + e(x)))
  const hi = has(xs.at(-1) + e(xs.at(-1))) ? Infinity : xs.findLast((x) => has(x) || has(x - e(x)))
  return lo < hi ? [lo, hi] : [-Infinity, Infinity]
}
// The ends to mark between a and b: { x, y, on }, on: the value belongs to the graph (a dot), else a ring. Where two pieces
// meet there is nothing to mark. near(p, q): are two heights the same to the eye?
export function endsOf(f, a, b, near = (p, q) => Math.abs(p - q) <= 1e-9 * (1 + Math.abs(p))) {
  const out = []
  for (const x of f.cuts || []) {
    if (x < a || x > b) continue
    // what f comes to from one side
    const from = (e) => 2 * f(x + e) - f(x + 2 * e)
    const [l, r, v] = [x > a ? from(-off(x)) : NaN, x < b ? from(off(x)) : NaN, f(x)]
    if (near(l, r) && near(l, v)) continue
    const sides = [l, r].filter(Number.isFinite)
    sides.filter((y, k) => !k || !near(y, sides[0])).forEach((y) => out.push({ x, y, on: near(y, v) }))
    if (Number.isFinite(v) && !sides.some((y) => near(y, v))) out.push({ x, y: v, on: true })
  }
  return out
}
