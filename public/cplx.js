// Complex functions for the visualizers (public/vizui.js): reading a formula in z as it is typed or as the answer
// editor writes it (LaTeX), working it out for many points at once, finding its zeros and poles, and the colour of
// a direction. Plain numbers and strings, no DOM: shared by the browser and the tests.
//
//   parse('(z^2 - 1)/(z^2 + 1)')   -> a tree, or throws a FormulaError that says in words what is missing
//   compile(tree)                  -> { at(x, y) -> [re, im], many(xs, ys, n, outRe, outIm) }
//   toTex(tree)                    -> LaTeX, to show the reader how the formula was understood
//   findZerosPoles(fn, view)       -> { zeros: [{ re, im, order }], poles: [...] }
//
// What a formula may hold: numbers (0.5 or 0,5), z, i, e, pi; + - * / ^ and brackets; products written side by side
// (2z, iz, z(z + 1)); sin cos tan sinh cosh tanh exp ln log (= ln) lg sqrt abs arg Re Im conj; |z| and \overline{z}.

export class FormulaError extends Error {
  constructor(message, at) {
    super(message)
    this.name = 'FormulaError'
    this.at = at // where in the text, counted in characters
  }
}

// ---------------------------------------------------------------- reading
const FUNCS = ['sinh', 'cosh', 'tanh', 'sqrt', 'conj', 'sin', 'cos', 'tan', 'exp', 'abs', 'arg', 'log', 'ln', 'lg', 're', 'im']
const NAMES = [...FUNCS, 'pi', 'z', 'i', 'e']
const NAMES_C = [...NAMES, 'c']
const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ⁿ': 'n' }
// LaTeX commands that only space or size things
const SKIP = new Set(['left', 'right', 'big', 'Big', 'bigl', 'bigr', 'Bigl', 'Bigr', 'displaystyle', 'textstyle', 'quad', 'qquad', 'limits', 'nolimits'])
const CMD_FUNC = { sin: 'sin', cos: 'cos', tan: 'tan', sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', exp: 'exp', ln: 'ln', log: 'log', lg: 'lg', arg: 'arg', Re: 're', Im: 'im', operatornameRe: 're' }

// the text as a list of tokens: { k, v?, at }
//   k: num | name (z i e pi) | fn | op (+ - * / ^) | ( | ) | bar | lbar | rbar | frac | root | over
function tokens(src, names = NAMES) {
  const s = String(src ?? '')
  const out = []
  let i = 0
  const push = (k, v, at) => out.push({ k, v, at })
  // a run of letters: the longest known name at each place ("sinz" is sin z, "iz" is i z)
  const letters = (run, at) => {
    let j = 0
    while (j < run.length) {
      const rest = run.slice(j).toLowerCase()
      const name = names.find((n) => rest.startsWith(n))
      if (!name) {
        const ch = run[j]
        throw new FormulaError(ch.toLowerCase() === 'x' ? 'The variable here is z, not x.' : `I can't read “${ch}” here. ${names.includes('c') ? 'The letters here are z and c.' : 'The variable is z.'}`, at + j)
      }
      push(FUNCS.includes(name) ? 'fn' : 'name', name, at + j)
      j += name.length
    }
  }
  while (i < s.length) {
    const ch = s[i]
    const at = i
    if (/\s/.test(ch) || ch === '​' || ch === ' ') {
      i++
    } else if (/[0-9]/.test(ch) || ((ch === '.' || ch === ',') && /[0-9]/.test(s[i + 1] || ''))) {
      // a number; a comma between digits is a decimal comma ("{,}" is how LaTeX writes it)
      const m = /^[0-9]*(?:(?:\.|,|\{,\})[0-9]+)?/.exec(s.slice(i))
      const raw = m[0]
      push('num', raw.replace('{,}', '.').replace(',', '.'), at)
      i += raw.length
    } else if (/[a-zA-Z]/.test(ch)) {
      const m = /^[a-zA-Z]+/.exec(s.slice(i))
      letters(m[0], at)
      i += m[0].length
    } else if (ch === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i))
      if (!m) throw new FormulaError('A “\\” at the end has nothing after it.', at)
      const cmd = m[1]
      i += m[0].length
      if (SKIP.has(cmd) || /^[,;:! ]$/.test(cmd)) continue
      if (cmd === 'cdot' || cmd === 'times' || cmd === 'ast') push('op', '*', at)
      else if (cmd === 'div') push('op', '/', at)
      else if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') push('frac', null, at)
      else if (cmd === 'sqrt') push('root', null, at)
      else if (cmd === 'overline' || cmd === 'bar') push('over', null, at)
      else if (cmd === 'pi') push('name', 'pi', at)
      else if (cmd === 'lvert') push('lbar', null, at)
      else if (cmd === 'rvert') push('rbar', null, at)
      else if (cmd === 'vert' || cmd === 'mid' || cmd === '|') push('bar', null, at)
      else if (cmd === '{' || cmd === 'lbrack') push('(', null, at)
      else if (cmd === '}' || cmd === 'rbrack') push(')', null, at)
      else if (cmd === 'operatorname' || cmd === 'mathrm' || cmd === 'text' || cmd === 'mathit') {
        // \operatorname{Re}, \mathrm{i}: the letters inside are read as usual
        const g = /^\s*\{([a-zA-Z]*)\}/.exec(s.slice(i))
        if (!g) throw new FormulaError(`I can't read what follows “\\${cmd}”.`, at)
        letters(g[1], i)
        i += g[0].length
      } else if (CMD_FUNC[cmd]) push('fn', CMD_FUNC[cmd], at)
      else throw new FormulaError(`I don't know “\\${cmd}”.`, at)
    } else if ('+-*/^'.includes(ch)) {
      push('op', ch, at)
      i++
    } else if (ch === '−' || ch === '–') {
      push('op', '-', at)
      i++
    } else if (ch === '·' || ch === '×' || ch === '⋅') {
      push('op', '*', at)
      i++
    } else if (ch === '÷' || ch === ':') {
      push('op', '/', at)
      i++
    } else if (ch === '(' || ch === '[' || ch === '{') {
      push('(', ch, at)
      i++
    } else if (ch === ')' || ch === ']' || ch === '}') {
      push(')', ch, at)
      i++
    } else if (ch === '|') {
      // \left| opens and \right| closes; a bare bar is told apart while reading
      const before = s.slice(0, i)
      push(/\\left\s*$/.test(before) ? 'lbar' : /\\right\s*$/.test(before) ? 'rbar' : 'bar', null, at)
      i++
    } else if (ch === 'π') {
      push('name', 'pi', at)
      i++
    } else if (ch === '√') {
      push('fn', 'sqrt', at)
      i++
    } else if (SUPER[ch] != null) {
      // z² is z^2
      let digits = ''
      while (i < s.length && SUPER[s[i]] != null) digits += SUPER[s[i++]]
      if (!/^-?[0-9]+$/.test(digits)) throw new FormulaError('I can only read whole numbers as raised exponents. Write the power with ^.', at)
      push('op', '^', at)
      if (digits[0] === '-') {
        push('(', '(', at)
        push('op', '-', at)
        push('num', digits.slice(1), at)
        push(')', ')', at)
      } else push('num', digits, at)
    } else if (ch === '=') {
      throw new FormulaError('Write only the right-hand side, without “f(z) =”.', at)
    } else {
      throw new FormulaError(`I can't read “${ch}” here.`, at)
    }
  }
  return out
}

const num = (v, raw) => ({ t: 'num', v, raw: raw ?? null })
const bin = (t, a, b) => ({ t, a, b })
const fnOf = (name, a) => ({ t: 'fn', name, a })

// The formula as a tree:
//   { t: 'num', v } | { t: 'z' } | { t: 'i' } | { t: 'const', name: 'pi' | 'e' } | { t: 'neg', a }
//   { t: 'add' | 'sub' | 'mul' | 'div' | 'pow', a, b } | { t: 'fn', name, a }
// opts.c: the letter c is a second variable too (the iterations: z ↦ z² + c)
export function parse(src, { c = false } = {}) {
  // "f(z) = …" and "w = …" say the same as what follows; the start is blanked so places in the text stay true
  const text = String(src ?? '').replace(/^\s*(?:f\s*(?:\\left)?\(\s*z\s*(?:\\right)?\)|w)\s*=/, (m) => ' '.repeat(m.length))
  const toks = tokens(text, c ? NAMES_C : NAMES)
  if (!toks.length) throw new FormulaError('Type a function of z, for example $z^2 - 1$.', 0)
  let p = 0
  let bars = 0 // how many |...| are open: a bar then closes before it opens
  const peek = () => toks[p]
  const end = () => new FormulaError('Something is missing at the end.', text.length)
  const said = (tok) => (tok.k === 'op' ? tok.v : tok.k === 'num' ? tok.v : tok.k === 'name' || tok.k === 'fn' ? tok.v : tok.k === '(' || tok.k === ')' ? tok.v || tok.k : '|')
  const need = (k, what) => {
    const tok = peek()
    if (!tok) throw new FormulaError(what, text.length)
    if (tok.k !== k) throw new FormulaError(what, tok.at)
    p++
    return tok
  }
  // does a new factor start here (for a product written side by side)?
  const starts = (tok) => !!tok && (tok.k === 'num' || tok.k === 'name' || tok.k === 'fn' || tok.k === '(' || tok.k === 'frac' || tok.k === 'root' || tok.k === 'over' || tok.k === 'lbar' || (tok.k === 'bar' && bars === 0))

  function expr() {
    let a = term()
    for (;;) {
      const tok = peek()
      if (tok?.k === 'op' && (tok.v === '+' || tok.v === '-')) {
        p++
        if (!peek()) throw new FormulaError(`Something is missing after “${tok.v}”.`, text.length)
        a = bin(tok.v === '+' ? 'add' : 'sub', a, term())
      } else return a
    }
  }
  function term() {
    let a = unary()
    for (;;) {
      const tok = peek()
      if (tok?.k === 'op' && (tok.v === '*' || tok.v === '/')) {
        p++
        if (!peek()) throw new FormulaError(`Something is missing after “${tok.v}”.`, text.length)
        a = bin(tok.v === '*' ? 'mul' : 'div', a, unary())
      } else if (starts(tok)) a = bin('mul', a, power())
      else return a
    }
  }
  function unary() {
    const tok = peek()
    if (tok?.k === 'op' && (tok.v === '-' || tok.v === '+')) {
      p++
      if (!peek()) throw new FormulaError(`Something is missing after “${tok.v}”.`, text.length)
      const a = unary()
      return tok.v === '-' ? { t: 'neg', a } : a
    }
    return power()
  }
  // a ^ b, where b may carry its own sign and power: z^-2, 2^z^2 = 2^(z^2)
  function power() {
    const a = primary()
    const tok = peek()
    if (tok?.k === 'op' && tok.v === '^') {
      p++
      if (!peek()) throw new FormulaError('Something is missing after “^”.', text.length)
      return bin('pow', a, exponent())
    }
    return a
  }
  function exponent() {
    const tok = peek()
    if (tok?.k === 'op' && (tok.v === '-' || tok.v === '+')) {
      p++
      if (!peek()) throw end()
      const a = exponent()
      return tok.v === '-' ? { t: 'neg', a } : a
    }
    // one thing: a number, a letter or a bracket (z^2z is z^2 · z), with its own power after it
    const a = primary({ single: true })
    const nx = peek()
    if (nx?.k === 'op' && nx.v === '^') {
      p++
      if (!peek()) throw end()
      return bin('pow', a, exponent())
    }
    return a
  }
  // what a function without brackets takes: the factors right after it, up to the next + - or function
  // (sin 2z is sin(2z), sin z cos z is sin(z) · cos(z))
  function argument() {
    let a = unarySmall()
    for (;;) {
      const tok = peek()
      if (tok && tok.k !== 'fn' && starts(tok)) a = bin('mul', a, power())
      else return a
    }
  }
  function unarySmall() {
    const tok = peek()
    if (tok?.k === 'op' && tok.v === '-') {
      p++
      if (!peek()) throw end()
      return { t: 'neg', a: unarySmall() }
    }
    return power()
  }
  function group() {
    const open = need('(', 'A bracket is missing here.')
    if (!peek()) throw new FormulaError('A bracket is not closed.', open.at)
    const save = bars
    bars = 0
    const a = expr()
    bars = save
    const tok = peek()
    if (!tok || tok.k !== ')') throw new FormulaError('A bracket is not closed.', open.at)
    p++
    return a
  }
  function primary({ single = false } = {}) {
    const tok = peek()
    if (!tok) throw end()
    if (tok.k === 'num') {
      p++
      if (tok.v === '' || tok.v === '.') throw new FormulaError('This is not a number.', tok.at)
      return num(parseFloat(tok.v), tok.v)
    }
    if (tok.k === 'name') {
      p++
      return tok.v === 'z' ? { t: 'z' } : tok.v === 'i' ? { t: 'i' } : tok.v === 'c' ? { t: 'c' } : { t: 'const', name: tok.v }
    }
    if (tok.k === '(') return group()
    if (tok.k === 'frac') {
      p++
      return bin('div', group(), group())
    }
    if (tok.k === 'over') {
      p++
      return fnOf('conj', group())
    }
    if (tok.k === 'root') {
      p++
      // \sqrt[3]{z}: the n-th root
      if (peek()?.k === '(' && peek().v === '[') {
        const n = group()
        return bin('pow', group(), bin('div', num(1, '1'), n))
      }
      return fnOf('sqrt', peek()?.k === '(' ? group() : primary({ single: true }))
    }
    if (tok.k === 'lbar' || (tok.k === 'bar' && !single) || tok.k === 'bar') {
      p++
      if (!peek()) throw new FormulaError('A “|” is not closed.', tok.at)
      bars++
      const a = expr()
      bars--
      const close = peek()
      if (!close || (close.k !== 'bar' && close.k !== 'rbar')) throw new FormulaError('A “|” is not closed.', tok.at)
      p++
      return fnOf('abs', a)
    }
    if (tok.k === 'fn') {
      p++
      const nx = peek()
      if (!nx) throw new FormulaError(`“${tok.v}” needs something after it, for example ${tok.v} z.`, text.length)
      // sin^2 z is (sin z)^2
      if (nx.k === 'op' && nx.v === '^') {
        p++
        if (!peek()) throw end()
        const e = exponent()
        if (!peek()) throw new FormulaError(`“${tok.v}” needs something after it, for example ${tok.v} z.`, text.length)
        return bin('pow', fnOf(tok.v, peek().k === '(' ? group() : argument()), e)
      }
      return fnOf(tok.v, nx.k === '(' ? group() : single ? primary({ single: true }) : argument())
    }
    if (tok.k === ')') throw new FormulaError(p === 0 || toks[p - 1].k === '(' ? 'The brackets are empty.' : 'A bracket closes here that was never opened.', tok.at)
    if (tok.k === 'rbar') throw new FormulaError('A “|” closes here that was never opened.', tok.at)
    throw new FormulaError(p === 0 ? `A formula can't start with “${said(tok)}”.` : `Something is missing before “${said(tok)}”.`, tok.at)
  }

  const tree = expr()
  const left = peek()
  if (left) throw new FormulaError(left.k === ')' ? 'A bracket closes here that was never opened.' : left.k === 'bar' || left.k === 'rbar' ? 'A “|” closes here that was never opened.' : `I can't read “${said(left)}” here.`, left.at)
  return tree
}

// does the formula use z at all?
export const usesZ = (n) => !!n && (n.t === 'z' || usesZ(n.a) || usesZ(n.b))

// ---------------------------------------------------------------- writing it back
const isSum = (n) => n.t === 'add' || n.t === 'sub'
const atom = (n) => n.t === 'num' || n.t === 'z' || n.t === 'c' || n.t === 'i' || n.t === 'const'
const TEX_FN = { sin: '\\sin', cos: '\\cos', tan: '\\tan', sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\ln', lg: '\\lg', arg: '\\arg', re: '\\operatorname{Re}', im: '\\operatorname{Im}' }
const texNum = (n) => (n.raw != null ? String(n.raw) : String(n.v)).replace('.', '{,}')

// LaTeX that shows how the formula was understood (fractions as fractions, products side by side)
// the letters z and c are shown as (a sequence on the real line reads x and r): named({ z: 'x', c: 'r' }, () => toTex(t))
let VAR = { z: 'z', c: 'c' }
export function named(names, f) {
  const old = VAR
  VAR = { ...old, ...names }
  try {
    return f()
  } finally {
    VAR = old
  }
}
export function toTex(n) {
  const paren = (m) => `\\left(${toTex(m)}\\right)`
  switch (n.t) {
    case 'num':
      return texNum(n)
    case 'z':
      return VAR.z
    case 'c':
      return VAR.c
    case 'i':
      return 'i'
    case 'const':
      return n.name === 'pi' ? '\\pi' : 'e'
    case 'neg':
      return '-' + (isSum(n.a) || n.a.t === 'neg' ? paren(n.a) : toTex(n.a))
    case 'add':
      return `${toTex(n.a)}+${n.b.t === 'neg' ? paren(n.b) : toTex(n.b)}`
    case 'sub':
      return `${toTex(n.a)}-${isSum(n.b) || n.b.t === 'neg' ? paren(n.b) : toTex(n.b)}`
    case 'mul': {
      const side = (m) => (isSum(m) || m.t === 'neg' ? paren(m) : toTex(m))
      const a = side(n.a)
      const b = side(n.b)
      // a number, a fraction or a power of a number after a factor needs the dot: 2 · 3, z · 2^z
      const first = (m) => (m.t === 'mul' || m.t === 'pow' ? first(m.a) : m)
      const last = (m) => (m.t === 'mul' ? last(m.b) : m)
      const dot = first(n.b).t === 'num' || n.b.t === 'div' || (last(n.a).t === 'fn' && !['abs', 'conj', 'sqrt', 'exp'].includes(last(n.a).name))
      return dot ? `${a}\\cdot ${b}` : `${a}${/[a-zA-Z]$/.test(a) && /^[a-zA-Z]/.test(b) ? ' ' : ''}${b}`
    }
    case 'div':
      return `\\frac{${toTex(n.a)}}{${toTex(n.b)}}`
    case 'pow': {
      const base = atom(n.a) && !(n.a.t === 'num' && n.a.v < 0) ? toTex(n.a) : n.a.t === 'fn' && (n.a.name === 'abs' || n.a.name === 'conj') ? toTex(n.a) : paren(n.a)
      return `${base}^{${toTex(n.b)}}`
    }
    case 'fn': {
      const a = toTex(n.a)
      if (n.name === 'abs') return `\\left|${a}\\right|`
      if (n.name === 'conj') return `\\overline{${a}}`
      if (n.name === 'sqrt') return `\\sqrt{${a}}`
      if (n.name === 'exp') return `e^{${a}}`
      return atom(n.a) ? `${TEX_FN[n.name]} ${a}` : `${TEX_FN[n.name]}\\left(${a}\\right)`
    }
  }
  return ''
}

const SUP = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '-': '⁻' }
// one line of plain text for labels and screen readers: (z² − 1) / (z² + 1)
export function toText(n) {
  const paren = (m) => `(${toText(m)})`
  switch (n.t) {
    case 'num':
      return (n.raw != null ? String(n.raw) : String(n.v)).replace('.', ',')
    case 'z':
      return VAR.z
    case 'c':
      return VAR.c
    case 'i':
      return 'i'
    case 'const':
      return n.name === 'pi' ? 'π' : 'e'
    case 'neg':
      return '−' + (isSum(n.a) || n.a.t === 'neg' ? paren(n.a) : toText(n.a))
    case 'add':
      return `${toText(n.a)} + ${n.b.t === 'neg' ? paren(n.b) : toText(n.b)}`
    case 'sub':
      return `${toText(n.a)} − ${isSum(n.b) || n.b.t === 'neg' ? paren(n.b) : toText(n.b)}`
    case 'mul': {
      const side = (m) => (isSum(m) || m.t === 'neg' || m.t === 'div' ? paren(m) : toText(m))
      const first = (m) => (m.t === 'mul' || m.t === 'pow' ? first(m.a) : m)
      const last = (m) => (m.t === 'mul' ? last(m.b) : m)
      const dot = first(n.b).t === 'num' || (last(n.a).t === 'fn' && !['abs', 'conj'].includes(last(n.a).name))
      const a = side(n.a)
      const b = side(n.b)
      // "i Im z", "z sin z": a word after a letter needs air; "2iz" does not
      return dot ? `${a} · ${b}` : `${a}${/[a-zA-Zπ]$/.test(a) && /^[a-zA-Z]{2}/.test(b) ? ' ' : ''}${b}`
    }
    case 'div': {
      const side = (m) => (isSum(m) || m.t === 'neg' || m.t === 'div' || m.t === 'mul' ? paren(m) : toText(m))
      return `${side(n.a)} / ${side(n.b)}`
    }
    case 'pow': {
      const base = atom(n.a) && !(n.a.t === 'num' && n.a.v < 0) ? toText(n.a) : n.a.t === 'fn' && n.a.name === 'abs' ? toText(n.a) : paren(n.a)
      const whole = n.b.t === 'num' && /^[0-9]+$/.test(String(n.b.raw ?? n.b.v)) ? String(n.b.raw ?? n.b.v) : n.b.t === 'neg' && n.b.a.t === 'num' && /^[0-9]+$/.test(String(n.b.a.raw ?? n.b.a.v)) ? '-' + String(n.b.a.raw ?? n.b.a.v) : null
      if (whole != null) return base + [...whole].map((c) => SUP[c]).join('')
      if (n.b.t === 'z' || n.b.t === 'i') return base + (n.b.t === 'z' ? 'ᶻ' : 'ⁱ')
      return `${base}^${atom(n.b) ? toText(n.b) : paren(n.b)}`
    }
    case 'fn': {
      const a = toText(n.a)
      if (n.name === 'abs') return `|${a}|`
      if (n.name === 'conj') return `conj(${a})`
      if (n.name === 'sqrt') return `√${atom(n.a) ? a : `(${a})`}`
      if (n.name === 'exp') return n.a.t === 'z' ? 'eᶻ' : `e^${atom(n.a) ? a : `(${a})`}`
      const name = { re: 'Re', im: 'Im', log: 'ln' }[n.name] || n.name
      return atom(n.a) ? `${name} ${a}` : `${name}(${a})`
    }
  }
  return ''
}

// ---------------------------------------------------------------- working it out
// Every part of the tree owns two rows of numbers (real and imaginary parts) and a step that fills them from the
// rows of its own parts, so a whole row of the picture is worked out without making one object per point.
const cosh = Math.cosh
const sinh = Math.sinh

function buildNode(n, N, input, cin = null) {
  const leaf = (re, im) => {
    const out = { re: new Float64Array(N).fill(re), im: new Float64Array(N).fill(im), run() {}, k: [re, im] }
    return out
  }
  if (n.t === 'num') return leaf(n.v, 0)
  if (n.t === 'i') return leaf(0, 1)
  if (n.t === 'const') return leaf(n.name === 'pi' ? Math.PI : Math.E, 0)
  if (n.t === 'z') return input
  if (n.t === 'c') return cin || leaf(0, 0)
  const out = { re: new Float64Array(N), im: new Float64Array(N), run: null, k: null }
  const R = out.re
  const I = out.im
  if (n.t === 'neg') {
    const a = buildNode(n.a, N, input, cin)
    out.run = (m) => {
      a.run(m)
      const ar = a.re, ai = a.im
      for (let j = 0; j < m; j++) {
        R[j] = -ar[j]
        I[j] = -ai[j]
      }
    }
    return out
  }
  if (n.t === 'fn') {
    const a = buildNode(n.a, N, input, cin)
    const each = FN[n.name]
    out.run = (m) => {
      a.run(m)
      each(a.re, a.im, R, I, m)
    }
    return out
  }
  const a = buildNode(n.a, N, input, cin)
  const b = buildNode(n.b, N, input, cin)
  if (n.t === 'add' || n.t === 'sub') {
    const s = n.t === 'add' ? 1 : -1
    out.run = (m) => {
      a.run(m)
      b.run(m)
      const ar = a.re, ai = a.im, br = b.re, bi = b.im
      for (let j = 0; j < m; j++) {
        R[j] = ar[j] + s * br[j]
        I[j] = ai[j] + s * bi[j]
      }
    }
  } else if (n.t === 'mul') {
    out.run = (m) => {
      a.run(m)
      b.run(m)
      const ar = a.re, ai = a.im, br = b.re, bi = b.im
      for (let j = 0; j < m; j++) {
        const x = ar[j], y = ai[j], u = br[j], v = bi[j]
        R[j] = x * u - y * v
        I[j] = x * v + y * u
      }
    }
  } else if (n.t === 'div') {
    out.run = (m) => {
      a.run(m)
      b.run(m)
      const ar = a.re, ai = a.im, br = b.re, bi = b.im
      for (let j = 0; j < m; j++) {
        const x = ar[j], y = ai[j], u = br[j], v = bi[j], d = u * u + v * v
        R[j] = (x * u + y * v) / d
        I[j] = (y * u - x * v) / d
      }
    }
  } else if (n.t === 'pow') {
    const whole = b.k && b.k[1] === 0 && Number.isInteger(b.k[0]) && Math.abs(b.k[0]) <= 64 ? b.k[0] : null
    if (whole != null) {
      // a whole power is repeated multiplication: exact, and with no cut along the negative axis
      const e = Math.abs(whole)
      out.run = (m) => {
        a.run(m)
        const ar = a.re, ai = a.im
        for (let j = 0; j < m; j++) {
          let x = ar[j], y = ai[j], pr = 1, pi = 0
          for (let q = e; q > 0; q >>= 1) {
            if (q & 1) {
              const t = pr * x - pi * y
              pi = pr * y + pi * x
              pr = t
            }
            const t = x * x - y * y
            y = 2 * x * y
            x = t
          }
          if (whole < 0) {
            const d = pr * pr + pi * pi
            pr = pr / d
            pi = -pi / d
          }
          R[j] = pr
          I[j] = pi
        }
      }
    } else {
      // a^b = e^(b Log a), with the principal logarithm; 0^b is 0 when Re b > 0
      out.run = (m) => {
        a.run(m)
        b.run(m)
        const ar = a.re, ai = a.im, br = b.re, bi = b.im
        for (let j = 0; j < m; j++) {
          const x = ar[j], y = ai[j], u = br[j], v = bi[j]
          if (x === 0 && y === 0) {
            R[j] = u > 0 ? 0 : u === 0 && v === 0 ? 1 : Infinity
            I[j] = 0
            continue
          }
          const lr = 0.5 * Math.log(x * x + y * y), li = Math.atan2(y, x)
          const er = u * lr - v * li, ei = u * li + v * lr, s = Math.exp(er)
          R[j] = s * Math.cos(ei)
          I[j] = s * Math.sin(ei)
        }
      }
    }
  }
  return out
}

// each function, a row at a time: (a.re, a.im) -> (R, I)
const FN = {
  exp(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const s = Math.exp(ar[j]), y = ai[j]
      R[j] = s * Math.cos(y)
      I[j] = s * Math.sin(y)
    }
  },
  ln(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      R[j] = 0.5 * Math.log(x * x + y * y)
      I[j] = Math.atan2(y, x)
    }
  },
  lg(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      R[j] = (0.5 * Math.log(x * x + y * y)) / Math.LN10
      I[j] = Math.atan2(y, x) / Math.LN10
    }
  },
  sqrt(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j], r = Math.hypot(x, y)
      // the principal root: its real part is never negative
      const p = Math.sqrt((r + Math.abs(x)) / 2)
      const q = p === 0 ? 0 : Math.abs(y) / (2 * p)
      if (x >= 0) {
        R[j] = p
        I[j] = y < 0 ? -q : q
      } else {
        R[j] = q
        I[j] = y < 0 ? -p : p
      }
    }
  },
  sin(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      R[j] = Math.sin(x) * cosh(y)
      I[j] = Math.cos(x) * sinh(y)
    }
  },
  cos(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      R[j] = Math.cos(x) * cosh(y)
      I[j] = -Math.sin(x) * sinh(y)
    }
  },
  tan(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      // tan(x + iy) = (sin 2x + i sinh 2y) / (cos 2x + cosh 2y); far from the axis it is ±i
      if (Math.abs(y) > 20) {
        R[j] = 0
        I[j] = y > 0 ? 1 : -1
        continue
      }
      const d = Math.cos(2 * x) + cosh(2 * y)
      R[j] = Math.sin(2 * x) / d
      I[j] = sinh(2 * y) / d
    }
  },
  sinh(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      R[j] = sinh(x) * Math.cos(y)
      I[j] = cosh(x) * Math.sin(y)
    }
  },
  cosh(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      R[j] = cosh(x) * Math.cos(y)
      I[j] = sinh(x) * Math.sin(y)
    }
  },
  tanh(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      const x = ar[j], y = ai[j]
      if (Math.abs(x) > 20) {
        R[j] = x > 0 ? 1 : -1
        I[j] = 0
        continue
      }
      const d = cosh(2 * x) + Math.cos(2 * y)
      R[j] = sinh(2 * x) / d
      I[j] = Math.sin(2 * y) / d
    }
  },
  abs(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      R[j] = Math.hypot(ar[j], ai[j])
      I[j] = 0
    }
  },
  arg(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      R[j] = Math.atan2(ai[j], ar[j])
      I[j] = 0
    }
  },
  re(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      R[j] = ar[j]
      I[j] = 0
    }
  },
  im(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      R[j] = ai[j]
      I[j] = 0
    }
  },
  conj(ar, ai, R, I, m) {
    for (let j = 0; j < m; j++) {
      R[j] = ar[j]
      I[j] = -ai[j]
    }
  },
}
FN.log = FN.ln

const CHUNK = 4096
// A tree made ready to run.
//   at(x, y)                       the value at one point, [re, im]
//   many(xs, ys, n, outRe, outIm)  the values at n points, written into the two rows given
export function compile(tree) {
  const make = (N) => {
    const input = { re: new Float64Array(N), im: new Float64Array(N), run() {}, k: null }
    const cin = { re: new Float64Array(N), im: new Float64Array(N), run() {}, k: null }
    return { input, cin, root: buildNode(tree, N, input, cin) }
  }
  const one = make(1)
  let rows = null
  return {
    tree,
    at(x, y) {
      one.input.re[0] = x
      one.input.im[0] = y
      one.root.run(1)
      return [one.root.re[0], one.root.im[0]]
    },
    // with a second variable c: z and c at n points each (an iteration step for a whole row at once)
    many2(xs, ys, cr, ci, n, outRe, outIm) {
      if (!rows) rows = make(CHUNK)
      const { input, cin, root } = rows
      for (let o = 0; o < n; o += CHUNK) {
        const m = Math.min(CHUNK, n - o)
        input.re.set(xs.subarray(o, o + m))
        input.im.set(ys.subarray(o, o + m))
        cin.re.set(cr.subarray(o, o + m))
        cin.im.set(ci.subarray(o, o + m))
        root.run(m)
        outRe.set(root.re.subarray(0, m), o)
        outIm.set(root.im.subarray(0, m), o)
      }
    },
    many(xs, ys, n, outRe, outIm) {
      if (!rows) rows = make(CHUNK)
      const { input, root } = rows
      for (let o = 0; o < n; o += CHUNK) {
        const m = Math.min(CHUNK, n - o)
        if (root !== input) {
          input.re.set(xs.subarray(o, o + m))
          input.im.set(ys.subarray(o, o + m))
          root.run(m)
        }
        const sr = root === input ? xs.subarray(o, o + m) : root.re.subarray(0, m)
        const si = root === input ? ys.subarray(o, o + m) : root.im.subarray(0, m)
        outRe.set(sr, o)
        outIm.set(si, o)
      }
    },
  }
}

// the derivative at a point, from two nearby values (a function of z that can be differentiated has the same
// derivative in every direction, so one direction is enough)
export function derivative(fn, x, y, scale = 1) {
  const h = 1e-5 * Math.max(scale, 1e-9)
  const a = fn.at(x + h, y)
  const b = fn.at(x - h, y)
  return [(a[0] - b[0]) / (2 * h), (a[1] - b[1]) / (2 * h)]
}

// ---------------------------------------------------------------- zeros and poles
// How many times the values of f turn around 0 on a small circle around c: +n at a zero of order n, −n at a pole
// of order n, 0 where there is neither. null when the count is not a whole number (a branch point, a wild point).
export function winding(fn, cx, cy, rad, steps = 96) {
  let total = 0
  let prev = null
  let first = null
  for (let s = 0; s <= steps; s++) {
    const t = (2 * Math.PI * (s % steps)) / steps
    const w = fn.at(cx + rad * Math.cos(t), cy + rad * Math.sin(t))
    if (!isFinite(w[0]) || !isFinite(w[1]) || (w[0] === 0 && w[1] === 0)) return null
    const a = Math.atan2(w[1], w[0])
    if (prev != null) {
      let d = a - prev
      if (d > Math.PI) d -= 2 * Math.PI
      else if (d < -Math.PI) d += 2 * Math.PI
      // a jump of nearly half a turn between two samples: the count can't be trusted
      if (Math.abs(d) > 2.6) return null
      total += d
    } else first = a
    prev = a
  }
  void first
  const n = total / (2 * Math.PI)
  return Math.abs(n - Math.round(n)) < 0.05 ? Math.round(n) : null
}

// The zeros and poles inside a view { cx, cy, r } (a square of half-width r around the centre).
// Newton's method from a grid of starting points, on f for zeros and on 1/f for poles; every point it settles on
// is then checked by counting the turns of f around it, which also gives its order.
export function findZerosPoles(fn, view, { grid = 26, max = 40 } = {}) {
  const { cx, cy, r } = view
  const n = grid * grid
  const hx = 1e-6 * r
  const xs = new Float64Array(n), ys = new Float64Array(n)
  const fr = new Float64Array(n), fi = new Float64Array(n), gr = new Float64Array(n), gi = new Float64Array(n), tx = new Float64Array(n)
  const found = { zeros: [], poles: [] }
  for (const kind of ['zeros', 'poles']) {
    for (let a = 0; a < grid; a++)
      for (let b = 0; b < grid; b++) {
        // a little off the lattice, so a start never sits exactly on an axis of symmetry
        xs[a * grid + b] = cx - 1.15 * r + ((a + 0.37) * 2.3 * r) / grid
        ys[a * grid + b] = cy - 1.15 * r + ((b + 0.61) * 2.3 * r) / grid
      }
    const alive = new Uint8Array(n).fill(1)
    for (let it = 0; it < 48; it++) {
      fn.many(xs, ys, n, fr, fi)
      for (let j = 0; j < n; j++) tx[j] = xs[j] + hx
      fn.many(tx, ys, n, gr, gi)
      let moving = 0
      for (let j = 0; j < n; j++) {
        if (!alive[j]) continue
        let ur = fr[j], ui = fi[j], vr = gr[j], vi = gi[j]
        if (kind === 'poles') {
          // Newton on 1/f
          let d = ur * ur + ui * ui
          ;[ur, ui] = [ur / d, -ui / d]
          d = vr * vr + vi * vi
          ;[vr, vi] = [vr / d, -vi / d]
        }
        const dr = (vr - ur) / hx, di = (vi - ui) / hx, dd = dr * dr + di * di
        if (!isFinite(ur) || !isFinite(ui) || !isFinite(dd) || dd === 0) {
          // exactly on the point already (f is 0, or 1/f is 0)
          if (!(ur === 0 && ui === 0)) alive[j] = 0
          continue
        }
        const sx = (ur * dr + ui * di) / dd, sy = (ui * dr - ur * di) / dd
        xs[j] -= sx
        ys[j] -= sy
        if (Math.abs(xs[j] - cx) > 3 * r || Math.abs(ys[j] - cy) > 3 * r || !isFinite(xs[j]) || !isFinite(ys[j])) alive[j] = 0
        else if (Math.hypot(sx, sy) > 1e-12 * r) moving++
      }
      if (!moving) break
    }
    const list = found[kind]
    for (let j = 0; j < n && list.length < max; j++) {
      if (!alive[j]) continue
      const x = xs[j], y = ys[j]
      if (Math.abs(x - cx) > 1.02 * r || Math.abs(y - cy) > 1.02 * r) continue
      if (list.some((q) => Math.hypot(q.re - x, q.im - y) < 2e-3 * r)) continue
      const turns = winding(fn, x, y, 1e-3 * r)
      if (turns == null || turns === 0 || turns > 0 !== (kind === 'zeros')) continue
      const order = Math.abs(turns)
      const [px, py] = polish(fn, x, y, order, kind === 'poles', r)
      list.push({ re: tidy(px, r), im: tidy(py, r), order })
    }
    list.sort((p, q) => p.re - q.re || p.im - q.im)
  }
  return found
}
// A point of order n is reached slowly by plain Newton steps; steps n times as long settle on it at full speed.
function polish(fn, x, y, order, pole, r) {
  // the distance for the slope shrinks with the steps, so a triple pole is found as exactly as a simple one
  let h = 1e-6 * r
  for (let it = 0; it < 16; it++) {
    // the slope from both sides: a one-sided one stalls short of a double zero
    let u = fn.at(x, y), v = fn.at(x + h, y), b = fn.at(x - h, y)
    if (pole) {
      const inv = (w) => {
        const d = w[0] * w[0] + w[1] * w[1]
        return [w[0] / d, -w[1] / d]
      }
      u = inv(u)
      v = inv(v)
      b = inv(b)
    }
    const dr = (v[0] - b[0]) / (2 * h), di = (v[1] - b[1]) / (2 * h), dd = dr * dr + di * di
    if (!isFinite(dd) || dd === 0 || !isFinite(u[0]) || !isFinite(u[1])) break
    const sx = (order * (u[0] * dr + u[1] * di)) / dd, sy = (order * (u[1] * dr - u[0] * di)) / dd
    if (!isFinite(sx) || !isFinite(sy) || Math.hypot(sx, sy) > 1e-3 * r) break
    x -= sx
    y -= sy
    h = Math.min(1e-6 * r, Math.max(1e-10 * r, 0.01 * Math.hypot(sx, sy)))
    if (Math.hypot(sx, sy) < 1e-13 * r) break
  }
  return [x, y]
}
// a value within the error of the search of a round number (to four decimals) is that round number
const tidy = (v, r) => {
  const q = Math.round(v * 1e4) / 1e4
  return Math.abs(q - v) < 1e-8 * Math.max(1, r) ? q + 0 : v
}

// ---------------------------------------------------------------- numbers in words
const MINUS = '−'
// 1.5 -> "1,5": at most `places` decimals, no trailing zeros
export function fmtNum(v, places = 2, { fixed = false } = {}) {
  if (Number.isNaN(v)) return 'undefined'
  if (!isFinite(v)) return (v < 0 ? MINUS : '') + '∞'
  const a = Math.abs(v)
  let s
  if (a >= 1e6 || (a > 0 && a < 0.5 * 10 ** -places)) {
    if (a < 1e-12) s = fixed ? (0).toFixed(places) : '0'
    else {
      const [m, e] = a.toExponential(2).split('e')
      s = `${m.replace(/\.?0+$/, '')} · 10${[...String(+e)].map((c) => SUP[c]).join('')}`
    }
  } else {
    s = a.toFixed(places)
    if (!fixed && s.includes('.')) s = s.replace(/\.?0+$/, '')
  }
  const zero = /^[0.]*$/.test(s)
  return (v < 0 && !zero ? MINUS : '') + s.replace('.', ',')
}
// a complex number as a + bi: "1,26 + 1,63i", "−i", "2", "0"
export function fmtComplex(re, im, places = 2, opts = {}) {
  if (Number.isNaN(re) || Number.isNaN(im)) return 'undefined'
  if (!isFinite(re) || !isFinite(im)) return '∞'
  if (opts.fixed) return `${fmtNum(re, places, opts)} ${im < 0 && fmtNum(im, places, opts)[0] === MINUS ? MINUS : '+'} ${fmtNum(Math.abs(im), places, opts)}i`
  const eps = 0.5 * 10 ** -places
  const hasRe = Math.abs(re) >= eps
  const hasIm = Math.abs(im) >= eps
  if (!hasIm) return fmtNum(hasRe ? re : 0, places)
  const one = Math.abs(Math.abs(im) - 1) < eps
  const imPart = (one ? '' : fmtNum(Math.abs(im), places)) + 'i'
  if (!hasRe) return (im < 0 ? MINUS : '') + imPart
  return `${fmtNum(re, places)} ${im < 0 ? MINUS : '+'} ${imPart}`
}

// ---------------------------------------------------------------- the colour of a direction
// Colours are worked out in OKLCH, so every direction is equally light and none turns muddy: a number in the
// direction of +1 is the Mathematics blue, −1 amber, i pink, −i green. 64 steps of lightness per direction carry
// the bands of the modulus. Returns a Uint8Array of 360 × 64 × 3 (r, g, b).
export const LUT_STEPS = 64
export function phaseLut(dark = false) {
  const n = 360, m = LUT_STEPS
  const out = new Uint8Array(n * m * 3)
  const gamma = (v) => {
    const c = Math.min(1, Math.max(0, v))
    return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055))
  }
  const linear = (L, c, h) => {
    const A = c * Math.cos(h), B = c * Math.sin(h)
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
    const mm = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
    return [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s]
  }
  for (let h = 0; h < n; h++) {
    const hr = ((265 + h) * Math.PI) / 180
    // yellows need to be lighter and a little stronger than the rest to stay yellow
    const warm = Math.max(0, Math.cos(hr - (95 * Math.PI) / 180))
    for (let j = 0; j < m; j++) {
      // a little deeper than a pastel, so the bands read as depth (dark start, light end of each doubling)
      const L = dark ? 0.46 + 0.06 * warm + (0.2 * j) / (m - 1) : 0.71 + 0.05 * warm + (0.18 * j) / (m - 1)
      let c = dark ? 0.125 + 0.03 * warm : 0.12 + 0.045 * warm
      let q = linear(L, c, hr)
      // a colour the screen can't show is made greyer until it can
      while (c > 0.01 && (Math.min(q[0], q[1], q[2]) < 0 || Math.max(q[0], q[1], q[2]) > 1)) {
        c *= 0.94
        q = linear(L, c, hr)
      }
      const o = (h * m + j) * 3
      out[o] = gamma(q[0])
      out[o + 1] = gamma(q[1])
      out[o + 2] = gamma(q[2])
    }
  }
  return out
}
// which of the 360 directions an argument is
export const hueIndex = (arg) => ((Math.round((arg * 180) / Math.PI) % 360) + 360) % 360

// Paints values into pixels (r, g, b, a per value): the colour is the direction, the lightness steps up once per
// doubling of the modulus (bands), and a thin darker line marks every 30° of direction (lines).
export function shade(re, im, n, pixels, offset, lut, { bands = true, lines = true } = {}) {
  const m = LUT_STEPS
  const step = Math.PI / 6
  let p = offset
  for (let j = 0; j < n; j++) {
    const x = re[j], y = im[j]
    const mod = Math.sqrt(x * x + y * y)
    if (Number.isNaN(mod)) {
      // no value here: left empty
      pixels[p] = pixels[p + 1] = pixels[p + 2] = 128
      pixels[p + 3] = 0
      p += 4
      continue
    }
    const arg = Math.atan2(y, x)
    let t = 0.55
    if (bands && mod > 0 && mod < Infinity) {
      const lg = Math.log2(mod)
      t = lg - Math.floor(lg)
    }
    let q = t * (m - 1)
    if (lines) {
      const a = arg / step
      const e = Math.abs(a - Math.round(a))
      if (e < 0.03) q -= 22 * (1 - e / 0.03)
    }
    const k = q < 0 ? 0 : q > m - 1 ? m - 1 : q | 0
    const o = (hueIndex(arg) * m + k) * 3
    pixels[p] = lut[o]
    pixels[p + 1] = lut[o + 1]
    pixels[p + 2] = lut[o + 2]
    pixels[p + 3] = 255
    p += 4
  }
}
// The same for a patch of W × rows values laid out row by row, with the lines and band edges smoothed over one
// pixel: how far a pixel is from a line is measured in pixels (from its neighbours), so every line is equally thin
// whatever the zoom, and where lines or bands crowd closer than the pixels can show (next to a zero or a pole)
// they fade out instead of turning into noise.
// k: samples per CSS pixel (lines are about 1.2 CSS pixels wide whatever the sampling)
// night: the Night look (lines of light on black) with the dark lut
export function shadeGrid(re, im, W, rows, pixels, lut, { bands = true, lines = true, k: kpx = 1, night = false } = {}) {
  const m = LUT_STEPS
  const n = W * rows
  const A = (shadeGrid.a && shadeGrid.a.length >= n) ? shadeGrid.a : (shadeGrid.a = new Float64Array(n))
  const L = (shadeGrid.l && shadeGrid.l.length >= n) ? shadeGrid.l : (shadeGrid.l = new Float64Array(n))
  for (let j = 0; j < n; j++) {
    const x = re[j], y = im[j]
    A[j] = Math.atan2(y, x) / (Math.PI / 6) // in lines: a line at every whole number
    L[j] = Math.log2(Math.sqrt(x * x + y * y)) // in bands
  }
  const wrapD = (d) => {
    // a step in direction across ±π is short the other way round (12 lines make a turn)
    d = Math.abs(d)
    return d > 6 ? 12 - d : d
  }
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < W; i++) {
      const o = j * W + i
      const p = o * 4
      const x = re[o], y = im[o]
      const mod = Math.sqrt(x * x + y * y)
      if (Number.isNaN(mod)) {
        pixels[p] = pixels[p + 1] = pixels[p + 2] = 128
        pixels[p + 3] = 0
        continue
      }
      const ox = i < W - 1 ? o + 1 : o - 1
      const oy = j < rows - 1 ? o + W : o - W
      const a = A[o]
      // how many lines and bands one pixel spans here
      let dA = Math.max(wrapD(A[ox] - a), oy >= 0 ? wrapD(A[oy] - a) : 0) * kpx
      let dL = Math.max(Math.abs(L[ox] - L[o]), oy >= 0 ? Math.abs(L[oy] - L[o]) : 0) * kpx
      if (!Number.isFinite(dA)) dA = 1
      if (!Number.isFinite(dL)) dL = 1
      if (night) {
        // Night: a black ground with a faint wash of the colour, and the phase lines and band edges as thin lines
        // of light (the bright end of the lut), fading where they crowd
        let glow = 0
        if (lines && dA < 0.45) {
          const e = Math.abs(a - Math.round(a)) / (dA > 0 ? dA : 1e-9)
          let cov = 1.1 - e
          if (cov > 0) glow += Math.min(1, cov) * (dA > 0.25 ? (0.45 - dA) / 0.2 : 1)
        }
        if (bands && dL < 0.45 && mod > 0 && mod < Infinity) {
          const lg = L[o]
          const e = Math.abs(lg - Math.round(lg)) / (dL > 0 ? dL : 1e-9)
          let cov = 1.1 - e
          if (cov > 0) glow += 0.6 * Math.min(1, cov) * (dL > 0.25 ? (0.45 - dL) / 0.2 : 1)
        }
        const wash = lines || bands ? 0.09 : 0.34
        const f = wash + (1 - wash) * Math.min(1, glow)
        const c = (hueIndex(Math.atan2(y, x)) * m + m - 1) * 3
        pixels[p] = lut[c] * f
        pixels[p + 1] = lut[c + 1] * f
        pixels[p + 2] = lut[c + 2] * f
        pixels[p + 3] = 255
        continue
      }
      let t = 0.55
      if (bands && mod > 0 && mod < Infinity) {
        const lg = L[o]
        const f = lg - Math.floor(lg)
        // the bright end of a band falls to the dark start of the next over one pixel, not in a jagged step
        const u = dL > 0 ? (1 - f) / dL : 9
        t = u < 1 ? f * u : f
        // bands closer than three pixels fade to the middle
        const fade = dL < 0.18 ? 1 : dL > 0.4 ? 0 : (0.4 - dL) / 0.22
        t = 0.55 + (t - 0.55) * fade
      }
      let q = t * (m - 1)
      if (lines && dA < 0.45) {
        const e = Math.abs(a - Math.round(a)) // in lines
        const px = dA > 0 ? e / dA : 9 // in pixels
        let cov = 1.2 - px // about 1.4 CSS pixels wide, with a soft edge
        if (cov > 0) {
          if (cov > 1) cov = 1
          if (dA > 0.25) cov *= (0.45 - dA) / 0.2
          q -= 24 * cov
        }
      }
      const k = q < 0 ? 0 : q > m - 1 ? m - 1 : q | 0
      const c = (hueIndex(Math.atan2(y, x)) * m + k) * 3
      pixels[p] = lut[c]
      pixels[p + 1] = lut[c + 1]
      pixels[p + 2] = lut[c + 2]
      pixels[p + 3] = 255
    }
  }
}
// the colour of one direction as CSS, at the middle lightness
export function phaseColour(lut, arg) {
  const o = (hueIndex(arg) * LUT_STEPS + 36) * 3
  return `rgb(${lut[o]}, ${lut[o + 1]}, ${lut[o + 2]})`
}

// the step between axis marks for a view of half-width r: 1, 2 or 5 times a power of ten, about four per side
export function tickStep(r) {
  const raw = r / 2.6
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p
}
