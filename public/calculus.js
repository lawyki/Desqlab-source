// Integrals, derivatives and sums in a formula of the grapher (public/realfn.js): where their parts stand in the LaTeX,
// and the numbers of an integral. No DOM.

const D = String.raw`(?:d|\\(?:mathrm|operatorname|text)\s*\{\s*d\s*\})`
const VAR = String.raw`(?:\\(alpha|beta|gamma|theta|lambda|mu|rho|tau|phi|varphi|omega)(?![A-Za-z])|([A-Za-zΑ-Ωα-ω]))`
const DIFFERENTIAL = new RegExp(String.raw`${D}\s*${VAR}(?![a-ce-z])`, 'y')
const OVER = new RegExp(String.raw`^\s*${D}\s*${VAR}\s*(?:\^\s*(?:\{\s*(\d)\s*\}|(\d)))?\s*$`)
const TOP = new RegExp(String.raw`^\s*${D}\s*(?:\^\s*(?:\{\s*(\d)\s*\}|(\d)))?(?![a-ce-z]?\s*\{)`)

const blank = (s, i) => {
  while (/\s/.test(s[i] || '')) i++
  return i
}
// what stands in the braces at i, or the one sign there: [from, to, the place after it]
function groupAt(s, i) {
  i = blank(s, i)
  if (s[i] !== '{') {
    const cmd = /^\\[A-Za-z]+/.exec(s.slice(i))
    const n = cmd ? cmd[0].length : i < s.length ? 1 : 0
    return [i, i + n, i + n]
  }
  let deep = 0
  for (let j = i; j < s.length; j++) {
    if (s[j] === '\\') j++
    else if (s[j] === '{') deep++
    else if (s[j] === '}' && !--deep) return [i + 1, j, j + 1]
  }
  return [i + 1, s.length, s.length]
}
// the two limits after ∫ or ∑: { lo, hi: [from, to] or null, end }
export function limitsAt(s, i) {
  const out = { lo: null, hi: null, end: i }
  for (let k = 0; k < 2; k++) {
    const j = blank(s, out.end)
    const side = { _: 'lo', '^': 'hi' }[s[j]]
    if (!side || out[side]) break
    const [a, b, end] = groupAt(s, j + 1)
    if (s.slice(a, b).trim()) out[side] = [a, b]
    out.end = end
  }
  return out
}
// ∫ at the place `at`: its limits, what is integrated and by which letter (of: '' when the "dx" isn't there yet)
export function integralAt(s, at) {
  const { lo, hi, end } = limitsAt(s, at + 4)
  let deep = 0
  let inner = 0
  for (let j = end; j < s.length; j++) {
    if (!deep) {
      DIFFERENTIAL.lastIndex = j
      const m = DIFFERENTIAL.exec(s)
      if (m) {
        const letter = DIFFERENTIAL.lastIndex - (m[2] ? 1 : m[1].length + 1)
        if (!inner--) return { lo, hi, body: [end, j], of: m[2] || m[1], greek: Boolean(m[1]), letter, end: DIFFERENTIAL.lastIndex }
        j = DIFFERENTIAL.lastIndex - 1
        continue
      }
      if (/^\\int(?![A-Za-z])/.test(s.slice(j, j + 5))) inner++
    }
    if (s[j] === '\\') j += Math.max(1, /^\\([A-Za-z]*)/.exec(s.slice(j))[1].length)
    else if ('{(['.includes(s[j])) deep++
    else if ('})]'.includes(s[j]) && --deep < 0) break
  }
  return { lo, hi, body: [end, end], of: '', end }
}
// d/dx at the fraction that begins at `at`: { of, n, body: what stands in its top besides the d, or null, letter, end }; null for any other fraction
export function derivativeAt(s, at) {
  const cmd = /^\\[dt]?frac/.exec(s.slice(at))
  if (!cmd) return null
  const [a, b, mid] = groupAt(s, at + cmd[0].length)
  const [c, d, end] = groupAt(s, mid)
  const top = TOP.exec(s.slice(a, b))
  const under = OVER.exec(s.slice(c, d))
  if (!top || !under) return null
  const n = Number(under[3] || under[4] || 1)
  if (Number(top[1] || top[2] || 1) !== n || !(n >= 1 && n <= 4)) return null
  const rest = [a + top[0].length, b]
  const name = under[2] || under[1]
  return { of: name, greek: Boolean(under[1]), n, body: s.slice(...rest).trim() ? rest : null, letter: c + s.slice(c, d).lastIndexOf(under[2] || `\\${under[1]}`), end }
}
// the letters that only count inside an integral or a sum
export function boundIn(s) {
  const out = [...s.matchAll(/\\(?:sum|prod)\s*_\s*\{\s*([A-Za-z])\s*=/g)].map((m) => m[1])
  for (const m of s.matchAll(/\\int(?![A-Za-z])/g)) {
    const q = integralAt(s, m.index)
    if (q.of && (q.lo || q.hi)) out.push(q.of)
  }
  return [...new Set(out)]
}

// ---------------------------------------------------------------- the numbers
const X15 = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.58608723546769113029414483825873, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0]
const K15 = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.16900472663926790282829543646441, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714]
const G7 = [0.129484966168869693270611432679082, 0.27970539148927666790146777142378, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327]
function rule(f, a, b) {
  const [m, h] = [(a + b) / 2, (b - a) / 2]
  let [k, g] = [0, 0]
  for (let i = 0; i < 8; i++) {
    const v = i === 7 ? f(m) : f(m - h * X15[i]) + f(m + h * X15[i])
    k += K15[i] * v
    if (i % 2) g += G7[(i - 1) / 2] * v
  }
  return [k * h, Math.abs(k - g) * Math.abs(h)]
}
const MOST = 400 // parts of one integral
// ∫ f from a to b, the worst part cut in two until all are good; NaN when it has no value that numbers can find
export function integrate(f, a, b, room = { n: Infinity }) {
  if (a === b) return 0
  if (a === -Infinity || b === Infinity) {
    if (a === -Infinity && b === Infinity) return integrate(f, a, 0, room) + integrate(f, 0, b, room)
    // the far end comes to 1
    const g = a === -Infinity ? (s) => f(b - s / (1 - s)) / (1 - s) ** 2 : (s) => f(a + s / (1 - s)) / (1 - s) ** 2
    return integrate(g, 0, 1, room)
  }
  if (room.n < 0) room.out = true
  if (!(Number.isFinite(a) && Number.isFinite(b)) || room.n < 0) return NaN
  room.n -= 15
  const parts = [[a, b, ...rule(f, a, b)]]
  for (let k = 0; ; k++) {
    let [sum, err, worst] = [0, 0, 0]
    parts.forEach((p, i) => ((sum += p[2]), (err += p[3]), p[3] > parts[worst][3] && (worst = i)))
    if (!Number.isFinite(sum)) return NaN
    if (err <= 1e-10 * Math.abs(sum) + 1e-14) return sum
    if (room.n < 0) room.out = true
    if (k >= MOST || room.n < 0) return err <= 1e-5 * Math.abs(sum) ? sum : NaN
    const [p, q] = parts[worst]
    const m = (p + q) / 2
    if (!(m > p && m < q)) return NaN
    room.n -= 30
    parts.splice(worst, 1, [p, m, ...rule(f, p, m)], [m, q, ...rule(f, m, q)])
  }
}
// ∫ f from one place to any x, quick to ask again: whole blocks from `from` on are kept, the rest is worked out. cuts: where f jumps
// room: how many values of f may still be asked for at this place
export function accumulate(f, from, cuts = [], room = { n: Infinity }) {
  const kept = new Map()
  const blocks = { n: 1e6 } // (each only once)
  const whole = (a, b, room) => {
    const xs = [a, ...cuts.filter((c) => c > a && c < b), b]
    return xs.slice(1).reduce((s, x, k) => s + integrate(f, xs[k], x, room), 0)
  }
  // (what is inside f has room of its own for a block, and the place its own again after it)
  const block = (between, p, q) => {
    const was = room.n
    room.n = Math.max(was, 0) + 1e5
    const v = between(p, q, blocks)
    room.n = was
    return v
  }
  return (x) => {
    if (x === from) return 0
    const side = x > from ? 1 : -1
    const between = (p, q, by) => (side > 0 ? whole(from + p, from + q, by) : -whole(from - q, from - p, by))
    if (!Number.isFinite(x)) return Number.isNaN(x) ? NaN : between(0, Infinity, room)
    const far = Math.abs(x - from)
    let j = Math.floor(Math.log2(far))
    let [sum, at] = [0, 0]
    for (let n = 0; n < 8; n++, j--) {
      const h = 2 ** j
      if (at + h > far) continue
      const key = `${side * (at / h + 1)}:${j}`
      if (!kept.has(key)) kept.set(key, block(between, at, at + h))
      sum += kept.get(key)
      at += h
    }
    return at < far ? sum + between(at, far, room) : sum
  }
}
