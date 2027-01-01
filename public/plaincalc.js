// The plain calculator's arithmetic (public/plaincalcui.js is its window): numbers in, one decimal number out. It is
// for the maths tasks that are solved without CAS (public/calcrule.js), so it holds no letters and knows no exact
// values: √50 is 7.071067812, never 5√2. All of it runs on the page, with a small reader of its own; no DOM.
//
// What is written stays plain text: + − × ÷ ^ ² ³ ! ° % √ π e ( ) and sin( cos( tan( arcsin( arccos( arctan( ln( log(, also
// as sin²( and log₂(. Nothing that was typed ever disappears: what can't be read stays in the line, gets one sentence and
// no number.

export const MAX_LENGTH = 160
const FUNCTIONS = ['arcsin', 'arccos', 'arctan', 'sin', 'cos', 'tan', 'ln', 'log']
const TRIG = /sin|cos|tan/
// what may be typed as a word, and what it becomes
const WORDS = { ...Object.fromEntries(FUNCTIONS.map((f) => [f, f + '('])), asin: 'arcsin(', acos: 'arccos(', atan: 'arctan(', lg: 'log(', exp: 'e^(', sqrt: '√', pi: 'π', e: 'e', x: '×' }
const NAMES = Object.keys(WORDS).sort((a, b) => b.length - a.length)
const SIGNS = { '*': '×', '·': '×', '⋅': '×', '/': '÷', ':': '÷', '-': '−', '–': '−', ',': '.', '[': '(', ']': ')', '{': '(', '}': ')' }
const begins = (w) => NAMES.some((n) => n.startsWith(w))
const low = (digits) => digits.replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[d])
const usual = (digits) => digits.replace(/[₀-₉]/g, (d) => '₀₁₂₃₄₅₆₇₈₉'.indexOf(d))

// ---- what stands in the field: words become signs. caret: where the cursor is -> { text, caret }
export function tidy(raw, caret = raw.length, mark = '.') {
  let text = ''
  let at = null
  const src = String(raw)
  // the names a run of letters is made of, or null
  const split = (w) => {
    if (!w) return []
    for (const n of NAMES) {
      const rest = w.startsWith(n) && split(w.slice(n.length))
      if (rest) return [n, ...rest]
    }
    return null
  }
  for (let i = 0; i < src.length; ) {
    if (at == null && i >= caret) at = text.length
    const c = src[i]
    if (/\p{L}/u.test(c) && c !== 'π') {
      let run = src.slice(i).match(/^[^\P{L}π]+/u)[0].toLowerCase()
      // a word that is still being written stays while the cursor is at it
      const here = caret > i && caret <= i + run.length ? run.slice(0, caret - i) : ''
      const begun = here && begins(here) && !WORDS[here]
      let names = begun && here === run ? null : split(run)
      if (!names && begun) (run = here), (names = null)
      if (!names) {
        text += run
        if (at == null && caret < i + run.length) at = text.length - (i + run.length - caret)
        i += run.length
        continue
      }
      i += run.length
      const last = names.pop()
      text += names.map((n) => WORDS[n]).join('')
      let to = WORDS[last]
      if (FUNCTIONS.includes(to.slice(0, -1))) {
        // sin^-1(0.5) is arcsin, sin^2(30) the square of sin 30, log_2(8) has the base 2
        const gap = src.slice(i).match(/^\s*/)[0].length
        i += gap
        const rest = src.slice(i)
        const turned = !to.startsWith('arc') && TRIG.test(to) && /^(?:\^(?:[-−]1|[({][-−]1[)}])|⁻¹)/.exec(rest)
        const power = /^(?:\^(?:([23])|[({]([23])[)}])|([²³]))/.exec(rest)
        const base = to === 'log(' && !(gap && /^\d/.test(rest)) && /^(?:_(?:(\d+)|[({](\d+)[)}])|([₀-₉]+\d*)|(\d+)(?=\s*\())/.exec(rest)
        if (turned) (to = `arc${to}`), (i += turned[0].length)
        else if (power) (to = `${to.slice(0, -1)}${{ 2: '²', 3: '³' }[power[1] || power[2]] || power[3]}(`), (i += power[0].length)
        else if (base) {
          i += base[0].length
          const space = src.slice(i).match(/^\s*/)[0].length
          i += space
          to = `log${low(usual(base[1] || base[2] || base[3] || base[4]))}${space && /[\d.√π]/.test(src[i] || '') ? '(' : ''}` // the space in log_2 8 is its bracket
        }
        else if (/^[\^_]/.test(rest)) to = to.slice(0, -1)
      }
      const ends = to.endsWith('(') && src.slice(i).match(/^\s*(?=\()/)
      if (ends) i += ends[0].length
      text += ends ? to.slice(0, -1) : to
      continue
    }
    const s = SIGNS[c] || c
    if (!/[\s\u200b]/.test(s)) text += s === '.' ? mark : s
    i++
  }
  text = text.slice(0, MAX_LENGTH)
  return { text, caret: Math.min(at ?? text.length, text.length) }
}

// What one key, a word or a paste makes of the line, between the places a and b. auto: the place behind a bracket that Desq
// wrote itself, as in "sin(", or -1. Whoever types "sin(" means that one, and not a second. -> { text, caret, auto }
export function typed(text, a, b, what, { mark = '.', auto = -1, key = false } = {}) {
  let head = text.slice(0, a)
  const own = a === b && auto > 0 && a >= auto && head[auto - 1] === '('
  const since = own ? head.slice(auto) : null
  const name = own ? head.slice(0, auto - 1) : ''
  if (since === '' && what === '(') return { text, caret: a, auto: -1 }
  if (!what.trim()) what = /log[₀-₉]+$/.test(head) ? '(' : ''
  // a second decimal mark right behind the first is a slip of the finger
  if (/^[.,]$/.test(what) && /[.,]$/.test(head)) return { text, caret: a, auto: -1 }
  if (since === '' && (/^[\^²³]/.test(what) || (what === '_' && name.endsWith('log')))) head = name
  else if (what === '(' && since === '−1' && /(?<!arc)(?:sin|cos|tan)$/.test(name)) head = `${name}^−1`
  else if (what === '(' && /^\d+$/.test(since) && name.endsWith('log')) head = `${name}_${since}`
  const next = tidy(head + what + text.slice(b), head.length + what.length, mark)
  const written = next.text[next.caret - 1] === '(' && (key || !/[([{]$/.test(what))
  return { ...next, auto: written ? next.caret : own && what !== '(' && head !== name && next.text.startsWith(text.slice(0, auto)) ? auto : -1 }
}
// how many letters Backspace takes: sin( goes at once
export const lastOne = (head) => head.match(/(?:(?:arc)?(?:sin|cos|tan)|ln|log[₀-₉]*)[²³]?\($|.$/u)?.[0].length || 0
// the line with the brackets that close at its end
export const closed = (text) => text + ')'.repeat(Math.max(0, text.split('(').length - text.split(')').length))

// ---- the value
class Wrong extends Error {}
const wrong = (say) => {
  throw new Wrong(say)
}
const ZERO = 'Division by zero is not defined.'
const NONE = 'This has no real value.'
const LARGE = 'The result is too large.'
const UNREAD = 'This can’t be read. Check the signs and the brackets.'
const LETTER = 'This calculator takes numbers only.'
const OPEN = 'A “)” is missing.'
const PERCENT = 'Write 10 % more as × 1.10.' // 200 + 10 % is 220 to some and 200.1 to others

// 3e−8 is 3×10^−8 to some and 3×e − 8 to others
const POWER = /(?<![\d.,])((?:\d+[.,]?\d*|[.,]\d+))e([+−])(\d+)(?![\d.,])/u

function tokens(text) {
  const out = []
  const both = POWER.exec(text)
  if (both) wrong(`Write “${both[1]}×10^${both[2] === '−' ? '−' : ''}${both[3]}” or “${both[1]}×e${both[2]}${both[3]}”.`)
  // 3e8 is a number, 2e − 1 has the number e in it
  const re = new RegExp(`((?:\\d+\\.?\\d*|\\.\\d+)(?:e\\d+)?)|(${FUNCTIONS.join('|')})([₀-₉]*)([²³]?)\\(|([+−×÷^²³!°%√πe()])|(\\p{L}+|.)`, 'gu')
  for (const [, num, fn, base, power, sign, odd] of text.replaceAll(',', '.').matchAll(re)) {
    if (num) out.push({ n: num })
    else if (fn && (!base || fn === 'log')) out.push({ f: fn, base: base && Number(usual(base)), power: { '²': 2, '³': 3 }[power] })
    else if (sign) out.push({ s: sign })
    else if (!odd || FUNCTIONS.includes(odd)) wrong(UNREAD)
    else throw Object.assign(new Wrong(/^\p{L}$/u.test(odd) ? LETTER : `The calculator can’t read “${odd}”.`), { odd })
  }
  return out
}

// a sum whose parts cancel leaves the noise of the last digits: 0.1 + 0.2 − 0.3 is 0
const sum = (a, b) => {
  const c = a + b
  return Math.abs(c) < 2e-15 * Math.max(Math.abs(a), Math.abs(b)) ? 0 : c
}
const sinDeg = (x) => {
  const r = ((x % 360) + 360) % 360
  return r % 180 === 0 ? 0 : r === 90 ? 1 : r === 270 ? -1 : r === 30 || r === 150 ? 0.5 : r === 210 || r === 330 ? -0.5 : Math.sin((r * Math.PI) / 180)
}
const still = (y, x) => (Math.abs(y) < 4e-16 * Math.max(1, Math.abs(x)) && x !== y ? 0 : y) // sin π is 0
const sine = (x, deg) => (deg ? sinDeg(x) : Math.abs(x) < 1e-8 ? x : still(Math.sin(x), x))
const cosine = (x, deg) => (deg ? sinDeg(x + 90) : still(Math.cos(x), x))
const turned = (y, deg) => (deg ? (y * 180) / Math.PI : y)
const CALL = {
  sin: sine,
  cos: cosine,
  tan(x, deg) {
    const c = cosine(x, deg)
    return c === 0 ? wrong('The tangent is not defined here.') : sine(x, deg) / c
  },
  arcsin: (x, deg) => (Math.abs(x) > 1 ? wrong(NONE) : turned(Math.asin(x), deg)),
  arccos: (x, deg) => (Math.abs(x) > 1 ? wrong(NONE) : turned(Math.acos(x), deg)),
  arctan: (x, deg) => turned(Math.atan(x), deg),
  ln: (x) => (x <= 0 ? wrong(NONE) : Math.log(x)),
  log: (x) => (x <= 0 ? wrong(NONE) : Math.log10(x)),
}
function power(a, b) {
  if (a === 0 && b < 0) wrong(ZERO)
  if (a === 0 && b === 0) wrong(NONE)
  const y = a ** b
  return Number.isNaN(y) ? wrong(NONE) : y
}
function factorial(n) {
  if (n < 0 || !Number.isInteger(n)) wrong(NONE)
  if (n > 170) wrong(LARGE)
  let y = 1
  for (let k = 2; k <= n; k++) y *= k
  return y
}

function read(list, { deg, known }) {
  let i = 0
  const is = (s) => list[i]?.s === s
  const take = (s) => is(s) && Boolean(++i)
  const inside = (of) => {
    const from = i
    const y = add()
    if (take(')')) return y
    if (i < list.length) wrong(UNREAD)
    // A bracket nobody closed closes at the end: sin(30. But sin(60÷sin(40 may have been meant to end before the ÷, and
    // sin(30^2 before the power
    let deep = 0
    for (let k = from; of && k < list.length; k++) {
      const s = list[k].s
      if (!deep && k > from && list[k].f) wrong(OPEN)
      if (list[k].f || s === '(') deep++
      else if (s === ')') deep--
      else if (!deep && k > from && ('×÷^²³!%'.includes(s) || ('+−'.includes(s) && !'^×÷+−'.includes(list[k - 1].s || ' ')))) wrong(OPEN)
    }
    return y
  }
  function one() {
    const t = list[i++]
    if (!t) return wrong(UNREAD)
    if (t.n) {
      if (list[i]?.n) wrong(UNREAD)
      return known?.get(t.n) ?? Number(t.n)
    }
    if (t.f) {
      const y = CALL[t.f](inside(true), deg)
      if (t.base !== '' && t.base < 2) wrong(NONE)
      return power(t.base ? y / Math.log10(t.base) : y, t.power || 1)
    }
    if (t.s === '(') return inside()
    if (t.s === 'π') return Math.PI
    if (t.s === 'e') return Math.E
    if (t.s === '√') {
      const x = after()
      return x < 0 ? wrong(NONE) : Math.sqrt(x)
    }
    return wrong(UNREAD)
  }
  function after() {
    let y = one()
    for (;;) {
      if (take('²')) y = power(y, 2)
      else if (take('³')) y = power(y, 3)
      else if (take('!')) y = factorial(y)
      else if (take('%')) y /= 100
      else if (take('°')) y = deg ? y : (y * Math.PI) / 180
      else return y
    }
  }
  function raised() {
    const y = after()
    if (!take('^')) return y
    return power(y, take('−') ? -raised() : raised())
  }
  function signed() {
    if (take('−')) return -signed()
    if (take('+')) return signed()
    return raised()
  }
  function times() {
    let y = signed()
    for (;;) {
      if (take('×')) y *= signed()
      else if (take('÷')) {
        const by = signed()
        y = by === 0 ? wrong(ZERO) : y / by
      } else if (list[i] && !['+', '−', ')'].includes(list[i].s)) y *= raised() // 2π, 3(1 + 2)
      else return y
    }
  }
  const percent = (k) => list[k]?.n && list[k + 1]?.s === '%' && (!list[k + 2] || '+−)'.includes(list[k + 2].s || ' '))
  function add() {
    const from = i
    let y = times()
    for (;;) {
      if ((is('+') || is('−')) && percent(i + 1) && !percent(from) && y !== 1) wrong(PERCENT)
      if (take('+')) y = sum(y, times())
      else if (take('−')) y = sum(y, -times())
      else return y
    }
  }
  const y = add()
  if (i < list.length) wrong(UNREAD)
  if (!Number.isFinite(y)) wrong(LARGE)
  return y
}

// text -> { value } or { error } (odd: what it can't read), or {} while there is nothing to work out. An end that is not finished yet waits:
// 5 + 3 × is 8. trig: the unit of angles matters here.
// known: numbers that stand rounded in the text and their whole values (an earlier result)
export function evaluate(text, { deg = true, known = null } = {}) {
  let t = String(text)
  const end = new RegExp(`(?:[+−×÷^√(]|(?:${FUNCTIONS.join('|')})(?:[₀-₉]+|_)?[²³]?)$`, 'u')
  for (let was = null; was !== t; ) {
    was = t
    t = t.replace(end, '').replace(/\p{L}+$/u, (w) => (w !== 'e' && w !== 'π' && begins(w) ? '' : w))
  }
  if (!t) return {}
  const trig = TRIG.test(t)
  try {
    return { value: read(tokens(t), { deg, known }), trig }
  } catch (e) {
    if (!(e instanceof Wrong)) throw e
    return { error: e.message, trig, ...(e.odd ? { odd: e.odd } : {}) }
  }
}

// ---- how a number is shown: ten digits, whole numbers whole, very large and very small ones with a power of ten
export function show(value, mark = '.') {
  const x = Object.is(value, -0) ? 0 : value
  const size = Math.abs(x)
  let s
  if (Number.isInteger(x) && size < 1e15) s = String(size)
  else if (size >= 1e12 || size < 1e-6) {
    const [m, p] = size.toExponential(9).split('e')
    s = `${m.replace(/\.?0+$/, '')}×10^${p.replace('+', '').replace('-', '−')}`
  } else {
    const whole = size < 1 ? 0 : Math.floor(Math.log10(size)) + 1
    // the zeros after the decimal point of a small number are no digits of it
    s = size.toFixed(whole ? Math.max(2, 10 - whole) : Math.min(16, 9 - Math.floor(Math.log10(size)))).replace(/\.?0+$/, '')
  }
  return `${x < 0 ? '−' : ''}${s}`.replace('.', mark)
}
// the number of a result that was rounded to be shown, for `known`: [its text, its value] or null
export function kept(value) {
  const s = show(Math.abs(value))
  return /^\d+\.\d+$/.test(s) && Number(s) !== Math.abs(value) && s.replace(/^0\.0*|\./, '').length >= 10 ? [s, Math.abs(value)] : null
}
// before a power, a square or a factorial a result like −3 or 1.2×10^20 needs brackets
export const asOne = (text) => (/^[\d.,]+$/.test(text) ? text : `(${text})`)

// ---- a formula of the answer as a line for the calculator, '' when it holds a letter or anything else than numbers
export function fromTex(tex) {
  let s = String(tex)
    .replace(/\\left|\\right|\\[,;:! ]|~|\s/g, ' ')
    .replace(/\{\s*,\s*\}/g, '.')
    .replace(/\\[dt]frac/g, '\\frac')
    .replace(/(=|\\approx)\s*$/, '')
  s = s.split(/=|\\approx/).at(-1)
  let i = 0
  const group = () => {
    while (s[i] === ' ') i++
    if (s[i] !== '{') return s[i] === '\\' ? word() : s[i++] || ''
    i++
    const y = run('}')
    i++
    return y
  }
  const one = (y) => (/^[\d.]+$|^π$/.test(y) ? y : `(${y})`)
  function word() {
    const name = s.slice(i).match(/^\\[a-z]+/i)?.[0]
    if (!name) return (i++, '?')
    i += name.length
    if (name === '\\frac') {
      const [a, b] = [group(), group()]
      return `(${one(a)}÷${one(b)})`
    }
    if (name === '\\sqrt') return s[i] === '[' ? '?' : `√${one(group())}`
    const f = { '\\lg': 'log' }[name] || name.slice(1)
    if (FUNCTIONS.includes(f)) {
      while (s[i] === ' ') i++
      if (s[i] === '(') return f
      if (s[i] === '^' || s[i] === '_') return '?'
      return `${f}(${s[i] === '{' || s[i] === '\\' ? group() : (i += s.slice(i).match(/^[\d.,]*/)[0].length, s.slice(0, i).match(/[\d.,]*$/)[0])})`
    }
    return { '\\cdot': '×', '\\times': '×', '\\div': '÷', '\\pi': 'π', '\\degree': '°' }[name] ?? '?'
  }
  function run(end) {
    let y = ''
    while (i < s.length && s[i] !== end) {
      if (s[i] === '\\') y += word()
      else if (s[i] === '^') {
        i++
        const p = group()
        y += p === '2' ? '²' : p === '3' ? '³' : p === '\\circ' || p === '?' ? '?' : `^${one(p)}`
      } else if (s[i] === '{') y += one(group())
      else y += s[i++]
    }
    return y
  }
  let y = run().replaceAll(' ', '').replaceAll('-', '−').replaceAll('*', '×').replaceAll(',', '.')
  // a fraction alone needs no brackets
  y = y.replace(/^\(([\d.π]+÷[\d.π]+)\)$/, '$1')
  return /^[\d.+−×÷^²³!°√πe()]*$/.test(y.replace(new RegExp(FUNCTIONS.join('|'), 'g'), '')) && y.length <= MAX_LENGTH && /\d|π/.test(y) && !evaluate(y).error ? y : ''
}
