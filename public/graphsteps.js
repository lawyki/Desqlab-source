// The steps of a graph's axis that somebody chose: π/2, 90°, e, √2, 1/3, 15 … No DOM.
// The axes keep the text (kx, ky). Zooming makes the steps finer and wider in the same unit: π/2 becomes π/4 close by and π
// from far away. Without a text they are 1, 2 or 5 times a power of ten (gridStep in public/figure.js).
const HALVES = Array.from({ length: 31 }, (_, k) => 2 ** -k)
const THIRDS = HALVES.map((v) => v / 3)
const TENS = Array.from({ length: 8 }, (_, e) => [1, 2, 5].map((m) => m * 10 ** e)).flat()
const SMALL = Array.from({ length: 9 }, (_, e) => [1, 2, 5].map((m) => m * 10 ** (e - 9))).flat()
const TURNS = [1, 5, 15, 30, 45, 90, 180, 360, 720, 1800, 3600, 7200, 18000, 36000, 72000, 180000, 360000]
const DENS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96, 128, 160, 192, 256, 384, 512, 768, 1024, 1536, 2048, 4096]
const near = (a, b, by = 1e-9) => Math.abs(a - b) <= by * Math.abs(b)
const fits = (a, b) => near(Math.round(a / b), a / b) && Math.round(a / b) > 0 // a is a whole number of b
const number = (v) => String(Number(v.toPrecision(6))).replace('.', ',')

const known = new Map()
// text: as it was typed; degrees: the numbers of the axis are degrees; value(text): a formula without a letter as a number.
// -> { text, v: one step, one: the unit in the numbers of the axis, kind, sym, rungs } or null
export function read(text, degrees = false, value = () => NaN) {
  const key = `${degrees ? '°' : ''} ${text}`
  if (!known.has(key)) {
    if (known.size > 200) known.clear()
    known.set(key, made(String(text ?? ''), degrees, value))
  }
  return known.get(key)
}
function made(typed, degrees, value) {
  const raw = typed.trim().slice(0, 24)
  const s = raw.replace(/\s|[*·]|\\cdot|rad$/g, '').replace(/(\d),(\d)/g, '$1.$2').replace(/\\?pi/gi, 'π').replace(/(?:\\?sqrt|√)[({]?(\d+)[)}]?/g, '√$1').replace(/deg$|\^?\\circ$|º$/, '°')
  const back = /^(\d{1,4})\/(\d{1,4})(π|e|√\d{1,4})$/.exec(s) // 1/2π is half of π
  const m = back ? [s, back[1], back[3], back[2]] : /^(\d{1,6}(?:\.\d{1,6})?)?(π|e|√\d{1,4})?(?:\/(\d{1,4}))?(°)?$/.exec(s)
  if (!m || (!m[1] && !m[2])) {
    const v = raw ? Number(value(raw)) : NaN
    return v > 0 && Number.isFinite(v) ? { text: raw, v, one: v, kind: 'word', sym: '', by: 1, rungs: around(1) } : null
  }
  const [c, den, turn] = [Number(m[1] ?? 1), Number(m[3] ?? 1), Boolean(m[4])]
  const sym = m[2] || ''
  const by = c / den
  const of = { '': 1, 'π': Math.PI, e: Math.E }[sym] ?? Math.sqrt(Number(sym.slice(1)))
  if (!(by > 0 && by < 1e7 && of > 0) || (turn && sym)) return null
  const one = turn && !degrees ? Math.PI / 180 : of
  const said = `${c === 1 && sym ? '' : String(c).replace('.', ',')}${sym}${den > 1 ? '/' + den : ''}${turn ? '°' : ''}`
  const kind = turn ? 'turn' : sym || den > 1 ? 'part' : 'number'
  const goes = (r) => fits(by, r) || fits(r, by)
  const ladder = turn || (kind === 'number' && by >= 15 && by % 15 === 0) ? [...SMALL, ...TURNS] : kind === 'number' ? [] : [...(den % 3 ? HALVES : THIRDS), ...TENS]
  const some = ladder.filter(goes)
  // (3π/4 is no part of 1, 2 or 5 times π)
  const more = around(by).filter((r) => (r < by ? !some.some((q) => q < by) : !some.some((q) => q > by)))
  return { text: said, v: by * one, one, kind, sym, by, rungs: [...new Set([...some, ...more, by])].sort((x, y) => x - y) }
}
// what has no ladder of its own goes by halves and by 2, 5 and 10
const around = (b) => [...HALVES.map((h) => b * h), ...TENS.map((t) => b * t)]
// The plain steps need no text: 0,1  1  2  5  10 …
export const isPlain = (u) => u?.kind === 'number' && /^[125](?:\.0+)?$/.test(u.by.toExponential(4).split('e')[0])

// how long one square is when the axis is `range` long: the one that was chosen as long as it suits, else about ten of them.
// own: one that is held as it is
export function step(u, range, own = 0) {
  if (own) {
    const r = u.rungs.find((q) => near(q * u.one, own, 1e-4))
    return r ? r * u.one : own
  }
  const n = range / u.v
  if (n >= 6.5 && n <= 22) return u.v
  const want = range / 10 / u.one
  return u.one * u.rungs.reduce((m, r) => (Math.abs(Math.log(r / want)) < Math.abs(Math.log(m / want)) ? r : m))
}
// the next one up (way > 0) or down
export function next(u, now, way) {
  const at = now / u.one
  const r = way > 0 ? u.rungs.find((q) => q > at * 1.0001) : u.rungs.findLast((q) => q < at * 0.9999)
  return r ? r * u.one : now
}
// how many small squares one holds: they stand where the usual angles are (π/12 and 15°)
export function minor(u, now) {
  const r = now / u.one
  const at = (table) => table.find(([q]) => near(q, r, 1e-4))?.[1]
  const turns = [[60, 4], [120, 4], [30, 3], [45, 3], [90, 6], [180, 4], [360, 4], [720, 4], [15, 3], [5, 5], [1, 5]]
  if (u.kind === 'turn') return at(turns) || 5
  if (u.sym === 'π') return at([[1 / 2, 6], [1 / 3, 4], [1 / 4, 3], [1 / 6, 2], [1 / 12, 3], [5, 5], [10, 5], [50, 5]]) || 4
  if (u.kind === 'number') return at(turns) || (Number.isInteger(r) && r > 2 && r < 8 ? r : 5)
  return 4
}
// a place on the axis in that unit: −3π/2, 270°, e/2, 2√2. What is no part of it is a plain number.
export function say(u, v, plain = number) {
  if (!v) return '0'
  const q = Math.abs(v) / u.one
  const sign = v < 0 ? '−' : ''
  if (u.kind === 'turn') return `${sign}${number(q)}°`
  if (u.kind === 'part') {
    const d = DENS.find((k) => Math.abs(q * k - Math.round(q * k)) < 1e-4 * Math.max(1, q * k) * (k > 1 ? 0.2 : 1) && Math.round(q * k))
    const n = d && Math.round(q * d)
    if (d && n < 1e5) return `${sign}${n === 1 && u.sym ? '' : n}${u.sym}${d > 1 ? '/' + d : ''}`
  }
  return plain(v)
}
// an end of an axis, kept with six digits, at the exact place of a small square when that is what was meant
export function exact(v, one) {
  const n = Math.round(v / one)
  return v && Math.abs(v - n * one) <= 1e-5 * Math.abs(v) ? n * one : v
}
