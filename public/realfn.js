// A function of one real variable, read as a student types it: "2t + 1", "v = 5 - 9,81t", "f(x) = x²/2", "√(x)",
// "sin(30°)", "x = 3", or a little LaTeX (\frac{1}{x}, \sqrt{x}). For the graphs of public/figure.js and the graph
// builder (public/graphui.js). Plain JavaScript, no DOM and no eval: shared by the page, the Worker and the grader.
//
//   read('v = 2t', 't')  -> { name: 'v', at(t), tex, vertical: null }, or throws a RealError that says what is wrong
//   read('v_0 + a t', 't', 'v', { v_0: 2, a: 1.2 })  letters with a value (the graph builder's sliders)
//   read('s = 5t^2', 's', 't')  the letter of the vertical axis varies: { turn(t), vertical: NaN }, or an ordinary
//                               function when it is a straight line
//
// The letter that varies is the quantity of the horizontal axis (varOf); x works too, unless x is what the vertical
// axis shows. ln is the natural logarithm, lg and log the one in base 10; angles are in radians, or degrees with °.
//
// The last argument of read (own) is what the task adds to that, see ownOf(): in physics the letters that are units
// (public/units.js, the calculator's own rules), and what the student has set in the answer, x_2(t) := 5m − 2m/s·t. A
// function with units is worked out in the SI and comes out in the numbers of the axes.

import { scan } from './units.js'
import { quantityOf } from './quantities.js'
import { accumulate, boundIn, derivativeAt, integralAt, integrate, limitsAt } from './calculus.js'
import { casesAt, hasCases, plainCases, stands, stretches, within, withoutCases } from './cases.js'
import { turnsOf } from './planecurve.js'
import { NONE, axisUnit, constantSize, letterFor, sameDim, unitFor, unitSize } from './unitsize.js'

// soft: nothing is wrong yet, the formula only isn't finished, so the page says it calmly
export class RealError extends Error {
  constructor(message, at = 0, soft = false) {
    super(message)
    this.name = 'RealError'
    this.at = at
    this.soft = soft
  }
}
const unfinished = (message, at) => new RealError(message, at, true)
// how a command looks to whoever typed it: no message ever shows LaTeX
const SIGNS = {
  int: '∫', iint: '∬', oint: '∮', sum: '∑', prod: '∏', le: '≤', leq: '≤', ge: '≥', geq: '≥', lt: '<', gt: '>', ne: '≠', neq: '≠', approx: '≈', sim: '~', infty: '∞', pm: '±', mp: '∓',
  to: '→', rightarrow: '→', Rightarrow: '⇒', Leftrightarrow: '⇔', in: '∈', Delta: 'Δ', nabla: '∇', partial: '∂', angle: '∠', parallel: '∥', perp: '⊥', cup: '∪', cap: '∩', hbar: 'ħ', ell: 'ℓ', prime: '′', lim: 'lim', max: 'max', min: 'min',
}
const cantUse = (cmd, at) => {
  if (/^[A-Za-z]$/.test(cmd)) return new RealError(`“${cmd}” has no value yet.`, at)
  const sign = SIGNS[cmd] || GREEK[cmd] || (/^[^A-Za-z\s\\]$/.test(cmd) ? cmd : '')
  return new RealError(sign ? `A graph can’t use “${sign}” yet.` : 'There is something here that a graph can’t use yet.', at)
}
const signOf = (t) => (t.k === 'op' ? { '*': '·', '-': '−' }[t.v] || t.v : t.k === 'bar' ? '|' : t.k === 'root' ? '√' : t.k === 'deg' ? '°' : String(t.v))

export const MAX_FORMULA = 240 // as LaTeX, which is longer than what one sees
export const MAX_PIECES = 1200 // a function in pieces has several of them
const roomFor = (text) => (hasCases(text) ? MAX_PIECES : MAX_FORMULA)
const FUNCS = {
  arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh, sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (x) => 1 / Math.tan(x),
  sqrt: Math.sqrt, cbrt: Math.cbrt, exp: Math.exp, abs: Math.abs, log: Math.log10, lg: Math.log10, ln: Math.log,
}
const NAMES = Object.keys(FUNCS).sort((a, b) => b.length - a.length)
const TEX_NAME = { asin: 'arcsin', acos: 'arccos', atan: 'arctan', log: 'lg' }
const SUPER = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' }
const LETTER = /[A-Za-zΑ-Ωα-ω]/
const SKIP = new Set(['left', 'right', 'displaystyle', 'quad', 'qquad'])
const GREEK = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', eta: 'η', theta: 'θ', lambda: 'λ', mu: 'μ', nu: 'ν', rho: 'ρ', sigma: 'σ', tau: 'τ', phi: 'φ', varphi: 'φ', omega: 'ω' }

// the letter of the horizontal axis: its quantity when that is one letter, else x
export const varOf = (label) => (/^[A-Za-zΑ-Ωα-ω]$/.test(label || '') && !/^[eπ]$/.test(label) ? label : 'x')

// a letter that stands for a number: a, v_0, v0, F_{net}. Its key is written without braces: v_0
const PARAM = /^([A-Za-zΑ-Ωα-ω])(?:_\{([0-9A-Za-zΑ-Ωα-ω]{1,6})\}|_([0-9]{1,3}|[A-Za-zΑ-Ωα-ω])|([0-9]{1,3}))?/
export const isParam = (key) => /^[A-Za-zΑ-Ωα-ω](_[0-9A-Za-zΑ-Ωα-ω]{1,6})?$/.test(key) && key !== 'e' && key !== 'π'
export const paramTex = (key) => key.replace(/_(.+)$/, '_{$1}')

// ---------------------------------------------------------------- the text as tokens: { k, v, at }
//   k: num | var | par | const | fn | op | ( | ) | bar | frac | root | deg | unit | use
// has(key): is this letter one with a value? Without it only the letter that varies is known.
// own: { marks: the letters that scan() found, by their places, set: what the task has set, by its name }
const CALLS = /^\s*(?:'+|\^\s*\{(?:\s|\\prime)+\})?\s*\(/ // (…) or ′(…) behind a name
function tokens(s, letters, has = null, own = null, named = false) {
  const out = []
  let i = 0
  const push = (k, v, at) => out.push({ k, v, at })
  // in maths a letter keeps its slider, whatever value it has in the answer: only functions go by their names
  const set = own?.all ? own.set : own?.set && new Map([...own.set].filter(([, q]) => q.of))
  const letterAt = (key, at) => (set?.has(key) ? push('use', { key, is: set.get(key) }, at) : push('par', key, at))
  const words = wordsOf(set)
  // the letters that only count inside an integral or a sum around this place
  const bound = [...(letters.bound || [])]
  const inside = (from, to, more = [], base = letters) => {
    if (!s.slice(from, to).trim()) return null
    const l = Object.assign([...base], { bound: [...bound, ...more] })
    return tokens(' '.repeat(from) + s.slice(from, to), l, has, own, true)
  }
  const along = (q, at, shown) => {
    const of = q.greek ? GREEK[q.of] : q.of
    if (!letters.includes(of) && !bound.includes(of)) throw new RealError(`The graph goes along “${letters[0]}”, so write “${shown}${letters[0]}”.`, at)
    return of
  }
  while (i < s.length) {
    const ch = s[i]
    const at = i
    const word = words.length && /[A-Za-z]/.test(ch) && !/[A-Za-z\\]/.test(s[i - 1] || '') && words.find((w) => s.startsWith(w.text, i) && !/^[A-Za-z_]/.test(s.slice(i + w.text.length)))
    if (word) {
      i += word.text.length
      push('use', { key: word.key, is: set.get(word.key) }, at)
      continue
    }
    const mark = ch !== ' ' && own?.marks?.get(i) // (blanked in the cells of a function in pieces)
    if (mark) {
      i = mark.to
      if (mark.kind === 'unit' || mark.kind === 'const') {
        push('unit', { name: mark.name, fixed: mark.kind === 'const', ...(mark.kind === 'const' ? constantSize : unitSize)(mark.name) }, at)
        continue
      }
      const [all, a, b] = /^_(?:\{([^{}]*)\}|(\w))/.exec(s.slice(i)) || ['']
      i += all.length
      const letter = mark.name.at(-1)
      const key = `${mark.name.startsWith('Δ') ? 'Δ' : ''}${letter}${all ? `_${a ?? b}` : ''}`
      if (mark.name.startsWith('vec')) throw new RealError('A graph can’t show a vector.', at)
      if (!all && bound.includes(key)) {
        push('loc', key, at)
        continue
      }
      if (!all && letters.includes(key) && !(set?.get(key)?.of && CALLS.test(s.slice(i)))) push('var', key, at)
      else if (set?.has(key) || has?.(key)) letterAt(key, at)
      else throw new RealError(`“${key}” has no value yet.`, at)
      continue
    }
    // \operatorname{asin}: the name itself
    const fnName = ch === '\\' && /^\\operatorname\s*\{\s*([A-Za-z]+)\s*\}/.exec(s.slice(i))
    if (fnName) {
      if (['max', 'min'].includes(fnName[1])) push('most', fnName[1], at)
      else if (Object.hasOwn(FUNCS, fnName[1])) push('fn', fnName[1], at)
      else if (fnName[1] === 'e') push('const', 'e', at)
      else throw new RealError(`“${fnName[1]}” is not a function that a graph knows.`, at)
      i += fnName[0].length
      continue
    }
    if (/\s/.test(ch)) i++
    else if (bound.includes(ch) && s[i + 1] !== '_' && !(set?.get(ch)?.of && CALLS.test(s.slice(i + 1)))) push('loc', ch, at), i++
    else if (/^(?:\.(?!\s*\d)|(?:,|\{,\})\s*(?:$|\}))/.test(s.slice(i)) && /\d$/.test(s.slice(0, i))) throw unfinished(`A digit is missing after “${ch === '{' ? ',' : ch}”.`, at)
    else if (s.startsWith('{,}', i)) push('comma', ',', at), (i += 3)
    else if (ch === ';' || ch === ',') push('comma', ch, at), i++
    else if (ch === "'" || /^\^\s*(?:\{\s*(?:\\prime\s*)+\}|\\prime)/.test(s.slice(i))) {
      const all = /^(?:'+|\^\s*(?:\{\s*(?:\\prime\s*)+\}|\\prime))/.exec(s.slice(i))[0]
      const n = ch === "'" ? all.length : all.split('prime').length - 1
      const last = out.at(-1)
      if (last?.k !== 'use' || !last.v.is.of) throw new RealError('“′” works after a function that is set, as in “v′(t)”.', at)
      if (n > 4) throw new RealError('A graph can’t use so many “′”.', at)
      // x′(t) := … has a value of its own
      const named = last.v.key + "'".repeat(n)
      last.v = set.has(named) ? { key: named, is: set.get(named) } : { ...last.v, primes: n }
      i += all.length
    }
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
      if (has && m && rest[1] === '_' && key.length > 1 && !has(key)) throw new RealError(`“${key}” has no value yet.`, at)
      if (m && rest[1] === '_' && key.length > 1 && has(key)) letterAt(key, at), (i += m[0].length)
      // v(t) of the task, also where v is a letter of the axes
      else if (set?.get(ch)?.of && CALLS.test(rest.slice(1))) letterAt(ch, at), i++
      else if (/^(?:max|min)\s*\(/.test(rest)) push('most', rest.slice(0, 3), at), (i += 3)
      else if (name) push('fn', name, at), (i += name.length)
      else if (low.startsWith('pi') || ch === 'π') push('const', 'π', at), (i += ch === 'π' ? 1 : 2)
      else if (letters.includes(ch)) push('var', ch, at), i++
      else if (ch === 'e') push('const', 'e', at), i++
      else if (m && has(key)) letterAt(key, at), (i += m[0].length)
      else throw new RealError(`The variable here is “${letters[0]}”, not “${ch}”.`, at)
    } else if (ch === '\\') {
      const cmd = /^\\([A-Za-z]+|.)?/.exec(s.slice(i))[1] || ''
      if (cmd === 'int') {
        const q = integralAt(s, at)
        if (!q.of) throw unfinished(`The integral needs “d${letters[0]}” at its end.`, at)
        if (Boolean(q.lo) !== Boolean(q.hi)) throw unfinished(`The ${q.lo ? 'upper' : 'lower'} limit of the integral is empty.`, at)
        const free = !q.lo
        const of = free ? along(q, q.letter, 'd') : q.greek ? GREEK[q.of] : q.of
        const limit = (l) => {
          const far = l && /^\s*([-+]?)\s*\\infty\s*$/.exec(s.slice(...l))
          return far ? [...(far[1] === '-' ? [{ k: 'op', v: '-', at }] : []), { k: 'num', v: Infinity, at }] : l && inside(...l)
        }
        push('int', { of, free, lo: limit(q.lo), hi: limit(q.hi), body: inside(...q.body, free ? [] : [of]) || [], sign: free && letters.includes(of) && !q.greek ? { k: 'var', v: of, at: q.letter } : null }, at)
        i = q.end
        continue
      }
      const slope = derivativeAt(s, at)
      if (slope) {
        // dx/dt: x is the function that is set, also on an axis where x varies
        const name = slope.body && s.slice(...slope.body).replace(/[\s{}]/g, '')
        const alone = name && set?.get(name)?.of
        push('deriv', { of: along(slope, slope.letter, 'd/d'), n: slope.n, body: slope.body && (alone ? [{ k: 'use', v: { key: name, is: set.get(name) }, at: slope.body[0] }] : inside(...slope.body)), sign: slope.greek ? null : { k: 'var', v: slope.of, at: slope.letter } }, at)
        i = slope.end
        continue
      }
      if (cmd === 'sum' || cmd === 'prod') {
        const q = limitsAt(s, at + 1 + cmd.length)
        const from = q.lo && /^\s*([A-Za-z])\s*=/.exec(s.slice(...q.lo))
        const sign = cmd === 'sum' ? '∑' : '∏'
        if (!from || !s.slice(q.lo[0] + from[0].length, q.lo[1]).trim()) throw unfinished(`Write where “${sign}” begins, such as k = 1, under it.`, at)
        if (!q.hi) throw unfinished(`Write where “${sign}” ends above it.`, at)
        if (/\\infty/.test(s.slice(...q.hi))) throw new RealError(`A graph adds up at most ${MAX_TERMS} terms, so write a number in place of “∞”.`, q.hi[0])
        push('sum', { sign, of: from[1], lo: inside(q.lo[0] + from[0].length, q.lo[1]), hi: inside(...q.hi) }, at)
        bound.push(from[1])
        i = q.end
        continue
      }
      if (cmd === 'max' || cmd === 'min') {
        push('most', cmd, at)
        i += 4
        continue
      }
      const base = cmd === 'log' && /^\\log\s*_/.exec(s.slice(i))
      if (base) {
        const q = limitsAt(s, i + 4)
        if (!q.lo) throw unfinished('The base of the logarithm is empty.', at)
        push('log', inside(...q.lo), at)
        i = q.end
        continue
      }
      // log2(8) and log10(x), as other calculators write them
      const number = cmd === 'log' && /^\\log\s*(\d+)\s*(?=\\left\s*\(|\()/.exec(s.slice(i))
      if (number) {
        push('log', [{ k: 'num', v: Number(number[1]), at }], at)
        i += number[0].length
        continue
      }
      i += 1 + cmd.length
      if (SKIP.has(cmd) || /^[,;:! ]$/.test(cmd)) continue
      if (cmd === 'begin' && hasCases(s.slice(at, at + 20))) {
        const c = casesAt(s, at)
        if (!c) throw new RealError('There is something here that a graph can’t use yet.', at)
        const read = ([a, b]) => (c.text.slice(a, b).trim() ? tokens(' '.repeat(a) + c.text.slice(a, b), letters, has, own, true) : [])
        push('cases', c.rows.map((r) => ({ f: read(r.f), at: r.f[1], open: r.open, when: r.when?.map((all) => all.map((q) => q && [read(q[0]), q[1], read(q[2])])) || null })), at)
        i = c.end
      } else if (cmd === 'cdot' || cmd === 'times') push('op', '*', at)
      else if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') push('frac', null, at)
      else if (cmd === 'sqrt') push('root', null, at)
      else if (cmd === 'pi') push('const', 'π', at)
      else if (cmd === 'circ' || cmd === 'degree') push('deg', null, at)
      else if (Object.hasOwn(FUNCS, cmd)) push('fn', cmd, at)
      else if (Object.hasOwn(GREEK, cmd) && letters.includes(GREEK[cmd])) push('var', GREEK[cmd], at)
      else if (Object.hasOwn(GREEK, cmd) && has?.(GREEK[cmd])) {
        const [all, a, b] = /^_(?:\{([^{}]*)\}|(\w))/.exec(s.slice(i)) || ['']
        if (all && set?.has(`${GREEK[cmd]}_${a ?? b}`)) (i += all.length), letterAt(`${GREEK[cmd]}_${a ?? b}`, at)
        else letterAt(GREEK[cmd], at)
      }
      else throw cantUse(cmd, at)
    } else if (s.startsWith(':=', i)) throw new RealError('Only a name can stand before “:=”, as in “x(t) := 2t”.', at)
    else if ('+-*/^'.includes(ch)) push('op', ch, at), i++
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
      if (!/^-?[0-9]+$/.test(d)) throw new RealError('Write this power with “^”.', at)
      push('op', '^', at)
      push('num', Number(d), at)
    } else if (ch === '=') throw new RealError(named ? 'A function has only one “=”.' : 'Only a name can stand before “=”, as in “y = 2x”.', at)
    else if (ch === '_') throw /^_\s*(\{\s*\}|$)/.test(s.slice(i)) ? unfinished('The index is empty.', at) : new RealError('Only a letter can have an index, as in “v_0”.', at)
    else throw new RealError(`A graph can’t use “${ch}” here.`, at)
  }
  // 30^\circ
  return out.filter((t, k) => !(t.k === 'op' && t.v === '^' && out[k + 1]?.k === 'deg'))
}

// all tokens in a row, those of the pieces too
const within_ = (t) => {
  if (t.k === 'cases') return t.v.flatMap((r) => [r.f, ...(r.when || []).flat().filter(Boolean).flatMap((q) => [q[0], q[2]])])
  if (t.k === 'log') return [t.v]
  return ['int', 'deriv', 'sum'].includes(t.k) ? [t.v.lo, t.v.hi, t.v.body, t.v.sign && [t.v.sign]].filter(Boolean) : null
}
const flat = (toks) => toks.flatMap((t) => within_(t)?.flatMap((q) => [{ k: 'sep', at: t.at }, ...flat(q)]) || [t])

// the names of several letters that the task has set, as they are written in a formula: car, car_2, car_{net}
const wordsOf = (set) => [...(set?.keys() || [])].filter((k) => /^[A-Za-z]{2}/.test(k)).flatMap((key) => {
  const [word, sub] = key.split('_')
  return (sub ? [`${word}_{${sub}}`, ...(sub.length === 1 ? [`${word}_${sub}`] : [])] : [word]).map((text) => ({ key, text }))
}).sort((a, b) => b.text.length - a.text.length)

// the rows of a function in pieces: { t: 'cases', rows: [{ a: its formula, when: null or [[[a, sign, b], …], …] }] }. The first one that
// fits counts. A row that is all empty is not there yet
function pieces({ v }, len, scope) {
  const rows = v.filter((r) => r.f.length || !r.open)
  if (!rows.length) throw unfinished('A piece has no formula yet.', len)
  return {
    t: 'cases',
    rows: rows.map((r, k) => {
      if (!r.f.length) throw unfinished('A piece has no formula yet.', r.at)
      if (!r.when && k < rows.length - 1) throw unfinished('Write where each piece holds. Only the last one may be left open.', r.at)
      const when = r.when?.map((all) => all.map((q) => {
        if (!q || !q[0].length || !q[2].length) throw unfinished('Write where a piece holds as an interval, such as 0 ≤ x < 2.', r.at)
        return [tree(q[0], len, scope), q[1], tree(q[2], len, scope)]
      }))
      return { a: tree(r.f, len, scope), when: when || null }
    }),
  }
}
// everything that hangs on a node of the tree
const partsOf = (n) => (n.t === 'cases' ? n.rows.flatMap((r) => [r.a, ...(r.when || []).flat().flatMap((q) => [q[0], q[2]])]) : [n.a, n.b, n.lo, n.hi, n.t === 'int' && n.body].filter(Boolean))

// ---------------------------------------------------------------- the tokens as a tree
//   { t: 'num', v } | { t: 'var' } | { t: 'par', v } | { t: 'const', v } | { t: 'neg' | 'deg', a } | { t: 'fn', name, a }
//   { t: '+' | '-' | '*' | '/' | '^', a, b } | { t: 'unit', v: { name, size, dim } }
//   { t: 'use', v: name, body: the tree of what the task has set, a: what stands in its brackets }
//   { t: 'int', body, lo, hi, ref } its letter: 'loc' with the same ref, or 'var' when nothing else varies in it (closed). free: no
//   limits | { t: 'sum', a, lo, hi, ref, sign } | { t: 'diff', a, d: worked out, n, w } | { t: 'max' | 'min' | 'root', a, b }
function tree(toks, len, scope = []) {
  let p = 0
  let bars = 0
  // what is missing after the last sign
  const missing = () => {
    const last = toks.at(-1)
    if (!last) return unfinished('The formula is empty.', len)
    if (last.k === 'op' && last.v === '^') return unfinished('The power is empty.', len)
    if (last.k === 'root') return unfinished('The root is empty.', len)
    if (last.k === 'frac') return unfinished('The fraction is empty.', len)
    return unfinished(`Write something after “${signOf(last)}”.`, len)
  }
  const isEmpty = () => toks[p]?.k === '(' && toks[p + 1]?.k === ')'
  const unclosed = (sign, at) => new RealError(`A “${sign}” is missing.`, at, p >= toks.length)
  const isOp = (v) => toks[p]?.k === 'op' && v.includes(toks[p].v)
  const starts = (t) => t && (['num', 'var', 'par', 'const', 'fn', '(', 'frac', 'root', 'unit', 'use', 'cases', 'loc', 'int', 'deriv', 'sum', 'most', 'log'].includes(t.k) || (t.k === 'bar' && !bars))
  const sum = () => {
    let a = product()
    while (isOp('+-')) a = { t: toks[p++].v, a, b: product() }
    return a
  }
  const product = () => {
    let a = signed()
    for (;;) {
      if (isOp('/') && inUnits(a) && toks[p + 1]?.k === 'num' && isUnit(toks[p + 2])) p++, (a = { t: '/', a, b: amountUnder() })
      else if (isOp('*/')) a = { t: toks[p++].v, a, b: signed() }
      else if (starts(toks[p])) a = { t: '*', a, b: power() }
      else return a
    }
  }
  // 12V/3Ω on one line: the unit right behind the number belongs to it, as in checker/calc.py
  const isUnit = (t) => t?.k === 'unit' && !t.v.fixed
  const inUnits = (n) => (n.t === 'unit' && !n.v.fixed) || partsOf(n).some(inUnits)
  const amountUnder = () => {
    let a = power()
    while (isUnit(toks[p])) a = { t: '*', a, b: power() }
    if (isOp('/') && isUnit(toks[p + 1])) throw new RealError('Put brackets around what you divide by.', toks[p].at)
    return a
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
    if (isEmpty()) throw unfinished('The power is empty.', toks[p].at)
    if (isOp('+-')) return toks[p++].v === '-' ? { t: 'neg', a: exponent() } : exponent()
    return power()
  }
  const group = (empty = 'These brackets are empty.', needs = '') => {
    const open = toks[p]
    if (!open) throw missing()
    if (open.k !== '(') throw new RealError(needs || empty, open.at)
    if (isEmpty()) throw unfinished(empty, open.at)
    p++
    const save = bars
    bars = 0
    const a = sum()
    bars = save
    if (toks[p]?.k !== ')') throw unclosed(')', open.at)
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
    if (tok.k === 'cases') p++, (a = pieces(tok, len, scope))
    else if (tok.k === 'loc') {
      const ref = scope.findLast((q) => q.of === tok.v)
      if (!ref) throw new RealError(`“${tok.v}” only counts inside the sum.`, tok.at)
      p++, (a = { t: 'loc', ref })
    } else if (tok.k === 'int') p++, (a = integral(tok, len, scope))
    else if (tok.k === 'sum') {
      p++
      const ref = { of: tok.v.of }
      const [lo, hi] = [tok.v.lo, tok.v.hi].map((q) => tree(q, len, scope))
      if (!toks[p]) throw unfinished(`Write something after “${tok.v.sign}”.`, len)
      if (!varies(lo) && !varies(hi) && !holdsLetter(lo) && !holdsLetter(hi) && !holdsLoc(lo) && !holdsLoc(hi)) {
        const [u, v] = [lo, hi].map((q) => compile(q)(0))
        if (![u, v].every((q) => Math.abs(q - Math.round(q)) < 1e-9)) throw new RealError(`“${tok.v.sign}” goes from one whole number to another.`, tok.at)
        if (v - u >= MAX_TERMS) throw new RealError(`A graph adds up at most ${MAX_TERMS} terms.`, tok.at)
      }
      scope.push(ref)
      a = { t: 'sum', sign: tok.v.sign, a: product(), lo, hi, ref }
      scope.splice(scope.indexOf(ref), 1)
    } else if (tok.k === 'deriv') {
      p++
      const { of, n, body } = tok.v
      const w = scope.findLast((q) => q.of === of) || 'var'
      let what
      if (body) {
        // dx/dt says it without the brackets
        const bare = body.length === 1 && body[0].k === 'use' && body[0].v.is.of && body[0].v.is.body
        what = bare ? used(body[0], w === 'var' ? { t: 'var' } : { t: 'loc', ref: w }) : tree(body, len, scope)
      } else if (!toks[p]) throw unfinished(`Write what “d/d${of}” is taken of after it.`, len)
      else what = toks[p].k === '(' ? power() : product()
      a = derived(what, n, w, tok.at)
    } else if (tok.k === 'most') {
      p++
      const open = toks[p]
      if (open?.k !== '(') throw new RealError(`Write brackets after “${tok.v}”, as in “${tok.v}(x; 1)”.`, tok.at, !open)
      if (isEmpty()) throw unfinished('These brackets are empty.', open.at)
      do {
        p++
        const b = sum()
        a = a ? { t: tok.v, a, b } : b
      } while (toks[p]?.k === 'comma')
      if (toks[p]?.k !== ')') throw unclosed(')', open.at)
      p++
      if (a.t !== tok.v) throw unfinished(`“${tok.v}” needs two values, as in “${tok.v}(x; 1)”.`, tok.at)
    } else if (tok.k === 'log') {
      p++
      a = { t: '/', a: { t: 'fn', name: 'ln', a: argument() }, b: { t: 'fn', name: 'ln', a: tree(tok.v, len, scope) }, as: 'log' }
    }
    else if (tok.k === 'num') p++, (a = { t: 'num', v: tok.v })
    else if (tok.k === 'var') p++, (a = { t: 'var' })
    else if (tok.k === 'par') p++, (a = { t: 'par', v: tok.v })
    else if (tok.k === 'const') p++, (a = { t: 'const', v: tok.v })
    else if (tok.k === 'unit') p++, (a = { t: 'unit', v: tok.v })
    else if (tok.k === 'use') {
      p++
      const { key, is } = tok.v
      if (!is.body) throw new RealError(`“${key}” is set in your answer, but a graph can’t be made of it.`, tok.at)
      if (is.of && toks[p]?.k !== '(') throw new RealError(`“${key}” is a function: write “${key}${'′'.repeat(tok.v.primes || 0)}(${is.of})”.`, tok.at)
      a = used(tok, is.of ? group() : null)
    } else if (tok.k === '(') a = group()
    else if (tok.k === 'bar') {
      p++
      if (toks[p]?.k === 'bar' && !starts(toks[p + 1])) throw unfinished('There is nothing between “|” and “|”.', tok.at)
      bars++
      a = { t: 'fn', name: 'abs', a: sum() }
      if (toks[p]?.k !== 'bar') throw unclosed('|', tok.at)
      p++
      bars--
    } else if (tok.k === 'frac') {
      p++
      if (isEmpty() && toks[p + 2]?.k === '(' && toks[p + 3]?.k === ')') throw unfinished('The fraction is empty.', tok.at)
      const top = group('The top of the fraction is empty.', 'This fraction isn’t finished.')
      a = { t: '/', a: top, b: group('The bottom of the fraction is empty.', 'This fraction isn’t finished.') }
    } else if (tok.k === 'root') {
      p++
      // \sqrt[3]{x}
      if (toks[p]?.v === '[' && toks[p + 1]?.v === 3 && toks[p + 2]?.v === ']') (p += 3), (a = { t: 'fn', name: 'cbrt', a: group('The root is empty.') })
      else if (toks[p]?.v === '[') {
        const by = group('The root is empty.')
        a = { t: 'root', a: group('The root is empty.'), b: by }
      } else a = { t: 'fn', name: 'sqrt', a: toks[p]?.k === '(' ? group('The root is empty.') : primary() }
    } else if (tok.k === 'fn') {
      p++
      if (isOp('^')) {
        // sin² x is (sin x)²
        p++
        if (isEmpty() || !toks[p]) throw unfinished('The power is empty.', tok.at)
        // sin^{-1}x is arcsin x, as on every calculator
        let open = 0
        while (toks[p + open]?.k === '(') open++
        if (/^(sin|cos|tan)$/.test(tok.v) && toks[p + open]?.v === '-' && toks[p + open + 1]?.v === 1 && toks.slice(p + open + 2, p + 2 * open + 2).every((t) => t.k === ')')) {
          p += 2 * open + 2
          return { t: 'fn', name: `arc${tok.v}`, a: argument() }
        }
        // sin^{2}x
        const braced = toks[p]?.v === '{' && toks[p + 1]?.k === 'num' && toks[p + 2]?.v === '}'
        if (braced) p++
        const n = toks[p]
        if (n?.k !== 'num') throw new RealError('Write the power after the brackets, as in “sin(x)^2”.', tok.at)
        p += braced ? 2 : 1
        return { t: '^', a: { t: 'fn', name: tok.v, a: argument() }, b: { t: 'num', v: n.v } }
      }
      a = { t: 'fn', name: tok.v, a: argument() }
    } else {
      const before = toks[p - 1]
      if (tok.k === ')' && !before) throw new RealError('A “(” is missing.', tok.at)
      if (tok.k === ')' || (tok.k === 'bar' && before)) throw unfinished(before.k === 'op' && before.v === '^' ? 'The power is empty.' : `Write something after “${signOf(before)}”.`, tok.at)
      if (!before || before.k === '(' || before.k === 'bar') throw unfinished(`Write something before “${signOf(tok)}”.`, tok.at)
      throw unfinished(`Something is missing between “${signOf(before)}” and “${signOf(tok)}”.`, tok.at)
    }
    while (toks[p]?.k === 'deg') p++, (a = { t: 'deg', a })
    return a
  }
  const out = sum()
  if (p < toks.length) throw new RealError(toks[p].k === ')' ? 'A “(” is missing.' : toks[p].k === 'bar' ? 'A “|” is missing.' : `A graph can’t use “${signOf(toks[p])}” here.`, toks[p].at)
  return out
}

// ---------------------------------------------------------------- integrals and derivatives
const MAX_TERMS = 1000
// a function that the task has set, at the place a; with primes its derivative
function used(tok, a) {
  const { key, is, primes } = tok.v
  return { t: 'use', v: key + "'".repeat(primes || 0), body: primes ? derived(is.body, primes, 'var', tok.at) : is.body, units: is.units, i: is.i, ...(a ? { a } : {}) }
}
const holdsLoc = (n) => n.t === 'loc' || partsOf(n).some(holdsLoc)
// the letter of an integral as the letter that varies, where nothing else does: then it is a function of its own
const asVar = (n, ref) => (n.t === 'loc' ? (n.ref === ref ? { t: 'var' } : n) : mapped(n, (m) => asVar(m, ref)))
function mapped(n, f) {
  const out = { ...n }
  for (const k of ['a', 'b', 'lo', 'hi', 'd', ...(n.t === 'int' && !n.closed ? ['body'] : [])]) if (n[k]) out[k] = f(n[k])
  if (n.rows) out.rows = n.rows.map((r) => ({ a: f(r.a), when: r.when?.map((all) => all.map(([p, sign, q]) => [f(p), sign, f(q)])) || null }))
  if (n.was) out.was = f(n.was)
  return out
}
function integral(tok, len, scope) {
  const { of, free, lo, hi, body } = tok.v
  const one = { t: 'num', v: 1 }
  if (free) {
    const ref = scope.findLast((q) => q.of === of)
    const inner = body.length ? tree(body, len, scope) : one
    const own = ref ? asVar(inner, ref) : inner
    if (holdsLoc(own) || (ref && varies(inner))) throw new RealError('Write the limits of this integral.', tok.at)
    return { t: 'int', free: true, closed: true, of, body: own, hi: ref ? { t: 'loc', ref } : { t: 'var' } }
  }
  const ref = { of }
  const inner = body.length ? tree(body, len, [...scope, ref]) : one
  const own = varies(inner) ? inner : asVar(inner, ref)
  const closed = own !== inner && !holdsLoc(own)
  return { t: 'int', closed, of, ref, body: closed ? own : inner, lo: tree(lo, len, scope), hi: tree(hi, len, scope) }
}
const ZERO = { t: 'num', v: 0 }
const isNum = (n, v) => n.t === 'num' && n.v === v
const add = (a, b) => (isNum(a, 0) ? b : isNum(b, 0) ? a : { t: '+', a, b })
const less = (a, b) => (isNum(b, 0) ? a : isNum(a, 0) ? { t: 'neg', a: b } : { t: '-', a, b })
const times = (a, b) => (isNum(a, 0) || isNum(b, 0) ? ZERO : isNum(a, 1) ? b : isNum(b, 1) ? a : { t: '*', a, b })
const over = (a, b) => (isNum(a, 0) ? ZERO : { t: '/', a, b })
const fn = (name, a) => ({ t: 'fn', name, a })
const square = (a) => ({ t: '^', a, b: { t: 'num', v: 2 } })
const ONE = { t: 'num', v: 1 }
const SLOPES = {
  sqrt: (u) => over(ONE, times({ t: 'num', v: 2 }, fn('sqrt', u))), cbrt: (u) => over(ONE, times({ t: 'num', v: 3 }, square(fn('cbrt', u)))),
  exp: (u) => fn('exp', u), abs: (u) => over(fn('abs', u), u), ln: (u) => over(ONE, u),
  log: (u) => over(ONE, times(u, { t: 'num', v: Math.LN10 })), lg: (u) => over(ONE, times(u, { t: 'num', v: Math.LN10 })),
  sin: (u) => fn('cos', u), cos: (u) => ({ t: 'neg', a: fn('sin', u) }), tan: (u) => over(ONE, square(fn('cos', u))), cot: (u) => ({ t: 'neg', a: over(ONE, square(fn('sin', u))) }),
  asin: (u) => over(ONE, fn('sqrt', less(ONE, square(u)))), acos: (u) => ({ t: 'neg', a: over(ONE, fn('sqrt', less(ONE, square(u)))) }), atan: (u) => over(ONE, add(ONE, square(u))),
  sinh: (u) => fn('cosh', u), cosh: (u) => fn('sinh', u), tanh: (u) => over(ONE, square(fn('cosh', u))),
}
for (const w of ['sin', 'cos', 'tan']) SLOPES[`arc${w}`] = SLOPES[`a${w}`]
// does it change when w does? w: 'var', or the ref of a letter that is bound
const minds = (n, w) => (w === 'var' ? varies(n) : n.t === 'loc' ? n.ref === w : partsOf(n).some((m) => minds(m, w)))
const size = (n) => 1 + partsOf(n).reduce((s, m) => s + size(m), 0)
function derived(a, n, w, at) {
  let d = a
  for (let k = 0; k < n; k++) {
    d = slopeOf(d, w, at)
    if (size(d) > 6000) throw new RealError('This derivative is too long for a graph.', at)
  }
  return { t: 'diff', a, d, n, w }
}
// the derivative, by the rules: nothing is measured from the graph
function slopeOf(n, w, at) {
  const go = (m) => slopeOf(m, w, at)
  if (!minds(n, w)) return ZERO
  switch (n.t) {
    case 'var': case 'loc': return ONE
    case 'neg': return { t: 'neg', a: go(n.a) }
    case 'deg': return { t: 'deg', a: go(n.a) }
    case '+': return add(go(n.a), go(n.b))
    case '-': return less(go(n.a), go(n.b))
    case '*': return add(times(go(n.a), n.b), times(n.a, go(n.b)))
    case '/': return minds(n.b, w) ? over(less(times(go(n.a), n.b), times(n.a, go(n.b))), square(n.b)) : over(go(n.a), n.b)
    case '^':
      if (!minds(n.b, w)) return times(times(n.b, isNum(n.b, 2) ? n.a : { t: '^', a: n.a, b: n.b.t === 'num' ? { t: 'num', v: n.b.v - 1 } : less(n.b, ONE) }), go(n.a))
      if (!minds(n.a, w)) return times(times(n, fn('ln', n.a)), go(n.b))
      return times(n, add(times(go(n.b), fn('ln', n.a)), over(times(n.b, go(n.a)), n.a)))
    case 'root': return minds(n.b, w) ? go({ t: '^', a: n.a, b: over(ONE, n.b) }) : over(times(n, go(n.a)), times(n.b, n.a))
    case 'fn': return times(SLOPES[n.name](n.a), go(n.a))
    case 'max': case 'min': return { t: 'cases', was: n, rows: [[n.a, n.t === 'max' ? '>' : '<'], [n.b, n.t === 'max' ? '<' : '>']].map(([m, sign]) => ({ a: go(m), when: [[[n.a, sign, n.b]]] })) }
    case 'cases': return { t: 'cases', was: n.was || n, rows: n.rows.map((r) => ({ a: go(r.a), when: r.when })) }
    case 'use': return times({ t: 'use', v: '', body: slopeOf(n.body, 'var', at), a: n.a }, go(n.a))
    case 'diff': return go(n.d)
    case 'sum': if (n.sign === '∑' && !minds(n.lo, w) && !minds(n.hi, w)) return { ...n, a: go(n.a) }
    // falls through
    case 'int':
      if (n.t === 'int' && n.closed) return less(times({ t: 'use', v: '', body: n.body, a: n.hi }, go(n.hi)), n.lo ? times({ t: 'use', v: '', body: n.body, a: n.lo }, go(n.lo)) : ZERO)
      if (n.t === 'int' && !minds(n.lo, w) && !minds(n.hi, w)) return { ...n, body: go(n.body) }
  }
  throw new RealError('A graph can’t differentiate this yet.', at)
}

// ---------------------------------------------------------------- the tree as a function, and as LaTeX
const near = (a, b, tiny) => Math.abs(a - b) <= tiny * (1e-9 + Math.max(Math.abs(a), Math.abs(b)))
// How much may be worked out at one place, so that no formula holds the page or the server. out: it was not enough
const PER_PLACE = 1e4
let room = { n: Infinity }
function compiled(n, values) {
  const own = (room = { n: 1e5, out: false })
  try {
    const f = compile(n, values)
    const cuts = cutsOf(n, values)
    own.out = false
    return [heavy(n) ? (x) => ((own.n = PER_PLACE), f(x)) : f, cuts, own]
  } finally {
    room = { n: Infinity }
  }
}
const heavy = (n) => n.t === 'int' || n.t === 'sum' || (n.body ? heavy(n.body) : false) || (n.d ? heavy(n.d) : false) || partsOf(n).some(heavy)
// does it work something out that a graph may have to leave to the student?
const solves = (n) => n.t === 'int' || n.t === 'diff' || (n.body ? solves(n.body) : false) || partsOf(n).some(solves)
function compile(n, values = {}) {
  const left = room
  if (n.t === 'num') return () => n.v
  if (n.t === 'par') {
    const v = Number(values[n.v])
    return () => v
  }
  if (n.t === 'var') return (x) => x
  if (n.t === 'const') return n.v === 'e' ? () => Math.E : () => Math.PI
  if (n.t === 'unit') return () => n.v.size
  if (n.t === 'loc') return () => n.ref.now
  if (n.t === 'diff') return compile(n.d, values)
  if (n.t === 'int') {
    const f = compile(n.body, values)
    const [lo, hi] = [n.lo && compile(n.lo, values), compile(n.hi, values)]
    if (!n.closed) {
      const at = (u) => ((n.ref.now = u), u)
      return (x) => {
        const [a, b] = [lo(x), hi(x)]
        const g = (u) => (at(u), f(x))
        return a <= b ? integrate(g, a, b, left) : -integrate(g, b, a, left)
      }
    }
    const cuts = cutsOf(n.body, values)
    let by = null
    if (n.free) by = accumulate(f, baseOf(f, cuts), cuts, left)
    return (x) => {
      const a = lo && lo(x)
      by ||= Number.isNaN(a) ? null : accumulate(f, Number.isFinite(a) ? a : 0, cuts, left)
      return by ? by(hi(x)) - (lo ? by(a) : 0) : NaN
    }
  }
  if (n.t === 'sum') {
    const [f, lo, hi] = [n.a, n.lo, n.hi].map((m) => compile(m, values))
    return (x) => {
      const [a, b] = [Math.round(lo(x)), Math.round(hi(x))]
      if (!(near(a, lo(x), 1e-9) && near(b, hi(x), 1e-9)) || b - a >= MAX_TERMS) return NaN
      let s = n.sign === '∑' ? 0 : 1
      for (let k = a; k <= b; k++) {
        if (--left.n < 0) return (left.out = true), NaN
        n.ref.now = k
        s = n.sign === '∑' ? s + f(x) : s * f(x)
      }
      return s
    }
  }
  if (n.t === 'use') {
    const f = compile(n.body, values)
    if (n.a) {
      const at = compile(n.a, values)
      return (x) => f(at(x))
    }
    const v = f(0)
    return () => v
  }
  if (n.t === 'cases') {
    const rows = n.rows.map((r) => ({ f: compile(r.a, values), when: r.when?.map((all) => all.map(([a, sign, b]) => [compile(a, values), sign, compile(b, values)])) }))
    const at = (x) => {
      for (const r of rows) if (!r.when || r.when.some((all) => all.every(([a, sign, b]) => stands(a(x), sign, b(x))))) return r.f(x)
      return NaN
    }
    if (!n.was) return at
    // a derivative has no value where the pieces meet in a corner, jump or end
    const [was, cuts] = [compile(n.was, values), cutsOf(n, values)]
    return (x) => {
      const c = cuts.find((q) => near(q, x, 1e-12))
      if (c == null) return at(x)
      const e = 1e-7 * Math.max(Math.abs(c), 1e-3)
      const [l, r] = [at(c - e), at(c + e)]
      return near(l, r, 1e-5) && near(was(c - e) + l * e, was(c + e) - r * e, 1e-9) ? (l + r) / 2 : NaN
    }
  }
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
  if (n.t === 'max' || n.t === 'min') return (x) => Math[n.t](a(x), b(x))
  if (n.t === 'root') return (x) => {
    const [u, k] = [a(x), b(x)]
    return u < 0 && k % 2 ? -((-u) ** (1 / k)) : u ** (1 / k)
  }
  return (x) => a(x) ** b(x)
}
// where an integral without limits begins: at 0, or at 1 or its first border when there is nothing at 0
function baseOf(f, cuts) {
  const there = (x) => [1e-6, -1e-6].some((e) => Number.isFinite(f(x + e))) && Math.abs(f(x)) !== Infinity
  return there(0) ? 0 : there(1) ? 1 : cuts.find(there) ?? 0
}
// { from } of the integrals without limits that are seen in a formula, when they all begin at one place
function beginsAt(n, values, by) {
  const free = (m) => (m.t === 'diff' || m.t === 'use' ? [] : [...(m.t === 'int' && m.free ? [m] : []), ...partsOf(m).flatMap(free)])
  const all = [...new Set(free(n).map((m) => baseOf(compile(m.body, values), cutsOf(m.body, values)) / by))]
  return all.length === 1 ? { from: Number(all[0].toPrecision(6)) } : {}
}
// a line as [its value at 0, its slope], or null
function lineOf(f) {
  const [p, q] = [f(0), f(1) - f(0)]
  return Number.isFinite(p + q) && [-3.7, 2, 11].every((x) => Math.abs(f(x) - p - q * x) <= 1e-9 * (Math.abs(p) + Math.abs(q * x))) ? [p, q] : null
}
// the places where another piece begins, as far as they can be told: borders beside the letter itself or a line of it
function cutsOf(n, values) {
  if (n.t === 'diff') return cutsOf(n.d, values)
  if (n.t === 'max' || n.t === 'min') return partsOf(n).flatMap((m) => cutsOf(m, values))
  const own = (n.t === 'int' ? [] : partsOf(n)).flatMap((m) => cutsOf(m, values))
  if (n.t === 'cases') {
    for (const [a, , b] of n.rows.flatMap((r) => (r.when || []).flat())) {
      if (holdsLoc(a) || holdsLoc(b)) continue
      const [bare, other] = a.t === 'var' ? [true, b] : b.t === 'var' ? [true, a] : []
      const [f, g] = [a, b].map((m) => compile(m, values))
      const l = bare && !varies(other) ? null : lineOf((x) => f(x) - g(x))
      own.push(l ? -l[0] / l[1] : bare && !varies(other) ? compile(other, values)(0) : NaN)
    }
  }
  if (n.t === 'int' && n.closed && (n.hi.t === 'var' || (varies(n.hi) && !holdsLoc(n.hi)))) {
    const l = lineOf(compile(n.hi, values))
    if (l) own.push(...cutsOf(n.body, values).map((c) => (n.hi.t === 'var' ? c : (c - l[0]) / l[1])))
  }
  if (n.t === 'use' && n.a && varies(n.a) && !holdsLoc(n.a)) {
    const l = lineOf(compile(n.a, values))
    if (l) own.push(...cutsOf(n.body, values).map((c) => (n.a.t === 'var' ? c : (c - l[0]) / l[1])))
  }
  return [...new Set(own.filter(Number.isFinite))].sort((a, b) => a - b)
}
// do two pieces hold at the same places? Then the upper one counts, and the page says so
function overlaps(n, values, cuts) {
  if (n.t !== 'cases') return false
  const rows = n.rows.filter((r) => r.when).map((r) => compile({ t: 'cases', rows: [{ a: { t: 'num', v: 1 }, when: r.when }] }, values))
  const xs = cuts.length ? [cuts[0] - 1 - Math.abs(cuts[0]), ...cuts.slice(1).map((c, k) => (c + cuts[k]) / 2), cuts.at(-1) + 1 + Math.abs(cuts.at(-1))] : []
  return xs.some((x) => rows.filter((f) => f(x) === 1).length > 1)
}
const withCuts = (f, cuts) => (cuts.length ? Object.assign(f, { cuts }) : f)
const RANK = { '+': 1, '-': 1, neg: 1, '*': 2, '/': 4, '^': 3 }
const rank = (n) => (n.t === 'num' && n.v < 0 ? 1 : RANK[n.t] || 5)
function tex(n, v) {
  const go = (m) => tex(m, v)
  const wrap = (m, least) => (rank(m) < least ? `(${go(m)})` : go(m))
  switch (n.t) {
    case 'num': return String(n.v).replace(/e\+?(-?\d+)$/, '\\cdot 10^{$1}')
    case 'var': return v
    case 'loc': return n.ref.of
    case 'int': return `\\int${n.lo ? `_{${go(n.lo)}}^{${go(n.hi)}}` : ''} ${rank(n.body) === 1 ? `(${tex(n.body, n.closed && n.lo ? n.of : v)})` : tex(n.body, n.closed && n.lo ? n.of : v)}\\,d${n.lo ? n.of : v}`
    case 'sum': return `${n.sign === '∑' ? '\\sum' : '\\prod'}_{${n.ref.of}=${go(n.lo)}}^{${go(n.hi)}} ${wrap(n.a, 2)}`
    case 'diff': return `\\frac{d${n.n > 1 ? `^{${n.n}}` : ''}}{d${n.w === 'var' ? v : n.w.of}${n.n > 1 ? `^{${n.n}}` : ''}}(${go(n.a)})`
    case 'max': case 'min': return `\\${n.t}(${go(n.a)}; ${go(n.b)})`
    case 'root': return `\\sqrt[${go(n.b)}]{${go(n.a)}}`
    case 'par': return paramTex(n.v)
    case 'unit': return n.v.fixed ? n.v.name : `\\ \\mathrm{${n.v.name}}`
    case 'use': return `${keyTex(n.v)}${n.a ? `(${go(n.a)})` : ''}`
    case 'const': return n.v === 'e' ? '\\operatorname{e}' : '\\pi'
    case 'cases': return `\\begin{cases}${n.rows.map((r) => go(r.a) + (r.when ? ` & ${r.when.map((all) => all.reduce((s, [a, sign, b], k) => s + (k && JSON.stringify(all[k - 1][2]) === JSON.stringify(a) ? '' : `${k ? ' \\land ' : ''}${go(a)}`) + `${{ '<=': '\\le ', '>=': '\\ge ', '!=': '\\ne ' }[sign] || sign}${go(b)}`, '')).join(' \\lor ')}` : '')).join(' \\\\ ')}\\end{cases}`
    case 'neg': return `-${wrap(n.a, 2)}`
    case 'deg': return `${wrap(n.a, 5)}°`
    case '+': return `${go(n.a)} + ${rank(n.b) === 1 && n.b.t === 'neg' ? `(${go(n.b)})` : go(n.b)}`
    case '-': return `${go(n.a)} - ${wrap(n.b, 2)}`
    case '*': {
      const [a, b] = [wrap(n.a, 2), wrap(n.b, 2)]
      // 2x, 3 sin x, but 2 · 5 and x · 2
      return /^[\d.]/.test(b) || n.b.t === '/' || (n.a.t === 'fn' && n.b.t !== 'fn') ? `${a} \\cdot ${b}` : `${a}${n.b.t === 'fn' ? ' ' : ''}${b}`
    }
    case '/': if (n.as === 'log') return `\\log_{${go(n.b.a)}}(${go(n.a.a)})`
      return `\\frac{${go(n.a)}}{${go(n.b)}}`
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
function plain(n, values, z = 'z') {
  const go = (m) => plain(m, values, z)
  const num = (v) => {
    const [m, e] = String(v).split('e')
    return e ? `(${m}*10^(${Number(e)}))` : `(${m})`
  }
  if (n.t === 'num') return num(n.v)
  if (n.t === 'par') return num(Number(values[n.v]))
  if (n.t === 'var') return z
  if (n.t === 'const') return n.v === 'e' ? 'exp(1)' : 'pi'
  if (n.t === 'unit') return num(n.v.size)
  if (['cases', 'int', 'sum', 'diff', 'loc', 'max', 'min', 'root'].includes(n.t)) return null
  if (n.t === 'use') {
    const at = n.a ? go(n.a) : '0'
    return at == null ? null : plain(n.body, values, at)
  }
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
const keyTex = (key) => paramTex(key).replace(/^Δ/, '\\Delta ')
const varies = (n) => n.t === 'var' || (n.t === 'int' && n.closed ? [n.lo, n.hi].some((m) => m && varies(m)) : partsOf(n).some(varies))

// ---------------------------------------------------------------- a whole line
const lettersFor = (x, y) => (x === 'x' || varOf(y) === 'x' && y === 'x' ? [x] : [x, 'x'])
// the letter of the vertical axis in a formula, never the same as the horizontal one's
const upOf = (x, y) => (varOf(y) === y && y !== x ? y : x === 'y' ? 'x' : 'y')
// what a line is about, by its left side: { letters: what varies in it, turned: is that the vertical axis }
function scopeOf(m, x, y, own = null) {
  const across = lettersFor(x, y)
  const up = upOf(x, y)
  const turned = Boolean(m) && (m[2] ? m[2] === up && !across.includes(up) : across.includes(m[1]) && m[1] !== y && !(own?.u && m[1] === 'x' && x !== 'x')) // (in physics x = 5m + 2m/s t is a place in time)
  return { letters: turned ? [up] : across, turned, known: (has) => has && ((key) => !(turned && key === x) && has(key)) }
}
// several letters are one name, never a product: car(t) = 2t
const NAME = "([A-Za-zΑ-Ωα-ω]{1,12}(?:_\\{[^{}]{1,8}\\}|_[0-9A-Za-zΑ-Ωα-ω]|[0-9₀-₉]{1,3})?'{0,3})"
const LEFT = new RegExp(`^\\s*${NAME}\\s*(?:\\(\\s*([A-Za-zΑ-Ωα-ω])\\s*\\))?\\s*:?=`)
const ALONE = new RegExp(`^\\s*${NAME}\\s*\\(\\s*([A-Za-zΑ-Ωα-ω])\\s*\\)\\s*$`)
const greekIn = (text) => text.replace(/\\(?:operatorname|mathrm|text)\{([A-Za-z]+)\}|\\([a-z]+)/g, (all, word, name) => (word ? `${word}${' '.repeat(all.length - word.length)}` : GREEK[name] ? GREEK[name] + ' '.repeat(all.length - 1) : all))
// the left side as [all of it, the name, the letter in its brackets], or null
function leftOf(text) {
  const end = text.indexOf('=')
  return end < 0 ? null : LEFT.exec(greekIn(text.slice(0, end + 1)))
}
// what a formula field puts between: its spaces and the sizes of its brackets, blanked, so that places stay true
// x^{2,0}<x<2 is x², 0 < x < 2: written on without leaving the power. As long as it was.
const unspaced = (src) => String(src ?? '').replace(/\\\\|\\ |\\left(?=\()|\\right(?=\))/g, (m) => (m === '\\\\' ? m : ' '.repeat(m.length)))
  .replace(/(\{,\}|,)(-?\d+(?:(?:\{,\}|[.,])\d+)?)(\}+)(?=\s*(?:<|≤|\\leq?(?![A-Za-z]))\s*(?:[A-Za-z]|\\[a-z]+)\s*(?:<|≤|\\leq?(?![A-Za-z])))/g, '$3$1$2')
const nameTex = (name) => /^[A-Za-z]{2,}'?$/.test(name) ? `\\mathrm{${name.replace("'", '')}}${name.endsWith("'") ? "'" : ''}` : name.replace(/^([A-Za-z]{2,})(?=_)/, '\\mathrm{$1}').replace(/^([^_])_?\{?([^{}']+)\}?('?)$/, '$1_{$2}$3')
// a function of the vertical axis, x = 3 among them. A straight line has one height at each place too, so it is an
// ordinary function; the rest is only drawn (turn), and has no areas or tangents
function across(m, n, f, x, up, values) {
  const line = varies(n) ? polyOf(f) : null
  const flat = !varies(n) || (line && !line[1] && !line[2] && !line[3])
  if (flat && !Number.isFinite(f(0))) throw new RealError(`“${x} =” needs a number that exists.`, m[0].length)
  const out = { name: m[2] ? m[1] : '', tex: `${m[2] ? `${nameTex(m[1])}(${up})` : x} = ${tex(n, up)}` }
  if (flat) return { ...out, name: '', vertical: f(0), at: () => NaN }
  if (line && !line[2] && !line[3]) return { ...out, vertical: null, line: true, at: (v) => (v - line[0]) / line[1], plain: () => `((z-(${line[0].toFixed(15)}))/(${line[1].toFixed(15)}))` }
  return { ...out, vertical: NaN, turn: f, at: () => NaN }
}
// a function whose units don't go together, or don't fit the axes, is no graph of these axes: a UnitError says so
export class UnitError extends RealError {
  constructor(r) {
    super('The units don’t go together.')
    this.r = r
    this.units = r.units
  }
}
export function read(src, x, y, values, own) {
  const r = readAny(src, x, y, values, own)
  if (r.units && (r.units.mixed || !r.units.fits || r.units.odd)) throw new UnitError(r)
  return r
}
const anyway = (...of) => {
  try {
    return readAny(...of).units || null
  } catch {
    return null
  }
}
function readAny(src, x = 'x', y = 'y', values = null, own = null) {
  const text = unspaced(src)
  const { tex: only, open, back, inside } = limits(text, x, y, own) || {}
  if (inside) throw new RealError('Put a space behind the comma, as in x², 1/2 < x < 2.', inside)
  if (open) throw unfinished('Write a condition here, such as x > 0.', open)
  if (only) {
    try {
      const r = readAny(only, x, y, values, own)
      return { ...r, tex: r.tex.replace(/\\begin\{cases\}(.*) & (.*?)\\end\{cases\}$/, '$1,\\ $2') }
    } catch (e) {
      if (!(e instanceof RealError)) throw e
      if (e.at != null) e.at = back(e.at)
      throw e
    }
  }
  const form = formOf(text, x, y, values, own)
  if (form) return planeOf(form, text, x, y, values, own)
  if (text.length > roomFor(text)) throw new RealError(`The formula is too long (at most ${roomFor(text)} characters).`, 0)
  const m = leftOf(text)
  const { letters, turned, known } = scopeOf(m, x, y, own)
  if (m?.[2] && !letters.includes(m[2])) throw new RealError(`The variable here is “${x}”, not “${m[2]}”.`, m[0].indexOf('('))
  if (own) values ??= {}
  const lone = loneOf(text, own)
  if (lone) throw unfinished(`“${lone}” isn’t set yet. Write “=” and its formula after it.`, text.length)
  const alone = turned && !m[2]
  const set = settingOf(own)
  const line = own && markedLine(text, m, letters, set, own)
  // the left side is blanked, so that places in the text stay true
  const body = line ? line.body : m ? ' '.repeat(m[0].length) + text.slice(m[0].length) : text
  const has = values && known((key) => Object.hasOwn(values, key) || Boolean(set.get(key) && (own.u || set.get(key).of)))
  // what can't be read at all is said before a letter that only lacks its value
  const given = own && { marks: line.marks, set, all: own.u }
  tokens(body, alone ? [...letters, ...lettersFor(x, y)] : letters, () => true, given, Boolean(m))
  const toks = called(tokens(body, alone ? [...letters, ...lettersFor(x, y)] : letters, has, given, Boolean(m)), letters)
  if (!toks.length) throw unfinished(alone ? `Write a number or a function of “${letters[0]}” after “=”.` : m ? `Write the function after “${m[0].endsWith(':=') ? ':=' : '='}”.` : 'Type a function, for example “2x + 1”.', text.length)
  if (alone && flat(toks).some((t) => t.k === 'var' && t.v !== letters[0])) throw new RealError(`Write a number or a function of “${letters[0]}” after “=”.`, m[0].length)
  const n = tree(toks, text.length)
  const all = values || {}
  const [g, cuts, work] = compiled(n, all)
  const q = own && inAxes(n, toks, g, turned ? [own.yu, y, own.xu, x] : [own.xu, x, own.yu, y])
  const f = withCuts(q ? q.f : g, cuts.map((c) => c / (q?.by ?? 1)))
  const more = { ...(q ? { units: q.units } : {}), ...(overlaps(n, all, cuts) ? { overlap: true } : {}), ...(heavy(n) ? { work } : {}), ...(solves(n) ? { solves: true } : {}), ...beginsAt(n, all, q?.by ?? 1) }
  if (turned) return { ...across(m, n, f, x, letters[0], all), ...more }
  const name = m ? m[1] : ''
  return { name, vertical: null, at: f, plain: () => (q ? q.plain((z) => plain(n, all, z)) : plain(n, all)), tex: `${nameTex(name) || y}${m?.[2] ? `(${x})` : ''} = ${tex(n, x)}`, ...more }
}

// 4t, 0 < t < 2: a function and behind a comma where it holds. It is one in pieces with one piece -> its text, or null. With the
// letter of the other axis in the condition, or an equation in front, it stays what formOf makes of it
const BRACE = '\\begin{cases}'
const limited = (text, x, y, own) => limits(text, x, y, own)?.tex || null
// x² + 3, 0 < x < 2: here the comma between two numbers is no decimal one
const LESS = '(?:<|≤|\\\\leq?(?![A-Za-z]))'
const COMMA = /(?<=\d)(?:\{,\}|,)(?=\s*\d)/g
// the numbers behind such a comma: the lower end, with one decimal comma at most, the letter and the upper end
const between = (letter) => new RegExp(`^\\s*(\\d+(?:(?:\\{,\\}|,)\\d+)?(?:(?!\\{,\\}|,)[^<>=≤≥;&])*?)\\s*${LESS}\\s*${letter}\\s*${LESS}\\s*([^<>=≤≥;&]*)`)
const ending = (t) => Number(t.replace(/\{,\}|,/, '.'))
// x^{2,1}/2 < x < 2: a comma inside a fraction or a power may be meant to part, so neither is guessed
const isClosed = (text, a, b) => text.split(a).length === text.split(b).length
// { tex, signs: the places that part its conditions }, { open } while there is only the comma, or { inside }: the place of an unclear one
function limits(text, x, y, own) {
  if (/\\begin/.test(text)) return null
  const signs = outer(text)
  const m = leftOf(text)
  // every comma that could part: 0,5x^2+1,5,1<x<2 has one of its three that fits. x^2,1 is no number, so 1,5 is one in x^2,1,5<x<8
  const fits = signs.some((q) => q.sign === ',') ? [] : [...text.matchAll(COMMA)].map((c) => ({ at: c.index, end: c.index + c[0].length, front: text.slice(0, c.index) })).filter(({ end, front }) =>
    isClosed(front, '(', ')') && !/(?:\^\d|[})]|(?:\{,\}|,)\d+)(?:\{,\}|,)\d+$/.test(front) && (m || speaks(front, lettersFor(x, y)[0])) &&
    lettersFor(x, y).some((l) => { const q = between(l).exec(text.slice(end)); return q && !(ending(q[1]) >= ending(q[2])) }))
  const [hidden] = fits
  if (fits.length > 1 || (hidden && !isClosed(hidden.front, '{', '}'))) return { inside: hidden.at }
  if (hidden) signs.push({ at: hidden.at, end: hidden.end, sign: ',' }), signs.sort((a, b) => a.at - b.at)
  const at = signs.findIndex((q) => q.sign === ',')
  const before = signs.slice(0, at)
  if (at < 0 || before.length > 1 || (before.length && !(m && before[0].sign === '=' && before[0].end === m[0].length))) return null
  const comma = signs[at]
  const start = m && before.length ? m[0].length : 0
  const turned = Boolean(start && m[2]) && m[2] === upOf(x, y) && !lettersFor(x, y).includes(m[2])
  const [across, up] = turned ? [[m[2]], x] : [lettersFor(x, y), upOf(x, y)]
  const body = text.slice(start, comma.at)
  const rest = text.slice(comma.end)
  // t < 2s on the axes of s(t): behind a number s is the second
  const free = greekIn(own?.u ? rest.replace(/(?<=\d)\s*[A-Za-z](?![A-Za-z(])/g, ' ') : rest).replace(NO_LETTERS, ' ')
  if (!body.trim() || /^\s*\(.*(?:;|(?<!\d\{?),|,(?!\}?\s*\d))/.test(body)) return null
  if (start && (across.includes(m[1]) || m[1] === 'r' || (m[2] && !across.includes(m[2])))) return null
  if (free.includes(up) && !across.includes(up) && !settingOf(own).has(up)) return null
  if (!signs.slice(at + 1).some((q) => q.sign !== ',')) return rest.trim() || !/\d\s*$/.test(body) ? { open: text.length } : null
  const all = signs.slice(at + 1).filter((q) => q.sign === ',').reduceRight((t, q) => `${t.slice(0, q.at)}\\land ${t.slice(q.end)}`, text)
  // a place in that text -> the place in the one that was written
  const more = signs.slice(at + 1).filter((q) => q.sign === ',')
  const back = (i) => {
    if (i < start + BRACE.length) return Math.min(i, start)
    if ((i -= BRACE.length) <= comma.at) return i
    i += comma.end - comma.at - 1
    for (const q of more) if (i > q.at) i = Math.max(q.at, i - '\\land '.length + (q.end - q.at))
    return Math.min(i, text.length)
  }
  return { tex: `${text.slice(0, start)}${BRACE}${body}&${all.slice(comma.end)}\\end{cases}`, signs: signs.slice(at), back }
}
// the same as the text of a field, for the button that adds a piece, and: does a formula say where it holds?
export const inBrace = (src, x, y, own) => limited(unspaced(src), x, y, own)
export const saysWhere = (src) => outer(unspaced(src)).some((q) => q.sign !== '=')

// ---------------------------------------------------------------- what is no function: equations, areas and ways of a point
// x² + y² = 9, y < 2x and (cos t, sin t), r = 2cos θ. What of a line is which is told by its signs outside all brackets
const RELS = /^(?:\\(?:leq?|geq?)(?![A-Za-z])|<=|>=|[<>=≤≥])/
const signOfRel = (t) => (/^(?:\\le|<=|≤)/.test(t) ? '<=' : /^(?:\\ge|>=|≥)/.test(t) ? '>=' : t)
// the places of the signs and commas that stand in no brackets: [{ at, end, sign: '<' … or ',' }]
function outer(text, from = 0, to = text.length) {
  const out = []
  let deep = 0
  for (let i = from; i < to; i++) {
    const ch = text[i]
    // a space of LaTeX (\\, \\;) is no comma
    if (ch === '\\' && /[^A-Za-z]/.test(text[i + 1] || 'a')) {
      if ('{}'.includes(text[i + 1])) deep += text[i + 1] === '{' ? 1 : -1
      i++
      continue
    }
    const comma = text.startsWith('{,}', i) ? 3 : ch === ',' || ch === ';' ? 1 : 0
    if (comma) {
      if (!deep && !(ch !== ';' && /\d$/.test(text.slice(0, i)) && /^\d/.test(text.slice(i + comma)))) out.push({ at: i, end: i + comma, sign: ',' })
      i += comma - 1
      continue
    }
    const rel = !deep && RELS.exec(text.slice(i))
    if (rel) {
      out.push({ at: i, end: i + rel[0].length, sign: signOfRel(rel[0]) })
      i += rel[0].length - 1
    } else if (ch === '\\' && /[a-zA-Z]/.test(text[i + 1] || '')) i += /^\\[A-Za-z]+/.exec(text.slice(i))[0].length - 1
    else if ('([{'.includes(ch)) deep++
    else if (')]}'.includes(ch)) deep--
  }
  return out
}
// does a letter stand in the text by itself, not in a command, a name or with an index?
const NO_LETTERS = new RegExp(`\\\\[A-Za-z]+|[A-Za-zΑ-Ωα-ω]_(?:\\{[^{}]*\\}|\\w)|max|min|${NAMES.join('|')}`, 'g')
const speaks = (text, letter) => greekIn(text).replace(NO_LETTERS, (t) => ' '.repeat(t.length)).includes(letter)
const SURFACE = /^\s*(?:z|[A-Za-z]\s*\(\s*[A-Za-z]\s*(?:,|;|\{,\})\s*[A-Za-z]\s*\))\s*:?=/
const TURN = ['θ', 'φ']
// -> { kind: 'set' | 'path' | 'polar', letters: what varies, bound: the second letter of an equation, parts: [[from, to], …] of the
// text, rels: [[part, sign, part], …] } or null for an ordinary function
function formOf(text, x, y, values, own) {
  const range = rangeOf(text)
  const way = range && formIn(text.slice(0, range.at), x, y, values, own, range.letter)
  if (range && way?.letters[0] === range.letter && way.kind !== 'set') return { ...way, parts: [...way.parts, ...range.ends.filter(Boolean)], ends: range.ends.map((q) => q && way.parts.length + (q === range.ends[1] && range.ends[0] ? 1 : 0)), marks: range.marks }
  return formIn(text, x, y, values, own)
}
// (cos t, sin t), 0 < t < π: how far the way goes -> { at: its comma, letter, ends: [[from, to] or null, …] } or null
function rangeOf(text) {
  const all = outer(text)
  const k = all.findLastIndex((q) => q.sign === ',')
  const signs = all.slice(k + 1)
  if (k < 0 || !signs.length || signs.length > 2 || signs.some((q) => q.sign[0] !== signs[0].sign[0] || q.sign === '=')) return null
  const cuts = [all[k].end, ...signs.flatMap((q) => [q.at, q.end]), text.length]
  const said = Array.from({ length: cuts.length / 2 }, (_, i) => [cuts[2 * i], cuts[2 * i + 1]])
  const i = said.length === 3 ? 1 : said.findIndex((q) => oneLetter(text.slice(...q)))
  const letter = i >= 0 && oneLetter(text.slice(...said[i]))
  if (!letter) return null
  const ends = [said[i - 1] || null, said[i + 1] || null]
  const [marks, down] = [signs.map((q) => (q.sign[1] ? '\\le ' : '<')), signs[0].sign[0] === '>']
  return { at: all[k].at, letter, ends: down ? ends.reverse() : ends, marks: down ? marks.reverse() : marks }
}
const oneLetter = (t) => (/^\s*[A-Za-zθφ]\s*$/.test(t) ? t.trim() : GREEK[/^\s*\\([a-z]+)\s*$/.exec(t)?.[1]])
function formIn(text, x, y, values, own, turn = '') {
  if (/^\s*$/.test(text) || (own?.u && /\\begin/.test(text)) || hasCases(text)) return null
  const across = lettersFor(x, y)
  const up = upOf(x, y)
  const has = (l) => Boolean(values && Object.hasOwn(values, l)) || Boolean(settingOf(own).has(l) && !settingOf(own).get(l).of)
  // (a function that is set, y(t), is no letter of an axis)
  const words = [...settingOf(own)].filter(([k, q]) => k.length === 1 && q.of).reduce((t, [k]) => t.replace(new RegExp(`${k}(?='*\\s*\\()`, 'g'), ' '), wordsOf(settingOf(own)).reduce((t, w) => t.replaceAll(w.text, ' '.repeat(w.text.length)), text))
  const says = (l, [a, b] = [0, text.length]) => speaks(words.slice(a, b), l)
  const both = (q) => says(up, q) && !has(up) && across.some((l) => says(l, q))
  const surface = up === 'y' && across.includes('x') ? (q, f) => { throw Object.assign(new RealError('This is a graph in 3D.', 0, true), { space: f }) } : () => null
  // (…, …)
  const m = leftOf(text)
  const start = m ? m[0].length : 0
  const pair = /^\s*\(/.exec(text.slice(start)) && pairIn(text, start)
  if (pair) {
    const free = [...new Set(flat(pair.flatMap((q) => tokens(' '.repeat(q[0]) + text.slice(...q), [], () => true, own ? { ...markedLine(text.slice(0, q[1]), null, ['t', ...TURN], settingOf(own), own), set: settingOf(own), all: own.u } : null, true))).filter((t) => t.k === 'par').map((t) => t.v))].filter((l) => !has(l) || l === m?.[2])
    const letter = m?.[2] || ['t', 'θ', 'φ', 's', 'u'].find((l) => free.includes(l)) || free.find((l) => l.length === 1) || (values && Object.keys(values).find((l) => l === 't')) || ''
    if (!letter) throw new RealError(`Write a letter that varies, as in “(2t; t^2)”. A single point goes under Points.`, start)
    return { kind: 'path', letters: [letter], parts: pair, rels: [], name: m?.[1] || '' }
  }
  if (SURFACE.test(text) && !across.includes('z') && up !== 'z') {
    const eq = text.indexOf('=') + 1
    if (both([eq, text.length])) return surface(null, text.slice(eq))
  }
  let all = outer(text)
  // solve(x² = 4, x): the equation itself
  const solve = /^\s*\\?(?:operatorname\{solve\}|solve)\s*\(/.exec(text)
  if (solve) {
    const end = text.lastIndexOf(')')
    const inner = outer(text, solve[0].length, end < 0 ? text.length : end)
    const comma = inner.find((q) => q.sign === ',')
    all = inner.filter((q) => q.sign !== ',')
    if (!all.length) throw unfinished('Write an equation, such as x^2 = 4.', text.length)
    return setOf(text, all, [solve[0].length, comma?.at ?? (end < 0 ? text.length : end)], across, up, true)
  }
  const signs = all.filter((q) => q.sign !== ',')
  if (!signs.length) return both() && !all.length ? surface(null, text) : null
  if (m && signs.length > 1 && signs.length === all.length && signs.every((q) => q.sign === '=')) return null
  const equals = signs.length === 1 && signs[0].sign === '='
  if (equals && !all.some((q) => q.sign === ',')) {
    const right = [signs[0].end, text.length]
    // r = 2cos θ
    if (m && m[1] === 'r' && !across.includes('r') && up !== 'r' && (TURN.includes(m[2]) || (!m[2] && (TURN.includes(turn) || TURN.some((l) => says(l, right) && !has(l) && !across.includes(l)))))) return { kind: 'polar', letters: [m[2] || turn || TURN.find((l) => says(l, right))], parts: [right], rels: [], name: '' }
    const left = text.slice(0, signs[0].at).replace(/[\s:]/g, '')
    if (text[signs[0].at - 1] === ':') return null
    if (m && !text.slice(...right).trim()) return null
    if (!text.slice(0, signs[0].at).trim()) return null
    // xy = 1: the letters of the axes, and no name of a function
    const letters = left.length > 1 && [...left].every((l) => l === up || across.includes(l))
    const twice = m && !m[2] && [up, ...across].includes(m[1]) && (m[1] === up ? says(up, right) && !has(up) : across.some((l) => says(l, right)))
    if (m && !letters && !twice) return null
  }
  // y := x², y < 4 is an equation with a condition; f(x) := x² can only have one about x
  const comma = all.find((q) => q.sign === ',')
  if (comma && m && text[signs[0].at - 1] === ':' && (m[2] || m[1] !== up)) throw new RealError('Write a condition here, such as x > 0.', comma.end)
  if (!says('z') || has('z') || !both() || up === 'z' || across.includes('z')) return setOf(text, all, [0, text.length], across, up, false)
  return surface(null, text)
}
function setOf(text, all, [from, to], across, up, solve) {
  const parts = []
  const rels = []
  let a = from
  let open = null
  for (const q of [...all, { at: to, end: to, sign: ',' }]) {
    parts.push([a, q.at])
    if (open) rels.push([parts.length - 2, open, parts.length - 1])
    else if (q.sign === ',') throw new RealError('Write a condition here, such as x > 0.', a, !text.slice(a, q.at).trim())
    open = q.sign === ',' ? null : q.sign
    a = q.end
  }
  if (rels.filter((r) => r[1] === '=').length > 1) throw new RealError('Write one equation on each line.', 0)
  return { kind: 'set', letters: across, bound: up, parts, rels, solve }
}
// the two places in "(…; …)" when the brackets go round all of the text
function pairIn(text, start) {
  const open = text.indexOf('(', start)
  let deep = 0
  let end = -1
  for (let i = open; i < text.length && end < 0; i++) {
    if ('([{'.includes(text[i])) deep++
    else if (')]}'.includes(text[i]) && !--deep) end = i
  }
  if (end < 0 || text.slice(end + 1).trim()) return null
  const commas = outer(text, open + 1, end)
  return commas.length === 1 && commas[0].sign === ',' ? [[open + 1, commas[0].at], [commas[0].end, end]] : null
}
function partOf(form, text, [a, b], own, has) {
  const letters = Object.assign([...form.letters], { bound: form.bound ? [form.bound] : [] })
  const set = settingOf(own)
  const cut = ' '.repeat(a) + text.slice(a, b - (text.slice(b - 1, b + 1) === ':='))
  const line = own && markedLine(cut, null, [...letters, ...letters.bound], set, own)
  const toks = tokens(line ? line.body : cut, letters, has, own && { marks: line.marks, set, all: own.u }, true)
  return { toks }
}
function treeOf(form, text, part, own, has) {
  const { toks } = partOf(form, text, part, own, has)
  form.ref ||= { of: form.bound }
  const sign = form.rels.find((r) => form.parts[r[2]] === part)?.[1]
  if (!toks.length) throw unfinished(form.ends?.includes(form.parts.indexOf(part)) ? 'Write something after “<”.' : form.kind !== 'set' ? 'These brackets are empty.' : sign ? `Write something after “${{ '<=': '≤', '>=': '≥' }[sign] || sign}”.` : 'One side of the equation is empty.', part[1])
  return { toks, n: tree(toks, part[1], form.bound ? [form.ref] : []) }
}
function planeOf(form, text, x, y, values, own) {
  if (own) values ??= {}
  const set = settingOf(own)
  const has = values && ((key) => Object.hasOwn(values, key) || Boolean(set.get(key) && (own.u || set.get(key).of)))
  for (const q of form.parts) treeOf(form, text, q, own, () => true)
  const parts = form.parts.map((q) => treeOf(form, text, q, own, has))
  const all = values || {}
  if (form.kind === 'set' && parts.some((q) => heavy(q.n))) throw new RealError('An equation can’t have “∫” or “∑” in it here.', 0)
  // units: everything is worked out in the SI, and the numbers of the axes are turned into it
  const typed = [...new Set(parts.flatMap((q) => unitsIn(q.toks)))]
  const [a, b] = [axisUnit(own?.xu), axisUnit(own?.yu)]
  const si = typed.length > 0
  const [bx, by] = si ? [a?.size ?? 1, b?.size ?? 1] : [1, 1]
  const f = parts.map((q) => compiled(q.n, all)[0])
  const more = { ...(parts.some((q) => solves(q.n)) ? { solves: true } : {}) }
  let gap = null
  const note = (p, q) => (gap ||= [p, q])
  const nameOf = (dims) => dims.map((d) => unitFor(d, typed))
  const off = (dim, fits) => ({ units: { dim: dim || NONE, unit: dim ? unitFor(dim, typed) : '', letter: '', fits, mixed: gap && nameOf(gap), where: gap ? 'sides' : '', odd: [own?.xu, own?.yu].find((u, k) => u && ![a, b][k]) || '' } })
  if (form.kind === 'set') {
    const zero = (n) => n.t === 'num' && !n.v
    if (si) {
      form.ref.dim = (b || axisUnit(quantityOf(y, '')?.units[0]))?.dim || null
      const dims = parts.map((q) => powers(q.n, (a || axisUnit(quantityOf(x, '')?.units[0]))?.dim || null, note))
      for (const [p, , q] of form.rels) if (dims[p] && dims[q] && !sameDim(dims[p], dims[q]) && !zero(parts[p].n) && !zero(parts[q].n)) note(dims[p], dims[q])
    }
    const { ref } = form
    const rels = form.rels.map(([p, sign, q]) => {
      const [u, v] = sign[0] === '<' ? [f[q], f[p]] : [f[p], f[q]]
      return { f: (vx, vy) => ((ref.now = vy * by), u(vx * bx) - v(vx * bx)), eq: sign === '=', strict: sign.length === 1 && sign !== '=' }
    })
    // an equation of one letter alone is solved by drawing it, but x > 2 and 1 < x < 3 say where x is already
    const alone = (n) => n.t === 'var' || n.t === 'loc'
    const lettered = (n) => alone(n) || partsOf(n).some(lettered)
    const given = form.rels.every(([p, , q]) => (alone(parts[p].n) && !lettered(parts[q].n)) || (alone(parts[q].n) && !lettered(parts[p].n)))
    const depends = (k) => rels.some((r) => [0.37, 1.9, -2.3].some((u) => [0.71, 3.1, -1.7].some((w) => {
      const [p, q] = k ? [r.f(u, w), r.f(u, w + 0.9)] : [r.f(w, u), r.f(w + 0.9, u)]
      return Number.isFinite(p) && Number.isFinite(q) && Math.abs(p - q) > 1e-9 * (1 + Math.abs(p))
    })))
    const [onX, onY] = [depends(0), depends(1)]
    if (!onX && !onY) throw new RealError(`Neither “${x}” nor “${form.bound}” is in this, so there is nothing to draw.`, 0)
    const said = form.rels.map(([p, sign, q], k) => `${k && form.rels[k - 1][2] === p ? '' : `${k ? ',\\ ' : ''}${tex(parts[p].n, x)}`} ${{ '<=': '\\le', '>=': '\\ge' }[sign] || sign} ${tex(parts[q].n, x)}`).join('')
    return { name: '', vertical: NaN, at: () => NaN, tex: said, plane: { kind: 'set', rels, area: rels.every((r) => !r.eq) }, ...more, ...(form.solve || (onX !== onY && !given) ? { solves: 'equation' } : {}), ...(si ? off(null, true) : {}) }
  }
  const [letter] = form.letters
  // what the text says of how far it goes
  const said = (form.ends || []).map((k) => k && parts[k].n)
  const ends = said.map((n, k) => {
    const v = n && compiled(n, all)[0](NaN)
    if (n && !Number.isFinite(v)) throw new RealError('Write where a piece holds as an interval, such as 0 ≤ x < 2.', form.parts[form.ends[k]][0])
    return v
  })
  const both = parts.slice(0, 2)
  const until = (lo, hi) => ({ lo: ends[0] ?? (ends[1] <= lo ? ends[1] - (hi - lo) : lo), hi: ends[1] ?? (ends[0] >= hi ? ends[0] + (hi - lo) : hi) })
  const told = said.length ? `,\\ ${said[0] ? tex(said[0], letter) + form.marks[0] : ''}${nameTex(letter)}${said[1] ? form.marks.at(-1) + tex(said[1], letter) : ''}` : ''
  const curved = parts.some((q) => flat(q.toks).some((t) => t.k === 'fn' && /sin|cos|tan/.test(t.v)))
  const full = 2 * Math.PI
  if (form.kind === 'polar') {
    const fits = !si || !a || !b || (sameDim(a.dim, b.dim) && sameDim(powers(parts[0].n, NONE, note) || a.dim, a.dim))
    const at = (u) => [(f[0](u) * Math.cos(u)) / bx, (f[0](u) * Math.sin(u)) / by]
    const turns = turnsOf(at)
    return { name: '', vertical: NaN, at: () => NaN, tex: `r = ${tex(parts[0].n, letter)}${told}`, plane: { kind: 'path', polar: true, letter, at, ...until(0, full * (turns || 1)), round: turns > 0 && !told }, ...more, ...(si ? off(powers(parts[0].n, NONE, () => null), fits) : {}) }
  }
  const time = si && own?.u ? axisUnit(letter === 't' ? 's' : quantityOf(letter, '')?.units[0]) : null
  const at = (u) => [f[0](u) / bx, f[1](u) / by]
  const dims = si ? both.map((q) => powers(q.n, time?.dim || null, note)) : []
  const wrong = dims.findIndex((d, k) => d && [a, b][k] && !sameDim(d, [a, b][k].dim) && !(parts[k].n.t === 'num' && !parts[k].n.v))
  const round = curved && [0.3, 1.7, 4].every((u) => ((p, q) => !Number.isFinite(p[0] + p[1]) || Math.hypot(p[0] - q[0], p[1] - q[1]) <= 1e-9 * (1 + Math.hypot(...p)))(at(u), at(u + full)))
  return { name: form.name, vertical: NaN, at: () => NaN, tex: `${form.name ? `${nameTex(form.name)} = ` : ''}(${both.map((q) => tex(q.n, letter)).join(';\\ ')})${told}`, plane: { kind: 'path', letter, at, ...until(...(round ? [0, full] : own?.u ? [0, 10] : [-10, 10])), round: round && !told }, ...more, ...(si ? { units: { ...off(dims[wrong] ?? null, wrong < 0).units, axis: 'xy'[wrong] } } : {}) }
}

// ---------------------------------------------------------------- units, and what the task has set
// own: { u: 1 in physics, set: [[line, how its letters are read: 0 as in a text, 1 as in the calculator, 2 there without
// minding capitals], …], xu, yu: the units of the axes }. The axes of a figure hold it as u and d (public/figure.js)
export const ownOf = (a) => (a.u || a.d ? { u: a.u || 0, set: a.d || [], xu: a.xu, yu: a.yu } : null)

// a line with the places of its units; body: with the left side blanked and \mathrm{km/h} as (km/h)
function markedLine(text, m, letters, set, { u }) {
  const start = m ? m[0].length : 0
  const single = [...set].filter(([k]) => k.length === 1)
  const time = letters.includes('t') || set.has('t')
  const inner = boundIn(text)
  const seen = wordsOf(set).reduce((t, w) => t.replaceAll(w.text, ' '.repeat(w.text.length)), text)
  const found = u ? scan(plainCases(seen), false, null, time, single.filter(([, q]) => q.of).map(([k]) => k), [...letters, ...inner, ...single.map(([k]) => k)]) : []
  return { ...marked(text, start, found, [...letters, ...inner]), start }
}
function marked(text, start, found, letters) {
  const marks = new Map()
  const units = found.filter((q) => q.from >= start && ['unit', 'const'].includes(q.kind))
  for (const q of found) {
    if (q.from < start) continue
    if (q.kind === 'guess' && !letters.includes(q.name)) throw new RealError(`Is “${q.name}” a unit or your own letter? Write “1${q.name}” for the unit, “\\${q.name}” for the letter.`, q.from)
    // 5s on an axis called s is its letter, where no other unit makes it a speed
    if (letters.includes(text.slice(q.from, q.to)) && (units.length < 2 || q.kind === 'guess')) continue
    if (q.kind === 'both' || q.kind === 'maybe') marks.set(q.from, { ...q, kind: 'unit' })
    else if (q.kind !== 'guess') marks.set(q.from, q)
  }
  const body = ' '.repeat(start) + text.slice(start).replace(/\\(?:text|mathrm|textrm|mbox)\{([^{}]*)\}/g, (all, word, at) => (marks.get(start + at)?.kind === 'own' ? all : `${' '.repeat(all.length - word.length - 2)}(${word})`))
  return { marks, body }
}

// what the lines of the task set, by name: { of: the letter of a function or '', body: its tree or null, units, i: its place }
const settings = new Map()
const HEAD = /^\s*(?:\\(?:text|mathrm|operatorname)\{([A-Za-z]{1,12})\}|(\\Delta\s*)?([A-Za-z]{1,12}|[Α-Ωα-ω])|\\([a-z]+))(?:_(?:\{([^{}]*)\}|(\w)))?\s*('{0,3})\s*(?:\(\s*(?:\\(?:text|mathrm)\{([A-Za-z])\}|([A-Za-zΑ-Ωα-ω]))\s*\))?\s*:?=/
function settingOf(own) {
  if (!own?.set?.length) return new Map()
  const key = JSON.stringify([own.u, own.set])
  if (settings.has(key)) return settings.get(key)
  const set = new Map()
  own.set.forEach(([line, calc], i) => {
    const text = unspaced(line)
    const m = HEAD.exec(text)
    const letter = m && (m[1] || m[3] || GREEK[m[4]])
    if (!letter) return
    const sub = (m[5] ?? m[6] ?? '').replace(/\\(?:text|mathrm)|[\\{}\s]/g, '')
    const name = `${m[2] ? 'Δ' : ''}${letter}${sub ? `_${sub}` : ''}${m[7]}`
    const of = m[8] || m[9] || ''
    const is = { of, body: null, units: [], i }
    try {
      const single = [...set].filter(([k]) => k.length === 1)
      const [funcs, names] = [single.filter(([, q]) => q.of), single.filter(([, q]) => !q.of)].map((l) => l.map(([k]) => k))
      const inner = boundIn(text)
      const found = own.u ? scan(plainCases(text), calc === 2, calc ? null : new Set([...names, ...funcs, ...inner, of].filter(Boolean)), of === 't' || set.has('t'), funcs, [...names, ...inner]) : []
      // v = 3 · 5 = 15: the first side says it
      const end = /=|\\approx|\\quad|[,;]\s*$/.exec(withoutCases(text.slice(m[0].length)))
      const { marks, body } = marked(end ? text.slice(0, m[0].length + end.index) : text, m[0].length, found, [of, ...inner])
      const toks = tokens(body, [of], () => true, { marks, set, all: true })
      is.body = tree(toks, text.length)
      is.units = unitsIn(toks)
    } catch (e) {
      if (!(e instanceof RealError)) throw e
    }
    // x := x + 1 says nothing new of a function
    set.delete(name)
    set.set(name, is)
  })
  if (settings.size > 60) settings.clear()
  settings.set(key, set)
  return set
}
const unitsIn = (toks) => [...new Set(flat(toks).flatMap((t) => (t.k === 'unit' ? [t.v.fixed ? 'N' : t.v.name] : t.k === 'use' ? t.v.is.units : [])))]
const usesIn = (n) => [...(n.t === 'use' ? [n.i, ...usesIn(n.body)] : []), ...partsOf(n).flatMap(usesIn)]
const lettersIn = (n) => [...(n.t === 'par' ? [n.v] : []), ...(n.body ? lettersIn(n.body) : []), ...partsOf(n).flatMap(lettersIn)]
// the lines that these formulas need, of all that the task has set: what a figure takes along
export function needed(formulas, x, y, own) {
  const set = settingOf(own)
  const need = new Set()
  for (const src of set.size ? formulas : []) {
    try {
      const { toks, form, end } = tokensOf(src, x, y, own)
      const text = unspaced(src)
      const all = form ? form.parts.map((q) => treeOf(form, text, q, own, () => true).n) : [tree(toks, end)]
      for (const i of all.flatMap(usesIn)) need.add(i)
    } catch {}
  }
  return own?.set?.filter((_, i) => need.has(i)) || []
}
// what the student has set, in the order it is written; what comes after the graph (later) only adds names that are new.
// A line can bring what the calculator made of it as well, v(t) := x′(t) and its result: that is read where the line can't be
export function allSet(lines, later = [], u = 0) {
  const nameOf = ([tex]) => {
    const m = HEAD.exec(unspaced(tex))
    return m && [m[2] || '', m[1] || m[3] || m[4], (m[5] ?? m[6] ?? '').replace(/\\(?:text|mathrm)|[\\{}\s]/g, ''), m[7]].join('_')
  }
  const fits = (q) => q[0].length <= roomFor(q[0])
  const all = lines.filter((q) => nameOf(q) && fits(q))
  const had = new Set(all.map(nameOf))
  const out = []
  for (const [tex, how, made] of [...all, ...later.filter((q) => fits(q) && nameOf(q) && !had.has(nameOf(q)))]) {
    const reads = (q) => [...settingOf({ u, set: [...out, q] }).values()].at(-1)?.body
    const other = made && !reads([tex, how]) && [HEAD.exec(unspaced(tex))?.[0].replace(/ +/g, ' ') + made, how]
    out.push(other && fits(other) && reads(other) ? other : [tex, how])
  }
  return out
}
// the functions that are set, x(t) := …: [{ tex: x(t), of: t }], the last one of each name
export const functionsSet = (own) => [...settingOf(own)].filter(([, q]) => q.of && q.body).map(([name, q]) => ({ tex: `${nameTex(name)}\\left(${paramTex(q.of)}\\right)`, of: q.of }))
// does this line set a name to something that can be read? m := 2 kg, and not m := or m := 2 +
export function setsNow(tex, u = 0) {
  const said = /^[^=]*:=(.*)$/s.exec(unspaced(tex))?.[1]
  // units alone (v := m/s) still wait for their number
  if (!said || (u && !/[\d\\]/.test(said.replace(/\\(?:[dt]?frac|cdot|left|right|mathrm|text)/g, '')))) return false
  return Boolean([...settingOf({ u, set: [[tex, u]] }).values()].at(-1)?.body)
}
// The functions that the rows of a graph set themselves, for the formula `src` of one of them: after `lines`, each behind
// those it uses. One that is made of src itself is left out, or the two would wait for each other
export function withRows(lines, rows, src = '', u = 0) {
  const flatText = (t) => greekIn(unspaced(t)).replace(/\\(?:left|right|mathrm|operatorname|text)|[{}\s\\]/g, '')
  const of = (t) => leftOf(unspaced(t))?.[1].replace(/[{}'\s]/g, '') || ''
  const uses = (t, name) => new RegExp(`(?<![A-Za-z])d?${name.replace(/[_]/g, '_')}(?:'*|\\^(?:prime)+)\\(|frac(?:d|d\\^\\d)${name}(?:\\(|d)`).test(flatText(t).replace(/^[^=]*=/, ''))
  const all = rows.filter((t) => /^[^=]*:=/.test(t) && of(t)).map((t) => ({ t, name: of(t) }))
  let back = [of(src)].filter(Boolean)
  const out = new Set()
  while (back.length) {
    const more = all.filter((q) => !out.has(q) && back.some((name) => uses(q.t, name)))
    more.forEach((q) => out.add(q))
    back = more.map((q) => q.name)
  }
  let left = all.filter((q) => !out.has(q))
  const line = [...lines]
  while (left.length) {
    const ready = left.filter((q) => !left.some((o) => o !== q && uses(q.t, o.name)))
    if (!ready.length) break
    line.push(...ready.map((q) => [q.t, u]))
    left = left.filter((q) => !ready.includes(q))
  }
  return line
}
// the letter that a function goes by, in E(h) := …, and in E(h) or E of the task alone, or ''
export function argOf(src, own) {
  const text = unspaced(src)
  const m = /^\s*([A-Za-z]{1,12}|[Α-Ωα-ω])(?:_(?:\{([^{}]*)\}|(\w)))?\s*(?:\(\s*([A-Za-zΑ-Ωα-ω])\s*\)\s*(:?=|$)|$)/.exec(text)
  if (!m) return ''
  const sub = m[2] ?? m[3]
  const of = settingOf(own).get(m[1] + (sub ? `_${sub}` : ''))?.of || ''
  return m[4] ? (m[5] || of ? m[4] : '') : of
}

// what a formula is in: the powers of its unit, or null when they are not known (a slider may be anything). mixed():
// metres and seconds were added up
function powers(n, of, mixed) {
  const go = (m) => powers(m, of, mixed)
  if (n.t === 'num' || n.t === 'const') return NONE
  if (n.t === 'par') return null
  if (n.t === 'var') return of
  if (n.t === 'unit') return n.v.dim
  if (n.t === 'loc') return n.ref.dim || null
  if (n.t === 'int') {
    const no = (m) => m.t === 'num' && !m.v
    const ends = (n.lo ? [n.lo, n.hi] : [n.hi]).filter((m) => !no(m)).map(go)
    if (ends[0] && ends[1] && !sameDim(ends[0], ends[1])) mixed(ends[0], ends[1])
    const by = ends.find(Boolean) || null
    if (n.ref) n.ref.dim = by
    const f = powers(n.body, n.closed ? by : of, mixed)
    return f && by && f.map((v, i) => v + by[i])
  }
  if (n.t === 'sum') {
    n.ref.dim = NONE
    const f = go(n.a)
    return n.sign === '∑' || (f && sameDim(f, NONE)) ? f : null
  }
  if (n.t === 'diff') {
    const [f, by] = [go(n.a), n.w === 'var' ? of : n.w.dim]
    return f && by && f.map((v, i) => v - n.n * by[i])
  }
  if (n.t === 'use') return powers(n.body, n.a ? go(n.a) : null, mixed)
  if (n.t === 'cases') {
    const zero = (m) => m.t === 'num' && !m.v
    for (const [p, , q] of n.rows.flatMap((r) => (r.when || []).flat())) {
      const [a, b] = [go(p), go(q)]
      if (a && b && !sameDim(a, b) && !zero(p) && !zero(q)) mixed(a, b, 'border')
    }
    const all = n.rows.filter((r) => !zero(r.a)).map((r) => go(r.a)).filter(Boolean)
    const odd = all.find((d) => !sameDim(d, all[0]))
    if (odd) mixed(all[0], odd, 'piece')
    return all[0] || null
  }
  const a = go(n.a)
  if (n.t === 'neg') return a
  if (n.t === 'deg') return NONE
  if (n.t === 'fn') {
    if (n.name === 'abs') return a
    const by = { sqrt: 1 / 2, cbrt: 1 / 3 }[n.name]
    return by ? a && a.map((v) => v * by) : NONE
  }
  const b = go(n.b)
  if (n.t === '*' || n.t === '/') return a && b && a.map((v, i) => v + (n.t === '*' ? 1 : -1) * b[i])
  if (n.t === 'root') return a && !varies(n.b) && !holdsLetter(n.b) ? a.map((v) => v / compile(n.b, {})(0)) : null
  if (n.t === '^') return a && sameDim(a, NONE) ? NONE : a && !varies(n.b) && !holdsLetter(n.b) ? a.map((v) => v * compile(n.b, {})(0)) : null
  if (a && b && !sameDim(a, b)) mixed(a, b)
  return a || b
}
// A function whose formula has units, worked out in the SI, as a function between the numbers of the two axes; null when
// it has none. units: { dim, unit: how its values are written, letter: their usual one, fits: does the axis have such a
// unit, mixed: the two units that were added up }
function inAxes(n, toks, f, [from, fromName, to]) {
  const typed = unitsIn(toks)
  if (!typed.length) return null
  const [a, b] = [axisUnit(from), axisUnit(to)]
  let mixed = null
  let gap = null
  let where = ''
  const dim = powers(n, (a || axisUnit(quantityOf(fromName, '')?.units[0]))?.dim || null, (p, q, at = '') => ((where = mixed ? where : at), (gap ||= [p, q]), (mixed ||= [p, q].map((d) => unitFor(d)))))
  const fits = !b || !dim || sameDim(dim, b.dim)
  const [by, over] = [a?.size ?? 1, fits ? b?.size ?? 1 : 1]
  // 20 °C is a place on a scale: it is counted in °C, and moved onto an axis in kelvins and back
  const warm = dim && sameDim(dim, unitSize('K').dim) && b && fits
  const celsius = typed.includes('°C')
  const add = !warm ? 0 : celsius && !String(to).includes('°C') ? 273.15 : !celsius && String(to).includes('°C') ? -273.15 : 0
  return {
    by,
    f: (v) => (f(v * by) + add) / over,
    plain: (go) => ((s) => s && `((${s}+(${add}))/(${over}))`)(go(`(z*(${by}))`)),
    units: { dim, unit: dim ? unitFor(dim, typed) : '', letter: dim ? letterFor(dim) : '', fits, mixed, where, odd: [from, to].find((u, k) => u && ![a, b][k]) || '', ...(gap ? { gap, typed } : {}) },
  }
}
// the unit that one axis would need for this function: { axis: 'x' or 'y', unit }, or null when no single one does it
export function axisOffer(src, x, y, values, own) {
  const now = own?.u && anyway(src, x, y, values, own)
  if (!now) return null
  const was = axisUnit(own.xu)
  for (const unit of quantityOf(x, '')?.units || []) {
    const u = axisUnit(unit)
    if (!u || (was && sameDim(was.dim, u.dim))) continue
    const r = own.xu && anyway(src, x, y, values, { ...own, xu: unit })
    if (r && !r.mixed && r.fits && !r.odd) return { axis: 'x', unit }
  }
  return !now.mixed && now.unit && (!own.xu || was) ? { axis: 'y', unit: now.unit } : null
}
export const unitTex = (unit) => {
  const flat = (t) => t.replace(/^\((.*)\)$/, '$1').replace(/[²³]/g, (d) => `^${d === '²' ? 2 : 3}`).replace(/\^(\d+)/g, '^{$1}').replace(/·/g, '\\cdot ').replace(/Ω/g, '\\Omega ').replace(/µ/g, '\\mu ')
  const [up, down] = unit.split('/')
  return down ? `\\frac{${flat(up)}}{${flat(down)}}` : flat(up)
}
// the unit that one number lacks in a sum of two kinds: { number, unit, src: the formula with it }. Only when exactly one
// number and one unit make the whole formula fit; a number in a power or in a plain fraction has none to lack
export function unitOffer(src, x, y, values, own) {
  const was = own?.u && anyway(src, x, y, values, own)
  if (!was?.gap) return null
  const text = unspaced(src)
  const toks = flat(tokensOf(src, x, y, own).toks)
  const [p, q] = was.gap
  const found = []
  toks.forEach((t, k) => {
    if (t.k !== 'num') return
    let next = k + 1
    while (toks[next]?.k === 'frac' || toks[next]?.k === '(') next++
    if (toks[next]?.k === 'unit') return
    const before = toks[k - 1]
    if ((before?.k === 'op' && before.v === '^') || (before?.v === '{' && toks[k - 2]?.k === 'op' && toks[k - 2].v === '^')) return
    if (before?.v === '{' && toks[k + 1]?.v === '}' && ((toks[k - 2]?.k === 'frac' && toks[k + 3]?.k === 'num' && toks[k + 4]?.v === '}') || (toks[k - 2]?.v === '}' && toks[k - 3]?.k === 'num' && toks[k - 5]?.k === 'frac'))) return
    const number = /^[0-9]*(?:(?:\.|,|\{,\})[0-9]+)?/.exec(text.slice(t.at))[0]
    const end = t.at + number.length
    for (const dim of [q.map((v, i) => v - p[i]), p.map((v, i) => v - q[i])]) {
      const unit = unitFor(dim, was.typed)
      if (!unit) continue
      const put = unitTex(unit)
      const next = `${String(src).slice(0, end)}${put}${/[a-zµ]$/i.test(put) && /^\s*(?:[A-Za-z(]|\\[a-z])/.test(text.slice(end)) && !/^\s*\\(?:cdot|times|right|end(?![a-z])|land(?![a-z]))/.test(text.slice(end)) ? '\\cdot ' : ''}${String(src).slice(end)}`
      const r = anyway(next, x, y, values, own)
      if (r && !r.mixed) found.push({ number: number.replace('{,}', ','), unit, src: next, fits: r.fits })
    }
  })
  const best = found.some((f) => f.fits) ? found.filter((f) => f.fits) : found
  return best.length === 1 ? { number: best[0].number, unit: best[0].unit, src: best[0].src } : null
}
// the name of a function that the student has set, alone in its row: h is h(t)
const called = (toks, letters) => {
  const [t] = toks
  return toks.length === 1 && t.k === 'use' && t.v.is.of && t.v.is.body ? [t, { k: '(', v: '(', at: t.at }, { k: 'var', v: letters[0], at: t.at }, { k: ')', v: ')', at: t.at }] : toks
}
function tokensOf(src, x, y, own) {
  const told = limits(unspaced(src), x, y, own)
  if (told?.tex) {
    const r = tokensOf(told.tex, x, y, own)
    for (const t of new Set(flat(r.toks))) t.at = told.back(t.at)
    return { ...r, end: unspaced(src).length }
  }
  const text = unspaced(src)
  const form = formOf(text, x, y, null, own)
  if (form) return { toks: form.parts.flatMap((q) => [{ k: 'sep', at: q[0] }, ...partOf(form, text, q, own, () => true).toks]), form, end: text.length }
  const m = leftOf(text)
  const { letters, known } = scopeOf(m, x, y, own)
  const line = own ? markedLine(text, m, letters, settingOf(own), own) : null
  return { toks: called(tokens(line ? line.body : m ? ' '.repeat(m[0].length) + text.slice(m[0].length) : text, letters, known(() => true), own && { marks: line.marks, set: settingOf(own), all: own.u }), letters), end: text.length }
}
// car(t) alone, where nothing says what car is: a function that is about to be written, no product of letters
function loneOf(text, own) {
  const m = ALONE.exec(greekIn(text))
  if (!m || Object.hasOwn(FUNCS, m[1])) return ''
  const key = m[1].replace(/[{}]/g, '')
  return settingOf(own).has(key) || settingOf(own).get(key.replace(/'+$/, ''))?.of ? '' : `${m[1].replace(/_\{(.*)\}/, '_$1')}(${m[2]})`
}
// the same, or null when it can't be read
export function tryRead(src, x, y, values, own) {
  try {
    return read(src, x, y, values, own)
  } catch {
    return null
  }
}
// a formula as it was typed, "v = 5 - 9,81t", as the LaTeX of a formula field: v=5-9,81t.  One that is
// LaTeX already, or can't be read, stays as it is
export function fieldTex(src, x = 'x', y = 'y') {
  const text = String(src ?? '')
  if (/[\\{}]/.test(text)) return text
  const r = tryRead(text, x, y, Object.fromEntries(lettersOf(text, x, y).map((l) => [l, 1])))
  if (!r) return text
  return toField(text.includes('=') ? r.tex : r.tex.slice(r.tex.indexOf('=') + 1))
}
function toField(t) {
  const known = new Set(['sin', 'cos', 'tan', 'sinh', 'cosh', 'tanh', 'arcsin', 'arccos', 'arctan', 'ln', 'lg'])
  return t
    .replace(/\\operatorname\{e\}/g, 'e')
    .replace(/\\operatorname\{(\w+)\}/g, (all, n) => (known.has(n) ? `\\${n}` : all))
    .replace(/\{\}\^\{3\}\\sqrt/g, '\\sqrt[3]')
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/\|([^|]*)\|/g, '\\left|$1\\right|')
    .replace(/\(/g, '\\left(')
    .replace(/\)/g, '\\right)')
    .replace(/\s+/g, (_, at, all) => (/\\[a-z]+$/.test(all.slice(0, at)) ? ' ' : ''))
}

// ---------------------------------------------------------------- the graph is pulled by hand
// the formula of the same graph moved by h to the right and k up, for the formula field, or null when it can't be
// said. The form it was written in stays: a line changes its last number, (x - 1)² its number in the brackets, and
// x² + 2x its numbers; else x becomes x - h.
const round6 = (v) => Number(Number(v).toPrecision(6)) + 0
const num = (v) => ({ t: 'num', v })
// a number put at the end of a sum
const plus = (n, v) => (!v ? n : !n ? num(v) : v < 0 ? { t: '-', a: n, b: num(-v) } : { t: '+', a: n, b: num(v) })
function termsOf(n, sign = 1) {
  if (n.t === '+' || n.t === '-') return [...termsOf(n.a, sign), ...termsOf(n.b, n.t === '-' ? -sign : sign)]
  if (n.t === 'neg') return termsOf(n.a, -sign)
  return [{ sign, n }]
}
const sumOf = (terms) => terms.reduce((out, { sign, n }) => (n.t === 'num' ? (out ? plus(out, sign * n.v) : num(sign * n.v)) : !out ? (sign < 0 ? { t: 'neg', a: n } : n) : { t: sign < 0 ? '-' : '+', a: out, b: n }), null)
// the numbers of a polynomial up to x³, lowest first, or null
function polyOf(f) {
  const at = [-3, -1, 1, 3].map((x) => f(x))
  const [even, odd] = [[(at[0] + at[3]) / 2, (at[1] + at[2]) / 2], [(at[3] - at[0]) / 2, (at[2] - at[1]) / 2]]
  const [c, d] = [(even[0] - even[1]) / 8, (odd[0] - 3 * odd[1]) / 24]
  const p = [even[1] - c, odd[1] - d, c, d].map((v) => (Math.abs(v) < 1e-12 ? 0 : v))
  return [-7.3, -2.2, 0, 0.41, 4.9, 11].every((x) => Math.abs(p[0] + x * (p[1] + x * (p[2] + x * p[3])) - f(x)) <= 1e-7 * (1 + Math.abs(f(x)))) ? p : null
}
// Is there something to work out in a formula: two numbers beside each other, like terms, a fraction in a fraction? Told
// from how it is written, with no calculator, so Enter never waits for a formula that is short already
export function loose(src, x = 'x', y = 'y', own = null) {
  try {
    const { toks, end } = tokensOf(src, x, y, own)
    return looseIn(tree(toks, end))
  } catch {
    return false
  }
}
// (pieces and functions of other rows are left as they are)
const hardly = (n) => ['cases', 'use'].includes(n.t) || partsOf(n).some(hardly)
// A formula with units, worked out by itself: ½ · 9,81 m/s² t² + 3 m/s t + 2 m/s t has two terms, and the integral of
// 10 m/s is 10 m/s · t. Only where it is a sum of powers of the letter with numbers that end, and holds no name or
// constant: their values would take the place of what the student calls them. null when it can't be made so
export function inOneUnit(src, x, y, own) {
  try {
    const text = unspaced(src)
    const { toks, form, end } = tokensOf(src, x, y, own)
    const m = leftOf(text)
    if (form || scopeOf(m, x, y, own).turned) return null
    const n = tree(toks, end)
    const typed = unitsIn(toks)
    const holds = (q) => ['use', 'par', 'const', 'cases'].includes(q.t) || (q.t === 'unit' && q.v.fixed) || partsOf(q).some(holds)
    if (!typed.length || typed.includes('°C') || holds(n)) return null
    const across = axisUnit(own.xu) || axisUnit(quantityOf(x, '')?.units[0])
    let odd = false
    const dim = powers(n, across?.dim || null, () => (odd = true))
    const p = polyOf(compiled(n, {})[0])
    if (!p || !dim || !across || odd) return null
    const term = (v, k) => {
      const of = dim.map((d, i) => d - k * across.dim[i])
      // m/s, or km/h where these were written
      const names = [unitFor(of, typed), ...typed.flatMap((p) => typed.map((q) => `${p}/${q}`)).filter((q) => axisUnit(q) && sameDim(axisUnit(q).dim, of))]
      const all = names.map((name) => ({ name, c: v / (axisUnit(name)?.size || 1) })).map((q) => ({ ...q, short: Number(q.c.toPrecision(6)) }))
      const best = all.filter((q) => Math.abs(q.c - q.short) <= 1e-7 * Math.abs(q.c)).sort((p, q) => String(p.short).length - String(q.short).length)[0]
      if (!best) return null
      const { name, short } = best
      const power = k ? `${name && !name.includes('/') ? '\\cdot ' : ''}${x}${k > 1 ? `^${k}` : ''}` : ''
      const up = (t) => t.replace(/[⁰¹²³⁴-⁹⁻]+/g, (e) => `^{${[...e].map((d) => ('⁰¹²³⁴⁵⁶⁷⁸⁹'.includes(d) ? '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d) : '-')).join('')}}`).replace(/·/g, '\\cdot ')
      const [over, under] = name.split('/')
      return { sign: short < 0 ? '-' : '+', tex: `${Math.abs(short)}${under ? `\\frac{${up(over)}}{${up(under.replace(/[()]/g, ''))}}` : up(name)}${power}` }
    }
    const all = p.map((v, k) => (v ? term(v, k) : undefined)).filter((q) => q !== undefined)
    if (!all.length || all.includes(null)) return null
    // 5 m + 3 m/s t stays in that order
    if (varies(termsOf(n)[0].n)) all.reverse()
    const body = all.map((q, k) => (k || q.sign === '-' ? q.sign : '') + q.tex).join('')
    return String(src).slice(0, m ? m[0].length : 0) + (/\d(?:,|\{,\})\d/.test(src) ? body.replace(/\./g, ',') : body)
  } catch {
    return null
  }
}
const bare = (n) => n.t === 'num' || (n.t === 'neg' && bare(n.a))
const factorsOf = (n) => (n.t === '*' ? [...factorsOf(n.a), ...factorsOf(n.b)] : n.t === 'neg' ? [{ t: 'num', v: -1 }, ...factorsOf(n.a)] : [n])
const twice = (list) => new Set(list).size < list.length
const wholes = (a, b) => (b ? wholes(b, a % b) : Math.abs(a))
function looseIn(n) {
  if (['int', 'sum', 'diff'].includes(n.t)) return !hardly(n)
  if (['cases', 'max', 'min', 'root'].includes(n.t) || n.as) return false
  if ((n.a && n.t !== 'use' && looseIn(n.a)) || (n.b && looseIn(n.b))) return true
  if (n.t === 'neg') return n.a.t === 'neg'
  if (n.t === '+' || n.t === '-') return twice(termsOf(n).map((q) => JSON.stringify(factorsOf(q.n.t === '/' && bare(q.n.b) ? q.n.a : q.n).filter((f) => !bare(f) && !(f.t === '/' && bare(f.a) && bare(f.b))).map((f) => JSON.stringify(f)).sort())))
  if (n.t === '*') {
    const all = factorsOf(n)
    return all.filter((f) => bare(f) && f.v !== -1).length > 1 || twice(all.filter((f) => !bare(f)).map((f) => JSON.stringify(f.t === '^' ? f.a : f)))
  }
  if (n.t === '/') {
    if (n.a.t === '/' || n.b.t === '/' || (bare(n.b) && Math.abs(n.b.v) === 1)) return true
    const [a, b] = [n.a, n.b].map((q) => factorsOf(q).filter((f) => bare(f) && f.v !== -1).map((f) => f.v))
    return Boolean(a.length && b.length && (![...a, ...b].every(Number.isInteger) || wholes(a[0], b[0]) > 1))
  }
  return n.t === '^' && ((bare(n.a) && bare(n.b)) || n.a.t === '^')
}
const count = (n) => (n.t === 'var' ? 1 : partsOf(n).reduce((s, m) => s + count(m), 0))
const holdsLetter = (n) => n.t === 'par' || partsOf(n).some(holdsLetter)
// x and x ± a number, each moved by h
function shifted(n, h) {
  if (n.t === 'var') return plus(n, round6(-h))
  if ((n.t === '+' || n.t === '-') && n.a.t === 'var' && n.b.t === 'num') return plus(n.a, round6((n.t === '-' ? -n.b.v : n.b.v) - h))
  return n.a ? { ...n, a: shifted(n.a, h), ...(n.b ? { b: shifted(n.b, h) } : {}) } : n
}
const hard = (n) => ['cases', 'int', 'sum', 'diff', 'max', 'min', 'root'].includes(n.t) || Boolean(n.as) || partsOf(n).some(hard)
export function carried(src, x, y, values, h, k, own = null) {
  if (own && (settingOf(own).size || own.u) && (needed([src], x, y, own).length || tryRead(src, x, y, values, own)?.units)) return null
  try {
    const text = unspaced(src)
    const m = leftOf(text)
    const body = m ? text.slice(m[0].length) : text
    const { letters, turned } = scopeOf(m, x, y, own)
    if (turned) {
      x = letters[0]
      y = ''
      ;[h, k] = [k, h]
    }
    const n = tree(tokens(body, letters, (key) => Object.hasOwn(values, key)), text.length)
    if (hard(n)) return null
    const f = compile(n, values)
    const p = polyOf(f)
    let out
    let up = k
    if (p && !p[2] && !p[3]) (out = n), (up = k - p[1] * h)
    else if (h && p && count(n) > 1 && !holdsLetter(n) && p.every((v) => Math.abs(round6(v) - v) <= 1e-12 * Math.abs(v))) {
      const [a, b, c, d] = p
      const to = [a - b * h + c * h * h - d * h ** 3 + k, b - 2 * c * h + 3 * d * h * h, c - 3 * d * h, d].map((v) => (Math.abs(v) < 1e-9 ? 0 : round6(v)))
      const power = (e) => (e === 1 ? { t: 'var' } : { t: '^', a: { t: 'var' }, b: num(e) })
      out = sumOf([3, 2, 1, 0].filter((e) => to[e]).map((e) => ({ sign: Math.sign(to[e]), n: e ? (Math.abs(to[e]) === 1 ? power(e) : { t: '*', a: num(Math.abs(to[e])), b: power(e) }) : num(Math.abs(to[e])) }))) || num(0)
      up = 0
    } else out = h ? shifted(n, h) : n
    if (up) {
      const terms = termsOf(out)
      const last = terms.findLast((q) => q.n.t === 'num')
      if (last) {
        const v = round6(last.sign * last.n.v + up)
        Object.assign(last, { sign: v < 0 ? -1 : 1, n: num(Math.abs(v)) })
        out = sumOf(terms.filter((q) => q !== last || v)) || num(0)
      } else out = plus(out, round6(up))
    }
    const right = toField(tex(out, x))
    const line = String(src).slice(0, m ? m[0].length : 0) + right
    const g = read(turned ? right : line, x, y, values).at
    // what is written has to be the graph that was pulled
    const same = [-9.3, -3.1, -0.7, 0.3, 1.7, 4.4, 12.6].every((v) => {
      const [was, is] = [f(v) + k, g(v + h)]
      return Number.isFinite(was) !== Number.isFinite(is) ? Math.abs(f(v + 1e-7) - f(v - 1e-7)) > 1 || !Number.isFinite(f(v)) : !Number.isFinite(was) || Math.abs(was - is) <= 1e-4 * (1 + Math.abs(was))
    })
    return same && line.length <= roomFor(line) ? line : null
  } catch {
    return null
  }
}

// the letters of a formula that need a value, in their order: v_0 + a t -> ['v_0', 'a']
export function lettersOf(src, x = 'x', y = 'y', own = null) {
  try {
    if (loneOf(unspaced(src), own)) return []
    return [...new Set(flat(tokensOf(src, x, y, own).toks).flatMap((q) => (q.k === 'par' ? [q.v] : q.k === 'use' && q.v.is.body ? lettersIn(q.v.is.body) : [])))].filter(isParam)
  } catch {
    return []
  }
}
// a formula with its two sides taken apart: head is what stands before the =, put(rename) the rest with other letters
function sides(src, x, y) {
  const all = String(src ?? '')
  const text = unspaced(all)
  const m = leftOf(text)
  const scope = scopeOf(m, x, y)
  const start = m ? m[0].length : 0
  const parts = (limits(text, x, y, null)?.signs || []).reduce((t, q) => t.slice(0, q.at) + '+'.padEnd(q.end - q.at) + t.slice(q.end), text)
  const toks = flat(tokens(parts.slice(start), scope.letters, scope.known(() => true))).filter((q) => q.k === 'var').sort((a, b) => b.at - a.at)
  return { m, ...scope, head: all.slice(0, start), put: (rename) => toks.reduce((s, t) => s.slice(0, t.at) + rename(t.v) + s.slice(t.at + 1), all.slice(start)) }
}
// what stands after the "=", with the letter x for whatever varies in it
export function bodyIn(src, x, y) {
  try {
    return sides(src, x, y).put(() => x).trim()
  } catch {
    return String(src).replace(/^[^=]*=/, '').trim()
  }
}
const inHead = (head, arg) => head.replace(/(\((?:\\ |\s)*)\S/, `$1${arg}`)
// other letters in a line that is no function: letters by themselves only, never a part of a command or a name
export const relettered = (src, to) => src.replace(new RegExp(`(${NO_LETTERS.source})|([A-Za-zΑ-Ωα-ω])`, 'g'), (all, whole, l) => whole || to[l] || all)
function planeForm(src, x, y) {
  try {
    return formOf(unspaced(src), x, y, null, null)
  } catch {
    return null
  }
}
// the formula after an axis got another quantity: was, now: { x, y }, what the axes say. Left alone when it can't be read
export function renamed(src, was, now) {
  const [from, to] = [varOf(was.x), varOf(now.x)]
  const [up, high] = [upOf(from, was.y), upOf(to, now.y)]
  const form = planeForm(src, from, was.y)
  if (form) return form.kind === 'set' ? relettered(src, { [from]: to, [up]: high }) : src
  let s
  try {
    s = sides(src, from, was.y)
  } catch {
    return src
  }
  const { m, turned } = s
  // (x stays x, whatever letter the axis has, unless it is the name of the other axis)
  const right = s.put((v) => (turned ? high : v === from || high === 'x' ? to : v))
  if (!m) return right
  if (m[2]) return inHead(s.head, turned ? high : to) + right
  if (turned) return s.head.replace(m[1], to) + right
  if (m[1] !== was.y || was.y === now.y) return s.head + right
  return varOf(now.y) === now.y ? s.head.replace(m[1], now.y) + right : right.trimStart()
}
export const withLetter = (src, from, to, y = 'y') => (from === to ? src : renamed(src, { x: from, y }, { x: to, y }))
// The same graph after the two axes changed places: v = 2t becomes a line whose letter is on the vertical axis now.
// Nothing is solved for the other letter. x, y: what the axes said before
export function swapped(src, x, y) {
  const from = varOf(x)
  const [to, high] = [varOf(y), upOf(varOf(y), x)]
  const form = planeForm(src, from, y)
  if (form?.kind === 'set') return relettered(src, { ...(lettersFor(from, y).includes('x') ? { x: high } : {}), [from]: high, [upOf(from, y)]: to })
  if (form?.kind === 'path') {
    const [[a, b], [c, d]] = form.parts
    return src.slice(0, a) + src.slice(c, d) + src.slice(b, c) + src.slice(a, b) + src.slice(d)
  }
  if (form) {
    // seen the other way round an angle is measured from the other axis
    const l = form.letters[0] === 'φ' ? '\\varphi' : '\\theta'
    const turned = `\\left(\\frac{\\pi}{2}-${l}\\right)`
    const at = form.parts[0][0]
    const right = src.slice(at)
    return src.slice(0, at) + (right.includes(turned) ? right.replaceAll(turned, l) : right.replace(/\\(?:var)?(?:theta|phi)(?![a-z])|[θφ]/g, () => turned))
  }
  let s
  try {
    s = sides(src, from, y)
  } catch {
    return src
  }
  const { m, turned, head } = s
  const right = s.put(() => (turned ? to : high))
  const gap = /\s=\s*$/.test(head) || !m ? ' ' : ''
  const arg = /\\/.test(src) ? `\\left(${high}\\right)` : `(${high})`
  if (turned) return m[2] ? inHead(head, to) + right : varOf(x) === x ? `${x}${gap}=${gap}${right.trimStart()}` : right.trimStart()
  if (!m || m[1] === y) return `${to}${gap}=${gap}${right.trimStart()}`
  return (m[2] ? inHead(head, high) : head.replace(/\s*=\s*$/, `${arg}$&`)) + right
}

// ---------------------------------------------------------------- the curve as pieces of points, for drawing
// f over [a, b] in a box: X, Y turn numbers into pixels; lo and hi are the top and bottom pixel of the box.
// -> [[[px, py], …], …]: a new piece begins where f has no value or jumps, and each is cut at the box exactly.
export function trace(f, a, b, X, Y, lo, hi, steps = 320) {
  if (f.cuts?.some((c) => c > a && c < b)) {
    // each piece on its own up to its border; two that meet there are one line
    const all = []
    for (const [p, q] of stretches(f, a, b)) {
      const some = trace(within(f, p, q), p, q, X, Y, lo, hi, Math.max(24, Math.ceil((steps * (q - p)) / (b - a))))
      const [last, first] = [all.at(-1)?.at(-1), some[0]?.[0]]
      if (last && first && Math.hypot(last[0] - first[0], last[1] - first[1]) < 0.5) all.at(-1).push(...some.shift())
      all.push(...some)
    }
    return all
  }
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
