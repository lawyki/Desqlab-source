// What is written in the 3D builder: a point (1; 2; 3), a plane 2x + y − z = 4, a ball, a surface z = x² − y², any other
// equation in x, y and z, a curve (cos t; sin t; t). LaTeX of the formula field and plain text are read alike, by a small
// reader of its own: no eval, and a formula is bounded in length, because anyone can ask for a picture of one. No DOM.

export const MAX_FORMULA = 160
const CALLS = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (v) => 1 / Math.tan(v), arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sqrt: Math.sqrt, abs: Math.abs, exp: Math.exp, ln: Math.log, log: Math.log10, lg: Math.log10,
}
const NAMES = Object.keys(CALLS).sort((a, b) => b.length - a.length)
const CALL = new RegExp(`^(${NAMES.join('|')})`)

// one way of writing for LaTeX and for text: \frac and \sqrt keep their braces, everything else becomes plain signs
const plain = (src) =>
  String(src ?? '')
    .replace(/\\(?:left|right|,|;|:|!| )/g, '')
    .replace(/\\operatorname\{(\w+)\}|\\(?:mathrm|text)\{(\w+)\}/g, '$1$2')
    .replace(/\\(?:cdot|times)(?![a-z])|[·×⋅]/g, '*')
    .replace(/\\pi(?![a-z])/g, 'π')
    .replace(/\\(?:vert|lvert|rvert|mid)(?![a-z])/g, '|')
    .replace(/\\(?=[a-z])/g, (m, i, s) => (s.startsWith('\\frac', i) ? '\\' : ''))
    .replace(/[−–]/g, '-')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√/g, 'sqrt')
    .replace(/\{,\}/g, ',')
    .replace(/\s+/g, '')

// '2x^2 - y' -> (x, y, z) => number. names: the letters it may hold, in the order they are given. Throws when it can't be read.
export function compile(src, names = 'xyz') {
  const s = plain(src).replace(/(\d),(\d)/g, '$1.$2')
  if (!s || s.length > MAX_FORMULA) throw new Error('unread')
  let i = 0
  const fail = () => {
    throw new Error('unread')
  }
  const eat = (c) => (s.startsWith(c, i) ? ((i += c.length), true) : false)
  const need = (c) => eat(c) || fail()
  const sum = () => {
    let a = product()
    for (;;) {
      const [l, minus] = [a, s[i] === '-']
      if (!minus && s[i] !== '+') return a
      i++
      const r = product()
      a = minus ? (x, y, z) => l(x, y, z) - r(x, y, z) : (x, y, z) => l(x, y, z) + r(x, y, z)
    }
  }
  const product = () => {
    let a = sign()
    for (;;) {
      const l = a
      if (eat('*')) {
        const r = sign()
        a = (x, y, z) => l(x, y, z) * r(x, y, z)
      } else if (eat('/')) {
        const r = sign()
        a = (x, y, z) => l(x, y, z) / r(x, y, z)
      } else if (beside()) {
        const r = power()
        a = (x, y, z) => l(x, y, z) * r(x, y, z)
      } else return a
    }
  }
  // the next thing stands right beside this one: 2x, x(y + 1), xy
  let bars = 0
  const beside = () => i < s.length && (/[a-zπ(\d\\{]/i.test(s[i]) || (s[i] === '|' && !bars))
  const sign = () => {
    if (eat('-')) {
      const a = sign()
      return (x, y, z) => -a(x, y, z)
    }
    eat('+')
    return power()
  }
  const raised = (a) => {
    if (!eat('^')) return a
    const b = s[i] === '{' ? group() : sign()
    return (x, y, z) => a(x, y, z) ** b(x, y, z)
  }
  const power = () => raised(atom())
  const group = () => {
    need('{')
    const a = sum()
    need('}')
    return a
  }
  // sin 2x is the sine of 2x, and sin x cos y ends before the cosine
  const argument = () => {
    if (s[i] === '(' || s[i] === '{') return atom()
    let a = sign()
    while (beside() && !CALL.test(s.slice(i)) && s[i] !== '(') {
      const [l, r] = [a, power()]
      a = (x, y, z) => l(x, y, z) * r(x, y, z)
    }
    return a
  }
  const atom = () => {
    const rest = s.slice(i)
    const n = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(rest)
    if (n) {
      i += n[0].length
      const v = Number(n[0])
      return () => v
    }
    if (eat('\\frac')) {
      const two = () => {
        if (s[i] === '{') return group()
        const v = Number(/\d/.test(s[i]) ? s[i++] : fail())
        return () => v
      }
      const [a, b] = [two(), two()]
      return (x, y, z) => a(x, y, z) / b(x, y, z)
    }
    if (s[i] === '{') return group()
    if (eat('(')) {
      const a = sum()
      need(')')
      return a
    }
    if (eat('|')) {
      bars++
      const a = sum()
      need('|')
      bars--
      return (x, y, z) => Math.abs(a(x, y, z))
    }
    const c = CALL.exec(rest)
    if (c) {
      i += c[0].length
      const f = CALLS[c[0]]
      if (c[0] === 'sqrt' && eat('[')) {
        const root = sum()
        need(']')
        const a = group()
        return (x, y, z) => {
          const [v, k] = [a(x, y, z), root(x, y, z)]
          return v < 0 && k % 2 === 1 ? -((-v) ** (1 / k)) : v ** (1 / k)
        }
      }
      const k = eat('^') ? (s[i] === '{' ? group() : sign()) : null // sin²x: the power belongs to what comes out
      const a = argument()
      return k ? (x, y, z) => f(a(x, y, z)) ** k(x, y, z) : (x, y, z) => f(a(x, y, z))
    }
    if (eat('pi') || eat('π')) return () => Math.PI
    const at = names.indexOf(s[i])
    if (s[i] && at >= 0) {
      i++
      return at === 0 ? (x) => x : at === 1 ? (x, y) => y : (x, y, z) => z
    }
    if (eat('e')) return () => Math.E
    return fail()
  }
  const f = sum()
  if (i < s.length) fail()
  return f
}

const kept = new Map()
// the same formula is read once
export function fnOf(src, names = 'xyz') {
  const key = `${names}|${src}`
  if (!kept.has(key)) {
    if (kept.size > 200) kept.clear()
    let f = null
    try {
      f = compile(src, names)
    } catch {}
    kept.set(key, f)
  }
  return kept.get(key)
}
// '2/3', '√2', '1,5' or 'π/4' as a number, null when it is none
export function numberOf(src) {
  const v = fnOf(src, '')?.(0, 0, 0)
  return Number.isFinite(v) ? v : null
}

// ---------------------------------------------------------------- a line as it is written
const neat = (v) => Number(Number(v).toPrecision(10)) || 0
export const SAY = {
  point: 'A point needs three numbers, such as (1; 2; 3).',
  curve: 'A curve needs three formulas with t, such as (cos t; sin t; t).',
  equals: 'One equals sign is enough.',
  none: 'This has no x, y or z left in it.',
  unread: 'This can’t be read yet. Try x + 2y − z = 4 or z = x² − y².',
}
// the parts of a bracket at its own level
function split(s, at) {
  const out = ['']
  let deep = 0
  for (const c of s) {
    if ('({'.includes(c)) deep++
    if (')}'.includes(c)) deep--
    if (!deep && at.includes(c)) out.push('')
    else out[out.length - 1] += c
  }
  return out
}
// -> what to put in the scene, { say } when it can't be read, or null while nothing is written
export function read(line) {
  const raw = String(line ?? '').replace(/\\(?:left|right|,|;|:|!| )/g, '').trim() // its LaTeX stays as it was typed
  const text = plain(raw)
  if (!text) return null
  const m = /^(?:([A-Z](?:_\{?\w+\}?)?'*)\s*=?)?\s*\((.*)\)$/.exec(raw)
  if (m) {
    let parts = split(m[2], ';')
    // (1, 2, 3) is a point too: with two commas they part the numbers
    if (parts.length === 1) parts = split(m[2].replace(/\{,\}/g, ','), ',')
    // the bracket at the end is often typed while the cursor is still under a fraction
    parts = parts.map((p) => p.trim().replace(/\{\(([\w,{}]+)\)\}$/, '{$1}'))
    if (parts.length === 3) {
      const v = parts.map(numberOf)
      if (v.every((n) => n !== null)) return { t: 'point', p: v.map(neat), ...(m[1] && { name: m[1] }) }
      if (/t/.test(m[2].replace(/tan|cot|sqrt/g, ''))) return parts.every((p) => fnOf(p, 't')) ? { t: 'curve', f: parts, from: 0, to: neat(2 * Math.PI) } : { say: SAY.curve }
    }
    if (m[1] || m[2].includes(';') || parts.length === 3) return { say: SAY.point }
  }
  if (/^([A-Z]\w*=?)?\([^)]*;/.test(text)) return { say: SAY.point }
  const sides = raw.split('=').map((q) => q.trim())
  if (sides.length > 2) return { say: SAY.equals }
  const [l, r] = sides.map((q) => fnOf(q))
  if (!l || (sides.length === 2 && !r)) return { say: SAY.unread }
  if (sides.length === 1) return /z/.test(text) ? { say: SAY.unread } : /[xy]/.test(text) ? { t: 'surface', f: raw } : { say: SAY.none }
  const g = (x, y, z) => l(x, y, z) - r(x, y, z)
  const o = g(0, 0, 0)
  const [a, b, c] = [g(1, 0, 0) - o, g(0, 1, 0) - o, g(0, 0, 1) - o]
  const tries = [[2, 3, 5], [-1, 2, -3], [0.5, -4, 1.5]]
  if (tries.every(([x, y, z]) => Math.abs(g(x, y, z) - (a * x + b * y + c * z + o)) < 1e-6)) {
    return Math.abs(a) + Math.abs(b) + Math.abs(c) < 1e-9 ? { say: SAY.none } : { t: 'plane', eq: [a, b, c, -o].map(neat) }
  }
  // a ball: the squares of x, y and z alike
  const q = (g(1, 0, 0) + g(-1, 0, 0)) / 2 - o
  if (Math.abs(q) > 1e-9) {
    const u = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
    const at = u.map((e) => -(g(...e) - g(-e[0], -e[1], -e[2])) / (4 * q))
    const rr = at.reduce((s, v) => s + v * v, 0) - o / q
    if (rr > 0 && tries.every((p) => Math.abs(g(...p) / q - (p.reduce((s, v, k) => s + (v - at[k]) ** 2, 0) - rr)) < 1e-6)) return { t: 'solid', kind: 'sphere', at: at.map(neat), r: neat(Math.sqrt(rr)) }
  }
  for (const [one, other] of [[0, 1], [1, 0]]) if (sides[one] === 'z' && !/z/.test(sides[other])) return { t: 'surface', f: sides[other] }
  return /[xyz]/.test(text) ? { t: 'surface', eq: raw } : { say: SAY.none }
}
// a formula as LaTeX, also one that was typed as plain text
export const texOf = (s) =>
  String(s)
    .replace(/\*/g, '\\cdot ')
    .replace(/π/g, '\\pi ')
    .replace(/(\\?)(arcsin|arccos|arctan|sinh|cosh|tanh|sin|cos|tan|cot|ln|lg|log|exp)(?![a-z]*\})/g, (m, b, f) => (b ? m : `\\${f} `))
    .replace(/(\\?)sqrt\(([^()]*)\)/g, '\\sqrt{$2}')
    .replace(/(\d)[.,](\d)/g, '$1{,}$2')
