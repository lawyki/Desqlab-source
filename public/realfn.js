// A function of one real variable, read as a student types it: "2t + 1", "v = 5 - 9,81t", "f(x) = x²/2", "√(x)",
// "sin(30°)", "x = 3", or a little LaTeX (\frac{1}{x}, \sqrt{x}). For the graphs of public/figure.js and the graph
// builder (public/graphui.js). Plain JavaScript, no DOM and no eval: shared by the page, the Worker and the grader.
//
//   read('v = 2t', 't')  -> { name: 'v', at(t), tex, vertical: null }, or throws a RealError that says what is wrong
//   read('v_0 + a t', 't', 'v', { v_0: 2, a: 1.2 })  letters with a value (the graph builder's sliders)
//
// The letter that varies is the quantity of the horizontal axis (varOf); x works too, unless x is what the vertical
// axis shows. ln is the natural logarithm, lg and log the one in base 10; angles are in radians, or degrees with °.

export class RealError extends Error {
  constructor(message, at = 0) {
    super(message)
    this.name = 'RealError'
    this.at = at
  }
}

export const MAX_FORMULA = 100
const FUNCS = {
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sin: Math.sin, cos: Math.cos, tan: Math.tan,
  sqrt: Math.sqrt, cbrt: Math.cbrt, exp: Math.exp, abs: Math.abs, log: Math.log10, lg: Math.log10, ln: Math.log,
}
const NAMES = Object.keys(FUNCS).sort((a, b) => b.length - a.length)
const TEX_NAME = { asin: 'arcsin', acos: 'arccos', atan: 'arctan', log: 'lg' }
const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' }
const LETTER = /[A-Za-zΑ-Ωα-ω]/
const SKIP = new Set(['left', 'right', 'displaystyle', 'quad', 'qquad'])
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', theta: 'θ', lambda: 'λ', mu: 'μ', rho: 'ρ', tau: 'τ', phi: 'φ', varphi: 'φ', omega: 'ω' }

// the letter of the horizontal axis: its quantity when that is one letter, else x
export const varOf = (label) => (/^[A-Za-zΑ-Ωα-ω]$/.test(label || '') && !/^[eπ]$/.test(label) ? label : 'x')

// a letter that stands for a number: a, v_0, v0, F_{net}. Its key is written without braces: v_0
const PARAM = /^([A-Za-zΑ-Ωα-ω])(?:_\{([0-9A-Za-zΑ-Ωα-ω]{1,6})\}|_([0-9]{1,3}|[A-Za-zΑ-Ωα-ω])|([0-9]{1,3}))?/
export const isParam = (key) => /^[A-Za-zΑ-Ωα-ω](_[0-9A-Za-zΑ-Ωα-ω]{1,6})?$/.test(key) && key !== 'e' && key !== 'π'
export const paramTex = (key) => key.replace(/_(.+)$/, '_{$1}')

// ---------------------------------------------------------------- the text as tokens: { k, v, at }
//   k: num | var | par | const | fn | op | ( | ) | bar | frac | root | deg
// has(key): is this letter one with a value? Without it only the letter that varies is known.
function tokens(s, letters, has = null) {
  const out = []
  let i = 0
  const push = (k, v, at) => out.push({ k, v, at })
  while (i < s.length) {
    const ch = s[i]
    const at = i
    if (/\s/.test(ch)) i++
    else if (/[0-9]/.test(ch) || (/[.,]/.test(ch) && /[0-9]/.test(s[i + 1] || ''))) {
      const raw = /^[0-9]*(?:(?:\.|,|\{,\})[0-9]+)?/.exec(s.slice(i))[0]
      push('num', Number(raw.replace('{,}', '.').replace(',', '.')), at)
      i += raw.length
    } else if (LETTER.test(ch)) {
      const rest = s.slice(i)
      const low = rest.toLowerCase()
      const name = NAMES.find((n) => low.startsWith(n))
      const m = has && PARAM.exec(rest)
      const key = m ? m[1] + ((m[2] ?? m[3] ?? m[4]) != null ? '_' + (m[2] ?? m[3] ?? m[4]) : '') : ''
      if (m && rest[1] === '_' && key.length > 1 && has(key)) push('par', key, at), (i += m[0].length)
      else if (name) push('fn', name, at), (i += name.length)
      else if (low.startsWith('pi') || ch === 'π') push('const', 'π', at), (i += ch === 'π' ? 1 : 2)
      else if (letters.includes(ch)) push('var', ch, at), i++
      else if (ch === 'e') push('const', 'e', at), i++
      else if (m && has(key)) push('par', key, at), (i += m[0].length)
      else throw new RealError(`The letter that varies here is “${letters[0]}”. Write “${ch}” as a number, without its unit.`, at)
    } else if (ch === '\\') {
      const cmd = /^\\([A-Za-z]+|.)?/.exec(s.slice(i))[1] || ''
      i += 1 + cmd.length
      if (SKIP.has(cmd) || /^[,;:! ]$/.test(cmd)) continue
      if (cmd === 'cdot' || cmd === 'times') push('op', '*', at)
      else if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') push('frac', null, at)
      else if (cmd === 'sqrt') push('root', null, at)
      else if (cmd === 'pi') push('const', 'π', at)
      else if (cmd === 'circ') push('deg', null, at)
      else if (Object.hasOwn(FUNCS, cmd)) push('fn', cmd, at)
      else if (Object.hasOwn(GREEK, cmd) && letters.includes(GREEK[cmd])) push('var', GREEK[cmd], at)
      else if (Object.hasOwn(GREEK, cmd) && has?.(GREEK[cmd])) push('par', GREEK[cmd], at)
      else throw new RealError(`I can't read “\\${cmd}” here.`, at)
    } else if ('+-*/^'.includes(ch)) push('op', ch, at), i++
    else if (ch === '−' || ch === '–') push('op', '-', at), i++
    else if (ch === '·' || ch === '×' || ch === '⋅') push('op', '*', at), i++
    else if (ch === '÷' || ch === ':') push('op', '/', at), i++
    else if ('([{'.includes(ch)) push('(', ch, at), i++
    else if (')]}'.includes(ch)) push(')', ch, at), i++
    else if (ch === '|') push('bar', null, at), i++
    else if (ch === '√') push('root', null, at), i++
    else if (ch === '°') {
      // "^\circ" and "^°" say the same as °
      push('deg', null, at)
      i++
    } else if (SUPER[ch] != null) {
      let d = ''
      while (SUPER[s[i]] != null) d += SUPER[s[i++]]
      if (!/^-?[0-9]+$/.test(d)) throw new RealError('I can only read whole numbers as raised exponents. Write the power with ^.', at)
      push('op', '^', at)
      push('num', Number(d), at)
    } else if (ch === '=') throw new RealError('There is one “=” too many.', at)
    else throw new RealError(`I can't read “${ch}” here.`, at)
  }
  // 30^\circ
  return out.filter((t, k) => !(t.k === 'op' && t.v === '^' && out[k + 1]?.k === 'deg'))
}

// ---------------------------------------------------------------- the tokens as a tree
//   { t: 'num', v } | { t: 'var' } | { t: 'par', v } | { t: 'const', v } | { t: 'neg' | 'deg', a } | { t: 'fn', name, a }
//   { t: '+' | '-' | '*' | '/' | '^', a, b }
function tree(toks, len) {
  let p = 0
  let bars = 0
  const missing = () => new RealError('Something is missing at the end.', len)
  const isOp = (v) => toks[p]?.k === 'op' && v.includes(toks[p].v)
  const starts = (t) => t && (['num', 'var', 'par', 'const', 'fn', '(', 'frac', 'root'].includes(t.k) || (t.k === 'bar' && !bars))
  const sum = () => {
    let a = product()
    while (isOp('+-')) a = { t: toks[p++].v, a, b: product() }
    return a
  }
  const product = () => {
    let a = signed()
    for (;;) {
      if (isOp('*/')) a = { t: toks[p++].v, a, b: signed() }
      else if (starts(toks[p])) a = { t: '*', a, b: power() }
      else return a
    }
  }
  const signed = () => {
    if (!isOp('+-')) return power()
    return toks[p++].v === '-' ? { t: 'neg', a: signed() } : signed()
  }
  const power = () => {
    const a = primary()
    if (!isOp('^')) return a
    p++
    return { t: '^', a, b: exponent() }
  }
  const exponent = () => {
    if (isOp('+-')) return toks[p++].v === '-' ? { t: 'neg', a: exponent() } : exponent()
    return power()
  }
  const group = (what) => {
    const open = toks[p]
    if (!open) throw missing()
    if (open.k !== '(') throw new RealError(`${what} needs brackets after it.`, open.at)
    p++
    const save = bars
    bars = 0
    const a = sum()
    bars = save
    if (toks[p]?.k !== ')') throw new RealError('A bracket is not closed.', open.at)
    p++
    return a
  }
  // what a function without brackets takes: the factors right after it (sin 2x is sin(2x), sin x cos x is a product)
  const argument = () => {
    if (toks[p]?.k === '(') return group()
    if (isOp('-')) return p++, { t: 'neg', a: argument() }
    let a = power()
    while (starts(toks[p]) && toks[p].k !== 'fn' && toks[p].k !== '(') a = { t: '*', a, b: power() }
    return a
  }
  const primary = () => {
    const tok = toks[p]
    if (!tok) throw missing()
    let a
    if (tok.k === 'num') p++, (a = { t: 'num', v: tok.v })
    else if (tok.k === 'var') p++, (a = { t: 'var' })
    else if (tok.k === 'par') p++, (a = { t: 'par', v: tok.v })
    else if (tok.k === 'const') p++, (a = { t: 'const', v: tok.v })
    else if (tok.k === '(') a = group()
    else if (tok.k === 'bar') {
      p++
      bars++
      a = { t: 'fn', name: 'abs', a: sum() }
      if (toks[p]?.k !== 'bar') throw new RealError('A “|” is not closed.', tok.at)
      p++
      bars--
    } else if (tok.k === 'frac') {
      p++
      const top = group('“\\frac”')
      a = { t: '/', a: top, b: group('“\\frac”') }
    } else if (tok.k === 'root') {
      p++
      // \sqrt[3]{x}
      if (toks[p]?.v === '[' && toks[p + 1]?.v === 3 && toks[p + 2]?.v === ']') (p += 3), (a = { t: 'fn', name: 'cbrt', a: group('“\\sqrt”') })
      else a = { t: 'fn', name: 'sqrt', a: toks[p]?.k === '(' ? group() : primary() }
    } else if (tok.k === 'fn') {
      p++
      if (isOp('^')) {
        // sin² x is (sin x)²
        p++
        const n = toks[p]
        if (n?.k !== 'num') throw new RealError('Write the power after the brackets, for example “sin(x)^2”.', tok.at)
        p++
        return { t: '^', a: { t: 'fn', name: tok.v, a: argument() }, b: { t: 'num', v: n.v } }
      }
      a = { t: 'fn', name: tok.v, a: argument() }
    } else if (tok.k === ')') throw new RealError('A “)” closes here that was never opened.', tok.at)
    else throw new RealError(`Something is missing before “${tok.k === 'deg' ? '°' : tok.v || '|'}”.`, tok.at)
    while (toks[p]?.k === 'deg') p++, (a = { t: 'deg', a })
    return a
  }
  const out = sum()
  if (p < toks.length) throw new RealError(toks[p].k === ')' ? 'A “)” closes here that was never opened.' : `I can't read “${toks[p].v || '|'}” here.`, toks[p].at)
  return out
}

// ---------------------------------------------------------------- the tree as a function, and as LaTeX
function compile(n, values = {}) {
  if (n.t === 'num') return () => n.v
  if (n.t === 'par') {
    const v = Number(values[n.v])
    return () => v
  }
  if (n.t === 'var') return (x) => x
  if (n.t === 'const') return n.v === 'e' ? () => Math.E : () => Math.PI
  const a = compile(n.a, values)
  if (n.t === 'neg') return (x) => -a(x)
  if (n.t === 'deg') return (x) => (a(x) * Math.PI) / 180
  if (n.t === 'fn') {
    const f = FUNCS[n.name]
    return (x) => f(a(x))
  }
  const b = compile(n.b, values)
  if (n.t === '+') return (x) => a(x) + b(x)
  if (n.t === '-') return (x) => a(x) - b(x)
  if (n.t === '*') return (x) => a(x) * b(x)
  if (n.t === '/') return (x) => a(x) / b(x)
  return (x) => a(x) ** b(x)
}
const RANK = { '+': 1, '-': 1, neg: 1, '*': 2, '/': 4, '^': 3 }
const rank = (n) => (n.t === 'num' && n.v < 0 ? 1 : RANK[n.t] || 5)
function tex(n, v) {
  const go = (m) => tex(m, v)
  const wrap = (m, least) => (rank(m) < least ? `(${go(m)})` : go(m))
  switch (n.t) {
    case 'num': return String(n.v).replace(/e\+?(-?\d+)$/, '\\cdot 10^{$1}')
    case 'var': return v
    case 'par': return paramTex(n.v)
    case 'const': return n.v === 'e' ? '\\operatorname{e}' : '\\pi'
    case 'neg': return `-${wrap(n.a, 2)}`
    case 'deg': return `${wrap(n.a, 5)}°`
    case '+': return `${go(n.a)} + ${rank(n.b) === 1 && n.b.t === 'neg' ? `(${go(n.b)})` : go(n.b)}`
    case '-': return `${go(n.a)} - ${wrap(n.b, 2)}`
    case '*': {
      const [a, b] = [wrap(n.a, 2), wrap(n.b, 2)]
      // 2x, 3 sin x, but 2 · 5 and x · 2
      return /^[\d.]/.test(b) || n.b.t === '/' || (n.a.t === 'fn' && n.b.t !== 'fn') ? `${a} \\cdot ${b}` : `${a}${n.b.t === 'fn' ? ' ' : ''}${b}`
    }
    case '/': return `\\frac{${go(n.a)}}{${go(n.b)}}`
    case '^': return `${n.a.t === 'fn' && !['abs', 'sqrt'].includes(n.a.name) ? `(${go(n.a)})` : wrap(n.a, 5)}^{${go(n.b)}}`
    case 'fn':
      if (n.name === 'sqrt') return `\\sqrt{${go(n.a)}}`
      if (n.name === 'cbrt') return `{}^{3}\\sqrt{${go(n.a)}}`
      if (n.name === 'abs') return `|${go(n.a)}|`
      if (n.name === 'exp') return `\\operatorname{e}^{${go(n.a)}}`
      return `\\operatorname{${TEX_NAME[n.name] || n.name}}(${go(n.a)})`
  }
}
// the tree as plain text for the parser of complex functions (public/cplx.js), the letters as their numbers and the
// variable as z; null when that parser has no such function
const PLAIN = new Set(['sinh', 'cosh', 'tanh', 'sin', 'cos', 'tan', 'sqrt', 'exp', 'abs', 'ln', 'lg'])
function plain(n, values) {
  const go = (m) => plain(m, values)
  const num = (v) => {
    const [m, e] = String(v).split('e')
    return e ? `(${m}*10^(${Number(e)}))` : `(${m})`
  }
  if (n.t === 'num') return num(n.v)
  if (n.t === 'par') return num(Number(values[n.v]))
  if (n.t === 'var') return 'z'
  if (n.t === 'const') return n.v === 'e' ? 'exp(1)' : 'pi'
  const a = go(n.a)
  if (a == null) return null
  if (n.t === 'neg') return `(-${a})`
  if (n.t === 'deg') return `(${a}*pi/180)`
  if (n.t === 'fn') {
    const name = n.name === 'log' ? 'lg' : n.name
    return PLAIN.has(name) ? `${name}(${a})` : null
  }
  const b = go(n.b)
  return b == null ? null : `(${a}${n.t}${b})`
}
const varies = (n) => n.t === 'var' || Boolean(n.a && varies(n.a)) || Boolean(n.b && varies(n.b))

// ---------------------------------------------------------------- a whole line
const lettersFor = (x, y) => (x === 'x' || varOf(y) === 'x' && y === 'x' ? [x] : [x, 'x'])
const LHS = /^\s*([A-Za-zΑ-Ωα-ω](?:_\{[^{}]{1,8}\}|_?[0-9A-Za-zΑ-Ωα-ω₀-₉]{1,8})?'?)\s*(?:\(\s*([A-Za-zΑ-Ωα-ω])\s*\))?\s*=/
export function read(src, x = 'x', y = 'y', values = null) {
  const text = String(src ?? '')
  if (text.length > MAX_FORMULA) throw new RealError(`The formula is too long (at most ${MAX_FORMULA} characters).`, 0)
  const letters = lettersFor(x, y)
  const m = text.match(LHS)
  // the left side is blanked, so that places in the text stay true
  const body = m ? ' '.repeat(m[0].length) + text.slice(m[0].length) : text
  if (m?.[2] && !letters.includes(m[2])) throw new RealError(`The letter that varies here is “${x}”, not “${m[2]}”.`, m[0].indexOf('('))
  const toks = tokens(body, letters, values && ((key) => Object.hasOwn(values, key)))
  if (!toks.length) throw new RealError(m ? 'Something is missing at the end.' : 'Type a function, for example “2x + 1”.', text.length)
  const n = tree(toks, text.length)
  const f = compile(n, values || {})
  // "x = 3": a vertical line
  if (m && !m[2] && letters.includes(m[1])) {
    if (varies(n) || !Number.isFinite(f(0))) throw new RealError(`After “${m[1]} =” comes a number: that is a vertical line.`, m[0].length)
    return { name: '', vertical: f(0), at: () => NaN, tex: `${x} = ${tex(n, x)}` }
  }
  const name = m ? m[1] : ''
  const shown = name.replace(/^([^_])_?\{?([^{}']+)\}?('?)$/, '$1_{$2}$3')
  return { name, vertical: null, at: f, plain: () => plain(n, values || {}), tex: `${shown || y}${m?.[2] ? `(${x})` : ''} = ${tex(n, x)}` }
}
// the same, or null when it can't be read
export function tryRead(src, x, y, values) {
  try {
    return read(src, x, y, values)
  } catch {
    return null
  }
}
// the letters of a formula that need a value, in their order: v_0 + a t -> ['v_0', 'a']
export function lettersOf(src, x = 'x', y = 'y') {
  const text = String(src ?? '')
  const m = text.match(LHS)
  try {
    return [...new Set(tokens(m ? text.slice(m[0].length) : text, lettersFor(x, y), () => true).filter((q) => q.k === 'par').map((q) => q.v))]
  } catch {
    return []
  }
}
// the formula with its letter changed (the horizontal axis got another quantity); left alone when it can't be read
export function withLetter(src, from, to, y = 'y') {
  if (from === to) return src
  const text = String(src ?? '')
  const m = text.match(LHS)
  let head = m ? m[0] : ''
  const body = text.slice(head.length)
  let toks
  try {
    toks = tokens(body, lettersFor(from, y), () => true)
  } catch {
    return src
  }
  if (m?.[2] === from) head = head.replace(/\(\s*\S\s*\)/, `(${to})`)
  else if (m && m[1] === from) head = head.replace(from, to)
  let out = body
  for (const t of toks.filter((q) => q.k === 'var' && q.v === from).reverse()) out = out.slice(0, t.at) + to + out.slice(t.at + 1)
  return head + out
}

// ---------------------------------------------------------------- the curve as pieces of points, for drawing
// f over [a, b] in a box: X, Y turn numbers into pixels; lo and hi are the top and bottom pixel of the box.
// -> [[[px, py], …], …]: a new piece begins where f has no value or jumps, and each is cut at the box exactly.
export function trace(f, a, b, X, Y, lo, hi, steps = 320) {
  const pieces = []
  let cur = null
  const end = () => {
    if (cur?.length > 1) pieces.push(cur)
    cur = null
  }
  const segment = (p, q) => {
    // the part of p-q between the heights lo and hi
    let [t0, t1] = [0, 1]
    const d = q[1] - p[1]
    if (d === 0) {
      if (p[1] < lo || p[1] > hi) return end()
    } else {
      const [u, w] = [(lo - p[1]) / d, (hi - p[1]) / d]
      t0 = Math.max(0, Math.min(u, w))
      t1 = Math.min(1, Math.max(u, w))
      if (t0 >= t1) return end()
    }
    const at = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + d * t]
    if (t0 > 0) end()
    if (!cur) cur = [at(t0)]
    cur.push(at(t1))
    if (t1 < 1) end()
  }
  const far = 1e7
  const pt = (x) => {
    const v = f(x)
    return Number.isFinite(v) ? [X(x), Math.max(-far, Math.min(far, Y(v)))] : null
  }
  let x0 = a
  let p0 = pt(a)
  for (let k = 1; k <= steps; k++) {
    const x1 = a + ((b - a) * k) / steps
    const p1 = pt(x1)
    if (!p0 !== !p1) {
      // f begins or ends in here: the last x where it still has a value
      let [yes, no] = p0 ? [x0, x1] : [x1, x0]
      for (let i = 0; i < 40; i++) {
        const mid = (yes + no) / 2
        if (pt(mid)) yes = mid
        else no = mid
      }
      const edge = pt(yes)
      if (p0) segment(p0, edge), end()
      else end(), segment(edge, p1)
    } else if (p0 && p1) {
      let whole = true
      if (Math.abs(p1[1] - p0[1]) > 12) {
        // steep, or a jump: halve towards the bigger half; a jump stays as big however close one looks
        let [l, r, pl, pr] = [x0, x1, p0, p1]
        for (let i = 0; i < 44 && whole; i++) {
          const mid = (l + r) / 2
          const pm = pt(mid)
          if (!pm) whole = false
          else if (Math.abs(pm[1] - pl[1]) > Math.abs(pr[1] - pm[1])) (r = mid), (pr = pm)
          else (l = mid), (pl = pm)
        }
        if (Math.abs(pr[1] - pl[1]) > 1) whole = false
        if (!whole) segment(p0, pl), end(), segment(pr, p1)
        else {
          // a few points more, so that a steep part stays round
          let last = p0
          for (let i = 1; i <= 8; i++) {
            const q = i === 8 ? p1 : pt(x0 + ((x1 - x0) * i) / 8)
            if (q) segment(last, q), (last = q)
          }
        }
      } else segment(p0, p1)
    } else end()
    x0 = x1
    p0 = p1
  }
  end()
  return pieces
}
